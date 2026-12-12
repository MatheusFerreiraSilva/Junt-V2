import { describe, expect, it } from 'vitest';
import {
  calculateCycleDayProgress,
  computeLayer4AutoReallocation,
  evaluateLayer4SafeToSpend,
} from '../safeToSpendEngine';
import { evaluateWaterfall } from '../waterfallEngine';

describe('Etapa 19 — Protocolo D.3 (safeToSpendEngine)', () => {
  it('calculates cycle day progress accurately for cycleStartDay = 1 and custom cycleStartDay = 5', () => {
    const start1 = calculateCycleDayProgress(1, '2026-12-11', '2026_12');
    expect(start1.totalDaysInCycle).toBe(31);
    expect(start1.elapsedDays).toBe(11);
    expect(start1.daysRemaining).toBe(21); // inclui hoje (11..31)
    expect(start1.cycleState).toBe('active');

    const start5 = calculateCycleDayProgress(5, '2026-12-10', '2026_12');
    expect(start5.cycleStartDate).toBe('2026-12-05');
    expect(start5.cycleEndDateExclusive).toBe('2027-01-05');
    expect(start5.totalDaysInCycle).toBe(31);
    expect(start5.elapsedDays).toBe(6);
    expect(start5.daysRemaining).toBe(26);

    const pastCycle = calculateCycleDayProgress(1, '2026-12-11', '2026_11');
    expect(pastCycle.cycleState).toBe('past');
    expect(pastCycle.daysRemaining).toBe(0);
    expect(pastCycle.elapsedRatio).toBe(1);

    const futureCycle = calculateCycleDayProgress(1, '2026-12-11', '2027_01');
    expect(futureCycle.cycleState).toBe('future');
    expect(futureCycle.elapsedDays).toBe(0);
    expect(futureCycle.daysRemaining).toBe(31);
  });

  it('attributes reserved Crédito 1x entries to the right Layer 4 envelope without double-counting after settlement', () => {
    // Caso A: Compra de R$ 300 em groceries paga no Crédito 1x (reserved no Cofre, excluída de bucketBreakdown)
    const withReserved = evaluateLayer4SafeToSpend({
      cycleId: '2026_12',
      cycleStartDay: 1,
      currentDateISO: '2026-12-11',
      layer4CapAmount: 3000,
      groceriesBudget: 1500,
      routineBudget: 1000,
      bufferBudget: 500,
      groceriesSpent: 200,
      routineSpent: 150,
      bufferSpent: 0,
      activeReservedVaultEntries: [
        {
          id: 'vault-1',
          cardId: 'card-1',
          expenseId: 'tx-groc-1x',
          title: 'Supermercado 1x',
          amount: 300,
          purchaseDate: '2026-12-10',
          closingMonth: '2026-12',
          dueDate: '2026-12-17',
          status: 'reserved',
        },
      ],
      transactionsInCycle: [
        {
          id: 'tx-groc-1x',
          cycleId: '2026_12',
          bucket: 'groceries',
          title: 'Supermercado 1x',
          amount: 300,
          date: '2026-12-10',
          paidByUid: 'uid-a',
          billReserveId: 'vault-1',
        },
      ],
    });

    expect(withReserved.envelopes.groceries.spentToDate).toBe(500);
    expect(withReserved.envelopes.groceries.credit1xReserved).toBe(300);
    expect(withReserved.credit1xReservedTotal).toBe(300);
    expect(withReserved.totalSpentToDate).toBe(650);

    // Caso B: Após quitação ('settled'), a entrada sai do vault ativo e entra direto no groceriesSpent
    const afterSettled = evaluateLayer4SafeToSpend({
      cycleId: '2026_12',
      cycleStartDay: 1,
      currentDateISO: '2026-12-11',
      layer4CapAmount: 3000,
      groceriesBudget: 1500,
      routineBudget: 1000,
      bufferBudget: 500,
      groceriesSpent: 500,
      routineSpent: 150,
      bufferSpent: 0,
      activeReservedVaultEntries: [],
      transactionsInCycle: [
        {
          id: 'tx-groc-1x',
          cycleId: '2026_12',
          bucket: 'groceries',
          title: 'Supermercado 1x',
          amount: 300,
          date: '2026-12-10',
          paidByUid: 'uid-a',
          billReserveId: 'vault-1',
        },
      ],
    });

    expect(afterSettled.envelopes.groceries.spentToDate).toBe(500);
    expect(afterSettled.credit1xReservedTotal).toBe(0);
    expect(afterSettled.totalSpentToDate).toBe(650);
  });

  it('clamps configured budgets proportionally when exceeding Layer 4 15% cap and scales individual viewLens', () => {
    const coupleResult = evaluateLayer4SafeToSpend({
      cycleId: '2026_12',
      cycleStartDay: 1,
      currentDateISO: '2026-12-16',
      layer4CapAmount: 3000,
      groceriesBudget: 3000,
      routineBudget: 2000,
      bufferBudget: 1000,
      groceriesSpent: 600,
      routineSpent: 400,
      bufferSpent: 0,
      viewLens: 'couple',
    });

    expect(coupleResult.isCappedByLayer4).toBe(true);
    expect(coupleResult.totalAllocatedBudget).toBe(3000);
    expect(coupleResult.envelopes.groceries.allocatedBudget).toBe(1500);
    expect(coupleResult.envelopes.routine.allocatedBudget).toBe(1000);
    expect(coupleResult.envelopes.buffer.allocatedBudget).toBe(500);

    const individualResult = evaluateLayer4SafeToSpend({
      cycleId: '2026_12',
      cycleStartDay: 1,
      currentDateISO: '2026-12-16',
      layer4CapAmount: 3000,
      groceriesBudget: 3000,
      routineBudget: 2000,
      bufferBudget: 1000,
      groceriesSpent: 600,
      routineSpent: 400,
      bufferSpent: 0,
      viewLens: 'individual',
      individualShareRatio: 0.4,
    });

    expect(individualResult.totalAllocatedBudget).toBe(1200);
    expect(individualResult.totalSpentToDate).toBe(400);
  });

  it('reallocates overspend strictly within Layer 4 (Priority 1 Buffer -> Priority 2 Sibling -> Uncovered surplus alert)', () => {
    // Estouro de R$ 700 em groceries; Buffer livre = 500; Routine tem orçamento 1000 e gasto 400 (margem 600, com reserva mínima 10/dia x 10d = 100 -> 500 doáveis)
    const plan = computeLayer4AutoReallocation({
      cycleId: '2026_12',
      groceriesBudget: 1500,
      groceriesSpent: 2200,
      routineBudget: 1000,
      routineSpent: 400,
      bufferBudget: 500,
      bufferSpent: 0,
      daysRemaining: 10,
      minDailyReservePerSibling: 10,
    });

    expect(plan.hasOverspend).toBe(true);
    expect(plan.totalOverspend).toBe(700);
    expect(plan.coveredByBuffer).toBe(500);
    expect(plan.coveredBySibling).toBe(200);
    expect(plan.remainingUncovered).toBe(0);
    expect(plan.suggestedBudgets).toEqual({
      groceriesBudget: 2200,
      routineBudget: 800,
      unexpectedBufferLimit: 0,
    });

    // Quando nem Buffer nem irmão cobrem o total, restante impacta Sobra / Camada 6
    const uncoveredPlan = computeLayer4AutoReallocation({
      cycleId: '2026_12',
      groceriesBudget: 1500,
      groceriesSpent: 2900,
      routineBudget: 1000,
      routineSpent: 800,
      bufferBudget: 500,
      bufferSpent: 100,
      daysRemaining: 10,
      minDailyReservePerSibling: 0,
    });

    expect(uncoveredPlan.totalOverspend).toBe(1400);
    expect(uncoveredPlan.coveredByBuffer).toBe(400);
    expect(uncoveredPlan.coveredBySibling).toBe(200);
    expect(uncoveredPlan.remainingUncovered).toBe(800);
    expect(uncoveredPlan.impactOnClosingSurplus).toBe(800);
  });

  it('ensures internal layer4:* audit entries in boostTransfers never alter personal allowance ledgers', () => {
    const evalResult = evaluateWaterfall({
      householdConfig: {
        memberUids: ['uid-a', 'uid-b'],
        allowanceFloor: 500,
        allowanceCap: 2000,
      },
      liquidity: {
        settledIncomesTotal: 20000,
      },
      housingTotal: 4000,
      essentialFixedTotal: 1000,
      cancelableFixedTotal: 0,
      installmentsTotal: 1000,
      groceriesAmount: 1500,
      routineAmount: 1000,
      bufferAmount: 0,
      boostTransfers: [
        {
          fromUid: 'layer4:buffer',
          toUid: 'layer4:groceries',
          amount: 400,
          createdAt: '2026-12-11T12:00:00Z',
        },
      ],
      partnerA: { uid: 'uid-a' },
      partnerB: { uid: 'uid-b' },
    });

    expect(evalResult.closingLedgers.walletA.walletRecord.boostsNet).toBe(0);
    expect(evalResult.closingLedgers.walletB.walletRecord.boostsNet).toBe(0);
  });
});
