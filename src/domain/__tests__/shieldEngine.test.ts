import { describe, expect, it } from 'vitest';
import {
  SYSTEM_SHIELD_VAULT_ID,
  SYSTEM_WEALTH_VAULT_ID,
  calculateInvestmentTimelineETA,
  calculateRollingEssentialCost,
  calculateShieldHealth,
  calculateShieldMetrics,
  calculateSmartMonthlyRouting,
  calculateThreePotsSummary,
  calculateUnifiedPotSummary,
  calculateWealthCpfAndRebalanceCompass,
  calculateWindfallRoutingOptions,
  ensureSystemPillarVaults,
  evaluateIOFWithdrawalGuard,
  executeGoalRedemption,
  executeInternalPillarTransfer,
  getRegressiveIofRatePct,
  projectWealthCompoundCurve,
  recordInvestmentMarkToMarket,
  recordPotMarkToMarket,
  recordUnifiedPotMarkToMarket,
  routeMonthlyInvestments,
  simulateBigPurchase,
} from '../shieldEngine';
import { evaluateWaterfall } from '../waterfallEngine';
import type { Goal, GoalContribution } from '../../types/finance';

const tijucaCycleSample = {
  housingTotal: 4500,
  essentialFixedTotal: 1750,
  cancelableFixedTotal: 250, // DEVE ser excluído da base da reserva
  installmentsTotal: 2100,
  groceriesBudget: 1800,
  routineBudget: 1100,
  unexpectedBufferLimit: 500,
  unexpectedBufferSpent: 500,
};

const sampleGoals: Goal[] = [
  {
    id: 'goal-shield',
    title: 'Escudo de Emergência',
    pillar: 'shield',
    targetAmount: 117500,
    currentAmount: 50000,
    autoAllocateWeight: 50,
  },
  {
    id: 'goal-dreams',
    title: 'Carro / Apartamento',
    pillar: 'dreams',
    targetAmount: 100000,
    currentAmount: 20000,
    autoAllocateWeight: 30,
  },
  {
    id: 'goal-wealth',
    title: 'Independência Financeira',
    pillar: 'wealth',
    targetAmount: 1000000,
    currentAmount: 30000,
    autoAllocateWeight: 20,
  },
];

describe('shieldEngine (Protocolos C.0 e C.1)', () => {
  it('Escudo C.1: exclui R$ 250 de canceláveis da base (R$ 11.750/mês -> chão 4m R$ 47.000, teto 10m R$ 117.500, gordura R$ 70.500)', () => {
    const metrics = calculateShieldMetrics({
      cycles: [tijucaCycleSample, tijucaCycleSample, tijucaCycleSample],
      currentShieldBalance: 117500,
      shieldFloorMonths: 4,
      shieldTargetMonths: 10,
      monthlyNetYieldRate: 0.0085,
    });

    expect(metrics.essentialMonthlyBase).toBe(11750);
    expect(metrics.shieldFloorAmount).toBe(47000);
    expect(metrics.shieldTargetAmount).toBe(117500);
    expect(metrics.usableFatAmount).toBe(70500);
    expect(metrics.currentCoverageMonths).toBe(10);
    expect(metrics.estimatedMonthlyYield).toBe(998.75);
    expect(metrics.isFloorSecured).toBe(true);
    expect(metrics.isTankFull).toBe(true);
  });

  it('Corta aportes do Escudo automaticamente ao atingir 10 meses e redistribui entre Sonhos e Patrimônio', () => {
    const fullShield = calculateShieldMetrics({
      cycles: [tijucaCycleSample],
      currentShieldBalance: 117500,
      shieldFloorMonths: 4,
      shieldTargetMonths: 10,
    });

    const routing = routeMonthlyInvestments({
      mandatoryGoalAmount: 2600,
      optionalSurplusToInvest: 2400, // Total R$ 5.000
      goals: sampleGoals,
      shieldMetrics: fullShield,
    });

    expect(routing.didCutShieldForFullTank).toBe(true);
    expect(routing.byPillar.shield).toBe(0);
    // Pesos restantes: dreams=30, wealth=20 (3/5 e 2/5 de 5000 = 3000 e 2000)
    expect(routing.byPillar.dreams).toBe(3000);
    expect(routing.byPillar.wealth).toBe(2000);
    expect(routing.projectedShieldBalanceAfter).toBe(117500);
  });

  it('Preenche exatamente até o teto de 10 meses e transborda o excedente no mesmo ciclo para Sonhos e Patrimônio', () => {
    const almostFullShield = calculateShieldMetrics({
      cycles: [tijucaCycleSample],
      currentShieldBalance: 116500, // Faltam apenas R$ 1.000 para os R$ 117.500
      shieldFloorMonths: 4,
      shieldTargetMonths: 10,
    });

    // Total R$ 5.000: base 50/30/20 alocaria 2.500 para shield, mas só cabem 1.000!
    // Excedente de 1.500 transborda 60/40 (30:20) -> +900 dreams, +600 wealth
    const routing = routeMonthlyInvestments({
      mandatoryGoalAmount: 2600,
      optionalSurplusToInvest: 2400,
      goals: sampleGoals,
      shieldMetrics: almostFullShield,
    });

    expect(routing.didCutShieldForFullTank).toBe(false);
    expect(routing.byPillar.shield).toBe(1000);
    expect(routing.shieldOverflowRedirected).toBe(1500);
    expect(routing.byPillar.dreams).toBe(2400); // 1500 base + 900 overflow
    expect(routing.byPillar.wealth).toBe(1600); // 1000 base + 600 overflow
    expect(routing.projectedShieldBalanceAfter).toBe(117500);
    expect(routing.projectedShieldTankFullAfter).toBe(true);
  });

  it('Simulador "Posso Comprar?": cenário Verde (carro cabe com folga na entrada e nos tetos)', () => {
    const waterfall = evaluateWaterfall({
      householdConfig: { allowanceFloor: 600, allowanceCap: 3200 },
      liquidity: { settledIncomesTotal: 26000 },
      housingTotal: 4500,
      essentialFixedTotal: 1750,
      cancelableFixedTotal: 250,
      installmentsTotal: 1000,
      groceriesAmount: 1800,
      routineAmount: 1100,
      bufferAmount: 500, // Estrutura base = 10.900
    });

    const shield = calculateShieldMetrics({
      cycles: [{ ...tijucaCycleSample, installmentsTotal: 1000 }],
      currentShieldBalance: 80000, // Chão 4m = 42.600 -> gordura = 37.400
    });

    const sim = simulateBigPurchase({
      assetType: 'car',
      totalPrice: 70000,
      downPayment: 35000,
      installmentsCount: 36,
      monthlyInterestRate: 0.01,
      amortizationSystem: 'price',
      monthlyHiddenCosts: 800,
      currentGoalSavedAmount: 20000, // + 37.400 gordura = 57.400 disponível
      shieldMetrics: shield,
      waterfallResult: waterfall,
    });

    // Financiado: 35.000 em 36x a 1% = ~R$ 1.162,50 -> parcelas totais 2.162,50 (8,3% <= 15%)
    // Estrutura total ~ 10.900 + 1.162,50 + 800 = 12.862,50 (49,5% <= 60%)
    expect(sim.verdict).toBe('green');
    expect(sim.downPaymentGap).toBe(0);
    expect(sim.monthsToSaveDownPayment).toBe(0);
    expect(sim.violations).toHaveLength(0);
  });

  it('Simulador "Posso Comprar?": cenário Amarelo (tetos OK, falta entrada viável em X meses)', () => {
    const waterfall = evaluateWaterfall({
      householdConfig: { allowanceFloor: 600, allowanceCap: 3200 },
      liquidity: { settledIncomesTotal: 26000 },
      housingTotal: 4500,
      essentialFixedTotal: 1750,
      cancelableFixedTotal: 250,
      installmentsTotal: 2100,
      groceriesAmount: 1800,
      routineAmount: 1100,
      bufferAmount: 500, // Poupança mensal = 2600 (10%) + 5000 (sobra) = 7600/mês
    });

    const shield = calculateShieldMetrics({
      cycles: [tijucaCycleSample],
      currentShieldBalance: 60000, // Chão = 47.000 -> gordura = 13.000
    });

    const sim = simulateBigPurchase({
      assetType: 'trip',
      totalPrice: 35000,
      downPayment: 35000, // Viagem à vista; disponível = 10.000 meta + 13.000 gordura = 23.000 -> falta 12.000
      installmentsCount: 0,
      monthlyInterestRate: 0,
      amortizationSystem: 'price',
      monthlyHiddenCosts: 0,
      currentGoalSavedAmount: 10000,
      shieldMetrics: shield,
      waterfallResult: waterfall,
    });

    expect(sim.verdict).toBe('yellow');
    expect(sim.downPaymentGap).toBe(12000);
    expect(sim.monthsToSaveDownPayment).toBe(2); // ceil(12000 / 7600) = 2 meses
    expect(sim.violations.some((v) => v.code === 'INSUFFICIENT_DOWN_PAYMENT')).toBe(true);
  });

  it('Simulador "Posso Comprar?": cenário Vermelho ao estourar teto de 30% de Moradia (apartamento) ou 20% de Parcelas (carro)', () => {
    const waterfall = evaluateWaterfall({
      householdConfig: { allowanceFloor: 600, allowanceCap: 3200 },
      liquidity: { settledIncomesTotal: 26000 },
      housingTotal: 4500,
      essentialFixedTotal: 1750,
      cancelableFixedTotal: 250,
      installmentsTotal: 2100,
      groceriesAmount: 1800,
      routineAmount: 1100,
      bufferAmount: 500,
    });

    const shield = calculateShieldMetrics({
      cycles: [tijucaCycleSample],
      currentShieldBalance: 117500,
    });

    // Apartamento com SAC cara estourando 30% de 26.000 (R$ 7.800)
    const apartmentRed = simulateBigPurchase({
      assetType: 'apartment',
      totalPrice: 950000,
      downPayment: 190000,
      installmentsCount: 360,
      monthlyInterestRate: 0.009,
      amortizationSystem: 'sac',
      monthlyHiddenCosts: 1400, // Condomínio + IPTU
      currentGoalSavedAmount: 150000,
      shieldMetrics: shield,
      waterfallResult: waterfall,
    });

    expect(apartmentRed.verdict).toBe('red');
    expect(
      apartmentRed.violations.some((v) => v.code === 'HOUSING_CAP_EXCEEDED')
    ).toBe(true);

    // Carro com parcela estourando 20% de 26.000 (R$ 5.200)
    const carRed = simulateBigPurchase({
      assetType: 'car',
      totalPrice: 180000,
      downPayment: 20000,
      installmentsCount: 36,
      monthlyInterestRate: 0.015,
      amortizationSystem: 'price',
      monthlyHiddenCosts: 1200,
      currentGoalSavedAmount: 20000,
      shieldMetrics: shield,
      waterfallResult: waterfall,
    });

    expect(carRed.verdict).toBe('red');
    expect(
      carRed.violations.some((v) => v.code === 'INSTALLMENT_CAP_EXCEEDED')
    ).toBe(true);
  });
});

describe('shieldEngine v2 (Etapa 7 — Motor Trifásico dos 3 Pilares)', () => {
  it('1. ensureSystemPillarVaults provisiona vault_shield e vault_wealth e consolida escudo legado sem perder saldo', () => {
    const emptyProvisioned = ensureSystemPillarVaults([], { defaultShieldTarget: 80000 });
    expect(emptyProvisioned.map((g) => g.id)).toEqual([
      SYSTEM_SHIELD_VAULT_ID,
      SYSTEM_WEALTH_VAULT_ID,
    ]);
    expect(emptyProvisioned[0].isSystemVault).toBe(true);
    expect(emptyProvisioned[0].targetAmount).toBe(80000);
    expect(emptyProvisioned[1].isSystemVault).toBe(true);

    const legacyProvisioned = ensureSystemPillarVaults([
      {
        id: 'goal_escudo_principal',
        title: 'Escudo Antigo',
        pillar: 'shield',
        targetAmount: 60000,
        currentAmount: 25000,
        totalPrincipalContributed: 23000,
        totalYieldEarned: 2000,
        autoAllocateWeight: 50,
      },
      {
        id: 'dream_carro',
        title: 'Carro',
        pillar: 'dreams',
        targetAmount: 70000,
        currentAmount: 10000,
        autoAllocateWeight: 30,
      },
    ]);

    const shieldVault = legacyProvisioned.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID);
    const dreamGoal = legacyProvisioned.find((g) => g.id === 'dream_carro');
    const wealthVault = legacyProvisioned.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID);

    expect(shieldVault?.currentAmount).toBe(25000);
    expect(shieldVault?.totalPrincipalContributed).toBe(23000);
    expect(shieldVault?.totalYieldEarned).toBe(2000);
    expect(dreamGoal?.priorityOrder).toBe(1);
    expect(wealthVault?.isSystemVault).toBe(true);
  });

  it('2. Fase 1 (< 4m): envia 100% para o Escudo (0% Sonhos / 0% Riqueza)', () => {
    const goals = ensureSystemPillarVaults([
      {
        id: 'dream-1',
        title: 'Viagem',
        pillar: 'dreams',
        targetAmount: 20000,
        currentAmount: 5000,
        autoAllocateWeight: 50,
      },
    ]);
    const health = calculateShieldHealth(15000, 10000, 4, 10); // 1.5m < 4m
    expect(health.phase).toBe('emergency_floor_building');
    expect(health.isBelowEmergencyFloor).toBe(true);

    const routing = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals,
      shieldHealth: health,
    });
    expect(routing.phase).toBe('emergency_floor_building');
    expect(routing.byPillar).toEqual({ shield: 4000, dreams: 0, wealth: 0 });
  });

  it('3. Fase 2 (4m–10m): 50/25/25 com Sonhos ativos e fallback automático 75/0/25 sem Sonhos', () => {
    const health = calculateShieldHealth(60000, 10000, 4, 10); // 6m
    expect(health.phase).toBe('shield_building');

    const withDreams = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals: ensureSystemPillarVaults([
        {
          id: 'dream-1',
          title: 'Carro',
          pillar: 'dreams',
          targetAmount: 80000,
          currentAmount: 10000,
          autoAllocateWeight: 50,
        },
      ]),
      shieldHealth: health,
    });
    expect(withDreams.usedDreamsFallback).toBe(false);
    expect(withDreams.byPillar).toEqual({ shield: 2000, dreams: 1000, wealth: 1000 });

    const withoutDreams = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals: ensureSystemPillarVaults([]),
      shieldHealth: health,
    });
    expect(withoutDreams.usedDreamsFallback).toBe(true);
    expect(withoutDreams.byPillar).toEqual({ shield: 3000, dreams: 0, wealth: 1000 });
  });

  it('4. Fase 3 (>= 10m): 0/75/25 com Sonhos ativos e fallback automático 0/0/100 sem Sonhos', () => {
    const health = calculateShieldHealth(100000, 10000, 4, 10); // 10m
    expect(health.phase).toBe('shield_complete_wealth_focus');
    expect(health.isTankFull).toBe(true);

    const withDreams = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals: ensureSystemPillarVaults([
        {
          id: 'dream-1',
          title: 'Entrada Apto',
          pillar: 'dreams',
          targetAmount: 150000,
          currentAmount: 20000,
          autoAllocateWeight: 50,
        },
      ]),
      shieldHealth: health,
    });
    expect(withDreams.usedDreamsFallback).toBe(false);
    expect(withDreams.byPillar).toEqual({ shield: 0, dreams: 3000, wealth: 1000 });

    const withoutDreams = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals: ensureSystemPillarVaults([]),
      shieldHealth: health,
    });
    expect(withoutDreams.usedDreamsFallback).toBe(true);
    expect(withoutDreams.byPillar).toEqual({ shield: 0, dreams: 0, wealth: 4000 });
  });

  it('5. Sub-distribuição de Sonhos: sequencial por prioridade com spillover vs. ponderada', () => {
    const health = calculateShieldHealth(100000, 10000, 4, 10); // 75% Dreams -> R$ 3.000 de R$ 4.000
    const goals = ensureSystemPillarVaults([
      {
        id: 'dream-a',
        title: 'Notebook',
        pillar: 'dreams',
        targetAmount: 10000,
        currentAmount: 9000, // Faltam só R$ 1.000!
        priorityOrder: 1,
        autoAllocateWeight: 1,
      },
      {
        id: 'dream-b',
        title: 'Viagem Itália',
        pillar: 'dreams',
        targetAmount: 30000,
        currentAmount: 0,
        priorityOrder: 2,
        autoAllocateWeight: 3,
      },
    ]);

    const seq = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals,
      shieldHealth: health,
      policy: {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'sequential_priority',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    });

    expect(seq.goalAllocations.find((g) => g.goalId === 'dream-a')?.amount).toBe(1000);
    expect(seq.goalAllocations.find((g) => g.goalId === 'dream-b')?.amount).toBe(2000);
    expect(seq.byPillar.wealth).toBe(1000);

    const weighted = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals,
      shieldHealth: health,
      policy: {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'weighted',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    });
    // Pesos 1:3 sobre 3000 = 750 para dream-a e 2250 para dream-b
    expect(weighted.goalAllocations.find((g) => g.goalId === 'dream-a')?.amount).toBe(750);
    expect(weighted.goalAllocations.find((g) => g.goalId === 'dream-b')?.amount).toBe(2250);
  });

  it('6. Modo Foco Temporário: completa meta, sugere retorno ao automático e é bloqueado abaixo de 4m', () => {
    const healthyShield = calculateShieldHealth(60000, 10000, 4, 10);
    const goals = ensureSystemPillarVaults([
      {
        id: 'dream-focus',
        title: 'Casamento',
        pillar: 'dreams',
        targetAmount: 20000,
        currentAmount: 18500, // Faltam 1.500
        autoAllocateWeight: 50,
      },
    ]);

    const focused = calculateSmartMonthlyRouting({
      investableAmount: 4000, // 75% desejado = 3.000, limitado a 1.500 que faltam; restante 2.500 -> Wealth
      goals,
      shieldHealth: healthyShield,
      policy: {
        mode: 'temporary_focus',
        dreamDistributionMode: 'sequential_priority',
        temporaryFocusGoalId: 'dream-focus',
        temporaryFocusRatio: 0.75,
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    });

    expect(focused.appliedMode).toBe('temporary_focus');
    expect(focused.goalAllocations.find((g) => g.goalId === 'dream-focus')?.amount).toBe(1500);
    expect(focused.goalAllocations.find((g) => g.goalId === SYSTEM_WEALTH_VAULT_ID)?.amount).toBe(2500);
    expect(focused.temporaryFocusAutoCompleted).toBe(true);
    expect(focused.suggestedNextPolicy?.mode).toBe('auto_shield_phases');

    // Abaixo de 4m: recovery sobrescreve Modo Foco
    const criticalShield = calculateShieldHealth(25000, 10000, 4, 10);
    const blockedByEmergency = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals,
      shieldHealth: criticalShield,
      policy: {
        mode: 'temporary_focus',
        dreamDistributionMode: 'sequential_priority',
        temporaryFocusGoalId: 'dream-focus',
        temporaryFocusRatio: 0.75,
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    });
    expect(blockedByEmergency.appliedMode).toBe('emergency_recovery');
    expect(blockedByEmergency.byPillar).toEqual({ shield: 4000, dreams: 0, wealth: 0 });
  });

  it('7. recordInvestmentMarkToMarket separa principal aportado e juros acumulados reais', () => {
    const goal: Goal = {
      id: SYSTEM_WEALTH_VAULT_ID,
      title: 'Riqueza',
      pillar: 'wealth',
      targetAmount: 1000000,
      currentAmount: 50000,
      totalPrincipalContributed: 50000,
      totalYieldEarned: 0,
      autoAllocateWeight: 25,
    };

    const mtm = recordInvestmentMarkToMarket(goal, 54250, '2026-12-04T12:00:00.000Z');
    expect(mtm.principal).toBe(50000);
    expect(mtm.yieldEarned).toBe(4250);
    expect(mtm.yieldDelta).toBe(4250);
    expect(mtm.updatedGoal.currentAmount).toBe(54250);
    expect(mtm.updatedGoal.totalPrincipalContributed).toBe(50000);
    expect(mtm.updatedGoal.totalYieldEarned).toBe(4250);
  });

  it('8. executeGoalRedemption exige confirmação ao perfurar chão de 4m, dispara recovery e calcula custo 30a', () => {
    const shieldVault: Goal = {
      id: SYSTEM_SHIELD_VAULT_ID,
      title: 'Escudo',
      pillar: 'shield',
      targetAmount: 100000,
      currentAmount: 45000, // Chão 4m = 40.000
      totalPrincipalContributed: 42000,
      totalYieldEarned: 3000,
      autoAllocateWeight: 50,
    };
    const health = calculateShieldHealth(45000, 10000, 4, 10);

    expect(() =>
      executeGoalRedemption({
        goal: shieldVault,
        amount: 10000, // Cairia para 35.000 < 40.000
        reason: 'Emergência médica',
        shieldMetrics: health,
        confirmedEmergency: false,
        redeemedByUid: 'uid-a',
        date: '2026-12-04',
        cycleId: '2026_12',
      })
    ).toThrow(/Chão Intocável/i);

    const confirmed = executeGoalRedemption({
      goal: shieldVault,
      amount: 10000,
      reason: 'Emergência médica',
      shieldMetrics: health,
      confirmedEmergency: true,
      redeemedByUid: 'uid-a',
      date: '2026-12-04',
      cycleId: '2026_12',
    });

    expect(confirmed.isEmergencyFloorBreach).toBe(true);
    expect(confirmed.triggerShieldRecoveryMode).toBe(true);
    expect(confirmed.freeCashInAccountImpact).toBe(0);
    expect(confirmed.updatedGoal.currentAmount).toBe(35000);
    expect(confirmed.opportunityCost30y).toBeCloseTo(10000 * Math.pow(1.08, 30), 2);
  });

  it('9. executeInternalPillarTransfer conserva totais sem afetar Livre na Conta e projectWealthCompoundCurve projeta 10/20/30/50 anos', () => {
    const shieldVault: Goal = {
      id: SYSTEM_SHIELD_VAULT_ID,
      title: 'Escudo',
      pillar: 'shield',
      targetAmount: 100000,
      currentAmount: 65000,
      totalPrincipalContributed: 60000,
      totalYieldEarned: 5000,
      autoAllocateWeight: 50,
    };
    const wealthVault: Goal = {
      id: SYSTEM_WEALTH_VAULT_ID,
      title: 'Riqueza',
      pillar: 'wealth',
      targetAmount: 1000000,
      currentAmount: 30000,
      totalPrincipalContributed: 25000,
      totalYieldEarned: 5000,
      autoAllocateWeight: 25,
    };
    const health = calculateShieldHealth(65000, 10000, 4, 10);

    // Bloqueia se perfurar chão 4m (65k - 30k = 35k < 40k)
    expect(() =>
      executeInternalPillarTransfer({
        fromGoal: shieldVault,
        toGoal: wealthVault,
        amount: 30000,
        transferredByUid: 'uid-a',
        date: '2026-12-04',
        cycleId: '2026_12',
        shieldMetrics: health,
      })
    ).toThrow(/Chão Intocável/i);

    const transfer = executeInternalPillarTransfer({
      fromGoal: shieldVault,
      toGoal: wealthVault,
      amount: 15000,
      reason: 'Realocação estratégica de gordura',
      transferredByUid: 'uid-a',
      date: '2026-12-04',
      cycleId: '2026_12',
      shieldMetrics: health,
    });

    expect(transfer.freeCashImpact).toBe(0);
    expect(transfer.updatedFromGoal.currentAmount).toBe(50000);
    expect(transfer.updatedToGoal.currentAmount).toBe(45000);
    expect(
      transfer.updatedFromGoal.currentAmount + transfer.updatedToGoal.currentAmount
    ).toBe(shieldVault.currentAmount + wealthVault.currentAmount);
    expect(
      (transfer.updatedFromGoal.totalPrincipalContributed ?? 0) +
        (transfer.updatedToGoal.totalPrincipalContributed ?? 0)
    ).toBe(
      (shieldVault.totalPrincipalContributed ?? 0) +
        (wealthVault.totalPrincipalContributed ?? 0)
    );

    const curve = projectWealthCompoundCurve({
      initialBalance: 45000,
      initialPrincipal: 40000,
      monthlyContribution: 2500,
    });
    expect(curve.milestones[10].principalAccumulated).toBe(40000 + 2500 * 120);
    expect(curve.milestones[10].totalBalance).toBeGreaterThan(
      curve.milestones[10].principalAccumulated
    );
    expect(curve.milestones[30].interestEarned).toBeGreaterThan(
      curve.milestones[30].principalAccumulated
    );
    expect(curve.milestones[50].passiveMonthlyIncomeEstimate).toBeGreaterThan(50000);
  });

  it('10. Etapa 8 — calculateUnifiedPotSummary e recordUnifiedPotMarkToMarket roteiam rendimentos (<4m Escudo vs >=4m Acelerador de Sonho #1) sem alterar Principal', () => {
    const goalsUnder4m: Goal[] = [
      {
        id: SYSTEM_SHIELD_VAULT_ID,
        title: 'Escudo de Segurança',
        pillar: 'shield',
        targetAmount: 100000,
        currentAmount: 25000,
        totalPrincipalContributed: 25000,
        totalYieldEarned: 0,
        autoAllocateWeight: 50,
        isSystemVault: true,
      },
      {
        id: 'dream-apt',
        title: 'Apartamento',
        pillar: 'dreams',
        targetAmount: 80000,
        currentAmount: 5000,
        totalPrincipalContributed: 5000,
        totalYieldEarned: 0,
        autoAllocateWeight: 30,
        priorityOrder: 1,
      },
      {
        id: SYSTEM_WEALTH_VAULT_ID,
        title: 'Patrimônio & Liberdade',
        pillar: 'wealth',
        targetAmount: 500000,
        currentAmount: 10000,
        totalPrincipalContributed: 10000,
        totalYieldEarned: 0,
        autoAllocateWeight: 20,
        isSystemVault: true,
      },
    ];
    const healthUnder4m = calculateShieldHealth(25000, 10000, 4, 10);
    const mtmUnder4m = recordUnifiedPotMarkToMarket(
      goalsUnder4m,
      40340,
      healthUnder4m,
      {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'sequential_priority',
        yieldRoutingStrategy: 'accelerate_dreams',
        potMode: 'unified_daily_liquidity',
        updatedAt: '2026-12-04T12:00:00.000Z',
      },
      '2026-12-04T15:00:00.000Z'
    );

    expect(mtmUnder4m.deltaYield).toBe(340);
    expect(mtmUnder4m.updatedGoals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID)?.currentAmount).toBe(
      25340
    );
    expect(
      mtmUnder4m.updatedGoals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID)
        ?.totalPrincipalContributed
    ).toBe(25000);
    expect(mtmUnder4m.updatedGoals.find((g) => g.id === 'dream-apt')?.currentAmount).toBe(5000);
    expect(mtmUnder4m.summary.totalMarketBalance).toBe(40340);
    expect(mtmUnder4m.summary.totalPrincipalContributed).toBe(40000);
    expect(mtmUnder4m.summary.totalYieldEarned).toBe(340);

    const goalsAbove4m: Goal[] = [
      {
        id: SYSTEM_SHIELD_VAULT_ID,
        title: 'Escudo de Segurança',
        pillar: 'shield',
        targetAmount: 100000,
        currentAmount: 50000,
        totalPrincipalContributed: 49000,
        totalYieldEarned: 1000,
        autoAllocateWeight: 50,
        isSystemVault: true,
      },
      {
        id: 'dream-apt',
        title: 'Apartamento',
        pillar: 'dreams',
        targetAmount: 80000,
        currentAmount: 10000,
        totalPrincipalContributed: 10000,
        totalYieldEarned: 0,
        autoAllocateWeight: 30,
        priorityOrder: 1,
      },
      {
        id: SYSTEM_WEALTH_VAULT_ID,
        title: 'Patrimônio & Liberdade',
        pillar: 'wealth',
        targetAmount: 500000,
        currentAmount: 20000,
        totalPrincipalContributed: 19500,
        totalYieldEarned: 500,
        autoAllocateWeight: 20,
        isSystemVault: true,
      },
    ];
    const healthAbove4m = calculateShieldHealth(50000, 10000, 4, 10);
    const summaryBefore = calculateUnifiedPotSummary(goalsAbove4m, healthAbove4m, {
      yieldRoutingStrategy: 'accelerate_dreams',
    });
    expect(summaryBefore.totalMarketBalance).toBe(80000);
    expect(summaryBefore.totalPrincipalContributed).toBe(78500);
    expect(summaryBefore.totalYieldEarned).toBe(1500);
    expect(summaryBefore.activeYieldBeneficiaryLabel).toContain('Apartamento');

    const mtmAbove4m = recordUnifiedPotMarkToMarket(
      goalsAbove4m,
      80850,
      healthAbove4m,
      {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'sequential_priority',
        yieldRoutingStrategy: 'accelerate_dreams',
        potMode: 'unified_daily_liquidity',
        updatedAt: '2026-12-04T12:00:00.000Z',
      }
    );

    expect(mtmAbove4m.deltaYield).toBe(850);
    expect(mtmAbove4m.updatedGoals.find((g) => g.id === 'dream-apt')?.currentAmount).toBe(10850);
    expect(
      mtmAbove4m.updatedGoals.find((g) => g.id === 'dream-apt')?.totalPrincipalContributed
    ).toBe(10000);
    expect(mtmAbove4m.updatedGoals.find((g) => g.id === 'dream-apt')?.totalYieldEarned).toBe(850);
    expect(mtmAbove4m.updatedGoals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID)?.currentAmount).toBe(
      50000
    );
    expect(mtmAbove4m.summary.totalMarketBalance).toBe(80850);
    expect(mtmAbove4m.summary.totalPrincipalContributed).toBe(78500);
    expect(mtmAbove4m.summary.totalYieldEarned).toBe(2350);

    const mtmProp = recordUnifiedPotMarkToMarket(goalsAbove4m, 80800, healthAbove4m, {
      yieldRoutingStrategy: 'proportional',
    });
    expect(mtmProp.summary.totalMarketBalance).toBe(80800);
    expect(mtmProp.summary.totalPrincipalContributed).toBe(78500);
    expect(mtmProp.updatedGoals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID)?.currentAmount).toBe(
      50500
    );
    expect(mtmProp.updatedGoals.find((g) => g.id === 'dream-apt')?.currentAmount).toBe(10100);
    expect(mtmProp.updatedGoals.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID)?.currentAmount).toBe(
      20200
    );
  });
});

describe('shieldEngine Protocolo X (Etapa 9 — 3 Potes Reais, ETA, IOF, Windfall & Riqueza)', () => {
  it('11. calculateThreePotsSummary separa 3 Potes Reais e calcula liquidez pós-10m (gordura + yield mensal livre)', () => {
    const goals: Goal[] = [
      {
        id: SYSTEM_SHIELD_VAULT_ID,
        title: 'Escudo Liquidez D+0',
        pillar: 'shield',
        targetAmount: 100000,
        currentAmount: 110000, // 11m para custo 10.000 (>= 10m -> tanque cheio)
        totalPrincipalContributed: 100000,
        totalYieldEarned: 10000,
        autoAllocateWeight: 50,
        isSystemVault: true,
        lastMarkToMarketAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'dream-apt',
        title: 'Apartamento',
        pillar: 'dreams',
        targetAmount: 120000,
        currentAmount: 33000,
        totalPrincipalContributed: 30000,
        totalYieldEarned: 3000,
        autoAllocateWeight: 30,
        priorityOrder: 1,
        dreamLiquidityLayer: 'medium_term_fixed',
      },
      {
        id: SYSTEM_WEALTH_VAULT_ID,
        title: 'Liberdade Financeira',
        pillar: 'wealth',
        targetAmount: 1500000,
        currentAmount: 55000,
        totalPrincipalContributed: 50000,
        totalYieldEarned: 5000,
        autoAllocateWeight: 20,
        isSystemVault: true,
      },
    ];

    const health = calculateShieldHealth(110000, 10000, 4, 10);
    expect(health.isTankFull).toBe(true);
    expect(health.pillarRatios).toEqual({ shield: 0, dreams: 0.75, wealth: 0.25 });
    expect(health.fatAvailableForWithdrawal).toBe(70000); // 110k - 40k chão
    expect(health.postTankYieldSurplus).toBe(10000); // 110k - 100k teto

    const summary = calculateThreePotsSummary(goals, health, {
      expectedAnnualNetYieldPct: { shield: 10.5, dreams: 10.5, wealth: 11.5 },
    });

    expect(summary.shieldPot.marketBalance).toBe(110000);
    expect(summary.shieldPot.principalContributed).toBe(100000);
    expect(summary.shieldPot.yieldEarned).toBe(10000);
    expect(summary.shieldPot.yieldSharePct).toBe(10);

    expect(summary.dreamsPot.marketBalance).toBe(33000);
    expect(summary.dreamsPot.principalContributed).toBe(30000);
    expect(summary.dreamsPot.yieldEarned).toBe(3000);

    expect(summary.wealthPot.marketBalance).toBe(55000);
    expect(summary.wealthPot.principalContributed).toBe(50000);
    expect(summary.wealthPot.yieldEarned).toBe(5000);

    expect(summary.totalPortfolio.marketBalance).toBe(198000);
    expect(summary.totalPortfolio.principalContributed).toBe(180000);
    expect(summary.totalPortfolio.yieldEarned).toBe(18000);
    expect(summary.totalPortfolio.yieldSharePct).toBe(10);
    expect(summary.postTankSurplusFatAvailable).toBe(70000);
    expect(summary.postTankMonthlyYieldSurplus).toBeGreaterThan(900);
  });

  it('12. Emergência Real (<4m = 100/0/0) vs Reajuste de Padrão de Vida (<4m = 65/25/10 com fallback 90/0/10) + média móvel 3M', () => {
    const rolling = calculateRollingEssentialCost([9000, 10000, 11000, 12000]); // últimos 3: 10k, 11k, 12k
    expect(rolling).toBe(11000);

    // Subiu custo essencial de 9.000 para 11.000 (chão subiu de 36k para 44k; saldo atual 40k ficou < 4m sem saque!)
    const expansionHealth = calculateShieldHealth(40000, rolling, 4, 10, false, {
      previousEssentialMonthlyCost: 9000,
      hasUnresolvedFloorBreach: false,
    });
    expect(expansionHealth.isBelowEmergencyFloor).toBe(true);
    expect(expansionHealth.isCostExpansionBelowFloor).toBe(true);
    expect(expansionHealth.phase).toBe('cost_expansion_rebalance');
    expect(expansionHealth.pillarRatios).toEqual({ shield: 0.65, dreams: 0.25, wealth: 0.1 });

    const goalsWithDream = ensureSystemPillarVaults([
      {
        id: 'dream-1',
        title: 'Viagem',
        pillar: 'dreams',
        targetAmount: 30000,
        currentAmount: 5000,
        autoAllocateWeight: 30,
      },
    ]);
    const expansionRoutingWithDream = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals: goalsWithDream,
      shieldHealth: expansionHealth,
    });
    expect(expansionRoutingWithDream.byPillar).toEqual({
      shield: 2600,
      dreams: 1000,
      wealth: 400,
    });

    const expansionRoutingNoDream = calculateSmartMonthlyRouting({
      investableAmount: 4000,
      goals: ensureSystemPillarVaults([]),
      shieldHealth: expansionHealth,
    });
    expect(expansionRoutingNoDream.usedDreamsFallback).toBe(true);
    expect(expansionRoutingNoDream.byPillar).toEqual({
      shield: 3600,
      dreams: 0,
      wealth: 400,
    });

    // Com breach não resolvido (resgate emergencial): trava 100/0/0 mesmo se custo subiu
    const emergencyHealth = calculateShieldHealth(40000, rolling, 4, 10, false, {
      previousEssentialMonthlyCost: 9000,
      hasUnresolvedFloorBreach: true,
    });
    expect(emergencyHealth.isCostExpansionBelowFloor).toBe(false);
    expect(emergencyHealth.effectiveRecoveryMode).toBe(true);
    expect(emergencyHealth.phase).toBe('emergency_floor_building');
    expect(emergencyHealth.pillarRatios).toEqual({ shield: 1, dreams: 0, wealth: 0 });
  });

  it('13. recordPotMarkToMarket por Pote: Pote 1/2 acelera Sonho #1 (>=4m) e Pote 3 retém rendimento próprio sem alterar Principal', () => {
    const goals: Goal[] = [
      {
        id: SYSTEM_SHIELD_VAULT_ID,
        title: 'Escudo',
        pillar: 'shield',
        targetAmount: 100000,
        currentAmount: 60000,
        totalPrincipalContributed: 60000,
        totalYieldEarned: 0,
        autoAllocateWeight: 50,
        isSystemVault: true,
      },
      {
        id: 'dream-1',
        title: 'Residência / Consultório',
        pillar: 'dreams',
        targetAmount: 50000,
        currentAmount: 10000,
        totalPrincipalContributed: 10000,
        totalYieldEarned: 0,
        autoAllocateWeight: 30,
        priorityOrder: 1,
      },
      {
        id: SYSTEM_WEALTH_VAULT_ID,
        title: 'Riqueza',
        pillar: 'wealth',
        targetAmount: 1000000,
        currentAmount: 40000,
        totalPrincipalContributed: 40000,
        totalYieldEarned: 0,
        autoAllocateWeight: 20,
        isSystemVault: true,
      },
    ];
    const health = calculateShieldHealth(60000, 10000, 4, 10);

    // Pote 1 rendeu +600 -> acelera Sonho #1 (Residência / Consultório)
    const mtmShield = recordPotMarkToMarket(
      goals,
      'shield',
      60600,
      health,
      { yieldRoutingStrategy: 'accelerate_dreams' },
      '2026-12-05T12:00:00.000Z'
    );
    expect(mtmShield.deltaYield).toBe(600);
    expect(mtmShield.didAccelerateDream).toBe(true);
    expect(mtmShield.yieldRoutedToDreamId).toBe('dream-1');
    expect(mtmShield.updatedGoals.find((g) => g.id === 'dream-1')?.currentAmount).toBe(10600);
    expect(
      mtmShield.updatedGoals.find((g) => g.id === 'dream-1')?.totalPrincipalContributed
    ).toBe(10000);
    expect(mtmShield.updatedGoals.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID)?.currentAmount).toBe(
      60000
    );

    // Pote 3 rendeu +800 -> fica estritamente dentro do Pote 3 sem desviar para Sonho #1
    const mtmWealth = recordPotMarkToMarket(
      mtmShield.updatedGoals,
      'wealth',
      40800,
      health,
      { yieldRoutingStrategy: 'accelerate_dreams' },
      '2026-12-05T12:05:00.000Z'
    );
    expect(mtmWealth.didAccelerateDream).toBe(false);
    expect(mtmWealth.updatedGoals.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID)?.currentAmount).toBe(
      40800
    );
    expect(
      mtmWealth.updatedGoals.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID)?.totalPrincipalContributed
    ).toBe(40000);
    expect(mtmWealth.updatedGoals.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID)?.totalYieldEarned).toBe(
      800
    );
    expect(mtmWealth.updatedGoals.find((g) => g.id === 'dream-1')?.currentAmount).toBe(10600);
  });

  it('14. calculateInvestmentTimelineETA projeta marcos multifásicos, corrige meta por IPCA e mede meses economizados pelo Acelerador', () => {
    const goals: Goal[] = [
      {
        id: SYSTEM_SHIELD_VAULT_ID,
        title: 'Escudo',
        pillar: 'shield',
        targetAmount: 100000,
        currentAmount: 55000, // Acima do chão 40k, rumo ao teto 100k
        totalPrincipalContributed: 55000,
        autoAllocateWeight: 50,
        isSystemVault: true,
      },
      {
        id: 'dream-ipca',
        title: 'Apartamento',
        pillar: 'dreams',
        targetAmount: 80000,
        currentAmount: 10000,
        totalPrincipalContributed: 10000,
        autoAllocateWeight: 30,
        priorityOrder: 1,
        dreamLiquidityLayer: 'medium_term_fixed',
        adjustForIpca: true,
        annualIpcaRatePct: 4.5,
      },
      {
        id: SYSTEM_WEALTH_VAULT_ID,
        title: 'Independência',
        pillar: 'wealth',
        targetAmount: 1000000,
        currentAmount: 25000,
        totalPrincipalContributed: 25000,
        autoAllocateWeight: 20,
        isSystemVault: true,
      },
    ];
    const health = calculateShieldHealth(55000, 10000, 4, 10);

    const eta = calculateInvestmentTimelineETA({
      goals,
      shieldHealth: health,
      monthlyInvestableAmount: 4000,
      policy: {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'sequential_priority',
        yieldRoutingStrategy: 'accelerate_dreams',
        expectedAnnualNetYieldPct: { shield: 10.5, dreams: 10.5, wealth: 11.5 },
      },
      referenceDateISO: '2026-12-01',
    });

    expect(eta.floor4mEta.isAlreadyReached).toBe(true);
    expect(eta.floor4mEta.monthsRemaining).toBe(0);
    expect(eta.fullTank10mEta.isAlreadyReached).toBe(false);
    expect(eta.fullTank10mEta.monthsRemaining).toBeGreaterThan(0);
    expect(eta.fullTank10mEta.estimatedDateISO).toMatch(/^202\d-\d{2}-\d{2}$/);

    const aptEta = eta.dreamsEta.find((d) => d.goalId === 'dream-ipca')!;
    expect(aptEta.dreamLiquidityLayer).toBe('medium_term_fixed');
    expect(aptEta.monthsRemaining).not.toBeNull();
    expect(aptEta.ipcaAdjustedTargetAmount).toBeGreaterThan(80000);
    expect(aptEta.acceleratedMonthsSaved).toBeGreaterThan(0);
    expect((aptEta.monthsRemainingWithoutAccelerator ?? 999)).toBeGreaterThan(
      aptEta.monthsRemaining!
    );
  });

  it('15. evaluateIOFWithdrawalGuard respeita lotes isentos (>=30d) e alerta IOF regressivo apenas no excesso <30d', () => {
    expect(getRegressiveIofRatePct(1)).toBe(96);
    expect(getRegressiveIofRatePct(15)).toBe(50);
    expect(getRegressiveIofRatePct(29)).toBe(3);
    expect(getRegressiveIofRatePct(30)).toBe(0);

    const contribs: GoalContribution[] = [
      {
        id: 'c-old',
        goalId: SYSTEM_SHIELD_VAULT_ID,
        amount: 20000,
        source: 'mandatory_10_percent',
        date: '2026-10-01', // > 30 dias antes de 2026-12-05
        cycleId: '2026_10',
        contributorUid: 'uid-a',
      },
      {
        id: 'c-recent',
        goalId: SYSTEM_SHIELD_VAULT_ID,
        amount: 5000,
        source: 'cycle_surplus',
        date: '2026-11-25', // 10 dias antes de 2026-12-05 (IOF 66%)
        cycleId: '2026_11',
        contributorUid: 'uid-a',
      },
    ];

    // Saque dentro dos 20.000 isentos: sem IOF
    const freeRes = evaluateIOFWithdrawalGuard(
      contribs,
      [SYSTEM_SHIELD_VAULT_ID],
      15000,
      '2026-12-05',
      25000
    );
    expect(freeRes.iofFreeAvailableNow).toBe(20000);
    expect(freeRes.amountSubjectToIof).toBe(0);
    expect(freeRes.hasIofWarning).toBe(false);
    expect(freeRes.estimatedIofFee).toBe(0);

    // Saque de 22.000 atinge 2.000 do lote de 10 dias -> alerta IOF 66% e data livre em 2026-12-25
    const taxedRes = evaluateIOFWithdrawalGuard(
      contribs,
      [SYSTEM_SHIELD_VAULT_ID],
      22000,
      '2026-12-05',
      25000
    );
    expect(taxedRes.hasIofWarning).toBe(true);
    expect(taxedRes.amountSubjectToIof).toBe(2000);
    expect(taxedRes.estimatedIofRatePct).toBe(66);
    expect(taxedRes.estimatedIofFee).toBeGreaterThan(0);
    expect(taxedRes.nextIofFreeDateISO).toBe('2026-12-25');
    expect(taxedRes.daysUntilNextIofFree).toBe(20);
  });

  it('16. calculateWindfallRoutingOptions compara 3 rotas para aportes extras (13º / Plantão Extra)', () => {
    const goals = ensureSystemPillarVaults([
      {
        id: SYSTEM_SHIELD_VAULT_ID,
        title: 'Escudo',
        pillar: 'shield',
        targetAmount: 100000,
        currentAmount: 50000, // 5m
        totalPrincipalContributed: 50000,
        autoAllocateWeight: 50,
        isSystemVault: true,
      },
      {
        id: 'dream-car',
        title: 'Carro Família',
        pillar: 'dreams',
        targetAmount: 60000,
        currentAmount: 15000,
        totalPrincipalContributed: 15000,
        autoAllocateWeight: 30,
        priorityOrder: 1,
      },
      {
        id: SYSTEM_WEALTH_VAULT_ID,
        title: 'Riqueza',
        pillar: 'wealth',
        targetAmount: 1000000,
        currentAmount: 30000,
        totalPrincipalContributed: 30000,
        autoAllocateWeight: 20,
        isSystemVault: true,
      },
    ]);
    const health = calculateShieldHealth(50000, 10000, 4, 10);

    const options = calculateWindfallRoutingOptions(10000, goals, health, {
      mode: 'auto_shield_phases',
      dreamDistributionMode: 'sequential_priority',
      expectedAnnualNetYieldPct: { shield: 10.5, dreams: 10.5, wealth: 11.5 },
    });

    expect(options).toHaveLength(3);
    const pilot = options.find((o) => o.optionId === 'triphasic_pilot')!;
    const dreamBoost = options.find((o) => o.optionId === 'boost_dream_1')!;
    const wealthMax = options.find((o) => o.optionId === 'wealth_compounding')!;

    expect(pilot.newShieldCoverageMonths).toBeCloseTo(5.5, 2);
    expect(dreamBoost.monthsSavedOnTopDream).toBeGreaterThanOrEqual(
      pilot.monthsSavedOnTopDream
    );
    expect(wealthMax.projected30yWealthValue).toBeGreaterThan(
      pilot.projected30yWealthValue
    );
    expect(wealthMax.allocations[0].amount).toBe(10000);
  });

  it('17. calculateWealthCpfAndRebalanceCompass recomenda aporte no CPF defasado e na classe abaixo do alvo sem vender ativos', () => {
    const wealthGoal: Goal = {
      id: SYSTEM_WEALTH_VAULT_ID,
      title: 'Patrimônio & Liberdade',
      pillar: 'wealth',
      targetAmount: 1000000,
      currentAmount: 100000,
      autoAllocateWeight: 25,
      isSystemVault: true,
      custodyByPartner: {
        'uid-matheus': 72000,
        'uid-parceiro': 28000,
      },
    };

    const compass = calculateWealthCpfAndRebalanceCompass(
      wealthGoal,
      {
        wealthCpfSplitTarget: { partnerAPct: 50, partnerBPct: 50 },
        wealthAssetClasses: [
          { assetClass: 'Tesouro IPCA+', targetPct: 40, currentPct: 48 },
          { assetClass: 'ETFs Globais', targetPct: 35, currentPct: 24 },
          { assetClass: 'Ações & FIIs Brasil', targetPct: 25, currentPct: 28 },
        ],
      },
      {
        partnerAUid: 'uid-matheus',
        partnerBUid: 'uid-parceiro',
        partnerAName: 'Matheus',
        partnerBName: 'Clara',
      }
    );

    expect(compass.partnerACurrentPct).toBe(72);
    expect(compass.partnerBCurrentPct).toBe(28);
    expect(compass.recommendedNextDepositPartnerUid).toBe('uid-parceiro');
    expect(compass.recommendedNextDepositPartnerName).toBe('Clara');
    expect(compass.imbalanceAmount).toBe(22000);
    expect(compass.recommendedNextAssetClass).toBe('ETFs Globais');
    expect(
      compass.assetClassDrift.find((a) => a.assetClass === 'ETFs Globais')?.action
    ).toBe('buy_next');
    expect(
      compass.assetClassDrift.find((a) => a.assetClass === 'Tesouro IPCA+')?.action
    ).toBe('hold');
  });

  it('18. Etapa 12 — phaseRatios configuráveis alteram roteamento e ETA mantendo trava de emergência e preservação de política no auto-disable', () => {
    const goals = ensureSystemPillarVaults([
      {
        id: SYSTEM_SHIELD_VAULT_ID,
        title: 'Escudo D+0',
        pillar: 'shield',
        targetAmount: 100000,
        currentAmount: 50000, // 5 meses (Fase B)
        autoAllocateWeight: 50,
      },
      {
        id: 'dream-auto-1',
        title: 'Apartamento',
        pillar: 'dreams',
        targetAmount: 2000,
        currentAmount: 1500, // Faltam 500
        autoAllocateWeight: 25,
        priorityOrder: 1,
      },
      {
        id: SYSTEM_WEALTH_VAULT_ID,
        title: 'Patrimônio',
        pillar: 'wealth',
        targetAmount: 1000000,
        currentAmount: 10000,
        autoAllocateWeight: 25,
      },
    ]);

    const customRatios = {
      phaseA: { shield: 0.8, dreams: 0.1, wealth: 0.1 },
      phaseB: { shield: 0.4, dreams: 0.4, wealth: 0.2 },
      phaseC: { shield: 0.1, dreams: 0.6, wealth: 0.3 },
    };

    const phaseBHealth = calculateShieldHealth(50000, 10000, 4, 10, false, {
      phaseRatios: customRatios,
    });
    expect(phaseBHealth.pillarRatios).toEqual({ shield: 0.4, dreams: 0.4, wealth: 0.2 });

    const routed = calculateSmartMonthlyRouting({
      investableAmount: 1000,
      goals,
      shieldHealth: phaseBHealth,
      policy: {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'sequential_priority',
        phaseRatios: customRatios,
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    });
    expect(routed.byPillar).toEqual({ shield: 400, dreams: 400, wealth: 200 });

    // Emergência com breach/recovery trava em 100% Escudo mesmo com phaseRatios customizado
    const breachHealth = calculateShieldHealth(20000, 10000, 4, 10, true, {
      hasUnresolvedFloorBreach: true,
      phaseRatios: customRatios,
    });
    const emergencyRouted = calculateSmartMonthlyRouting({
      investableAmount: 1000,
      goals,
      shieldHealth: breachHealth,
      shieldRecoveryMode: true,
      policy: {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'sequential_priority',
        phaseRatios: customRatios,
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    });
    expect(emergencyRouted.appliedMode).toBe('emergency_recovery');
    expect(emergencyRouted.byPillar).toEqual({ shield: 1000, dreams: 0, wealth: 0 });

    // Auto-disable preserva phaseRatios na política sugerida
    const focusCompleted = calculateSmartMonthlyRouting({
      investableAmount: 1000,
      goals,
      shieldHealth: phaseBHealth,
      policy: {
        mode: 'temporary_focus',
        temporaryFocusGoalId: 'dream-auto-1',
        temporaryFocusRatio: 0.75,
        autoDisableFocusOnCompletion: true,
        dreamDistributionMode: 'sequential_priority',
        phaseRatios: customRatios,
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    });
    expect(focusCompleted.temporaryFocusAutoCompleted).toBe(true);
    expect(focusCompleted.suggestedNextPolicy?.phaseRatios).toEqual(customRatios);
  });
});

