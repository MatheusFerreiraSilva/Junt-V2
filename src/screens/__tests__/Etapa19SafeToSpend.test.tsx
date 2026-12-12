import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
vi.mock('../../lib/v23Firestore', async (original) => {
  const actual = await original<typeof import('../../lib/v23Firestore')>();
  return {
    ...actual,
    upsertBudgetCycleRemote: vi.fn().mockResolvedValue(undefined),
    subscribeHouseholdWorkspace: vi.fn().mockReturnValue(() => {}),
  };
});

import { FinanceProvider, useFinance } from '../../context/FinanceContext';
import { SafeToSpendCard } from '../../components/cards/SafeToSpendCard';

type FinanceSnapshot = ReturnType<typeof useFinance>;

const Harness: React.FC<{
  onUpdate: (ctx: FinanceSnapshot) => void;
  children?: React.ReactNode;
}> = ({ onUpdate, children }) => {
  const ctx = useFinance();
  React.useEffect(() => {
    onUpdate(ctx);
  });
  return <>{children}</>;
};

function seedLayer4Workspace(options?: {
  groceriesSpent?: number;
  routineSpent?: number;
  bufferSpent?: number;
  reservedVaultAmount?: number;
}) {
  const todayMonth = new Date().toISOString().slice(0, 7);
  const todayCycle = todayMonth.replace('-', '_');
  const todayISO = `${todayMonth}-10`;

  localStorage.setItem(
    'junto_app_financeiro_state_v5:local',
    JSON.stringify({
      version: 1,
      coupleId: null,
      state: {
        appMode: 'casal',
        currentMonth: todayMonth,
        profile: {
          partner1Name: 'Ana',
          partner2Name: 'Bruno',
          partner1Income: 12000,
          partner2Income: 8000,
          partner1Career: { stage: 'atuacao' },
          partner2Career: { stage: 'atuacao' },
          themeMode: 'dark',
          accentTheme: 'emerald',
        },
        incomes: [
          {
            id: 'inc-1',
            description: 'Salário Ana',
            amount: 12000,
            date: `${todayMonth}-05`,
            recipient: 'partner1',
            type: 'salario',
            status: 'received',
          },
          {
            id: 'inc-2',
            description: 'Salário Bruno',
            amount: 8000,
            date: `${todayMonth}-05`,
            recipient: 'partner2',
            type: 'salario',
            status: 'received',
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

  const transactions: Array<Record<string, unknown>> = [];
  if ((options?.groceriesSpent ?? 0) > 0) {
    transactions.push({
      id: 'tx-groc',
      cycleId: todayCycle,
      bucket: 'groceries',
      title: 'Supermercado do Mês',
      amount: options!.groceriesSpent,
      date: todayISO,
      paidByUid: 'guest-default-user',
    });
  }
  if ((options?.routineSpent ?? 0) > 0) {
    transactions.push({
      id: 'tx-rout',
      cycleId: todayCycle,
      bucket: 'routine',
      title: 'Uber e Farmácia',
      amount: options!.routineSpent,
      date: todayISO,
      paidByUid: 'guest-default-user',
    });
  }
  if ((options?.bufferSpent ?? 0) > 0) {
    transactions.push({
      id: 'tx-buf',
      cycleId: todayCycle,
      bucket: 'buffer',
      title: 'Imprevisto',
      amount: options!.bufferSpent,
      date: todayISO,
      paidByUid: 'guest-default-user',
    });
  }

  const billReserveVault: Array<Record<string, unknown>> = [];
  if ((options?.reservedVaultAmount ?? 0) > 0) {
    transactions.push({
      id: 'tx-groc-1x',
      cycleId: todayCycle,
      bucket: 'groceries',
      title: 'Feira no Crédito 1x',
      amount: options!.reservedVaultAmount,
      date: todayISO,
      paidByUid: 'guest-default-user',
      billReserveId: 'vault-1x',
    });
    billReserveVault.push({
      id: 'vault-1x',
      cardId: 'default_card',
      expenseId: 'tx-groc-1x',
      title: 'Feira no Crédito 1x',
      amount: options!.reservedVaultAmount,
      purchaseDate: todayISO,
      closingMonth: todayMonth,
      dueDate: `${todayMonth}-20`,
      status: 'reserved',
    });
  }

  localStorage.setItem(
    'junto_v23_workspace_v1:guest-default-user',
    JSON.stringify({
      householdConfigPatch: {
        memberUids: ['guest-default-user', 'partner-b'],
        cycleStartDay: 1,
        routineCapRate: 0.15,
      },
      preferences: {
        defaultGroceriesBudget: 1500,
        defaultRoutineBudget: 1000,
        defaultBufferLimit: 500,
        wave2Day: 15,
      },
      budgetCycles: {
        [todayCycle]: {
          newNetIncome: 20000,
          previousMonthCarryOver: 0,
          totalAvailableCash: 20000,
          mandatoryGoalAmount: 2000,
          housingTotal: 0,
          essentialFixedTotal: 0,
          cancelableFixedTotal: 0,
          installmentsTotal: 0,
          groceriesBudget: 1500,
          routineBudget: 1000,
          unexpectedBufferLimit: 500,
          unexpectedBufferSpent: 0,
          unlockedAllowanceA: 0,
          unlockedAllowanceB: 0,
          boostTransfers: [],
          closingSurplus: 18000,
          surplusRouting: 'carry_over',
        },
      },
      transactions,
      billReserveVault,
    })
  );
}

describe('Etapa 19 — SafeToSpendCard + FinanceContext (Protocolo D.3)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('displays Layer 4 Safe-to-Spend pace, includes reserved Crédito 1x without double-count, and switches to Meu Espaço', async () => {
    seedLayer4Workspace({
      groceriesSpent: 400,
      routineSpent: 200,
      reservedVaultAmount: 300,
    });

    let latestCtx!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latestCtx = ctx)}>
          <SafeToSpendCard />
        </Harness>
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('safe-to-spend-card')).toBeInTheDocument();
      // groceries = 400 direto + 300 Crédito 1x no Cofre = 700
      expect(latestCtx.layer4SafeToSpend.envelopes.groceries.spentToDate).toBe(700);
      expect(latestCtx.layer4SafeToSpend.credit1xReservedTotal).toBe(300);
      expect(latestCtx.layer4SafeToSpend.totalAllocatedBudget).toBe(3000);
      expect(latestCtx.layer4SafeToSpend.totalSpentToDate).toBe(900);
    });

    act(() => {
      latestCtx.setViewLens('individual');
    });

    await waitFor(() => {
      // Partner 1 conservative share = 12000 / 20000 = 0.6 -> 3000 * 0.6 = 1800
      expect(latestCtx.layer4SafeToSpend.scope).toBe('individual');
      expect(latestCtx.layer4SafeToSpend.totalAllocatedBudget).toBe(1800);
      expect(latestCtx.layer4SafeToSpend.totalSpentToDate).toBe(540);
    });
  });

  it('applies 1-click Layer 4 auto-rebalance from Buffer and Routine without changing total Layer 4 cap or personal allowance', async () => {
    seedLayer4Workspace({
      groceriesSpent: 2100, // +600 acima de 1500
      routineSpent: 300, // 700 livres
      bufferSpent: 0, // 500 livres
    });

    let latestCtx!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latestCtx = ctx)}>
          <SafeToSpendCard />
        </Harness>
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('layer4-rebalance-banner')).toBeInTheDocument();
      expect(latestCtx.layer4SafeToSpend.reallocation.totalOverspend).toBe(600);
      expect(latestCtx.layer4SafeToSpend.reallocation.coveredByBuffer).toBe(500);
      expect(latestCtx.layer4SafeToSpend.reallocation.coveredBySibling).toBe(100);
    });

    const allowanceBefore =
      latestCtx.waterfallResult.closingLedgers.walletA.walletRecord.closingBalance;

    fireEvent.click(
      screen.getByRole('button', { name: /Aplicar Auto-Balanceamento/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Rebalanceamento de .* aplicado dentro da Camada 4/i)
      ).toBeInTheDocument();
      expect(latestCtx.layer4SafeToSpend.envelopes.groceries.allocatedBudget).toBe(2100);
      expect(latestCtx.layer4SafeToSpend.envelopes.buffer.allocatedBudget).toBe(0);
      expect(latestCtx.layer4SafeToSpend.envelopes.routine.allocatedBudget).toBe(900);
      expect(latestCtx.layer4SafeToSpend.totalAllocatedBudget).toBe(3000);
      expect(latestCtx.layer4SafeToSpend.reallocation.hasOverspend).toBe(false);
      expect(
        latestCtx.waterfallResult.closingLedgers.walletA.walletRecord.closingBalance
      ).toBe(allowanceBefore);
    });
  });
});
