import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../firebase', () => ({ db: {}, auth: {} }));

import {
  ensureUserAndCoupleClientSide,
  ensureHouseholdBeforeInvite,
  generateCoupleInvite,
  getActivePendingInviteForHousehold,
  previewCoupleInvite,
  acceptCoupleInviteAndMerge,
  leaveCoupleClientSide,
  createInviteCodeClientSide,
  joinCoupleClientSide,
  hashInviteCode,
  generateInviteCode,
  generateReadableInviteCode,
  normalizeCoupleInviteCode,
  isPermissionError,
  isTransientOfflineError,
} from '../clientCouples';

const store = new Map<string, Record<string, unknown>>();
let autoIdCounter = 0;

function applyFieldTransform(currentValue: unknown, incomingValue: unknown): unknown {
  if (
    incomingValue &&
    typeof incomingValue === 'object' &&
    '__arrayUnion' in (incomingValue as Record<string, unknown>)
  ) {
    const items = (incomingValue as { __arrayUnion: unknown[] }).__arrayUnion;
    const base = Array.isArray(currentValue) ? [...currentValue] : [];
    for (const item of items) {
      if (!base.includes(item)) base.push(item);
    }
    return base;
  }
  return structuredClone(incomingValue);
}

function mergePatch(
  current: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const next = structuredClone(current);
  for (const [k, v] of Object.entries(patch)) {
    next[k] = applyFieldTransform(next[k], v);
  }
  return next;
}

vi.mock('firebase/firestore', () => {
  const makeRef = (path: string) => ({ path, id: path.split('/').pop() || '' });
  const makeSnap = (path: string, data: Record<string, unknown> | undefined) => ({
    id: path.split('/').pop() || '',
    ref: makeRef(path),
    exists: () => data !== undefined,
    data: () => (data ? structuredClone(data) : undefined),
  });

  return {
    arrayUnion: (...elements: unknown[]) => ({ __arrayUnion: elements }),
    collection: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
    where: (field: string, op: string, value: unknown) => ({ field, op, value }),
    query: (colRef: { path: string }, ...filters: Array<{ field: string; op: string; value: unknown }>) => ({
      path: colRef.path,
      filters,
    }),
    doc: (dbOrCol: any, ...segments: string[]) => {
      if (segments.length === 0 && dbOrCol?.path) {
        autoIdCounter += 1;
        return makeRef(`${dbOrCol.path}/auto-${autoIdCounter}`);
      }
      return makeRef(segments.join('/'));
    },
    getDoc: async (ref: { path: string }) => makeSnap(ref.path, store.get(ref.path)),
    getDocFromServer: async (ref: { path: string }) => makeSnap(ref.path, store.get(ref.path)),
    getDocs: async (target: {
      path: string;
      filters?: Array<{ field: string; op: string; value: unknown }>;
    }) => {
      const prefix = `${target.path}/`;
      const docs: Array<ReturnType<typeof makeSnap>> = [];
      for (const [path, val] of store.entries()) {
        if (!path.startsWith(prefix)) continue;
        const remainder = path.slice(prefix.length);
        if (remainder.includes('/')) continue;
        const matches = (target.filters || []).every((f) =>
          f.op === '==' ? val[f.field] === f.value : true
        );
        if (matches) {
          docs.push(makeSnap(path, val));
        }
      }
      return {
        empty: docs.length === 0,
        docs,
        forEach: (cb: (d: ReturnType<typeof makeSnap>) => void) => docs.forEach(cb),
      };
    },
    setDoc: async (ref: { path: string }, value: Record<string, unknown>) => {
      store.set(ref.path, structuredClone(value));
    },
    updateDoc: async (ref: { path: string }, patch: Record<string, unknown>) => {
      const current = store.get(ref.path) ?? {};
      store.set(ref.path, mergePatch(current, patch));
    },
    writeBatch: () => {
      const ops: Array<{ path: string; value: Record<string, unknown> }> = [];
      return {
        set: (ref: { path: string }, value: Record<string, unknown>) => {
          ops.push({ path: ref.path, value: structuredClone(value) });
        },
        commit: async () => {
          for (const op of ops) {
            store.set(op.path, op.value);
          }
        },
      };
    },
    runTransaction: async (_db: unknown, fn: (tx: any) => Promise<any>) => {
      const staged = new Map<string, Record<string, unknown>>();
      const tx = {
        get: async (ref: { path: string }) => {
          const data = staged.has(ref.path) ? staged.get(ref.path) : store.get(ref.path);
          return makeSnap(ref.path, data);
        },
        set: (ref: { path: string }, value: Record<string, unknown>) => {
          staged.set(ref.path, structuredClone(value));
        },
        update: (ref: { path: string }, patch: Record<string, unknown>) => {
          const current = staged.get(ref.path) ?? store.get(ref.path) ?? {};
          staged.set(ref.path, mergePatch(current, patch));
        },
      };
      const result = await fn(tx);
      for (const [k, v] of staged.entries()) {
        store.set(k, v);
      }
      return result;
    },
  };
});

describe('clientCouples — Protocolo D.0 (100% client-side invite, merge & privacy)', () => {
  beforeEach(() => {
    store.clear();
    autoIdCounter = 0;
  });

  it('preserves existing legacy user profile and couple workspace without overwriting data', async () => {
    store.set('users/uid-legacy', {
      uid: 'uid-legacy',
      email: 'matheus@exemplo.com',
      displayName: 'Matheus',
      coupleId: 'couple-legacy-123',
      householdId: 'couple-legacy-123',
      partnerRole: 'partner1',
      createdAt: '2025-01-10T12:00:00.000Z',
    });
    store.set('couples/couple-legacy-123', {
      id: 'couple-legacy-123',
      partner1Uid: 'uid-legacy',
      partner2Uid: 'uid-parceira',
      partner1Name: 'Matheus',
      partner2Name: 'Ana',
      partner1Income: 12000,
      partner2Income: 9500,
      inviteCode: '',
      createdAt: '2025-01-10T12:00:00.000Z',
    });
    store.set('households/couple-legacy-123', {
      id: 'couple-legacy-123',
      memberUids: ['uid-legacy', 'uid-parceira'],
    });

    const session = await ensureUserAndCoupleClientSide({} as any, {
      uid: 'uid-legacy',
      email: 'matheus@exemplo.com',
      displayName: 'Matheus Novo',
    });

    expect(session.created).toBe(false);
    expect(session.profile.coupleId).toBe('couple-legacy-123');
    expect(session.couple.partner1Name).toBe('Matheus');
    expect(session.couple.partner2Name).toBe('Ana');
    expect(session.couple.partner1Income).toBe(12000);
  });

  it('creates missing household via ensureHouseholdBeforeInvite and generates JNT-XXXX invite with 48h TTL', async () => {
    // Usuário solo sem documento em /households ainda
    const ensured = await ensureHouseholdBeforeInvite({} as any, {
      uid: 'uid-solo',
      email: 'matheus@junto.app',
      displayName: 'Matheus',
    });
    expect(ensured.created).toBe(true);
    expect(ensured.config.memberUids).toEqual(['uid-solo']);
    expect(store.get(`households/${ensured.householdId}`)).toBeDefined();

    const firstInvite = await generateCoupleInvite({} as any, {
      uid: 'uid-solo',
      inviterName: 'Matheus',
      inviterEmail: 'matheus@junto.app',
      currentHouseholdId: ensured.householdId,
    });

    expect(firstInvite.code).toMatch(/^JNT-[A-Z2-9]{4}$/);
    expect(firstInvite.code).not.toMatch(/[01OI]/);
    expect(firstInvite.status).toBe('pending');
    expect(firstInvite.expiresAt).toBeGreaterThan(Date.now() + 47 * 3600 * 1000);
    expect(store.get(`households/${ensured.householdId}`)?.activeInviteCode).toBe(firstInvite.code);

    const activeLookup = await getActivePendingInviteForHousehold(
      {} as any,
      'uid-solo',
      ensured.householdId,
      firstInvite.code
    );
    expect(activeLookup?.code).toBe(firstInvite.code);

    // Gerar segundo código revoga automaticamente o primeiro
    const secondInvite = await generateCoupleInvite({} as any, {
      uid: 'uid-solo',
      inviterName: 'Matheus',
      inviterEmail: 'matheus@junto.app',
      currentHouseholdId: ensured.householdId,
    });
    expect(secondInvite.code).not.toBe(firstInvite.code);
    expect(store.get(`couple_invites/${firstInvite.code}`)?.status).toBe('revoked');
    expect(store.get(`couple_invites/${secondInvite.code}`)?.status).toBe('pending');
    expect(store.get(`households/${ensured.householdId}`)?.activeInviteCode).toBe(
      secondInvite.code
    );
  });

  it('validates preview and executes atomic merge migrating Partner B provisional data while preserving private allowance', async () => {
    // Parceiro A provisionado
    const sessionA = await ensureUserAndCoupleClientSide({} as any, {
      uid: 'uid-a',
      email: 'a@junto.app',
      displayName: 'Matheus',
    });
    const invite = await generateCoupleInvite({} as any, {
      uid: 'uid-a',
      inviterName: 'Matheus',
      inviterEmail: 'a@junto.app',
      currentHouseholdId: sessionA.couple.id,
    });

    // Parceiro B já possui workspace solo provisório + dados + mesada privada
    const sessionB = await ensureUserAndCoupleClientSide({} as any, {
      uid: 'uid-b',
      email: 'b@junto.app',
      displayName: 'Ana Luiza',
    });
    const provisionalHidB = sessionB.couple.id;
    store.set(`households/${provisionalHidB}/transactions/tx-b1`, {
      title: 'Mercado da semana',
      bucket: 'groceries',
      amount: 320,
      date: '2026-11-12',
      paidByUid: 'uid-b',
      cycleId: '2026_11',
    });
    store.set(`households/${provisionalHidB}/goals/goal_escudo_principal`, {
      title: 'Escudo do Casal',
      pillar: 'shield',
      targetAmount: 30000,
      currentAmount: 0,
    });
    store.set(`households/${provisionalHidB}/goals/goal-viagem`, {
      title: 'Viagem Itália',
      pillar: 'dreams',
      targetAmount: 15000,
      currentAmount: 2500,
    });
    store.set('users/uid-b/allowance_wallets/2026_11', {
      closingBalance: 980,
      soloSpent: 120,
    });
    store.set('users/uid-b/allowance_expenses/priv-b1', {
      title: 'Livro pessoal',
      amount: 120,
      cycleId: '2026_11',
    });

    // Preview válido
    const preview = await previewCoupleInvite({} as any, invite.code.toLowerCase(), 'uid-b');
    expect(preview.inviterName).toBe('Matheus');

    // Bloqueia auto-aceite
    await expect(previewCoupleInvite({} as any, invite.code, 'uid-a')).rejects.toThrow(
      /próprio código/i
    );

    // Aceite e fusão atômica
    const mergeResult = await acceptCoupleInviteAndMerge({} as any, {
      uid: 'uid-b',
      email: 'b@junto.app',
      displayName: 'Ana Luiza',
      taxId: '222.333.444-55',
      currentHouseholdId: provisionalHidB,
      inviteCode: invite.code,
    });

    expect(mergeResult.couple.id).toBe(sessionA.couple.id);
    expect(mergeResult.profile.coupleId).toBe(sessionA.couple.id);
    expect(mergeResult.profile.partnerRole).toBe('partner2');
    expect(mergeResult.householdConfig.memberUids).toEqual(['uid-a', 'uid-b']);
    expect(mergeResult.migratedCount).toBe(2); // tx-b1 + goal-viagem (goal_escudo_principal vazio ignorado)

    // Dados compartilhados migrados sem duplicar o escudo vazio
    expect(store.get(`households/${sessionA.couple.id}/transactions/tx-b1`)?.title).toBe(
      'Mercado da semana'
    );
    expect(store.get(`households/${sessionA.couple.id}/goals/goal-viagem`)?.currentAmount).toBe(
      2500
    );
    expect(
      store.get(`households/${sessionA.couple.id}/goals/goal_escudo_principal`)
    ).toBeUndefined();

    // Convite marcado como aceito e código ativo limpo
    expect(store.get(`couple_invites/${invite.code}`)?.status).toBe('accepted');
    expect(store.get(`couple_invites/${invite.code}`)?.acceptedByUid).toBe('uid-b');
    expect(store.get(`households/${sessionA.couple.id}`)?.activeInviteCode).toBeNull();

    // Mesada privada do Parceiro B preservada intacta no seu uid
    expect(store.get('users/uid-b/allowance_wallets/2026_11')?.closingBalance).toBe(980);
    expect(store.get('users/uid-b/allowance_expenses/priv-b1')?.title).toBe('Livro pessoal');
    expect(
      store.get(`households/${sessionA.couple.id}/allowance_expenses/priv-b1`)
    ).toBeUndefined();

    // Reutilização do código falha
    await expect(
      acceptCoupleInviteAndMerge({} as any, {
        uid: 'uid-c',
        inviteCode: invite.code,
      })
    ).rejects.toThrow(/utilizado/i);

    // Desvinculação limpa memberUids no household e perfil do usuário
    await leaveCoupleClientSide({} as any, 'uid-b', sessionA.couple.id);
    expect(store.get(`households/${sessionA.couple.id}`)?.memberUids).toEqual(['uid-a']);
    expect((store.get(`couples/${sessionA.couple.id}`) as any).departedMembers['uid-b']).toBe(true);
    expect((store.get('users/uid-b') as any).coupleId).toBe('');
  });

  it('supports backward-compatible createInviteCodeClientSide and joinCoupleClientSide wrappers', async () => {
    const p1 = await ensureUserAndCoupleClientSide({} as any, {
      uid: 'uid-p1',
      email: 'p1@junto.app',
      displayName: 'Par 1',
    });
    const { inviteCode } = await createInviteCodeClientSide({} as any, 'uid-p1', p1.couple.id);
    expect(inviteCode).toMatch(/^JNT-[A-Z2-9]{4}$/);

    const joined = await joinCoupleClientSide(
      {} as any,
      'uid-p2',
      'p2@junto.app',
      'Par 2',
      inviteCode
    );
    expect(joined.couple.partner2Uid).toBe('uid-p2');
    expect(joined.profile.coupleId).toBe(p1.couple.id);
  });

  it('rejects expired invites and formats codes cleanly', async () => {
    store.set('couple_invites/JNT-EXPD', {
      code: 'JNT-EXPD',
      householdId: 'hh-1',
      inviterUid: 'uid-1',
      inviterName: 'Matheus',
      inviterEmail: 'm@junto.app',
      status: 'pending',
      expiresAt: Date.now() - 1000,
      createdAt: new Date().toISOString(),
    });

    await expect(previewCoupleInvite({} as any, 'exPd', 'uid-2')).rejects.toThrow(/expirou/i);
    expect(normalizeCoupleInviteCode(' 8k4p ')).toBe('JNT-8K4P');
    expect(generateReadableInviteCode(4)).toMatch(/^JNT-[A-Z2-9]{4}$/);
    expect(generateInviteCode(24)).toHaveLength(24);
    expect(await hashInviteCode('abc')).toHaveLength(64);
    expect(isPermissionError({ code: 'permission-denied' })).toBe(true);
    expect(isPermissionError(new Error('Missing or insufficient permissions.'))).toBe(true);
    expect(isTransientOfflineError({ code: 'unavailable' })).toBe(true);
    expect(
      isTransientOfflineError(new Error('Failed to get document because the client is offline.'))
    ).toBe(true);
    expect(isPermissionError(new Error('network timeout'))).toBe(false);
  });
});
