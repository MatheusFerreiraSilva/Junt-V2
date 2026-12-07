import { describe, expect, it } from 'vitest';
import {
  EXPENSE_ARCHETYPES_CATALOG,
  FIXED_INSTALLMENT_CAP_RATE,
  buildInvoiceTripartiteBreakdown,
  buildTwelveMonthCashForecast,
  computeCardBillingCycleAndDueDate,
  computeConservativeBaseIncome,
  computeSixLayerCascadeSummary,
  computeSmartSpendingScore,
  createBillReserveEntry,
  evaluateDatedEventGuard,
  evaluateInstallmentCommitment,
  evaluateInstallmentPrepayment,
  evaluatePixVsInstallmentsArbitrage,
  evaluateTicketToTermLadder,
  settleBillReserveEntry,
  solveCapOverflowPurchase,
  solveMonthlyIrrFromPresentValue,
  summarizeBillReserveVault,
} from '../creditDebitEngine';
import { evaluateWaterfall } from '../waterfallEngine';
import type { BillReserveVaultEntry, InstallmentPlan } from '../../types/finance';

describe('creditDebitEngine — Protocolo Y v4 (Motor Determinístico)', () => {
  it('Cenário 1 (Cofre de Fatura Crédito 1x): reserva deduz Livre na Conta Agora em Dezembro e liquida em Janeiro com zero dupla contagem', () => {
    const reserve = createBillReserveEntry({
      id: 'res-supermercado-1',
      cardId: 'card-nubank',
      expenseId: 'tx-super-1',
      title: 'Supermercado Zona Sul (Crédito 1x)',
      amount: 150,
      purchaseDate: '2026-12-07',
      card: { closingDay: 20, dueDay: 5 },
      paidByUid: 'uid-a',
    });

    expect(reserve.status).toBe('reserved');
    expect(reserve.closingMonth).toBe('2026-12');
    expect(reserve.dueDate).toBe('2027-01-05');

    const decWaterfall = evaluateWaterfall({
      householdConfig: { allowanceFloor: 0, allowanceCap: 0, mandatoryGoalRate: 0.1 },
      liquidity: { settledIncomesTotal: 10000, previousMonthCarryOver: 0 },
      housingTotal: 0,
      essentialFixedTotal: 0,
      cancelableFixedTotal: 0,
      installmentsTotal: 0,
      groceriesAmount: 0,
      routineAmount: 0,
      bufferAmount: 0,
      executedGoalContributionsTotal: 0,
      wave: 1,
      billReserveVault: [reserve],
    });

    // R$ 150 travados no Cofre de Fatura reduzem imediatamente o caixa livre e somam na Camada 4
    expect(decWaterfall.billReserveVaultBalance).toBe(150);
    expect(decWaterfall.freeCashInAccountNow).toBe(9850);
    expect(decWaterfall.cascadeLayers.layers.routine.actualAmount).toBe(150);

    // Em Janeiro, quando a fatura é paga, o registro vira 'settled': sai da trava ativa sem gerar dupla contagem
    const settledReserve = settleBillReserveEntry(reserve, '2027-01-05T10:00:00.000Z');
    expect(settledReserve.status).toBe('settled');
    expect(summarizeBillReserveVault([settledReserve]).activeReservedTotal).toBe(0);

    const janWaterfall = evaluateWaterfall({
      householdConfig: { allowanceFloor: 0, allowanceCap: 0, mandatoryGoalRate: 0.1 },
      liquidity: { settledIncomesTotal: 10000, previousMonthCarryOver: 0 },
      housingTotal: 0,
      essentialFixedTotal: 0,
      cancelableFixedTotal: 0,
      installmentsTotal: 0,
      groceriesAmount: 150, // gasto de competência da fatura liquidada (sem soma dupla da reserva)
      routineAmount: 0,
      bufferAmount: 0,
      executedGoalContributionsTotal: 0,
      wave: 1,
      billReserveVault: [settledReserve],
    });

    expect(janWaterfall.billReserveVaultBalance).toBe(0);
    expect(janWaterfall.freeCashInAccountNow).toBe(9850);
    expect(janWaterfall.totalAllocatedOrSpent).toBe(150);
  });

  it('Cenário 2 (Renda Base Conservadora): ignora picos pontuais (bônus/extra) e calotes ao calcular o teto fixo de 20%', () => {
    const baseResult = computeConservativeBaseIncome({
      referenceMonthKey: '2026-12',
      monthsLookback: 3,
      incomes: [
        { amount: 8000, date: '2026-12-05', type: 'salario', recipient: 'partner1' },
        { amount: 15000, date: '2026-12-10', type: 'bonus', recipient: 'partner1' }, // pico pontual excluído
        { amount: 5000, date: '2026-12-12', type: 'extra', recipient: 'partner2' }, // extra pontual excluído
      ],
      shifts: [
        {
          id: 's1',
          doctorUid: 'uid-a',
          institution: 'Hospital A',
          shiftDate: '2026-12-02',
          hours: 12,
          grossAmount: 2000,
          netAmount: 2000,
          status: 'paid',
          expectedPayDate: '2026-12-06',
          paidAt: '2026-12-06',
        },
        {
          id: 's2',
          doctorUid: 'uid-b',
          institution: 'Hospital Calote',
          shiftDate: '2026-11-15',
          hours: 24,
          grossAmount: 4000,
          netAmount: 4000,
          status: 'defaulted', // calote excluído da base
          expectedPayDate: '2026-11-25',
        },
        {
          id: 's3',
          doctorUid: 'uid-a',
          institution: 'Evento Pontual',
          shiftDate: '2026-12-04',
          hours: 12,
          grossAmount: 6000,
          netAmount: 6000,
          status: 'paid',
          expectedPayDate: '2026-12-07',
          paidAt: '2026-12-07',
          isOneOffBonus: true,
        },
      ],
    });

    // Apenas salário fixo (R$ 8.000) + plantão recorrente (R$ 2.000) = R$ 10.000 conservadores
    expect(baseResult.fixedSalaryAndStipendMonthly).toBe(8000);
    expect(baseResult.recurringShiftNetAverage).toBe(2000);
    expect(baseResult.conservativeBaseMonthly).toBe(10000);
    expect(baseResult.excludedOneOffBonusOrExtra).toBe(26000);
    expect(baseResult.excludedDefaultedShifts).toBe(4000);

    // Teto fixo de 20% incide sobre R$ 10.000 (= R$ 2.000/mês), nunca sobre R$ 36.000
    const commitment = evaluateInstallmentCommitment({
      conservativeBaseMonthly: baseResult.conservativeBaseMonthly,
      activePlans: [
        { id: 'p1', installmentAmount: 1800, currentInstallment: 1, totalInstallments: 6 },
      ],
      proposedTotalAmount: 1000,
      proposedInstallmentsCount: 2, // +500/mês -> 2300 > 2000
    });

    expect(commitment.fixedCapRate).toBe(FIXED_INSTALLMENT_CAP_RATE);
    expect(commitment.capAmountMonthly).toBe(2000);
    expect(commitment.approved).toBe(false);
    expect(commitment.trafficLight).toBe('red');
    expect(commitment.overflowMonthly).toBe(300);
  });

  it('Cenário 3 (Solucionador de 3 Saídas): compra de R$ 4.000 estourando o teto devolve Híbrida, Compra Programada (1-4m Pote 2A) e Escada YYYY-MM', () => {
    const activePlans: InstallmentPlan[] = [
      {
        id: 'plan-notebook',
        title: 'Notebook Antigo',
        installmentAmount: 500,
        currentInstallment: 10,
        totalInstallments: 12,
        startCycleId: '2026_03',
        endCycleId: '2027_02', // Encerra em Fev/2027 -> Março/2027 libera R$ 500
      },
      {
        id: 'plan-sofa',
        title: 'Sofá Sala',
        installmentAmount: 1300,
        currentInstallment: 2,
        totalInstallments: 12,
        startCycleId: '2026_11',
        endCycleId: '2027_10',
      },
    ];

    // Renda Base = R$ 10.000 -> Teto 20% = R$ 2.000/mês; já comprometido = R$ 1.800/mês -> margem = R$ 200/mês
    // Nova compra: R$ 4.000 em 10x = R$ 400/mês (estoura em R$ 200/mês)
    const exits = solveCapOverflowPurchase({
      purchaseAmount: 4000,
      installmentsCount: 10,
      currentCommittedMonthly: 1800,
      conservativeBaseMonthly: 10000,
      activePlans,
      currentCycleId: '2026_12',
      title: 'Monitor Ultrawide',
      category: 'casa',
      cashDiscountPct: 0.1, // 10% à vista
    });

    expect(exits.isExceeded).toBe(true);
    expect(exits.availableMonthlyMargin).toBe(200);
    expect(exits.deficitMonthly).toBe(200);

    // Saída 1: Entrada de R$ 2.000 + R$ 2.000 em 10x de R$ 200
    expect(exits.hybridOption.feasible).toBe(true);
    expect(exits.hybridOption.downPaymentRequired).toBe(2000);
    expect(exits.hybridOption.financedRemainder).toBe(2000);
    expect(exits.hybridOption.resultingMonthlyInstallment).toBe(200);

    // Saída 2: Envelope no Pote 2A (1 a 4 meses) com 10% de desconto (R$ 3.600 à vista)
    expect(exits.programmedEnvelopeOption.targetMonths).toBeGreaterThanOrEqual(1);
    expect(exits.programmedEnvelopeOption.targetMonths).toBeLessThanOrEqual(4);
    expect(exits.programmedEnvelopeOption.discountedCashPrice).toBe(3600);
    expect(exits.programmedEnvelopeOption.estimatedSavings).toBe(400);
    expect(exits.programmedEnvelopeOption.envelopeDraft.status).toBe('saving');

    // Saída 3: Escada de Liberação encontra exatamente 2027-03 quando Notebook Antigo termina em 2027_02
    expect(exits.releaseStepOption.found).toBe(true);
    expect(exits.releaseStepOption.releaseMonthKey).toBe('2027-03');
    expect(exits.releaseStepOption.monthsToWait).toBe(3);
    expect(exits.releaseStepOption.freedMonthlyAmountAtRelease).toBe(500);
    expect(exits.releaseStepOption.projectedMarginAtRelease).toBe(700);
  });

  it('Cenário 4 (Trava de Evento Datado): bloqueia parcelamento em 10x para viagem em 3 meses e ativa DCA cambial internacional', () => {
    const blockedTrip = evaluateDatedEventGuard({
      purchaseDate: '2026-12-05',
      eventDate: '2027-03-10',
      requestedInstallments: 10,
      purchaseAmount: 6000,
      cardClosingDay: 20,
      isInternationalEvent: true,
    });

    expect(blockedTrip.monthsUntilEvent).toBe(3);
    expect(blockedTrip.maxAllowedInstallments).toBe(3);
    expect(blockedTrip.isBlocked).toBe(true);
    expect(blockedTrip.suggestCurrencyDCA).toBe(true);
    expect(blockedTrip.recommendedMonthlyEnvelopeAmount).toBe(2000);

    const allowedTrip = evaluateDatedEventGuard({
      purchaseDate: '2026-12-05',
      eventDate: '2027-03-10',
      requestedInstallments: 3,
      purchaseAmount: 6000,
      cardClosingDay: 20,
      isInternationalEvent: false,
    });

    expect(allowedTrip.isBlocked).toBe(false);
    expect(allowedTrip.suggestCurrencyDCA).toBe(false);
  });

  it('Cenário 5 (TIR via Bisseção + Filtro Protocolo X): calcula TIR exata e bloqueia queima de liquidez à vista se Escudo < 4m', () => {
    // À vista R$ 900 vs 10x de R$ 100 (= R$ 1.000): TIR mensal ~ 1,92% a.m. (>> CDI 0,85% a.m.)
    const irr = solveMonthlyIrrFromPresentValue(900, 100, 10);
    expect(irr).toBeCloseTo(0.0192, 3);

    // Com Escudo saudável (6 meses >= 4 meses): recomenda Pix à vista
    const shieldedYes = evaluatePixVsInstallmentsArbitrage({
      cashPrice: 900,
      installmentValue: 100,
      installmentsCount: 10,
      netMonthlyCdi: 0.0085,
      shieldBalance: 60000,
      monthlySurvivalBurnRate: 10000, // 6m
      shieldFloorMonths: 4,
    });

    expect(shieldedYes.shieldFloorProtected).toBe(true);
    expect(shieldedYes.impliedMonthlyIrr).toBeCloseTo(0.0192, 3);
    expect(shieldedYes.recommendedOption).toBe('pix_cash');
    expect(shieldedYes.netFinancialAdvantageCash).toBeGreaterThan(50);

    // Com Escudo abaixo do chão (< 4m): PROÍBE queimar liquidez à vista e manda para Compra Programada Pote 2A
    const shieldedNo = evaluatePixVsInstallmentsArbitrage({
      cashPrice: 900,
      installmentValue: 100,
      installmentsCount: 10,
      netMonthlyCdi: 0.0085,
      shieldBalance: 20000, // apenas 2 meses
      monthlySurvivalBurnRate: 10000,
      shieldFloorMonths: 4,
    });

    expect(shieldedNo.shieldFloorProtected).toBe(false);
    expect(shieldedNo.shieldMonthsCurrent).toBe(2);
    expect(shieldedNo.recommendedOption).toBe('programmed_envelope_pote2a');

    // Quando o desconto é pífio (1% em 10x: R$ 990 vs 10x100 -> TIR ~0,18% < CDI 0,85%): recomenda parcelar e investir
    const lowDiscount = evaluatePixVsInstallmentsArbitrage({
      cashPrice: 990,
      installmentValue: 100,
      installmentsCount: 10,
      netMonthlyCdi: 0.0085,
      shieldBalance: 60000,
      monthlySurvivalBurnRate: 10000,
    });
    expect(lowDiscount.recommendedOption).toBe('installments_and_invest');
  });

  it('Cenário 6 (Escudo de Fatura + Radar de Pulverização + Lente Individual): congela no calote/atraso, detecta >6 planos ou micro-parcelas e aplica splitRatio', () => {
    // 6A. Escudo de Fatura com atraso/calote hospitalar + caixa insuficiente para a fatura
    const billFrozen = evaluateInstallmentCommitment({
      conservativeBaseMonthly: 12000,
      activePlans: [
        { id: 'p1', installmentAmount: 1000, currentInstallment: 1, totalInstallments: 4 },
      ],
      proposedMonthlyInstallment: 200,
      freeCashInAccountNow: 900,
      upcomingInvoiceTotal: 2500,
      shifts: [
        {
          id: 'shift-late',
          institution: 'Hospital São Marcos',
          netAmount: 2400,
          status: 'overdue',
        },
      ],
    });

    expect(billFrozen.billShieldFrozen).toBe(true);
    expect(billFrozen.approved).toBe(false);
    expect(billFrozen.trafficLight).toBe('red');
    expect(billFrozen.billShieldReason).toContain('Hospital São Marcos');

    // 6B. Radar de Pulverização (> 6 planos OU micro-parcelas < 3% ocupando > 25% do teto de 20%)
    const microFragmented = evaluateInstallmentCommitment({
      conservativeBaseMonthly: 10000, // cap = R$ 2.000; 3% renda = R$ 300; 25% do cap = R$ 500
      activePlans: [
        { id: 'm1', installmentAmount: 120, currentInstallment: 1, totalInstallments: 4 },
        { id: 'm2', installmentAmount: 120, currentInstallment: 1, totalInstallments: 4 },
        { id: 'm3', installmentAmount: 120, currentInstallment: 1, totalInstallments: 4 },
        { id: 'm4', installmentAmount: 120, currentInstallment: 1, totalInstallments: 4 },
        { id: 'm5', installmentAmount: 120, currentInstallment: 1, totalInstallments: 4 },
      ], // 5 planos (< 6), mas R$ 600 em micro-parcelas = 30% do teto (> 25%)!
    });
    expect(microFragmented.fragmentationAlert).toBe(true);
    expect(microFragmented.microInstallmentsShareOfCap).toBeCloseTo(0.3, 2);

    const tooManyPlans = evaluateInstallmentCommitment({
      conservativeBaseMonthly: 20000, // micro-threshold = 600; 20% cap = 4000
      activePlans: Array.from({ length: 7 }, (_, i) => ({
        id: `big-${i}`,
        installmentAmount: 100,
        currentInstallment: 1,
        totalInstallments: 3,
      })), // 7 planos (> 6), embora soma = 700 (17,5% do cap)
    });
    expect(tooManyPlans.activePlansCount).toBe(7);
    expect(tooManyPlans.fragmentationAlert).toBe(true);

    // 6C. Radar de Limite Físico (> 75%)
    const physicalLimit = evaluateInstallmentCommitment({
      conservativeBaseMonthly: 20000,
      creditCards: [{ id: 'nubank', name: 'Nubank', closingDay: 20, dueDay: 5, limitAmount: 5000 }],
      activePlans: [
        { id: 'pl-nb', cardId: 'nubank', installmentAmount: 400, currentInstallment: 1, totalInstallments: 10 }, // 4000 restante -> 80% do limite
      ],
    });
    expect(physicalLimit.cardPhysicalLimitAlert).toBe(true);
    expect(physicalLimit.cardPhysicalLimitDetails[0].utilizationPct).toBe(80);

    // 6D. Lente Individual com splitRatio 70/30
    const partner1View = evaluateInstallmentCommitment({
      scope: 'individual',
      partnerId: 'uid-p1',
      partnerUidMap: { partner1Uid: 'uid-p1', partner2Uid: 'uid-p2' },
      conservativeBaseMonthly: 10000, // cap individual = R$ 2.000
      activePlans: [
        {
          id: 'shared-70-30',
          installmentAmount: 1000,
          currentInstallment: 1,
          totalInstallments: 6,
          splitRatio: { partner1Pct: 70, partner2Pct: 30 },
        },
      ],
    });
    expect(partner1View.currentCommittedMonthly).toBe(700);
    expect(partner1View.capUtilizationPct).toBe(35);
    expect(partner1View.trafficLight).toBe('green');
  });

  it('Cobre Catálogo dos 8 Arquétipos, Escada Ticket x Prazo, Cascata 6 Camadas, Fatura Tripartida, Previsão 12M e Score', () => {
    expect(Object.keys(EXPENSE_ARCHETYPES_CATALOG)).toHaveLength(8);
    expect(EXPENSE_ARCHETYPES_CATALOG.ephemeral_routine.maxRecommendedInstallments).toBe(1);
    expect(EXPENSE_ARCHETYPES_CATALOG.medical_career_annual.recommendedLayer).toBe('other_fixed');

    // Escada Ticket x Prazo
    expect(
      evaluateTicketToTermLadder({ purchaseAmount: 100, conservativeBaseMonthly: 10000, requestedInstallments: 3 })
        .withinLadder
    ).toBe(false); // 1% (<1.5%) exige 1x
    expect(
      evaluateTicketToTermLadder({ purchaseAmount: 300, conservativeBaseMonthly: 10000, requestedInstallments: 4 })
        .maxAllowedInstallments
    ).toBe(4);
    expect(
      evaluateTicketToTermLadder({ purchaseAmount: 1000, conservativeBaseMonthly: 10000, requestedInstallments: 10 })
        .maxAllowedInstallments
    ).toBe(10);
    expect(
      evaluateTicketToTermLadder({ purchaseAmount: 2500, conservativeBaseMonthly: 10000, requestedInstallments: 12 })
        .maxAllowedInstallments
    ).toBe(12);

    // Cascata de 6 Camadas (30/10/20/15/15/10 = 100%; operacionais = 75%)
    const cascade = computeSixLayerCascadeSummary({
      baseIncome: 10000,
      housingActual: 2800,
      otherFixedActual: 900,
      installmentsActual: 1850, // 92.5% do teto de 2000 -> warning (>85%)
      routineActual: 1200,
      allowancesActual: 1500,
      protocolXActual: 1000,
    });
    expect(cascade.operationalTotalRate).toBe(0.75);
    expect(cascade.totalAllocatedRate).toBe(1);
    expect(cascade.layers.installments.isFixedCeiling).toBe(true);
    expect(cascade.layers.installments.status).toBe('warning');

    // Fatura Tripartida (Camada 2 Assinatura + Camada 4 1x Cofre + Camada 3 Parcelas)
    const vaultEntry: BillReserveVaultEntry = createBillReserveEntry({
      id: 'res-1',
      cardId: 'card-1',
      title: 'Farmácia',
      amount: 120,
      purchaseDate: '2026-12-02',
      card: { closingDay: 20, dueDay: 5 },
    });
    const invoice = buildInvoiceTripartiteBreakdown({
      cycleId: '2026_12',
      creditCards: [{ id: 'card-1', name: 'C6 Carbon', closingDay: 20, dueDay: 5, limitAmount: 10000 }],
      transactions: [
        {
          id: 'tx-sub',
          title: 'UpToDate Assinatura',
          bucket: 'fixed_cancelable',
          amount: 180,
          date: '2026-12-01',
          paidByUid: 'uid-a',
          cycleId: '2026_12',
          billingCycleId: '2026_12',
          cardId: 'card-1',
          isRecurringSubscription: true,
        },
      ],
      billReserveVault: [vaultEntry],
      installmentPlans: [
        {
          id: 'pl-1',
          title: 'Laptop',
          installmentAmount: 500,
          currentInstallment: 2,
          totalInstallments: 10,
          startCycleId: '2026_11',
          endCycleId: '2027_08',
          cardId: 'card-1',
        },
      ],
    });
    expect(invoice.layer2RecurringTotal).toBe(180);
    expect(invoice.layer4OneTimeCashVaultTotal).toBe(120);
    expect(invoice.layer3InstallmentsTotal).toBe(500);
    expect(invoice.totalInvoice).toBe(800);

    // Antecipação de Parcelas com Escudo protegido vs abaixo do chão
    const prepayOk = evaluateInstallmentPrepayment({
      remainingInstallments: 6,
      installmentAmount: 200, // 1200 nominal
      prepaymentOfferAmount: 1050, // IRR > CDI
      shieldBalance: 50000,
      monthlySurvivalBurnRate: 10000,
    });
    expect(prepayOk.recommended).toBe(true);
    expect(prepayOk.freedMonthlyCapAmount).toBe(200);

    // Previsão 12M com detecção de degrau de liberação de parcela
    const forecast = buildTwelveMonthCashForecast({
      startCycleId: '2026_12',
      conservativeBaseMonthly: 10000,
      fixedMonthlyCommitments: 4000,
      variableMonthlyAverage: 1500,
      activePlans: [
        {
          id: 'end-feb',
          installmentAmount: 800,
          currentInstallment: 10,
          totalInstallments: 12,
          startCycleId: '2026_03',
          endCycleId: '2027_02',
        },
      ],
    });
    expect(forecast).toHaveLength(12);
    const mar = forecast.find((m) => m.monthKey === '2027-03');
    expect(mar?.hasReleaseStep).toBe(true);
    expect(mar?.releaseStepAmount).toBe(800);

    // Score Inteligente de Compras
    const score = computeSmartSpendingScore({
      commitment: { capUtilizationPct: 45, fragmentationAlert: false, billShieldFrozen: false },
      credit1xTotalInMonth: 500,
      credit1xReservedInVaultTotal: 500,
      cashArbitrageSavingsTotal: 1200,
    });
    expect(score.score).toBe(100);
    expect(score.grade).toBe('A');
    expect(score.economyVaultTotal).toBe(1200);

    // Ciclo/vencimento com fechamento dia 25 e vencimento dia 05
    const cycleSchedule = computeCardBillingCycleAndDueDate({
      purchaseDate: '2026-12-26',
      card: { closingDay: 25, dueDay: 5 },
    });
    expect(cycleSchedule.closingMonth).toBe('2027-01');
    expect(cycleSchedule.dueDate).toBe('2027-02-05');
  });
});
