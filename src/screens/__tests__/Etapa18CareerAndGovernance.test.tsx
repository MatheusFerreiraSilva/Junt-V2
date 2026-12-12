import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const authMockState = vi.hoisted(() => ({
  user: null as { uid: string; displayName: string; email: string } | null,
}));

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('../../lib/firebase', () => ({
  auth: {
    get currentUser() {
      return authMockState.user;
    },
  },
  db: {},
}));
vi.mock('firebase/auth', async (original) => ({
  ...(await original<typeof import('firebase/auth')>()),
  onAuthStateChanged: (_auth: unknown, cb: (user: unknown) => void) => {
    cb(authMockState.user);
    return () => {};
  },
}));
vi.mock('../../lib/v23Firestore', async (original) => {
  const actual = await original<typeof import('../../lib/v23Firestore')>();
  return {
    ...actual,
    createRuleProposalRemote: vi.fn().mockResolvedValue('prop-remote'),
    resolveRuleProposalRemote: vi.fn().mockResolvedValue(undefined),
    deleteRuleProposalRemote: vi.fn().mockResolvedValue(undefined),
    saveCareerCostRemote: vi.fn().mockResolvedValue('cc-remote'),
    deleteCareerCostRemote: vi.fn().mockResolvedValue(undefined),
    saveHouseholdConfigRemote: vi.fn().mockResolvedValue(undefined),
    saveV23PreferencesRemote: vi.fn().mockResolvedValue(undefined),
    subscribeHouseholdWorkspace: vi.fn().mockReturnValue(() => {}),
  };
});

import { FinanceProvider, useFinance } from '../../context/FinanceContext';
import { SmartSpendingScoreCard } from '../../components/credit/SmartSpendingScoreCard';
import { MedicalCareerCostsCard } from '../../components/settings/MedicalCareerCostsCard';
import { BilateralRuleProposalsPanel } from '../../components/governance/BilateralRuleProposalsPanel';
import { ProtocolXStrategySettings } from '../../components/investments/ProtocolXStrategySettings';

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

function seedWorkspace(options?: {
  memberUids?: string[];
  partner1Uid?: string;
  partner2Uid?: string;
  transactions?: Array<Record<string, unknown>>;
  ruleProposals?: Array<Record<string, unknown>>;
}) {
  const month = '2026-11';
  const uid1 = options?.partner1Uid ?? 'user-a';
  const uid2 = options?.partner2Uid ?? 'user-b';
  const memberUids = options?.memberUids ?? [uid1];
  const v23StorageUid = authMockState.user?.uid ?? 'guest-default-user';

  localStorage.setItem(
    'junto_app_financeiro_state_v5:local',
    JSON.stringify({
      version: 1,
      coupleId: memberUids.length >= 2 ? 'couple-test-1' : null,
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
            description: 'Salário Casal',
            amount: 20000,
            date: '2026-11-05',
            recipient: 'both',
            type: 'salary',
            status: 'confirmed',
          },
        ],
        expenses: [],
        installments: [],
        medicalShifts: [],
        piggyBanks: [
          {
            id: 'goal_shield_1',
            name: 'Escudo Médico',
            emoji: '🛡️',
            targetAmount: 60000,
            currentAmount: 50000,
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
    `junto_v23_workspace_v1:${v23StorageUid}`,
    JSON.stringify({
      householdConfigPatch: {
        memberUids,
        allowanceFloor: 0,
        allowanceCap: 0,
        mandatoryGoalRate: 0.1,
        otherFixedCapRate: 0.1,
        shieldFloorMonths: 4,
        shieldTargetMonths: 10,
      },
      budgetCycles: {
        '2026_11': {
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
      transactions: options?.transactions ?? [],
      careerCosts: [],
      ruleProposals: options?.ruleProposals ?? [],
    })
  );
}

describe('Etapa 18 — Saneamento Pós-Etapa 17 + Protocolos D.2 & D.5 (Integração)', () => {
  beforeEach(() => {
    localStorage.clear();
    authMockState.user = null;
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    authMockState.user = null;
  });

  it('Saneamento: addInstallment mirrors v23InstallmentPlans and immediate consecutive payment updates stateRef without stale loss', async () => {
    seedWorkspace();
    let latestCtx!: FinanceSnapshot;

    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latestCtx = ctx)} />
      </FinanceProvider>
    );

    await waitFor(() => expect(latestCtx).toBeDefined());

    let createdId = '';
    act(() => {
      const created = latestCtx.addInstallment({
        title: 'Notebook Cirurgia',
        category: 'profissional',
        totalAmount: 2000,
        installmentsCount: 4,
        installmentAmount: 500,
        paidInstallmentsCount: 0,
        dueDay: 10,
        startMonth: '2026-11',
        purchaseDate: '2026-11-05',
        paidBy: 'both',
        bankName: 'Nubank Ultravioleta',
      });
      createdId = created.id;
      latestCtx.recordInstallmentPayment(createdId, 1);
    });

    await waitFor(() => {
      const inst = latestCtx.state.installments.find((i) => i.id === createdId);
      expect(inst?.paidInstallmentsCount).toBe(1);
      const plan = latestCtx.v23InstallmentPlans.find((p) => p.id === createdId);
      expect(plan).toBeDefined();
      expect(plan?.currentInstallment).toBe(2);
    });
  });

  it('Saneamento: SmartSpendingScoreCard displays Total Economizado Acumulado + cycle total with splitRatio weighting in individual scope', async () => {
    seedWorkspace({
      transactions: [
        {
          id: 'tx-econ-cycle',
          cycleId: '2026_11',
          bucket: 'routine',
          title: 'Mercado em conta',
          amount: 400,
          cashPriceForArbitrage: 300,
          date: '2026-11-09',
          paidByUid: 'guest-default-user',
          splitRatio: { partner1Pct: 60, partner2Pct: 40 },
        },
        {
          id: 'tx-econ-prev',
          cycleId: '2026_10',
          bucket: 'routine',
          title: 'Compra outubro',
          amount: 300,
          cashPriceForArbitrage: 100,
          date: '2026-10-12',
          paidByUid: 'guest-default-user',
          splitRatio: { partner1Pct: 50, partner2Pct: 50 },
        },
      ],
    });

    let latestCtx!: FinanceSnapshot;

    const TestView = () => {
      const ctx = useFinance();
      return (
        <div>
          <button
            type="button"
            data-testid="switch-individual"
            onClick={() => ctx.setViewLens('individual')}
          >
            Individual
          </button>
          <SmartSpendingScoreCard
            smartSpendingScore={ctx.creditDebitSummary.smartSpendingScore}
            economyVaultBreakdown={ctx.creditDebitSummary.economyVaultBreakdown}
            scope={ctx.creditDebitSummary.scope}
          />
        </div>
      );
    };

    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latestCtx = ctx)}>
          <TestView />
        </Harness>
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Total Economizado Acumulado')).toBeInTheDocument();
      expect(screen.getByTestId('economy-vault-cycle-gain')).toHaveTextContent(/100/);
      expect(latestCtx.creditDebitSummary.economyVaultBreakdown.total).toBe(300);
      expect(latestCtx.creditDebitSummary.economyVaultBreakdown.cycleTotal).toBe(100);
    });

    fireEvent.click(screen.getByTestId('switch-individual'));

    await waitFor(() => {
      // 100 * 0.6 + 200 * 0.5 = 160; cycle = 100 * 0.6 = 60
      expect(latestCtx.creditDebitSummary.economyVaultBreakdown.total).toBe(160);
      expect(latestCtx.creditDebitSummary.economyVaultBreakdown.cycleTotal).toBe(60);
      expect(screen.getByTestId('economy-vault-cycle-gain')).toHaveTextContent(/60/);
    });
  });

  it('D.2: MedicalCareerCostsCard adds 1/12 career cost into Layer 2 and reduces freeCashInAccountNow live', async () => {
    seedWorkspace();
    let latestCtx!: FinanceSnapshot;

    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latestCtx = ctx)}>
          <MedicalCareerCostsCard />
        </Harness>
      </FinanceProvider>
    );

    await waitFor(() => expect(latestCtx).toBeDefined());
    const initialFreeCash = latestCtx.waterfallResult.freeCashInAccountNow;

    fireEvent.click(screen.getByRole('button', { name: /Adicionar Custo Profissional/i }));
    fireEvent.change(screen.getByLabelText(/Descrição do Custo/i), {
      target: { value: 'Anuidade CRM Teste' },
    });
    fireEvent.change(screen.getByLabelText(/Valor Anual \(R\$\)/i), {
      target: { value: '1200' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Custo na Camada 2/i }));

    await waitFor(() => {
      expect(latestCtx.careerCostSummary.monthlyProvisionTotal).toBe(100);
      expect(latestCtx.waterfallResult.careerCostsMonthlyProvision).toBe(100);
      expect(latestCtx.waterfallResult.cascadeLayers.layers.other_fixed.actualAmount).toBe(100);
      expect(initialFreeCash - latestCtx.waterfallResult.freeCashInAccountNow).toBe(100);
    });
  });

  it('D.5: paired user queues rule proposal, cannot self-approve, and spouse can co-sign and apply', async () => {
    // 1. Acting user ('guest-default-user') is paired with 'partner-b'
    seedWorkspace({
      memberUids: ['guest-default-user', 'partner-b'],
      partner1Uid: 'guest-default-user',
      partner2Uid: 'partner-b',
    });

    let ctxA!: FinanceSnapshot;
    const { unmount } = render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (ctxA = ctx)}>
          <ProtocolXStrategySettings />
          <BilateralRuleProposalsPanel />
        </Harness>
      </FinanceProvider>
    );

    await waitFor(() => expect(ctxA.requiresBilateralCoSign).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: /Salvar Estratégia Protocolo X/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Proposta enviada para co-assinatura do cônjuge/i)
      ).toBeInTheDocument();
      expect(ctxA.pendingRuleProposals.length).toBe(1);
    });

    const proposalId = ctxA.pendingRuleProposals[0].id!;
    // Author self-approval must be blocked
    await expect(ctxA.approveRuleProposal(proposalId)).rejects.toThrow(/somente o outro cônjuge/i);

    const savedProposals = ctxA.pendingRuleProposals.map((p) => ({
      ...p,
      proposedByUid: 'partner-a',
    }));
    unmount();

    // 2. Switch perspective to spouse ('guest-default-user' acting as partner B receiving partner-a's proposal)
    localStorage.clear();
    seedWorkspace({
      memberUids: ['partner-a', 'guest-default-user'],
      partner1Uid: 'partner-a',
      partner2Uid: 'guest-default-user',
      ruleProposals: savedProposals as unknown as Array<Record<string, unknown>>,
    });

    let ctxB!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (ctxB = ctx)}>
          <BilateralRuleProposalsPanel />
        </Harness>
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(ctxB.incomingProposalsForMe.length).toBe(1);
      expect(ctxB.unreadNotificationsCount).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/Aguardando sua assinatura/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Co-assinar e Aplicar/i }));

    await waitFor(() => {
      expect(ctxB.incomingProposalsForMe.length).toBe(0);
      expect(ctxB.resolvedRuleProposals[0]?.status).toBe('approved');
    });
  });

  it('Saneamento D.2 + D.5: adding Compartilhado (Casal) career cost in paired mode queues co-sign proposal and applies with valid member ownerUid', async () => {
    seedWorkspace({
      memberUids: ['guest-default-user', 'partner-b'],
      partner1Uid: 'guest-default-user',
      partner2Uid: 'partner-b',
    });

    let latestCtx!: FinanceSnapshot;
    render(
      <FinanceProvider>
        <Harness onUpdate={(ctx) => (latestCtx = ctx)}>
          <MedicalCareerCostsCard />
        </Harness>
      </FinanceProvider>
    );

    await waitFor(() => expect(latestCtx.requiresBilateralCoSign).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: /Adicionar Custo Profissional/i }));
    fireEvent.change(screen.getByLabelText(/Descrição do Custo/i), {
      target: { value: 'Contabilidade PJ Casal' },
    });
    fireEvent.change(screen.getByLabelText(/Valor Anual \(R\$\)/i), {
      target: { value: '3600' },
    });
    fireEvent.change(screen.getByLabelText(/Titular Médico/i), {
      target: { value: '__shared_couple__' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Custo na Camada 2/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Proposta enviada para co-assinatura do cônjuge/i)
      ).toBeInTheDocument();
      expect(latestCtx.pendingRuleProposals[0]?.targetRuleKey).toBe('career_cost_rule');
      expect(latestCtx.pendingRuleProposals[0]?.proposedValue.sharedWithCouple).toBe(true);
      expect(latestCtx.pendingRuleProposals[0]?.proposedValue.ownerUid).toBe('guest-default-user');
    });
  });
});
