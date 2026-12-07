import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeScreen } from '../HomeScreen';
import { SettingsScreen } from '../SettingsScreen';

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

const SyncTestHarness: React.FC<{ showSettings?: boolean }> = ({ showSettings = false }) => {
  const { threePotsSummary, smartMonthlyRouting, waterfallResult } = useFinance();

  return (
    <div>
      <span data-testid="ctx-free-cash">{waterfallResult.freeCashInAccountNow}</span>
      <span data-testid="ctx-routing-shield">{smartMonthlyRouting.byPillar.shield}</span>
      <span data-testid="ctx-routing-dreams">{smartMonthlyRouting.byPillar.dreams}</span>
      <span data-testid="ctx-routing-wealth">{smartMonthlyRouting.byPillar.wealth}</span>
      <span data-testid="ctx-pot-shield">{threePotsSummary.shieldPot.marketBalance}</span>
      <span data-testid="ctx-pot-dreams">{threePotsSummary.dreamsPot.marketBalance}</span>
      <span data-testid="ctx-pot-wealth">{threePotsSummary.wealthPot.marketBalance}</span>

      <HomeScreen
        onNavigate={() => {}}
        onOpenExpenseModal={() => {}}
        onOpenIncomeModal={() => {}}
      />

      {showSettings && <SettingsScreen />}
    </div>
  );
};

function seedProtocolXSyncWorkspace() {
  const month = new Date().toISOString().slice(0, 7);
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
          partner1Income: 10000,
          partner2Income: 0,
          themeMode: 'dark',
          accentTheme: 'emerald',
        },
        incomes: [
          {
            id: 'inc-sync-1',
            title: 'Salário Casal',
            amount: 10000,
            date: `${month}-05`,
            recipient: 'partner1',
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

  // Fase B (50.000 de Escudo vs. 10.000 de custo essencial = 5 meses;
  // Bolo Total = 10.000; Meta 10% = 1.000; Livre na Conta Agora inicial = 10.000 - 2.000 = 8.000)
  localStorage.setItem(
    'junto_v23_workspace_v1:guest-default-user',
    JSON.stringify({
      householdConfigPatch: {
        allowanceFloor: 0,
        allowanceCap: 0,
        mandatoryGoalRate: 0.1,
        shieldFloorMonths: 4,
        shieldTargetMonths: 10,
      },
      budgetCycles: {
        [cycleId]: {
          newNetIncome: 10000,
          previousMonthCarryOver: 0,
          totalAvailableCash: 10000,
          mandatoryGoalAmount: 1000,
          housingTotal: 2000,
          essentialFixedTotal: 8000,
          cancelableFixedTotal: 0,
          installmentsTotal: 0,
          groceriesBudget: 0,
          routineBudget: 0,
          unexpectedBufferLimit: 0,
          unexpectedBufferSpent: 0,
          unlockedAllowanceA: 0,
          unlockedAllowanceB: 0,
          boostTransfers: [],
          closingSurplus: 7000,
          surplusRouting: 'carry_over',
        },
      },
      transactions: [
        {
          id: 'tx-sync-rent',
          title: 'Aluguel',
          bucket: 'housing',
          amount: 2000,
          date: `${month}-05`,
          paidByUid: 'guest-default-user',
          cycleId,
        },
        {
          id: 'tx-sync-ess',
          title: 'Plano e Base Essencial',
          bucket: 'fixed_essential',
          amount: 8000,
          date: `${month}-05`,
          paidByUid: 'guest-default-user',
          cycleId,
        },
      ],
      sharedAllowanceExpenses: [],
      myAllowanceExpenses: [],
      myAllowanceWallets: {},
      installmentPlans: [],
      goals: [
        {
          id: 'vault_shield',
          title: 'Escudo de Segurança D+0',
          pillar: 'shield',
          targetAmount: 100000,
          currentAmount: 50000,
          autoAllocateWeight: 50,
          isSystemVault: true,
        },
        {
          id: 'dream-sync-1',
          title: 'Viagem Itália',
          pillar: 'dreams',
          targetAmount: 15000,
          currentAmount: 2000,
          autoAllocateWeight: 25,
          priorityOrder: 1,
        },
        {
          id: 'vault_wealth',
          title: 'Patrimônio & Liberdade Financeira',
          pillar: 'wealth',
          targetAmount: 1000000,
          currentAmount: 10000,
          autoAllocateWeight: 25,
          isSystemVault: true,
        },
      ],
      goalContributions: [],
    })
  );
}

describe('Etapa 12 — Sincronização Total do Protocolo X Cross-Abas', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('alterar proporções da Fase B em SettingsScreen atualiza smartMonthlyRouting e o Passo 1 da HomeScreen ao vivo', async () => {
    seedProtocolXSyncWorkspace();

    render(
      <FinanceProvider>
        <SyncTestHarness showSettings />
      </FinanceProvider>
    );

    // Padrão Fase B (50/25/25) sobre R$ 1.000 -> R$ 500 Escudo / R$ 250 Sonhos / R$ 250 Patrimônio
    expect(screen.getByTestId('ctx-routing-shield')).toHaveTextContent('500');
    expect(screen.getByTestId('ctx-routing-dreams')).toHaveTextContent('250');
    expect(screen.getByTestId('ctx-routing-wealth')).toHaveTextContent('250');

    // Altera Fase B no Estúdio de Estratégia para 40% Escudo / 35% Sonhos / 25% Patrimônio
    fireEvent.change(screen.getByLabelText('Escudo %', { selector: '#px-phaseB-shield' }), {
      target: { value: '40' },
    });
    fireEvent.change(screen.getByLabelText('Sonhos %', { selector: '#px-phaseB-dreams' }), {
      target: { value: '35' },
    });
    fireEvent.change(screen.getByLabelText('Patrim. %', { selector: '#px-phaseB-wealth' }), {
      target: { value: '25' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Salvar Estratégia Protocolo X/i }));

    await waitFor(() => {
      expect(screen.getByTestId('ctx-routing-shield')).toHaveTextContent('400');
      expect(screen.getByTestId('ctx-routing-dreams')).toHaveTextContent('350');
      expect(screen.getByTestId('ctx-routing-wealth')).toHaveTextContent('250');
    });

    const step1Breakdown = screen.getByTestId('step1-protocol-x-breakdown');
    expect(step1Breakdown).toHaveTextContent(/400/);
    expect(step1Breakdown).toHaveTextContent(/350/);
    expect(step1Breakdown).toHaveTextContent(/250/);
  });

  it('bloqueia Executar Rateio Agora quando Livre na Conta Agora é insuficiente', async () => {
    seedProtocolXSyncWorkspace();

    render(
      <FinanceProvider>
        <SyncTestHarness />
      </FinanceProvider>
    );

    expect(screen.getByTestId('ctx-free-cash')).toHaveTextContent('0');
    fireEvent.click(screen.getByRole('button', { name: /Executar Rateio Agora/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/insuficiente/i);
    expect(screen.getByTestId('ctx-pot-shield')).toHaveTextContent('50000');
  });

  it('DepositPiggyModal no modo Piloto Automático Trifásico atualiza os 3 Potes e deduz do Livre na Conta Agora', async () => {
    seedProtocolXSyncWorkspace();
    // Reduz a despesa fixa no storage para ter R$ 6.000 livres no caixa
    const month = new Date().toISOString().slice(0, 7);
    const cycleId = month.replace('-', '_');
    const savedV23 = JSON.parse(
      localStorage.getItem('junto_v23_workspace_v1:guest-default-user') || '{}'
    );
    savedV23.transactions = [
      {
        id: 'tx-sync-rent',
        title: 'Aluguel',
        bucket: 'housing',
        amount: 2000,
        date: `${month}-05`,
        paidByUid: 'guest-default-user',
        cycleId,
      },
      {
        id: 'tx-sync-ess',
        title: 'Plano e Base Essencial',
        bucket: 'fixed_essential',
        amount: 2000,
        date: `${month}-05`,
        paidByUid: 'guest-default-user',
        cycleId,
      },
    ];
    savedV23.goals = savedV23.goals.map((g: { id: string; currentAmount: number }) =>
      g.id === 'vault_shield' ? { ...g, currentAmount: 24000 } : g
    );
    localStorage.setItem(
      'junto_v23_workspace_v1:guest-default-user',
      JSON.stringify(savedV23)
    );

    render(
      <FinanceProvider>
        <SyncTestHarness />
      </FinanceProvider>
    );

    // Livre inicial = 10.000 - 4.000 = 6.000
    expect(screen.getByTestId('ctx-free-cash')).toHaveTextContent('6000');

    // Abre + Aporte Manual pelo Passo 1 da Home (bank={null} -> Piloto Automático Trifásico)
    fireEvent.click(screen.getByRole('button', { name: /\+ Aporte Manual/i }));
    const dialogPreview = screen.getByTestId('deposit-protocol-x-preview');
    expect(dialogPreview).toHaveTextContent(/Piloto Automático/i);

    const amountInput = screen.getByPlaceholderText('0,00');
    fireEvent.change(amountInput, { target: { value: '1000' } });

    fireEvent.click(screen.getByRole('button', { name: /Aplicar no Piloto Automático/i }));

    await waitFor(() => {
      expect(screen.getByTestId('ctx-pot-shield')).toHaveTextContent('24500');
      expect(screen.getByTestId('ctx-pot-dreams')).toHaveTextContent('2250');
      expect(screen.getByTestId('ctx-pot-wealth')).toHaveTextContent('10250');
      expect(screen.getByTestId('ctx-free-cash')).toHaveTextContent('5000');
    });

    // Passo 1 passa para Concluído
    expect(within(screen.getByTestId('cascade-step-1')).getByText('Concluído')).toBeInTheDocument();
  });

  it('Executar Rateio Agora em 1 clique na Home aplica R$ 1.000 nos 3 Potes e atualiza o saldo livre', async () => {
    seedProtocolXSyncWorkspace();
    const month = new Date().toISOString().slice(0, 7);
    const cycleId = month.replace('-', '_');
    const savedV23 = JSON.parse(
      localStorage.getItem('junto_v23_workspace_v1:guest-default-user') || '{}'
    );
    savedV23.transactions = [
      {
        id: 'tx-sync-rent',
        title: 'Aluguel',
        bucket: 'housing',
        amount: 2000,
        date: `${month}-05`,
        paidByUid: 'guest-default-user',
        cycleId,
      },
      {
        id: 'tx-sync-ess',
        title: 'Plano',
        bucket: 'fixed_essential',
        amount: 2000,
        date: `${month}-05`,
        paidByUid: 'guest-default-user',
        cycleId,
      },
    ];
    localStorage.setItem(
      'junto_v23_workspace_v1:guest-default-user',
      JSON.stringify(savedV23)
    );

    render(
      <FinanceProvider>
        <SyncTestHarness />
      </FinanceProvider>
    );

    expect(screen.getByTestId('ctx-free-cash')).toHaveTextContent('6000');

    fireEvent.click(screen.getByRole('button', { name: /Executar Rateio Agora/i }));

    // Com custo essencial de 4.000 e Escudo em 50.000 (12,5m >= 10m), aplica Fase C (0% / 75% / 25%)
    await waitFor(() => {
      expect(screen.getByTestId('ctx-pot-shield')).toHaveTextContent('50000');
      expect(screen.getByTestId('ctx-pot-dreams')).toHaveTextContent('2750');
      expect(screen.getByTestId('ctx-pot-wealth')).toHaveTextContent('10250');
      expect(screen.getByTestId('ctx-free-cash')).toHaveTextContent('5000');
    });
  });
});
