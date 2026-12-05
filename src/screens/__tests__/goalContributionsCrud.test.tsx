import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FinanceProvider, useFinance } from '../../context/FinanceContext';
import { GoalsScreen } from '../GoalsScreen';

function TestHarness() {
  const {
    waterfallResult,
    v23Goals,
    v23GoalContributions,
    unifiedPotSummary,
    updateUnifiedPotMarketBalance,
  } = useFinance();

  const shieldGoal = v23Goals.find((g) => g.pillar === 'shield');

  return (
    <div>
      <div data-testid="free-cash-now">{waterfallResult.freeCashInAccountNow}</div>
      <div data-testid="shield-balance">{shieldGoal?.currentAmount ?? 0}</div>
      <div data-testid="shield-principal">{shieldGoal?.totalPrincipalContributed ?? 0}</div>
      <div data-testid="contribs-count">{v23GoalContributions.length}</div>
      <div data-testid="pot-total">{unifiedPotSummary.totalMarketBalance}</div>
      <div data-testid="pot-principal">{unifiedPotSummary.totalPrincipalContributed}</div>
      <div data-testid="pot-yield">{unifiedPotSummary.totalYieldEarned}</div>
      <button
        type="button"
        onClick={() => void updateUnifiedPotMarketBalance(unifiedPotSummary.totalMarketBalance + 250)}
      >
        Atualizar Pote Teste
      </button>
      <GoalsScreen />
    </div>
  );
}

function seedUnifiedPotWorkspace() {
  const month = new Date().toISOString().slice(0, 7);
  const cycleId = month.replace('-', '_');

  localStorage.setItem(
    'junto_finance_state_v1:guest-default-user',
    JSON.stringify({
      state: {
        currentMonth: month,
        coupleId: null,
        profile: {
          partner1Name: 'Matheus',
          partner2Name: 'Ana',
          partner1Income: 5000,
          partner2Income: 5000,
          incomeTaxRate: 0,
          housingPercentage: 30,
          savingsPercentage: 10,
          emergencyReserveMonthsTarget: 6,
          expectedYieldAnnual: 10,
          accentTheme: 'emerald',
        },
        incomes: [
          {
            id: 'inc-1',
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
        protectionCurrentAmount: 1000,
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
      },
      transactions: [],
      sharedAllowanceExpenses: [],
      myAllowanceExpenses: [],
      myAllowanceWallets: {},
      installmentPlans: [],
      goals: [
        {
          id: 'vault_shield',
          title: 'Escudo de Segurança',
          pillar: 'shield',
          targetAmount: 40000,
          currentAmount: 1000,
          totalPrincipalContributed: 1000,
          totalYieldEarned: 0,
          autoAllocateWeight: 50,
          isSystemVault: true,
        },
        {
          id: 'dream-1',
          title: 'Viagem Europa',
          pillar: 'dreams',
          targetAmount: 20000,
          currentAmount: 500,
          totalPrincipalContributed: 500,
          totalYieldEarned: 0,
          autoAllocateWeight: 25,
          priorityOrder: 1,
        },
      ],
      goalContributions: [
        {
          id: 'contrib-shield-legacy',
          goalId: 'goal_escudo_principal', // Simula aporte legado antes da migração para vault_shield
          amount: 400,
          source: 'mandatory_10_percent',
          contributorUid: 'guest-default-user',
          date: `${month}-06`,
          cycleId,
        },
        {
          id: 'contrib-orphaned-dream',
          goalId: 'dream-removed-999', // Simula aporte órfão de meta já excluída
          amount: 200,
          source: 'cycle_surplus',
          contributorUid: 'guest-default-user',
          date: `${month}-07`,
          cycleId,
        },
      ],
    })
  );
}

describe('Etapa 8 — Exclusão/Edição Resiliente de Aportes & Sincronia de Liquidez e Pote Único', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('exclui aporte migrado (goal_escudo_principal -> vault_shield) e aporte órfão, removendo da tela e devolvendo saldo para Livre na Conta Agora', async () => {
    seedUnifiedPotWorkspace();
    render(
      <FinanceProvider>
        <TestHarness />
      </FinanceProvider>
    );

    // Estado inicial: Renda 10.000 - (400 + 200) aportados = 9.400 Livre na Conta Agora
    expect(screen.getByTestId('free-cash-now')).toHaveTextContent('9400');
    expect(screen.getByTestId('shield-balance')).toHaveTextContent('1000');
    expect(screen.getByTestId('contribs-count')).toHaveTextContent('2');
    expect(screen.getByTestId('contrib-row-contrib-shield-legacy')).toBeInTheDocument();
    expect(screen.getByTestId('contrib-row-contrib-orphaned-dream')).toBeInTheDocument();

    // 1) Exclui o aporte legado vinculado a goal_escudo_principal -> deve estornar de vault_shield (1000 -> 600) e aumentar Livre (9400 -> 9800)
    const legacyRow = screen.getByTestId('contrib-row-contrib-shield-legacy');
    fireEvent.click(legacyRow.querySelector('button[title="Excluir aporte"]') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: /Confirmar exclusão/i }));

    await waitFor(() => {
      expect(screen.queryByTestId('contrib-row-contrib-shield-legacy')).not.toBeInTheDocument();
      expect(screen.getByTestId('shield-balance')).toHaveTextContent('600');
      expect(screen.getByTestId('shield-principal')).toHaveTextContent('600');
      expect(screen.getByTestId('free-cash-now')).toHaveTextContent('9800');
      expect(screen.getByTestId('contribs-count')).toHaveTextContent('1');
    });

    // 2) Exclui o aporte órfão sem lançar "meta não encontrada" -> deve remover da tela e devolver R$ 200 (9800 -> 10000)
    const orphanRow = screen.getByTestId('contrib-row-contrib-orphaned-dream');
    fireEvent.click(orphanRow.querySelector('button[title="Excluir aporte"]') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: /Confirmar exclusão/i }));

    await waitFor(() => {
      expect(screen.queryByTestId('contrib-row-contrib-orphaned-dream')).not.toBeInTheDocument();
      expect(screen.getByTestId('free-cash-now')).toHaveTextContent('10000');
      expect(screen.getByTestId('contribs-count')).toHaveTextContent('0');
    });
  });

  it('edita aporte com observação opcional e atualiza o Pote Único via updateUnifiedPotMarketBalance', async () => {
    seedUnifiedPotWorkspace();
    render(
      <FinanceProvider>
        <TestHarness />
      </FinanceProvider>
    );

    const legacyRow = screen.getByTestId('contrib-row-contrib-shield-legacy');
    fireEvent.click(legacyRow.querySelector('button[title="Editar aporte"]') as HTMLElement);

    fireEvent.change(screen.getByLabelText(/Valor \(R\$\)/i), { target: { value: '700' } });
    fireEvent.change(screen.getByLabelText(/Observação Opcional/i), {
      target: { value: 'Reserva CDB Banco X' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Aporte/i }));

    await waitFor(() => {
      expect(screen.getByTestId('shield-balance')).toHaveTextContent('1300');
      expect(screen.getByTestId('free-cash-now')).toHaveTextContent('9100');
      expect(screen.getByText('Reserva CDB Banco X')).toBeInTheDocument();
    });

    // Atualiza saldo consolidado do Pote Único (+250 de rendimento) sem mexer no principal
    const principalBefore = Number(screen.getByTestId('pot-principal').textContent || '0');
    const totalBefore = Number(screen.getByTestId('pot-total').textContent || '0');
    fireEvent.click(screen.getByRole('button', { name: /Atualizar Pote Teste/i }));

    await waitFor(() => {
      expect(Number(screen.getByTestId('pot-total').textContent)).toBe(totalBefore + 250);
      expect(Number(screen.getByTestId('pot-yield').textContent)).toBe(250);
      expect(Number(screen.getByTestId('pot-principal').textContent)).toBe(principalBefore);
    });
  });
});
