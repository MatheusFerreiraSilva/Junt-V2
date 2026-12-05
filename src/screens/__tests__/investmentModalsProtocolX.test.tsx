import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoalsScreen } from '../GoalsScreen';
import {
  calculateInvestmentTimelineETA,
  calculateShieldHealth,
  calculateShieldMetrics,
  calculateSmartMonthlyRouting,
  calculateThreePotsSummary,
  calculateWealthCpfAndRebalanceCompass,
  calculateWindfallRoutingOptions,
  ensureSystemPillarVaults,
  evaluateIOFWithdrawalGuard,
  executeGoalRedemption,
  executeInternalPillarTransfer,
  SYSTEM_SHIELD_VAULT_ID,
  SYSTEM_WEALTH_VAULT_ID,
} from '../../domain/shieldEngine';
import { roundMoney, type WaterfallEvaluationResult } from '../../domain/waterfallEngine';
import type {
  Goal,
  GoalContribution,
  GoalPillar,
  GoalRedemptionDestination,
  HouseholdConfig,
  InvestmentAllocationPolicy,
  WindfallRoutingOption,
} from '../../types/finance';

const mockContextRef = vi.hoisted(() => ({
  current: {} as any,
}));

vi.mock('../../context/FinanceContext', () => ({
  useFinance: () => mockContextRef.current,
}));

function buildReactiveStore(options?: {
  shieldBalance?: number;
  freeCashInAccountNow?: number;
  recentShieldContributionDate?: string;
  oldShieldContributionAmount?: number;
}) {
  const shieldBalance = options?.shieldBalance ?? 36000;
  const freeCashInAccountNow = options?.freeCashInAccountNow ?? 8500;
  const oldShieldContrib = options?.oldShieldContributionAmount ?? 33000;
  const recentContribDate =
    options?.recentShieldContributionDate ??
    new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);

  const householdConfig: HouseholdConfig = {
    memberUids: ['uid-a', 'uid-b'],
    memberTaxIds: [],
    cycleStartDay: 1,
    mandatoryGoalRate: 0.1,
    housingCapRate: 0.3,
    structureCapRate: 0.6,
    installmentCapMin: 0.1,
    installmentCapTarget: 0.15,
    installmentCapMax: 0.2,
    allowanceFloor: 600,
    allowanceCap: 2500,
    shieldFloorMonths: 4,
    shieldTargetMonths: 10,
    monthlyNetYieldRate: 0.0085,
    defaultShiftTaxRate: 0,
    goalAllocationRules: [],
  };

  let goals: Goal[] = [
    {
      id: SYSTEM_SHIELD_VAULT_ID,
      title: 'Escudo de Segurança',
      pillar: 'shield',
      targetAmount: 60000,
      currentAmount: shieldBalance,
      totalPrincipalContributed: shieldBalance,
      totalYieldEarned: 0,
      deadline: null,
      autoAllocateWeight: 50,
      isSystemVault: true,
    },
    {
      id: 'goal_viagem',
      title: 'Viagem Japão',
      pillar: 'dreams',
      targetAmount: 30000,
      currentAmount: 5000,
      totalPrincipalContributed: 5000,
      totalYieldEarned: 0,
      deadline: '2027-10-01',
      autoAllocateWeight: 25,
      priorityOrder: 1,
      dreamLiquidityLayer: 'short_term_d0',
    },
    {
      id: SYSTEM_WEALTH_VAULT_ID,
      title: 'Patrimônio & Liberdade Financeira',
      pillar: 'wealth',
      targetAmount: 500000,
      currentAmount: 20000,
      totalPrincipalContributed: 20000,
      totalYieldEarned: 0,
      deadline: null,
      autoAllocateWeight: 25,
      isSystemVault: true,
      custodyByPartner: { 'uid-a': 10000, 'uid-b': 10000 },
    },
  ];

  let contributions: GoalContribution[] = [
    {
      id: 'c_old_shield',
      goalId: SYSTEM_SHIELD_VAULT_ID,
      amount: oldShieldContrib,
      source: 'mandatory_10_percent',
      contributorUid: 'uid-a',
      date: '2025-01-10',
      cycleId: '2025-01',
    },
    {
      id: 'c_recent_shield',
      goalId: SYSTEM_SHIELD_VAULT_ID,
      amount: Math.max(0, shieldBalance - oldShieldContrib),
      source: 'mandatory_10_percent',
      contributorUid: 'uid-a',
      date: recentContribDate,
      cycleId: '2026-11',
    },
  ];

  let policy: InvestmentAllocationPolicy = {
    mode: 'auto_shield_phases',
    dreamDistributionMode: 'sequential_priority',
    yieldRoutingStrategy: 'accelerate_dreams',
    potMode: 'three_real_pots',
    wealthCpfSplitTarget: { partnerAPct: 50, partnerBPct: 50 },
    wealthAssetClasses: [
      { assetClass: 'Tesouro IPCA+', targetPct: 40, currentPct: 40 },
      { assetClass: 'ETFs Globais / Exterior', targetPct: 35, currentPct: 35 },
      { assetClass: 'Ações & FIIs B3', targetPct: 25, currentPct: 25 },
    ],
    updatedAt: '2026-11-01T00:00:00.000Z',
  };

  let recoveryMode = false;

  const waterfallResult = {
    freeCashInAccountNow,
    liquidity: {
      newNetIncome: 20000,
      previousMonthCarryOver: 0,
      totalAvailableCash: 20000,
      referenceIncome3M: 20000,
      paidShiftsNetTotal: 0,
      scheduledShiftsTotal: 0,
      pendingPaymentShiftsTotal: 0,
      receivableShiftsTotal: 0,
    },
    mandatoryGoal: {
      mandatoryGoalRate: 0.1,
      mandatoryGoalAmount: 2000,
      mandatoryGoalBreakdown: [],
    },
    guards: {
      housing: { total: 3000, ratio: 0.15, capRate: 0.3, capAmount: 6000, status: 'ok' },
      installments: {
        total: 500,
        referenceIncome3M: 20000,
        ratio: 0.025,
        minRate: 0.1,
        targetRate: 0.15,
        maxRate: 0.2,
        minAmount: 2000,
        targetAmount: 3000,
        max20Amount: 4000,
        marginToMax: 3500,
        status: 'ok',
      },
      structure: {
        housingTotal: 3000,
        essentialFixedTotal: 1200,
        cancelableFixedTotal: 350,
        groceriesAmount: 1500,
        routineAmount: 800,
        bufferAmount: 300,
        actualStructureTotal: 7150,
        capRate: 0.6,
        capAmount: 12000,
        ratio: 0.3575,
        savingsBelowCap: 4850,
        status: 'ok',
      },
    },
    allowance: {
      allowancePoolTotal: 2000,
      baseTotal: 1200,
      perPartnerBase: 600,
      pendingWave2ComplementPerPartner: 0,
      releasedTotal: 1200,
      perPartnerAmount: 600,
      wave: 2,
    },
    closingLedgers: {
      closingSurplus: 4000,
    },
  } as unknown as WaterfallEvaluationResult;

  const essentialMonthlyBase = 6000;

  function computeDerived(notify?: () => void) {
    const pillarGoals = ensureSystemPillarVaults(goals, {
      defaultShieldTarget: essentialMonthlyBase * 10,
    });
    const shieldMetrics = calculateShieldMetrics({
      currentShieldBalance:
        pillarGoals.find((g) => g.pillar === 'shield')?.currentAmount ?? 0,
      cycles: [
        {
          housingTotal: 3000,
          essentialFixedTotal: 1200,
          cancelableFixedTotal: 350,
          installmentsTotal: 500,
          groceriesAmount: 500,
          routineAmount: 500,
          bufferAmount: 300,
        },
      ],
      shieldFloorMonths: 4,
      shieldTargetMonths: 10,
      monthlyNetYieldRate: 0.0085,
    });
    const shieldBal =
      pillarGoals.find((g) => g.pillar === 'shield')?.currentAmount ?? 0;
    const shieldHealth = calculateShieldHealth(
      shieldBal,
      essentialMonthlyBase,
      4,
      10,
      recoveryMode
    );
    const smartMonthlyRouting = calculateSmartMonthlyRouting({
      investableAmount: 2000,
      goals: pillarGoals,
      shieldHealth,
      policy,
      shieldRecoveryMode: recoveryMode,
    });
    const threePotsSummary = calculateThreePotsSummary(
      pillarGoals,
      shieldHealth,
      policy
    );
    const investmentTimelineETA = calculateInvestmentTimelineETA({
      goals: pillarGoals,
      shieldHealth,
      monthlyInvestableAmount: 2000,
      policy,
    });
    const wealthCompass = calculateWealthCpfAndRebalanceCompass(
      pillarGoals.filter((g) => g.pillar === 'wealth'),
      policy,
      {
        partnerAUid: 'uid-a',
        partnerBUid: 'uid-b',
        partnerAName: 'Ana',
        partnerBName: 'Bruno',
      }
    );

    mockContextRef.current = {
      state: {
        appMode: 'casal',
        currentMonth: '2026-11',
        profile: {
          partner1Name: 'Ana',
          partner2Name: 'Bruno',
          partner1Income: 10000,
          partner2Income: 10000,
          emergencyReserveMonthsTarget: 10,
        },
        financialOperations: [],
      },
      currentUser: { uid: 'uid-a', displayName: 'Ana' },
      coupleAccount: {
        id: 'hh_test',
        partner1Uid: 'uid-a',
        partner2Uid: 'uid-b',
        partner2Name: 'Bruno',
      },
      householdConfig: {
        ...householdConfig,
        investmentPolicy: policy,
        shieldRecoveryMode: recoveryMode,
      },
      v23Goals: pillarGoals,
      v23GoalContributions: contributions,
      shieldMetrics,
      waterfallResult,
      activeBudgetCycle: {
        id: '2026-11',
        cycleId: '2026-11',
        cancelableFixedTotal: 350,
        surplusRouting: 'carry_over',
      },
      investmentPolicy: policy,
      shieldRecoveryMode: recoveryMode,
      shieldHealth,
      smartMonthlyRouting,
      threePotsSummary,
      investmentTimelineETA,
      wealthCompass,
      rollingEssentialCost: essentialMonthlyBase,
      setCurrentMonth: vi.fn(),
      createV23Goal: vi.fn(async (input: Omit<Goal, 'id'>) => {
        const created: Goal = {
          id: `goal_${Date.now()}_${goals.length}`,
          ...input,
          totalPrincipalContributed: input.currentAmount,
          totalYieldEarned: 0,
        };
        goals = [...goals, created];
        computeDerived(notify);
        notify?.();
        return created;
      }),
      updateV23Goal: vi.fn(async (id: string, patch: Partial<Goal>) => {
        goals = goals.map((g) => (g.id === id ? { ...g, ...patch } : g));
        computeDerived(notify);
        notify?.();
      }),
      deleteV23Goal: vi.fn(async (id: string) => {
        goals = goals.filter((g) => g.id !== id);
        if (policy.temporaryFocusGoalId === id) {
          policy = {
            ...policy,
            mode: 'auto_shield_phases',
            temporaryFocusGoalId: null,
            temporaryFocusRatio: null,
            temporaryFocusReason: null,
          };
        }
        computeDerived(notify);
        notify?.();
      }),
      contributeToV23Goal: vi.fn(async (goalId: string, amount: number) => {
        goals = goals.map((g) =>
          g.id === goalId
            ? {
                ...g,
                currentAmount: roundMoney(g.currentAmount + amount),
                totalPrincipalContributed: roundMoney(
                  (g.totalPrincipalContributed ?? g.currentAmount) + amount
                ),
              }
            : g
        );
        contributions = [
          {
            id: `c_${Date.now()}`,
            goalId,
            amount,
            source: 'mandatory_10_percent',
            contributorUid: 'uid-a',
            date: new Date().toISOString().slice(0, 10),
            cycleId: '2026-11',
          },
          ...contributions,
        ];
        computeDerived(notify);
        notify?.();
      }),
      updateV23GoalContribution: vi.fn().mockResolvedValue(undefined),
      deleteV23GoalContribution: vi.fn().mockResolvedValue(undefined),
      withdrawFromV23Goal: vi.fn().mockResolvedValue(undefined),
      updatePotMarketBalance: vi.fn(),
      activateTemporaryFocus: vi.fn(async (goalId: string, ratio = 0.75, reason?: string) => {
        policy = {
          ...policy,
          mode: 'temporary_focus',
          temporaryFocusGoalId: goalId,
          temporaryFocusRatio: ratio,
          temporaryFocusReason: reason ?? null,
        };
        computeDerived(notify);
        notify?.();
      }),
      clearTemporaryFocus: vi.fn(async () => {
        policy = {
          ...policy,
          mode: 'auto_shield_phases',
          temporaryFocusGoalId: null,
          temporaryFocusRatio: null,
          temporaryFocusReason: null,
        };
        computeDerived(notify);
        notify?.();
      }),
      updateInvestmentPolicy: vi.fn(async (patch: Partial<InvestmentAllocationPolicy>) => {
        policy = { ...policy, ...patch };
        computeDerived(notify);
        notify?.();
      }),
      previewWithdrawalIOF: vi.fn((potType: GoalPillar, amount: number) => {
        const ids = goals.filter((g) => g.pillar === potType && g.id).map((g) => g.id!);
        const potBal =
          potType === 'shield'
            ? threePotsSummary.shieldPot.marketBalance
            : potType === 'dreams'
            ? threePotsSummary.dreamsPot.marketBalance
            : threePotsSummary.wealthPot.marketBalance;
        return evaluateIOFWithdrawalGuard(
          contributions,
          ids,
          amount,
          new Date().toISOString().slice(0, 10),
          potBal
        );
      }),
      redeemFromGoal: vi.fn(
        async (params: {
          goalId: string;
          amount: number;
          reason: string;
          destination?: GoalRedemptionDestination;
          confirmedEmergency?: boolean;
        }) => {
          const target = goals.find((g) => g.id === params.goalId)!;
          const res = executeGoalRedemption({
            goal: target,
            amount: params.amount,
            reason: params.reason,
            destination: params.destination,
            shieldMetrics: shieldHealth,
            confirmedEmergency: params.confirmedEmergency,
            redeemedByUid: 'uid-a',
            date: new Date().toISOString().slice(0, 10),
            cycleId: '2026-11',
          });
          goals = goals.map((g) => (g.id === params.goalId ? res.updatedGoal : g));
          if (res.triggerShieldRecoveryMode) {
            recoveryMode = true;
            policy = {
              ...policy,
              mode: 'emergency_recovery',
              temporaryFocusGoalId: null,
              temporaryFocusRatio: null,
            };
          }
          computeDerived(notify);
          notify?.();
          return res;
        }
      ),
      transferBetweenPillars: vi.fn(
        async (params: {
          fromGoalId: string;
          toGoalId: string;
          amount: number;
          reason?: string;
          confirmedBelowFloor?: boolean;
        }) => {
          const fromGoal = goals.find((g) => g.id === params.fromGoalId)!;
          const toGoal = goals.find((g) => g.id === params.toGoalId)!;
          const res = executeInternalPillarTransfer({
            fromGoal,
            toGoal,
            amount: params.amount,
            reason: params.reason,
            transferredByUid: 'uid-a',
            date: new Date().toISOString().slice(0, 10),
            cycleId: '2026-11',
            shieldMetrics: shieldHealth,
            confirmedBelowFloor: params.confirmedBelowFloor,
          });
          goals = goals.map((g) => {
            if (g.id === params.fromGoalId) return res.updatedFromGoal;
            if (g.id === params.toGoalId) return res.updatedToGoal;
            return g;
          });
          computeDerived(notify);
          notify?.();
          return res;
        }
      ),
      getWindfallOptions: vi.fn((amount: number) =>
        calculateWindfallRoutingOptions(amount, goals, shieldHealth, policy)
      ),
      executeWindfallRouting: vi.fn(async (option: WindfallRoutingOption) => {
        const deltaMap = new Map<string, number>();
        for (const a of option.allocations) {
          deltaMap.set(a.goalId, roundMoney((deltaMap.get(a.goalId) ?? 0) + a.amount));
        }
        goals = goals.map((g) => {
          const added = deltaMap.get(g.id || '') ?? 0;
          if (added <= 0) return g;
          return {
            ...g,
            currentAmount: roundMoney(g.currentAmount + added),
            totalPrincipalContributed: roundMoney(
              (g.totalPrincipalContributed ?? g.currentAmount) + added
            ),
          };
        });
        computeDerived(notify);
        notify?.();
      }),
    };
  }

  return {
    init(notify: () => void) {
      computeDerived(notify);
    },
    getWaterfallFreeCash: () => waterfallResult.freeCashInAccountNow,
    getPolicy: () => policy,
  };
}

describe('GoalsScreen Protocolo X Parte 2 — Modais Operacionais', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockContextRef.current = {};
  });

  afterEach(() => {
    cleanup();
  });

  it('cria sonho com correção IPCA e ativa Modo Foco Temporário no Pote 2', async () => {
    const store = buildReactiveStore({ shieldBalance: 36000 });
    function Wrapper() {
      const [, setTick] = useState(0);
      if (!mockContextRef.current.v23Goals) {
        store.init(() => setTick((t) => t + 1));
      }
      return <GoalsScreen />;
    }

    render(<Wrapper />);

    // Open Novo Sonho modal
    fireEvent.click(screen.getAllByRole('button', { name: /Novo Sonho/i })[0]);
    const dialog = screen.getByRole('dialog', { name: /Novo Sonho na Fila/i });

    fireEvent.change(within(dialog).getByLabelText(/Nome do Sonho \/ Bem/i), {
      target: { value: 'Casa de Praia' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Meta Alvo Hoje/i), {
      target: { value: '80000' },
    });
    fireEvent.click(
      within(dialog).getByLabelText(/Corrigir alvo pela inflação estimada \(IPCA\)/i)
    );
    fireEvent.click(
      within(dialog).getByLabelText(/Ativar Modo Foco Temporário neste Sonho/i)
    );

    fireEvent.click(within(dialog).getByRole('button', { name: /Criar Sonho/i }));

    await waitFor(() => {
      const dreamsPot = screen.getByTestId('pot-card-dreams');
      expect(within(dreamsPot).getByText(/Casa de Praia/)).toBeInTheDocument();
      expect(within(dreamsPot).getByText(/IPCA \(\+4,5%\)/i)).toBeInTheDocument();
      expect(screen.getByTestId('dream-active-focus-badge')).toHaveTextContent(/Modo Foco Ativo/i);
      expect(store.getPolicy().mode).toBe('temporary_focus');
    });
  });

  it('exibe Radar Anti-IOF ao vivo no resgate de gordura e ativa Modo Recuperação 100% Escudo na emergência <4m', async () => {
    const store = buildReactiveStore({
      shieldBalance: 36000,
      oldShieldContributionAmount: 2000,
    });
    function Wrapper() {
      const [, setTick] = useState(0);
      if (!mockContextRef.current.v23Goals) {
        store.init(() => setTick((t) => t + 1));
      }
      return <GoalsScreen />;
    }

    render(<Wrapper />);

    // 1. Fat withdrawal triggering Anti-IOF alert (2000 IOF-free, 34000 recent => withdrawing 5000 hits 3000 under 30d)
    fireEvent.click(screen.getByRole('button', { name: /Resgatar Gordura$/i }));
    const fatDialog = screen.getByRole('dialog', { name: /Resgatar Gordura Sem Dor/i });
    fireEvent.change(within(fatDialog).getByLabelText(/Valor do Resgate/i), {
      target: { value: '5000' },
    });

    await waitFor(() => {
      expect(within(fatDialog).getByTestId('redemption-iof-radar')).toHaveTextContent(
        /Alerta Escudo Anti-IOF/i
      );
      expect(within(fatDialog).getByTestId('redemption-iof-radar')).toHaveTextContent(
        /Isenção de IOF em/i
      );
    });
    fireEvent.click(within(fatDialog).getByRole('button', { name: /Cancelar/i }));

    // 2. Emergency (<4m) breaching 24k floor: 36k - 15k = 21k (<24k)
    fireEvent.click(screen.getByRole('button', { name: /Emergência \(<4m\)/i }));
    const emDialog = screen.getByRole('dialog', { name: /Resgate de Emergência/i });
    fireEvent.change(within(emDialog).getByLabelText(/Valor do Resgate/i), {
      target: { value: '15000' },
    });

    const confirmCb = await within(emDialog).findByRole('checkbox');
    fireEvent.click(confirmCb);
    fireEvent.click(within(emDialog).getByRole('button', { name: /Confirmar Resgate/i }));

    await waitFor(() => {
      expect(screen.getByTestId('pot-balance-shield')).toHaveTextContent(/21\.000,00/);
      expect(screen.getByText(/Modo Recuperação de Emergência/i)).toBeInTheDocument();
      expect(store.getPolicy().mode).toBe('emergency_recovery');
    });
  });

  it('remaneja saldo entre potes mantendo waterfallResult.liquidity.freeCashInAccountNow inalterado', async () => {
    const store = buildReactiveStore({
      shieldBalance: 36000,
      freeCashInAccountNow: 9250,
    });
    function Wrapper() {
      const [, setTick] = useState(0);
      if (!mockContextRef.current.v23Goals) {
        store.init(() => setTick((t) => t + 1));
      }
      return <GoalsScreen />;
    }

    render(<Wrapper />);
    const freeCashBefore = store.getWaterfallFreeCash();

    fireEvent.click(screen.getByRole('button', { name: /Remanejar Entre Potes/i }));
    const dialog = screen.getByRole('dialog', { name: /Remanejar Entre Potes/i });

    fireEvent.change(within(dialog).getByLabelText(/Cofre de Destino/i), {
      target: { value: 'goal_viagem' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Valor a Remanejar/i), {
      target: { value: '2000' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Confirmar Remanejamento/i }));

    await waitFor(() => {
      expect(screen.getByTestId('pot-balance-shield')).toHaveTextContent(/34\.000,00/);
      expect(screen.getByTestId('pot-balance-dreams')).toHaveTextContent(/7\.000,00/);
    });

    expect(store.getWaterfallFreeCash()).toBe(freeCashBefore);
    expect(store.getWaterfallFreeCash()).toBe(9250);
  });

  it('executa Roteador de Boladas em 1 clique e atualiza saldo dos potes imediatamente', async () => {
    const store = buildReactiveStore({ shieldBalance: 36000 });
    function Wrapper() {
      const [, setTick] = useState(0);
      if (!mockContextRef.current.v23Goals) {
        store.init(() => setTick((t) => t + 1));
      }
      return <GoalsScreen />;
    }

    render(<Wrapper />);

    fireEvent.click(screen.getByRole('button', { name: /Roteador de Boladas/i }));
    const dialog = screen.getByRole('dialog', { name: /Compare 3 Rotas/i });

    // Select 100% Wealth compounding option on prefilled 4000 cycle surplus
    fireEvent.click(within(dialog).getByTestId('windfall-option-wealth_compounding'));
    fireEvent.click(within(dialog).getByRole('button', { name: /Executar Roteamento/i }));

    await waitFor(() => {
      // Wealth pot moves from 20.000 -> 24.000
      expect(screen.getByTestId('pot-balance-wealth')).toHaveTextContent(/24\.000,00/);
    });
  });

  it('atualiza Bússola CPF & Classes do Pote 3 e reflete recomendação sem venda', async () => {
    const store = buildReactiveStore({ shieldBalance: 36000 });
    function Wrapper() {
      const [, setTick] = useState(0);
      if (!mockContextRef.current.v23Goals) {
        store.init(() => setTick((t) => t + 1));
      }
      return <GoalsScreen />;
    }

    render(<Wrapper />);

    fireEvent.click(screen.getByRole('button', { name: /Bússola CPF & Classes/i }));
    const dialog = screen.getByRole('dialog', { name: /Equilíbrio 50\/50 por CPF/i });

    // Ana has 15.000 and Bruno has 5.000 -> Bruno should be recommended next!
    fireEvent.change(within(dialog).getByLabelText(/Saldo CPF Ana/i), {
      target: { value: '15000' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Saldo CPF Bruno/i), {
      target: { value: '5000' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Atual percentual ETFs Globais/i), {
      target: { value: '20' },
    });

    expect(within(dialog).getByTestId('wealth-compass-live-preview')).toHaveTextContent(
      /Bruno/
    );
    expect(within(dialog).getByTestId('wealth-compass-live-preview')).toHaveTextContent(
      /ETFs Globais/
    );

    fireEvent.click(within(dialog).getByRole('button', { name: /Salvar Bússola/i }));

    await waitFor(() => {
      expect(screen.getByTestId('wealth-compass-next-partner')).toHaveTextContent('Bruno');
      expect(screen.getByTestId('wealth-compass-next-class')).toHaveTextContent(
        /ETFs Globais/
      );
    });
  });
});
