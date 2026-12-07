import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeScreen } from '../HomeScreen';
import { MedicalShiftsScreen } from '../MedicalShiftsScreen';
import { TransactionHistoryScreen } from '../TransactionHistoryScreen';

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

const HarnessWithTabs: React.FC<{ onNavigate?: (screen: string) => void }> = ({ onNavigate }) => {
  const { viewLens, state } = useFinance();
  return (
    <div>
      <span data-testid="active-lens">{viewLens}</span>
      <span data-testid="active-month">{state.currentMonth}</span>
      <HomeScreen
        onNavigate={(screenName) => onNavigate?.(screenName)}
        onOpenExpenseModal={() => {}}
        onOpenIncomeModal={() => {}}
        onOpenInstallmentModal={() => {}}
        onOpenDepositModal={() => {}}
      />
      <MedicalShiftsScreen />
      <TransactionHistoryScreen onOpenExpenseModal={() => {}} />
    </div>
  );
};

function seedLocalWorkspace() {
  const month = '2026-11';
  const stateData = {
    appMode: 'casal',
    currentMonth: month,
    profile: {
      partner1Name: 'Matheus',
      partner2Name: 'Ana',
      partner1Income: 15000,
      partner2Income: 10000,
      themeMode: 'dark',
      accentTheme: 'emerald',
    },
    incomes: [
      {
        id: 'inc-1',
        title: 'Salário Matheus',
        amount: 15000,
        date: `${month}-05`,
        recipient: 'partner1',
        status: 'received',
      },
      {
        id: 'inc-2',
        title: 'Salário Ana',
        amount: 10000,
        date: `${month}-05`,
        recipient: 'partner2',
        status: 'received',
      },
    ],
    expenses: [],
    installments: [],
    medicalShifts: [
      {
        id: 'sh-1',
        partner: 'partner1',
        hospitalName: 'Hospital Albert Einstein',
        sector: 'vermelha',
        contractType: 'pj',
        dateWorked: `${month}-10`,
        estimatedPayDate: `${month}-25`,
        hours: 12,
        grossValue: 2400,
        netValue: 2200,
        status: 'pending',
      },
      {
        id: 'sh-2',
        partner: 'partner2',
        hospitalName: 'Hospital Sírio-Libanês',
        sector: 'porta',
        contractType: 'pj',
        dateWorked: `${month}-12`,
        estimatedPayDate: `${month}-28`,
        hours: 24,
        grossValue: 4000,
        netValue: 3800,
        status: 'pending',
      },
    ],
    piggyBanks: [],
    pendingConfirmations: [],
    cashBalanceAnchors: [],
  };

  localStorage.setItem(
    'junto_app_financeiro_state_v5:local',
    JSON.stringify({
      version: 1,
      coupleId: null,
      state: stateData,
      baseline: {},
      headerBaseline: null,
    })
  );

  localStorage.setItem(
    'junto_v23_workspace_v1:guest-default-user',
    JSON.stringify({
      budgetCycles: {
        '2026_11': {
          newNetIncome: 25000,
          previousMonthCarryOver: 1500,
          totalAvailableCash: 26500,
          mandatoryGoalAmount: 2500,
          housingTotal: 5000,
          essentialFixedTotal: 2000,
          cancelableFixedTotal: 300,
          installmentsTotal: 0,
          groceriesBudget: 2500,
          routineBudget: 1800,
          unexpectedBufferLimit: 1000,
          unexpectedBufferSpent: 0,
          unlockedAllowanceA: 600,
          unlockedAllowanceB: 600,
          boostTransfers: [],
          closingSurplus: 11200,
          surplusRouting: 'carry_over',
        },
      },
      transactions: [
        {
          id: 'tx-p1',
          title: 'Mercado do mês',
          bucket: 'groceries',
          amount: 1200,
          date: `${month}-08`,
          paidByUid: 'guest-default-user',
          cycleId: '2026_11',
        },
      ],
      sharedAllowanceExpenses: [],
      myAllowanceExpenses: [
        {
          id: 'solo-1',
          title: 'Livro de Cardiologia',
          amount: 180,
          date: `${month}-09`,
          cycleId: '2026_11',
        },
      ],
      myAllowanceWallets: {},
      installmentPlans: [],
      goals: [],
      goalContributions: [],
    })
  );
}

describe('Protocolo D.0 + D.6 — Novo Topo Executivo & Seletor de Lente (Nós vs. Meu Espaço)', () => {
  beforeEach(() => {
    localStorage.clear();
    seedLocalWorkspace();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('renderiza o Topo Executivo com monogramas, Disponibilidade Total, Cascata 60/30/10, Plantões a Receber e Minha Mesada Livre sem avatares', () => {
    const onNavigate = vi.fn();
    render(
      <FinanceProvider>
        <HomeScreen
          onNavigate={onNavigate}
          onOpenExpenseModal={() => {}}
          onOpenIncomeModal={() => {}}
          onOpenInstallmentModal={() => {}}
          onOpenDepositModal={() => {}}
        />
      </FinanceProvider>
    );

    expect(screen.getByText(/Olá, Matheus/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Livre na Conta Agora/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Bolo Total do Mês/i)).toBeInTheDocument();
    expect(screen.getByText(/Já Alocado \/ Gasto/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Barra segmentada da execução do Bolo do Mês/i })).toBeInTheDocument();
    expect(screen.getByText(/Roteiro da Cascata 60 \/ 30 \/ 10/i)).toBeInTheDocument();
    expect(screen.getByText(/Plantões a Receber/i)).toBeInTheDocument();
    expect(screen.getByText(/Minha Mesada Livre/i)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Monograma de Matheus' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Monograma de Ana' })).toBeInTheDocument();

    // Zero avatares / bonequinhos
    expect(document.querySelector('img[src*="avatar"]')).toBeNull();

    // Navegação pelos mini-cards preserva o mês selecionado
    fireEvent.click(screen.getByRole('button', { name: /Plantões a Receber/i }));
    expect(onNavigate).toHaveBeenCalledWith('shifts');

    fireEvent.click(screen.getByRole('button', { name: /Minha Mesada Livre/i }));
    expect(onNavigate).toHaveBeenCalledWith('couple_hub');
  });

  it('alterna entre Nós e Meu Espaço atualizando cards da Home, persistindo em localStorage e filtrando Extrato e Plantões', () => {
    render(
      <FinanceProvider>
        <HarnessWithTabs />
      </FinanceProvider>
    );

    const nosBtn = screen.getByRole('button', { name: /^Nós$/i });
    const individualBtn = screen.getByRole('button', { name: /^Meu Espaço$/i });

    expect(nosBtn).toHaveAttribute('aria-pressed', 'true');
    expect(individualBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(individualBtn);

    expect(screen.getByTestId('active-lens')).toHaveTextContent('individual');
    expect(individualBtn).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('junto_view_lens:guest-default-user')).toBe('individual');

    // Modo B exibe os ganhos individuais, horas de plantão e carteira privada sem expor a mesada do par
    expect(screen.getByText(/MEUS GANHOS LÍQUIDOS NO MÊS/i)).toBeInTheDocument();
    expect(screen.getByText(/12h de plantão registradas/i)).toBeInTheDocument();
    expect(screen.getByText(/Meus Plantões a Receber/i)).toBeInTheDocument();
    expect(screen.getByText(/Minha Carteira Privada/i)).toBeInTheDocument();
    expect(screen.queryByText(/Saldo de Ana/i)).toBeNull();

    // Abas Extrato e Plantões exibem banner discreto com botão de retorno em 1 clique
    const banners = screen.getAllByText(
      /Filtro ativo: Meu Espaço \(mostrando apenas seus (registros|plantões)\)/i
    );
    expect(banners.length).toBe(2);

    // Plantões filtrados apenas para Matheus (Hospital Albert Einstein) no modo individual
    expect(screen.getAllByText(/Hospital Albert Einstein/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Hospital Sírio-Libanês/i)).toBeNull();

    // Botão de 1 clique no banner volta para Nós (Casal) e sincroniza todas as abas
    const resetButtons = screen.getAllByRole('button', { name: /Voltar para Nós \(Casal\)/i });
    fireEvent.click(resetButtons[0]);

    expect(screen.getByTestId('active-lens')).toHaveTextContent('couple');
    expect(screen.getAllByText(/Livre na Conta Agora/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Bolo Total do Mês/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Hospital Sírio-Libanês/i).length).toBeGreaterThan(0);
  });

  it('sincroniza troca de mês entre Home e Plantões via MonthSelector compacto', () => {
    render(
      <FinanceProvider>
        <HarnessWithTabs />
      </FinanceProvider>
    );

    expect(screen.getByTestId('active-month')).toHaveTextContent('2026-11');
    const prevBtn = screen.getAllByRole('button', { name: /^Mês anterior$/i })[0];
    fireEvent.click(prevBtn);
    expect(screen.getByTestId('active-month')).toHaveTextContent('2026-10');
  });
});
