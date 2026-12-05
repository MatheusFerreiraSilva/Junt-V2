import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GoalsScreen } from '../GoalsScreen';
import {
  calculateInvestmentTimelineETA,
  calculateShieldHealth,
  calculateShieldMetrics,
  calculateSmartMonthlyRouting,
  calculateThreePotsSummary,
  calculateWealthCpfAndRebalanceCompass,
  ensureSystemPillarVaults,
  recordPotMarkToMarket,
  routeMonthlyInvestments,
} from '../../domain/shieldEngine';
import type { WaterfallEvaluationResult } from '../../domain/waterfallEngine';
import type { Goal, GoalPillar, HouseholdConfig, InvestmentAllocationPolicy } from '../../types/finance';

const mockActions = vi.hoisted(() => ({
  createV23Goal: vi.fn(),
  updateV23Goal: vi.fn().mockResolvedValue(undefined),
  deleteV23Goal: vi.fn().mockResolvedValue(undefined),
  contributeToV23Goal: vi.fn().mockResolvedValue(undefined),
  updateV23GoalContribution: vi.fn().mockResolvedValue(undefined),
  deleteV23GoalContribution: vi.fn().mockResolvedValue(undefined),
  withdrawFromV23Goal: vi.fn().mockResolvedValue(undefined),
  updatePotMarketBalance: vi.fn(),
  transferBetweenPillars: vi.fn().mockResolvedValue(undefined),
  setCurrentMonth: vi.fn(),
}));

const mockState = vi.hoisted(() => ({
  current: {} as any,
}));

vi.mock('../../context/FinanceContext', () => ({
  useFinance: () => mockState.current,
}));

function buildBaseScenario(
  shieldBalance: number,
  options?: { shieldPrincipal?: number; skipLegacyOverrides?: boolean }
) {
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

  const shieldPrincipal = options?.shieldPrincipal ?? shieldBalance;
  const goals: Goal[] = [
    {
      id: 'goal_escudo_principal',
      title: 'Escudo do Casal (Reserva)',
      pillar: 'shield',
      targetAmount: 60000,
      currentAmount: shieldBalance,
      totalPrincipalContributed: shieldPrincipal,
      totalYieldEarned: shieldBalance - shieldPrincipal,
      deadline: null,
      autoAllocateWeight: 50,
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
    },
    {
      id: 'goal_liberdade',
      title: 'Liberdade Financeira',
      pillar: 'wealth',
      targetAmount: 500000,
      currentAmount: 15000,
      totalPrincipalContributed: 15000,
      totalYieldEarned: 0,
      deadline: null,
      autoAllocateWeight: 25,
    },
  ];

  const shieldMetrics = calculateShieldMetrics({
    currentShieldBalance: shieldBalance,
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

  const investmentRouting = routeMonthlyInvestments({
    goals,
    shieldMetrics,
    mandatoryGoalAmount: 2000,
  });

  const waterfallResult: WaterfallEvaluationResult = {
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
      mandatoryGoalBreakdown: investmentRouting.goalAllocations.map((g) => ({
        goalId: g.goalId,
        title: g.title,
        amount: g.amount,
      })),
    },
    guards: {
      housing: {
        total: 3000,
        ratio: 0.15,
        capRate: 0.3,
        capAmount: 6000,
        status: 'ok',
      },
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
        ratio: 7150 / 20000,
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
      closingSurplus: 8850,
      walletA: {
        closingBalance: 600,
        walletRecord: {
          id: 'uid-a_2026-11',
          uid: 'uid-a',
          cycleId: '2026-11',
          rolloverFromPrevious: 0,
          monthlyAllocation: 600,
          boostsNet: 0,
          soloSpent: 0,
          jointAllowanceShareSpent: 0,
          sweptToSharedGoals: 0,
          closingBalance: 600,
        },
      },
      walletB: {
        closingBalance: 600,
        walletRecord: {
          id: 'uid-b_2026-11',
          uid: 'uid-b',
          cycleId: '2026-11',
          rolloverFromPrevious: 0,
          monthlyAllocation: 600,
          boostsNet: 0,
          soloSpent: 0,
          jointAllowanceShareSpent: 0,
          sweptToSharedGoals: 0,
          closingBalance: 600,
        },
      },
    },
  } as unknown as WaterfallEvaluationResult;

  const policy: InvestmentAllocationPolicy = {
    mode: 'auto_shield_phases',
    dreamDistributionMode: 'sequential_priority',
    yieldRoutingStrategy: 'accelerate_dreams',
    potMode: 'three_real_pots',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };
  const pillarGoals = ensureSystemPillarVaults(goals, {
    defaultShieldTarget: shieldMetrics.shieldTargetAmount,
  });
  const shieldHealth = calculateShieldHealth(
    shieldBalance,
    shieldMetrics.essentialMonthlyBase,
    householdConfig.shieldFloorMonths,
    householdConfig.shieldTargetMonths,
    false
  );
  const smartMonthlyRouting = calculateSmartMonthlyRouting({
    investableAmount: 2000,
    goals: pillarGoals,
    shieldHealth,
    policy,
  });
  const threePotsSummary = calculateThreePotsSummary(pillarGoals, shieldHealth, policy);
  const investmentTimelineETA = calculateInvestmentTimelineETA({
    goals: pillarGoals,
    shieldHealth,
    monthlyInvestableAmount: 2000,
    policy,
  });
  const wealthCompass = calculateWealthCpfAndRebalanceCompass(
    pillarGoals.filter((g) => g.pillar === 'wealth'),
    policy,
    { partnerAName: 'Ana', partnerBName: 'Bruno' }
  );

  return {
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
    v23Goals: goals,
    v23GoalContributions: [
      {
        id: 'contrib-1',
        goalId: 'goal_escudo_principal',
        amount: 1000,
        source: 'mandatory_10_percent',
        contributorUid: 'uid-a',
        date: '2026-11-05',
        cycleId: '2026-11',
      },
    ],
    shieldMetrics,
    investmentRouting,
    waterfallResult,
    householdConfig,
    activeBudgetCycle: {
      id: '2026-11',
      cycleId: '2026-11',
      cancelableFixedTotal: 350,
      surplusRouting: 'carry_over',
    },
    myAllowanceWallet: {
      sweptToSharedGoals: 0,
      closingBalance: 600,
    },
    investmentPolicy: policy,
    shieldRecoveryMode: false,
    shieldHealth,
    smartMonthlyRouting,
    threePotsSummary,
    investmentTimelineETA,
    wealthCompass,
    rollingEssentialCost: shieldMetrics.essentialMonthlyBase,
    ...mockActions,
  };
}

describe('GoalsScreen Protocolo X / C.1 & Simulador Posso Comprar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockActions.createV23Goal.mockImplementation(async (input: any) => ({
      id: 'goal_created_sim',
      ...input,
    }));
  });

  afterEach(() => {
    cleanup();
  });

  it('exibe novo header, Banner da fase 4m–10m com ETA, Tanque do Escudo, 3 Potes Reais e exclusão dos Fixos Canceláveis', () => {
    mockState.current = buildBaseScenario(36000);
    render(<GoalsScreen />);

    expect(screen.getByText('Investimentos & Patrimônio')).toBeInTheDocument();
    expect(screen.getByText(/Fase de Crescimento \(4m–10m\)/i)).toBeInTheDocument();
    expect(screen.getByTestId('pain-free-liquidity-value')).toHaveTextContent(/R\$\s*12\.000/);
    expect(screen.getByTestId('shield-usable-fat')).toHaveTextContent(/R\$\s*12\.000/);
    expect(screen.getByText(/Chão Intocável \(4m\):/i)).toBeInTheDocument();
    expect(screen.getByText(/Tanque Cheio \(10m\):/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*350.*de Fixos Canceláveis/i)).toBeInTheDocument();
    expect(screen.getByTestId('pot-card-shield')).toBeInTheDocument();
    expect(screen.getByTestId('pot-card-dreams')).toBeInTheDocument();
    expect(screen.getByTestId('pot-card-wealth')).toBeInTheDocument();
    expect(screen.getByText(/Acelerador de Juros Ativo/i)).toBeInTheDocument();
    expect(screen.queryByTestId('shield-full-tank-banner')).not.toBeInTheDocument();
  });

  it('alterna as 3 abas interativas do painel de gráficos (Bolso vs. Juros, Distribuição 3 Potes e Curva 10–50 Anos)', () => {
    mockState.current = buildBaseScenario(36000);
    render(<GoalsScreen />);

    // Tab 1 active by default
    expect(screen.getByText('Do Nosso Bolso (Principal)')).toBeInTheDocument();

    // Tab 2: Distribuição 3 Potes (shows DonutChart "Ativos Guardados")
    fireEvent.click(screen.getByRole('tab', { name: /Distribuição 3 Potes/i }));
    expect(
      screen.getByText(/Distribuição Atual vs\. Alvo de Aporte da Fase Ativa/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Ativos Guardados')).toBeInTheDocument();

    // Tab 3: Curva 10-50 Anos
    fireEvent.click(screen.getByRole('tab', { name: /Curva 10–50 Anos/i }));
    expect(screen.getByText('50 Anos')).toBeInTheDocument();
    expect(screen.getByLabelText(/Rentabilidade Real Anual/i)).toBeInTheDocument();
  });

  it('permite atualizar Saldo Real no Modal MTM por Pote (700 -> 706 = +R$ 6,00 de juros sem alterar Do Nosso Bolso)', async () => {
    const scenario = buildBaseScenario(700, { shieldPrincipal: 700 });
    // Force proportional routing on a <4m shield so yield stays inside Pote 1
    mockState.current = scenario;

    function ReactiveWrapper() {
      const [, setTick] = useState(0);
      mockState.current.updatePotMarketBalance = async (potType: GoalPillar, newBal: number) => {
        const res = recordPotMarkToMarket(
          ensureSystemPillarVaults(mockState.current.v23Goals, {
            defaultShieldTarget: mockState.current.shieldMetrics.shieldTargetAmount,
          }),
          potType,
          newBal,
          mockState.current.shieldHealth,
          mockState.current.investmentPolicy
        );
        mockState.current = {
          ...mockState.current,
          v23Goals: res.updatedGoals,
          threePotsSummary: res.threePotsSummary,
        };
        setTick((t) => t + 1);
        return res;
      };
      return <GoalsScreen />;
    }

    render(<ReactiveWrapper />);

    expect(screen.getByTestId('pot-principal-shield')).toHaveTextContent(/700,00/);
    expect(screen.getByTestId('pot-yield-shield')).toHaveTextContent(/\+R\$\s*0,00/);

    fireEvent.click(screen.getByTestId('mtm-btn-shield'));
    const input = screen.getByLabelText(/Saldo Líquido para Resgate Hoje/i);
    fireEvent.change(input, { target: { value: '706' } });
    expect(screen.getByTestId('mtm-preview-total-yield')).toHaveTextContent(/\+R\$\s*6,00/);

    fireEvent.click(screen.getByRole('button', { name: /Salvar Saldo Real/i }));

    await waitFor(() => {
      expect(screen.getByTestId('pot-balance-shield')).toHaveTextContent(/706,00/);
      expect(screen.getByTestId('pot-principal-shield')).toHaveTextContent(/700,00/);
      expect(screen.getByTestId('pot-yield-shield')).toHaveTextContent(/\+R\$\s*6,00/);
    });
  });

  it('celebra Tanque Cheio (10m) e redireciona 100% dos 10% obrigatórios para Sonhos e Patrimônio', () => {
    mockState.current = buildBaseScenario(65000);
    render(<GoalsScreen />);

    expect(screen.getByTestId('shield-full-tank-banner')).toBeInTheDocument();
    expect(screen.getByText(/Tanque Cheio de 10 meses concluído!/i)).toBeInTheDocument();

    const { investmentRouting } = mockState.current;
    const shieldAlloc = investmentRouting.goalAllocations.find(
      (g: any) => g.goalId === 'goal_escudo_principal'
    );
    const dreamsAlloc = investmentRouting.goalAllocations.find(
      (g: any) => g.goalId === 'goal_viagem'
    );
    const wealthAlloc = investmentRouting.goalAllocations.find(
      (g: any) => g.goalId === 'goal_liberdade'
    );

    expect(shieldAlloc?.amount ?? 0).toBe(0);
    expect(dreamsAlloc?.amount).toBe(1000);
    expect(wealthAlloc?.amount).toBe(1000);
  });

  it('valida vereditos Verde, Amarelo e Vermelho com correção matemática e cria Meta no Pilar Sonhos em 1 clique', async () => {
    mockState.current = buildBaseScenario(36000);
    render(<GoalsScreen />);

    fireEvent.click(screen.getByRole('button', { name: /Posso Comprar\?/i }));
    expect(
      screen.getByRole('dialog', { name: /Simulador Patrimonial/i })
    ).toBeInTheDocument();

    // 1. VERDE: Grande Viagem dentro da Gordura (R$ 10.000 <= R$ 12.000)
    fireEvent.click(screen.getByRole('button', { name: /Grande Viagem/i }));
    fireEvent.change(screen.getByLabelText(/Valor Total/i), { target: { value: '10000' } });
    fireEvent.change(screen.getByLabelText(/Entrada Planejada/i), { target: { value: '10000' } });
    expect(screen.getByTestId('big-purchase-verdict')).toHaveTextContent(/Compra Segura Hoje/i);

    // 2. AMARELO: Carro com entrada (18k) acima da Gordura (12k), mas parcelas folgadas
    fireEvent.click(screen.getByRole('button', { name: /Carro/i }));
    fireEvent.change(screen.getByLabelText(/Valor Total/i), { target: { value: '50000' } });
    fireEvent.change(screen.getByLabelText(/Entrada Planejada/i), { target: { value: '18000' } });
    fireEvent.change(screen.getByLabelText(/Prazo \(meses\)/i), { target: { value: '48' } });
    fireEvent.change(screen.getByLabelText(/Juros \(% a\.m\.\)/i), { target: { value: '1.0' } });
    fireEvent.change(screen.getByLabelText(/Custos Invisíveis/i), { target: { value: '600' } });
    expect(screen.getByTestId('big-purchase-verdict')).toHaveTextContent(/Viável em \d+ m[eê]s/i);

    // 3. VERMELHO: Apartamento estourando teto de 30% de moradia + recomendação matemática
    fireEvent.click(screen.getByRole('button', { name: /Apartamento/i }));
    fireEvent.change(screen.getByLabelText(/Valor Total/i), { target: { value: '1200000' } });
    fireEvent.change(screen.getByLabelText(/Entrada Planejada/i), { target: { value: '100000' } });
    fireEvent.change(screen.getByLabelText(/Prazo \(meses\)/i), { target: { value: '360' } });
    fireEvent.change(screen.getByLabelText(/Juros \(% a\.m\.\)/i), { target: { value: '1.0' } });
    fireEvent.change(screen.getByLabelText(/Condomínio \+ IPTU Mensal/i), { target: { value: '2500' } });

    const rentSwitch = screen.getByRole('switch');
    if (rentSwitch.getAttribute('aria-checked') === 'true') {
      fireEvent.click(rentSwitch);
    }

    expect(screen.getByTestId('big-purchase-verdict')).toHaveTextContent(/Compromete o Orçamento/i);
    expect(screen.getByText(/Para ficar Verde hoje, aumente a entrada em/i)).toBeInTheDocument();

    // 4. Conversão em 1 clique para Pilar Sonhos
    fireEvent.click(screen.getByRole('button', { name: /Transformar em Meta no Pilar Sonhos/i }));
    await waitFor(() => {
      expect(mockActions.createV23Goal).toHaveBeenCalledWith(
        expect.objectContaining({
          pillar: 'dreams',
          targetAmount: 100000,
        })
      );
    });
  });

  it('permite editar e excluir um aporte no Extrato Unificado de Aportes', async () => {
    mockState.current = buildBaseScenario(36000);
    render(<GoalsScreen />);

    // Editar aporte
    fireEvent.click(screen.getByRole('button', { name: /Editar aporte de Escudo do Casal/i }));
    const editDialog = screen.getByRole('dialog', { name: /Editar Aporte/i });
    expect(editDialog).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Valor \(R\$\)/i), { target: { value: '1500' } });
    fireEvent.change(screen.getByLabelText(/Origem do Aporte/i), {
      target: { value: 'cycle_surplus' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Aporte/i }));

    await waitFor(() => {
      expect(mockActions.updateV23GoalContribution).toHaveBeenCalledWith('contrib-1', {
        goalId: 'goal_escudo_principal',
        amount: 1500,
        source: 'cycle_surplus',
        date: '2026-11-05',
      });
    });

    // Excluir aporte com confirmação inline
    fireEvent.click(screen.getByRole('button', { name: /Excluir aporte de Escudo do Casal/i }));
    expect(screen.getByText(/Excluir aporte e estornar/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirmar exclusão/i }));

    await waitFor(() => {
      expect(mockActions.deleteV23GoalContribution).toHaveBeenCalledWith('contrib-1');
    });
  });
});
