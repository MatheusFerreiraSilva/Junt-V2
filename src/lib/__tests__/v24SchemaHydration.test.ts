import { describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({ db: {}, auth: {} }));

import {
  normalizeCareerCostItem,
  normalizeCreditCardConfig,
  normalizeHouseholdConfigV24,
  normalizeHouseholdTransactionV24,
  normalizeInstallmentPlanV24,
  normalizeMedicalShiftV24,
  normalizePartnerCareerProfile,
  normalizeRuleProposal,
} from '../v23Persistence';
import { ENTITY_FIELDS } from '../entitySync';
import { COUPLE_HEADER_SYNC_KEYS, PRIVATE_APPEARANCE_KEYS } from '../coupleSnapshot';

describe('Schema v2.4 backward-compatible hydration & defaults (D.1–D.6)', () => {
  it('hydrates legacy v2.3 HouseholdConfig without optional v2.4 fields and preserves safe defaults', () => {
    const legacyDoc = {
      memberUids: ['uid-a', 'uid-b'],
      memberTaxIds: ['111.111.111-11'],
      cycleStartDay: 1,
      mandatoryGoalRate: 0.1,
      housingCapRate: 0.3,
      structureCapRate: 0.6,
      installmentCapMin: 0.1,
      installmentCapMax: 0.2,
      installmentCapTarget: 0.15,
      allowanceFloor: 600,
      allowanceCap: 3200,
      shieldFloorMonths: 4,
      shieldTargetMonths: 10,
      defaultShiftTaxRate: 0,
      goalAllocationRules: [],
    };

    const hydrated = normalizeHouseholdConfigV24(legacyDoc, 'hh-legacy');
    expect(hydrated.id).toBe('hh-legacy');
    expect(hydrated.memberUids).toEqual(['uid-a', 'uid-b']);
    expect(hydrated.creditCards).toBeUndefined();
    expect(hydrated.hospitals).toBeUndefined();
    expect(hydrated.partnerCareerProfiles).toBeUndefined();
    expect(hydrated.equalizationTransfers).toBeUndefined();
  });

  it('hydrates full v2.4 HouseholdConfig normalizing creditCards, hospitals, career profiles, and equalizationTransfers', () => {
    const v24Doc = {
      memberUids: ['uid-a', 'uid-b'],
      creditCards: [
        { id: 'nubank-a', name: 'Nubank Ultravioleta', closingDay: 40, dueDay: 0, limitAmount: 15000 },
      ],
      hospitals: [
        { id: 'hosp-1', name: 'Hospital Sírio', defaultTaxRegime: 'pj_simples_anexo_iii', intermediaryFeeRate: 0.05 },
      ],
      partnerCareerProfiles: {
        'uid-a': {
          stage: 'residencia',
          institution: 'USP',
          taxProfile: { regime: 'bolsa_isenta' },
          scholarship: { type: 'auxilio_residencia', monthlyStipend: 4106.09 },
        },
      },
      equalizationTransfers: [
        {
          id: 'eq-1',
          fromUid: 'uid-a',
          toUid: 'uid-b',
          amount: 850.5,
          date: '2026-11-28',
          cycleId: '2026_11',
          createdAt: '2026-11-28T12:00:00.000Z',
        },
      ],
    };

    const hydrated = normalizeHouseholdConfigV24(v24Doc, 'hh-v24');
    expect(hydrated.creditCards).toEqual([
      { id: 'nubank-a', name: 'Nubank Ultravioleta', closingDay: 31, dueDay: 10, limitAmount: 15000 },
    ]);
    expect(hydrated.hospitals?.[0]).toMatchObject({
      id: 'hosp-1',
      name: 'Hospital Sírio',
      defaultTaxRegime: 'pj_simples_anexo_iii',
      intermediaryFeeRate: 0.05,
    });
    expect(hydrated.partnerCareerProfiles?.['uid-a']).toMatchObject({
      uid: 'uid-a',
      stage: 'residencia',
      institution: 'USP',
      taxProfile: { regime: 'bolsa_isenta' },
      scholarship: { type: 'auxilio_residencia', monthlyStipend: 4106.09 },
    });
    expect(hydrated.equalizationTransfers).toHaveLength(1);
    expect(hydrated.equalizationTransfers?.[0].amount).toBe(850.5);
  });

  it('normalizes legacy and v2.4 medical shifts (status mapping, gross/net fallback, taxBreakdown & dispute fields)', () => {
    const legacyPending = normalizeMedicalShiftV24(
      {
        partnerUid: 'uid-a',
        hospitalName: 'Santa Casa',
        date: '2026-10-12',
        grossValue: 2000,
        netValue: 1850,
        status: 'pending',
        expectedPaymentDate: '2026-11-12',
      },
      'shift-legacy'
    );
    expect(legacyPending).toMatchObject({
      id: 'shift-legacy',
      doctorUid: 'uid-a',
      institution: 'Santa Casa',
      shiftDate: '2026-10-12',
      grossAmount: 2000,
      netAmount: 1850,
      status: 'pending_payment',
      expectedPayDate: '2026-11-12',
      paidAt: null,
    });

    const v24Disputed = normalizeMedicalShiftV24(
      {
        doctorUid: 'uid-b',
        institution: 'Einstein',
        shiftDate: '2026-11-01',
        hours: 12,
        grossAmount: 2500,
        netAmount: 2200,
        status: 'disputed',
        expectedPayDate: '2026-11-15',
        disputedAmount: 300,
        disputeReason: 'Diferença adicional noturno',
        overdueDays: 14,
        taxBreakdown: {
          regime: 'pf_rpa',
          grossAmount: 2500,
          inssAmount: 150,
          irrfAmount: 100,
          issAmount: 50,
          pjTaxesAmount: 0,
          intermediaryFeeAmount: 0,
          netAmount: 2200,
          effectiveTaxRate: 0.12,
        },
      },
      'shift-v24'
    );
    expect(v24Disputed.status).toBe('disputed');
    expect(v24Disputed.disputedAmount).toBe(300);
    expect(v24Disputed.overdueDays).toBe(14);
    expect(v24Disputed.taxBreakdown?.effectiveTaxRate).toBe(0.12);
  });

  it('normalizes HouseholdTransaction, InstallmentPlan, CareerCostItem, SharedRuleProposal, CreditCardConfig, and PartnerCareerProfile', () => {
    const tx = normalizeHouseholdTransactionV24(
      {
        title: 'Mercado',
        bucket: 'groceries',
        amount: 420.5,
        date: '2026-11-04',
        paidByUid: 'uid-a',
        cycleId: '2026_12',
        cardId: 'card-1',
        purchaseDate: '2026-11-04',
        billingCycleId: '2026_12',
        dueDate: '2026-12-10',
      },
      'tx-1'
    );
    expect(tx.cardId).toBe('card-1');
    expect(tx.billingCycleId).toBe('2026_12');

    const plan = normalizeInstallmentPlanV24(
      {
        title: 'Notebook',
        installmentAmount: 500,
        currentInstallment: 1,
        totalInstallments: 10,
        startCycleId: '2026_12',
        endCycleId: '2027_09',
        cardId: 'card-1',
      },
      'plan-1'
    );
    expect(plan.cardId).toBe('card-1');

    const annualCost = normalizeCareerCostItem(
      {
        ownerUid: 'uid-a',
        title: 'Anuidade CRM-SP',
        category: 'conselho_crm',
        cadence: 'annual',
        amount: 960,
      },
      'cost-1'
    );
    expect(annualCost.monthlyEquivalent).toBe(80);
    expect(annualCost.active).toBe(true);

    const proposal = normalizeRuleProposal(
      {
        proposedByUid: 'uid-a',
        targetRuleKey: 'allowanceFloor',
        summary: 'Subir mesada mínima',
        proposedValue: { allowanceFloor: 800 },
        createdAt: '2026-11-29T10:00:00.000Z',
      },
      'prop-1'
    );
    expect(proposal.status).toBe('pending');
    expect(proposal.proposedValue).toEqual({ allowanceFloor: 800 });

    const card = normalizeCreditCardConfig({ name: 'Itaú Black', closingDay: 5, dueDay: 12 });
    expect(card.closingDay).toBe(5);
    expect(card.dueDay).toBe(12);

    const career = normalizePartnerCareerProfile('uid-b', { stage: 'invalid_stage' });
    expect(career.uid).toBe('uid-b');
    expect(career.stage).toBe('graduacao');
  });

  it('registers v2.4 sync entities and header keys without exposing private appearance keys', () => {
    expect(ENTITY_FIELDS).toContain('careerCosts');
    expect(ENTITY_FIELDS).toContain('ruleProposals');
    expect(COUPLE_HEADER_SYNC_KEYS).toContain('creditCards');
    expect(COUPLE_HEADER_SYNC_KEYS).toContain('hospitals');
    expect(COUPLE_HEADER_SYNC_KEYS).toContain('partnerCareerProfiles');
    expect(COUPLE_HEADER_SYNC_KEYS).toContain('equalizationTransfers');
    for (const priv of PRIVATE_APPEARANCE_KEYS) {
      expect(COUPLE_HEADER_SYNC_KEYS).not.toContain(priv as any);
    }
  });
});
