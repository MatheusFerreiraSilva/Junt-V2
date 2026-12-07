import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BillReserveVaultCard } from '../../components/cards/BillReserveVaultCard';
import { ProgrammedPurchasesCard } from '../../components/cards/ProgrammedPurchasesCard';
import { GoalsScreen } from '../../screens/GoalsScreen';
import { calculateSmartMonthlyRouting } from '../../domain/shieldEngine';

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
  showBillVaultCard?: boolean;
  showGoalsScreen?: boolean;
  showProgrammedCard?: boolean;
}> = ({
  onUpdate,
  showBillVaultCard = false,
  showGoalsScreen = false,
  showProgrammedCard = false,
}) => {
  const ctx = useFinance();
  React.useEffect(() => {
    onUpdate(ctx);
  });

  return (
    <div>
      <span data-testid="free-cash">{ctx.waterfallResult.freeCashInAccountNow}</span>
      <span data-testid="bill-reserve-balance">{ctx.billReserveVaultBalance}</span>
      <span data-testid="programmed-locked-balance">{ctx.programmedPurchaseLockedBalance}</span>
      <span data-testid="actual-structure">{ctx.waterfallResult.guards.structure.actualStructureTotal}</span>

      {showBillVaultCard && (
        <BillReserveVaultCard
          billReserveVault={ctx.billReserveVault}
          billReserveVaultBalance={ctx.billReserveVaultBalance}
          creditCards={ctx.householdConfig.creditCards}
          expenses={ctx.state.expenses}
          viewLens={ctx.viewLens}
          myPartnerRole="partner1"
          myUid={ctx.currentUser?.uid || 'partner1-uid'}
          onSettleEntry={ctx.settleBillReserveEntry}
          onSettleGroup={ctx.settleBillReserveGroup}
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

      {showGoalsScreen && <GoalsScreen />}
    </div>
  );
};

function seedWorkspace(options?: {
  month?: string;
  goals?: Array<Record<string, unknown>>;
}) {
  const month = options?.month ?? '2026-12';
  const cycleId = month.replace('-', '_');
  const nextMonth = '2027-01';
  const nextCycleId = '2027_01';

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
          partner1Income: 5000,
          partner2Income: 5000,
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
            date: '2026-12-05',
            recipient: 'both',
            type: 'salary',
            status: 'confirmed',
          },
          {
            id: 'inc-jan',
            description: 'Salário Casal Jan',
            amount: 10000,
            date: '2027-01-05',
            recipient: 'both',
            type: 'salary',
            status: 'confirmed',
          },
        ],
        expenses: [],
        installments: [],
        medicalShifts: [],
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
            closingDay: 1,
            dueDay: 10,
            limitAmount: 20000,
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
        [nextCycleId]: {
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
    })
  );
}

describe('Protocolo Y v4 Parte 2 — Cofre de Fatura (Crédito 1x) & Compras Programadas (Pote 2A)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('Cenário 1: Crédito 1x de R$ 300 em Dez/2026 fecha/vence em Jan/2027, trava caixa 1x e quita sem dupla contagem', async () => {
    seedWorkspace({ month: '2026-12' });
    let latest!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latest = ctx)} showBillVaultCard />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);
    });

    act(() => {
      latest.addExpense({
        description: 'Farmácia e Mercado 1x',
        amount: 300,
        category: 'comida',
        date: '2026-12-20',
        paidBy: 'both',
        paymentMethod: 'credit',
        cardId: 'card_nubank',
      });
    });

    await waitFor(() => {
      expect(latest.billReserveVault).toHaveLength(1);
    });

    const entry = latest.billReserveVault[0];
    expect(entry.status).toBe('reserved');
    expect(entry.closingMonth).toBe('2027-01');
    expect(entry.dueDate).toBe('2027-01-10');
    expect(entry.amount).toBe(300);

    // Livre na Conta Agora reduz exatamente R$ 300 (sem dupla contagem com actualStructureTotal)
    expect(latest.billReserveVaultBalance).toBe(300);
    expect(latest.waterfallResult.guards.structure.actualStructureTotal).toBe(0);
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(9700);

    // Virada para Jan/2027 antes da quitação mantém o lock da fatura
    act(() => {
      latest.setCurrentMonth('2027-01');
    });

    await waitFor(() => {
      expect(latest.state.currentMonth).toBe('2027-01');
    });
    expect(latest.billReserveVaultBalance).toBe(300);
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(9700);

    // Usuário clica em Quitar Fatura -> Confirmar Quitação
    const settleBtn = screen.getByRole('button', { name: /Quitar Fatura/i });
    fireEvent.click(settleBtn);
    const confirmBtn = screen.getByRole('button', { name: /Confirmar Quitação/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(latest.billReserveVault[0].status).toBe('settled');
    });

    // Em Jan/2027, Cofre zera e não há dupla dedução do valor
    expect(latest.billReserveVaultBalance).toBe(0);
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);

    // Em Dez/2026, a compra quitada fica contabilizada normalmente na Estrutura de Dezembro (1x)
    act(() => {
      latest.setCurrentMonth('2026-12');
    });
    await waitFor(() => {
      expect(latest.state.currentMonth).toBe('2026-12');
    });
    expect(latest.billReserveVaultBalance).toBe(0);
    expect(latest.waterfallResult.guards.structure.actualStructureTotal).toBe(300);
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(9700);
  });

  it('Cenário 2: Editar Crédito 1x para Pix ou excluir a despesa estorna imediatamente a reserva no Cofre de Fatura', async () => {
    seedWorkspace({ month: '2026-12' });
    let latest!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latest = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);
    });

    // Cria despesa Crédito 1x de R$ 250
    act(() => {
      latest.addExpense({
        description: 'Livro Técnico',
        amount: 250,
        category: 'profissional',
        date: '2026-12-10',
        paidBy: 'partner1',
        paymentMethod: 'credit',
        cardId: 'card_nubank',
      });
    });

    await waitFor(() => {
      expect(latest.billReserveVaultBalance).toBe(250);
    });
    const expId = latest.state.expenses[0].id;

    // Edita para Pix -> estorna reserva do cofre e contabiliza normalmente na Estrutura (sem duplicar)
    act(() => {
      latest.editExpense(expId, { paymentMethod: 'pix' });
    });

    await waitFor(() => {
      expect(latest.billReserveVault).toHaveLength(0);
    });
    expect(latest.billReserveVaultBalance).toBe(0);
    expect(latest.waterfallResult.guards.structure.actualStructureTotal).toBe(250);
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(9750);

    // Volta para Crédito 1x e depois exclui a despesa -> limpa completamente cofre e estrutura
    act(() => {
      latest.editExpense(expId, { paymentMethod: 'credit' });
    });
    await waitFor(() => {
      expect(latest.billReserveVaultBalance).toBe(250);
    });

    act(() => {
      latest.deleteExpense(expId);
    });
    await waitFor(() => {
      expect(latest.billReserveVault).toHaveLength(0);
    });
    expect(latest.billReserveVaultBalance).toBe(0);
    expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);
  });

  it('Cenário 3: Ciclo completo de ProgrammedPurchaseEnvelope (R$ 4.000, blindagem no Pote 2A e compra no Pix sem estourar orçamento mensal)', async () => {
    seedWorkspace({
      month: '2026-12',
      goals: [
        {
          id: 'vault_shield',
          title: 'Escudo de Segurança',
          pillar: 'shield',
          targetAmount: 40000,
          currentAmount: 25000,
          totalPrincipalContributed: 25000,
          totalYieldEarned: 0,
          isSystemVault: true,
        },
        {
          id: 'goal_dream_viagem',
          title: 'Viagem Europa',
          pillar: 'dreams',
          targetAmount: 15000,
          currentAmount: 1500,
          totalPrincipalContributed: 1500,
          totalYieldEarned: 0,
          priorityOrder: 1,
        },
      ],
    });

    let latest!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latest = ctx)} showGoalsScreen />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.threePotsSummary.dreamsPot.marketBalance).toBe(1500);
    });

    // Cria Compra Programada de R$ 4.000
    let createdEnvId = '';
    await act(async () => {
      const env = await latest.createProgrammedPurchase({
        title: 'MacBook Pro Clínico',
        targetAmount: 4000,
        targetMonths: 4,
        cashDiscountPct: 10,
        category: 'profissional',
      });
      createdEnvId = env.id!;
    });

    // Aporta R$ 1.000 de Pote 2 Livre (Sonhos) e R$ 3.000 do Caixa Livre
    await act(async () => {
      await latest.fundProgrammedPurchase(createdEnvId, 1000, 'pot2_free');
      await latest.fundProgrammedPurchase(createdEnvId, 3000, 'free_cash');
    });

    await waitFor(() => {
      expect(latest.programmedPurchaseLockedBalance).toBe(4000);
    });

    // Pote 2 separa explicitamente Livre para Sonhos (R$ 500) vs Carimbado 2A (R$ 4.000)
    expect(latest.threePotsSummary.dreamsPot.dreamsFreeForQueueBalance).toBe(500);
    expect(latest.threePotsSummary.dreamsPot.programmedPurchaseLockedBalance).toBe(4000);
    expect(latest.threePotsSummary.dreamsPot.marketBalance).toBe(4500);

    // Roteamento automático de Sonhos (calculateSmartMonthlyRouting) só vê a meta da fila ('goal_dream_viagem') e jamais invade Pote 2A
    const routing = calculateSmartMonthlyRouting({
      investableAmount: 1000,
      goals: latest.v23PillarGoals,
      shieldHealth: latest.shieldHealth,
      policy: latest.investmentPolicy,
    });
    expect(
      routing.goalAllocations.every((a) => a.goalId !== createdEnvId)
    ).toBe(true);

    // UI da GoalsScreen mostra separação no Pote 2 e botão "Meta Atingida — Comprar no Pix Agora"
    expect(screen.getByTestId('pot-dreams-free-queue').textContent).toContain('500');
    expect(screen.getByTestId('pot-dreams-programmed-locked').textContent).toContain('4.000');

    const pixButton = screen.getByRole('button', {
      name: /Meta Atingida — Comprar no Pix Agora/i,
    });
    fireEvent.click(pixButton);

    await waitFor(() => {
      expect(latest.programmedPurchases[0].status).toBe('purchased');
    });
    expect(latest.programmedPurchaseLockedBalance).toBe(0);
    // Compra via Pote 2A concluída no Pix não infla orçamento variável mensal
    expect(latest.waterfallResult.guards.structure.actualStructureTotal).toBe(0);
  });

  it('Cenário 4: Lente Nós vs. Meu Espaço filtra a fração correta no Cofre de Fatura e no creditDebitSummary', async () => {
    seedWorkspace({ month: '2026-12' });
    let latest!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latest = ctx)} showBillVaultCard />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(latest.waterfallResult.freeCashInAccountNow).toBe(10000);
    });

    // 1 compra 50/50 (R$ 400 -> R$ 200 cada) e 1 compra 100% do Parceiro 2 (R$ 200 -> R$ 0 para Parceiro 1)
    act(() => {
      latest.addExpense({
        description: 'Supermercado Compartilhado',
        amount: 400,
        category: 'comida',
        date: '2026-12-12',
        paidBy: 'both',
        paymentMethod: 'credit',
        cardId: 'card_nubank',
      });
      latest.addExpense({
        description: 'Estetoscópio Parceira',
        amount: 200,
        category: 'profissional',
        date: '2026-12-14',
        paidBy: 'partner2',
        paymentMethod: 'credit',
        cardId: 'card_nubank',
      });
    });

    await waitFor(() => {
      expect(latest.billReserveVaultBalance).toBe(600);
    });

    const cardEl = screen.getByTestId('bill-reserve-vault-card');
    expect(within(cardEl).getByTestId('bill-reserve-vault-total').textContent).toContain('600');
    expect(latest.creditDebitSummary.scope).toBe('couple');

    // Troca para lente individual ("Meu Espaço")
    act(() => {
      latest.setViewLens('individual');
    });

    await waitFor(() => {
      expect(latest.viewLens).toBe('individual');
    });

    // Parceiro 1 enxerga somente R$ 200,00 (50% de R$ 400; R$ 0 dos R$ 200 exclusivos de partner2)
    expect(within(cardEl).getByTestId('bill-reserve-vault-total').textContent).toContain('200');
    expect(latest.creditDebitSummary.scope).toBe('individual');
  });
});
