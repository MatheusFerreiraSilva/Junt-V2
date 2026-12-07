import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  CoupleAccountData,
  Goal,
  HouseholdConfig,
  UserAuthProfile,
} from '../types/finance';
import { resolveHouseholdConfig, roundMoney } from '../domain/waterfallEngine';
import { handleFirestoreError, OperationType } from './v23Firestore';

type StoredUserAuthProfile = UserAuthProfile & {
  householdId?: string;
  createdAt?: string;
};

export type CoupleInviteStatus = 'pending' | 'accepted' | 'revoked';

export interface CoupleInviteRecord {
  code: string;
  householdId: string;
  inviterUid: string;
  inviterName: string;
  inviterEmail: string;
  status: CoupleInviteStatus;
  expiresAt: number;
  createdAt: string;
  acceptedByUid?: string;
  acceptedAt?: string;
}

export interface CoupleSessionPayload {
  couple: CoupleAccountData;
  profile: UserAuthProfile;
  created?: boolean;
}

export interface AcceptCoupleInviteResult extends CoupleSessionPayload {
  householdConfig: HouseholdConfig;
  migratedCount: number;
  previousHouseholdId?: string;
}

export interface ProvisionCoupleNames {
  displayName?: string;
  partner1Name?: string;
  partner2Name?: string;
}

const cleanText = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : fallback;

const cleanEmail = (value: unknown, fallback = ''): string =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 320) : fallback;

const URL_SAFE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const READABLE_INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

export function generateInviteCode(length = 24): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < length; i++) {
    code += URL_SAFE_CHARS[bytes[i] % URL_SAFE_CHARS.length];
  }
  return code;
}

/**
 * Gera código curto, legível e inequívoco no formato JNT-XXXX (sem 0/O, 1/I).
 */
export function generateReadableInviteCode(suffixLength = 4): string {
  const len = Math.max(4, Math.min(8, Math.trunc(suffixLength)));
  const bytes = new Uint8Array(len);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < len; i++) {
    suffix += READABLE_INVITE_ALPHABET[bytes[i] % READABLE_INVITE_ALPHABET.length];
  }
  return `JNT-${suffix}`;
}

export function normalizeCoupleInviteCode(raw: string): string {
  const compact = (raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!compact) return '';
  if (/^[A-Z2-9]{4,8}$/.test(compact)) {
    return `JNT-${compact}`;
  }
  return compact;
}

export async function hashInviteCode(code: string): Promise<string> {
  const normalized = code.trim();
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const data = new TextEncoder().encode(normalized);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function isTransientOfflineError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = 'message' in err ? String((err as { message?: unknown }).message).toLowerCase() : '';
  return (
    code.includes('unavailable') ||
    code.includes('network') ||
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('failed to get document because the client is offline')
  );
}

export function isPermissionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = 'message' in err ? String((err as { message?: unknown }).message).toLowerCase() : '';
  return code.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

export async function getDocWithRetry(
  ref: ReturnType<typeof doc>,
  maxAttempts = 2,
  delayMs = 450
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await getDoc(ref);
    } catch (err) {
      lastErr = err;
      if (attempt + 1 < maxAttempts && isTransientOfflineError(err)) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function buildHouseholdWritePayload(
  householdId: string,
  config: HouseholdConfig,
  ownerUid?: string
): Record<string, unknown> {
  const resolved = resolveHouseholdConfig(config);
  const shieldFloorMonths = Math.min(120, Math.max(0, resolved.shieldFloorMonths));
  const shieldTargetMonths = Math.min(120, Math.max(shieldFloorMonths, resolved.shieldTargetMonths));
  const effectiveOwner =
    (typeof resolved.ownerUid === 'string' && resolved.ownerUid.trim()) ||
    (typeof ownerUid === 'string' && ownerUid.trim()) ||
    resolved.memberUids[0];
  return {
    id: householdId,
    ...(effectiveOwner ? { ownerUid: effectiveOwner } : {}),
    ...(resolved.activeInviteCode !== undefined
      ? { activeInviteCode: resolved.activeInviteCode || null }
      : {}),
    memberUids: resolved.memberUids.filter((v) => typeof v === 'string' && v.trim().length > 0).slice(0, 2),
    memberTaxIds: resolved.memberTaxIds.filter((v) => typeof v === 'string' && v.trim().length > 0).slice(0, 4),
    cycleStartDay: Math.max(1, Math.min(28, Math.trunc(resolved.cycleStartDay))),
    mandatoryGoalRate: resolved.mandatoryGoalRate,
    housingCapRate: resolved.housingCapRate,
    ...(resolved.otherFixedCapRate !== undefined ? { otherFixedCapRate: resolved.otherFixedCapRate } : {}),
    ...(resolved.installmentFixedCapRate !== undefined
      ? { installmentFixedCapRate: resolved.installmentFixedCapRate }
      : {}),
    ...(resolved.routineCapRate !== undefined ? { routineCapRate: resolved.routineCapRate } : {}),
    ...(resolved.allowancesCapRate !== undefined ? { allowancesCapRate: resolved.allowancesCapRate } : {}),
    structureCapRate: resolved.structureCapRate,
    installmentCapMin: resolved.installmentCapMin,
    installmentCapMax: resolved.installmentCapMax,
    installmentCapTarget: resolved.installmentCapTarget,
    allowanceFloor: roundMoney(resolved.allowanceFloor),
    allowanceCap: roundMoney(resolved.allowanceCap),
    shieldFloorMonths,
    shieldTargetMonths,
    monthlyNetYieldRate: resolved.monthlyNetYieldRate ?? 0.0085,
    defaultShiftTaxRate: resolved.defaultShiftTaxRate,
    goalAllocationRules: resolved.goalAllocationRules.slice(0, 50).map((rule) => ({
      goalId: rule.goalId,
      weight: rule.weight,
      ...(rule.fixedAmount !== undefined ? { fixedAmount: roundMoney(rule.fixedAmount) } : {}),
    })),
  };
}

function mapCoupleDocToAccountData(
  id: string,
  cData: Record<string, unknown> | undefined
): CoupleAccountData {
  return {
    id: typeof cData?.id === 'string' && cData.id ? cData.id : id,
    inviteCode: typeof cData?.inviteCode === 'string' ? cData.inviteCode : '',
    partner1Name: cleanText(cData?.partner1Name, 'Você'),
    partner2Name: cleanText(cData?.partner2Name, 'Aguardando Par...'),
    partner1Uid: typeof cData?.partner1Uid === 'string' ? cData.partner1Uid : undefined,
    partner2Uid: typeof cData?.partner2Uid === 'string' ? cData.partner2Uid : undefined,
    partner1Income: typeof cData?.partner1Income === 'number' ? cData.partner1Income : 0,
    partner2Income: typeof cData?.partner2Income === 'number' ? cData.partner2Income : 0,
    createdAt: typeof cData?.createdAt === 'string' ? cData.createdAt : new Date().toISOString(),
  };
}

/**
 * Garante 100% client-side que o usuário autenticado tenha perfil em `/users/{uid}`,
 * vínculo em `/couples/{coupleId}` e documento correspondente em `/households/{hid}`.
 */
export async function ensureUserAndCoupleClientSide(
  firestore: Firestore,
  user: Pick<User, 'uid' | 'email' | 'displayName'>,
  names: ProvisionCoupleNames = {}
): Promise<CoupleSessionPayload> {
  const uid = user.uid;
  const profileRef = doc(firestore, 'users', uid);

  let existingProfileSnap;
  try {
    existingProfileSnap = await getDocWithRetry(profileRef);
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
    throw err;
  }

  if (existingProfileSnap.exists()) {
    const existingData = existingProfileSnap.data() as StoredUserAuthProfile;
    const activeId = existingData.householdId || existingData.coupleId;
    if (activeId) {
      const coupleRef = doc(firestore, 'couples', activeId);
      let coupleSnap;
      try {
        coupleSnap = await getDocWithRetry(coupleRef);
      } catch (err) {
        if (isPermissionError(err)) {
          handleFirestoreError(err, OperationType.GET, `couples/${activeId}`);
        }
        throw err;
      }
      if (coupleSnap.exists()) {
        return {
          created: false,
          profile: {
            ...existingData,
            coupleId: existingData.coupleId || activeId,
            householdId: existingData.householdId || activeId,
          },
          couple: mapCoupleDocToAccountData(coupleSnap.id, coupleSnap.data()),
        };
      }
      // Household exists without legacy couple doc (or vice-versa)
      const hhSnap = await getDocWithRetry(doc(firestore, 'households', activeId)).catch(() => null);
      if (hhSnap?.exists()) {
        const hhData = hhSnap.data() as HouseholdConfig;
        const members = Array.isArray(hhData.memberUids) ? hhData.memberUids : [uid];
        return {
          created: false,
          profile: {
            ...existingData,
            coupleId: activeId,
            householdId: activeId,
          },
          couple: {
            id: activeId,
            inviteCode: typeof hhData.activeInviteCode === 'string' ? hhData.activeInviteCode : '',
            partner1Name: cleanText(names.partner1Name ?? user.displayName, 'Você'),
            partner2Name: members.length >= 2 ? 'Parceiro(a)' : 'Aguardando Par...',
            partner1Uid: members[0],
            partner2Uid: members[1] || '',
            partner1Income: 0,
            partner2Income: 0,
            createdAt: existingData.createdAt || new Date().toISOString(),
          },
        };
      }
    }
  }

  const coupleRef = doc(collection(firestore, 'couples'));
  const householdRef = doc(firestore, 'households', coupleRef.id);
  const nowIso = new Date().toISOString();

  const p1Name = cleanText(names.partner1Name ?? names.displayName ?? user.displayName, 'Você');
  const p2Name = cleanText(names.partner2Name, 'Aguardando Par...');
  const displayName = cleanText(names.displayName ?? user.displayName, p1Name);

  const newCouple: CoupleAccountData = {
    id: coupleRef.id,
    partner1Name: p1Name,
    partner2Name: p2Name,
    partner1Income: 0,
    partner2Income: 0,
    partner1Uid: uid,
    partner2Uid: '',
    inviteCode: '',
    createdAt: nowIso,
  };

  try {
    const profileResult = await runTransaction(firestore, async (tx) => {
      const latestSnap = await tx.get(profileRef);
      const oldData = latestSnap.exists()
        ? (latestSnap.data() as Partial<StoredUserAuthProfile>)
        : undefined;

      const existingId = oldData?.householdId || oldData?.coupleId;
      if (existingId) {
        const existingCoupleSnap = await tx.get(doc(firestore, 'couples', existingId));
        if (existingCoupleSnap.exists()) {
          return {
            created: false,
            profile: {
              ...(oldData as UserAuthProfile),
              coupleId: existingId,
              householdId: existingId,
            },
            couple: mapCoupleDocToAccountData(existingCoupleSnap.id, existingCoupleSnap.data()),
          } satisfies CoupleSessionPayload;
        }
      }

      const nextProfile: StoredUserAuthProfile = {
        uid,
        email: cleanEmail(user.email, oldData?.email || ''),
        displayName: cleanText(oldData?.displayName, displayName),
        partnerRole: 'partner1',
        coupleId: coupleRef.id,
        householdId: coupleRef.id,
        createdAt: typeof oldData?.createdAt === 'string' ? oldData.createdAt : nowIso,
      };

      const initialHousehold = resolveHouseholdConfig({
        id: coupleRef.id,
        ownerUid: uid,
        memberUids: [uid],
      });

      tx.set(coupleRef, {
        ...newCouple,
        schemaVersion: 2,
      });
      tx.set(householdRef, buildHouseholdWritePayload(coupleRef.id, initialHousehold, uid));
      tx.set(profileRef, nextProfile);

      return {
        created: true,
        profile: nextProfile,
        couple: newCouple,
      } satisfies CoupleSessionPayload;
    });

    return profileResult;
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
    throw err;
  }
}

/**
 * PRÉ-CONDIÇÃO OBRIGATÓRIA DO CONVITE:
 * Garante que `households/{hid}` exista no Firestore com `memberUids: [uid]` e `ownerUid: uid`
 * antes de criar qualquer documento em `/couple_invites/{code}`.
 */
export async function ensureHouseholdBeforeInvite(
  firestore: Firestore,
  params: {
    uid: string;
    email?: string | null;
    displayName?: string | null;
    currentHouseholdId?: string | null;
    partner1Name?: string;
    partner2Name?: string;
    fallbackConfig?: Partial<HouseholdConfig>;
  }
): Promise<{
  householdId: string;
  config: HouseholdConfig;
  created: boolean;
}> {
  const { uid } = params;
  if (!uid) {
    throw new Error('Faça login com sua conta para gerar um código de convite.');
  }

  const profileRef = doc(firestore, 'users', uid);
  let profileData: Partial<StoredUserAuthProfile> | undefined;
  try {
    const profileSnap = await getDocWithRetry(profileRef);
    profileData = profileSnap.exists()
      ? (profileSnap.data() as Partial<StoredUserAuthProfile>)
      : undefined;
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
    throw err;
  }

  const rawCandidateHid =
    (params.currentHouseholdId && params.currentHouseholdId !== 'local-household'
      ? params.currentHouseholdId
      : '') ||
    profileData?.householdId ||
    profileData?.coupleId ||
    '';

  const candidateHid = rawCandidateHid.trim();
  if (candidateHid) {
    const hhRef = doc(firestore, 'households', candidateHid);
    try {
      const hhSnap = await getDocWithRetry(hhRef);
      if (hhSnap.exists()) {
        const hhConfig = resolveHouseholdConfig({
          ...(hhSnap.data() as HouseholdConfig),
          id: candidateHid,
        });
        if (!hhConfig.memberUids.includes(uid)) {
          throw new Error('Você não tem permissão para convidar para este espaço financeiro.');
        }
        return {
          householdId: candidateHid,
          config: hhConfig,
          created: false,
        };
      }
    } catch (err) {
      if (isPermissionError(err)) {
        // Check legacy couple if household doc was never created yet
      } else if (err instanceof Error && err.message.includes('não tem permissão')) {
        throw err;
      }
    }
  }

  // Create/persist households/{hid} (using existing couple id if valid, or minting new id)
  const targetHid = candidateHid || doc(collection(firestore, 'households')).id;
  const hhRef = doc(firestore, 'households', targetHid);
  const coupleRef = doc(firestore, 'couples', targetHid);
  const nowIso = new Date().toISOString();
  const p1Name = cleanText(params.partner1Name ?? params.displayName ?? profileData?.displayName, 'Você');
  const p2Name = cleanText(params.partner2Name, 'Aguardando Par...');

  const nextConfig = resolveHouseholdConfig({
    ...(params.fallbackConfig || {}),
    id: targetHid,
    ownerUid: uid,
    memberUids: [uid],
  });

  try {
    const coupleSnap = await getDocWithRetry(coupleRef).catch(() => null);
    if (!coupleSnap?.exists()) {
      await setDoc(coupleRef, {
        id: targetHid,
        partner1Uid: uid,
        partner2Uid: '',
        partner1Name: p1Name,
        partner2Name: p2Name,
        partner1Income: 0,
        partner2Income: 0,
        inviteCode: '',
        createdAt: nowIso,
        schemaVersion: 2,
      });
    }

    await setDoc(hhRef, buildHouseholdWritePayload(targetHid, nextConfig, uid));

    await setDoc(profileRef, {
      uid,
      email: cleanEmail(params.email, profileData?.email || ''),
      displayName: cleanText(params.displayName, profileData?.displayName || p1Name),
      householdId: targetHid,
      coupleId: targetHid,
      partnerRole: profileData?.partnerRole || 'partner1',
      createdAt: typeof profileData?.createdAt === 'string' ? profileData.createdAt : nowIso,
    });

    return {
      householdId: targetHid,
      config: nextConfig,
      created: true,
    };
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.CREATE, `households/${targetHid}`);
    }
    throw err;
  }
}

export async function getActivePendingInviteForHousehold(
  firestore: Firestore,
  uid: string,
  householdId: string,
  activeInviteCode?: string | null
): Promise<CoupleInviteRecord | null> {
  if (!uid || !householdId) return null;

  if (activeInviteCode) {
    const normalized = normalizeCoupleInviteCode(activeInviteCode);
    if (normalized) {
      try {
        const snap = await getDocWithRetry(doc(firestore, 'couple_invites', normalized));
        if (snap.exists()) {
          const data = snap.data() as CoupleInviteRecord;
          if (
            data.householdId === householdId &&
            data.status === 'pending' &&
            data.expiresAt > Date.now()
          ) {
            return data;
          }
        }
      } catch {
        // Fall through to query
      }
    }
  }

  try {
    const q = query(
      collection(firestore, 'couple_invites'),
      where('inviterUid', '==', uid),
      where('householdId', '==', householdId),
      where('status', '==', 'pending')
    );
    const snap = await getDocs(q);
    const now = Date.now();
    const valid = snap.docs
      .map((d) => d.data() as CoupleInviteRecord)
      .filter((inv) => inv.status === 'pending' && inv.expiresAt > now)
      .sort((a, b) => b.expiresAt - a.expiresAt);
    return valid[0] || null;
  } catch {
    return null;
  }
}

/**
 * Gera novo código legível (JNT-XXXX), revoga convites pendentes anteriores do mesmo
 * household e salva em `/couple_invites/{inviteCode}` com validade de 48h.
 */
export async function generateCoupleInvite(
  firestore: Firestore,
  params: {
    uid: string;
    inviterName?: string | null;
    inviterEmail?: string | null;
    currentHouseholdId?: string | null;
    fallbackConfig?: Partial<HouseholdConfig>;
  }
): Promise<CoupleInviteRecord> {
  const { uid } = params;
  const ensured = await ensureHouseholdBeforeInvite(firestore, {
    uid,
    email: params.inviterEmail,
    displayName: params.inviterName,
    currentHouseholdId: params.currentHouseholdId,
    partner1Name: params.inviterName || undefined,
    fallbackConfig: params.fallbackConfig,
  });

  if (ensured.config.memberUids.length >= 2) {
    throw new Error('Este casal já possui 2 membros conectados no Caixa Único.');
  }

  const householdId = ensured.householdId;
  const hhRef = doc(firestore, 'households', householdId);
  const coupleRef = doc(firestore, 'couples', householdId);

  // Locate any previous pending invites for revocation
  const priorPendingIds = new Set<string>();
  if (ensured.config.activeInviteCode) {
    priorPendingIds.add(normalizeCoupleInviteCode(ensured.config.activeInviteCode));
  }
  try {
    const existingQ = query(
      collection(firestore, 'couple_invites'),
      where('inviterUid', '==', uid),
      where('householdId', '==', householdId),
      where('status', '==', 'pending')
    );
    const existingSnap = await getDocs(existingQ);
    existingSnap.forEach((d) => {
      if (d.id) priorPendingIds.add(d.id);
    });
  } catch {
    // Fallback to activeInviteCode tracking if query is unavailable
  }

  const inviterName = cleanText(params.inviterName, 'Você');
  const inviterEmail = cleanEmail(params.inviterEmail, '');
  const now = Date.now();
  const expiresAt = now + INVITE_TTL_MS;
  const createdAt = new Date(now).toISOString();

  // Pick a unique code (retry up to 3 times if collision)
  let inviteCode = generateReadableInviteCode(4);
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidateRef = doc(firestore, 'couple_invites', inviteCode);
    const candidateSnap = await getDocWithRetry(candidateRef).catch(() => null);
    if (!candidateSnap?.exists()) break;
    inviteCode = generateReadableInviteCode(4);
  }

  const newInviteRef = doc(firestore, 'couple_invites', inviteCode);
  const newInvite: CoupleInviteRecord = {
    code: inviteCode,
    householdId,
    inviterUid: uid,
    inviterName,
    inviterEmail,
    status: 'pending',
    expiresAt,
    createdAt,
  };

  try {
    await runTransaction(firestore, async (tx) => {
      const hhSnap = await tx.get(hhRef);
      if (!hhSnap.exists()) {
        throw new Error('Espaço financeiro do casal não encontrado para gerar convite.');
      }
      const hhData = hhSnap.data() as HouseholdConfig;
      const members = Array.isArray(hhData.memberUids) ? hhData.memberUids : [];
      if (!members.includes(uid) || members.length >= 2) {
        throw new Error(
          members.length >= 2
            ? 'Este casal já possui 2 membros conectados no Caixa Único.'
            : 'Você não tem permissão para gerar convites neste espaço.'
        );
      }

      const coupleSnap = await tx.get(coupleRef);

      const priorSnaps = await Promise.all(
        Array.from(priorPendingIds)
          .filter((id) => id && id !== inviteCode)
          .map(async (id) => ({
            ref: doc(firestore, 'couple_invites', id),
            snap: await tx.get(doc(firestore, 'couple_invites', id)),
          }))
      );

      for (const { ref, snap } of priorSnaps) {
        if (snap.exists() && snap.data()?.status === 'pending') {
          tx.update(ref, { status: 'revoked' });
        }
      }

      tx.set(newInviteRef, newInvite);
      tx.update(hhRef, { activeInviteCode: inviteCode });
      if (coupleSnap.exists()) {
        tx.update(coupleRef, { inviteCode });
      }
    });

    return newInvite;
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `couple_invites/${inviteCode}`);
    }
    throw err;
  }
}

export async function previewCoupleInvite(
  firestore: Firestore,
  rawInviteCode: string,
  currentUid?: string | null
): Promise<CoupleInviteRecord> {
  const code = normalizeCoupleInviteCode(rawInviteCode);
  if (!/^JNT-[A-Z0-9]{4,8}$/.test(code)) {
    throw new Error('Código inválido. Use o formato JNT-XXXX enviado pelo seu par.');
  }

  let snap;
  try {
    snap = await getDocWithRetry(doc(firestore, 'couple_invites', code));
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, `couple_invites/${code}`);
    }
    throw err;
  }

  if (!snap.exists()) {
    throw new Error('Convite não encontrado. Confira o código digitado.');
  }

  const invite = snap.data() as CoupleInviteRecord;
  if (invite.status === 'revoked') {
    throw new Error('Este código foi substituído ou revogado. Peça o código mais recente ao seu par.');
  }
  if (invite.status === 'accepted') {
    throw new Error('Este código já foi utilizado.');
  }
  if (!Number.isFinite(invite.expiresAt) || invite.expiresAt <= Date.now()) {
    throw new Error('Este convite expirou (limite de 48h). Peça ao seu par para gerar um novo código.');
  }
  if (currentUid && invite.inviterUid === currentUid) {
    throw new Error('Você não pode usar o próprio código de convite. Envie este código para o seu par.');
  }

  return invite;
}

async function migrateSubcollectionRecords(
  firestore: Firestore,
  oldHid: string,
  targetHid: string,
  subcollectionName:
    | 'transactions'
    | 'shifts'
    | 'installment_plans'
    | 'goals'
    | 'budget_cycles'
    | 'shared_allowance_expenses'
    | 'goal_contributions'
): Promise<number> {
  let oldSnap;
  try {
    oldSnap = await getDocs(collection(firestore, `households/${oldHid}/${subcollectionName}`));
  } catch {
    return 0;
  }
  if (!oldSnap || oldSnap.empty) return 0;

  // Read target docs once to skip overwriting existing cycles or default shield goal
  let targetExistingIds = new Set<string>();
  try {
    const targetSnap = await getDocs(collection(firestore, `households/${targetHid}/${subcollectionName}`));
    targetExistingIds = new Set(targetSnap.docs.map((d) => d.id));
  } catch {
    targetExistingIds = new Set();
  }

  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

  for (const docSnap of oldSnap.docs) {
    const raw = docSnap.data() as Record<string, unknown>;
    if (subcollectionName === 'goals') {
      const g = raw as unknown as Goal;
      if (docSnap.id === 'goal_escudo_principal' && (g.currentAmount || 0) <= 0) {
        continue;
      }
      if (targetExistingIds.has(docSnap.id)) {
        const migratedId = `migrated_${oldHid.slice(0, 12)}_${docSnap.id}`.slice(0, 120);
        if (!targetExistingIds.has(migratedId)) {
          ops.push({
            ref: doc(firestore, `households/${targetHid}/${subcollectionName}`, migratedId),
            data: raw,
          });
        }
        continue;
      }
    } else if (subcollectionName === 'budget_cycles') {
      if (targetExistingIds.has(docSnap.id)) {
        continue;
      }
    } else if (targetExistingIds.has(docSnap.id)) {
      continue;
    }

    ops.push({
      ref: doc(firestore, `households/${targetHid}/${subcollectionName}`, docSnap.id),
      data: raw,
    });
  }

  let migrated = 0;
  for (let i = 0; i < ops.length; i += 400) {
    const chunk = ops.slice(i, i + 400);
    const batch = writeBatch(firestore);
    for (const item of chunk) {
      batch.set(item.ref, item.data);
    }
    await batch.commit();
    migrated += chunk.length;
  }
  return migrated;
}

/**
 * Aceita o convite e executa a fusão atômica do casal:
 * 1. Valida status === 'pending' & não expirado e marca 'accepted'.
 * 2. Adiciona o parceiro B ao `memberUids` do `households/{targetHid}` e atualiza `/users/{uid}`.
 * 3. Migra dados provisórios do parceiro B (`transactions`, `shifts`, `installment_plans`, `goals`,
 *    `budget_cycles`, `shared_allowance_expenses`, `goal_contributions`) para `targetHid` sem duplicatas.
 * 4. Preserva `/users/{uid}/allowance_wallets` e `/users/{uid}/allowance_expenses` 100% privados.
 */
export async function acceptCoupleInviteAndMerge(
  firestore: Firestore,
  params: {
    uid: string;
    email?: string | null;
    displayName?: string | null;
    taxId?: string | null;
    currentHouseholdId?: string | null;
    inviteCode: string;
  }
): Promise<AcceptCoupleInviteResult> {
  const { uid } = params;
  if (!uid) {
    throw new Error('Faça login para aceitar o convite.');
  }

  const code = normalizeCoupleInviteCode(params.inviteCode);
  if (!/^JNT-[A-Z0-9]{4,8}$/.test(code)) {
    throw new Error('Código inválido. Use o formato JNT-XXXX enviado pelo seu par.');
  }

  const inviteRef = doc(firestore, 'couple_invites', code);
  const profileRef = doc(firestore, 'users', uid);
  const nowIso = new Date().toISOString();

  let targetHid = '';
  let inviterName = 'Pessoa 1';
  let partnerDisplayName = cleanText(params.displayName, 'Pessoa 2');
  let previousHouseholdId = '';
  let nextProfileOut!: StoredUserAuthProfile;

  try {
    await runTransaction(firestore, async (tx) => {
      const [inviteSnap, profileSnap] = await Promise.all([
        tx.get(inviteRef),
        tx.get(profileRef),
      ]);

      if (!inviteSnap.exists()) {
        throw new Error('Convite não encontrado. Confira o código digitado.');
      }

      const invite = inviteSnap.data() as CoupleInviteRecord;
      const previous = profileSnap.exists()
        ? (profileSnap.data() as Partial<StoredUserAuthProfile>)
        : undefined;

      if (invite.status !== 'pending') {
        throw new Error(
          invite.status === 'revoked'
            ? 'Este código foi substituído ou revogado. Peça o código mais recente ao seu par.'
            : 'Este código já foi utilizado.'
        );
      }
      if (!Number.isFinite(invite.expiresAt) || invite.expiresAt <= Date.now()) {
        throw new Error('Este convite expirou (limite de 48h). Peça ao seu par para gerar um novo código.');
      }
      if (invite.inviterUid === uid) {
        throw new Error('Você não pode usar o próprio código de convite.');
      }

      previousHouseholdId =
        (params.currentHouseholdId && params.currentHouseholdId !== 'local-household'
          ? params.currentHouseholdId
          : '') ||
        previous?.householdId ||
        previous?.coupleId ||
        '';

      targetHid = invite.householdId;
      if (previousHouseholdId === targetHid) {
        throw new Error('Você já está conectado(a) a este Caixa Único.');
      }

      inviterName = cleanText(invite.inviterName, 'Pessoa 1');
      partnerDisplayName = cleanText(params.displayName, previous?.displayName || 'Pessoa 2');

      const targetHouseholdRef = doc(firestore, 'households', targetHid);

      nextProfileOut = {
        uid,
        email: cleanEmail(params.email, previous?.email || ''),
        displayName: partnerDisplayName,
        partnerRole: 'partner2',
        coupleId: targetHid,
        householdId: targetHid,
        createdAt: typeof previous?.createdAt === 'string' ? previous.createdAt : nowIso,
      };

      tx.update(inviteRef, {
        status: 'accepted',
        acceptedByUid: uid,
        acceptedAt: nowIso,
      });
      tx.update(targetHouseholdRef, {
        memberUids: arrayUnion(uid),
        activeInviteCode: null,
      });
      tx.set(profileRef, nextProfileOut);
    });
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, `couple_invites/${code}`);
    }
    throw err;
  }

  // Agora `uid` é membro confirmado de `households/{targetHid}`!
  const targetHouseholdRef = doc(firestore, 'households', targetHid);
  const targetCoupleRef = doc(firestore, 'couples', targetHid);

  let householdConfig = resolveHouseholdConfig({
    id: targetHid,
    memberUids: [uid],
  });

  try {
    const hhSnap = await getDocWithRetry(targetHouseholdRef);
    if (hhSnap.exists()) {
      const resolved = resolveHouseholdConfig({
        ...(hhSnap.data() as HouseholdConfig),
        id: targetHid,
      });
      const candidateTaxTokens = [
        ...(resolved.memberTaxIds || []),
        ...(params.taxId?.trim() ? [params.taxId.trim()] : []),
        partnerDisplayName,
      ]
        .map((v) => v.trim())
        .filter(Boolean);
      const dedupedTaxIds = Array.from(new Set(candidateTaxTokens)).slice(0, 4);
      const taxChanged =
        dedupedTaxIds.length !== resolved.memberTaxIds.length ||
        dedupedTaxIds.some((v, idx) => resolved.memberTaxIds[idx] !== v);

      householdConfig = { ...resolved, memberTaxIds: dedupedTaxIds };
      if (taxChanged) {
        await updateDoc(targetHouseholdRef, { memberTaxIds: dedupedTaxIds }).catch(() => {});
      }
    }
  } catch {
    // Non-fatal; listener will reconcile
  }

  let couple: CoupleAccountData = {
    id: targetHid,
    inviteCode: '',
    partner1Name: inviterName,
    partner2Name: partnerDisplayName,
    partner1Uid: householdConfig.memberUids.find((id) => id !== uid) || undefined,
    partner2Uid: uid,
    partner1Income: 0,
    partner2Income: 0,
    createdAt: nowIso,
  };

  try {
    const coupleSnap = await getDocWithRetry(targetCoupleRef);
    if (coupleSnap.exists()) {
      const cData = coupleSnap.data();
      couple = mapCoupleDocToAccountData(targetHid, {
        ...cData,
        partner2Uid: uid,
        partner2Name:
          cData.partner2Name && cData.partner2Name !== 'Aguardando Par...'
            ? cData.partner2Name
            : partnerDisplayName,
        inviteCode: '',
      });
      await updateDoc(targetCoupleRef, {
        partner2Uid: uid,
        partner2Name: couple.partner2Name,
        inviteCode: '',
        updatedAt: nowIso,
        lastUpdatedBy: uid,
      }).catch(() => {});
    }
  } catch {
    // Household works even without legacy couple doc
  }

  // Migrar dados provisórios do workspace anterior (nunca lê /users/{outroUid}/allowance_*)
  let migratedCount = 0;
  if (
    previousHouseholdId &&
    previousHouseholdId !== targetHid &&
    previousHouseholdId !== 'local-household'
  ) {
    const subcollections = [
      'transactions',
      'shifts',
      'installment_plans',
      'goals',
      'budget_cycles',
      'shared_allowance_expenses',
      'goal_contributions',
    ] as const;

    for (const sub of subcollections) {
      migratedCount += await migrateSubcollectionRecords(
        firestore,
        previousHouseholdId,
        targetHid,
        sub
      );
    }

    // Revoke any pending invites on old provisional household & detach if needed
    try {
      const oldPendingQ = query(
        collection(firestore, 'couple_invites'),
        where('inviterUid', '==', uid),
        where('householdId', '==', previousHouseholdId),
        where('status', '==', 'pending')
      );
      const oldPendingSnap = await getDocs(oldPendingQ);
      for (const d of oldPendingSnap.docs) {
        await updateDoc(doc(firestore, 'couple_invites', d.id), { status: 'revoked' }).catch(() => {});
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  return {
    couple,
    profile: nextProfileOut,
    householdConfig,
    migratedCount,
    previousHouseholdId: previousHouseholdId || undefined,
  };
}

export async function createInviteCodeClientSide(
  firestore: Firestore,
  uid: string,
  coupleId: string
): Promise<{ inviteCode: string }> {
  const invite = await generateCoupleInvite(firestore, {
    uid,
    currentHouseholdId: coupleId,
  });
  return { inviteCode: invite.code };
}

export async function joinCoupleClientSide(
  firestore: Firestore,
  uid: string,
  email: string | null | undefined,
  displayName: string | null | undefined,
  rawInviteCode: string
): Promise<CoupleSessionPayload> {
  const result = await acceptCoupleInviteAndMerge(firestore, {
    uid,
    email,
    displayName,
    inviteCode: rawInviteCode,
  });
  return {
    couple: result.couple,
    profile: result.profile,
  };
}

export async function leaveCoupleClientSide(
  firestore: Firestore,
  uid: string,
  coupleId: string
): Promise<void> {
  if (!uid || !coupleId) {
    throw new Error('Vínculo não encontrado para desvincular.');
  }
  const coupleRef = doc(firestore, 'couples', coupleId);
  const hhRef = doc(firestore, 'households', coupleId);
  const profileRef = doc(firestore, 'users', uid);

  // Revoke any pending invites authored by this user
  try {
    const pendingQ = query(
      collection(firestore, 'couple_invites'),
      where('inviterUid', '==', uid),
      where('householdId', '==', coupleId),
      where('status', '==', 'pending')
    );
    const pendingSnap = await getDocs(pendingQ);
    for (const invDoc of pendingSnap.docs) {
      await updateDoc(doc(firestore, 'couple_invites', invDoc.id), { status: 'revoked' }).catch(() => {});
    }
  } catch {
    // Ignore if mock/offline
  }

  try {
    await runTransaction(firestore, async (tx) => {
      const [coupleSnap, hhSnap] = await Promise.all([
        tx.get(coupleRef),
        tx.get(hhRef),
      ]);
      const couple = coupleSnap.exists() ? coupleSnap.data() : null;
      const hh = hhSnap.exists() ? (hhSnap.data() as HouseholdConfig) : null;

      const isCoupleMember =
        couple && (couple.partner1Uid === uid || couple.partner2Uid === uid);
      const isHhMember = hh && Array.isArray(hh.memberUids) && hh.memberUids.includes(uid);

      if (!isCoupleMember && !isHhMember) {
        throw new Error('Não foi possível sair do casal.');
      }

      if (coupleSnap.exists()) {
        tx.update(coupleRef, {
          departedMembers: { ...((couple?.departedMembers as Record<string, boolean>) || {}), [uid]: true },
        });
      }

      if (hhSnap.exists() && hh) {
        const remainingMembers = hh.memberUids.filter((id) => id !== uid);
        if (remainingMembers.length >= 1) {
          tx.update(hhRef, {
            memberUids: remainingMembers,
            activeInviteCode: null,
          });
        }
      }

      tx.update(profileRef, { coupleId: '', householdId: '', partnerRole: '' });
    });
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, `households/${coupleId}`);
    }
    throw err;
  }
}
