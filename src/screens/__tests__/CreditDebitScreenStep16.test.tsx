import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdvanceInstallmentModal } from '../../components/AdvanceInstallmentModal';
import {
  buildInvoiceTripartiteBreakdown,
  computeConservativeBaseIncome,
  evaluateInstallmentCommitment,
  summarizeBillReserveVault,
} from '../../domain/creditDebitEngine';
import {
  BillReserveVaultEntry,
  CreditCardConfig,
  InstallmentPlan,
  InstallmentPurchase,
  MedicalShiftRecord,
  ViewLens,
} from '../../types/finance';
import { InstallmentsScreen } from '../InstallmentsScreen';

const mockActions = vi.hoisted(() => ({
  addCascadeTransaction: vi.fn().mockResolvedValue(undefined),
  createProgrammedPurchase: vi.fn().mockResolvedValue({
    id: 'env-new-1',
    title: 'Envelope Pote 2A',
    targetAmount: 3600,
    currentAmount: 0,
    monthlyRequiredContribution: 1200,
    category: 'outro',
    status: 'saving',
    createdAt: '2026-11-10T10:00:00Z',
  }),
  recordInstallmentPayment: vi.fn(),
  reverseInstallmentPayment: vi.fn(),
  deleteInstallment: vi.fn(),
  advanceInstallmentPayment: vi.fn(),
}));

const mockStore = vi.hoisted(() => ({
  value: {} as any,
}));

vi.mock('../../context/FinanceContext', () => ({
  CATEGORIES_BASE: {
    moradia: { key: 'moradia', name: 'Moradia', emoji: '🏠', colorHex: '#0ea5e9' },
    outro: { key: 'outro', name: 'Outros', emoji: '📦', colorHex: '#64748b' },
    compras: { key: 'compras', name: 'Compras', emoji: '🛍️', colorHex: '#8b5cf6' },
  },
  useFinance: () => ({
    ...mockStore.value,
    ...mockActions,
  }),
}));

function buildContextFixture(overrides?: {
  viewLens?: ViewLens;
  creditCards?: CreditCardConfig[];
  plans?: InstallmentPlan[];
  activeInstallments?: InstallmentPurchase[];
  shifts?: MedicalShiftRecord[];
  billReserveVault?: BillReserveVaultEntry[];
  shieldBalance?: number;
  rollingEssentialCost?: number;
  freeCashInAccountNow?: number;
}) {
  const viewLens: ViewLens = overrides?.viewLens ?? 'couple';
  const creditCards: CreditCardConfig[] = overrides?.creditCards ?? [
    { id: 'card-nu', name: 'Nubank Ultravioleta', closingDay: 15, dueDay: 22, limitAmount: 10000 },
    { id: 'card-itau', name: 'Itaú Personalité', closingDay: 5, dueDay: 12, limitAmount: 20000 },
  ];
  const plans: InstallmentPlan[] = overrides?.plans ?? [
    {
      id: 'plan-sofa',
      title: 'Sofá Casal',
      installmentAmount: 600,
      currentInstallment: 2,
      totalInstallments: 6,
      startCycleId: '2026_10',
      endCycleId: '2027_03',
      cardId: 'card-nu',
      archetype: 'furniture_permanent',
    },
  ];
  const activeInstallments: InstallmentPurchase[] = overrides?.activeInstallments ?? [
    {
      id: 'plan-sofa',
      title: 'Sofá Casal',
      category: 'compras',
      totalAmount: 3600,
      installmentsCount: 6,
      installmentAmount: 600,
      startMonth: '2026-10',
      paidInstallmentsCount: 1,
      active: true,
      paidBy: 'both',
      bankName: 'card-nu',
    },
  ];
  const shifts: MedicalShiftRecord[] = overrides?.shifts ?? [];
  const billReserveVault: BillReserveVaultEntry[] = overrides?.billReserveVault ?? [
    {
      id: 'br-1',
      cardId: 'card-nu',
      title: 'Supermercado Crédito 1x',
      amount: 1400,
      purchaseDate: '2026-11-03',
      closingMonth: '2026-11',
      dueDate: '2026-11-22',
      status: 'reserved',
      paidByUid: 'uid-ana',
    },
  ];

  const v23Transactions = [
    {
      id: 'tx-sub-1',
      title: 'Spotify & Nuvem',
      bucket: 'fixed_cancelable' as const,
      amount: 250,
      date: '2026-11-02',
      paidByUid: 'uid-ana',
      cycleId: '2026_11',
      cardId: 'card-nu',
      billingCycleId: '2026_11',
      isRecurringSubscription: true,
    },
  ];

  const scope = viewLens === 'individual' ? 'individual' : 'couple';
  const partnerUidMap = { partner1Uid: 'uid-ana', partner2Uid: 'uid-bruno' };

  const conservativeBase = computeConservativeBaseIncome({
    incomes: [],
    shifts,
    scope,
    partnerId: scope === 'individual' ? 'partner1' : undefined,
    partnerUidMap,
    referenceMonthKey: '2026-11',
    fallbackFixedMonthlyIncome: 20000,
    partnerIncomeShares: { partner1Pct: 50, partner2Pct: 50 },
  });

  const legacyPaidMap = new Map(activeInstallments.map((i) => [i.id, i]));
  const plansForEngine = plans.map((p) => {
    const leg = p.id ? legacyPaidMap.get(p.id) : undefined;
    return leg ? { ...p, paidBy: leg.paidBy, splitRatio: leg.splitRatio } : p;
  });

  const installmentCommitment = evaluateInstallmentCommitment({
    conservativeBaseMonthly: conservativeBase.conservativeBaseMonthly,
    activePlans: plansForEngine,
    scope,
    partnerId: scope === 'individual' ? 'partner1' : undefined,
    partnerUidMap,
    currentCycleId: '2026_11',
    shifts,
    hospitals: [],
    creditCards,
    billReserveVault,
    freeCashInAccountNow: overrides?.freeCashInAccountNow ?? 6000,
  });

  const scopedPlansForInvoice =
    scope === 'individual'
      ? plansForEngine
          .filter((p) => (p as any).paidBy !== 'partner2')
          .map((p) =>
            (p as any).paidBy === 'partner1'
              ? p
              : { ...p, installmentAmount: Number((p.installmentAmount * 0.5).toFixed(2)) }
          )
      : plans;

  const invoiceTripartite = buildInvoiceTripartiteBreakdown({
    cycleId: '2026_11',
    creditCards,
    transactions: v23Transactions,
    legacyExpenses: [],
    installmentPlans: scopedPlansForInvoice,
    legacyInstallments: [],
    billReserveVault,
  });

  const billReserveSummary = summarizeBillReserveVault(billReserveVault);
  const shieldBalance = overrides?.shieldBalance ?? 60000;
  const rollingEssentialCost = overrides?.rollingEssentialCost ?? 10000;

  return {
    state: {
      appMode: 'casal',
      currentMonth: '2026-11',
      profile: {
        partner1Name: 'Ana',
        partner2Name: 'Bruno',
        partner1Income: 10000,
        partner2Income: 10000,
      },
      incomes: [],
      expenses: [],
      installments: activeInstallments,
      piggyBanks: [
        { id: 'goal-1', name: 'Viagem', emoji: '✈️', currentAmount: 5000, completed: false },
      ],
    },
    currentUser: { uid: 'uid-ana', displayName: 'Ana Silva' },
    coupleAccount: { id: 'couple-1', partner1Uid: 'uid-ana', partner2Uid: 'uid-bruno' },
    activeCycleId: '2026_11',
    viewLens,
    householdConfig: {
      memberUids: ['uid-ana', 'uid-bruno'],
      creditCards,
      hospitals: [],
      shieldFloorMonths: 4,
      shieldTargetMonths: 10,
      installmentCapMax: 0.2,
    },
    waterfallResult: {
      freeCashInAccountNow: overrides?.freeCashInAccountNow ?? 6000,
      liquidity: { referenceIncome3M: 20000 },
    },
    v23Transactions,
    v23MedicalShifts: shifts,
    billReserveVault,
    v23InstallmentPlans: plans,
    activeInstallments,
    investmentPolicy: { expectedAnnualNetYieldPct: { shield: 10.69, dreams: 10.69, wealth: 11.5 } },
    shieldMetrics: {
      currentShieldBalance: shieldBalance,
      essentialMonthlyBase: rollingEssentialCost,
      currentCoverageMonths: shieldBalance / rollingEssentialCost,
    },
    threePotsSummary: {
      shieldPot: { marketBalance: shieldBalance },
    },
    rollingEssentialCost,
    emergencyReserveFloorAmount: rollingEssentialCost * 4,
    emergencyReserveExcessAmount: Math.max(0, shieldBalance - rollingEssentialCost * 4),
    categoriesSpending: {
      lazer: { remaining: 1500 },
    },
    creditDebitSummary: {
      scope,
      conservativeBase,
      installmentCommitment,
      invoiceTripartite,
      billReserveSummary,
      programmedPurchaseLockedBalance: 0,
    },
  };
}

describe('Etapa 16 — Nova Aba Crédito & Débito (Fatura Tripartida, Radar, Simulador & Meu Espaço)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Exibe Fatura Tripartida por cartão, alerta de Limite Físico >= 75% e CTA para Ajustes sem cartões', () => {
    // 1A: Com cartões configurados e Nubank >= 75% do limite físico de 10.000
    mockStore.value = buildContextFixture({
      plans: [
        {
          id: 'plan-mac',
          title: 'MacBook Pro',
          installmentAmount: 1000,
          currentInstallment: 1,
          totalInstallments: 8, // 8.000 futuros + 1.400 Cofre = 9.400 / 10.000 = 94%
          startCycleId: '2026_11',
          endCycleId: '2027_06',
          cardId: 'card-nu',
          archetype: 'durable_structural',
        },
      ],
      activeInstallments: [],
    });

    render(<InstallmentsScreen onOpenInstallmentModal={() => {}} />);

    expect(screen.getByText('Fatura Tripartida do Ciclo')).toBeInTheDocument();
    expect(screen.getByText(/Camada 2 · Assinaturas/i)).toBeInTheDocument();
    expect(screen.getByText(/Camada 4 · Crédito 1x no Cofre/i)).toBeInTheDocument();
    expect(screen.getByText(/Camada 3 · Parcelas \(Teto 20%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Alerta de Limite Físico do Cartão/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Nubank Ultravioleta/i).length).toBeGreaterThan(0);

    cleanup();

    // 1B: Sem cartões configurados -> exibe CTA para Configurações
    const onNavigate = vi.fn();
    mockStore.value = buildContextFixture({
      creditCards: [],
      plans: [],
      activeInstallments: [],
      billReserveVault: [],
    });
    // Remove transações vinculadas para simular estado vazio de cartões
    mockStore.value.v23Transactions = [];
    mockStore.value.creditDebitSummary.invoiceTripartite = buildInvoiceTripartiteBreakdown({
      cycleId: '2026_11',
      creditCards: [],
      transactions: [],
      legacyExpenses: [],
      installmentPlans: [],
      legacyInstallments: [],
      billReserveVault: [],
    });

    render(<InstallmentsScreen onOpenInstallmentModal={() => {}} onNavigate={onNavigate} />);

    const settingsBtn = screen.getByRole('button', { name: /Configurar Cartões em Ajustes/i });
    fireEvent.click(settingsBtn);
    expect(onNavigate).toHaveBeenCalledWith('settings');
  });

  it('2. Dispara Radar de Pulverização (> 6 planos / micro-parcelas) e Escudo de Fatura congelado por calote/atraso', () => {
    const sevenPlans: InstallmentPlan[] = Array.from({ length: 7 }).map((_, idx) => ({
      id: `micro-${idx}`,
      title: `Micro Compra ${idx + 1}`,
      installmentAmount: 200, // < 3% de 20.000 (600); 7 * 200 = 1.400 / 4.000 = 35% > 25% do teto
      currentInstallment: 1,
      totalInstallments: 4,
      startCycleId: '2026_11',
      endCycleId: '2027_02',
      cardId: 'card-nu',
    }));

    const defaultedShifts: MedicalShiftRecord[] = [
      {
        id: 'sh-default',
        institution: 'Hospital São Lucas',
        shiftDate: '2026-10-10',
        hours: 12,
        expectedPayDate: '2026-11-10',
        grossAmount: 4000,
        netAmount: 3500,
        status: 'defaulted',
        doctorUid: 'uid-ana',
      },
    ];

    mockStore.value = buildContextFixture({
      plans: sevenPlans,
      activeInstallments: [],
      shifts: defaultedShifts,
      freeCashInAccountNow: 500, // insuficiente para cobrir fatura atual (1400 + 1400 = 2800)
    });

    render(<InstallmentsScreen onOpenInstallmentModal={() => {}} />);

    expect(screen.getByText('Pulverização Detectada')).toBeInTheDocument();
    expect(screen.getByText(/7 parcelamentos ativos simultâneos/i)).toBeInTheDocument();
    expect(screen.getByText(/Micro-parcelas \(< 3% da renda\) consomem/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Escudo de Fatura Ativo — Novos Parcelamentos Bloqueados/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Registrar Parcelamento/i })).toBeDisabled();
  });

  it('3. Simulador Inteligente: Escada Ticket×Prazo, 3 Saídas com Pote 2A, Arbitragem Pix×CDI (Escudo <4m) e Evento Datado Internacional', async () => {
    // 3A: Escudo em 2.5m (< 4m) + compra com desconto à vista -> bloqueia queima de liquidez e cria Pote 2A
    mockStore.value = buildContextFixture({
      shieldBalance: 25000,
      rollingEssentialCost: 10000,
    });

    render(<InstallmentsScreen onOpenInstallmentModal={() => {}} />);

    const titleInput = screen.getByLabelText(/O que pretende comprar\?/i);
    const amountInput = screen.getByLabelText(/Valor total \/ parcelado \(R\$\)/i);
    const cashInput = screen.getByLabelText(/Preço à vista \/ Pix \(R\$\)/i);
    const countSelect = screen.getByLabelText('Parcelas (x)');
    const archetypeSelect = screen.getByLabelText(/Arquétipo de Gasto/i);

    // 10x de 800 (4% ticket => Ticket×Prazo recomenda até 4x) + 10% desconto à vista (7200 vs 8000)
    // com Escudo 2.5m (< 4m) => Arbitragem roteia para Pote 2A!
    fireEvent.change(titleInput, { target: { value: 'Monitor Cirúrgico' } });
    fireEvent.change(amountInput, { target: { value: '800' } });
    fireEvent.change(countSelect, { target: { value: '10' } });
    expect(screen.getByText(/Acima da escada \(sugere até 4x\)/i)).toBeInTheDocument();

    fireEvent.change(amountInput, { target: { value: '8000' } });
    fireEvent.change(cashInput, { target: { value: '7200' } });
    fireEvent.change(countSelect, { target: { value: '6' } });

    expect(
      screen.getByText(/Bloqueado Queimar Liquidez \(Escudo < 4m\) → Pote 2A/i)
    ).toBeInTheDocument();

    // Estouro do teto 20% (cap 4.000, atual 600, +4.000 = 4.600) => Solucionador de 3 Saídas + 1-clique Pote 2A
    fireEvent.change(amountInput, { target: { value: '24000' } });
    fireEvent.change(cashInput, { target: { value: '21600' } });
    expect(screen.getByText(/Solucionador de 3 Saídas/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Criar Envelope no Pote 2A/i }));
    await waitFor(() => {
      expect(mockActions.createProgrammedPurchase).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Monitor Cirúrgico',
          targetAmount: 21600,
          cashDiscountPct: 10,
        })
      );
    });

    // 3B: Evento Datado Internacional bloqueando prazo longo e sugerindo DCA cambial
    fireEvent.change(archetypeSelect, { target: { value: 'dated_event' } });
    fireEvent.change(amountInput, { target: { value: '6000' } });
    fireEvent.change(cashInput, { target: { value: '' } });
    fireEvent.change(countSelect, { target: { value: '10' } });

    const intlCheckbox = screen.getByLabelText(/Evento internacional \(DCA cambial\)/i);
    fireEvent.click(intlCheckbox);

    expect(screen.getByText(/Trava de Evento Datado/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Criar DCA Cambial no Pote 2A/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Registrar Parcelamento/i })).toBeDisabled();

    // Ajustando para 2x dentro da data do evento libera registro e encaminha metadados Protocolo Y
    fireEvent.change(countSelect, { target: { value: '2' } });
    const registerBtn = screen.getByRole('button', { name: /Registrar Parcelamento/i });
    expect(registerBtn).not.toBeDisabled();
    fireEvent.click(registerBtn);

    await waitFor(() => {
      expect(mockActions.addCascadeTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          destination: 'house_routine',
          amount: 6000,
          installmentsCount: 2,
          archetype: 'dated_event',
          isInternationalEvent: true,
        })
      );
    });
  });

  it('4. Respeita isolamento estrito Meu Espaço (viewLens=individual) e exibe TIR vs CDI + guarda <4m no Adiantar Parcelas', () => {
    const partner1Inst: InstallmentPurchase = {
      id: 'inst-ana',
      title: 'Estetoscópio Littmann Ana',
      category: 'compras',
      totalAmount: 1800,
      installmentsCount: 6,
      installmentAmount: 300,
      startMonth: '2026-10',
      paidInstallmentsCount: 1,
      active: true,
      paidBy: 'partner1',
      bankName: 'card-nu',
    };
    const partner2Inst: InstallmentPurchase = {
      id: 'inst-bruno',
      title: 'Equipamento Privado Bruno',
      category: 'compras',
      totalAmount: 6000,
      installmentsCount: 6,
      installmentAmount: 1000,
      startMonth: '2026-10',
      paidInstallmentsCount: 1,
      active: true,
      paidBy: 'partner2',
      bankName: 'card-itau',
    };

    mockStore.value = buildContextFixture({
      viewLens: 'individual',
      shieldBalance: 30000, // 3m (< 4m piso)
      rollingEssentialCost: 10000,
      plans: [
        {
          id: 'inst-ana',
          title: 'Estetoscópio Littmann Ana',
          installmentAmount: 300,
          currentInstallment: 2,
          totalInstallments: 6,
          startCycleId: '2026_10',
          endCycleId: '2027_03',
          cardId: 'card-nu',
        },
        {
          id: 'inst-bruno',
          title: 'Equipamento Privado Bruno',
          installmentAmount: 1000,
          currentInstallment: 2,
          totalInstallments: 6,
          startCycleId: '2026_10',
          endCycleId: '2027_03',
          cardId: 'card-itau',
        },
      ],
      activeInstallments: [partner1Inst, partner2Inst],
    });

    render(<InstallmentsScreen onOpenInstallmentModal={() => {}} />);

    // Ana enxerga seu plano, mas NUNCA o parcelamento exclusivo de Bruno
    expect(screen.getByText('Estetoscópio Littmann Ana')).toBeInTheDocument();
    expect(screen.queryByText('Equipamento Privado Bruno')).toBeNull();

    // Testa AdvanceInstallmentModal com Protocolo Y (TIR vs CDI + Escudo < 4m)
    cleanup();
    render(
      <AdvanceInstallmentModal
        isOpen={true}
        onClose={() => {}}
        targetInstallment={partner1Inst}
      />
    );

    expect(
      screen.getByText(/Análise de Antecipação \(TIR Implícita vs\. CDI Líquido\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText('TIR do Desconto')).toBeInTheDocument();
    expect(screen.getByText('CDI Líquido')).toBeInTheDocument();
    expect(screen.getByText('Escudo < 4m')).toBeInTheDocument();
    expect(
      screen.getByText(/Antecipação bloqueada pelo Protocolo X: Escudo em 3\.0m/i)
    ).toBeInTheDocument();
  });
});
