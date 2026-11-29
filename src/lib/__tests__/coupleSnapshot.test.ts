import { describe, expect, it } from 'vitest';
import { commitCoupleHeaderPatchTransaction, rebaseCoupleHeaderSnapshot, serializeFinancialParametersBackup, parseFinancialParametersBackup } from '../coupleSnapshot';
import type { Firestore } from 'firebase/firestore';

describe('concurrent couple header edits', () => {
  it('rejects a concurrent creation of a field absent from the baseline', async () => {
    const remote = { expectedYieldAnnual: 5 };
    let written = false;
    const outcome = await commitCoupleHeaderPatchTransaction(
      {} as Firestore,
      'couple',
      {},
      { expectedYieldAnnual: 3 },
      {
        authoredByUid: 'user-a',
        runTransactionFn: async (_db, callback) => callback({
          get: async () => ({ exists: () => true, data: () => remote }),
          update: () => { written = true; },
        }),
      },
    );
    expect(outcome.status).toBe('conflict');
    expect(outcome.conflictingFields).toEqual(['expectedYieldAnnual']);
    expect(written).toBe(false);
  });

  it('retains the local and remote values for explicit conflict resolution', () => {
    const result = rebaseCoupleHeaderSnapshot(
      { expectedYieldAnnual: 6, partner1Name: 'A', partner2Name: 'B' },
      { expectedYieldAnnual: 3, partner1Name: 'Local', partner2Name: 'B' },
      { expectedYieldAnnual: 5, partner1Name: 'A', partner2Name: 'Remote' },
    );
    expect(result.conflicts.expectedYieldAnnual).toEqual({ baseline: 6, local: 3, remote: 5 });
    expect(result.merged).toMatchObject({ expectedYieldAnnual: 5, partner1Name: 'Local', partner2Name: 'Remote' });
    expect(result.nextBaseline.expectedYieldAnnual).toBe(5);
  });
});

describe('financial parameter backup', () => {
  it('round-trips explicit zero and absent values without including unrelated profile fields', () => {
    const raw = serializeFinancialParametersBackup({ expectedYieldAnnual: 0, partner1Name: 'private' });
    expect(JSON.parse(raw)).toEqual({ schemaVersion: 1, parameters: { expectedYieldAnnual: 0 } });
    expect(parseFinancialParametersBackup(raw)).toEqual({ expectedYieldAnnual: 0 });
    expect(parseFinancialParametersBackup(serializeFinancialParametersBackup({ emergencyReserveMonthsTarget: 9 })))
      .toEqual({ emergencyReserveMonthsTarget: 9 });
    expect(parseFinancialParametersBackup(serializeFinancialParametersBackup({}))).toEqual({});
  });

  it('rejects malformed, oversized, extra, or invalid financial parameters', () => {
    for (const raw of [
      'invalid', ' '.repeat(4097),
      JSON.stringify({ schemaVersion: 2, parameters: {} }),
      JSON.stringify({ schemaVersion: 1, parameters: { expectedYieldAnnual: '0' } }),
      JSON.stringify({ schemaVersion: 1, parameters: { expectedYieldAnnual: 101 } }),
      JSON.stringify({ schemaVersion: 1, parameters: { emergencyReserveMonthsTarget: 0 } }),
      JSON.stringify({ schemaVersion: 1, parameters: { partner1Name: 'x' } }),
    ]) expect(() => parseFinancialParametersBackup(raw)).toThrow();
    expect(() => serializeFinancialParametersBackup({ expectedYieldAnnual: NaN })).toThrow();
  });
});
