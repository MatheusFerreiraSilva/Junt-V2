import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeScreen } from '../HomeScreen';
import { TransactionHistoryScreen } from '../TransactionHistoryScreen';
import { DepositPiggyModal } from '../../components/modals/DepositPiggyModal';
import { ExpenseModal } from '../../components/modals/ExpenseModal';
import type { SavingsPiggyBank } from '../../types/finance';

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

const Harness: React.FC<{ showHistory?: boolean }> = ({ showHistory = false }) => {
  const { state, waterfallResult, contributeToV23Goal, editExpense } = useFinance();
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [depositBank, setDepositBank] = useState<SavingsPiggyBank | null>(null);

  return (
    <div>
      <span data-testid="wf-pool">{waterfallResult.totalMonthPool}</span>
      <span data-testid="wf-allocated">{waterfallResult.totalAllocatedOrSpent}</span>
      <span data-testid="wf-free">{waterfallResult.freeCashInAccountNow}</span>
      <span data-testid="wf-structure">{waterfallResult.guards.structure.actualStructureTotal}</span>

      <button
        type="button"
        onClick={() => setDepositBank(state.piggyBanks[0] || null)}
      >
        Abrir Depósito Escudo
      </button>
      <button
        type="button"
        onClick={() => void contributeToV23Goal('goal-shield', 350, 'mandatory_10_percent')}
      >
        Aportar Meta v2.3
      </button>
      <button
        type="button"
        onClick={() => editExpense('exp-legacy-1', { amount: 600 })}
      >
        Editar Gasto Legado
      </button>

      <HomeScreen
        onNavigate={() => {}}
        onOpenExpenseModal={() => setExpenseModalOpen(true)}
        onOpenIncomeModal={() => {}}
        onOpenInstallmentModal={() => {}}
        onOpenDepositModal={() => {}}
      />

      {showHistory && <TransactionHistoryScreen onOpenExpenseModal={() => {}} />}

      <ExpenseModal
        isOpen={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
      />

      <DepositPiggyModal
        isOpen={Boolean(depositBank)}
        onClose={() => setDepositBank(null)}
        bank={depositBank}
      />
    </div>
  );
};

function seedLiquidityWorkspace(options?: { withLegacyExpense?: boolean }) {
  const month = '2026-11';
  const legacyExpenses = options?.withLegacyExpense
    ? [
        {
          id: 'exp-legacy-1',
          description: 'Conta de Luz',
          amount: 400,
          date: `${month}-06`,
          category: 'moradia',
          nature: 'fixa',
          priority: 'essencial',
          paidBy: 'couple',
          fundingSource: 'month_budget',
        },
      ]
    : [];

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
          partner2Name: 'Ana',
          partner1Income: 3500,
          partner2Income: 0,
          themeMode: 'dark',
          accentTheme: 'emerald',
        },
        incomes: [
          {
            id: 'inc-1',
            title: 'Salário Líquido',
            amount: 3500,
            date: `${month}-05`,
            recipient: 'partner1',
            status: 'received',
          },
        ],
        expenses: legacyExpenses,
        installments: [],
        medicalShifts: [],
        piggyBanks: [
          {
            id: 'piggy-shield',
            name: 'Escudo de Segurança',
            emoji: '🛡️',
            currentAmount: 1000,
            targetAmount: 10000,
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
        allowanceFloor: 0,
        allowanceCap: 0,
        mandatoryGoalRate: 0.1,
      },
      budgetCycles: {
        '2026_11': {
          newNetIncome: 3500,
          previousMonthCarryOver: 0,
          totalAvailableCash: 3500,
          mandatoryGoalAmount: 350,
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
          closingSurplus: 3150,
          surplusRouting: 'carry_over',
        },
      },
      transactions: [],
      sharedAllowanceExpenses: [],
      myAllowanceExpenses: [],
      myAllowanceWallets: {},
      installmentPlans: [],
      goals: [
        {
          id: 'goal-shield',
          title: 'Escudo de Emergência',
          pillar: 'shield',
          targetAmount: 10000,
          currentAmount: 1000,
          autoAllocateWeight: 100,
        },
      ],
      goalContributions: [],
    })
  );
}

describe('Etapa 5 — Liquidez Real-Time (Bolo Total vs. Livre na Conta Agora) & Reatividade Cross-Abas', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('exibe os 3 números sincronizados + 4 passos e reage a aporte no cofrinho e lançamento na Estrutura', async () => {
    seedLiquidityWorkspace();
    render(
      <FinanceProvider>
        <Harness />
      </FinanceProvider>
    );

    // Estado inicial: Bolo R$ 3.500 | Já Alocado R$ 0 | Livre na Conta Agora R$ 3.500
    expect(screen.getByTestId('total-month-pool-value')).toHaveTextContent(/R\$\s*3\.500/);
    expect(screen.getByTestId('total-allocated-spent-value')).toHaveTextContent(/R\$\s*0/);
    expect(screen.getByTestId('free-cash-now-value')).toHaveTextContent(/R\$\s*3\.500/);

    expect(screen.getByTestId('cascade-step-1')).toHaveTextContent(/Pagar-se Primeiro \(10% Obrigatório\)/i);
    expect(screen.getByTestId('cascade-step-1')).toHaveTextContent(/Falta alocar/i);
    expect(screen.getByTestId('cascade-step-2')).toHaveTextContent(/Estrutura de Vida \(Teto Máximo 60%\)/i);
    expect(screen.getByTestId('cascade-step-3')).toHaveTextContent(/Mesadas Híbridas Sem Vigilância/i);
    expect(screen.getByTestId('cascade-step-4')).toHaveTextContent(/Sobra Livre & Fechamento do Ciclo/i);

    // 1) Usuário guarda R$ 350 no Cofrinho (DepositPiggyModal)
    fireEvent.click(screen.getByRole('button', { name: /Abrir Depósito Escudo/i }));
    const piggyInput = screen.getByPlaceholderText('0,00');
    fireEvent.change(piggyInput, { target: { value: '350' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar no Cofrinho/i }));

    await waitFor(() => {
      expect(screen.getByTestId('total-allocated-spent-value')).toHaveTextContent(/R\$\s*350/);
    });
    expect(screen.getByTestId('total-month-pool-value')).toHaveTextContent(/R\$\s*3\.500/);
    expect(screen.getByTestId('free-cash-now-value')).toHaveTextContent(/R\$\s*3\.150/);
    expect(screen.getByTestId('cascade-step-1')).toHaveTextContent(/Concluído/i);

    // 2) Usuário lança R$ 1.500 de Supermercado via ExpenseModal (+ Lançar Gasto no Passo 2)
    fireEvent.click(screen.getByRole('button', { name: /^\+ Lançar Gasto$/i }));
    const amountInput = screen.getByLabelText(/Valor \(R\$\)/i);
    fireEvent.change(amountInput, { target: { value: '1500' } });
    const titleInput = screen.getByLabelText(/Descrição/i);
    fireEvent.change(titleInput, { target: { value: 'Supermercado do Mês' } });
    fireEvent.click(screen.getByRole('button', { name: /Compra do Mês/i }));
    fireEvent.click(screen.getByRole('button', { name: /Registrar Lançamento/i }));

    await waitFor(() => {
      expect(screen.getByTestId('total-allocated-spent-value')).toHaveTextContent(/R\$\s*1\.850/);
    });
    expect(screen.getByTestId('total-month-pool-value')).toHaveTextContent(/R\$\s*3\.500/);
    expect(screen.getByTestId('free-cash-now-value')).toHaveTextContent(/R\$\s*1\.650/);
    expect(screen.getByTestId('wf-structure')).toHaveTextContent('1500');
  });

  it('sincroniza aporte v2.3 de meta e edição/exclusão de gasto da Estrutura com recálculo imediato na Home', async () => {
    seedLiquidityWorkspace({ withLegacyExpense: true });
    render(
      <FinanceProvider>
        <Harness showHistory />
      </FinanceProvider>
    );

    // Começa com R$ 400 gastos na Estrutura
    expect(screen.getByTestId('total-allocated-spent-value')).toHaveTextContent(/R\$\s*400/);
    expect(screen.getByTestId('free-cash-now-value')).toHaveTextContent(/R\$\s*3\.100/);

    // Aporte direto via contributeToV23Goal (Investimentos)
    fireEvent.click(screen.getByRole('button', { name: /Aportar Meta v2\.3/i }));
    await waitFor(() => {
      expect(screen.getByTestId('total-allocated-spent-value')).toHaveTextContent(/R\$\s*750/);
    });
    expect(screen.getByTestId('free-cash-now-value')).toHaveTextContent(/R\$\s*2\.750/);
    expect(screen.getByTestId('cascade-step-1')).toHaveTextContent(/Concluído/i);

    // Edição do gasto de R$ 400 -> R$ 600
    fireEvent.click(screen.getByRole('button', { name: /Editar Gasto Legado/i }));
    await waitFor(() => {
      expect(screen.getByTestId('total-allocated-spent-value')).toHaveTextContent(/R\$\s*950/);
    });
    expect(screen.getByTestId('free-cash-now-value')).toHaveTextContent(/R\$\s*2\.550/);

    // Exclusão no Extrato devolve R$ 600 ao Livre na Conta Agora
    const contaDeLuzEl = screen.getByText('Conta de Luz');
    const rowEl = contaDeLuzEl.closest('.py-3\\.5') as HTMLElement | null;
    const deleteBtn = rowEl
      ? (rowEl.querySelector('button[title="Excluir ou estornar"]') as HTMLElement)
      : screen.getAllByTitle('Excluir ou estornar')[0];
    fireEvent.click(deleteBtn);
    await waitFor(() => {
      expect(screen.getByTestId('total-allocated-spent-value')).toHaveTextContent(/R\$\s*350/);
    });
    expect(screen.getByTestId('free-cash-now-value')).toHaveTextContent(/R\$\s*3\.150/);
  });
});
