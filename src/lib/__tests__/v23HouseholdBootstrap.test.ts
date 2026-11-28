import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../firebase', () => ({ db: {}, auth: {} }));

import { ensureHouseholdForCouple } from '../v23Firestore';
import { resolveHouseholdConfig } from '../../domain/waterfallEngine';

const store = new Map<string, Record<string, unknown>>();
let setDocCalls = 0;

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => ({ path: name }),
  doc: (_db: unknown, ...segments: string[]) => {
    const path = segments.join('/');
    return { path, id: path.split('/').pop() || '' };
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
  setDoc: async (ref: { path: string }, value: Record<string, unknown>) => {
    setDocCalls += 1;
    store.set(ref.path, structuredClone(value));
  },
  updateDoc: async () => undefined,
  onSnapshot: () => () => undefined,
  writeBatch: () => ({ set: () => undefined, commit: async () => undefined }),
}));

describe('ensureHouseholdForCouple', () => {
  beforeEach(() => {
    store.clear();
    setDocCalls = 0;
  });

  it('creates missing households/{coupleId} document for legacy couples and enforces rules volumetric caps', async () => {
    const result = await ensureHouseholdForCouple({} as any, {
      householdId: 'o6TzgGt2i2MtE0hnAKUn',
      currentUid: 'n5kdoDzbIGX60OjIa8Isqlj0Mh53',
      memberUids: ['uid-partner-1', 'n5kdoDzbIGX60OjIa8Isqlj0Mh53'],
      fallbackConfig: resolveHouseholdConfig({
        id: 'o6TzgGt2i2MtE0hnAKUn',
        memberTaxIds: ['111.111.111-11', '222.222.222-22', 'Partner A', 'Partner B', 'Extra 5'],
        shieldFloorMonths: 4,
        shieldTargetMonths: 150,
      }),
    });

    expect(setDocCalls).toBe(1);
    expect(result.memberUids).toEqual(['uid-partner-1', 'n5kdoDzbIGX60OjIa8Isqlj0Mh53']);

    const saved = store.get('households/o6TzgGt2i2MtE0hnAKUn');
    expect(saved).toBeDefined();
    expect(saved?.memberUids).toEqual(['uid-partner-1', 'n5kdoDzbIGX60OjIa8Isqlj0Mh53']);
    expect((saved?.memberTaxIds as string[]).length).toBe(4);
    expect(saved?.shieldTargetMonths).toBe(120);
  });

  it('syncs a newly joined partner into existing households/{coupleId} while preserving saved rules', async () => {
    store.set(
      'households/hh-couple-1',
      resolveHouseholdConfig({
        id: 'hh-couple-1',
        memberUids: ['uid-p1'],
        memberTaxIds: ['111.111.111-11'],
        cycleStartDay: 5,
        allowanceFloor: 900,
        allowanceCap: 3500,
      }) as unknown as Record<string, unknown>
    );

    const synced = await ensureHouseholdForCouple({} as any, {
      householdId: 'hh-couple-1',
      currentUid: 'uid-p2',
      memberUids: ['uid-p1', 'uid-p2'],
      fallbackConfig: resolveHouseholdConfig({ id: 'hh-couple-1' }),
    });

    expect(setDocCalls).toBe(1);
    expect(synced.memberUids).toEqual(['uid-p1', 'uid-p2']);
    expect(synced.cycleStartDay).toBe(5);
    expect(synced.allowanceFloor).toBe(900);
    expect(store.get('households/hh-couple-1')?.memberUids).toEqual(['uid-p1', 'uid-p2']);
  });

  it('does not rewrite Firestore when current member is already registered', async () => {
    store.set(
      'households/hh-ready',
      resolveHouseholdConfig({
        id: 'hh-ready',
        memberUids: ['uid-p1', 'uid-p2'],
      }) as unknown as Record<string, unknown>
    );

    const result = await ensureHouseholdForCouple({} as any, {
      householdId: 'hh-ready',
      currentUid: 'uid-p2',
      memberUids: ['uid-p1', 'uid-p2'],
      fallbackConfig: resolveHouseholdConfig({ id: 'hh-ready' }),
    });

    expect(setDocCalls).toBe(0);
    expect(result.memberUids).toEqual(['uid-p1', 'uid-p2']);
  });
});
