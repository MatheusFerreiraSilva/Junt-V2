import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../firebase', () => ({ db: {}, auth: {} }));

import {
  ensureUserAndCoupleClientSide,
  createInviteCodeClientSide,
  joinCoupleClientSide,
  leaveCoupleClientSide,
  hashInviteCode,
  generateInviteCode,
  isPermissionError,
  isTransientOfflineError,
} from '../clientCouples';

const store = new Map<string, Record<string, unknown>>();
let autoIdCounter = 0;

vi.mock('firebase/firestore', () => {
  const makeRef = (path: string) => ({ path, id: path.split('/').pop() || '' });
  return {
    collection: (_db: unknown, name: string) => ({ path: name }),
    doc: (dbOrCol: any, ...segments: string[]) => {
      if (segments.length === 0 && dbOrCol?.path) {
        autoIdCounter += 1;
        return makeRef(`${dbOrCol.path}/auto-${autoIdCounter}`);
      }
      return makeRef(segments.join('/'));
    },
    getDoc: async (ref: { path: string }) => {
      const data = store.get(ref.path);
      return {
        id: ref.path.split('/').pop() || '',
        exists: () => data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
    getDocFromServer: async (ref: { path: string }) => {
      const data = store.get(ref.path);
      return {
        id: ref.path.split('/').pop() || '',
        exists: () => data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
    runTransaction: async (_db: unknown, fn: (tx: any) => Promise<any>) => {
      const staged = new Map<string, Record<string, unknown>>();
      const tx = {
        get: async (ref: { path: string }) => {
          const data = staged.has(ref.path) ? staged.get(ref.path) : store.get(ref.path);
          return {
            id: ref.path.split('/').pop() || '',
            exists: () => data !== undefined,
            data: () => (data ? structuredClone(data) : undefined),
          };
        },
        set: (ref: { path: string }, value: Record<string, unknown>) => {
          staged.set(ref.path, structuredClone(value));
        },
        update: (ref: { path: string }, patch: Record<string, unknown>) => {
          const current = staged.get(ref.path) ?? store.get(ref.path) ?? {};
          staged.set(ref.path, { ...structuredClone(current), ...structuredClone(patch) });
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

describe('clientCouples (100% client-side Firestore bootstrap & linking)', () => {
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
    expect(store.size).toBe(2);
  });

  it('provisions new user, couple, and hashed invite atomically in Firestore for first login', async () => {
    const session = await ensureUserAndCoupleClientSide(
      {} as any,
      {
        uid: 'uid-new-1',
        email: 'novo@junto.app',
        displayName: 'Dra. Clara',
      },
      { partner1Name: 'Dra. Clara', partner2Name: 'Aguardando Par...' }
    );

    expect(session.created).toBe(true);
    expect(session.profile.uid).toBe('uid-new-1');
    expect(session.profile.coupleId).toBe(session.couple.id);
    expect(session.couple.partner1Uid).toBe('uid-new-1');
    expect(session.couple.inviteCode).toHaveLength(24);

    const codeHash = await hashInviteCode(session.couple.inviteCode!);
    const inviteDoc = store.get(`coupleInvites/${codeHash}`);
    expect(inviteDoc).toMatchObject({
      coupleId: session.couple.id,
      createdBy: 'uid-new-1',
      used: false,
    });
  });

  it('regenerates invite code, revokes previous invite, allows partner to join, and supports unlinking', async () => {
    const created = await ensureUserAndCoupleClientSide({} as any, {
      uid: 'uid-p1',
      email: 'p1@junto.app',
      displayName: 'Par 1',
    });
    const oldCode = created.couple.inviteCode!;
    const oldHash = await hashInviteCode(oldCode);

    const { inviteCode: newCode } = await createInviteCodeClientSide(
      {} as any,
      'uid-p1',
      created.couple.id
    );
    expect(newCode).not.toBe(oldCode);
    expect(store.get(`coupleInvites/${oldHash}`)?.revoked).toBe(true);

    const joined = await joinCoupleClientSide(
      {} as any,
      'uid-p2',
      'p2@junto.app',
      'Par 2',
      newCode
    );
    expect(joined.couple.partner2Uid).toBe('uid-p2');
    expect(joined.couple.inviteCode).toBe('');
    expect(joined.profile.partnerRole).toBe('partner2');

    const newHash = await hashInviteCode(newCode);
    expect(store.get(`coupleInvites/${newHash}`)?.used).toBe(true);
    expect(store.get(`coupleInvites/${newHash}`)?.usedBy).toBe('uid-p2');

    await leaveCoupleClientSide({} as any, 'uid-p2', created.couple.id);
    expect((store.get(`couples/${created.couple.id}`) as any).departedMembers['uid-p2']).toBe(true);
    expect((store.get('users/uid-p2') as any).coupleId).toBe('');
  });

  it('classifies permission and transient offline errors accurately', () => {
    expect(generateInviteCode(24)).toHaveLength(24);
    expect(isPermissionError({ code: 'permission-denied' })).toBe(true);
    expect(isPermissionError(new Error('Missing or insufficient permissions.'))).toBe(true);
    expect(isTransientOfflineError({ code: 'unavailable' })).toBe(true);
    expect(
      isTransientOfflineError(new Error('Failed to get document because the client is offline.'))
    ).toBe(true);
    expect(isPermissionError(new Error('network timeout'))).toBe(false);
  });
});
