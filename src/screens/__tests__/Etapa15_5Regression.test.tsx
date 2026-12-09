import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExpenseModal } from '../../components/modals/ExpenseModal';
import { ProgrammedPurchasesCard } from '../../components/cards/ProgrammedPurchasesCard';
import { MedicalShiftsScreen } from '../MedicalShiftsScreen';
import { SettingsScreen } from '../SettingsScreen';
import { TransactionHistoryScreen } from '../TransactionHistoryScreen';
import type { MedicalShiftRecord } from '../../types/finance';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('../../lib/firebase', () => ({
  auth: { currentUser: null },
  db: {},
}));
vi.mock('firebase/auth', async (original) => ({
  ...(await original<typeof import('firebase/auth')>()),
  onAuthStateChanged: (_auth: unknown, cb: (user: unknown) => void) => {
    cb(null);
    return () => {};
  },
}));

import { FinanceProvider, useFinance } from '../../context/FinanceContext';

type FinanceSnapshot = ReturnType<typeof useFinance>;

const Harness: React.FC<{
  onUpdate: (ctx: FinanceSnapshot) => void;
  showSettings?: boolean;
  showExpenseModal?: boolean;
  onCloseExpenseModal?: () => void;
  showHistory?: boolean;
  showProgrammedCard?: boolean;
  showShifts?: boolean;
}> = ({
  onUpdate,
  showSettings = false,
  showExpenseModal = false,
  onCloseExpenseModal,
  showHistory = false,
  showProgrammedCard = false,
  showShifts = false,
}) => {
  const ctx = useFinance();
  React.useEffect(() => {
    onUpdate(ctx);
  });

  return (
    <div>
      <span data-testid="free-cash">{ctx.waterfallResult.freeCashInAccountNow}</span>
      <span data-testid="vault-balance">{ctx.billReserveVaultBalance}</span>
      <span data-testid="prog-locked">{ctx.programmedPurchaseLockedBalance}</span>
      {showSettings && <SettingsScreen />}
      {showHistory && <TransactionHistoryScreen onOpenExpenseModal={() => {}} />}
      {showExpenseModal && (
        <ExpenseModal
          isOpen
          onClose={onCloseExpenseModal || (() => {})}
          defaultDate={`${ctx.state.currentMonth}-15`}
        />
      )}
      {showProgrammedCard && (
        <ProgrammedPurchasesCard
          programmedPurchases={ctx.programmedPurchases}
          programmedPurchaseLockedBalance={ctx.programmedPurchaseLockedBalance}
          dreamsFreeForQueueBalance={
            ctx.threePotsSummary.dreamsPot.dreamsFreeForQueueBalance ?? 0
          }
          freeCashInAccountNow={ctx.waterfallResult.freeCashInAccountNow}
          viewLens={ctx.viewLens}
          goals={ctx.v23PillarGoals}
          onCreateEnvelope={ctx.createProgrammedPurchase}
          onFundEnvelope={ctx.fundProgrammedPurchase}
          onCompletePixPurchase={ctx.completeProgrammedPurchasePix}
          onCancelEnvelope={ctx.cancelProgrammedPurchase}
        />
      )}
      {showShifts && <MedicalShiftsScreen />}
    </div>
  );
};

function seedWorkspace(options?: {
  month?: string;
  goals?: Array<Record<string, unknown>>;
  v23Shifts?: MedicalShiftRecord[];
  legacyShifts?: Array<Record<string, unknown>>;
}) {
  const month = options?.month ?? '2026-12';
  const cycleId = month.replace('-', '_');

  localStorage.setItem(
    'junto_app_financeiro_state_v5:local',
    JSON.stringify({
      version: 1,
      coupleId: null,
      state: {
        appMode: 'casal',
        currentMonth: month,
        profile: {
          partner1Name: 'Matheus',
          partner2Name: 'Clara',
          partner1Income: 6000,
          partner2Income: 4000,
          partner1Career: { stage: 'atuacao' },
          partner2Career: { stage: 'atuacao' },
          themeMode: 'dark',
          accentTheme: 'emerald',
        },
        incomes: [
          {
            id: 'inc-dec',
            description: 'Salário Casal Dez',
            amount: 10000,
            date: `${month}-05`,
            recipient: 'both',
            type: 'salary',
            status: 'confirmed',
          },
        ],
        expenses: [],
        installments: [],
        medicalShifts: options?.legacyShifts ?? [],
        piggyBanks: [],
        pendingConfirmations: [],
        cashBalanceAnchors: [],
      },
      baseline: {},
      headerBaseline: null,
    })
  );

  localStorage.setItem(
    'junto_v23_workspace_v1:guest-default-user',
    JSON.stringify({
      householdConfigPatch: {
        memberUids: ['partner1-uid', 'partner2-uid'],
        allowanceFloor: 0,
        allowanceCap: 0,
        mandatoryGoalRate: 0.1,
        creditCards: [
          {
            id: 'card_nubank',
            name: 'Nubank Ultravioleta',
            closingDay: 10,
            dueDay: 17,
            limitAmount: 15000,
          },
        ],
      },
      budgetCycles: {
        [cycleId]: {
          newNetIncome: 10000,
          previousMonthCarryOver: 0,
          totalAvailableCash: 10000,
          mandatoryGoalAmount: 1000,
          housingTotal: 0,
          essentialFixedTotal: 0,
          cancelableFixedTotal: 0,
          installmentsTotal: 0,
          groceriesBudget: 0,
          routineBudget: 0,
          unexpectedBufferLimit: 0,
          unexpectedBufferSpent: 0,
          unlockedAllowanceA: 0,
          unlockedAllowanceB: 0,
          boostTransfers: [],
          closingSurplus: 9000,
          surplusRouting: 'carry_over',
        },
        '2027_01': {
          newNetIncome: 10000,
          previousMonthCarryOver: 0,
          totalAvailableCash: 10000,
          mandatoryGoalAmount: 1000,
          housingTotal: 0,
          essentialFixedTotal: 0,
          cancelableFixedTotal: 0,
          installmentsTotal: 0,
          groceriesBudget: 0,
          routineBudget: 0,
          unexpectedBufferLimit: 0,
          unexpectedBufferSpent: 0,
          unlockedAllowanceA: 0,
          unlockedAllowanceB: 0,
          boostTransfers: [],
          closingSurplus: 9000,
          surplusRouting: 'carry_over',
        },
      },
      goals: options?.goals ?? [],
      billReserveVault: [],
      programmedPurchases: [],
      medicalShifts: options?.v23Shifts ?? [],
    })
  );
}

describe('Etapa 15.5 — Auditoria Contábil, Lifecycle & Sincronização Cross-Abas', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('1. ProgrammedPurchaseEnvelope: free_cash deduz freeCashInAccountNow apenas no ciclo ativo e pot2_free não consome caixa livre', async () => {
    seedWorkspace({
      month: '2026-12',
      goals: [
        {
          id: 'vault_shield',
          title: 'Escudo de Segurança',
          pillar: 'shield',
          targetAmount: 30000,
          currentAmount: 30000,
          totalPrincipalContributed: 30000,
          totalYieldEarned: 0,
          isSystemVault: true,
        },
        {
          id: 'goal_dreams',
          title: 'Viagem Sonho',
          pillar: 'dreams',
          targetAmount: 10000,
          currentAmount: 2500,
          totalPrincipalContributed: 2500,
          totalYieldEarned: 0,
          priorityOrder: 1,
        },
      ],
    });

    let latest!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latest = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);
    });

    let envId = '';
    await act(async () => {
      const env = await latest.createProgrammedPurchase({
        title: 'Ultrassom Portátil',
        targetAmount: 5000,
        targetMonths: 4,
        cashDiscountPct: 10,
        category: 'profissional',
      });
      envId = env.id!;
    });

    // Aporte via pot2_free (R$ 1.500): transfere do Pote 2 para Pote 2A, mantendo freeCashInAccountNow em R$ 10.000
    await act(async () => {
      await latest.fundProgrammedPurchase(envId, 1500, 'pot2_free');
    });

    await waitFor(() => {
      expect(latest.programmedPurchaseLockedBalance).toBe(1500);
    });
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);
    expect(latest.threePotsSummary.dreamsPot.dreamsFreeForQueueBalance).toBe(1000);

    // Aporte via free_cash (R$ 2.000) em Dez/2026: cria GoalContribution com cycleId='2026_12' e deduz apenas R$ 2.000 no ciclo ativo
    await act(async () => {
      await latest.fundProgrammedPurchase(envId, 2000, 'free_cash');
    });

    await waitFor(() => {
      expect(latest.programmedPurchaseLockedBalance).toBe(3500);
    });
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(8000);
    expect(
      latest.v23GoalContributions.some(
        (c) =>
          c.source === 'programmed_purchase_free_cash' &&
          c.programmedPurchaseId === envId &&
          c.cycleId === '2026_12' &&
          c.amount === 2000
      )
    ).toBe(true);

    // Ao avançar para Jan/2027 (onde o envelope já existe com R$ 3.500 acumulados), R$ 0 é descontado de Jan/2027!
    act(() => {
      latest.setCurrentMonth('2027-01');
    });
    await waitFor(() => {
      expect(latest.state.currentMonth).toBe('2027-01');
    });
    expect(latest.programmedPurchaseLockedBalance).toBe(3500);
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);
  });

  it('2. cancelProgrammedPurchase devolve 100% do saldo acumulado ao Pote 2 (Sonhos) e zera o envelope', async () => {
    seedWorkspace({
      month: '2026-12',
      goals: [
        {
          id: 'goal_dreams',
          title: 'Sonho Principal',
          pillar: 'dreams',
          targetAmount: 15000,
          currentAmount: 2000,
          totalPrincipalContributed: 2000,
          totalYieldEarned: 0,
          priorityOrder: 1,
        },
      ],
    });

    let latest!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latest = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.threePotsSummary.dreamsPot.dreamsFreeForQueueBalance).toBe(2000);
    });

    let envId = '';
    await act(async () => {
      const env = await latest.createProgrammedPurchase({
        title: 'Estação de Trabalho',
        targetAmount: 4000,
        targetMonths: 4,
        cashDiscountPct: 8,
        category: 'profissional',
      });
      envId = env.id!;
      await latest.fundProgrammedPurchase(envId, 1200, 'pot2_free');
      await latest.fundProgrammedPurchase(envId, 800, 'free_cash');
    });

    await waitFor(() => {
      expect(latest.programmedPurchaseLockedBalance).toBe(2000);
    });
    // Antes de cancelar: Pote 2 livre = 800 (2000 - 1200), Pote 2A = 2000
    expect(latest.threePotsSummary.dreamsPot.dreamsFreeForQueueBalance).toBe(800);

    await act(async () => {
      await latest.cancelProgrammedPurchase(envId);
    });

    await waitFor(() => {
      expect(latest.programmedPurchases[0].status).toBe('cancelled');
    });
    expect(latest.programmedPurchases[0].currentAmount).toBe(0);
    expect(latest.programmedPurchaseLockedBalance).toBe(0);
    // 100% dos R$ 2.000 do Pote 2A retornam ao Pote 2 (800 + 2000 = 2800)
    expect(latest.threePotsSummary.dreamsPot.dreamsFreeForQueueBalance).toBe(2800);
  });

  it('3. Lifecycle Crédito 1x (ExpenseModal -> Vault -> saveHouseholdConfig recalcula vencimento -> Exclusão no Extrato -> Purge total)', async () => {
    seedWorkspace({ month: '2026-12' });
    let latest!: FinanceSnapshot;
    let expenseModalOpen = true;

    const { rerender } = render(
      <FinanceProvider>
        <Harness
          onUpdate={(ctx) => (latest = ctx)}
          showExpenseModal={expenseModalOpen}
          onCloseExpenseModal={() => {
            expenseModalOpen = false;
          }}
          showHistory
        />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);
    });

    // Cria despesa Crédito 1x via ExpenseModal UI (compra em 2026-12-15, fechamento dia 10 -> Jan/2027 dia 17)
    fireEvent.change(screen.getByPlaceholderText('0,00'), { target: { value: '450' } });
    fireEvent.change(
      screen.getByPlaceholderText('Ex: Mercado, Jantar, Spotify...'),
      { target: { value: 'Exame Laboratorial 1x' } }
    );
    fireEvent.click(screen.getByRole('button', { name: /Crédito 1x/i }));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Registrar Lançamento/i }));
    });

    await waitFor(() => {
      expect(latest.billReserveVault).toHaveLength(1);
    });
    expect(latest.billReserveVault[0].closingMonth).toBe('2027-01');
    expect(latest.billReserveVault[0].dueDate).toBe('2027-01-17');
    expect(latest.billReserveVaultBalance).toBe(450);

    // Atualiza datas do cartão (fechamento dia 20, vencimento dia 25): 2026-12-15 <= 20 -> recalcula para 2026-12-25!
    await act(async () => {
      await latest.saveHouseholdConfig({
        creditCards: [
          {
            id: 'card_nubank',
            name: 'Nubank Ultravioleta',
            closingDay: 20,
            dueDay: 25,
            limitAmount: 15000,
          },
        ],
      });
    });

    await waitFor(() => {
      expect(latest.billReserveVault[0].closingMonth).toBe('2026-12');
    });
    expect(latest.billReserveVault[0].dueDate).toBe('2026-12-25');

    // Fecha modal no rerender para interagir diretamente com o Extrato Unificado
    expenseModalOpen = false;
    rerender(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latest = ctx)} showExpenseModal={false} showHistory />
      </FinanceProvider>
    );

    const deleteTxBtn = await screen.findByRole('button', {
      name: /Excluir Exame Laboratorial 1x/i,
    });
    await act(async () => {
      fireEvent.click(deleteTxBtn);
    });

    await waitFor(() => {
      expect(latest.v23Transactions).toHaveLength(0);
    });
    expect(latest.billReserveVault).toHaveLength(0);
    expect(latest.billReserveVaultBalance).toBe(0);

    // Cria nova despesa e compra programada e valida purgeAllHouseholdAndUserData zerando tudo
    await act(async () => {
      await latest.addCascadeTransaction({
        destination: 'house_routine',
        title: 'Compra Antes do Reset',
        amount: 200,
        date: '2026-12-18',
        bucket: 'routine',
        paymentMethod: 'credit',
        cardId: 'card_nubank',
      });
      await latest.createProgrammedPurchase({
        title: 'Envelope Antes do Reset',
        targetAmount: 2000,
        targetMonths: 4,
        cashDiscountPct: 5,
        category: 'moradia',
      });
    });

    expect(latest.billReserveVaultBalance).toBe(200);
    expect(latest.programmedPurchases.length).toBeGreaterThan(0);

    await act(async () => {
      await latest.purgeAllHouseholdAndUserData();
    });

    await waitFor(() => {
      expect(latest.billReserveVault).toHaveLength(0);
      expect(latest.programmedPurchases).toHaveLength(0);
      expect(latest.v23Transactions).toHaveLength(0);
      expect(latest.v23Goals.every((g) => g.currentAmount === 0)).toBe(true);
      expect(latest.v23GoalContributions).toHaveLength(0);
    });
  });

  it('4. SettingsScreen: Cascata de 6 Camadas, CRUD de Cartões (com trava de exclusão) e sync reativo por useEffect', async () => {
    seedWorkspace({ month: '2026-12' });
    let latest!: FinanceSnapshot;

    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latest = ctx)} showSettings />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.householdConfig.creditCards).toHaveLength(1);
    });

    // Bloco 2 mostra Cascata de 6 Camadas e Teto Fixo de 20% travado
    expect(screen.getByText(/Cascata Estrutural de 6 Camadas/i)).toBeInTheDocument();
    const fixedCap20Input = screen.getByLabelText(/Teto fixo de parcelas 20%/i) as HTMLInputElement;
    expect(fixedCap20Input.disabled).toBe(true);
    expect(fixedCap20Input.value).toBe('20');
    expect(screen.getByText(/Semáforo:/i)).toBeInTheDocument();

    // Cria reserva pendente no cartão existente para validar guarda de exclusão
    await act(async () => {
      await latest.addCascadeTransaction({
        destination: 'house_routine',
        title: 'Reserva Bloqueadora',
        amount: 320,
        date: '2026-12-15',
        bucket: 'routine',
        paymentMethod: 'credit',
        cardId: 'card_nubank',
      });
    });

    const cardsSection = screen.getByTestId('settings-credit-cards-section');
    const deleteBlockedBtn = within(cardsSection).getByRole('button', {
      name: /Excluir cartão Nubank Ultravioleta/i,
    });
    await act(async () => {
      fireEvent.click(deleteBlockedBtn);
    });

    expect(
      within(cardsSection).getByText(/Não é possível excluir "Nubank Ultravioleta"/i)
    ).toBeInTheDocument();
    expect(latest.householdConfig.creditCards).toHaveLength(1);

    // Adiciona um novo cartão via formulário de Settings e depois exclui com segurança
    fireEvent.click(within(cardsSection).getByRole('button', { name: /Adicionar Cartão/i }));
    fireEvent.change(screen.getByLabelText(/Nome do Cartão/i), {
      target: { value: 'Itaú Black' },
    });
    fireEvent.change(screen.getByLabelText(/Dia de Fechamento/i), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText(/Dia de Vencimento/i), { target: { value: '12' } });
    await act(async () => {
      fireEvent.click(within(cardsSection).getByRole('button', { name: /Salvar Cartão/i }));
    });

    await waitFor(() => {
      expect(latest.householdConfig.creditCards).toHaveLength(2);
    });

    const deleteNewCardBtn = within(cardsSection).getByRole('button', {
      name: /Excluir cartão Itaú Black/i,
    });
    await act(async () => {
      fireEvent.click(deleteNewCardBtn);
    });

    await waitFor(() => {
      expect(latest.householdConfig.creditCards).toHaveLength(1);
    });

    // Mutação externa em householdConfig sincroniza inputs locais de Settings via useEffect
    await act(async () => {
      await latest.saveHouseholdConfig(
        { housingCapRate: 0.34, mandatoryGoalRate: 0.14 },
        { wave2Day: 19 }
      );
    });

    await waitFor(() => {
      expect((screen.getByLabelText(/Camada 1 — Moradia/i) as HTMLInputElement).value).toBe('34');
      expect((screen.getByLabelText(/Camada 6 — Protocolo X/i) as HTMLInputElement).value).toBe('14');
      expect((screen.getByLabelText(/Dia da Onda 2/i) as HTMLInputElement).value).toBe('19');
    });
  });

  it('5. Isolamento viewLens (Meu Espaço) em ProgrammedPurchasesCard e MedicalShiftsScreen + Cofre da Receita', async () => {
    const p1Shift: MedicalShiftRecord = {
      id: 'shift-p1',
      doctorUid: 'partner1-uid',
      institution: 'Hospital Sírio',
      shiftDate: '2026-12-04',
      expectedPayDate: '2026-12-10',
      paidAt: '2026-12-10',
      hours: 12,
      grossAmount: 2000,
      netAmount: 1800,
      paidAmount: 1800,
      status: 'paid',
      taxBreakdown: {
        regime: 'pj_simples_anexo3',
        grossAmount: 2000,
        inssAmount: 0,
        irrfAmount: 0,
        issAmount: 0,
        simplesOrPresumidoAmount: 200,
        adminFeeAmount: 0,
        totalDeductions: 200,
        netAmount: 1800,
        retainedAtSource: false,
        taxVaultProvision: 200,
        effectiveTaxRate: 0.1,
      },
    };

    const p2Shift: MedicalShiftRecord = {
      id: 'shift-p2',
      doctorUid: 'partner2-uid',
      institution: 'Hospital Einstein',
      shiftDate: '2026-12-06',
      expectedPayDate: '2026-12-12',
      paidAt: '2026-12-12',
      hours: 12,
      grossAmount: 3000,
      netAmount: 2550,
      paidAmount: 2550,
      status: 'paid',
      taxBreakdown: {
        regime: 'pj_simples_anexo5',
        grossAmount: 3000,
        inssAmount: 0,
        irrfAmount: 0,
        issAmount: 0,
        simplesOrPresumidoAmount: 450,
        adminFeeAmount: 0,
        totalDeductions: 450,
        netAmount: 2550,
        retainedAtSource: false,
        taxVaultProvision: 450,
        effectiveTaxRate: 0.15,
      },
    };

    seedWorkspace({
      month: '2026-12',
      v23Shifts: [p1Shift, p2Shift],
      legacyShifts: [
        {
          id: 'shift-p1',
          partner: 'partner1',
          title: 'Plantão UTI',
          hospitalName: 'Hospital Sírio',
          sector: 'uti',
          contractType: 'pj_privado',
          dateWorked: '2026-12-04',
          durationHours: 12,
          grossAmount: 2000,
          netAmount: 1800,
          estimatedPayDate: '2026-12-10',
          actualPayDate: '2026-12-10',
          status: 'received',
          v2Status: 'paid',
          taxBreakdown: p1Shift.taxBreakdown,
        },
        {
          id: 'shift-p2',
          partner: 'partner2',
          title: 'Plantão Porta',
          hospitalName: 'Hospital Einstein',
          sector: 'porta',
          contractType: 'pj_privado',
          dateWorked: '2026-12-06',
          durationHours: 12,
          grossAmount: 3000,
          netAmount: 2550,
          estimatedPayDate: '2026-12-12',
          actualPayDate: '2026-12-12',
          status: 'received',
          v2Status: 'paid',
          taxBreakdown: p2Shift.taxBreakdown,
        },
      ],
    });

    let latest!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness
          onUpdate={(ctx) => (latest = ctx)}
          showProgrammedCard
          showShifts
        />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.v23MedicalShifts).toHaveLength(2);
    });

    await act(async () => {
      const env = await latest.createProgrammedPurchase({
        title: 'Laser Dermatológico',
        targetAmount: 4000,
        targetMonths: 4,
        cashDiscountPct: 10,
        category: 'profissional',
      });
      await latest.fundProgrammedPurchase(env.id!, 1000, 'free_cash');
    });

    // Em "Nós": Cofre da Receita soma Matheus (R$ 200) + Clara (R$ 450) = R$ 650; Pote 2A exibe R$ 1.000
    const taxSection = screen.getByLabelText('Cofre da Receita');
    expect(taxSection.textContent).toContain('650');
    expect(screen.getByTestId('programmed-purchases-locked-total').textContent).toContain('1.000');

    // Troca para lente "Meu Espaço" (individual)
    act(() => {
      latest.setViewLens('individual');
    });

    await waitFor(() => {
      expect(latest.viewLens).toBe('individual');
    });

    // Em "Meu Espaço":
    // 1) ProgrammedPurchasesCard NÃO divide por 0.5 artificialmente (continua R$ 1.000)
    expect(screen.getByTestId('programmed-purchases-locked-total').textContent).toContain('1.000');
    // 2) Cofre da Receita isola apenas os impostos de Matheus (R$ 200), ocultando Clara (R$ 450)
    expect(taxSection.textContent).toContain('200');
    expect(taxSection.textContent).not.toContain('650');
    // 3) Botão "Casal (Todos)" e do par ficam travados em Meu Espaço
    const allCoupleBtn = screen.getByRole('button', { name: 'Casal (Todos)' }) as HTMLButtonElement;
    expect(allCoupleBtn.disabled).toBe(true);
    const p2Btn = screen.getByRole('button', { name: /Clara/i }) as HTMLButtonElement;
    expect(p2Btn.disabled).toBe(true);
  });
});
