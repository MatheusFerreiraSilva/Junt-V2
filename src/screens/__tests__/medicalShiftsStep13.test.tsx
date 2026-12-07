import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MedicalShiftsScreen } from '../MedicalShiftsScreen';
import { MedicalCareerSettings } from '../../components/MedicalCareerSettings';
import { MedicalShiftModal } from '../../components/modals/MedicalShiftModal';
import { calculateShiftNetBreakdown, computeMonthlyIrrf2026 } from '../../domain/taxShiftEngine';
import { calculateHospitalReliabilityMetrics } from '../../utils/shiftsEngine';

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

const Harness: React.FC<{
  showCareerSettings?: boolean;
  showShiftModal?: boolean;
}> = ({ showCareerSettings = false, showShiftModal = false }) => {
  const {
    waterfallResult,
    taxReserveSummary,
    taxVaultLockedTotal,
    v23MedicalShifts,
  } = useFinance();

  return (
    <div>
      <span data-testid="ctx-new-net-income">{waterfallResult.liquidity.newNetIncome}</span>
      <span data-testid="ctx-free-cash">{waterfallResult.freeCashInAccountNow}</span>
      <span data-testid="ctx-tax-vault-locked">{taxVaultLockedTotal}</span>
      <span data-testid="ctx-tax-reserve-balance">{taxReserveSummary.taxReserveBalance}</span>
      <span data-testid="ctx-shifts-json">
        {JSON.stringify(
          v23MedicalShifts.map((s) => ({
            id: s.id,
            status: s.status,
            netAmount: s.netAmount,
            paidAmount: s.paidAmount,
            disputedAmount: s.disputedAmount,
          }))
        )}
      </span>

      <MedicalShiftsScreen />
      {showCareerSettings && <MedicalCareerSettings />}
      {showShiftModal && (
        <MedicalShiftModal isOpen={true} onClose={() => {}} shiftToEdit={null} />
      )}
    </div>
  );
};

function todayPlusDays(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function seedShiftWorkspace(shifts: Array<Record<string, unknown>> = []) {
  const today = todayPlusDays(0);
  const month = today.slice(0, 7);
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
          partner1Income: 0,
          partner2Income: 0,
          partner1Career: { stage: 'atuacao' },
          partner2Career: { stage: 'atuacao' },
          themeMode: 'dark',
          accentTheme: 'emerald',
        },
        incomes: [],
        expenses: [],
        installments: [],
        medicalShifts: shifts,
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
        allowanceFloor: 0,
        allowanceCap: 0,
        mandatoryGoalRate: 0,
      },
      budgetCycles: {
        [cycleId]: {
          newNetIncome: 0,
          previousMonthCarryOver: 0,
          totalAvailableCash: 0,
          mandatoryGoalAmount: 0,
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
          closingSurplus: 0,
          surplusRouting: 'carry_over',
        },
      },
    })
  );
}

describe('Etapa 13 — Protocolo D.1: Plantões 2026, Cofre da Receita, Glosa, Score e Sync Cross-Abas', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('1) aplica regras tributárias vigentes de 2026 (isenção até R$ 5k, redutor até R$ 7.350, Anexo III Fator R e Bolsa Isenta)', () => {
    expect(computeMonthlyIrrf2026(5000)).toBe(0);
    expect(computeMonthlyIrrf2026(6000)).toBeGreaterThan(0);
    expect(computeMonthlyIrrf2026(6000)).toBeLessThan(computeMonthlyIrrf2026(8000));

    const rpaLow = calculateShiftNetBreakdown({
      grossAmount: 2000,
      taxProfile: { regime: 'pf_rpa', issRate: 0.05 },
    });
    expect(rpaLow.irrfAmount).toBe(0);
    expect(rpaLow.inssAmount).toBe(220);
    expect(rpaLow.retainedAtSource).toBe(true);

    const pjAnexo3 = calculateShiftNetBreakdown({
      grossAmount: 2000,
      taxProfile: { regime: 'pj_simples_anexo3', dependsOnFatorR: true, annualSimplesRevenue12m: 150000 },
    });
    expect(pjAnexo3.simplesOrPresumidoAmount).toBe(120);
    expect(pjAnexo3.taxVaultProvision).toBe(120);
    expect(pjAnexo3.netAmount).toBe(1880);
    expect(pjAnexo3.retainedAtSource).toBe(false);

    const scholarship = calculateShiftNetBreakdown({
      grossAmount: 2000,
      taxProfile: { regime: 'scholarship_exempt' },
    });
    expect(scholarship.netAmount).toBe(2000);
    expect(scholarship.totalDeductions).toBe(0);
  });

  it('2) "Recebi Antes" antes da data prevista injeta estritamente o líquido no Livre na Conta Agora e mantém imposto no Cofre da Receita', async () => {
    const breakdown = calculateShiftNetBreakdown({
      grossAmount: 2000,
      taxProfile: { regime: 'pj_simples_anexo3', dependsOnFatorR: true, annualSimplesRevenue12m: 120000 },
    });

    seedShiftWorkspace([
      {
        id: 'shift-ant-1',
        partner: 'partner1',
        title: 'Plantão UTI 12h',
        hospitalName: "Hospital Copa D'Or",
        sector: 'uti',
        contractType: 'pj_privado',
        dateWorked: todayPlusDays(-5),
        durationHours: 12,
        grossAmount: 2000,
        netAmount: breakdown.netAmount, // 1880
        estimatedPayDate: todayPlusDays(20),
        status: 'pending',
        v2Status: 'pending_payment',
        taxRegime: 'pj_simples_anexo3',
        taxBreakdown: breakdown,
      },
    ]);

    render(
      <FinanceProvider>
        <Harness />
      </FinanceProvider>
    );

    expect(Number(screen.getByTestId('ctx-free-cash').textContent)).toBe(0);

    const anticipateBtn = await screen.findByRole('button', { name: /Recebi Antes/i });
    fireEvent.click(anticipateBtn);

    await waitFor(() => {
      expect(Number(screen.getByTestId('ctx-new-net-income').textContent)).toBe(1880);
      expect(Number(screen.getByTestId('ctx-tax-vault-locked').textContent)).toBe(120);
      expect(Number(screen.getByTestId('ctx-free-cash').textContent)).toBe(1760);
      expect(Number(screen.getByTestId('ctx-tax-reserve-balance').textContent)).toBe(120);
    });
  });

  it('3) "Com Glosa" marca status disputed, recalcula tributos proporcionalmente no motor 2026 e isola saldo em disputa', async () => {
    const breakdown = calculateShiftNetBreakdown({
      grossAmount: 2000,
      taxProfile: { regime: 'pj_simples_anexo3', dependsOnFatorR: true, annualSimplesRevenue12m: 120000 },
    });

    seedShiftWorkspace([
      {
        id: 'shift-glosa-1',
        partner: 'partner1',
        title: 'Porta Emergência 12h',
        hospitalName: 'UPA Tijuca',
        sector: 'porta',
        contractType: 'pj_oss',
        dateWorked: todayPlusDays(-10),
        durationHours: 12,
        grossAmount: 2000,
        netAmount: breakdown.netAmount, // 1880
        estimatedPayDate: todayPlusDays(10),
        status: 'pending',
        v2Status: 'pending_payment',
        taxRegime: 'pj_simples_anexo3',
        taxBreakdown: breakdown,
      },
    ]);

    render(
      <FinanceProvider>
        <Harness />
      </FinanceProvider>
    );

    const reconcileBtn = await screen.findByRole('button', { name: /^Conciliar$/i });
    fireEvent.click(reconcileBtn);

    const glosaTab = await screen.findByRole('button', { name: /Com Glosa/i });
    fireEvent.click(glosaTab);

    const grossInput = screen.getByLabelText(/Valor Bruto Recebido/i) as HTMLInputElement;
    fireEvent.change(grossInput, { target: { value: '1500' } });

    const reasonInput = screen.getByLabelText(/Motivo da Glosa/i);
    fireEvent.change(reasonInput, { target: { value: 'Corte indevido de adicional noturno' } });

    fireEvent.click(screen.getByRole('button', { name: /Registrar Recebimento com Glosa/i }));

    await waitFor(() => {
      const list = JSON.parse(screen.getByTestId('ctx-shifts-json').textContent || '[]');
      expect(list[0].status).toBe('disputed');
      expect(list[0].paidAmount).toBe(1410); // 1500 - 6% DAS (90)
      expect(list[0].disputedAmount).toBe(470); // 1880 - 1410
      expect(Number(screen.getByTestId('ctx-new-net-income').textContent)).toBe(1410);
      expect(Number(screen.getByTestId('ctx-tax-reserve-balance').textContent)).toBe(90);
      expect(Number(screen.getByTestId('ctx-free-cash').textContent)).toBe(1320); // 1410 - 90 cofre
    });
  });

  it('4) "Quitar Guia de Imposto" reduz saldo do Cofre da Receita a R$ 0,00 sem distorcer Livre na Conta Agora', async () => {
    const breakdown = calculateShiftNetBreakdown({
      grossAmount: 2000,
      taxProfile: { regime: 'pj_simples_anexo3', dependsOnFatorR: true, annualSimplesRevenue12m: 120000 },
    });

    seedShiftWorkspace([
      {
        id: 'shift-vault-1',
        partner: 'partner1',
        title: 'UTI Neuro 12h',
        hospitalName: "Hospital Copa D'Or",
        sector: 'uti',
        contractType: 'pj_privado',
        dateWorked: todayPlusDays(-10),
        durationHours: 12,
        grossAmount: 2000,
        netAmount: 1880,
        estimatedPayDate: todayPlusDays(-1),
        actualPayDate: todayPlusDays(-1),
        status: 'received',
        v2Status: 'paid',
        paidAmount: 1880,
        taxRegime: 'pj_simples_anexo3',
        taxBreakdown: breakdown,
      },
    ]);

    render(
      <FinanceProvider>
        <Harness />
      </FinanceProvider>
    );

    await waitFor(() => {
      expect(Number(screen.getByTestId('ctx-tax-reserve-balance').textContent)).toBe(120);
      expect(Number(screen.getByTestId('ctx-free-cash').textContent)).toBe(1760);
    });

    fireEvent.click(screen.getByRole('button', { name: /Quitar Guia de Imposto/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar Quitação da Guia/i }));

    await waitFor(() => {
      expect(Number(screen.getByTestId('ctx-tax-reserve-balance').textContent)).toBe(0);
      // Livre na Conta Agora segue intocado sem criar despesa dupla
      expect(Number(screen.getByTestId('ctx-free-cash').textContent)).toBe(1760);
    });
  });

  it('5) calcula e exibe o Score por Hospital (pontualidade, atraso médio, glosa/calote e classificação)', () => {
    seedShiftWorkspace([
      {
        id: 'shift-score-1',
        partner: 'partner1',
        title: 'Plantão Bom Pagador',
        hospitalName: 'Hospital Sírio',
        sector: 'uti',
        contractType: 'pj_privado',
        dateWorked: todayPlusDays(-20),
        durationHours: 12,
        grossAmount: 2000,
        netAmount: 1880,
        estimatedPayDate: todayPlusDays(-2),
        actualPayDate: todayPlusDays(-2),
        status: 'received',
        v2Status: 'paid',
      },
      {
        id: 'shift-score-2',
        partner: 'partner1',
        title: 'Plantão Caloteiro',
        hospitalName: 'OSS Caloteira',
        sector: 'porta',
        contractType: 'pj_oss',
        dateWorked: todayPlusDays(-60),
        durationHours: 12,
        grossAmount: 1500,
        netAmount: 1410,
        estimatedPayDate: todayPlusDays(-15),
        status: 'overdue',
        v2Status: 'defaulted',
        defaultedAt: todayPlusDays(-1),
      },
    ]);

    const directMetrics = calculateHospitalReliabilityMetrics([
      {
        doctorUid: 'p1',
        institution: 'OSS Caloteira',
        shiftDate: todayPlusDays(-60),
        hours: 12,
        grossAmount: 1500,
        netAmount: 1410,
        status: 'defaulted',
        expectedPayDate: todayPlusDays(-15),
      },
    ]);
    expect(Object.values(directMetrics)[0].statusLabel).toBe('Alto Risco');
    expect(Object.values(directMetrics)[0].glosaOrDefaultRatePct).toBe(100);

    render(
      <FinanceProvider>
        <Harness />
      </FinanceProvider>
    );

    const scoreBoard = screen.getByLabelText(/Score de Confiabilidade por Hospital/i);
    expect(within(scoreBoard).getByText(/Score por Hospital/i)).toBeInTheDocument();
    expect(within(scoreBoard).getByText('Hospital Sírio')).toBeInTheDocument();
    expect(within(scoreBoard).getByText('OSS Caloteira')).toBeInTheDocument();
    expect(within(scoreBoard).getByText('Confiável')).toBeInTheDocument();
    expect(within(scoreBoard).getByText('Alto Risco')).toBeInTheDocument();
  });

  it('6) sincroniza mudança de regime tributário padrão em MedicalCareerSettings diretamente no MedicalShiftModal', async () => {
    seedShiftWorkspace([]);

    render(
      <FinanceProvider>
        <Harness showCareerSettings={true} showShiftModal={true} />
      </FinanceProvider>
    );

    const p1TaxSelect = screen.getByLabelText(/Regime padrão de Matheus/i) as HTMLSelectElement;
    fireEvent.change(p1TaxSelect, { target: { value: 'scholarship_exempt' } });

    fireEvent.click(screen.getByRole('button', { name: /Salvar etapa de Matheus/i }));

    await waitFor(() => {
      const modalTaxSelect = screen.getByLabelText(
        /Regime Tributário \(Motor 2026\)/i
      ) as HTMLSelectElement;
      expect(modalTaxSelect.value).toBe('scholarship_exempt');
    });
  });
});
