import type {
  BudgetCycle,
  Goal,
  GoalAllocationRule,
  GoalPillar,
  HouseholdConfig,
  ProgrammedPurchaseEnvelope,
} from '../types/finance';
import {
  DEFAULT_HOUSEHOLD_CONFIG,
  clampRate,
  resolveHouseholdConfig,
  roundMoney,
  type WaterfallEvaluationResult,
} from './waterfallEngine';

export interface ShieldCycleSample {
  housingTotal: number;
  essentialFixedTotal: number;
  cancelableFixedTotal?: number;
  installmentsTotal: number;
  groceriesBudget?: number;
  groceriesAmount?: number;
  routineBudget?: number;
  routineAmount?: number;
  unexpectedBufferLimit?: number;
  unexpectedBufferSpent?: number;
  bufferAmount?: number;
}

export interface ShieldMetricsInput {
  /**
   * Cycles used to compute the 3-month rolling essential cost base.
   * Accepts full BudgetCycle records or simplified cycle snapshots.
   */
  cycles: Array<ShieldCycleSample | BudgetCycle>;
  currentShieldBalance: number;
  shieldFloorMonths?: number;
  shieldTargetMonths?: number;
  monthlyNetYieldRate?: number;
}

export interface ShieldMetricsResult {
  essentialMonthlyCosts: number[];
  essentialMonthlyBase: number;
  shieldFloorMonths: number;
  shieldTargetMonths: number;
  shieldFloorAmount: number;
  shieldTargetAmount: number;
  currentShieldBalance: number;
  currentCoverageMonths: number;
  usableFatAmount: number;
  missingToFloorAmount: number;
  missingToTargetAmount: number;
  monthlyNetYieldRate: number;
  estimatedMonthlyYield: number;
  isFloorSecured: boolean;
  isTankFull: boolean;
}

export const DEFAULT_MONTHLY_NET_YIELD_RATE = 0.0085;

/**
 * Extrai o Custo Essencial Real de um ciclo, excluindo estritamente streamings
 * e assinaturas canceláveis (`cancelableFixedTotal`).
 */
export function extractEssentialMonthlyCost(
  cycle: ShieldCycleSample | BudgetCycle
): number {
  const housing = Math.max(0, cycle.housingTotal ?? 0);
  const essentialFixed = Math.max(0, cycle.essentialFixedTotal ?? 0);
  const installments = Math.max(0, cycle.installmentsTotal ?? 0);
  const groceries = Math.max(
    0,
    'groceriesAmount' in cycle && cycle.groceriesAmount !== undefined
      ? cycle.groceriesAmount
      : cycle.groceriesBudget ?? 0
  );
  const routine = Math.max(
    0,
    'routineAmount' in cycle && cycle.routineAmount !== undefined
      ? cycle.routineAmount
      : cycle.routineBudget ?? 0
  );
  const buffer = Math.max(
    0,
    'bufferAmount' in cycle && cycle.bufferAmount !== undefined
      ? cycle.bufferAmount
      : Math.max(cycle.unexpectedBufferLimit ?? 0, cycle.unexpectedBufferSpent ?? 0)
  );

  return roundMoney(
    housing + essentialFixed + installments + groceries + routine + buffer
  );
}

/**
 * Protocolo C.1 — Escudo calibrado pelo Gasto Essencial Real (últimos 3 ciclos).
 */
export function calculateShieldMetrics(
  input: ShieldMetricsInput
): ShieldMetricsResult {
  const shieldFloorMonths = Math.max(
    0,
    input.shieldFloorMonths ?? DEFAULT_HOUSEHOLD_CONFIG.shieldFloorMonths
  );
  const shieldTargetMonths = Math.max(
    shieldFloorMonths,
    input.shieldTargetMonths ?? DEFAULT_HOUSEHOLD_CONFIG.shieldTargetMonths
  );
  const monthlyNetYieldRate = Math.max(
    0,
    input.monthlyNetYieldRate ?? DEFAULT_MONTHLY_NET_YIELD_RATE
  );
  const currentShieldBalance = Math.max(
    0,
    roundMoney(input.currentShieldBalance ?? 0)
  );

  const windowCycles = (input.cycles ?? []).filter(Boolean).slice(-3);
  const essentialMonthlyCosts = windowCycles.map(extractEssentialMonthlyCost);

  const essentialMonthlyBase =
    essentialMonthlyCosts.length > 0
      ? roundMoney(
          essentialMonthlyCosts.reduce((sum, val) => sum + val, 0) /
            essentialMonthlyCosts.length
        )
      : 0;

  const shieldFloorAmount = roundMoney(essentialMonthlyBase * shieldFloorMonths);
  const shieldTargetAmount = roundMoney(essentialMonthlyBase * shieldTargetMonths);

  const currentCoverageMonths =
    essentialMonthlyBase > 0
      ? Number((currentShieldBalance / essentialMonthlyBase).toFixed(2))
      : 0;

  const usableFatAmount = roundMoney(
    Math.max(0, currentShieldBalance - shieldFloorAmount)
  );
  const missingToFloorAmount = roundMoney(
    Math.max(0, shieldFloorAmount - currentShieldBalance)
  );
  const missingToTargetAmount = roundMoney(
    Math.max(0, shieldTargetAmount - currentShieldBalance)
  );
  const estimatedMonthlyYield = roundMoney(
    currentShieldBalance * monthlyNetYieldRate
  );
  const isFloorSecured =
    shieldFloorAmount > 0 && currentShieldBalance >= shieldFloorAmount - 0.005;
  const isTankFull =
    shieldTargetAmount > 0 && currentShieldBalance >= shieldTargetAmount - 0.005;

  return {
    essentialMonthlyCosts,
    essentialMonthlyBase,
    shieldFloorMonths,
    shieldTargetMonths,
    shieldFloorAmount,
    shieldTargetAmount,
    currentShieldBalance,
    currentCoverageMonths,
    usableFatAmount,
    missingToFloorAmount,
    missingToTargetAmount,
    monthlyNetYieldRate,
    estimatedMonthlyYield,
    isFloorSecured,
    isTankFull,
  };
}

export interface RoutedGoalAllocation {
  goalId: string;
  title: string;
  pillar: GoalPillar;
  amount: number;
  overflowedFromShield: number;
}

export interface RouteInvestmentsInput {
  mandatoryGoalAmount: number;
  optionalSurplusToInvest?: number;
  partnerAllowanceSweeps?: number;
  goals: Goal[];
  shieldMetrics: ShieldMetricsResult;
  goalAllocationRules?: GoalAllocationRule[];
}

export interface RouteInvestmentsResult {
  totalInvestableAmount: number;
  byPillar: Record<GoalPillar, number>;
  goalAllocations: RoutedGoalAllocation[];
  shieldOverflowRedirected: number;
  didCutShieldForFullTank: boolean;
  projectedShieldBalanceAfter: number;
  projectedShieldTankFullAfter: boolean;
}

function allocateCentsByWeights(totalCents: number, weights: number[]): number[] {
  const result = new Array<number>(weights.length).fill(0);
  if (totalCents <= 0 || weights.length === 0) return result;

  const positiveSum = weights.reduce((s, w) => s + (w > 0 ? w : 0), 0);
  const effectiveWeights =
    positiveSum > 0 ? weights.map((w) => (w > 0 ? w : 0)) : weights.map(() => 1);
  const effectiveSum = effectiveWeights.reduce((s, w) => s + w, 0);

  let assigned = 0;
  let lastPositiveIdx = 0;
  for (let i = 0; i < effectiveWeights.length; i++) {
    if (effectiveWeights[i] > 0) lastPositiveIdx = i;
    const share = Math.floor((effectiveWeights[i] / effectiveSum) * totalCents);
    result[i] = share;
    assigned += share;
  }
  const diff = totalCents - assigned;
  if (diff !== 0) {
    result[lastPositiveIdx] += diff;
  }
  return result;
}

/**
 * Roteamento automático dos 10% obrigatórios + sobras entre os 3 pilares
 * (`shield`, `dreams`, `wealth`), cortando ou transbordando o Escudo ao atingir 10 meses.
 */
export function routeMonthlyInvestments(
  input: RouteInvestmentsInput
): RouteInvestmentsResult {
  const totalInvestableAmount = roundMoney(
    Math.max(0, input.mandatoryGoalAmount) +
      Math.max(0, input.optionalSurplusToInvest ?? 0) +
      Math.max(0, input.partnerAllowanceSweeps ?? 0)
  );
  const totalCents = Math.round(totalInvestableAmount * 100);
  const goals = (input.goals ?? []).filter(Boolean);

  if (totalCents <= 0 || goals.length === 0) {
    return {
      totalInvestableAmount,
      byPillar: { shield: 0, dreams: 0, wealth: 0 },
      goalAllocations: [],
      shieldOverflowRedirected: 0,
      didCutShieldForFullTank: input.shieldMetrics.isTankFull,
      projectedShieldBalanceAfter: input.shieldMetrics.currentShieldBalance,
      projectedShieldTankFullAfter: input.shieldMetrics.isTankFull,
    };
  }

  const ruleMap = new Map<string, GoalAllocationRule>();
  for (const rule of input.goalAllocationRules ?? []) {
    if (rule?.goalId) ruleMap.set(rule.goalId, rule);
  }

  const weights = goals.map((g, idx) => {
    const id = g.id ?? `goal-${idx}`;
    const rule = ruleMap.get(id);
    const w = rule ? rule.weight : g.autoAllocateWeight;
    return Number.isFinite(w) && w > 0 ? w : 0;
  });

  const nonShieldIndices = goals
    .map((g, idx) => (g.pillar !== 'shield' ? idx : -1))
    .filter((idx) => idx >= 0);
  const shieldIndices = goals
    .map((g, idx) => (g.pillar === 'shield' ? idx : -1))
    .filter((idx) => idx >= 0);

  const allocatedCents = new Array<number>(goals.length).fill(0);
  const overflowFromShieldCents = new Array<number>(goals.length).fill(0);
  let didCutShieldForFullTank = false;
  let shieldOverflowCents = 0;

  if (input.shieldMetrics.isTankFull && nonShieldIndices.length > 0) {
    didCutShieldForFullTank = true;
    const nonShieldWeights = nonShieldIndices.map((idx) => weights[idx]);
    const shares = allocateCentsByWeights(totalCents, nonShieldWeights);
    nonShieldIndices.forEach((goalIdx, pos) => {
      allocatedCents[goalIdx] = shares[pos];
    });
  } else {
    const baseShares = allocateCentsByWeights(totalCents, weights);
    const totalPlannedShieldCents = shieldIndices.reduce(
      (sum, idx) => sum + baseShares[idx],
      0
    );
    const remainingShieldRoomCents = Math.max(
      0,
      Math.round(input.shieldMetrics.missingToTargetAmount * 100)
    );

    if (
      shieldIndices.length > 0 &&
      nonShieldIndices.length > 0 &&
      totalPlannedShieldCents > remainingShieldRoomCents
    ) {
      // Fill shield up to exact 10-month tank target and overflow remainder to dreams & wealth
      shieldOverflowCents = totalPlannedShieldCents - remainingShieldRoomCents;
      const shieldWeights = shieldIndices.map((idx) => weights[idx]);
      const cappedShieldShares = allocateCentsByWeights(
        remainingShieldRoomCents,
        shieldWeights
      );
      shieldIndices.forEach((goalIdx, pos) => {
        allocatedCents[goalIdx] = cappedShieldShares[pos];
      });

      const nonShieldWeights = nonShieldIndices.map((idx) => weights[idx]);
      const overflowShares = allocateCentsByWeights(
        shieldOverflowCents,
        nonShieldWeights
      );
      nonShieldIndices.forEach((goalIdx, pos) => {
        allocatedCents[goalIdx] = baseShares[goalIdx] + overflowShares[pos];
        overflowFromShieldCents[goalIdx] = overflowShares[pos];
      });
    } else {
      for (let i = 0; i < goals.length; i++) {
        allocatedCents[i] = baseShares[i];
      }
    }
  }

  const byPillar: Record<GoalPillar, number> = {
    shield: 0,
    dreams: 0,
    wealth: 0,
  };

  const goalAllocations: RoutedGoalAllocation[] = goals.map((g, idx) => {
    const amount = roundMoney(allocatedCents[idx] / 100);
    byPillar[g.pillar] = roundMoney(byPillar[g.pillar] + amount);
    return {
      goalId: g.id ?? `goal-${idx}`,
      title: g.title,
      pillar: g.pillar,
      amount,
      overflowedFromShield: roundMoney(overflowFromShieldCents[idx] / 100),
    };
  });

  const projectedShieldBalanceAfter = roundMoney(
    input.shieldMetrics.currentShieldBalance + byPillar.shield
  );
  const projectedShieldTankFullAfter =
    input.shieldMetrics.shieldTargetAmount > 0 &&
    projectedShieldBalanceAfter >= input.shieldMetrics.shieldTargetAmount - 0.005;

  return {
    totalInvestableAmount,
    byPillar,
    goalAllocations,
    shieldOverflowRedirected: roundMoney(shieldOverflowCents / 100),
    didCutShieldForFullTank,
    projectedShieldBalanceAfter,
    projectedShieldTankFullAfter,
  };
}

export type BigPurchaseAssetType = 'car' | 'apartment' | 'trip';
export type AmortizationSystem = 'price' | 'sac';
export type BigPurchaseVerdict = 'green' | 'yellow' | 'red';

export type BigPurchaseViolationCode =
  | 'HOUSING_CAP_EXCEEDED'
  | 'INSTALLMENT_CAP_EXCEEDED'
  | 'STRUCTURE_CAP_EXCEEDED'
  | 'INSUFFICIENT_DOWN_PAYMENT'
  | 'INSTALLMENT_CAUTION_BAND';

export interface BigPurchaseViolation {
  code: BigPurchaseViolationCode;
  severity: 'warning' | 'blocking';
  message: string;
  limit: number;
  projected: number;
}

export interface BigPurchaseSimulationInput {
  assetType: BigPurchaseAssetType;
  totalPrice: number;
  downPayment: number;
  installmentsCount: number;
  monthlyInterestRate: number;
  amortizationSystem: AmortizationSystem;
  monthlyHiddenCosts: number;
  currentGoalSavedAmount: number;
  shieldMetrics: ShieldMetricsResult;
  waterfallResult: WaterfallEvaluationResult;
  householdConfig?: Partial<HouseholdConfig>;
  /**
   * Optional replaceable housing costs (rent + condo + IPTU) when simulating an apartment purchase.
   * Defaults to waterfallResult.guards.housing.total.
   */
  currentHousingReplaceableAmount?: number;
}

export interface BigPurchaseSimulationResult {
  assetType: BigPurchaseAssetType;
  verdict: BigPurchaseVerdict;
  financedPrincipal: number;
  monthlyInstallment: number;
  averageMonthlyInstallment: number;
  totalMonthlyAssetImpact: number;
  availableDownPayment: number;
  downPaymentGap: number;
  monthsToSaveDownPayment: number;
  projectedHousingTotal: number;
  projectedHousingRatio: number;
  projectedInstallmentsTotal: number;
  projectedInstallmentRatio: number;
  projectedStructureTotal: number;
  projectedStructureRatio: number;
  violations: BigPurchaseViolation[];
  summary: string;
}

export function calculatePriceInstallment(
  principal: number,
  monthlyInterestRate: number,
  installmentsCount: number
): number {
  const P = Math.max(0, principal);
  const n = Math.floor(installmentsCount);
  if (P <= 0 || n <= 0) return 0;
  const i = Math.max(0, monthlyInterestRate);
  if (i === 0) return roundMoney(P / n);
  const factor = Math.pow(1 + i, n);
  return roundMoney((P * (i * factor)) / (factor - 1));
}

export function calculateSacInstallments(
  principal: number,
  monthlyInterestRate: number,
  installmentsCount: number
): { firstInstallment: number; averageInstallment: number } {
  const P = Math.max(0, principal);
  const n = Math.floor(installmentsCount);
  if (P <= 0 || n <= 0) {
    return { firstInstallment: 0, averageInstallment: 0 };
  }
  const i = Math.max(0, monthlyInterestRate);
  const amort = P / n;
  const firstInstallment = roundMoney(amort + P * i);
  const averageInstallment = roundMoney(amort + (P * i * (n + 1)) / (2 * n));
  return { firstInstallment, averageInstallment };
}

/**
 * Simulador "Posso Comprar?" para aquisições de porte (Carro, Apartamento ou Grande Viagem).
 */
export function simulateBigPurchase(
  input: BigPurchaseSimulationInput
): BigPurchaseSimulationResult {
  const config = resolveHouseholdConfig(
    input.householdConfig ?? input.waterfallResult.config
  );

  const totalPrice = Math.max(0, roundMoney(input.totalPrice));
  const downPayment = Math.min(
    totalPrice,
    Math.max(0, roundMoney(input.downPayment))
  );
  const financedPrincipal = roundMoney(Math.max(0, totalPrice - downPayment));
  const n = Math.max(0, Math.floor(input.installmentsCount));
  const rate = Math.max(0, input.monthlyInterestRate);
  const hiddenCosts = Math.max(0, roundMoney(input.monthlyHiddenCosts));

  let monthlyInstallment = 0;
  let averageMonthlyInstallment = 0;

  if (financedPrincipal > 0 && n > 0) {
    if (input.amortizationSystem === 'sac') {
      const sac = calculateSacInstallments(financedPrincipal, rate, n);
      monthlyInstallment = sac.firstInstallment;
      averageMonthlyInstallment = sac.averageInstallment;
    } else {
      monthlyInstallment = calculatePriceInstallment(financedPrincipal, rate, n);
      averageMonthlyInstallment = monthlyInstallment;
    }
  }

  // Trava 1: Entrada sem furar o Chão de 4 meses
  const availableDownPayment = roundMoney(
    Math.max(0, input.currentGoalSavedAmount) + input.shieldMetrics.usableFatAmount
  );
  const downPaymentGap = roundMoney(
    Math.max(0, downPayment - availableDownPayment)
  );
  const monthlySavingsPace = roundMoney(
    Math.max(0, input.waterfallResult.mandatoryGoal.mandatoryGoalAmount) +
      Math.max(0, input.waterfallResult.closingLedgers.closingSurplus)
  );
  const monthsToSaveDownPayment =
    downPaymentGap <= 0
      ? 0
      : monthlySavingsPace > 0
      ? Math.ceil(downPaymentGap / monthlySavingsPace)
      : Infinity;

  // Trava 2: Tetos Mensais
  const newNetIncome = input.waterfallResult.liquidity.newNetIncome;
  const referenceIncome3M = input.waterfallResult.liquidity.referenceIncome3M;
  const baseHousing = input.waterfallResult.guards.housing.total;
  const baseInstallments = input.waterfallResult.guards.installments.total;
  const baseStructure = input.waterfallResult.guards.structure.actualStructureTotal;

  let projectedHousingTotal = baseHousing;
  let projectedInstallmentsTotal = baseInstallments;
  let projectedStructureTotal = baseStructure;

  if (input.assetType === 'car') {
    projectedHousingTotal = baseHousing;
    projectedInstallmentsTotal = roundMoney(baseInstallments + monthlyInstallment);
    projectedStructureTotal = roundMoney(
      baseStructure + monthlyInstallment + hiddenCosts
    );
  } else if (input.assetType === 'apartment') {
    const replaceable = Math.min(
      baseHousing,
      Math.max(0, roundMoney(input.currentHousingReplaceableAmount ?? baseHousing))
    );
    const nextHousingCost = roundMoney(monthlyInstallment + hiddenCosts);
    projectedHousingTotal = roundMoney(baseHousing - replaceable + nextHousingCost);
    projectedInstallmentsTotal = baseInstallments;
    projectedStructureTotal = roundMoney(baseStructure - replaceable + nextHousingCost);
  } else {
    // trip
    const tripHidden = hiddenCosts;
    projectedHousingTotal = baseHousing;
    projectedInstallmentsTotal = roundMoney(baseInstallments + monthlyInstallment);
    projectedStructureTotal = roundMoney(
      baseStructure + monthlyInstallment + tripHidden
    );
  }

  const projectedHousingRatio =
    newNetIncome > 0
      ? projectedHousingTotal / newNetIncome
      : projectedHousingTotal > 0
      ? Infinity
      : 0;
  const projectedInstallmentRatio =
    referenceIncome3M > 0
      ? projectedInstallmentsTotal / referenceIncome3M
      : projectedInstallmentsTotal > 0
      ? Infinity
      : 0;
  const projectedStructureRatio =
    newNetIncome > 0
      ? projectedStructureTotal / newNetIncome
      : projectedStructureTotal > 0
      ? Infinity
      : 0;

  const violations: BigPurchaseViolation[] = [];

  if (projectedHousingRatio > config.housingCapRate + 1e-6) {
    violations.push({
      code: 'HOUSING_CAP_EXCEEDED',
      severity: 'blocking',
      message: `Moradia projetada (${(projectedHousingRatio * 100).toFixed(1)}%) ultrapassa o teto de ${(config.housingCapRate * 100).toFixed(0)}%.`,
      limit: config.housingCapRate,
      projected: projectedHousingRatio,
    });
  }

  if (projectedInstallmentRatio > 0.2 + 1e-6) {
    violations.push({
      code: 'INSTALLMENT_CAP_EXCEEDED',
      severity: 'blocking',
      message: `Parcelas projetadas (${(projectedInstallmentRatio * 100).toFixed(1)}%) ultrapassam o teto fixo de 20%.`,
      limit: 0.2,
      projected: projectedInstallmentRatio,
    });
  } else if (projectedInstallmentRatio > 0.17 + 1e-6) {
    violations.push({
      code: 'INSTALLMENT_CAUTION_BAND',
      severity: 'warning',
      message: `Parcelas projetadas (${(projectedInstallmentRatio * 100).toFixed(1)}%) estão acima de 85% do teto fixo de 20%.`,
      limit: 0.2,
      projected: projectedInstallmentRatio,
    });
  }

  if (projectedStructureRatio > config.structureCapRate + 1e-6) {
    violations.push({
      code: 'STRUCTURE_CAP_EXCEEDED',
      severity: 'blocking',
      message: `Estrutura de Vida (${(projectedStructureRatio * 100).toFixed(1)}%) ultrapassa o teto global de ${(config.structureCapRate * 100).toFixed(0)}%.`,
      limit: config.structureCapRate,
      projected: projectedStructureRatio,
    });
  }

  if (downPaymentGap > 0) {
    violations.push({
      code: 'INSUFFICIENT_DOWN_PAYMENT',
      severity: Number.isFinite(monthsToSaveDownPayment) ? 'warning' : 'blocking',
      message: Number.isFinite(monthsToSaveDownPayment)
        ? `Faltam R$ ${downPaymentGap.toFixed(2)} para a entrada sem furar o Chão de ${input.shieldMetrics.shieldFloorMonths} meses (viável em ${monthsToSaveDownPayment} ${monthsToSaveDownPayment === 1 ? 'mês' : 'meses'}).`
        : `Faltam R$ ${downPaymentGap.toFixed(2)} para a entrada e não há sobra mensal positiva para acumular o valor.`,
      limit: availableDownPayment,
      projected: downPayment,
    });
  }

  const hasBlockingViolation = violations.some((v) => v.severity === 'blocking');
  const hasWarningViolation = violations.some((v) => v.severity === 'warning');

  let verdict: BigPurchaseVerdict = 'green';
  let summary =
    'Compra viável agora: entrada coberta sem furar o Chão do Escudo e todos os tetos preservados.';

  if (hasBlockingViolation) {
    verdict = 'red';
    summary = violations
      .filter((v) => v.severity === 'blocking')
      .map((v) => v.message)
      .join(' ');
  } else if (hasWarningViolation) {
    verdict = 'yellow';
    summary = violations.map((v) => v.message).join(' ');
  }

  return {
    assetType: input.assetType,
    verdict,
    financedPrincipal,
    monthlyInstallment,
    averageMonthlyInstallment,
    totalMonthlyAssetImpact: roundMoney(monthlyInstallment + hiddenCosts),
    availableDownPayment,
    downPaymentGap,
    monthsToSaveDownPayment,
    projectedHousingTotal,
    projectedHousingRatio,
    projectedInstallmentsTotal,
    projectedInstallmentRatio,
    projectedStructureTotal,
    projectedStructureRatio,
    violations,
    summary,
  };
}

// =============================================================================
// ETAPA 7 (PROTOCOLO C.1 / D.5) — MOTOR COMPLETO DE INVESTIMENTOS NOS 3 PILARES
// =============================================================================

import type {
  DreamDistributionMode,
  DreamLiquidityLayer,
  DreamTimelineEtaItem,
  GoalContribution,
  GoalRedemption,
  IOFWithdrawalGuardResult,
  InternalPillarTransfer,
  InvestmentAllocationPolicy,
  InvestmentPolicyMode,
  InvestmentTimelineETA,
  PhaseRatiosConfig,
  PillarRatioTriple,
  PotMetricsSummary,
  ShieldPhase,
  ThreePotsSummary,
  TimelineEtaMilestone,
  UnifiedInvestmentPotSummary,
  WealthAssetClassTarget,
  WealthCpfRebalanceCompass,
  WindfallRoutingOption,
  YieldRoutingStrategy,
} from '../types/finance';

export const SYSTEM_SHIELD_VAULT_ID = 'vault_shield';
export const SYSTEM_WEALTH_VAULT_ID = 'vault_wealth';
export const DEFAULT_REAL_ANNUAL_RETURN_RATE = 0.08;

export const DEFAULT_PHASE_RATIOS: PhaseRatiosConfig = {
  phaseA: { shield: 1, dreams: 0, wealth: 0 },
  phaseB: { shield: 0.5, dreams: 0.25, wealth: 0.25 },
  phaseC: { shield: 0, dreams: 0.75, wealth: 0.25 },
};

export interface EnsureSystemPillarVaultsOptions {
  defaultShieldTarget?: number;
  defaultWealthTarget?: number;
}

/**
 * Provisiona os cofres estruturais obrigatórios `vault_shield` (Escudo) e `vault_wealth`
 * (Patrimônio & Liberdade), migrando cofres legados sem perder nenhum centavo de saldo.
 */
export function ensureSystemPillarVaults(
  goals: Goal[],
  options?: EnsureSystemPillarVaultsOptions
): Goal[] {
  const safeGoals = (goals ?? []).filter(Boolean);
  const defaultShieldTarget = roundMoney(Math.max(1000, options?.defaultShieldTarget ?? 60000));
  const defaultWealthTarget = roundMoney(Math.max(1000, options?.defaultWealthTarget ?? 500000));

  let shieldVault = safeGoals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID);
  const legacyShieldGoals = safeGoals.filter(
    (g) => g.id !== SYSTEM_SHIELD_VAULT_ID && g.pillar === 'shield'
  );

  if (!shieldVault) {
    const consolidatedShieldCurrent = roundMoney(
      legacyShieldGoals.reduce((sum, g) => sum + Math.max(0, g.currentAmount || 0), 0)
    );
    const consolidatedShieldPrincipal = roundMoney(
      legacyShieldGoals.reduce(
        (sum, g) =>
          sum +
          Math.max(
            0,
            g.totalPrincipalContributed ?? g.currentAmount ?? 0
          ),
        0
      )
    );
    const consolidatedShieldYield = roundMoney(
      consolidatedShieldCurrent - consolidatedShieldPrincipal
    );
    const highestShieldTarget = legacyShieldGoals.reduce(
      (maxT, g) => Math.max(maxT, g.targetAmount || 0),
      defaultShieldTarget
    );
    const firstLegacy = legacyShieldGoals[0];

    shieldVault = {
      id: SYSTEM_SHIELD_VAULT_ID,
      title: firstLegacy?.title || 'Escudo de Segurança',
      pillar: 'shield',
      targetAmount: roundMoney(Math.max(highestShieldTarget, consolidatedShieldCurrent, 1000)),
      currentAmount: consolidatedShieldCurrent,
      deadline: firstLegacy?.deadline ?? null,
      autoAllocateWeight: firstLegacy?.autoAllocateWeight ?? 50,
      isSystemVault: true,
      totalPrincipalContributed: consolidatedShieldPrincipal,
      totalYieldEarned: consolidatedShieldYield,
      lastMarkToMarketAt: firstLegacy?.lastMarkToMarketAt ?? null,
    };
  } else {
    const principal = roundMoney(
      Math.max(0, shieldVault.totalPrincipalContributed ?? shieldVault.currentAmount ?? 0)
    );
    const current = roundMoney(Math.max(0, shieldVault.currentAmount ?? 0));
    shieldVault = {
      ...shieldVault,
      id: SYSTEM_SHIELD_VAULT_ID,
      pillar: 'shield',
      isSystemVault: true,
      totalPrincipalContributed: principal,
      totalYieldEarned: roundMoney(shieldVault.totalYieldEarned ?? current - principal),
    };
  }

  const legacyWealthMatchIds = new Set(['goal_liberdade', 'freedom_block', 'goal-wealth']);
  let wealthVault = safeGoals.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID);
  const legacyWealthToMigrate = !wealthVault
    ? safeGoals.filter(
        (g) =>
          g.pillar === 'wealth' &&
          (legacyWealthMatchIds.has(g.id || '') || g.isSystemVault === true)
      )
    : [];

  if (!wealthVault) {
    const consolidatedWealthCurrent = roundMoney(
      legacyWealthToMigrate.reduce((sum, g) => sum + Math.max(0, g.currentAmount || 0), 0)
    );
    const consolidatedWealthPrincipal = roundMoney(
      legacyWealthToMigrate.reduce(
        (sum, g) => sum + Math.max(0, g.totalPrincipalContributed ?? g.currentAmount ?? 0),
        0
      )
    );
    const firstLegacyWealth = legacyWealthToMigrate[0];
    const highestWealthTarget = legacyWealthToMigrate.reduce(
      (maxT, g) => Math.max(maxT, g.targetAmount || 0),
      defaultWealthTarget
    );

    wealthVault = {
      id: SYSTEM_WEALTH_VAULT_ID,
      title: firstLegacyWealth?.title || 'Patrimônio & Liberdade Financeira',
      pillar: 'wealth',
      targetAmount: roundMoney(Math.max(highestWealthTarget, consolidatedWealthCurrent, 1000)),
      currentAmount: consolidatedWealthCurrent,
      deadline: null,
      autoAllocateWeight: firstLegacyWealth?.autoAllocateWeight ?? 25,
      isSystemVault: true,
      totalPrincipalContributed: consolidatedWealthPrincipal,
      totalYieldEarned: roundMoney(consolidatedWealthCurrent - consolidatedWealthPrincipal),
      lastMarkToMarketAt: firstLegacyWealth?.lastMarkToMarketAt ?? null,
    };
  } else {
    const principal = roundMoney(
      Math.max(0, wealthVault.totalPrincipalContributed ?? wealthVault.currentAmount ?? 0)
    );
    const current = roundMoney(Math.max(0, wealthVault.currentAmount ?? 0));
    wealthVault = {
      ...wealthVault,
      id: SYSTEM_WEALTH_VAULT_ID,
      pillar: 'wealth',
      isSystemVault: true,
      totalPrincipalContributed: principal,
      totalYieldEarned: roundMoney(wealthVault.totalYieldEarned ?? current - principal),
    };
  }

  const migratedIds = new Set<string>([
    SYSTEM_SHIELD_VAULT_ID,
    SYSTEM_WEALTH_VAULT_ID,
    ...legacyShieldGoals.map((g) => g.id || '').filter(Boolean),
    ...legacyWealthToMigrate.map((g) => g.id || '').filter(Boolean),
  ]);

  const remainingGoals = safeGoals
    .filter((g) => !migratedIds.has(g.id || '') && g.pillar !== 'shield')
    .map((g, idx) => {
      const current = roundMoney(Math.max(0, g.currentAmount || 0));
      const principal = roundMoney(Math.max(0, g.totalPrincipalContributed ?? current));
      return {
        ...g,
        currentAmount: current,
        totalPrincipalContributed: principal,
        totalYieldEarned: roundMoney(g.totalYieldEarned ?? current - principal),
        ...(g.pillar === 'dreams'
          ? { priorityOrder: g.priorityOrder ?? idx + 1 }
          : {}),
      };
    });

  return [shieldVault, ...remainingGoals, wealthVault];
}

export interface ShieldHealthResult {
  shieldBalance: number;
  essentialMonthlyCost: number;
  shieldFloorMonths: number;
  shieldTargetMonths: number;
  shieldFloorAmount: number;
  shieldTargetAmount: number;
  coverageMonths: number;
  phase: ShieldPhase;
  isBelowEmergencyFloor: boolean;
  isFloorSecured: boolean;
  isTankFull: boolean;
  usableFatAmount: number;
  fatAvailableForWithdrawal: number;
  postTankYieldSurplus: number;
  missingToFloorAmount: number;
  missingToTargetAmount: number;
  effectiveRecoveryMode: boolean;
  isCostExpansionBelowFloor: boolean;
  hasUnresolvedFloorBreach: boolean;
  pillarRatios: { shield: number; dreams: number; wealth: number };
}

export interface CalculateShieldHealthOptions {
  hasUnresolvedFloorBreach?: boolean;
  previousEssentialMonthlyCost?: number | null;
  costExpansionDetected?: boolean;
  costExpansionSplit?: { shield: number; dreams: number; wealth: number } | null;
  phaseRatios?: PhaseRatiosConfig | null;
}

export const DEFAULT_COST_EXPANSION_SPLIT = {
  shield: 0.65,
  dreams: 0.25,
  wealth: 0.1,
} as const;

export const DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT = {
  shield: 10.5,
  dreams: 10.5,
  wealth: 11.5,
} as const;

/**
 * Protocolo X — Média móvel de até 3 meses do custo essencial real (sem canceláveis).
 */
export function calculateRollingEssentialCost(
  monthlyEssentialHistory: number[],
  fallbackCurrentMonthCost = 0
): number {
  const valid = (monthlyEssentialHistory ?? [])
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .slice(-3);

  if (valid.length === 0) {
    return roundMoney(Math.max(0, fallbackCurrentMonthCost || 0));
  }

  const avg = valid.reduce((sum, val) => sum + val, 0) / valid.length;
  return roundMoney(Math.max(0, avg));
}

function normalizeSplitRatiosWithFallback(
  split: Partial<PillarRatioTriple> | null | undefined,
  fallback: PillarRatioTriple
): PillarRatioTriple {
  if (!split) return { ...fallback };
  const s = Math.max(0, Number.isFinite(split.shield) ? Number(split.shield) : 0);
  const d = Math.max(0, Number.isFinite(split.dreams) ? Number(split.dreams) : 0);
  const w = Math.max(0, Number.isFinite(split.wealth) ? Number(split.wealth) : 0);
  const sum = s + d + w;
  if (sum <= 0) return { ...fallback };
  return {
    shield: Number((s / sum).toFixed(4)),
    dreams: Number((d / sum).toFixed(4)),
    wealth: Number((w / sum).toFixed(4)),
  };
}

function normalizeSplitRatios(
  split?: { shield: number; dreams: number; wealth: number } | null
): { shield: number; dreams: number; wealth: number } {
  return normalizeSplitRatiosWithFallback(split, DEFAULT_COST_EXPANSION_SPLIT);
}

export function resolvePhaseRatios(
  policy?: Partial<InvestmentAllocationPolicy> | null
): PhaseRatiosConfig {
  return {
    phaseA: normalizeSplitRatiosWithFallback(
      policy?.phaseRatios?.phaseA,
      DEFAULT_PHASE_RATIOS.phaseA
    ),
    phaseB: normalizeSplitRatiosWithFallback(
      policy?.phaseRatios?.phaseB,
      DEFAULT_PHASE_RATIOS.phaseB
    ),
    phaseC: normalizeSplitRatiosWithFallback(
      policy?.phaseRatios?.phaseC,
      DEFAULT_PHASE_RATIOS.phaseC
    ),
  };
}

/**
 * Calcula a saúde trifásica do Escudo de Segurança:
 * - Emergência Real (< 4m com breach/resgate ou construção inicial): 100% Shield / 0% Dreams / 0% Wealth
 * - Reajuste de Padrão de Vida (< 4m por aumento de custo sem saque): 65% Shield / 25% Dreams / 10% Wealth (`cost_expansion_rebalance`)
 * - Fase 2 (4m – 10m): `shield_building` -> 50% Shield / 25% Dreams / 25% Wealth
 * - Fase 3 (>= 10m): `shield_complete_wealth_focus` -> 0% Shield / 75% Dreams / 25% Wealth
 */
export function calculateShieldHealth(
  shieldVaultOrBalance: Goal | number | null | undefined,
  monthlyEssentialCost: number,
  shieldFloorMonths = DEFAULT_HOUSEHOLD_CONFIG.shieldFloorMonths,
  shieldTargetMonths = DEFAULT_HOUSEHOLD_CONFIG.shieldTargetMonths,
  shieldRecoveryMode = false,
  options?: CalculateShieldHealthOptions
): ShieldHealthResult {
  const shieldBalance = roundMoney(
    Math.max(
      0,
      typeof shieldVaultOrBalance === 'number'
        ? shieldVaultOrBalance
        : shieldVaultOrBalance?.currentAmount ?? 0
    )
  );
  const essentialMonthlyCost = roundMoney(Math.max(0, monthlyEssentialCost || 0));
  const floorMonths = Math.max(0, shieldFloorMonths);
  const targetMonths = Math.max(floorMonths, shieldTargetMonths);

  const shieldFloorAmount = roundMoney(essentialMonthlyCost * floorMonths);
  const shieldTargetAmount = roundMoney(essentialMonthlyCost * targetMonths);

  const coverageMonths =
    essentialMonthlyCost > 0
      ? Number((shieldBalance / essentialMonthlyCost).toFixed(2))
      : shieldBalance > 0
      ? targetMonths
      : 0;

  const isBelowEmergencyFloor =
    essentialMonthlyCost > 0
      ? shieldBalance < shieldFloorAmount - 0.005
      : shieldBalance <= 0;

  const isFloorSecured = !isBelowEmergencyFloor;
  const isTankFull =
    essentialMonthlyCost > 0 && shieldTargetAmount > 0
      ? shieldBalance >= shieldTargetAmount - 0.005
      : false;

  const explicitBreach = Boolean(options?.hasUnresolvedFloorBreach);
  const prevCost = options?.previousEssentialMonthlyCost;
  const costIncreased =
    typeof prevCost === 'number' &&
    Number.isFinite(prevCost) &&
    prevCost > 0 &&
    essentialMonthlyCost > prevCost + 0.01;

  const isCostExpansionBelowFloor =
    isBelowEmergencyFloor &&
    !shieldRecoveryMode &&
    !explicitBreach &&
    Boolean(options?.costExpansionDetected || costIncreased);

  const effectiveRecoveryMode = Boolean(
    !isCostExpansionBelowFloor && (shieldRecoveryMode || isBelowEmergencyFloor || explicitBreach)
  );

  let phase: ShieldPhase;
  let pillarRatios: { shield: number; dreams: number; wealth: number };
  const resolvedPhases: PhaseRatiosConfig = {
    phaseA: normalizeSplitRatiosWithFallback(
      options?.phaseRatios?.phaseA,
      DEFAULT_PHASE_RATIOS.phaseA
    ),
    phaseB: normalizeSplitRatiosWithFallback(
      options?.phaseRatios?.phaseB,
      DEFAULT_PHASE_RATIOS.phaseB
    ),
    phaseC: normalizeSplitRatiosWithFallback(
      options?.phaseRatios?.phaseC,
      DEFAULT_PHASE_RATIOS.phaseC
    ),
  };

  if (isCostExpansionBelowFloor) {
    phase = 'cost_expansion_rebalance';
    pillarRatios = normalizeSplitRatios(options?.costExpansionSplit);
  } else if (effectiveRecoveryMode) {
    phase = 'emergency_floor_building';
    const explicitEmergency = Boolean(shieldRecoveryMode || explicitBreach);
    pillarRatios = explicitEmergency
      ? { shield: 1, dreams: 0, wealth: 0 }
      : resolvedPhases.phaseA;
  } else if (!isTankFull) {
    phase = 'shield_building';
    pillarRatios = resolvedPhases.phaseB;
  } else {
    phase = 'shield_complete_wealth_focus';
    pillarRatios = resolvedPhases.phaseC;
  }

  const usableFatAmount = roundMoney(Math.max(0, shieldBalance - shieldFloorAmount));
  const postTankYieldSurplus =
    isTankFull && shieldTargetAmount > 0
      ? roundMoney(Math.max(0, shieldBalance - shieldTargetAmount))
      : 0;

  return {
    shieldBalance,
    essentialMonthlyCost,
    shieldFloorMonths: floorMonths,
    shieldTargetMonths: targetMonths,
    shieldFloorAmount,
    shieldTargetAmount,
    coverageMonths,
    phase,
    isBelowEmergencyFloor,
    isFloorSecured,
    isTankFull,
    usableFatAmount,
    fatAvailableForWithdrawal: usableFatAmount,
    postTankYieldSurplus,
    missingToFloorAmount: roundMoney(Math.max(0, shieldFloorAmount - shieldBalance)),
    missingToTargetAmount: roundMoney(Math.max(0, shieldTargetAmount - shieldBalance)),
    effectiveRecoveryMode,
    isCostExpansionBelowFloor,
    hasUnresolvedFloorBreach: explicitBreach,
    pillarRatios,
  };
}

export interface SmartMonthlyRoutingInput {
  investableAmount: number;
  goals: Goal[];
  shieldHealth: ShieldHealthResult;
  policy?: Partial<InvestmentAllocationPolicy> | null;
  shieldRecoveryMode?: boolean;
}

export interface SmartMonthlyRoutingResult {
  totalInvestableAmount: number;
  phase: ShieldPhase;
  appliedMode: InvestmentPolicyMode;
  appliedPillarRatios: { shield: number; dreams: number; wealth: number };
  byPillar: Record<GoalPillar, number>;
  goalAllocations: RoutedGoalAllocation[];
  usedDreamsFallback: boolean;
  temporaryFocusAutoCompleted: boolean;
  suggestedNextPolicy: InvestmentAllocationPolicy | null;
  shieldOverflowRedirected: number;
  projectedShieldBalanceAfter: number;
  projectedShieldTankFullAfter: boolean;
}

function distributeDreamsCents(
  dreamsCents: number,
  activeDreams: Array<{ goal: Goal; originalIdx: number }>,
  mode: DreamDistributionMode
): { centsByGoalIdx: Map<number, number>; leftoverCents: number } {
  const centsByGoalIdx = new Map<number, number>();
  if (dreamsCents <= 0 || activeDreams.length === 0) {
    return { centsByGoalIdx, leftoverCents: Math.max(0, dreamsCents) };
  }

  const ordered = [...activeDreams].sort((a, b) => {
    const pa = a.goal.priorityOrder ?? Number.MAX_SAFE_INTEGER;
    const pb = b.goal.priorityOrder ?? Number.MAX_SAFE_INTEGER;
    if (pa !== pb) return pa - pb;
    const da = a.goal.deadline || '9999-12-31';
    const db = b.goal.deadline || '9999-12-31';
    if (da !== db) return da.localeCompare(db);
    return a.originalIdx - b.originalIdx;
  });

  if (mode === 'sequential_priority') {
    let remaining = dreamsCents;
    for (const item of ordered) {
      if (remaining <= 0) break;
      const roomCents =
        item.goal.targetAmount > 0
          ? Math.max(0, Math.round((item.goal.targetAmount - item.goal.currentAmount) * 100))
          : remaining;
      const give = Math.min(remaining, roomCents);
      if (give > 0) {
        centsByGoalIdx.set(item.originalIdx, give);
        remaining -= give;
      }
    }
    return { centsByGoalIdx, leftoverCents: remaining };
  }

  // Weighted distribution with cap-aware spillover
  let remaining = dreamsCents;
  let eligible = ordered.filter(
    (item) =>
      item.goal.targetAmount <= 0 ||
      Math.round((item.goal.targetAmount - item.goal.currentAmount) * 100) > 0
  );

  while (remaining > 0 && eligible.length > 0) {
    const weights = eligible.map((item) =>
      Number.isFinite(item.goal.autoAllocateWeight) && item.goal.autoAllocateWeight > 0
        ? item.goal.autoAllocateWeight
        : 1
    );
    const shares = allocateCentsByWeights(remaining, weights);
    let distributedThisPass = 0;
    const nextEligible: typeof eligible = [];

    eligible.forEach((item, pos) => {
      const already = centsByGoalIdx.get(item.originalIdx) ?? 0;
      const maxRoom =
        item.goal.targetAmount > 0
          ? Math.max(0, Math.round((item.goal.targetAmount - item.goal.currentAmount) * 100) - already)
          : shares[pos];
      const give = Math.min(shares[pos], maxRoom);
      if (give > 0) {
        centsByGoalIdx.set(item.originalIdx, already + give);
        distributedThisPass += give;
      }
      if (
        item.goal.targetAmount <= 0 ||
        already + give < Math.round((item.goal.targetAmount - item.goal.currentAmount) * 100)
      ) {
        nextEligible.push(item);
      }
    });

    remaining -= distributedThisPass;
    if (distributedThisPass === 0) break;
    eligible = nextEligible;
  }

  return { centsByGoalIdx, leftoverCents: remaining };
}

/**
 * Roteador inteligente dos 3 Pilares com:
 * - Fallbacks automáticos quando o casal não possui Sonhos ativos (75/0/25 na fase 4m–10m; 0/0/100 no Tanque Cheio)
 * - Trava absoluta de recuperação abaixo de 4 meses (100% Escudo)
 * - Modo Foco Temporário com desativação sugerida ao completar a meta
 * - Sub-distribuição sequencial por prioridade ou ponderada entre Sonhos
 */
export function calculateSmartMonthlyRouting(
  input: SmartMonthlyRoutingInput
): SmartMonthlyRoutingResult {
  const totalInvestableAmount = roundMoney(Math.max(0, input.investableAmount || 0));
  const totalCents = Math.round(totalInvestableAmount * 100);
  const goals = (input.goals ?? []).filter(Boolean);
  const dreamMode: DreamDistributionMode =
    input.policy?.dreamDistributionMode === 'weighted' ? 'weighted' : 'sequential_priority';
  const hasExplicitBreachOrRecovery = Boolean(
    input.shieldRecoveryMode ||
      input.shieldHealth.hasUnresolvedFloorBreach ||
      input.policy?.mode === 'emergency_recovery'
  );
  const recoveryActive = Boolean(
    hasExplicitBreachOrRecovery || input.shieldHealth.effectiveRecoveryMode
  );
  const resolvedPhases = resolvePhaseRatios(input.policy);

  const shieldGoals = goals
    .map((goal, originalIdx) => ({ goal, originalIdx }))
    .filter((item) => item.goal.pillar === 'shield');
  const activeDreamGoals = goals
    .map((goal, originalIdx) => ({ goal, originalIdx }))
    .filter(
      (item) =>
        item.goal.pillar === 'dreams' &&
        (item.goal.targetAmount <= 0 || item.goal.currentAmount < item.goal.targetAmount - 0.005)
    );
  const wealthGoals = goals
    .map((goal, originalIdx) => ({ goal, originalIdx }))
    .filter((item) => item.goal.pillar === 'wealth');

  const hasActiveDreams = activeDreamGoals.length > 0;
  let usedDreamsFallback = false;
  let temporaryFocusAutoCompleted = false;
  let suggestedNextPolicy: InvestmentAllocationPolicy | null = null;
  let appliedMode: InvestmentPolicyMode = recoveryActive
    ? 'emergency_recovery'
    : input.policy?.mode === 'temporary_focus'
    ? 'temporary_focus'
    : 'auto_shield_phases';

  let ratios = { ...input.shieldHealth.pillarRatios };

  if (
    recoveryActive ||
    input.shieldHealth.phase === 'emergency_floor_building' ||
    input.shieldHealth.phase === 'phase_a_building_floor' ||
    input.shieldHealth.phase === 'emergency_recovery'
  ) {
    const forceFullShieldEmergency =
      hasExplicitBreachOrRecovery ||
      input.policy?.mode === 'temporary_focus' ||
      !input.policy?.phaseRatios?.phaseA;
    appliedMode = recoveryActive ? 'emergency_recovery' : 'auto_shield_phases';
    if (forceFullShieldEmergency) {
      ratios = { shield: 1, dreams: 0, wealth: 0 };
    } else if (hasActiveDreams) {
      ratios = resolvedPhases.phaseA;
    } else {
      usedDreamsFallback = resolvedPhases.phaseA.dreams > 0;
      ratios = {
        shield: Number((resolvedPhases.phaseA.shield + resolvedPhases.phaseA.dreams).toFixed(4)),
        dreams: 0,
        wealth: resolvedPhases.phaseA.wealth,
      };
    }
  } else if (input.shieldHealth.phase === 'cost_expansion_rebalance') {
    const baseSplit = normalizeSplitRatios(
      input.policy?.costExpansionSplit ?? input.shieldHealth.pillarRatios
    );
    if (hasActiveDreams) {
      ratios = baseSplit;
    } else {
      usedDreamsFallback = baseSplit.dreams > 0;
      ratios = {
        shield: Number((baseSplit.shield + baseSplit.dreams).toFixed(4)),
        dreams: 0,
        wealth: baseSplit.wealth,
      };
    }
  } else if (
    input.shieldHealth.phase === 'shield_building' ||
    input.shieldHealth.phase === 'phase_b_growing_to_tank'
  ) {
    const baseB = resolvedPhases.phaseB;
    if (hasActiveDreams) {
      ratios = baseB;
    } else {
      usedDreamsFallback = baseB.dreams > 0;
      ratios = {
        shield: Number((baseB.shield + baseB.dreams).toFixed(4)),
        dreams: 0,
        wealth: baseB.wealth,
      };
    }
  } else {
    // shield_complete_wealth_focus / phase_c_full_tank (>= 10m)
    const baseC = resolvedPhases.phaseC;
    if (hasActiveDreams) {
      ratios = baseC;
    } else {
      usedDreamsFallback = baseC.dreams > 0;
      ratios = {
        shield: baseC.shield,
        dreams: 0,
        wealth: Number((baseC.wealth + baseC.dreams).toFixed(4)),
      };
    }
  }

  const allocatedCents = new Array<number>(goals.length).fill(0);
  const overflowFromShieldCents = new Array<number>(goals.length).fill(0);
  let shieldOverflowCents = 0;

  if (totalCents > 0 && goals.length > 0) {
    const distributeNonShield = (nonShieldCents: number, shieldWasCapped = false) => {
      if (nonShieldCents <= 0) return;

      const dRatio = ratios.dreams;
      const wRatio = ratios.wealth;
      let targetDreamsCents = 0;
      let targetWealthCents = 0;

      if (hasActiveDreams) {
        const sumRatio = dRatio + wRatio;
        if (sumRatio > 0) {
          targetDreamsCents = Math.round((dRatio / sumRatio) * nonShieldCents);
          targetWealthCents = nonShieldCents - targetDreamsCents;
        } else {
          targetWealthCents = nonShieldCents;
        }
      } else {
        targetWealthCents = nonShieldCents;
      }

      if (targetDreamsCents > 0) {
        const { centsByGoalIdx, leftoverCents } = distributeDreamsCents(
          targetDreamsCents,
          activeDreamGoals,
          dreamMode
        );
        centsByGoalIdx.forEach((c, idx) => {
          allocatedCents[idx] += c;
          if (shieldWasCapped) overflowFromShieldCents[idx] += c;
        });
        targetWealthCents += leftoverCents;
      }

      if (targetWealthCents > 0) {
        const wealthTargets = wealthGoals.length > 0 ? wealthGoals : shieldGoals;
        const wShares = allocateCentsByWeights(
          targetWealthCents,
          wealthTargets.map((item) => item.goal.autoAllocateWeight || 1)
        );
        wealthTargets.forEach((item, pos) => {
          allocatedCents[item.originalIdx] += wShares[pos];
          if (shieldWasCapped) overflowFromShieldCents[item.originalIdx] += wShares[pos];
        });
      }
    };

    const focusGoalIdx =
      appliedMode === 'temporary_focus' && input.policy?.temporaryFocusGoalId
        ? goals.findIndex((g) => g.id === input.policy!.temporaryFocusGoalId)
        : -1;

    if (appliedMode === 'temporary_focus' && focusGoalIdx >= 0) {
      const focusGoal = goals[focusGoalIdx];
      const remainingNeedCents =
        focusGoal.targetAmount > 0
          ? Math.max(0, Math.round((focusGoal.targetAmount - focusGoal.currentAmount) * 100))
          : totalCents;

      const autoDisableFocus = input.policy?.autoDisableFocusOnCompletion !== false;

      if (remainingNeedCents <= 0) {
        if (autoDisableFocus) {
          temporaryFocusAutoCompleted = true;
          suggestedNextPolicy = {
            ...input.policy,
            mode: 'auto_shield_phases',
            dreamDistributionMode: dreamMode,
            temporaryFocusGoalId: null,
            temporaryFocusRatio: null,
            temporaryFocusReason: null,
            updatedAt: new Date().toISOString(),
          };
        }
        appliedMode = 'auto_shield_phases';
      } else {
        const focusShare = clampRate(input.policy?.temporaryFocusRatio ?? 0.75, 0.1, 1);
        const desiredFocusCents = Math.round(totalCents * focusShare);
        const grantedFocusCents = Math.min(desiredFocusCents, remainingNeedCents);
        allocatedCents[focusGoalIdx] += grantedFocusCents;

        if (grantedFocusCents >= remainingNeedCents && autoDisableFocus) {
          temporaryFocusAutoCompleted = true;
          suggestedNextPolicy = {
            ...input.policy,
            mode: 'auto_shield_phases',
            dreamDistributionMode: dreamMode,
            temporaryFocusGoalId: null,
            temporaryFocusRatio: null,
            temporaryFocusReason: null,
            updatedAt: new Date().toISOString(),
          };
        }

        const remainderCents = totalCents - grantedFocusCents;
        if (remainderCents > 0) {
          const fallbackWealth = wealthGoals.filter((w) => w.originalIdx !== focusGoalIdx);
          const fallbackTargets =
            fallbackWealth.length > 0
              ? fallbackWealth
              : shieldGoals.filter((s) => s.originalIdx !== focusGoalIdx);
          if (fallbackTargets.length > 0) {
            const remShares = allocateCentsByWeights(
              remainderCents,
              fallbackTargets.map((item) => item.goal.autoAllocateWeight || 1)
            );
            fallbackTargets.forEach((item, pos) => {
              allocatedCents[item.originalIdx] += remShares[pos];
            });
          } else {
            allocatedCents[focusGoalIdx] += remainderCents;
          }
        }
      }
    }

    if (appliedMode !== 'temporary_focus') {
      const rawShieldCents =
        shieldGoals.length > 0 ? Math.round(totalCents * ratios.shield) : 0;
      const remainingShieldRoomCents =
        input.shieldHealth.shieldTargetAmount > 0
          ? Math.max(0, Math.round(input.shieldHealth.missingToTargetAmount * 100))
          : rawShieldCents;

      const grantedShieldCents =
        ratios.shield >= 1 && recoveryActive
          ? rawShieldCents
          : Math.min(rawShieldCents, remainingShieldRoomCents);

      if (rawShieldCents > grantedShieldCents) {
        shieldOverflowCents = rawShieldCents - grantedShieldCents;
      }

      if (grantedShieldCents > 0 && shieldGoals.length > 0) {
        const sShares = allocateCentsByWeights(
          grantedShieldCents,
          shieldGoals.map((item) => item.goal.autoAllocateWeight || 1)
        );
        shieldGoals.forEach((item, pos) => {
          allocatedCents[item.originalIdx] += sShares[pos];
        });
      }

      const nonShieldCents = totalCents - grantedShieldCents;
      distributeNonShield(nonShieldCents, shieldOverflowCents > 0);
    }
  }

  const byPillar: Record<GoalPillar, number> = {
    shield: 0,
    dreams: 0,
    wealth: 0,
  };

  const goalAllocations: RoutedGoalAllocation[] = goals.map((g, idx) => {
    const amount = roundMoney(allocatedCents[idx] / 100);
    byPillar[g.pillar] = roundMoney(byPillar[g.pillar] + amount);
    return {
      goalId: g.id ?? `goal-${idx}`,
      title: g.title,
      pillar: g.pillar,
      amount,
      overflowedFromShield: roundMoney(overflowFromShieldCents[idx] / 100),
    };
  });

  const projectedShieldBalanceAfter = roundMoney(
    input.shieldHealth.shieldBalance + byPillar.shield
  );
  const projectedShieldTankFullAfter =
    input.shieldHealth.shieldTargetAmount > 0 &&
    projectedShieldBalanceAfter >= input.shieldHealth.shieldTargetAmount - 0.005;

  const actualRatios =
    totalInvestableAmount > 0
      ? {
          shield: Number((byPillar.shield / totalInvestableAmount).toFixed(4)),
          dreams: Number((byPillar.dreams / totalInvestableAmount).toFixed(4)),
          wealth: Number((byPillar.wealth / totalInvestableAmount).toFixed(4)),
        }
      : ratios;

  return {
    totalInvestableAmount,
    phase: input.shieldHealth.phase,
    appliedMode,
    appliedPillarRatios: actualRatios,
    byPillar,
    goalAllocations,
    usedDreamsFallback,
    temporaryFocusAutoCompleted,
    suggestedNextPolicy,
    shieldOverflowRedirected: roundMoney(shieldOverflowCents / 100),
    projectedShieldBalanceAfter,
    projectedShieldTankFullAfter,
  };
}

export interface MarkToMarketResult {
  updatedGoal: Goal;
  principal: number;
  yieldEarned: number;
  yieldDelta: number;
}

/**
 * Registra marcação a mercado mensal de um cofre/meta sem alterar o principal aportado:
 * `totalYieldEarned = newMarketBalance - totalPrincipalContributed`.
 */
export function recordInvestmentMarkToMarket(
  goal: Goal,
  newMarketBalance: number,
  date: string = new Date().toISOString()
): MarkToMarketResult {
  const safeBalance = roundMoney(Math.max(0, newMarketBalance));
  const principal = roundMoney(
    Math.max(0, goal.totalPrincipalContributed ?? goal.currentAmount ?? 0)
  );
  const previousYield = roundMoney(goal.totalYieldEarned ?? 0);
  const yieldEarned = roundMoney(safeBalance - principal);
  const yieldDelta = roundMoney(yieldEarned - previousYield);

  return {
    updatedGoal: {
      ...goal,
      currentAmount: safeBalance,
      totalPrincipalContributed: principal,
      totalYieldEarned: yieldEarned,
      lastMarkToMarketAt: date,
    },
    principal,
    yieldEarned,
    yieldDelta,
  };
}

export interface ExecuteGoalRedemptionInput {
  goal: Goal;
  amount: number;
  reason: string;
  destination?: GoalRedemption['destination'];
  shieldMetrics?: ShieldMetricsResult | ShieldHealthResult;
  confirmedEmergency?: boolean;
  redeemedByUid: string;
  date: string;
  cycleId: string;
  createdAt?: string;
}

export interface ExecuteGoalRedemptionResult {
  updatedGoal: Goal;
  redemptionRecord: GoalRedemption;
  isEmergencyFloorBreach: boolean;
  triggerShieldRecoveryMode: boolean;
  opportunityCost30y: number;
  freeCashInAccountImpact: 0;
}

/**
 * Executa resgate real de qualquer pilar com auditoria:
 * - Protege o Chão Intocável de 4 meses exigindo confirmação explícita de emergência
 * - Dispara `triggerShieldRecoveryMode` se o resgate deixar o Escudo abaixo de 4 meses
 * - Calcula o custo de oportunidade em 30 anos (8% a.a. real)
 */
export function executeGoalRedemption(
  input: ExecuteGoalRedemptionInput
): ExecuteGoalRedemptionResult {
  const amt = roundMoney(Math.abs(input.amount));
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Informe um valor positivo válido para o resgate.');
  }
  const cleanReason = (input.reason || '').trim().slice(0, 300);
  if (!cleanReason) {
    throw new Error('Informe o motivo do resgate para manter a auditoria patrimonial.');
  }
  const currentBalance = roundMoney(Math.max(0, input.goal.currentAmount || 0));
  if (amt > currentBalance + 0.005) {
    throw new Error('Saldo insuficiente no cofre selecionado para este resgate.');
  }

  const floorAmount = input.shieldMetrics?.shieldFloorAmount ?? 0;
  const currentShieldBalance = input.shieldMetrics
    ? 'currentShieldBalance' in input.shieldMetrics
      ? input.shieldMetrics.currentShieldBalance
      : input.shieldMetrics.shieldBalance
    : currentBalance;
  const isShield = input.goal.pillar === 'shield';
  const projectedShieldAfter = isShield
    ? roundMoney(currentShieldBalance - amt)
    : currentShieldBalance;

  const isEmergencyFloorBreach =
    isShield && floorAmount > 0 && projectedShieldAfter < floorAmount - 0.005;

  if (isEmergencyFloorBreach && !input.confirmedEmergency) {
    throw new Error(
      'Este resgate perfura o Chão Intocável de 4 meses do Escudo. Confirme explicitamente que se trata de uma emergência real.'
    );
  }

  const opportunityCost30y = roundMoney(
    amt * Math.pow(1 + DEFAULT_REAL_ANNUAL_RETURN_RATE, 30)
  );

  const nextCurrent = roundMoney(Math.max(0, currentBalance - amt));
  const prevPrincipal = roundMoney(
    Math.max(0, input.goal.totalPrincipalContributed ?? currentBalance)
  );
  const nextPrincipal = roundMoney(Math.max(0, prevPrincipal - amt));
  const nextYield = roundMoney(nextCurrent - nextPrincipal);

  const updatedGoal: Goal = {
    ...input.goal,
    currentAmount: nextCurrent,
    totalPrincipalContributed: nextPrincipal,
    totalYieldEarned: nextYield,
  };

  const resolvedDestination: GoalRedemption['destination'] =
    input.destination ??
    (input.goal.pillar === 'shield'
      ? 'cash_emergency'
      : input.goal.pillar === 'dreams'
      ? 'dream_purchase'
      : 'wealth_redemption');

  const createdAt = input.createdAt || new Date().toISOString();
  const redemptionRecord: GoalRedemption = {
    goalId: input.goal.id || '',
    pillar: input.goal.pillar,
    amount: amt,
    reason: cleanReason,
    destination: resolvedDestination,
    isEmergencyFloorBreach,
    opportunityCost30y,
    redeemedByUid: input.redeemedByUid,
    date: input.date,
    cycleId: input.cycleId,
    createdAt,
  };

  return {
    updatedGoal,
    redemptionRecord,
    isEmergencyFloorBreach,
    triggerShieldRecoveryMode: isEmergencyFloorBreach,
    opportunityCost30y,
    freeCashInAccountImpact: 0,
  };
}

export interface ExecuteInternalPillarTransferInput {
  fromGoal: Goal;
  toGoal: Goal;
  amount: number;
  reason?: string;
  transferredByUid: string;
  date: string;
  cycleId: string;
  shieldMetrics?: ShieldMetricsResult | ShieldHealthResult;
  confirmedBelowFloor?: boolean;
  createdAt?: string;
}

export interface ExecuteInternalPillarTransferResult {
  updatedFromGoal: Goal;
  updatedToGoal: Goal;
  transferRecord: InternalPillarTransfer;
  freeCashImpact: 0;
}

/**
 * Remanejamento interno entre cofres/pilares sem alterar Bolo do Mês nem Livre na Conta Agora.
 * Conserva exatamente a soma total de saldo, principal aportado e rendimento acumulado.
 */
export function executeInternalPillarTransfer(
  input: ExecuteInternalPillarTransferInput
): ExecuteInternalPillarTransferResult {
  const fromId = input.fromGoal.id || '';
  const toId = input.toGoal.id || '';
  if (!fromId || !toId || fromId === toId) {
    throw new Error('Selecione dois cofres diferentes para o remanejamento interno.');
  }

  const amt = roundMoney(Math.abs(input.amount));
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Informe um valor positivo válido para o remanejamento.');
  }

  const fromBalance = roundMoney(Math.max(0, input.fromGoal.currentAmount || 0));
  if (amt > fromBalance + 0.005) {
    throw new Error('Saldo insuficiente no cofre de origem para o remanejamento.');
  }

  if (input.fromGoal.pillar === 'shield' && !input.confirmedBelowFloor && input.shieldMetrics) {
    const floorAmount = input.shieldMetrics.shieldFloorAmount ?? 0;
    const curShield =
      'currentShieldBalance' in input.shieldMetrics
        ? input.shieldMetrics.currentShieldBalance
        : input.shieldMetrics.shieldBalance;
    if (floorAmount > 0 && curShield - amt < floorAmount - 0.005) {
      throw new Error(
        'Remanejar esse valor do Escudo viola o Chão Intocável de 4 meses.'
      );
    }
  }

  const fromPrincipal = roundMoney(
    Math.max(0, input.fromGoal.totalPrincipalContributed ?? fromBalance)
  );
  const principalMoved = roundMoney(Math.min(fromPrincipal, amt));

  const nextFromBalance = roundMoney(Math.max(0, fromBalance - amt));
  const nextFromPrincipal = roundMoney(Math.max(0, fromPrincipal - principalMoved));
  const nextFromYield = roundMoney(nextFromBalance - nextFromPrincipal);

  const toBalance = roundMoney(Math.max(0, input.toGoal.currentAmount || 0));
  const toPrincipal = roundMoney(
    Math.max(0, input.toGoal.totalPrincipalContributed ?? toBalance)
  );
  const nextToBalance = roundMoney(toBalance + amt);
  const nextToPrincipal = roundMoney(toPrincipal + principalMoved);
  const nextToYield = roundMoney(nextToBalance - nextToPrincipal);

  const updatedFromGoal: Goal = {
    ...input.fromGoal,
    currentAmount: nextFromBalance,
    totalPrincipalContributed: nextFromPrincipal,
    totalYieldEarned: nextFromYield,
  };

  const updatedToGoal: Goal = {
    ...input.toGoal,
    currentAmount: nextToBalance,
    totalPrincipalContributed: nextToPrincipal,
    totalYieldEarned: nextToYield,
  };

  const createdAt = input.createdAt || new Date().toISOString();
  const transferRecord: InternalPillarTransfer = {
    fromGoalId: fromId,
    toGoalId: toId,
    fromPillar: input.fromGoal.pillar,
    toPillar: input.toGoal.pillar,
    amount: amt,
    reason: input.reason ? input.reason.trim().slice(0, 300) : null,
    transferredByUid: input.transferredByUid,
    date: input.date,
    cycleId: input.cycleId,
    createdAt,
  };

  return {
    updatedFromGoal,
    updatedToGoal,
    transferRecord,
    freeCashImpact: 0,
  };
}

export interface WealthCompoundCurveInput {
  initialBalance: number;
  initialPrincipal?: number;
  monthlyContribution: number;
  annualRealRate?: number;
  horizonsYears?: number[];
}

export interface WealthCompoundPoint {
  year: number;
  month: number;
  totalBalance: number;
  principalAccumulated: number;
  interestEarned: number;
  passiveMonthlyIncomeEstimate: number;
}

export interface WealthCompoundCurveResult {
  annualRealRate: number;
  monthlyEffectiveRate: number;
  yearlySeries: WealthCompoundPoint[];
  milestones: Record<number, WealthCompoundPoint>;
}

/**
 * Simulador composto em horizonte de longo prazo (10, 20, 30 e 50 anos)
 * separando explicitamente capital principal acumulado vs. juros compostos reais.
 */
export function projectWealthCompoundCurve(
  input: WealthCompoundCurveInput
): WealthCompoundCurveResult {
  const annualRealRate = Math.max(
    0,
    input.annualRealRate ?? DEFAULT_REAL_ANNUAL_RETURN_RATE
  );
  const monthlyEffectiveRate = Math.pow(1 + annualRealRate, 1 / 12) - 1;
  const horizons = Array.from(
    new Set((input.horizonsYears ?? [10, 20, 30, 50]).filter((y) => y > 0))
  ).sort((a, b) => a - b);
  const maxYear = horizons.length > 0 ? Math.max(...horizons) : 50;
  const totalMonths = Math.trunc(maxYear * 12);

  let balance = Math.max(0, input.initialBalance || 0);
  let principal = Math.max(0, input.initialPrincipal ?? balance);
  const monthlyContrib = Math.max(0, input.monthlyContribution || 0);

  const yearlySeries: WealthCompoundPoint[] = [];
  const horizonSet = new Set(horizons);
  const milestones: Record<number, WealthCompoundPoint> = {};

  for (let month = 1; month <= totalMonths; month++) {
    balance = balance * (1 + monthlyEffectiveRate) + monthlyContrib;
    principal += monthlyContrib;

    if (month % 12 === 0) {
      const year = month / 12;
      const totalBalance = roundMoney(balance);
      const principalAccumulated = roundMoney(principal);
      const point: WealthCompoundPoint = {
        year,
        month,
        totalBalance,
        principalAccumulated,
        interestEarned: roundMoney(totalBalance - principalAccumulated),
        passiveMonthlyIncomeEstimate: roundMoney(totalBalance * monthlyEffectiveRate),
      };
      yearlySeries.push(point);
      if (horizonSet.has(year)) {
        milestones[year] = point;
      }
    }
  }

  return {
    annualRealRate,
    monthlyEffectiveRate,
    yearlySeries,
    milestones,
  };
}

// =============================================================================
// ETAPA 8 — MOTOR POTE ÚNICO DE LIQUIDEZ DIÁRIA + FATIAS VIRTUAIS + ACELERADOR
// =============================================================================

export interface UnifiedPotMarkToMarketResult {
  updatedGoals: Goal[];
  summary: UnifiedInvestmentPotSummary;
  deltaYield: number;
  previousTotalMarketBalance: number;
  newTotalMarketBalance: number;
  yieldBeneficiaryGoalId: string | null;
  yieldBeneficiaryLabel: string;
}

function getSortedActiveDreamItems(
  goals: Goal[]
): Array<{ goal: Goal; originalIdx: number }> {
  return goals
    .map((goal, originalIdx) => ({ goal, originalIdx }))
    .filter(
      (item) =>
        item.goal.pillar === 'dreams' &&
        (item.goal.targetAmount <= 0 ||
          roundMoney(item.goal.currentAmount || 0) < roundMoney(item.goal.targetAmount) - 0.005)
    )
    .sort((a, b) => {
      const pa = a.goal.priorityOrder ?? Number.MAX_SAFE_INTEGER;
      const pb = b.goal.priorityOrder ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      const da = a.goal.deadline || '9999-12-31';
      const db = b.goal.deadline || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      return a.originalIdx - b.originalIdx;
    });
}

function resolveYieldStrategy(
  policy?: Partial<InvestmentAllocationPolicy> | null
): YieldRoutingStrategy {
  if (
    policy?.yieldRoutingStrategy === 'shield_first' ||
    policy?.yieldRoutingStrategy === 'proportional'
  ) {
    return policy.yieldRoutingStrategy;
  }
  return 'accelerate_dreams';
}

function resolveYieldBeneficiaryInfo(
  goals: Goal[],
  shieldHealth: ShieldHealthResult,
  policy?: Partial<InvestmentAllocationPolicy> | null
): { goalId: string | null; label: string } {
  const strategy = resolveYieldStrategy(policy);
  const shieldGoal =
    goals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID) ||
    goals.find((g) => g.pillar === 'shield') ||
    null;
  const wealthGoal =
    goals.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID) ||
    goals.find((g) => g.pillar === 'wealth') ||
    null;
  const activeDreams = getSortedActiveDreamItems(goals);
  const topDream = activeDreams[0]?.goal ?? null;

  if (strategy === 'proportional') {
    return {
      goalId: null,
      label: 'Rateio proporcional entre fatias',
    };
  }

  if (strategy === 'shield_first') {
    if (!shieldHealth.isTankFull && shieldGoal) {
      return {
        goalId: shieldGoal.id ?? SYSTEM_SHIELD_VAULT_ID,
        label: `${shieldGoal.title} (completando 10 meses)`,
      };
    }
    if (topDream) {
      return {
        goalId: topDream.id ?? null,
        label: `Acelerador: ${topDream.title}`,
      };
    }
    if (wealthGoal) {
      return {
        goalId: wealthGoal.id ?? SYSTEM_WEALTH_VAULT_ID,
        label: wealthGoal.title,
      };
    }
  }

  // Default: 'accelerate_dreams'
  if (shieldHealth.isBelowEmergencyFloor || shieldHealth.effectiveRecoveryMode) {
    return {
      goalId: shieldGoal?.id ?? SYSTEM_SHIELD_VAULT_ID,
      label: `${shieldGoal?.title || 'Escudo de Segurança'} (Proteção < ${shieldHealth.shieldFloorMonths}m)`,
    };
  }

  if (topDream) {
    return {
      goalId: topDream.id ?? null,
      label: `Acelerador: ${topDream.title}`,
    };
  }

  if (!shieldHealth.isTankFull && shieldGoal) {
    return {
      goalId: shieldGoal.id ?? SYSTEM_SHIELD_VAULT_ID,
      label: `${shieldGoal.title} (${shieldHealth.shieldFloorMonths}m–${shieldHealth.shieldTargetMonths}m)`,
    };
  }

  return {
    goalId: wealthGoal?.id ?? SYSTEM_WEALTH_VAULT_ID,
    label: wealthGoal?.title || 'Patrimônio & Liberdade',
  };
}

/**
 * Consolida todos os cofres e objetivos (Escudo, Sonhos e Patrimônio) na visão
 * de "Pote Único de Liquidez Diária" preservando `totalMarketBalance === principal + yield`.
 */
export function calculateUnifiedPotSummary(
  goals: Goal[],
  shieldHealth: ShieldHealthResult,
  policy?: Partial<InvestmentAllocationPolicy> | null
): UnifiedInvestmentPotSummary {
  const safeGoals = (goals ?? []).filter(Boolean);

  let shieldSliceBalance = 0;
  let dreamsSliceBalance = 0;
  let wealthSliceBalance = 0;
  let totalPrincipalContributed = 0;
  let lastMarkToMarketAt: string | null = null;

  for (const g of safeGoals) {
    const cur = roundMoney(Math.max(0, g.currentAmount || 0));
    const principal = roundMoney(
      Math.max(0, g.totalPrincipalContributed ?? g.currentAmount ?? 0)
    );
    totalPrincipalContributed = roundMoney(totalPrincipalContributed + principal);

    if (g.pillar === 'shield') {
      shieldSliceBalance = roundMoney(shieldSliceBalance + cur);
    } else if (g.pillar === 'dreams') {
      dreamsSliceBalance = roundMoney(dreamsSliceBalance + cur);
    } else {
      wealthSliceBalance = roundMoney(wealthSliceBalance + cur);
    }

    if (
      typeof g.lastMarkToMarketAt === 'string' &&
      g.lastMarkToMarketAt.trim() &&
      (!lastMarkToMarketAt || g.lastMarkToMarketAt > lastMarkToMarketAt)
    ) {
      lastMarkToMarketAt = g.lastMarkToMarketAt.trim();
    }
  }

  const totalMarketBalance = roundMoney(
    shieldSliceBalance + dreamsSliceBalance + wealthSliceBalance
  );
  const totalYieldEarned = roundMoney(totalMarketBalance - totalPrincipalContributed);
  const beneficiary = resolveYieldBeneficiaryInfo(safeGoals, shieldHealth, policy);

  return {
    totalMarketBalance,
    totalPrincipalContributed,
    totalYieldEarned,
    shieldSliceBalance,
    dreamsSliceBalance,
    wealthSliceBalance,
    activeYieldBeneficiaryLabel: beneficiary.label,
    lastMarkToMarketAt,
  };
}

/**
 * Marcação a mercado unificada do Pote Único:
 * Compara o saldo real informado da conta/CDB contra a soma atual das fatias,
 * apura `deltaYield` e roteia o rendimento para o beneficiário estratégico sem alterar o Principal.
 */
export function recordUnifiedPotMarkToMarket(
  goals: Goal[],
  newConsolidatedMarketBalance: number,
  shieldHealth: ShieldHealthResult,
  policy?: Partial<InvestmentAllocationPolicy> | null,
  recordedAtISO: string = new Date().toISOString()
): UnifiedPotMarkToMarketResult {
  const safeGoals: Goal[] = (goals ?? []).filter(Boolean).map((g) => {
    const cur = roundMoney(Math.max(0, g.currentAmount || 0));
    const principal = roundMoney(
      Math.max(0, g.totalPrincipalContributed ?? g.currentAmount ?? 0)
    );
    return {
      ...g,
      currentAmount: cur,
      totalPrincipalContributed: principal,
      totalYieldEarned: roundMoney(g.totalYieldEarned ?? cur - principal),
    };
  });

  const previousTotalMarketBalance = roundMoney(
    safeGoals.reduce((sum, g) => sum + (g.currentAmount || 0), 0)
  );
  const newTotalMarketBalance = roundMoney(Math.max(0, newConsolidatedMarketBalance));
  const deltaYield = roundMoney(newTotalMarketBalance - previousTotalMarketBalance);
  const deltaCents = Math.round(deltaYield * 100);

  const deltaCentsByIdx = new Array<number>(safeGoals.length).fill(0);
  const strategy = resolveYieldStrategy(policy);
  const beneficiaryBefore = resolveYieldBeneficiaryInfo(safeGoals, shieldHealth, policy);

  if (safeGoals.length > 0 && deltaCents !== 0) {
    const shieldIdx = (() => {
      const sysIdx = safeGoals.findIndex((g) => g.id === SYSTEM_SHIELD_VAULT_ID);
      if (sysIdx >= 0) return sysIdx;
      return safeGoals.findIndex((g) => g.pillar === 'shield');
    })();
    const wealthIdx = (() => {
      const sysIdx = safeGoals.findIndex((g) => g.id === SYSTEM_WEALTH_VAULT_ID);
      if (sysIdx >= 0) return sysIdx;
      return safeGoals.findIndex((g) => g.pillar === 'wealth');
    })();
    const activeDreams = getSortedActiveDreamItems(safeGoals);

    if (deltaCents > 0) {
      let remaining = deltaCents;

      const allocateToActiveDreams = (cents: number): number => {
        let left = cents;
        for (const item of activeDreams) {
          if (left <= 0) break;
          const roomCents =
            item.goal.targetAmount > 0
              ? Math.max(
                  0,
                  Math.round((item.goal.targetAmount - (item.goal.currentAmount || 0)) * 100)
                )
              : left;
          const give = Math.min(left, roomCents);
          if (give > 0) {
            deltaCentsByIdx[item.originalIdx] += give;
            left -= give;
          }
        }
        return left;
      };

      const allocateToShieldUpToTarget = (cents: number, unlimited = false): number => {
        if (cents <= 0 || shieldIdx < 0) return cents;
        const roomCents =
          !unlimited && shieldHealth.shieldTargetAmount > 0
            ? Math.max(0, Math.round(shieldHealth.missingToTargetAmount * 100))
            : cents;
        const give = Math.min(cents, roomCents);
        if (give > 0) {
          deltaCentsByIdx[shieldIdx] += give;
          return cents - give;
        }
        return cents;
      };

      const allocateRemainderFallback = (cents: number) => {
        if (cents <= 0) return;
        const targetIdx = wealthIdx >= 0 ? wealthIdx : shieldIdx >= 0 ? shieldIdx : 0;
        deltaCentsByIdx[targetIdx] += cents;
      };

      if (strategy === 'proportional') {
        const weights = safeGoals.map((g) => Math.max(0, Math.round((g.currentAmount || 0) * 100)));
        const hasPositiveWeight = weights.some((w) => w > 0);
        const shares = allocateCentsByWeights(
          remaining,
          hasPositiveWeight ? weights : safeGoals.map(() => 1)
        );
        shares.forEach((s, idx) => {
          deltaCentsByIdx[idx] += s;
        });
        remaining = 0;
      } else if (strategy === 'shield_first') {
        if (!shieldHealth.isTankFull) {
          remaining = allocateToShieldUpToTarget(remaining, false);
        }
        if (remaining > 0 && activeDreams.length > 0) {
          remaining = allocateToActiveDreams(remaining);
        }
        allocateRemainderFallback(remaining);
      } else {
        // 'accelerate_dreams'
        if (shieldHealth.isBelowEmergencyFloor || shieldHealth.effectiveRecoveryMode) {
          if (shieldIdx >= 0) {
            deltaCentsByIdx[shieldIdx] += remaining;
            remaining = 0;
          } else {
            allocateRemainderFallback(remaining);
            remaining = 0;
          }
        } else if (activeDreams.length > 0) {
          remaining = allocateToActiveDreams(remaining);
          if (remaining > 0 && !shieldHealth.isTankFull) {
            remaining = allocateToShieldUpToTarget(remaining, false);
          }
          allocateRemainderFallback(remaining);
        } else if (!shieldHealth.isTankFull) {
          remaining = allocateToShieldUpToTarget(remaining, false);
          allocateRemainderFallback(remaining);
        } else {
          allocateRemainderFallback(remaining);
        }
      }
    } else {
      // Negative mark-to-market adjustment: reduce proportionally without any slice going negative
      let lossToAbsorb = Math.abs(deltaCents);
      const balancesCents = safeGoals.map((g) =>
        Math.max(0, Math.round((g.currentAmount || 0) * 100))
      );
      const totalAvail = balancesCents.reduce((s, c) => s + c, 0);
      if (totalAvail > 0) {
        const shares = allocateCentsByWeights(
          Math.min(lossToAbsorb, totalAvail),
          balancesCents
        );
        shares.forEach((s, idx) => {
          const take = Math.min(s, balancesCents[idx]);
          deltaCentsByIdx[idx] -= take;
          balancesCents[idx] -= take;
          lossToAbsorb -= take;
        });
        for (let idx = 0; idx < safeGoals.length && lossToAbsorb > 0; idx++) {
          const take = Math.min(lossToAbsorb, balancesCents[idx]);
          deltaCentsByIdx[idx] -= take;
          balancesCents[idx] -= take;
          lossToAbsorb -= take;
        }
      }
    }
  }

  const updatedGoals: Goal[] = safeGoals.map((g, idx) => {
    const principal = roundMoney(
      Math.max(0, g.totalPrincipalContributed ?? g.currentAmount ?? 0)
    );
    const nextCurrent = roundMoney(
      Math.max(0, ((g.currentAmount || 0) * 100 + deltaCentsByIdx[idx]) / 100)
    );
    return {
      ...g,
      currentAmount: nextCurrent,
      totalPrincipalContributed: principal,
      totalYieldEarned: roundMoney(nextCurrent - principal),
      lastMarkToMarketAt: recordedAtISO,
    };
  });

  const nextShieldBalance = roundMoney(
    updatedGoals
      .filter((g) => g.pillar === 'shield')
      .reduce((sum, g) => sum + (g.currentAmount || 0), 0)
  );
  const nextShieldHealth = calculateShieldHealth(
    nextShieldBalance,
    shieldHealth.essentialMonthlyCost,
    shieldHealth.shieldFloorMonths,
    shieldHealth.shieldTargetMonths,
    shieldHealth.effectiveRecoveryMode &&
      nextShieldBalance < shieldHealth.shieldFloorAmount - 0.005,
    {
      hasUnresolvedFloorBreach: shieldHealth.hasUnresolvedFloorBreach,
      costExpansionDetected: shieldHealth.isCostExpansionBelowFloor,
      costExpansionSplit: policy?.costExpansionSplit,
    }
  );

  const summary = calculateUnifiedPotSummary(updatedGoals, nextShieldHealth, policy);

  return {
    updatedGoals,
    summary,
    deltaYield,
    previousTotalMarketBalance,
    newTotalMarketBalance,
    yieldBeneficiaryGoalId: beneficiaryBefore.goalId,
    yieldBeneficiaryLabel: beneficiaryBefore.label,
  };
}

// =============================================================================
// ETAPA 9 (PROTOCOLO X) — 3 POTES REAIS, ETA MULTIFÁSICO, IOF, WINDFALL & RIQUEZA
// =============================================================================

const ANNUAL_YIELD_LABELS: Record<GoalPillar, { title: string; instrument: string }> = {
  shield: {
    title: 'Pote 1 · Escudo de Segurança',
    instrument: 'CDB Liquidez Diária 100%+ CDI / Tesouro Selic D+0',
  },
  dreams: {
    title: 'Pote 2 · Sonhos & Objetivos',
    instrument: 'Camada 2A (D+0 Liquidez) + Camada 2B (LCI/LCA ou CDB Prazo Fixo)',
  },
  wealth: {
    title: 'Pote 3 · Patrimônio & Liberdade',
    instrument: 'Tesouro IPCA+ · ETFs Globais · Ações & FIIs',
  },
};

function resolveExpectedAnnualYieldPct(
  policy?: Partial<InvestmentAllocationPolicy> | null
): { shield: number; dreams: number; wealth: number } {
  const raw = policy?.expectedAnnualNetYieldPct;
  return {
    shield:
      typeof raw?.shield === 'number' && Number.isFinite(raw.shield) && raw.shield >= 0
        ? Math.min(100, raw.shield)
        : DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.shield,
    dreams:
      typeof raw?.dreams === 'number' && Number.isFinite(raw.dreams) && raw.dreams >= 0
        ? Math.min(100, raw.dreams)
        : DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.dreams,
    wealth:
      typeof raw?.wealth === 'number' && Number.isFinite(raw.wealth) && raw.wealth >= 0
        ? Math.min(100, raw.wealth)
        : DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.wealth,
  };
}

function buildPotMetricsSummary(goals: Goal[], potType: GoalPillar): PotMetricsSummary {
  const matching = goals.filter((g) => g.pillar === potType);
  let marketBalance = 0;
  let principalContributed = 0;
  let lastMarkToMarketAt: string | null = null;
  const goalIds: string[] = [];

  for (const g of matching) {
    const cur = roundMoney(Math.max(0, g.currentAmount || 0));
    const principal = roundMoney(Math.max(0, g.totalPrincipalContributed ?? cur));
    marketBalance = roundMoney(marketBalance + cur);
    principalContributed = roundMoney(principalContributed + principal);
    if (g.id) goalIds.push(g.id);
    if (
      typeof g.lastMarkToMarketAt === 'string' &&
      g.lastMarkToMarketAt.trim() &&
      (!lastMarkToMarketAt || g.lastMarkToMarketAt > lastMarkToMarketAt)
    ) {
      lastMarkToMarketAt = g.lastMarkToMarketAt.trim();
    }
  }

  const yieldEarned = roundMoney(marketBalance - principalContributed);
  const yieldSharePct =
    principalContributed > 0
      ? Number(((yieldEarned / principalContributed) * 100).toFixed(2))
      : marketBalance > 0 && yieldEarned > 0
      ? 100
      : 0;

  return {
    potType,
    title: ANNUAL_YIELD_LABELS[potType].title,
    recommendedInstrument: ANNUAL_YIELD_LABELS[potType].instrument,
    marketBalance,
    principalContributed,
    yieldEarned,
    yieldSharePct,
    lastMarkToMarketAt,
    goalIds,
  };
}

/**
 * Protocolo X — Consolida os 3 Potes Reais independentes (Escudo, Sonhos, Riqueza),
 * com principal vs. rendimento por pote e liquidez pós-10 meses.
 */
export function calculateThreePotsSummary(
  goals: Goal[],
  shieldHealth: ShieldHealthResult,
  policy?: Partial<InvestmentAllocationPolicy> | null,
  programmedPurchases?: ProgrammedPurchaseEnvelope[]
): ThreePotsSummary {
  const safeGoals = (goals ?? []).filter(Boolean);
  const shieldPot = buildPotMetricsSummary(safeGoals, 'shield');
  const rawDreamsPot = buildPotMetricsSummary(safeGoals, 'dreams');
  const wealthPot = buildPotMetricsSummary(safeGoals, 'wealth');

  const goalIdSet = new Set(
    safeGoals.map((g) => g.id).filter((id): id is string => Boolean(id))
  );
  const activeEnvelopes = (programmedPurchases ?? []).filter(
    (env) =>
      env &&
      (env.status === 'saving' || env.status === 'ready') &&
      Number.isFinite(env.currentAmount) &&
      env.currentAmount > 0
  );
  let programmedPurchaseLockedBalance = 0;
  let unlinkedEnvelopeBalance = 0;
  for (const env of activeEnvelopes) {
    const amt = roundMoney(env.currentAmount);
    programmedPurchaseLockedBalance = roundMoney(programmedPurchaseLockedBalance + amt);
    if (!env.goalId || !goalIdSet.has(env.goalId)) {
      unlinkedEnvelopeBalance = roundMoney(unlinkedEnvelopeBalance + amt);
    }
  }
  const linkedEnvelopeBalance = roundMoney(
    programmedPurchaseLockedBalance - unlinkedEnvelopeBalance
  );
  const dreamsFreeForQueueBalance = roundMoney(
    Math.max(0, rawDreamsPot.marketBalance - linkedEnvelopeBalance)
  );
  const dreamsMarketBalance = roundMoney(rawDreamsPot.marketBalance + unlinkedEnvelopeBalance);
  const dreamsPrincipal = roundMoney(rawDreamsPot.principalContributed + unlinkedEnvelopeBalance);
  const dreamsYieldEarned = roundMoney(dreamsMarketBalance - dreamsPrincipal);
  const dreamsYieldSharePct =
    dreamsPrincipal > 0
      ? Number(((dreamsYieldEarned / dreamsPrincipal) * 100).toFixed(2))
      : dreamsMarketBalance > 0 && dreamsYieldEarned > 0
      ? 100
      : 0;
  const dreamsPot: PotMetricsSummary = {
    ...rawDreamsPot,
    marketBalance: dreamsMarketBalance,
    principalContributed: dreamsPrincipal,
    yieldEarned: dreamsYieldEarned,
    yieldSharePct: dreamsYieldSharePct,
    dreamsFreeForQueueBalance,
    programmedPurchaseLockedBalance,
  };

  const marketBalance = roundMoney(
    shieldPot.marketBalance + dreamsPot.marketBalance + wealthPot.marketBalance
  );
  const principalContributed = roundMoney(
    shieldPot.principalContributed +
      dreamsPot.principalContributed +
      wealthPot.principalContributed
  );
  const yieldEarned = roundMoney(marketBalance - principalContributed);
  const yieldSharePct =
    principalContributed > 0
      ? Number(((yieldEarned / principalContributed) * 100).toFixed(2))
      : marketBalance > 0 && yieldEarned > 0
      ? 100
      : 0;

  const beneficiary = resolveYieldBeneficiaryInfo(safeGoals, shieldHealth, policy);
  const annualYields = resolveExpectedAnnualYieldPct(policy);
  const monthlyShieldRate = Math.pow(1 + annualYields.shield / 100, 1 / 12) - 1;
  const postTankMonthlyYieldSurplus = shieldHealth.isTankFull
    ? roundMoney(shieldPot.marketBalance * monthlyShieldRate)
    : 0;

  return {
    shieldPot,
    dreamsPot,
    wealthPot,
    totalPortfolio: {
      marketBalance,
      principalContributed,
      yieldEarned,
      yieldSharePct,
      activeYieldAcceleratorTargetLabel: beneficiary.label,
    },
    postTankSurplusFatAvailable: shieldHealth.fatAvailableForWithdrawal,
    postTankMonthlyYieldSurplus,
  };
}

export interface PotMarkToMarketResult {
  targetPot: GoalPillar;
  updatedGoals: Goal[];
  threePotsSummary: ThreePotsSummary;
  unifiedPotSummary: UnifiedInvestmentPotSummary;
  deltaYield: number;
  previousPotMarketBalance: number;
  newPotMarketBalance: number;
  yieldRoutedToDreamId: string | null;
  yieldRoutedToDreamLabel: string | null;
  didAccelerateDream: boolean;
}

/**
 * Marcação a mercado independente por Pote Real (Pote 1 Escudo, Pote 2 Sonhos ou Pote 3 Riqueza).
 * - Pote 3 (Riqueza): rendimento compõe exclusivamente no próprio Pote 3.
 * - Pote 1 e Pote 2 sob `accelerate_dreams`: se Escudo >= 4m e houver Sonho ativo, redireciona
 *   o rendimento do mês para acelerar o Sonho #1 (com spillover sequencial), sem jamais alterar `totalPrincipalContributed`.
 */
export function recordPotMarkToMarket(
  goals: Goal[],
  targetPot: GoalPillar,
  newPotMarketBalance: number,
  shieldHealth: ShieldHealthResult,
  policy?: Partial<InvestmentAllocationPolicy> | null,
  recordedAtISO: string = new Date().toISOString()
): PotMarkToMarketResult {
  const safeGoals: Goal[] = (goals ?? []).filter(Boolean).map((g) => {
    const cur = roundMoney(Math.max(0, g.currentAmount || 0));
    const principal = roundMoney(Math.max(0, g.totalPrincipalContributed ?? cur));
    return {
      ...g,
      currentAmount: cur,
      totalPrincipalContributed: principal,
      totalYieldEarned: roundMoney(g.totalYieldEarned ?? cur - principal),
    };
  });

  const potIndices = safeGoals
    .map((g, idx) => (g.pillar === targetPot ? idx : -1))
    .filter((idx) => idx >= 0);

  const previousPotMarketBalance = roundMoney(
    potIndices.reduce((sum, idx) => sum + (safeGoals[idx].currentAmount || 0), 0)
  );
  const clampedNewBalance = roundMoney(Math.max(0, newPotMarketBalance));
  const deltaYield = roundMoney(clampedNewBalance - previousPotMarketBalance);
  const deltaCents = Math.round(deltaYield * 100);
  const deltaCentsByIdx = new Array<number>(safeGoals.length).fill(0);

  const strategy = resolveYieldStrategy(policy);
  const activeDreams = getSortedActiveDreamItems(safeGoals);
  const topDream = activeDreams[0] ?? null;

  let yieldRoutedToDreamId: string | null = null;
  let yieldRoutedToDreamLabel: string | null = null;
  let didAccelerateDream = false;

  if (deltaCents !== 0 && safeGoals.length > 0) {
    if (deltaCents > 0) {
      const canAccelerateDreams =
        targetPot !== 'wealth' &&
        strategy === 'accelerate_dreams' &&
        !shieldHealth.isBelowEmergencyFloor &&
        !shieldHealth.effectiveRecoveryMode &&
        activeDreams.length > 0;

      if (canAccelerateDreams) {
        let remaining = deltaCents;
        for (const item of activeDreams) {
          if (remaining <= 0) break;
          const roomCents =
            item.goal.targetAmount > 0
              ? Math.max(
                  0,
                  Math.round((item.goal.targetAmount - (item.goal.currentAmount || 0)) * 100)
                )
              : remaining;
          const give = Math.min(remaining, roomCents);
          if (give > 0) {
            deltaCentsByIdx[item.originalIdx] += give;
            remaining -= give;
          }
        }
        if (topDream && deltaCentsByIdx[topDream.originalIdx] > 0) {
          didAccelerateDream = true;
          yieldRoutedToDreamId = topDream.goal.id ?? null;
          yieldRoutedToDreamLabel = topDream.goal.title;
        }
        if (remaining > 0 && potIndices.length > 0) {
          const weights = potIndices.map((idx) =>
            Math.max(0, Math.round((safeGoals[idx].currentAmount || 0) * 100))
          );
          const hasPos = weights.some((w) => w > 0);
          const shares = allocateCentsByWeights(
            remaining,
            hasPos ? weights : potIndices.map(() => 1)
          );
          potIndices.forEach((goalIdx, pos) => {
            deltaCentsByIdx[goalIdx] += shares[pos];
          });
        }
      } else if (potIndices.length > 0) {
        // Keep yield inside the target pot (Wealth always keeps; Shield <4m or proportional keeps)
        const weights = potIndices.map((idx) =>
          Math.max(0, Math.round((safeGoals[idx].currentAmount || 0) * 100))
        );
        const hasPos = weights.some((w) => w > 0);
        const shares = allocateCentsByWeights(
          deltaCents,
          hasPos ? weights : potIndices.map(() => 1)
        );
        potIndices.forEach((goalIdx, pos) => {
          deltaCentsByIdx[goalIdx] += shares[pos];
        });
      }
    } else if (potIndices.length > 0) {
      // Negative MTM applies strictly inside targetPot without draining other pots
      let lossToAbsorb = Math.abs(deltaCents);
      const balancesCents = potIndices.map((idx) =>
        Math.max(0, Math.round((safeGoals[idx].currentAmount || 0) * 100))
      );
      const totalAvail = balancesCents.reduce((s, c) => s + c, 0);
      if (totalAvail > 0) {
        const shares = allocateCentsByWeights(
          Math.min(lossToAbsorb, totalAvail),
          balancesCents
        );
        shares.forEach((s, pos) => {
          const goalIdx = potIndices[pos];
          const take = Math.min(s, balancesCents[pos]);
          deltaCentsByIdx[goalIdx] -= take;
          balancesCents[pos] -= take;
          lossToAbsorb -= take;
        });
        for (let pos = 0; pos < potIndices.length && lossToAbsorb > 0; pos++) {
          const goalIdx = potIndices[pos];
          const take = Math.min(lossToAbsorb, balancesCents[pos]);
          deltaCentsByIdx[goalIdx] -= take;
          balancesCents[pos] -= take;
          lossToAbsorb -= take;
        }
      }
    }
  }

  const updatedGoals: Goal[] = safeGoals.map((g, idx) => {
    const principal = roundMoney(Math.max(0, g.totalPrincipalContributed ?? g.currentAmount ?? 0));
    const nextCurrent = roundMoney(
      Math.max(0, ((g.currentAmount || 0) * 100 + deltaCentsByIdx[idx]) / 100)
    );
    return {
      ...g,
      currentAmount: nextCurrent,
      totalPrincipalContributed: principal,
      totalYieldEarned: roundMoney(nextCurrent - principal),
      ...(g.pillar === targetPot || deltaCentsByIdx[idx] !== 0
        ? { lastMarkToMarketAt: recordedAtISO }
        : {}),
    };
  });

  const nextShieldBalance = roundMoney(
    updatedGoals
      .filter((g) => g.pillar === 'shield')
      .reduce((sum, g) => sum + (g.currentAmount || 0), 0)
  );
  const nextShieldHealth = calculateShieldHealth(
    nextShieldBalance,
    shieldHealth.essentialMonthlyCost,
    shieldHealth.shieldFloorMonths,
    shieldHealth.shieldTargetMonths,
    shieldHealth.effectiveRecoveryMode &&
      nextShieldBalance < shieldHealth.shieldFloorAmount - 0.005,
    {
      hasUnresolvedFloorBreach: shieldHealth.hasUnresolvedFloorBreach,
      costExpansionDetected: shieldHealth.isCostExpansionBelowFloor,
      costExpansionSplit: policy?.costExpansionSplit,
    }
  );

  const threePotsSummary = calculateThreePotsSummary(updatedGoals, nextShieldHealth, policy);
  const unifiedPotSummary = calculateUnifiedPotSummary(updatedGoals, nextShieldHealth, policy);

  return {
    targetPot,
    updatedGoals,
    threePotsSummary,
    unifiedPotSummary,
    deltaYield,
    previousPotMarketBalance,
    newPotMarketBalance: clampedNewBalance,
    yieldRoutedToDreamId,
    yieldRoutedToDreamLabel,
    didAccelerateDream,
  };
}

function addMonthsToIsoDate(referenceDateISO: string, monthsToAdd: number): string {
  const clean = (referenceDateISO || '').slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
  const now = new Date();
  const baseYear = match ? Number(match[1]) : now.getUTCFullYear();
  const baseMonth = match ? Number(match[2]) - 1 : now.getUTCMonth();
  const baseDay = match && match[3] ? Number(match[3]) : now.getUTCDate();

  const totalMonths = baseYear * 12 + baseMonth + Math.max(0, Math.trunc(monthsToAdd));
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(baseDay, daysInTargetMonth);

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth + 1).padStart(
    2,
    '0'
  )}-${String(clampedDay).padStart(2, '0')}`;
}

function addDaysToIsoDate(dateISO: string, daysToAdd: number): string {
  const clean = (dateISO || '').slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return clean;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const next = new Date(ms + Math.trunc(daysToAdd) * 86400000);
  return next.toISOString().slice(0, 10);
}

function diffDaysIso(fromDateISO: string, toDateISO: string): number {
  const m1 = (fromDateISO || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})/);
  const m2 = (toDateISO || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m1 || !m2) return 30;
  const ms1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const ms2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.floor((ms2 - ms1) / 86400000);
}

export interface InvestmentTimelineETAInput {
  goals: Goal[];
  shieldHealth: ShieldHealthResult;
  monthlyInvestableAmount: number;
  policy?: Partial<InvestmentAllocationPolicy> | null;
  referenceDateISO?: string;
  maxMonths?: number;
}

function runEtaSimulation(params: {
  goals: Goal[];
  shieldHealth: ShieldHealthResult;
  monthlyInvestableAmount: number;
  policy?: Partial<InvestmentAllocationPolicy> | null;
  yieldRatesPct: { shield: number; dreams: number; wealth: number };
  forceProportionalYield: boolean;
  referenceDateISO: string;
  maxMonths: number;
}): {
  floorMonths: number | null;
  tankMonths: number | null;
  wealthMonths: number | null;
  dreamCompletionById: Map<string, { months: number | null; ipcaTarget: number }>;
} {
  const simGoals: Goal[] = (params.goals ?? []).filter(Boolean).map((g, idx) => ({
    ...g,
    id: g.id ?? `goal-${idx}`,
    currentAmount: Math.max(0, g.currentAmount || 0),
    targetAmount: Math.max(1, g.targetAmount || 1),
  }));

  const dreamItemsInitial = simGoals.filter((g) => g.pillar === 'dreams');
  const dreamCompletionById = new Map<string, { months: number | null; ipcaTarget: number }>();

  let floorMonths: number | null = params.shieldHealth.isFloorSecured ? 0 : null;
  let tankMonths: number | null = params.shieldHealth.isTankFull ? 0 : null;

  const wealthGoalsInit = simGoals.filter((g) => g.pillar === 'wealth');
  const wealthTargetTotal = roundMoney(
    wealthGoalsInit.reduce((s, g) => s + (g.targetAmount || 0), 0)
  );
  const wealthBalanceInit = roundMoney(
    wealthGoalsInit.reduce((s, g) => s + (g.currentAmount || 0), 0)
  );
  let wealthMonths: number | null =
    wealthTargetTotal > 0 && wealthBalanceInit >= wealthTargetTotal - 0.005 ? 0 : null;

  for (const d of dreamItemsInitial) {
    if (d.currentAmount >= d.targetAmount - 0.005) {
      dreamCompletionById.set(d.id!, { months: 0, ipcaTarget: roundMoney(d.targetAmount) });
    }
  }

  const rShieldM = Math.pow(1 + params.yieldRatesPct.shield / 100, 1 / 12) - 1;
  const rDreamsM = Math.pow(1 + params.yieldRatesPct.dreams / 100, 1 / 12) - 1;
  const rWealthM = Math.pow(1 + params.yieldRatesPct.wealth / 100, 1 / 12) - 1;

  const effStrategy: YieldRoutingStrategy = params.forceProportionalYield
    ? 'proportional'
    : resolveYieldStrategy(params.policy);

  const essentialMonthly = params.shieldHealth.essentialMonthlyCost;
  const floorMonthsCfg = params.shieldHealth.shieldFloorMonths;
  const targetMonthsCfg = params.shieldHealth.shieldTargetMonths;
  const floorAmt = params.shieldHealth.shieldFloorAmount;
  const targetAmt = params.shieldHealth.shieldTargetAmount;
  const monthlyContrib = Math.max(0, roundMoney(params.monthlyInvestableAmount));

  let wasRecovery = params.shieldHealth.effectiveRecoveryMode;
  let wasCostExpansion = params.shieldHealth.isCostExpansionBelowFloor;

  for (let m = 1; m <= params.maxMonths; m++) {
    const shieldCur = simGoals
      .filter((g) => g.pillar === 'shield')
      .reduce((s, g) => s + g.currentAmount, 0);

    // Update effective targets with IPCA for dreams at month m
    const effectiveGoalsForRouting: Goal[] = simGoals.map((g) => {
      if (g.pillar !== 'dreams' || !g.adjustForIpca || !(g.annualIpcaRatePct && g.annualIpcaRatePct > 0)) {
        return g;
      }
      const adjustedTarget = roundMoney(
        g.targetAmount * Math.pow(1 + g.annualIpcaRatePct / 100, m / 12)
      );
      return {
        ...g,
        targetAmount: adjustedTarget,
      };
    });

    if (essentialMonthly > 0 && shieldCur >= floorAmt - 0.005) {
      wasRecovery = false;
      wasCostExpansion = false;
    }

    const simHealth = calculateShieldHealth(
      shieldCur,
      essentialMonthly,
      floorMonthsCfg,
      targetMonthsCfg,
      wasRecovery && shieldCur < floorAmt - 0.005,
      {
        hasUnresolvedFloorBreach:
          params.shieldHealth.hasUnresolvedFloorBreach && shieldCur < floorAmt - 0.005,
        costExpansionDetected: wasCostExpansion && shieldCur < floorAmt - 0.005,
        costExpansionSplit: params.policy?.costExpansionSplit,
        phaseRatios: params.policy?.phaseRatios,
      }
    );

    if (monthlyContrib > 0) {
      const routing = calculateSmartMonthlyRouting({
        investableAmount: monthlyContrib,
        goals: effectiveGoalsForRouting,
        shieldHealth: simHealth,
        policy: params.policy,
        shieldRecoveryMode: simHealth.effectiveRecoveryMode,
      });

      const allocMap = new Map<string, number>();
      for (const a of routing.goalAllocations) {
        if (a.amount > 0) {
          allocMap.set(a.goalId, (allocMap.get(a.goalId) ?? 0) + a.amount);
        }
      }
      for (const g of simGoals) {
        const added = allocMap.get(g.id!) ?? 0;
        if (added > 0) {
          g.currentAmount = roundMoney(g.currentAmount + added);
        }
      }
    }

    // Monthly compound yield
    const shieldPoolBal = simGoals
      .filter((g) => g.pillar === 'shield')
      .reduce((s, g) => s + g.currentAmount, 0);
    const dreamsPoolBal = simGoals
      .filter((g) => g.pillar === 'dreams')
      .reduce((s, g) => s + g.currentAmount, 0);

    const shieldMonthYield = roundMoney(shieldPoolBal * rShieldM);
    const dreamsMonthYield = roundMoney(dreamsPoolBal * rDreamsM);

    // Pote 3 always compounds inside Pote 3
    for (const g of simGoals) {
      if (g.pillar === 'wealth' && g.currentAmount > 0 && rWealthM > 0) {
        g.currentAmount = roundMoney(g.currentAmount * (1 + rWealthM));
      }
    }

    const shieldVaultGoal =
      simGoals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID) ||
      simGoals.find((g) => g.pillar === 'shield') ||
      null;
    const wealthVaultGoal =
      simGoals.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID) ||
      simGoals.find((g) => g.pillar === 'wealth') ||
      null;

    const activeDreamsAtM = effectiveGoalsForRouting
      .filter((g) => g.pillar === 'dreams' && !dreamCompletionById.has(g.id!))
      .sort((a, b) => {
        const pa = a.priorityOrder ?? Number.MAX_SAFE_INTEGER;
        const pb = b.priorityOrder ?? Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
        return (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31');
      });

    if (effStrategy === 'proportional') {
      if (shieldVaultGoal && shieldMonthYield > 0) {
        shieldVaultGoal.currentAmount = roundMoney(shieldVaultGoal.currentAmount + shieldMonthYield);
      }
      if (dreamsMonthYield > 0) {
        const dreamWithBal = simGoals.filter((g) => g.pillar === 'dreams' && g.currentAmount > 0);
        const totalD = dreamWithBal.reduce((s, g) => s + g.currentAmount, 0);
        if (totalD > 0) {
          for (const dg of dreamWithBal) {
            dg.currentAmount = roundMoney(
              dg.currentAmount + dreamsMonthYield * (dg.currentAmount / totalD)
            );
          }
        } else if (wealthVaultGoal) {
          wealthVaultGoal.currentAmount = roundMoney(wealthVaultGoal.currentAmount + dreamsMonthYield);
        }
      }
    } else {
      let combinedYield = roundMoney(shieldMonthYield + dreamsMonthYield);

      if (simHealth.isBelowEmergencyFloor || simHealth.effectiveRecoveryMode) {
        if (shieldVaultGoal && combinedYield > 0) {
          shieldVaultGoal.currentAmount = roundMoney(shieldVaultGoal.currentAmount + combinedYield);
          combinedYield = 0;
        }
      } else if (effStrategy === 'shield_first' && !simHealth.isTankFull && shieldVaultGoal) {
        const room = Math.max(0, roundMoney(targetAmt - shieldVaultGoal.currentAmount));
        const give = Math.min(combinedYield, room);
        shieldVaultGoal.currentAmount = roundMoney(shieldVaultGoal.currentAmount + give);
        combinedYield = roundMoney(combinedYield - give);
      }

      if (combinedYield > 0 && activeDreamsAtM.length > 0) {
        for (const dEff of activeDreamsAtM) {
          if (combinedYield <= 0) break;
          const realDream = simGoals.find((g) => g.id === dEff.id);
          if (!realDream) continue;
          const room = Math.max(0, roundMoney(dEff.targetAmount - realDream.currentAmount));
          const give = Math.min(combinedYield, room);
          if (give > 0) {
            realDream.currentAmount = roundMoney(realDream.currentAmount + give);
            combinedYield = roundMoney(combinedYield - give);
          }
        }
      }

      if (combinedYield > 0) {
        const afterShieldBal = shieldVaultGoal?.currentAmount ?? 0;
        if (shieldVaultGoal && targetAmt > 0 && afterShieldBal < targetAmt - 0.005) {
          const room = Math.max(0, roundMoney(targetAmt - afterShieldBal));
          const give = Math.min(combinedYield, room);
          shieldVaultGoal.currentAmount = roundMoney(shieldVaultGoal.currentAmount + give);
          combinedYield = roundMoney(combinedYield - give);
        }
        if (combinedYield > 0 && wealthVaultGoal) {
          wealthVaultGoal.currentAmount = roundMoney(wealthVaultGoal.currentAmount + combinedYield);
        }
      }
    }

    const updatedShieldSum = simGoals
      .filter((g) => g.pillar === 'shield')
      .reduce((s, g) => s + g.currentAmount, 0);

    if (floorMonths === null && (floorAmt <= 0 || updatedShieldSum >= floorAmt - 0.005)) {
      floorMonths = m;
    }
    if (tankMonths === null && (targetAmt <= 0 || updatedShieldSum >= targetAmt - 0.005)) {
      tankMonths = m;
    }

    for (const d of simGoals) {
      if (d.pillar !== 'dreams' || dreamCompletionById.has(d.id!)) continue;
      const ipcaTarget =
        d.adjustForIpca && d.annualIpcaRatePct && d.annualIpcaRatePct > 0
          ? roundMoney(d.targetAmount * Math.pow(1 + d.annualIpcaRatePct / 100, m / 12))
          : roundMoney(d.targetAmount);
      if (d.currentAmount >= ipcaTarget - 0.005) {
        dreamCompletionById.set(d.id!, { months: m, ipcaTarget });
      }
    }

    const updatedWealthSum = simGoals
      .filter((g) => g.pillar === 'wealth')
      .reduce((s, g) => s + g.currentAmount, 0);
    if (wealthMonths === null && wealthTargetTotal > 0 && updatedWealthSum >= wealthTargetTotal - 0.005) {
      wealthMonths = m;
    }

    const allDreamsDone = dreamItemsInitial.every((d) => dreamCompletionById.has(d.id!));
    if (
      floorMonths !== null &&
      tankMonths !== null &&
      allDreamsDone &&
      (wealthTargetTotal <= 0 || wealthMonths !== null)
    ) {
      break;
    }
  }

  for (const d of dreamItemsInitial) {
    if (!dreamCompletionById.has(d.id!)) {
      const horizonIpca =
        d.adjustForIpca && d.annualIpcaRatePct && d.annualIpcaRatePct > 0
          ? roundMoney(d.targetAmount * Math.pow(1 + d.annualIpcaRatePct / 100, params.maxMonths / 12))
          : roundMoney(d.targetAmount);
      dreamCompletionById.set(d.id!, { months: null, ipcaTarget: horizonIpca });
    }
  }

  return {
    floorMonths,
    tankMonths,
    wealthMonths,
    dreamCompletionById,
  };
}

/**
 * Protocolo X — Motor de Previsão de Datas Multifásico (ETA):
 * Simula mês a mês (até 240 meses) transição automática entre fases, IPCA opcional em sonhos
 * e compara o prazo com vs. sem Acelerador de Rendimentos (`acceleratedMonthsSaved`).
 */
export function calculateInvestmentTimelineETA(
  input: InvestmentTimelineETAInput
): InvestmentTimelineETA {
  const referenceDateISO =
    (input.referenceDateISO || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const maxMonths = Math.max(12, Math.min(480, Math.trunc(input.maxMonths ?? 240)));
  const yieldRatesPct = resolveExpectedAnnualYieldPct(input.policy);
  const monthlyInvestableUsed = roundMoney(Math.max(0, input.monthlyInvestableAmount || 0));

  const withAccel = runEtaSimulation({
    goals: input.goals,
    shieldHealth: input.shieldHealth,
    monthlyInvestableAmount: monthlyInvestableUsed,
    policy: input.policy,
    yieldRatesPct,
    forceProportionalYield: false,
    referenceDateISO,
    maxMonths,
  });

  const withoutAccel = runEtaSimulation({
    goals: input.goals,
    shieldHealth: input.shieldHealth,
    monthlyInvestableAmount: monthlyInvestableUsed,
    policy: input.policy,
    yieldRatesPct,
    forceProportionalYield: true,
    referenceDateISO,
    maxMonths,
  });

  const makeMilestone = (targetAmount: number, monthsRemaining: number | null, alreadyReached: boolean): TimelineEtaMilestone => ({
    targetAmount: roundMoney(targetAmount),
    monthsRemaining,
    estimatedDateISO:
      monthsRemaining !== null ? addMonthsToIsoDate(referenceDateISO, monthsRemaining) : null,
    isAlreadyReached: alreadyReached,
  });

  const dreams = (input.goals ?? [])
    .filter((g) => Boolean(g) && g.pillar === 'dreams')
    .sort((a, b) => {
      const pa = a.priorityOrder ?? Number.MAX_SAFE_INTEGER;
      const pb = b.priorityOrder ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31');
    });

  const dreamsEta: DreamTimelineEtaItem[] = dreams.map((d, idx) => {
    const id = d.id ?? `goal-${idx}`;
    const simRes = withAccel.dreamCompletionById.get(id);
    const noAccelRes = withoutAccel.dreamCompletionById.get(id);
    const monthsRemaining = simRes?.months ?? null;
    const monthsNoAccel = noAccelRes?.months ?? null;
    const acceleratedMonthsSaved =
      monthsRemaining !== null && monthsNoAccel !== null
        ? Math.max(0, monthsNoAccel - monthsRemaining)
        : monthsRemaining !== null && monthsNoAccel === null
        ? Math.max(1, maxMonths - monthsRemaining)
        : 0;
    const isAlreadyReached = monthsRemaining === 0;
    const layer: DreamLiquidityLayer =
      d.dreamLiquidityLayer === 'medium_term_fixed' ? 'medium_term_fixed' : 'short_term_d0';

    return {
      goalId: id,
      title: d.title,
      targetAmount: roundMoney(d.targetAmount),
      ipcaAdjustedTargetAmount: simRes?.ipcaTarget ?? roundMoney(d.targetAmount),
      currentAmount: roundMoney(Math.max(0, d.currentAmount || 0)),
      monthsRemaining,
      estimatedDateISO:
        monthsRemaining !== null ? addMonthsToIsoDate(referenceDateISO, monthsRemaining) : null,
      monthsRemainingWithoutAccelerator: monthsNoAccel,
      acceleratedMonthsSaved,
      isAlreadyReached,
      dreamLiquidityLayer: layer,
    };
  });

  const wealthTargetTotal = roundMoney(
    (input.goals ?? [])
      .filter((g) => g.pillar === 'wealth')
      .reduce((s, g) => s + Math.max(0, g.targetAmount || 0), 0)
  );
  const wealthBalanceTotal = roundMoney(
    (input.goals ?? [])
      .filter((g) => g.pillar === 'wealth')
      .reduce((s, g) => s + Math.max(0, g.currentAmount || 0), 0)
  );

  return {
    monthlyInvestableUsed,
    annualNetYieldPctUsed: yieldRatesPct,
    floor4mEta: makeMilestone(
      input.shieldHealth.shieldFloorAmount,
      withAccel.floorMonths,
      input.shieldHealth.isFloorSecured
    ),
    fullTank10mEta: makeMilestone(
      input.shieldHealth.shieldTargetAmount,
      withAccel.tankMonths,
      input.shieldHealth.isTankFull
    ),
    dreamsEta,
    wealthFreedomEta:
      wealthTargetTotal > 0
        ? makeMilestone(
            wealthTargetTotal,
            withAccel.wealthMonths,
            wealthBalanceTotal >= wealthTargetTotal - 0.005
          )
        : null,
  };
}

// Tabela oficial regressiva de IOF (Decreto 6.306/2007), dias 1..29
const BRAZIL_REGRESSIVE_IOF_TABLE_PCT = [
  96, 93, 90, 86, 83, 80, 76, 73, 70, 66,
  63, 60, 56, 53, 50, 46, 43, 40, 36, 33,
  30, 26, 23, 20, 16, 13, 10, 6, 3,
] as const;

export function getRegressiveIofRatePct(daysElapsed: number): number {
  const safeDays = Math.trunc(daysElapsed);
  if (safeDays >= 30) return 0;
  if (safeDays <= 1) return BRAZIL_REGRESSIVE_IOF_TABLE_PCT[0];
  return BRAZIL_REGRESSIVE_IOF_TABLE_PCT[safeDays - 1] ?? 0;
}

/**
 * Protocolo X — Radar de IOF (30 dias):
 * Identifica quanto já está livre de IOF no pote e alerta se o resgate atingir aportes < 30 dias.
 */
export function evaluateIOFWithdrawalGuard(
  contributions: GoalContribution[],
  goalIds: string[],
  requestedAmount: number,
  referenceDateISO: string = new Date().toISOString().slice(0, 10),
  potTotalBalance?: number
): IOFWithdrawalGuardResult {
  const safeRequested = roundMoney(Math.max(0, requestedAmount || 0));
  const idSet = new Set((goalIds ?? []).filter(Boolean));
  const refDate = referenceDateISO.slice(0, 10);

  const matching = (contributions ?? []).filter(
    (c) => Boolean(c) && idSet.has(c.goalId) && Number.isFinite(c.amount) && c.amount > 0
  );

  const recentContribs: Array<{ amount: number; daysElapsed: number; freeDateISO: string }> = [];
  let olderTotal = 0;

  for (const c of matching) {
    const cDate = (c.date || '').slice(0, 10);
    const daysElapsed = Math.max(0, diffDaysIso(cDate, refDate));
    if (daysElapsed < 30) {
      recentContribs.push({
        amount: roundMoney(c.amount),
        daysElapsed,
        freeDateISO: addDaysToIsoDate(cDate, 30),
      });
    } else {
      olderTotal = roundMoney(olderTotal + c.amount);
    }
  }

  recentContribs.sort((a, b) => b.daysElapsed - a.daysElapsed); // closest to 30 days first
  const recentTotal = roundMoney(recentContribs.reduce((s, r) => s + r.amount, 0));

  const iofFreeAvailableNow =
    typeof potTotalBalance === 'number' && Number.isFinite(potTotalBalance)
      ? roundMoney(Math.max(0, potTotalBalance - recentTotal))
      : olderTotal;

  const rawExcess = Math.max(0, roundMoney(safeRequested - iofFreeAvailableNow));
  const amountSubjectToIof = roundMoney(Math.min(rawExcess, recentTotal));

  if (amountSubjectToIof <= 0 || recentContribs.length === 0) {
    return {
      requestedAmount: safeRequested,
      iofFreeAvailableNow,
      amountSubjectToIof: 0,
      estimatedIofRatePct: 0,
      estimatedIofFee: 0,
      nextIofFreeDateISO: null,
      daysUntilNextIofFree: 0,
      hasIofWarning: false,
    };
  }

  // Consume recent tranches closest to expiring or evaluate weighted IOF
  let rem = amountSubjectToIof;
  let weightedRateNum = 0;
  let estimatedIofFee = 0;
  let nextIofFreeDateISO: string | null = null;
  let daysUntilNextIofFree = 30;

  for (const tranche of recentContribs) {
    if (rem <= 0) break;
    const used = Math.min(rem, tranche.amount);
    const ratePct = getRegressiveIofRatePct(tranche.daysElapsed);
    const daysLeft = Math.max(1, 30 - tranche.daysElapsed);

    if (!nextIofFreeDateISO || daysLeft < daysUntilNextIofFree) {
      nextIofFreeDateISO = tranche.freeDateISO;
      daysUntilNextIofFree = daysLeft;
    }

    // IOF sobre o rendimento proporcional estimado do lote no período (~10.5% a.a. CDI líquido)
    const estimatedAccruedYield = used * Math.max(1, tranche.daysElapsed) * (0.105 / 365);
    estimatedIofFee += estimatedAccruedYield * (ratePct / 100);
    weightedRateNum += used * ratePct;
    rem = roundMoney(rem - used);
  }

  const estimatedIofRatePct =
    amountSubjectToIof > 0 ? Number((weightedRateNum / amountSubjectToIof).toFixed(1)) : 0;

  return {
    requestedAmount: safeRequested,
    iofFreeAvailableNow,
    amountSubjectToIof,
    estimatedIofRatePct,
    estimatedIofFee: Math.max(0.01, roundMoney(estimatedIofFee)),
    nextIofFreeDateISO,
    daysUntilNextIofFree,
    hasIofWarning: true,
  };
}

/**
 * Protocolo X — Simulador de Aporte Extra / Bônus (13º / Plantão Extra):
 * Compara 3 rotas estratégicas para um valor extraordinário.
 */
export function calculateWindfallRoutingOptions(
  windfallAmount: number,
  goals: Goal[],
  shieldHealth: ShieldHealthResult,
  policy?: Partial<InvestmentAllocationPolicy> | null
): WindfallRoutingOption[] {
  const safeAmount = roundMoney(Math.max(0, windfallAmount || 0));
  const safeGoals = ensureSystemPillarVaults(goals);
  const yieldRates = resolveExpectedAnnualYieldPct(policy);
  const annualWealthRate = yieldRates.wealth / 100;

  const shieldVault =
    safeGoals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID) ||
    safeGoals.find((g) => g.pillar === 'shield')!;
  const wealthVault =
    safeGoals.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID) ||
    safeGoals.find((g) => g.pillar === 'wealth')!;
  const activeDreams = getSortedActiveDreamItems(safeGoals);
  const topDream = activeDreams[0]?.goal ?? null;

  const baseEta = calculateInvestmentTimelineETA({
    goals: safeGoals,
    shieldHealth,
    monthlyInvestableAmount: Math.max(1000, safeAmount * 0.2),
    policy,
  });
  const baseTopDreamMonths = baseEta.dreamsEta.find((d) => d.goalId === topDream?.id)?.monthsRemaining ?? null;

  const evaluateOptionMetrics = (
    allocations: Array<{ goalId: string; title: string; pillar: GoalPillar; amount: number }>
  ) => {
    const addedById = new Map<string, number>();
    let shieldAdded = 0;
    let wealthAdded = 0;
    for (const a of allocations) {
      addedById.set(a.goalId, (addedById.get(a.goalId) ?? 0) + a.amount);
      if (a.pillar === 'shield') shieldAdded += a.amount;
      if (a.pillar === 'wealth') wealthAdded += a.amount;
    }

    const projectedGoals = safeGoals.map((g) => {
      const add = addedById.get(g.id!) ?? 0;
      return add > 0 ? { ...g, currentAmount: roundMoney(g.currentAmount + add) } : g;
    });
    const nextShieldBal = roundMoney(shieldHealth.shieldBalance + shieldAdded);
    const nextShieldHealth = calculateShieldHealth(
      nextShieldBal,
      shieldHealth.essentialMonthlyCost,
      shieldHealth.shieldFloorMonths,
      shieldHealth.shieldTargetMonths,
      shieldHealth.effectiveRecoveryMode && nextShieldBal < shieldHealth.shieldFloorAmount - 0.005,
      {
        hasUnresolvedFloorBreach: shieldHealth.hasUnresolvedFloorBreach,
        costExpansionDetected: shieldHealth.isCostExpansionBelowFloor,
        costExpansionSplit: policy?.costExpansionSplit,
      }
    );

    let monthsSavedOnTopDream = 0;
    if (topDream) {
      const nextEta = calculateInvestmentTimelineETA({
        goals: projectedGoals,
        shieldHealth: nextShieldHealth,
        monthlyInvestableAmount: Math.max(1000, safeAmount * 0.2),
        policy,
      });
      const nextTopDreamMonths =
        nextEta.dreamsEta.find((d) => d.goalId === topDream.id)?.monthsRemaining ?? null;
      if (baseTopDreamMonths !== null && nextTopDreamMonths !== null) {
        monthsSavedOnTopDream = Math.max(0, baseTopDreamMonths - nextTopDreamMonths);
      }
    }

    return {
      projected30yWealthValue: roundMoney(wealthAdded * Math.pow(1 + annualWealthRate, 30)),
      monthsSavedOnTopDream,
      newShieldCoverageMonths: nextShieldHealth.coverageMonths,
    };
  };

  // Option 1: Piloto Automático Trifásico
  const triphasic = calculateSmartMonthlyRouting({
    investableAmount: safeAmount,
    goals: safeGoals,
    shieldHealth,
    policy,
    shieldRecoveryMode: shieldHealth.effectiveRecoveryMode,
  });
  const opt1Allocations = triphasic.goalAllocations
    .filter((a) => a.amount > 0)
    .map((a) => ({
      goalId: a.goalId,
      title: a.title,
      pillar: a.pillar,
      amount: a.amount,
    }));

  // Option 2: Turbinar Sonho #1 (com proteção ao chão de 4m se em recovery)
  const opt2Allocations: Array<{ goalId: string; title: string; pillar: GoalPillar; amount: number }> = [];
  if (safeAmount > 0) {
    let rem = safeAmount;
    if (shieldHealth.isBelowEmergencyFloor && shieldHealth.effectiveRecoveryMode) {
      const floorNeed = Math.min(rem, shieldHealth.missingToFloorAmount);
      if (floorNeed > 0) {
        opt2Allocations.push({
          goalId: shieldVault.id!,
          title: shieldVault.title,
          pillar: 'shield',
          amount: roundMoney(floorNeed),
        });
        rem = roundMoney(rem - floorNeed);
      }
    }
    if (rem > 0 && topDream) {
      const room = Math.max(0, roundMoney(topDream.targetAmount - topDream.currentAmount));
      const give = room > 0 ? Math.min(rem, room) : rem;
      if (give > 0) {
        opt2Allocations.push({
          goalId: topDream.id!,
          title: topDream.title,
          pillar: 'dreams',
          amount: roundMoney(give),
        });
        rem = roundMoney(rem - give);
      }
    }
    if (rem > 0) {
      opt2Allocations.push({
        goalId: wealthVault.id!,
        title: wealthVault.title,
        pillar: 'wealth',
        amount: roundMoney(rem),
      });
    }
  }

  // Option 3: Acelerar Riqueza 30 Anos (100% Pote 3)
  const opt3Allocations =
    safeAmount > 0
      ? [
          {
            goalId: wealthVault.id!,
            title: wealthVault.title,
            pillar: 'wealth' as GoalPillar,
            amount: safeAmount,
          },
        ]
      : [];

  return [
    {
      optionId: 'triphasic_pilot',
      title: 'Piloto Automático Trifásico',
      description: 'Segue exatamente as proporções da fase atual entre Escudo, Sonhos e Riqueza.',
      windfallAmount: safeAmount,
      allocations: opt1Allocations,
      ...evaluateOptionMetrics(opt1Allocations),
    },
    {
      optionId: 'boost_dream_1',
      title: topDream ? `Turbinar Sonho: ${topDream.title}` : 'Turbinar Sonhos & Projetos',
      description: topDream
        ? `Prioriza o objetivo "${topDream.title}" para encurtar a data de realização.`
        : 'Prioriza objetivos de curto/médio prazo antes da liberdade de longo prazo.',
      windfallAmount: safeAmount,
      allocations: opt2Allocations,
      ...evaluateOptionMetrics(opt2Allocations),
    },
    {
      optionId: 'wealth_compounding',
      title: 'Acelerar Riqueza 30 Anos',
      description: 'Direciona 100% para o Pote 3 maximizando os juros compostos em 30 anos.',
      windfallAmount: safeAmount,
      allocations: opt3Allocations,
      ...evaluateOptionMetrics(opt3Allocations),
    },
  ];
}

const DEFAULT_WEALTH_ASSET_CLASSES: WealthAssetClassTarget[] = [
  { assetClass: 'Tesouro IPCA+', targetPct: 40, currentPct: 40 },
  { assetClass: 'ETFs Globais', targetPct: 35, currentPct: 35 },
  { assetClass: 'Ações & FIIs Brasil', targetPct: 25, currentPct: 25 },
];

/**
 * Protocolo X — Bússola do Pote 3 (Equilíbrio de CPF 50/50 + Rebalanceamento por Aporte Sem Venda).
 */
export function calculateWealthCpfAndRebalanceCompass(
  wealthGoalsOrGoal: Goal | Goal[] | null | undefined,
  policy?: Partial<InvestmentAllocationPolicy> | null,
  partners?: {
    partnerAUid?: string;
    partnerBUid?: string;
    partnerAName?: string;
    partnerBName?: string;
  }
): WealthCpfRebalanceCompass {
  const partnerAUid = partners?.partnerAUid || 'partnerA';
  const partnerBUid = partners?.partnerBUid || 'partnerB';
  const partnerAName = partners?.partnerAName || 'Parceiro A';
  const partnerBName = partners?.partnerBName || 'Parceiro B';

  const wealthList = Array.isArray(wealthGoalsOrGoal)
    ? wealthGoalsOrGoal.filter((g) => Boolean(g) && g.pillar === 'wealth')
    : wealthGoalsOrGoal
    ? [wealthGoalsOrGoal]
    : [];

  let totalWealthBalance = 0;
  let partnerACurrentBalance = 0;
  let partnerBCurrentBalance = 0;

  for (const g of wealthList) {
    totalWealthBalance = roundMoney(totalWealthBalance + Math.max(0, g.currentAmount || 0));
    const custody = g.custodyByPartner;
    if (custody && typeof custody === 'object') {
      partnerACurrentBalance = roundMoney(
        partnerACurrentBalance + Math.max(0, Number(custody[partnerAUid]) || 0)
      );
      partnerBCurrentBalance = roundMoney(
        partnerBCurrentBalance + Math.max(0, Number(custody[partnerBUid]) || 0)
      );
    }
  }

  const custodySum = roundMoney(partnerACurrentBalance + partnerBCurrentBalance);
  const rawTargetA = policy?.wealthCpfSplitTarget?.partnerAPct ?? 50;
  const rawTargetB = policy?.wealthCpfSplitTarget?.partnerBPct ?? 50;
  const targetSum = rawTargetA + rawTargetB > 0 ? rawTargetA + rawTargetB : 100;
  const targetPartnerAPct = Number(((rawTargetA / targetSum) * 100).toFixed(2));
  const targetPartnerBPct = Number(((rawTargetB / targetSum) * 100).toFixed(2));

  const partnerACurrentPct =
    custodySum > 0 ? Number(((partnerACurrentBalance / custodySum) * 100).toFixed(2)) : 50;
  const partnerBCurrentPct =
    custodySum > 0 ? Number(((partnerBCurrentBalance / custodySum) * 100).toFixed(2)) : 50;

  const deficitPctA = targetPartnerAPct - partnerACurrentPct;
  const deficitPctB = targetPartnerBPct - partnerBCurrentPct;

  const recommendA = deficitPctA >= deficitPctB;
  const recommendedNextDepositPartnerUid = recommendA ? partnerAUid : partnerBUid;
  const recommendedNextDepositPartnerName = recommendA ? partnerAName : partnerBName;

  const effectiveTotal = custodySum > 0 ? custodySum : totalWealthBalance;
  const idealBalanceA = roundMoney(effectiveTotal * (targetPartnerAPct / 100));
  const imbalanceAmount =
    custodySum > 0 ? roundMoney(Math.abs(idealBalanceA - partnerACurrentBalance)) : 0;

  const classes =
    policy?.wealthAssetClasses && policy.wealthAssetClasses.length > 0
      ? policy.wealthAssetClasses
      : DEFAULT_WEALTH_ASSET_CLASSES;

  const assetClassDrift = classes.map((c) => {
    const targetPct = Number((Number(c.targetPct) || 0).toFixed(2));
    const currentPct = Number((Number(c.currentPct) || 0).toFixed(2));
    const deltaPct = Number((targetPct - currentPct).toFixed(2));
    const action: 'buy_next' | 'hold' | 'balanced' =
      deltaPct > 1 ? 'buy_next' : deltaPct < -1 ? 'hold' : 'balanced';
    return {
      assetClass: c.assetClass,
      targetPct,
      currentPct,
      deltaPct,
      action,
    };
  });

  const sortedByDeficit = [...assetClassDrift].sort((a, b) => b.deltaPct - a.deltaPct);
  const recommendedNextAssetClass =
    sortedByDeficit.find((item) => item.deltaPct > 0)?.assetClass ??
    sortedByDeficit[0]?.assetClass ??
    null;

  return {
    totalWealthBalance,
    partnerAUid,
    partnerBUid,
    partnerAName,
    partnerBName,
    partnerACurrentBalance,
    partnerBCurrentBalance,
    partnerACurrentPct,
    partnerBCurrentPct,
    targetPartnerAPct,
    targetPartnerBPct,
    recommendedNextDepositPartnerUid,
    recommendedNextDepositPartnerName,
    imbalanceAmount,
    assetClassDrift,
    recommendedNextAssetClass,
  };
}

