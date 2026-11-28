import {
  collection,
  doc,
  getDoc,
  runTransaction,
  type Firestore,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type { CoupleAccountData, UserAuthProfile } from '../types/finance';
import { handleFirestoreError, OperationType } from './v23Firestore';

type StoredUserAuthProfile = UserAuthProfile & {
  householdId?: string;
  createdAt?: string;
};

export interface CoupleSessionPayload {
  couple: CoupleAccountData;
  profile: UserAuthProfile;
  created?: boolean;
}

export interface ProvisionCoupleNames {
  displayName?: string;
  partner1Name?: string;
  partner2Name?: string;
}

const cleanText = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : fallback;

const URL_SAFE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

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

export async function hashInviteCode(code: string): Promise<string> {
  const normalized = code.trim();
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const data = new TextEncoder().encode(normalized);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hex hash if Web Crypto subtle is unavailable in a test environment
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

/**
 * Garante 100% client-side que o usuário autenticado tenha perfil em `/users/{uid}`
 * e vínculo com `/couples/{coupleId}` (preservando integralmente contas e dados legados existentes).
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
    const existingData = existingProfileSnap.data() as UserAuthProfile & { householdId?: string };
    if (existingData.coupleId) {
      const coupleRef = doc(firestore, 'couples', existingData.coupleId);
      let coupleSnap;
      try {
        coupleSnap = await getDocWithRetry(coupleRef);
      } catch (err) {
        if (isPermissionError(err)) {
          handleFirestoreError(err, OperationType.GET, `couples/${existingData.coupleId}`);
        }
        throw err;
      }
      if (coupleSnap.exists()) {
        const cData = coupleSnap.data();
        return {
          created: false,
          profile: existingData,
          couple: {
            id: cData.id || coupleSnap.id,
            inviteCode: typeof cData.inviteCode === 'string' ? cData.inviteCode : '',
            partner1Name: cleanText(cData.partner1Name, 'Pessoa 1'),
            partner2Name: cleanText(cData.partner2Name, 'Pessoa 2'),
            partner1Uid: typeof cData.partner1Uid === 'string' ? cData.partner1Uid : undefined,
            partner2Uid: typeof cData.partner2Uid === 'string' ? cData.partner2Uid : undefined,
            partner1Income: typeof cData.partner1Income === 'number' ? cData.partner1Income : 0,
            partner2Income: typeof cData.partner2Income === 'number' ? cData.partner2Income : 0,
            createdAt: typeof cData.createdAt === 'string' ? cData.createdAt : new Date().toISOString(),
          },
        };
      }
    }
  }

  const coupleRef = doc(collection(firestore, 'couples'));
  const inviteCode = generateInviteCode(24);
  const codeHash = await hashInviteCode(inviteCode);
  const inviteRef = doc(firestore, 'coupleInvites', codeHash);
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
    inviteCode,
    createdAt: nowIso,
  };

  try {
    const profileResult = await runTransaction(firestore, async (tx) => {
      const latestSnap = await tx.get(profileRef);
      const oldData = latestSnap.exists()
        ? (latestSnap.data() as Partial<StoredUserAuthProfile>)
        : undefined;

      if (oldData?.coupleId) {
        const existingCoupleSnap = await tx.get(doc(firestore, 'couples', oldData.coupleId));
        if (existingCoupleSnap.exists()) {
          const cData = existingCoupleSnap.data();
          return {
            created: false,
            profile: oldData as UserAuthProfile,
            couple: {
              id: cData.id || existingCoupleSnap.id,
              inviteCode: typeof cData.inviteCode === 'string' ? cData.inviteCode : '',
              partner1Name: cleanText(cData.partner1Name, 'Pessoa 1'),
              partner2Name: cleanText(cData.partner2Name, 'Pessoa 2'),
              partner1Uid: typeof cData.partner1Uid === 'string' ? cData.partner1Uid : undefined,
              partner2Uid: typeof cData.partner2Uid === 'string' ? cData.partner2Uid : undefined,
              partner1Income: typeof cData.partner1Income === 'number' ? cData.partner1Income : 0,
              partner2Income: typeof cData.partner2Income === 'number' ? cData.partner2Income : 0,
              createdAt: typeof cData.createdAt === 'string' ? cData.createdAt : nowIso,
            },
          } satisfies CoupleSessionPayload;
        }
      }

      const nextProfile: StoredUserAuthProfile = {
        uid,
        email: cleanText(user.email, oldData?.email || ''),
        displayName: cleanText(oldData?.displayName, displayName),
        partnerRole: 'partner1',
        coupleId: coupleRef.id,
        householdId: coupleRef.id,
        createdAt: typeof oldData?.createdAt === 'string' ? oldData.createdAt : nowIso,
      };

      tx.set(coupleRef, {
        ...newCouple,
        schemaVersion: 2,
      });
      tx.set(profileRef, nextProfile);
      tx.set(inviteRef, {
        coupleId: coupleRef.id,
        createdBy: uid,
        expiresAt: Date.now() + 48 * 60 * 60 * 1000,
        used: false,
      });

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

export async function createInviteCodeClientSide(
  firestore: Firestore,
  uid: string,
  coupleId: string
): Promise<{ inviteCode: string }> {
  if (!uid || !coupleId) {
    throw new Error('Vínculo do casal não encontrado para gerar convite.');
  }
  const newCode = generateInviteCode(24);
  const newHash = await hashInviteCode(newCode);
  const coupleRef = doc(firestore, 'couples', coupleId);
  const newInviteRef = doc(firestore, 'coupleInvites', newHash);

  const preSnap = await getDocWithRetry(coupleRef);
  const oldCode = typeof preSnap.data()?.inviteCode === 'string' ? preSnap.data()?.inviteCode : '';
  const oldInviteRef = oldCode ? doc(firestore, 'coupleInvites', await hashInviteCode(oldCode)) : null;

  try {
    await runTransaction(firestore, async (tx) => {
      const coupleSnap = await tx.get(coupleRef);
      const oldInviteSnap = oldInviteRef ? await tx.get(oldInviteRef) : null;
      const couple = coupleSnap.data();

      if (!couple || couple.partner1Uid !== uid || couple.partner2Uid) {
        throw new Error('Não foi possível gerar o convite para este casal.');
      }
      if (oldInviteRef && oldInviteSnap?.exists()) {
        tx.update(oldInviteRef, { revoked: true });
      }
      tx.set(newInviteRef, {
        coupleId,
        createdBy: uid,
        expiresAt: Date.now() + 48 * 60 * 60 * 1000,
        used: false,
      });
      tx.update(coupleRef, { inviteCode: newCode });
    });
    return { inviteCode: newCode };
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, `couples/${coupleId}`);
    }
    throw err;
  }
}

export async function joinCoupleClientSide(
  firestore: Firestore,
  uid: string,
  email: string | null | undefined,
  displayName: string | null | undefined,
  rawInviteCode: string
): Promise<CoupleSessionPayload> {
  const code = rawInviteCode.trim();
  if (!/^[\w-]{6,128}$/.test(code)) {
    throw new Error('Convite inválido ou expirado.');
  }

  const codeHash = await hashInviteCode(code);
  const inviteRef = doc(firestore, 'coupleInvites', codeHash);
  const profileRef = doc(firestore, 'users', uid);

  try {
    return await runTransaction(firestore, async (tx) => {
      const [inviteSnap, profileSnap] = await Promise.all([
        tx.get(inviteRef),
        tx.get(profileRef),
      ]);
      const invite = inviteSnap.data();
      const previous = profileSnap.data() as Partial<StoredUserAuthProfile> | undefined;

      if (!invite || invite.used || invite.revoked || invite.expiresAt < Date.now() || previous?.coupleId) {
        throw new Error('Convite inválido, expirado ou já utilizado. Confira seu vínculo atual.');
      }

      const coupleRef = doc(firestore, 'couples', invite.coupleId);
      const coupleSnap = await tx.get(coupleRef);
      const data = coupleSnap.data();

      if (!data || data.partner2Uid || data.partner1Uid === uid || data.partner1Uid !== invite.createdBy) {
        throw new Error('Convite inválido, expirado ou já utilizado. Confira seu vínculo atual.');
      }

      const nextCouple: CoupleAccountData = {
        id: coupleSnap.id,
        inviteCode: '',
        partner1Name: cleanText(data.partner1Name, 'Pessoa 1'),
        partner2Name: cleanText(data.partner2Name, 'Pessoa 2'),
        partner1Uid: typeof data.partner1Uid === 'string' ? data.partner1Uid : undefined,
        partner2Uid: uid,
        partner1Income: typeof data.partner1Income === 'number' ? data.partner1Income : 0,
        partner2Income: typeof data.partner2Income === 'number' ? data.partner2Income : 0,
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
      };

      const nextProfile: StoredUserAuthProfile = {
        uid,
        email: cleanText(email, previous?.email || ''),
        displayName: cleanText(displayName, nextCouple.partner2Name || 'Pessoa 2'),
        partnerRole: 'partner2',
        coupleId: coupleSnap.id,
        householdId: coupleSnap.id,
        createdAt: typeof previous?.createdAt === 'string' ? previous.createdAt : new Date().toISOString(),
      };

      tx.update(coupleRef, { partner2Uid: uid, inviteCode: '' });
      tx.set(profileRef, nextProfile);
      tx.update(inviteRef, { used: true, usedBy: uid });

      return { couple: nextCouple, profile: nextProfile };
    });
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, `coupleInvites/${codeHash}`);
    }
    throw err;
  }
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
  const profileRef = doc(firestore, 'users', uid);

  const preSnap = await getDocWithRetry(coupleRef);
  const oldCode = typeof preSnap.data()?.inviteCode === 'string' ? preSnap.data()?.inviteCode : '';
  const oldInviteRef = oldCode ? doc(firestore, 'coupleInvites', await hashInviteCode(oldCode)) : null;

  try {
    await runTransaction(firestore, async (tx) => {
      const coupleSnap = await tx.get(coupleRef);
      const oldInviteSnap = oldInviteRef ? await tx.get(oldInviteRef) : null;
      const couple = coupleSnap.data();

      if (!couple || (couple.partner1Uid !== uid && couple.partner2Uid !== uid)) {
        throw new Error('Não foi possível sair do casal.');
      }

      tx.update(coupleRef, {
        departedMembers: { ...(couple.departedMembers || {}), [uid]: true },
      });
      tx.update(profileRef, { coupleId: '', partnerRole: '' });
      if (oldInviteRef && oldInviteSnap?.exists()) {
        tx.update(oldInviteRef, { revoked: true });
      }
    });
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, `couples/${coupleId}`);
    }
    throw err;
  }
}
