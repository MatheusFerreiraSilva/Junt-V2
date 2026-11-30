import { describe, it, expect } from 'vitest';
import {
  calculateEstimatedPayDate,
  calculateShiftNetAmount,
  createMedicalShiftRecord,
  transitionShiftStatus,
  summarizeShiftsForCycle,
  findMatchingShiftForCredit,
  calculateShiftMetrics,
  calculateHourlyYieldRanking,
  calculateShiftRecommendations,
  projectCashFlowTimeline,
  findMatchingBankIncomesForShift,
  getSampleMedicalShifts,
  evaluateShiftLifecycleStatuses,
  anticipateShiftPayment,
  markShiftDisputed,
  markShiftDefaulted,
  calculateHospitalReliabilityMetrics,
} from '../shiftsEngine';
import { reconcileShiftPayment } from '../shiftReconciliation';
import { calculateCycleLiquidity } from '../../domain/waterfallEngine';
import type {
  HospitalConfig,
  MedicalShift,
  MedicalShiftRecord,
  IncomeItem,
  HospitalIncomeMappingRule,
} from '../../types/finance';

describe('shiftsEngine v2.3: Competência vs Caixa Realizado & Impostos', () => {
  it('aplica defaultShiftTaxRate (0% na graduação, configurável em PJ/RPA) ao criar plantão', () => {
    const gradShift = createMedicalShiftRecord(
      {
        id: 'sh-grad',
        doctorUid: 'uid-a',
        institution: 'Hospital Universitário',
        shiftDate: '2026-11-05',
        hours: 12,
        grossAmount: 1200,
        status: 'scheduled',
      },
      0
    );
    expect(gradShift.grossAmount).toBe(1200);
    expect(gradShift.netAmount).toBe(1200);
    expect(gradShift.paidAt).toBeNull();

    const pjShift = createMedicalShiftRecord(
      {
        id: 'sh-pj',
        doctorUid: 'uid-a',
        institution: 'Hospital Barra DOr',
        shiftDate: '2026-11-06',
        hours: 12,
        grossAmount: 2000,
        status: 'pending_payment',
      },
      0.06
    );
    expect(calculateShiftNetAmount(2000, 0.06)).toBe(1880);
    expect(pjShift.netAmount).toBe(1880);
    expect(pjShift.paidAt).toBeNull();
  });

  it('NUNCA injeta plantões scheduled ou pending_payment em newNetIncome nem no teto de parcelas', () => {
    const shifts: MedicalShiftRecord[] = [
      {
        id: 'sh-sched',
        doctorUid: 'uid-a',
        institution: 'UPA Tijuca',
        shiftDate: '2026-11-28',
        hours: 12,
        grossAmount: 1500,
        netAmount: 1500,
        status: 'scheduled',
        expectedPayDate: '2026-12-28',
        paidAt: null,
      },
      {
        id: 'sh-pending',
        doctorUid: 'uid-a',
        institution: 'Samaritano',
        shiftDate: '2026-11-05',
        hours: 12,
        grossAmount: 2000,
        netAmount: 1880,
        status: 'pending_payment',
        expectedPayDate: '2026-11-25',
        paidAt: null,
      },
      {
        id: 'sh-paid',
        doctorUid: 'uid-a',
        institution: 'Copa DOr',
        shiftDate: '2026-10-15',
        hours: 12,
        grossAmount: 2000,
        netAmount: 1880,
        status: 'paid',
        expectedPayDate: '2026-11-10',
        paidAt: '2026-11-10',
      },
    ];

    const summary = summarizeShiftsForCycle(shifts, '2026_11');
    expect(summary.paidShiftsNetTotal).toBe(1880);
    expect(summary.scheduledShiftsNetTotal).toBe(1500);
    expect(summary.pendingPaymentShiftsNetTotal).toBe(1880);
    expect(summary.receivableShiftsNetTotal).toBe(3380);

    const liquidity = calculateCycleLiquidity({
      settledIncomesTotal: 4000,
      shifts,
    });
    expect(liquidity.newNetIncome).toBe(5880); // 4000 + 1880 apenas (NUNCA +3380!)
    expect(liquidity.receivableShiftsTotal).toBe(3380);
  });

  it('executa transição scheduled -> pending_payment -> paid via reconcileShiftPayment e recalcula BudgetCycle', () => {
    const scheduled = createMedicalShiftRecord({
      id: 'sh-flow',
      doctorUid: 'uid-a',
      institution: 'Hospital Quinta DOr',
      shiftDate: '2026-11-02',
      hours: 12,
      grossAmount: 2000,
      taxReserveRate: 0.1,
      status: 'scheduled',
    });

    const performed = transitionShiftStatus(scheduled, 'pending_payment');
    expect(performed.status).toBe('pending_payment');
    expect(performed.paidAt).toBeNull();

    const reconciled = reconcileShiftPayment({
      shifts: [performed],
      shiftId: 'sh-flow',
      paidAt: '2026-11-18',
      settledBaseIncomesTotal: 5000,
      housingTotal: 1800,
      essentialFixedTotal: 500,
      groceriesBudget: 900,
      routineBudget: 400,
      householdConfig: {
        allowanceFloor: 600,
        allowanceCap: 3200,
      },
    });

    expect(reconciled.updatedShift.status).toBe('paid');
    expect(reconciled.updatedShift.paidAt).toBe('2026-11-18');
    expect(reconciled.cycleId).toBe('2026_11');
    // 5000 base + 1800 (2000 - 10% imposto) = 6800
    expect(reconciled.budgetCycle.newNetIncome).toBe(6800);
    expect(reconciled.budgetCycle.mandatoryGoalAmount).toBe(680);
    expect(reconciled.budgetCycle.unlockedAllowanceA).toBeGreaterThanOrEqual(600);
  });

  it('encontra plantão pending_payment compatível com crédito do extrato CSV', () => {
    const shifts: MedicalShiftRecord[] = [
      {
        id: 'sh-match',
        doctorUid: 'uid-a',
        institution: 'Hospital Copa Star',
        shiftDate: '2026-10-28',
        hours: 12,
        grossAmount: 2500,
        netAmount: 2350,
        status: 'pending_payment',
        expectedPayDate: '2026-11-15',
        paidAt: null,
      },
    ];

    const match = findMatchingShiftForCredit(
      {
        amount: 2350,
        description: 'TED COPA STAR REPASSE',
        date: '2026-11-15',
      },
      shifts
    );

    expect(match.exactMatch?.id).toBe('sh-match');
    expect(match.candidates[0].exactAmountMatch).toBe(true);
    expect(match.candidates[0].institutionMatch).toBe(true);
  });
});

describe('shiftsEngine v2.4 (Protocolo D.1): Ciclo de Recebíveis, Antecipação, Glosa, Calote & Score', () => {
  it('evaluateShiftLifecycleStatuses promove scheduled -> pending_payment e pending_payment -> overdue respeitando paymentGraceDays', () => {
    const hospitals: HospitalConfig[] = [
      { id: 'h-grace', name: 'Hospital Tolerante', paymentGraceDays: 5 },
      { id: 'h-strict', name: 'UPA Estrita', paymentGraceDays: 0 },
    ];
    const shifts: MedicalShiftRecord[] = [
      {
        id: 's-future-sched',
        doctorUid: 'uid-a',
        hospitalId: 'h-grace',
        institution: 'Hospital Tolerante',
        shiftDate: '2026-11-25',
        hours: 12,
        grossAmount: 1800,
        netAmount: 1800,
        status: 'scheduled',
        expectedPayDate: '2026-12-25',
      },
      {
        id: 's-worked-today',
        doctorUid: 'uid-a',
        hospitalId: 'h-grace',
        institution: 'Hospital Tolerante',
        shiftDate: '2026-11-18',
        hours: 12,
        grossAmount: 1800,
        netAmount: 1800,
        status: 'scheduled',
        expectedPayDate: '2026-12-18',
      },
      {
        id: 's-within-grace',
        doctorUid: 'uid-a',
        hospitalId: 'h-grace',
        institution: 'Hospital Tolerante',
        shiftDate: '2026-10-15',
        hours: 12,
        grossAmount: 2000,
        netAmount: 2000,
        status: 'pending_payment',
        expectedPayDate: '2026-11-16', // 4 dias de atraso em 2026-11-20 <= graceDays 5
      },
      {
        id: 's-past-grace',
        doctorUid: 'uid-a',
        hospitalId: 'h-strict',
        institution: 'UPA Estrita',
        shiftDate: '2026-10-10',
        hours: 12,
        grossAmount: 1500,
        netAmount: 1500,
        status: 'pending_payment',
        expectedPayDate: '2026-11-10', // 10 dias de atraso em 2026-11-20 > graceDays 0
      },
    ];

    const evaluated = evaluateShiftLifecycleStatuses(shifts, '2026-11-20', hospitals);
    expect(evaluated.find((s) => s.id === 's-future-sched')?.status).toBe('scheduled');
    expect(evaluated.find((s) => s.id === 's-worked-today')?.status).toBe('pending_payment');
    expect(evaluated.find((s) => s.id === 's-within-grace')?.status).toBe('pending_payment');

    const overdue = evaluated.find((s) => s.id === 's-past-grace')!;
    expect(overdue.status).toBe('overdue');
    expect(overdue.overdueDays).toBe(10);
  });

  it('anticipateShiftPayment suporta quitação total antecipada e glosa parcial (status === disputed)', () => {
    const baseShift: MedicalShiftRecord = {
      id: 's-ant',
      doctorUid: 'uid-a',
      institution: 'Hospital Barra',
      shiftDate: '2026-11-05',
      hours: 12,
      grossAmount: 2000,
      netAmount: 1880,
      status: 'pending_payment',
      expectedPayDate: '2026-12-05',
      paidAt: null,
    };

    const fullAnticipated = anticipateShiftPayment(baseShift, '2026-11-18');
    expect(fullAnticipated.status).toBe('paid');
    expect(fullAnticipated.paidAt).toBe('2026-11-18');
    expect(fullAnticipated.anticipatedAt).toBe('2026-11-18');
    expect(fullAnticipated.originalExpectedPayDate).toBe('2026-12-05');
    expect(fullAnticipated.paidAmount).toBe(1880);

    const partialGlosa = anticipateShiftPayment(baseShift, '2026-11-18', 1500);
    expect(partialGlosa.status).toBe('disputed');
    expect(partialGlosa.paidAmount).toBe(1500);
    expect(partialGlosa.disputedAmount).toBe(380);
    expect(partialGlosa.originalExpectedPayDate).toBe('2026-12-05');
  });

  it('markShiftDisputed, markShiftDefaulted e overdue se comportam exatamente no waterfallEngine e geram alerta de confiabilidade', () => {
    const shiftDisputed = markShiftDisputed(
      {
        id: 's-disp',
        doctorUid: 'uid-a',
        institution: 'Hospital Caloteiro',
        shiftDate: '2026-11-01',
        hours: 12,
        grossAmount: 2000,
        netAmount: 2000,
        status: 'pending_payment',
        expectedPayDate: '2026-11-10',
      },
      1400,
      600,
      'Glosa de adicional noturno'
    );

    const shiftDefaulted = markShiftDefaulted(
      {
        id: 's-def',
        doctorUid: 'uid-a',
        institution: 'Hospital Caloteiro',
        shiftDate: '2026-10-01',
        hours: 12,
        grossAmount: 1800,
        netAmount: 1800,
        status: 'overdue',
        expectedPayDate: '2026-10-20',
        overdueDays: 30,
      },
      'OSS encerrou contrato sem repasse',
      '2026-11-20'
    );

    const shiftOverdue: MedicalShiftRecord = {
      id: 's-over',
      doctorUid: 'uid-a',
      institution: 'Hospital Caloteiro',
      shiftDate: '2026-10-15',
      hours: 12,
      grossAmount: 1600,
      netAmount: 1600,
      status: 'overdue',
      expectedPayDate: '2026-11-01',
      overdueDays: 19,
    };

    const shiftTimely: MedicalShiftRecord = {
      id: 's-timely',
      doctorUid: 'uid-b',
      institution: 'Hospital Pontual',
      shiftDate: '2026-11-12',
      hours: 12,
      grossAmount: 2200,
      netAmount: 2200,
      status: 'pending_payment',
      expectedPayDate: '2026-12-12',
    };

    const liquidity = calculateCycleLiquidity({
      settledIncomesTotal: 5000,
      shifts: [shiftDisputed, shiftDefaulted, shiftOverdue, shiftTimely],
    });

    // Disputed entra apenas pelos R$ 1.400 pagos; Defaulted vale R$ 0; Overdue fica separado dos recebíveis em dia
    expect(liquidity.paidShiftsNetTotal).toBe(1400);
    expect(liquidity.newNetIncome).toBe(6400);
    expect(liquidity.disputedReceivablesTotal).toBe(600);
    expect(liquidity.overdueReceivablesTotal).toBe(1600);
    expect(liquidity.receivableShiftsTotal).toBe(2200);

    const reliability = calculateHospitalReliabilityMetrics([
      shiftDisputed,
      shiftDefaulted,
      shiftOverdue,
      shiftTimely,
    ]);
    const caloteiro = reliability['Hospital Caloteiro'];
    expect(caloteiro.totalShifts).toBe(3);
    expect(caloteiro.defaultedCount).toBe(1);
    expect(caloteiro.disputedCount).toBe(1);
    expect(caloteiro.overdueCount).toBe(1);
    expect(caloteiro.defaultRate).toBeCloseTo(1 / 3, 3);
    expect(caloteiro.reliabilityLevel).toBe('low');
    expect(caloteiro.warningMessage).toContain('calote');

    expect(reliability['Hospital Pontual'].reliabilityLevel).toBe('high');
    expect(reliability['Hospital Pontual'].warningMessage).toBeNull();
  });
});

describe('shiftsEngine: Adaptadores de Transição Legada (Etapa 4)', () => {
  it('calcula data estimada de pagamento somando o delay de dias', () => {
    expect(calculateEstimatedPayDate('2026-10-10', 30)).toBe('2026-11-09');
  });

  it('calcula métricas mensais e ranking R$/hora sem dados inventados', () => {
    const shifts: MedicalShift[] = [
      {
        id: 's1',
        partner: 'partner1',
        title: 'UTI 12h',
        hospitalName: "Hospital Copa D'Or",
        sector: 'uti',
        contractType: 'pj_privado',
        dateWorked: '2026-10-05',
        durationHours: 12,
        grossAmount: 1800,
        estimatedPayDate: '2026-11-20',
        status: 'pending',
      },
      {
        id: 's2',
        partner: 'partner2',
        title: 'Porta 12h',
        hospitalName: 'RioSaúde CER',
        sector: 'porta',
        contractType: 'clt',
        dateWorked: '2026-10-12',
        durationHours: 12,
        grossAmount: 1500,
        netAmount: 1400,
        estimatedPayDate: '2026-10-20',
        status: 'received',
      },
    ];

    const metrics = calculateShiftMetrics(shifts, '2026-10');
    expect(metrics.totalHours).toBe(24);
    expect(metrics.totalGross).toBe(3300);
    expect(metrics.totalReceived).toBe(1400);
    expect(metrics.totalPending).toBe(1800);

    const ranking = calculateHourlyYieldRanking(shifts);
    expect(ranking[0].hospitalName).toBe("Hospital Copa D'Or");

    const rec = calculateShiftRecommendations(5000, 8000, 15000, 1500, '2026-11', 'Novembro');
    expect(rec.shiftsToCoverFixed).toBe(2);

    const timeline = projectCashFlowTimeline(getSampleMedicalShifts('2026-10'), 8000, 16000, '2026-10', 4);
    expect(timeline.length).toBe(4);
  });

  it('concilia plantão legado apenas com depósito do mesmo médico', () => {
    const shift: MedicalShift = {
      id: 'shift-1',
      partner: 'partner1',
      title: 'Plantão UPA',
      hospitalName: 'UPA 24h Tijuca / OSS',
      sector: 'porta',
      contractType: 'pj_oss',
      dateWorked: '2026-08-10',
      durationHours: 12,
      grossAmount: 1350,
      estimatedPayDate: '2026-10-10',
      status: 'pending',
    };
    const rules: HospitalIncomeMappingRule[] = [
      {
        id: 'r1',
        hospitalName: 'UPA 24h Tijuca / OSS',
        keywordPattern: 'VIVA RIO',
        createdAt: '2026-10-01',
      },
    ];
    const incomes: IncomeItem[] = [
      {
        id: 'inc-1',
        description: 'TED VIVA RIO REPASSE MEDICO',
        amount: 1350,
        date: '2026-10-09',
        recipient: 'partner1',
        type: 'salario',
      },
      {
        id: 'inc-other',
        description: 'TED VIVA RIO REPASSE MEDICO',
        amount: 1350,
        date: '2026-10-09',
        recipient: 'partner2',
        type: 'salario',
      },
    ];

    const res = findMatchingBankIncomesForShift(shift, incomes, rules);
    expect(res.exactMatches).toHaveLength(1);
    expect(res.exactMatches[0].id).toBe('inc-1');
  });
});
