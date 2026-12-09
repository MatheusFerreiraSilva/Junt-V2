import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstallmentsScreen } from '../InstallmentsScreen';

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

const Step17Harness: React.FC<{ onUpdate: (ctx: FinanceSnapshot) => void }> = ({ onUpdate }) => {
  const ctx = useFinance();
  React.useEffect(() => {
    onUpdate(ctx);
  });

  return (
    <div>
      <span data-testid="ctx-free-cash">{ctx.waterfallResult.freeCashInAccountNow}</span>
      <span data-testid="ctx-bill-vault">{ctx.billReserveVaultBalance}</span>
      <span data-testid="ctx-prog-locked">{ctx.programmedPurchaseLockedBalance}</span>
      <span data-testid="ctx-actual-structure">{ctx.waterfallResult.guards.structure.actualStructureTotal}</span>
      <button
        type="button"
        data-testid="toggle-lens-btn"
        onClick={() => ctx.setViewLens(ctx.viewLens === 'individual' ? 'couple' : 'individual')}
      >
        ToggleLens
      </button>
      <InstallmentsScreen onOpenInstallmentModal={() => {}} />
    </div>
  );
};

function seedStep17Workspace(options?: {
  month?: string;
  installments?: Array<Record<string, unknown>>;
  v23InstallmentPlans?: Array<Record<string, unknown>>;
  billReserveVault?: Array<Record<string, unknown>>;
  programmedPurchases?: Array<Record<string, unknown>>;
  transactions?: Array<Record<string, unknown>>;
  shieldBalance?: number;
}) {
  const month = options?.month ?? '2026-11';
  const cycleId = month.replace('-', '_');
  const nextCycleId = '2026_12';
  const shieldBalance = options?.shieldBalance ?? 60000;

  localStorage.setItem(
    'junto_app_financeiro_state_v5:local',
    JSON.stringify({
      version: 1,
      coupleId: null,
      state: {
        appMode: 'casal',
        currentMonth: month,
        profile: {
          partner1Name: 'Ana',
          partner2Name: 'Bruno',
          partner1Income: 10000,
          partner2Income: 10000,
          partner1Career: { stage: 'atuacao' },
          partner2Career: { stage: 'atuacao' },
          themeMode: 'dark',
          accentTheme: 'emerald',
        },
        incomes: [
          {
            id: 'inc-nov',
            description: 'Salário Casal Nov',
            amount: 20000,
            date: '2026-11-05',
            recipient: 'both',
            type: 'salary',
            status: 'confirmed',
          },
        ],
        expenses: [],
        installments: options?.installments ?? [],
        medicalShifts: [],
        piggyBanks: [
          {
            id: 'goal_shield_1',
            name: 'Escudo Médico',
            emoji: '🛡️',
            targetAmount: 60000,
            currentAmount: shieldBalance,
            completed: false,
            category: 'reserva',
          },
        ],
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
        memberUids: ['guest-default-user', 'partner2-uid'],
        allowanceFloor: 0,
        allowanceCap: 0,
        mandatoryGoalRate: 0.1,
        shieldFloorMonths: 4,
        shieldTargetMonths: 10,
        creditCards: [
          {
            id: 'card_nubank',
            name: 'Nubank Ultravioleta',
            closingDay: 1,
            dueDay: 10,
            limitAmount: 30000,
          },
        ],
      },
      budgetCycles: {
        [cycleId]: {
          newNetIncome: 20000,
          previousMonthCarryOver: 0,
          totalAvailableCash: 20000,
          mandatoryGoalAmount: 2000,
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
          closingSurplus: 18000,
          surplusRouting: 'carry_over',
        },
        [nextCycleId]: {
          newNetIncome: 20000,
          previousMonthCarryOver: 0,
          totalAvailableCash: 20000,
          mandatoryGoalAmount: 2000,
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
          closingSurplus: 18000,
          surplusRouting: 'carry_over',
        },
      },
      goals: [
        {
          id: 'goal_shield_1',
          title: 'Escudo Médico',
          pillar: 'shield',
          targetAmount: 60000,
          currentAmount: shieldBalance,
          totalPrincipalContributed: shieldBalance,
          totalYieldEarned: 0,
          priorityOrder: 0,
        },
        {
          id: 'goal_dreams_1',
          title: 'Viagem Europa',
          pillar: 'dreams',
          targetAmount: 20000,
          currentAmount: 5000,
          totalPrincipalContributed: 5000,
          totalYieldEarned: 0,
          priorityOrder: 1,
        },
      ],
      transactions: options?.transactions ?? [],
      installmentPlans: options?.v23InstallmentPlans ?? [],
      billReserveVault: options?.billReserveVault ?? [],
      programmedPurchases: options?.programmedPurchases ?? [],
    })
  );
}

describe('Etapa 17 — Protocolo Y v4 UI Parte 2: Score A–D, Cofre de Economia, Pote 2A, Quitação & Sincronia Bidirecional', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('1. Sincronia bidirecional: plano criado via Simulador cria par espelhado com Excluir/Cronograma/Adiantar/Quitar +1 e limpa ambos os stores na quitação/exclusão', async () => {
    seedStep17Workspace();
    let latest!: FinanceSnapshot;

    render(
      <FinanceProvider>
        <Step17Harness onUpdate={(ctx) => (latest = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.creditDebitSummary).toBeDefined();
    });

    fireEvent.change(screen.getByLabelText(/O que pretende comprar\?/i), {
      target: { value: 'Monitor Dell 4K' },
    });
    fireEvent.change(screen.getByLabelText(/Valor total \/ parcelado \(R\$\)/i), {
      target: { value: '1500' },
    });
    fireEvent.change(screen.getByLabelText('Parcelas (x)'), {
      target: { value: '3' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Registrar Parcelamento/i }));

    await waitFor(() => {
      expect(latest.v23InstallmentPlans.some((p) => p.title === 'Monitor Dell 4K')).toBe(true);
      expect(latest.activeInstallments.some((i) => i.title === 'Monitor Dell 4K')).toBe(true);
    });

    // O cartão recém-criado deve oferecer imediatamente os 4 controles operacionais
    expect(screen.getByText('Monitor Dell 4K')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Excluir/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cronograma/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Adiantar$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Quitar \+1/i })).toBeInTheDocument();

    // Quitar as 3 parcelas (3x cliques em Quitar +1) deve encerrar ambos os stores sem fantasmas
    fireEvent.click(screen.getByRole('button', { name: /Quitar \+1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Quitar \+1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Quitar \+1/i }));

    await waitFor(() => {
      expect(latest.activeInstallments.some((i) => i.title === 'Monitor Dell 4K')).toBe(false);
      expect(latest.v23InstallmentPlans.some((p) => p.title === 'Monitor Dell 4K')).toBe(false);
    });

    // Cria outro plano e verifica que Excluir também remove de ambos os stores
    fireEvent.change(screen.getByLabelText(/O que pretende comprar\?/i), {
      target: { value: 'Cadeira Ergonômica' },
    });
    fireEvent.change(screen.getByLabelText(/Valor total \/ parcelado \(R\$\)/i), {
      target: { value: '1200' },
    });
    fireEvent.change(screen.getByLabelText('Parcelas (x)'), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Registrar Parcelamento/i }));

    await waitFor(() => {
      expect(latest.v23InstallmentPlans.some((p) => p.title === 'Cadeira Ergonômica')).toBe(true);
    });

    fireEvent.click(screen.getByRole('button', { name: /Excluir/i }));

    await waitFor(() => {
      expect(latest.v23InstallmentPlans.some((p) => p.title === 'Cadeira Ergonômica')).toBe(false);
      expect(latest.activeInstallments.some((i) => i.title === 'Cadeira Ergonômica')).toBe(false);
    });
  });

  it('2. Score A–D & Cofre de Economia consolidam 3 fontes reais (Pote 2A/1x Pix + Antecipação + Juros Evitados)', async () => {
    seedStep17Workspace({
      programmedPurchases: [
        {
          id: 'env-done-1',
          title: 'Notebook Cirúrgico',
          targetAmount: 1800,
          currentAmount: 1800,
          targetMonths: 4,
          monthlyRequiredContribution: 450,
          cashDiscountPct: 10, // full = 2000 -> R$ 200 desconto à vista
          category: 'profissional',
          status: 'purchased',
          createdAt: '2026-10-01T10:00:00Z',
          purchasedAt: '2026-11-05T10:00:00Z',
        },
      ],
      transactions: [
        {
          id: 'tx-pix-arb-1',
          title: 'Foco LED 1x',
          bucket: 'routine',
          amount: 1000,
          cashPriceForArbitrage: 850, // R$ 150 desconto arbitragem
          date: '2026-11-06',
          paidByUid: 'guest-default-user',
          cycleId: '2026_11',
        },
      ],
      installments: [
        {
          id: 'inst-adv-1',
          title: 'Mesa Escritório',
          category: 'compras',
          totalAmount: 2000,
          installmentsCount: 4,
          installmentAmount: 500,
          startMonth: '2026-11',
          paidInstallmentsCount: 1,
          active: true,
          paidBy: 'both',
          bankName: 'card_nubank',
          occurrenceRecords: {
            'inst-adv-1-occ-2': {
              occurrenceId: 'inst-adv-1-occ-2',
              installmentNumber: 2,
              competenceMonth: '2026-12',
              dueDate: '2026-12-10',
              amountCents: 50000,
              status: 'antecipado',
              paidAt: '2026-11-12T10:00:00Z',
              discountCents: 15000, // R$ 150 desconto antecipação
            },
          },
        },
      ],
      v23InstallmentPlans: [
        {
          id: 'inst-adv-1',
          title: 'Mesa Escritório',
          installmentAmount: 500,
          currentInstallment: 2,
          totalInstallments: 4,
          startCycleId: '2026_11',
          endCycleId: '2027_02',
          cardId: 'card_nubank',
        },
      ],
    });

    let latest!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Step17Harness onUpdate={(ctx) => (latest = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.creditDebitSummary.economyVaultBreakdown).toBeDefined();
    });

    const vault = latest.creditDebitSummary.economyVaultBreakdown!;
    expect(vault.cashDiscounts).toBe(350); // 200 (Pote 2A) + 150 (1x arbitrage)
    expect(vault.prepaymentDiscounts).toBe(150);
    expect(vault.avoidedInterest).toBeGreaterThan(0);
    expect(vault.total).toBeCloseTo(350 + 150 + vault.avoidedInterest, 2);

    const scoreCard = screen.getByTestId('smart-spending-score-card');
    expect(within(scoreCard).getByTestId('smart-spending-grade')).toHaveTextContent('A');
    expect(within(scoreCard).getByText('Disciplina no Teto Fixo de 20%')).toBeInTheDocument();
    expect(within(scoreCard).getByText('Controle de Pulverização')).toBeInTheDocument();
    expect(within(scoreCard).getByText('Cofre de Economia & Arbitragem')).toBeInTheDocument();
    expect(within(scoreCard).getByText('Cobertura do Cofre de Fatura 1x')).toBeInTheDocument();
    expect(within(scoreCard).getByTestId('economy-vault-cash')).toHaveTextContent(/350/);
    expect(within(scoreCard).getByTestId('economy-vault-prepayment')).toHaveTextContent(/150/);
  });

  it('3. Pote 2A completo dentro da aba Crédito & Débito: cria envelope, aporta via free_cash, conclui no Pix sem inflar Estrutura e eleva o Cofre de Economia', async () => {
    seedStep17Workspace();
    let latest!: FinanceSnapshot;

    render(
      <FinanceProvider>
        <Step17Harness onUpdate={(ctx) => (latest = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(20000);
    });

    const card = screen.getByTestId('programmed-purchases-card');
    fireEvent.click(within(card).getByRole('button', { name: /Nova Compra Programada/i }));

    fireEvent.change(within(card).getByLabelText(/Item Planejado/i), {
      target: { value: 'Câmera Endoscópica' },
    });
    fireEvent.change(within(card).getByLabelText(/Meta à Vista \(R\$\)/i), {
      target: { value: '1800' },
    });
    fireEvent.change(within(card).getByLabelText(/Prazo \(meses\)/i), {
      target: { value: '3' },
    });
    fireEvent.change(within(card).getByLabelText(/Desconto Pix \(%\)/i), {
      target: { value: '10' },
    });
    fireEvent.click(within(card).getByRole('button', { name: /Criar Envelope 2A/i }));

    await waitFor(() => {
      expect(latest.programmedPurchases.some((e) => e.title === 'Câmera Endoscópica')).toBe(true);
    });

    fireEvent.click(within(card).getByRole('button', { name: /^Aportar$/i }));
    fireEvent.change(within(card).getByLabelText(/Valor do Aporte \(R\$\)/i), {
      target: { value: '1800' },
    });
    fireEvent.click(within(card).getByRole('button', { name: /Confirmar Aporte 2A/i }));

    await waitFor(() => {
      expect(latest.programmedPurchaseLockedBalance).toBe(1800);
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(18200);
    });

    fireEvent.click(
      within(card).getByRole('button', { name: /Meta Atingida — Comprar no Pix Agora/i })
    );

    await waitFor(() => {
      const env = latest.programmedPurchases.find((e) => e.title === 'Câmera Endoscópica');
      expect(env?.status).toBe('purchased');
      expect(latest.programmedPurchaseLockedBalance).toBe(0);
      expect(latest.waterfallResult.guards.structure.actualStructureTotal).toBe(0);
      expect(latest.creditDebitSummary.economyVaultBreakdown?.cashDiscounts).toBe(200);
    });
  });

  it('4. Quitação de fatura Crédito 1x dentro da aba Crédito & Débito remove trava sem dupla dedução de caixa', async () => {
    seedStep17Workspace();
    let latest!: FinanceSnapshot;

    render(
      <FinanceProvider>
        <Step17Harness onUpdate={(ctx) => (latest = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(20000);
    });

    act(() => {
      latest.addExpense({
        description: 'Supermercado Crédito 1x',
        amount: 500,
        category: 'comida',
        date: '2026-11-12',
        paidBy: 'both',
        paymentMethod: 'credit',
        cardId: 'card_nubank',
      });
    });

    await waitFor(() => {
      expect(latest.billReserveVaultBalance).toBe(500);
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(19500);
    });

    const billCard = screen.getByTestId('bill-reserve-vault-card');
    expect(within(billCard).getByTestId('bill-reserve-vault-total')).toHaveTextContent(/500/);

    fireEvent.click(within(billCard).getByRole('button', { name: /Quitar Fatura/i }));
    fireEvent.click(within(billCard).getByRole('button', { name: /Confirmar Quitação/i }));

    await waitFor(() => {
      expect(latest.billReserveVaultBalance).toBe(0);
      expect(latest.billReserveVault[0]?.status).toBe('settled');
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(19500);
      expect(latest.creditDebitSummary.smartSpendingScore.breakdown.billReserveComplianceScore).toBe(30);
    });
  });

  it('5. Isolamento Meu Espaço (Score, Cofre de Economia e Fatura) e exibição canônica Cartão Geral sem strings legadas', async () => {
    seedStep17Workspace({
      installments: [
        {
          id: 'inst-p1-uncarded',
          title: 'Estetoscópio Ana',
          category: 'compras',
          totalAmount: 1000,
          installmentsCount: 5,
          installmentAmount: 200,
          startMonth: '2026-11',
          paidInstallmentsCount: 0,
          active: true,
          paidBy: 'partner1',
          bankName: 'sem_cartao',
        },
        {
          id: 'inst-p2-exclusive',
          title: 'Relógio Privado Bruno',
          category: 'compras',
          totalAmount: 3000,
          installmentsCount: 6,
          installmentAmount: 500,
          startMonth: '2026-11',
          paidInstallmentsCount: 0,
          active: true,
          paidBy: 'partner2',
          bankName: 'card_nubank',
          occurrenceRecords: {
            'inst-p2-occ-2': {
              occurrenceId: 'inst-p2-occ-2',
              installmentNumber: 2,
              competenceMonth: '2026-12',
              dueDate: '2026-12-10',
              amountCents: 50000,
              status: 'antecipado',
              paidAt: '2026-11-10T10:00:00Z',
              discountCents: 40000, // R$ 400 privado do Bruno — não pode vazar no Meu Espaço da Ana
            },
          },
        },
      ],
      v23InstallmentPlans: [
        {
          id: 'inst-p1-uncarded',
          title: 'Estetoscópio Ana',
          installmentAmount: 200,
          currentInstallment: 1,
          totalInstallments: 5,
          startCycleId: '2026_11',
          endCycleId: '2027_03',
          cardId: 'sem_cartao',
        },
        {
          id: 'inst-p2-exclusive',
          title: 'Relógio Privado Bruno',
          installmentAmount: 500,
          currentInstallment: 1,
          totalInstallments: 6,
          startCycleId: '2026_11',
          endCycleId: '2027_04',
          cardId: 'card_nubank',
        },
      ],
      transactions: [
        {
          id: 'tx-p2-1x',
          title: 'Compra 1x Privada Bruno',
          bucket: 'routine',
          amount: 1000,
          cashPriceForArbitrage: 700, // R$ 300 privado Bruno
          date: '2026-11-08',
          paidByUid: 'partner2-uid',
          cycleId: '2026_11',
        },
      ],
    });

    let latest!: FinanceSnapshot;
    const { container } = render(
      <FinanceProvider>
        <Step17Harness onUpdate={(ctx) => (latest = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Estetoscópio Ana')).toBeInTheDocument();
    });

    // Canonicalização: sem 'sem_cartao' / 'default_card' literais e com 'Cartão Geral'
    expect(screen.getAllByText('Cartão Geral').length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/sem_cartao|default_card|10%–20%|Renda 3M|média 3M/i);

    // No modo Casal vê ambos e vê economia de Bruno
    expect(screen.getByText('Relógio Privado Bruno')).toBeInTheDocument();
    expect(latest.creditDebitSummary.economyVaultBreakdown?.total).toBe(700);

    // Alterna para Meu Espaço (Ana = partner1)
    fireEvent.click(screen.getByTestId('toggle-lens-btn'));

    await waitFor(() => {
      expect(latest.viewLens).toBe('individual');
    });

    expect(screen.getByText('Estetoscópio Ana')).toBeInTheDocument();
    expect(screen.queryByText('Relógio Privado Bruno')).toBeNull();
    expect(latest.creditDebitSummary.economyVaultBreakdown?.total).toBe(0);
    expect(screen.getByTestId('economy-vault-total')).toHaveTextContent(/R\$\s*0/);
  });
});
