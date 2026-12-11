import { describe, expect, it } from 'vitest';
import {
  buildDefaultMedicalCareerCostPresets,
  calculateCareerCostMonthlyEquivalent,
  filterCareerCostsByScope,
  isAnnualCareerCostSettledInCycle,
  normalizeCareerCostInput,
  summarizeMedicalCareerCosts,
} from '../careerCostEngine';
import {
  buildRuleProposalDiffRows,
  canCancelRuleProposal,
  canResolveRuleProposal,
  evaluateBilateralRequirement,
  extractHouseholdConfigPatchFromProposal,
  extractInvestmentPolicyPatchFromProposal,
} from '../bilateralGovernanceEngine';
import { evaluateWaterfall } from '../waterfallEngine';
import { computeCycleInputsFromWorkspace } from '../../utils/v23Helpers';
import type {
  HouseholdConfig,
  MedicalCareerCostItem,
  SharedRuleProposal,
} from '../../types/finance';

const BASE_CONFIG: HouseholdConfig = {
  cycleStartDay: 1,
  mandatoryGoalRate: 0.1,
  housingCapRate: 0.3,
  otherFixedCapRate: 0.1,
  installmentFixedCapRate: 0.2,
  routineCapRate: 0.15,
  allowancesCapRate: 0.15,
  installmentCapMin: 0.12,
  installmentCapMax: 0.2,
  installmentCapTarget: 0.2,
  structureCapRate: 0.75,
  allowanceFloor: 500,
  allowanceCap: 2000,
  shieldFloorMonths: 4,
  shieldTargetMonths: 10,
  defaultShiftTaxRate: 0.11,
  memberUids: ['uid-a', 'uid-b'],
  memberTaxIds: [],
  hospitals: [],
};

describe('Etapa 18 — Protocolo D.2 (careerCostEngine + waterfallEngine)', () => {
  it('computes 1/12 monthly equivalent for annual costs and preserves monthly amounts', () => {
    expect(calculateCareerCostMonthlyEquivalent(1200, 'annual')).toBe(100);
    expect(calculateCareerCostMonthlyEquivalent(450, 'monthly')).toBe(450);
    expect(calculateCareerCostMonthlyEquivalent(900, 'one_time')).toBe(0);

    const normalized = normalizeCareerCostInput({
      ownerUid: 'uid-a',
      title: 'Anuidade CRM',
      category: 'crm_anuidade',
      cadence: 'annual',
      amount: 960,
      isDeductible: true,
      active: true,
    });
    expect(normalized.monthlyEquivalent).toBe(80);

    const presets = buildDefaultMedicalCareerCostPresets('uid-a');
    expect(presets.length).toBeGreaterThanOrEqual(5);
    expect(presets.every((p) => p.ownerUid === 'uid-a')).toBe(true);
  });

  it('prevents double-counting when an annual career cost is already settled in the active cycle', () => {
    const items: MedicalCareerCostItem[] = [
      {
        id: 'cc-crm',
        ownerUid: 'uid-a',
        title: 'Anuidade CRM (CFM)',
        category: 'crm_anuidade',
        cadence: 'annual',
        amount: 960,
        monthlyEquivalent: 80,
        isDeductible: true,
        renewalDate: '2026-12-01',
        active: true,
      },
      {
        id: 'cc-cont',
        ownerUid: 'uid-a',
        title: 'Contabilidade PJ',
        category: 'contabilidade_pj',
        cadence: 'monthly',
        amount: 450,
        monthlyEquivalent: 450,
        isDeductible: true,
        renewalDate: null,
        active: true,
      },
    ];

    const unsettledSummary = summarizeMedicalCareerCosts({
      costs: items,
      currentDateISO: '2026-11-10',
      currentCycleId: '2026_11',
      layer2CapAmount: 2000,
      layer2OtherExpensesTotal: 200,
      transactionsInCycle: [],
      partnerUidMap: { partner1Uid: 'uid-a', partner2Uid: 'uid-b' },
    });

    expect(unsettledSummary.monthlyProvisionTotal).toBe(530);
    expect(unsettledSummary.unsettledMonthlyProvisionTotal).toBe(530);
    expect(unsettledSummary.settledAnnualInCycleTotal).toBe(0);
    expect(unsettledSummary.layer2ProjectedTotal).toBe(730);
    expect(unsettledSummary.upcomingRenewalsNext60Days.map((i) => i.id)).toEqual(['cc-crm']);

    expect(
      isAnnualCareerCostSettledInCycle({
        item: items[0],
        currentCycleId: '2026_11',
        transactionsInCycle: [
          {
            id: 'tx-crm',
            cycleId: '2026_11',
            destination: 'other_fixed',
            title: 'Anuidade CRM (CFM)',
            amount: 960,
            category: 'profissional',
            date: '2026-11-08',
            isEssential: true,
            status: 'confirmed',
            splitRatio: { partner1Pct: 1, partner2Pct: 0 },
            createdAt: '2026-11-08T10:00:00Z',
          },
        ],
      })
    ).toBe(true);

    const settledSummary = summarizeMedicalCareerCosts({
      costs: items,
      currentDateISO: '2026-11-10',
      currentCycleId: '2026_11',
      layer2CapAmount: 2000,
      layer2OtherExpensesTotal: 1160,
      transactionsInCycle: [
        {
          id: 'tx-crm',
          cycleId: '2026_11',
          destination: 'other_fixed',
          title: 'Anuidade CRM (CFM)',
          amount: 960,
          category: 'profissional',
          date: '2026-11-08',
          isEssential: true,
          status: 'confirmed',
          splitRatio: { partner1Pct: 1, partner2Pct: 0 },
          createdAt: '2026-11-08T10:00:00Z',
        },
      ],
      partnerUidMap: { partner1Uid: 'uid-a', partner2Uid: 'uid-b' },
    });

    expect(settledSummary.settledAnnualInCycleTotal).toBe(80);
    expect(settledSummary.unsettledMonthlyProvisionTotal).toBe(450);
  });

  it('filters career costs by individual scope while preserving shared costs', () => {
    const items: MedicalCareerCostItem[] = [
      {
        id: '1',
        ownerUid: 'uid-a',
        title: 'CRM Ana',
        category: 'crm_anuidade',
        cadence: 'annual',
        amount: 900,
        monthlyEquivalent: 75,
        isDeductible: true,
        active: true,
      },
      {
        id: '2',
        ownerUid: 'uid-b',
        title: 'CRM Bruno',
        category: 'crm_anuidade',
        cadence: 'annual',
        amount: 900,
        monthlyEquivalent: 75,
        isDeductible: true,
        active: true,
      },
      {
        id: '3',
        ownerUid: 'shared',
        title: 'Contabilidade do Casal',
        category: 'contabilidade_pj',
        cadence: 'monthly',
        amount: 500,
        monthlyEquivalent: 500,
        isDeductible: true,
        active: true,
      },
    ];

    const meList = filterCareerCostsByScope({
      costs: items,
      scope: 'me',
      currentUid: 'uid-a',
      activePartnerRole: 'partner1',
      partnerUidMap: { partner1Uid: 'uid-a', partner2Uid: 'uid-b' },
    });
    expect(meList.map((i) => i.id)).toEqual(['1', '3']);
  });

  it('includes careerCostsMonthlyProvision in Layer 2 (other_fixed) and reduces freeCashInAccountNow', () => {
    const baseline = evaluateWaterfall({
      householdConfig: BASE_CONFIG,
      liquidity: {
        settledIncomesTotal: 20000,
        previousMonthCarryOver: 0,
        shifts: [],
      },
      housingTotal: 4000,
      essentialFixedTotal: 500,
      careerCostsMonthlyProvision: 0,
      cancelableFixedTotal: 0,
      installmentsTotal: 1000,
      groceriesAmount: 800,
      routineAmount: 700,
      bufferAmount: 0,
      sharedAllowanceExpensesTotal: 0,
    });

    const withCareer = evaluateWaterfall({
      householdConfig: BASE_CONFIG,
      liquidity: {
        settledIncomesTotal: 20000,
        previousMonthCarryOver: 0,
        shifts: [],
      },
      housingTotal: 4000,
      essentialFixedTotal: 500,
      careerCostsMonthlyProvision: 300,
      cancelableFixedTotal: 0,
      installmentsTotal: 1000,
      groceriesAmount: 800,
      routineAmount: 700,
      bufferAmount: 0,
      sharedAllowanceExpensesTotal: 0,
    });

    expect(withCareer.careerCostsMonthlyProvision).toBe(300);
    expect(withCareer.cascadeLayers.layers.other_fixed.actualAmount).toBe(800);
    expect(baseline.freeCashInAccountNow - withCareer.freeCashInAccountNow).toBe(300);
  });

  it('wires unsettled 1/12 career costs via computeCycleInputsFromWorkspace', () => {
    const cycleInputs = computeCycleInputsFromWorkspace({
      cycleId: '2026_11',
      householdConfig: BASE_CONFIG,
      preferences: {
        defaultGroceriesBudget: 1500,
        defaultRoutineBudget: 1000,
        defaultBufferLimit: 500,
        wave2Day: 15,
      },
      transactions: [],
      legacyExpenses: [],
      fixedBills: [],
      installmentPlans: [],
      incomes: [
        {
          id: 'inc-1',
          description: 'Salário',
          amount: 20000,
          date: '2026-11-05',
          recipient: 'both',
          type: 'salary',
          status: 'confirmed',
        },
      ],
      declaredMonthlyIncomeFallback: 20000,
      shifts: [],
      sharedAllowanceExpenses: [],
      myAllowanceExpenses: [],
      goals: [],
      careerCosts: [
        {
          id: 'cc-1',
          ownerUid: 'uid-a',
          title: 'Seguro RC Médico',
          category: 'seguro_rc',
          cadence: 'annual',
          amount: 2400,
          monthlyEquivalent: 200,
          isDeductible: true,
          active: true,
        },
      ],
      uid: 'uid-a',
      partnerUid: 'uid-b',
      historicalCycles: [],
    });

    expect(cycleInputs.waterfall.careerCostsMonthlyProvision).toBe(200);
  });
});

describe('Etapa 18 — Protocolo D.5 (bilateralGovernanceEngine)', () => {
  it('detects when bilateral co-signature is required vs solo mode', () => {
    expect(
      evaluateBilateralRequirement({
        householdConfig: { memberUids: ['uid-a', 'uid-b'] },
        currentUid: 'uid-a',
      }).requiresCoSign
    ).toBe(true);

    expect(
      evaluateBilateralRequirement({
        householdConfig: { memberUids: ['uid-a'] },
        currentUid: 'uid-a',
      }).requiresCoSign
    ).toBe(false);
  });

  it('blocks author self-approval/rejection while allowing author cancellation and spouse resolution', () => {
    const proposal: SharedRuleProposal = {
      id: 'prop-1',
      proposedByUid: 'uid-a',
      targetRuleKey: 'cascade_caps',
      summary: 'Alterar meta para 15%',
      proposedValue: { mandatoryGoalRate: 0.15, housingCapRate: 0.25 },
      previousValue: { mandatoryGoalRate: 0.1, housingCapRate: 0.3 },
      status: 'pending',
      createdAt: '2026-11-10T12:00:00Z',
    };

    expect(canResolveRuleProposal(proposal, 'uid-a')).toBe(false);
    expect(canResolveRuleProposal(proposal, 'uid-b')).toBe(true);
    expect(canCancelRuleProposal(proposal, 'uid-a')).toBe(true);
    expect(canCancelRuleProposal(proposal, 'uid-b')).toBe(false);

    const diff = buildRuleProposalDiffRows(proposal);
    expect(diff).toHaveLength(2);
    expect(diff[0]).toEqual({
      field: 'Meta Obrigatória de Investimentos',
      beforeLabel: '10%',
      afterLabel: '15%',
    });

    const cfgPatch = extractHouseholdConfigPatchFromProposal(proposal);
    expect(cfgPatch).toEqual({
      mandatoryGoalRate: 0.15,
      housingCapRate: 0.25,
    });
  });

  it('extracts investment_policy patches cleanly', () => {
    const patch = extractInvestmentPolicyPatchFromProposal({
      id: 'prop-2',
      proposedByUid: 'uid-a',
      targetRuleKey: 'investment_policy',
      summary: 'Mudar fase C',
      proposedValue: {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'weighted',
        yieldRoutingStrategy: 'shield_first',
      },
      status: 'approved',
      createdAt: '2026-11-10T12:00:00Z',
    });

    expect(patch).toEqual({
      mode: 'auto_shield_phases',
      dreamDistributionMode: 'weighted',
      yieldRoutingStrategy: 'shield_first',
    });
  });
});
