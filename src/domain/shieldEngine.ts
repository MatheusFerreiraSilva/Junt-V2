import type {
  BudgetCycle,
  Goal,
  GoalAllocationRule,
  GoalPillar,
  HouseholdConfig,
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

  if (projectedInstallmentRatio > config.installmentCapMax + 1e-6) {
    violations.push({
      code: 'INSTALLMENT_CAP_EXCEEDED',
      severity: 'blocking',
      message: `Parcelas projetadas (${(projectedInstallmentRatio * 100).toFixed(1)}%) ultrapassam o limite máximo de ${(config.installmentCapMax * 100).toFixed(0)}%.`,
      limit: config.installmentCapMax,
      projected: projectedInstallmentRatio,
    });
  } else if (projectedInstallmentRatio > config.installmentCapTarget + 1e-6) {
    violations.push({
      code: 'INSTALLMENT_CAUTION_BAND',
      severity: 'warning',
      message: `Parcelas projetadas (${(projectedInstallmentRatio * 100).toFixed(1)}%) ficam acima do alvo de ${(config.installmentCapTarget * 100).toFixed(0)}%.`,
      limit: config.installmentCapTarget,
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
  GoalRedemption,
  InternalPillarTransfer,
  InvestmentAllocationPolicy,
  InvestmentPolicyMode,
  ShieldPhase,
  UnifiedInvestmentPotSummary,
  YieldRoutingStrategy,
} from '../types/finance';

export const SYSTEM_SHIELD_VAULT_ID = 'vault_shield';
export const SYSTEM_WEALTH_VAULT_ID = 'vault_wealth';
export const DEFAULT_REAL_ANNUAL_RETURN_RATE = 0.08;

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
  missingToFloorAmount: number;
  missingToTargetAmount: number;
  effectiveRecoveryMode: boolean;
  pillarRatios: { shield: number; dreams: number; wealth: number };
}

/**
 * Calcula a saúde trifásica do Escudo de Segurança:
 * - Fase 1 (< 4m ou modo recuperação): `emergency_floor_building` -> 100% Shield / 0% Dreams / 0% Wealth
 * - Fase 2 (4m – 10m): `shield_building` -> 50% Shield / 25% Dreams / 25% Wealth
 * - Fase 3 (>= 10m): `shield_complete_wealth_focus` -> 0% Shield / 75% Dreams / 25% Wealth
 */
export function calculateShieldHealth(
  shieldVaultOrBalance: Goal | number | null | undefined,
  monthlyEssentialCost: number,
  shieldFloorMonths = DEFAULT_HOUSEHOLD_CONFIG.shieldFloorMonths,
  shieldTargetMonths = DEFAULT_HOUSEHOLD_CONFIG.shieldTargetMonths,
  shieldRecoveryMode = false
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

  const effectiveRecoveryMode = Boolean(shieldRecoveryMode || isBelowEmergencyFloor);

  let phase: ShieldPhase;
  let pillarRatios: { shield: number; dreams: number; wealth: number };

  if (effectiveRecoveryMode) {
    phase = 'emergency_floor_building';
    pillarRatios = { shield: 1, dreams: 0, wealth: 0 };
  } else if (!isTankFull) {
    phase = 'shield_building';
    pillarRatios = { shield: 0.5, dreams: 0.25, wealth: 0.25 };
  } else {
    phase = 'shield_complete_wealth_focus';
    pillarRatios = { shield: 0, dreams: 0.75, wealth: 0.25 };
  }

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
    usableFatAmount: roundMoney(Math.max(0, shieldBalance - shieldFloorAmount)),
    missingToFloorAmount: roundMoney(Math.max(0, shieldFloorAmount - shieldBalance)),
    missingToTargetAmount: roundMoney(Math.max(0, shieldTargetAmount - shieldBalance)),
    effectiveRecoveryMode,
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
  const recoveryActive = Boolean(
    input.shieldRecoveryMode ||
      input.shieldHealth.effectiveRecoveryMode ||
      input.policy?.mode === 'emergency_recovery'
  );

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

  if (recoveryActive || input.shieldHealth.phase === 'emergency_floor_building') {
    appliedMode = recoveryActive ? 'emergency_recovery' : 'auto_shield_phases';
    ratios = { shield: 1, dreams: 0, wealth: 0 };
  } else {
    if (input.shieldHealth.phase === 'shield_building') {
      if (hasActiveDreams) {
        ratios = { shield: 0.5, dreams: 0.25, wealth: 0.25 };
      } else {
        usedDreamsFallback = true;
        ratios = { shield: 0.75, dreams: 0, wealth: 0.25 };
      }
    } else {
      // shield_complete_wealth_focus (>= 10m)
      if (hasActiveDreams) {
        ratios = { shield: 0, dreams: 0.75, wealth: 0.25 };
      } else {
        usedDreamsFallback = true;
        ratios = { shield: 0, dreams: 0, wealth: 1 };
      }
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

      if (remainingNeedCents <= 0) {
        temporaryFocusAutoCompleted = true;
        appliedMode = 'auto_shield_phases';
        suggestedNextPolicy = {
          mode: 'auto_shield_phases',
          dreamDistributionMode: dreamMode,
          temporaryFocusGoalId: null,
          temporaryFocusRatio: null,
          temporaryFocusReason: null,
          updatedAt: new Date().toISOString(),
        };
      } else {
        const focusShare = clampRate(input.policy?.temporaryFocusRatio ?? 0.75, 0.1, 1);
        const desiredFocusCents = Math.round(totalCents * focusShare);
        const grantedFocusCents = Math.min(desiredFocusCents, remainingNeedCents);
        allocatedCents[focusGoalIdx] += grantedFocusCents;

        if (grantedFocusCents >= remainingNeedCents) {
          temporaryFocusAutoCompleted = true;
          suggestedNextPolicy = {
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
      nextShieldBalance < shieldHealth.shieldFloorAmount - 0.005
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


