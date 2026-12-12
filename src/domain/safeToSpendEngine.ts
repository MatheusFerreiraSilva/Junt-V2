import type {
  BillReserveVaultEntry,
  CycleDayProgress,
  EnvelopePaceStatus,
  ExpenseItem,
  HouseholdTransaction,
  Layer4RebalanceTransfer,
  Layer4SafeToSpendResult,
  TransactionBucket,
  WaterfallAutoReallocationSummary,
} from '../types/finance';
import { cycleIdToMonthKey, mapCategoryToBucket, monthKeyToCycleId } from '../utils/v23Helpers';
import { roundMoney } from './waterfallEngine';

const DAY_MS = 24 * 60 * 60 * 1000;

function parseISODateUTC(iso: string): Date {
  const clean = iso.trim().slice(0, 10);
  const [yStr, mStr, dStr] = clean.split('-');
  const y = Number(yStr) || new Date().getUTCFullYear();
  const m = Math.max(1, Math.min(12, Number(mStr) || 1));
  const d = Math.max(1, Math.min(31, Number(dStr) || 1));
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

function formatUTCDateISO(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function clampCycleStartDay(day: number | undefined): number {
  if (typeof day !== 'number' || !Number.isFinite(day)) return 1;
  return Math.max(1, Math.min(28, Math.trunc(day)));
}

function addOneMonthYearMonth(year: number, month1To12: number): { year: number; month: number } {
  if (month1To12 >= 12) {
    return { year: year + 1, month: 1 };
  }
  return { year, month: month1To12 + 1 };
}

function subOneMonthYearMonth(year: number, month1To12: number): { year: number; month: number } {
  if (month1To12 <= 1) {
    return { year: year - 1, month: 12 };
  }
  return { year, month: month1To12 - 1 };
}

function makeUTCDate(year: number, month1To12: number, day: number): Date {
  const maxDay = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  const safeDay = Math.max(1, Math.min(maxDay, day));
  return new Date(Date.UTC(year, month1To12 - 1, safeDay, 12, 0, 0));
}

/**
 * Calcula o progresso diário de um ciclo orçamentário respeitando `cycleStartDay` (1..28).
 * - Se `cycleId` for informado (ex: '2026_11'), usa esse mês de competência como referência.
 * - Caso contrário, deriva o ciclo ativo que contém `currentDateISO`.
 * - `daysRemaining` inclui o dia de hoje quando o ciclo está ativo (`>= 1`, nunca 0 no meio do mês).
 */
export function calculateCycleDayProgress(
  cycleStartDay = 1,
  currentDateISO?: string,
  cycleId?: string
): CycleDayProgress {
  const safeStartDay = clampCycleStartDay(cycleStartDay);
  const todayISO =
    currentDateISO && /^\d{4}-\d{2}-\d{2}/.test(currentDateISO.trim())
      ? currentDateISO.trim().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const todayDate = parseISODateUTC(todayISO);

  let startYear: number;
  let startMonth: number;
  let resolvedCycleId: string;

  if (cycleId && cycleId.trim()) {
    resolvedCycleId = monthKeyToCycleId(cycleId);
    const monthKey = cycleIdToMonthKey(resolvedCycleId);
    const [yStr, mStr] = monthKey.split('-');
    startYear = Number(yStr) || todayDate.getUTCFullYear();
    startMonth = Number(mStr) || todayDate.getUTCMonth() + 1;
  } else {
    const curY = todayDate.getUTCFullYear();
    const curM = todayDate.getUTCMonth() + 1;
    const curD = todayDate.getUTCDate();
    if (curD >= safeStartDay) {
      startYear = curY;
      startMonth = curM;
    } else {
      const prev = subOneMonthYearMonth(curY, curM);
      startYear = prev.year;
      startMonth = prev.month;
    }
    resolvedCycleId = `${startYear}_${String(startMonth).padStart(2, '0')}`;
  }

  const startDate = makeUTCDate(startYear, startMonth, safeStartDay);
  const nextYM = addOneMonthYearMonth(startYear, startMonth);
  const endDateExclusive = makeUTCDate(nextYM.year, nextYM.month, safeStartDay);

  const totalDaysInCycle = Math.max(
    1,
    Math.round((endDateExclusive.getTime() - startDate.getTime()) / DAY_MS)
  );
  const dayOffset = Math.round((todayDate.getTime() - startDate.getTime()) / DAY_MS);

  let elapsedDays: number;
  let daysRemaining: number;
  let elapsedRatio: number;
  let cycleState: CycleDayProgress['cycleState'];

  if (dayOffset < 0) {
    cycleState = 'future';
    elapsedDays = 0;
    daysRemaining = totalDaysInCycle;
    elapsedRatio = 0;
  } else if (dayOffset >= totalDaysInCycle) {
    cycleState = 'past';
    elapsedDays = totalDaysInCycle;
    daysRemaining = 0;
    elapsedRatio = 1;
  } else {
    cycleState = 'active';
    elapsedDays = dayOffset + 1;
    daysRemaining = Math.max(1, totalDaysInCycle - dayOffset);
    elapsedRatio = Number((elapsedDays / totalDaysInCycle).toFixed(6));
  }

  return {
    cycleId: resolvedCycleId,
    cycleStartDay: safeStartDay,
    cycleStartDate: formatUTCDateISO(startDate),
    cycleEndDateExclusive: formatUTCDateISO(endDateExclusive),
    currentDateISO: todayISO,
    totalDaysInCycle,
    elapsedDays,
    daysRemaining,
    elapsedRatio,
    cycleState,
  };
}

function buildEnvelopePaceStatus(params: {
  bucket: TransactionBucket;
  label: string;
  allocatedBudget: number;
  directSpent: number;
  credit1xReserved: number;
  dayProgress: CycleDayProgress;
}): EnvelopePaceStatus {
  const allocatedBudget = Math.max(0, roundMoney(params.allocatedBudget));
  const directSpent = Math.max(0, roundMoney(params.directSpent));
  const credit1xReserved = Math.max(0, roundMoney(params.credit1xReserved));
  const spentToDate = roundMoney(directSpent + credit1xReserved);
  const remainingBudget = roundMoney(allocatedBudget - spentToDate);
  const daysRemaining = params.dayProgress.daysRemaining;
  const dailySafeBudget =
    daysRemaining > 0 && remainingBudget > 0
      ? roundMoney(remainingBudget / daysRemaining)
      : 0;

  const idealSpentToDate = roundMoney(allocatedBudget * params.dayProgress.elapsedRatio);
  const paceDelta = roundMoney(idealSpentToDate - spentToDate);
  const utilizationPct =
    allocatedBudget > 0
      ? roundMoney((spentToDate / allocatedBudget) * 100)
      : spentToDate > 0
      ? 100
      : 0;

  let status: EnvelopePaceStatus['status'] = 'on_track';
  if (
    (allocatedBudget <= 0 && spentToDate > 0.01) ||
    spentToDate > allocatedBudget + 0.01 ||
    (params.dayProgress.elapsedRatio > 0 &&
      allocatedBudget > 0 &&
      spentToDate > idealSpentToDate * 1.15 + 0.01)
  ) {
    status = 'over_pace';
  } else if (
    allocatedBudget > 0 &&
    (spentToDate > idealSpentToDate * 1.02 + 0.01 || utilizationPct >= 85)
  ) {
    status = 'caution';
  }

  return {
    bucket: params.bucket,
    label: params.label,
    allocatedBudget,
    spentToDate,
    directSpent,
    credit1xReserved,
    remainingBudget,
    daysRemaining,
    dailySafeBudget,
    idealSpentToDate,
    paceDelta,
    utilizationPct,
    status,
  };
}

/**
 * Resolve o rebalanceamento automático ESTRITAMENTE dentro da Camada 4:
 * - Prioridade 1: Margem livre do Buffer de Imprevistos (`buffer`).
 * - Prioridade 2: Sobra do irmão (`routine` ou `groceries`), preservando opcionalmente `minDailyReservePerSibling * daysRemaining`.
 * - Saldo não coberto impacta `remainingUncovered` / `closingSurplus` (Camada 6).
 */
export function computeLayer4AutoReallocation(params: {
  cycleId: string;
  groceriesBudget: number;
  groceriesSpent: number;
  routineBudget: number;
  routineSpent: number;
  bufferBudget: number;
  bufferSpent: number;
  daysRemaining?: number;
  minDailyReservePerSibling?: number;
}): WaterfallAutoReallocationSummary {
  const groceriesBudget = Math.max(0, roundMoney(params.groceriesBudget));
  const groceriesSpent = Math.max(0, roundMoney(params.groceriesSpent));
  const routineBudget = Math.max(0, roundMoney(params.routineBudget));
  const routineSpent = Math.max(0, roundMoney(params.routineSpent));
  const bufferBudget = Math.max(0, roundMoney(params.bufferBudget));
  const bufferSpent = Math.max(0, roundMoney(params.bufferSpent));
  const daysRemaining = Math.max(0, Math.trunc(params.daysRemaining ?? 0));
  const minDailyReserve = Math.max(0, roundMoney(params.minDailyReservePerSibling ?? 0));

  const groceriesOverspend = Math.max(0, roundMoney(groceriesSpent - groceriesBudget));
  const routineOverspend = Math.max(0, roundMoney(routineSpent - routineBudget));
  const totalOverspend = roundMoney(groceriesOverspend + routineOverspend);

  let bufferAvailable = Math.max(0, roundMoney(bufferBudget - bufferSpent));
  const siblingReserveFloor = roundMoney(minDailyReserve * daysRemaining);
  let groceriesDonorAvailable =
    groceriesOverspend > 0
      ? 0
      : Math.max(0, roundMoney(groceriesBudget - Math.max(groceriesSpent, siblingReserveFloor)));
  let routineDonorAvailable =
    routineOverspend > 0
      ? 0
      : Math.max(0, roundMoney(routineBudget - Math.max(routineSpent, siblingReserveFloor)));

  let nextGroceriesBudget = groceriesBudget;
  let nextRoutineBudget = routineBudget;
  let nextBufferBudget = bufferBudget;

  let coveredByBuffer = 0;
  let coveredBySibling = 0;
  let remainingUncovered = 0;

  const transfers: Layer4RebalanceTransfer[] = [];
  const fromTotals = new Map<TransactionBucket, number>();
  const addFromTotal = (bucket: TransactionBucket, amount: number) => {
    fromTotals.set(bucket, roundMoney((fromTotals.get(bucket) ?? 0) + amount));
  };

  const absorbTarget = (targetBucket: 'groceries' | 'routine', overspend: number) => {
    if (overspend <= 0.005) return;
    let remaining = overspend;

    // Prioridade 1: Buffer de Imprevistos
    if (bufferAvailable > 0.005) {
      const fromBuf = roundMoney(Math.min(remaining, bufferAvailable));
      if (fromBuf > 0) {
        bufferAvailable = roundMoney(bufferAvailable - fromBuf);
        nextBufferBudget = roundMoney(nextBufferBudget - fromBuf);
        if (targetBucket === 'groceries') {
          nextGroceriesBudget = roundMoney(nextGroceriesBudget + fromBuf);
        } else {
          nextRoutineBudget = roundMoney(nextRoutineBudget + fromBuf);
        }
        coveredByBuffer = roundMoney(coveredByBuffer + fromBuf);
        remaining = roundMoney(remaining - fromBuf);
        transfers.push({ fromBucket: 'buffer', toBucket: targetBucket, amount: fromBuf });
        addFromTotal('buffer', fromBuf);
      }
    }

    // Prioridade 2: Irmão operacional dentro da Camada 4
    if (remaining > 0.005) {
      if (targetBucket === 'groceries' && routineDonorAvailable > 0.005) {
        const fromRoutine = roundMoney(Math.min(remaining, routineDonorAvailable));
        if (fromRoutine > 0) {
          routineDonorAvailable = roundMoney(routineDonorAvailable - fromRoutine);
          nextRoutineBudget = roundMoney(nextRoutineBudget - fromRoutine);
          nextGroceriesBudget = roundMoney(nextGroceriesBudget + fromRoutine);
          coveredBySibling = roundMoney(coveredBySibling + fromRoutine);
          remaining = roundMoney(remaining - fromRoutine);
          transfers.push({ fromBucket: 'routine', toBucket: 'groceries', amount: fromRoutine });
          addFromTotal('routine', fromRoutine);
        }
      } else if (targetBucket === 'routine' && groceriesDonorAvailable > 0.005) {
        const fromGroceries = roundMoney(Math.min(remaining, groceriesDonorAvailable));
        if (fromGroceries > 0) {
          groceriesDonorAvailable = roundMoney(groceriesDonorAvailable - fromGroceries);
          nextGroceriesBudget = roundMoney(nextGroceriesBudget - fromGroceries);
          nextRoutineBudget = roundMoney(nextRoutineBudget + fromGroceries);
          coveredBySibling = roundMoney(coveredBySibling + fromGroceries);
          remaining = roundMoney(remaining - fromGroceries);
          transfers.push({ fromBucket: 'groceries', toBucket: 'routine', amount: fromGroceries });
          addFromTotal('groceries', fromGroceries);
        }
      }
    }

    if (remaining > 0.005) {
      remainingUncovered = roundMoney(remainingUncovered + remaining);
    }
  };

  // Absorve o maior estouro primeiro ou na ordem Compra do Mês -> Rotina
  if (routineOverspend > groceriesOverspend) {
    absorbTarget('routine', routineOverspend);
    absorbTarget('groceries', groceriesOverspend);
  } else {
    absorbTarget('groceries', groceriesOverspend);
    absorbTarget('routine', routineOverspend);
  }

  const totalReallocated = roundMoney(coveredByBuffer + coveredBySibling);
  const coveredOverspendBucket: TransactionBucket | undefined =
    groceriesOverspend > 0.005 && routineOverspend <= 0.005
      ? 'groceries'
      : routineOverspend > 0.005 && groceriesOverspend <= 0.005
      ? 'routine'
      : groceriesOverspend > 0.005
      ? 'groceries'
      : undefined;

  return {
    cycleId: params.cycleId,
    fromBuckets: Array.from(fromTotals.entries()).map(([bucket, amount]) => ({
      bucket,
      amount,
    })),
    transfers,
    coveredOverspendBucket,
    hasOverspend: totalOverspend > 0.01,
    totalOverspend,
    totalReallocated,
    coveredByBuffer,
    coveredBySibling,
    coveredBySurplus: 0,
    remainingUncovered,
    impactOnClosingSurplus: remainingUncovered,
    canApplyRebalance: totalReallocated > 0.01,
    suggestedBudgets: {
      groceriesBudget: nextGroceriesBudget,
      routineBudget: nextRoutineBudget,
      unexpectedBufferLimit: nextBufferBudget,
    },
  };
}

function resolveVaultEntryLayer4Bucket(
  entry: BillReserveVaultEntry,
  txById: Map<string, HouseholdTransaction>,
  txByVaultId: Map<string, HouseholdTransaction>,
  expById: Map<string, ExpenseItem>,
  expByVaultId: Map<string, ExpenseItem>
): 'groceries' | 'routine' | 'buffer' {
  const matchedTx =
    (entry.expenseId ? txById.get(entry.expenseId) : undefined) ||
    (entry.id ? txByVaultId.get(entry.id) : undefined);
  if (matchedTx) {
    if (matchedTx.bucket === 'groceries') return 'groceries';
    if (matchedTx.bucket === 'buffer') return 'buffer';
    return 'routine';
  }
  const matchedExp =
    (entry.expenseId ? expById.get(entry.expenseId) : undefined) ||
    (entry.id ? expByVaultId.get(entry.id) : undefined);
  if (matchedExp) {
    const mapped = mapCategoryToBucket(
      matchedExp.category,
      matchedExp.nature,
      matchedExp.priority
    );
    if (mapped === 'groceries') return 'groceries';
    if (mapped === 'buffer') return 'buffer';
  }
  return 'routine';
}

/**
 * Avalia o ritmo Safe-to-Spend da Camada 4 (`Compra do Mês`, `Rotina` e `Buffer de Imprevistos`),
 * incorporando compras `Crédito 1x` travadas no Cofre de Fatura (`status === 'reserved'`) sem dupla contagem,
 * respeitando o teto da Camada 4 (15%) e a lente `Nós` vs `Meu Espaço`.
 */
export function evaluateLayer4SafeToSpend(params: {
  cycleId: string;
  cycleStartDay?: number;
  currentDateISO?: string;
  layer4CapAmount?: number;
  groceriesBudget: number;
  routineBudget: number;
  bufferBudget: number;
  groceriesSpent: number;
  routineSpent: number;
  bufferSpent: number;
  activeReservedVaultEntries?: BillReserveVaultEntry[];
  transactionsInCycle?: HouseholdTransaction[];
  legacyExpensesInCycle?: ExpenseItem[];
  viewLens?: 'couple' | 'individual';
  individualShareRatio?: number;
  minDailyReservePerSibling?: number;
}): Layer4SafeToSpendResult {
  const dayProgress = calculateCycleDayProgress(
    params.cycleStartDay ?? 1,
    params.currentDateISO,
    params.cycleId
  );

  const scope = params.viewLens === 'individual' ? 'individual' : 'couple';
  const ratio =
    scope === 'individual'
      ? Math.max(0, Math.min(1, Number(params.individualShareRatio ?? 0.5) || 0))
      : 1;

  // Map active 'reserved' Crédito 1x entries to Layer 4 sub-envelopes without double counting
  const txById = new Map<string, HouseholdTransaction>();
  const txByVaultId = new Map<string, HouseholdTransaction>();
  for (const tx of params.transactionsInCycle ?? []) {
    if (tx.id) txById.set(tx.id, tx);
    if (tx.billReserveId) txByVaultId.set(tx.billReserveId, tx);
  }
  const expById = new Map<string, ExpenseItem>();
  const expByVaultId = new Map<string, ExpenseItem>();
  for (const exp of params.legacyExpensesInCycle ?? []) {
    if (exp.id) expById.set(exp.id, exp);
    if (exp.billReserveId) expByVaultId.set(exp.billReserveId, exp);
  }

  let reservedGroceries = 0;
  let reservedRoutine = 0;
  let reservedBuffer = 0;

  for (const entry of params.activeReservedVaultEntries ?? []) {
    if (!entry || entry.status !== 'reserved' || !Number.isFinite(entry.amount) || entry.amount <= 0) {
      continue;
    }
    const target = resolveVaultEntryLayer4Bucket(
      entry,
      txById,
      txByVaultId,
      expById,
      expByVaultId
    );
    if (target === 'groceries') {
      reservedGroceries = roundMoney(reservedGroceries + entry.amount);
    } else if (target === 'buffer') {
      reservedBuffer = roundMoney(reservedBuffer + entry.amount);
    } else {
      reservedRoutine = roundMoney(reservedRoutine + entry.amount);
    }
  }

  const rawGroceries = Math.max(0, roundMoney(params.groceriesBudget * ratio));
  const rawRoutine = Math.max(0, roundMoney(params.routineBudget * ratio));
  const rawBuffer = Math.max(0, roundMoney(params.bufferBudget * ratio));
  let rawConfiguredTotal = roundMoney(rawGroceries + rawRoutine + rawBuffer);

  const hasExplicitCap =
    typeof params.layer4CapAmount === 'number' && Number.isFinite(params.layer4CapAmount);
  const layer4CapAmount = hasExplicitCap
    ? Math.max(0, roundMoney((params.layer4CapAmount ?? 0) * ratio))
    : rawConfiguredTotal;

  let allocGroceries = rawGroceries;
  let allocRoutine = rawRoutine;
  let allocBuffer = rawBuffer;
  let isCappedByLayer4 = false;

  if (rawConfiguredTotal <= 0 && layer4CapAmount > 0) {
    allocGroceries = roundMoney(layer4CapAmount * 0.5);
    allocRoutine = roundMoney(layer4CapAmount * 0.33);
    allocBuffer = roundMoney(Math.max(0, layer4CapAmount - allocGroceries - allocRoutine));
    rawConfiguredTotal = layer4CapAmount;
  } else if (hasExplicitCap && rawConfiguredTotal > layer4CapAmount + 0.01) {
    isCappedByLayer4 = true;
    if (layer4CapAmount <= 0) {
      allocGroceries = 0;
      allocRoutine = 0;
      allocBuffer = 0;
    } else {
      const capFactor = layer4CapAmount / rawConfiguredTotal;
      allocGroceries = roundMoney(rawGroceries * capFactor);
      allocRoutine = roundMoney(rawRoutine * capFactor);
      allocBuffer = roundMoney(Math.max(0, layer4CapAmount - allocGroceries - allocRoutine));
    }
  }

  const directGroceries = Math.max(0, roundMoney(params.groceriesSpent * ratio));
  const directRoutine = Math.max(0, roundMoney(params.routineSpent * ratio));
  const directBuffer = Math.max(0, roundMoney(params.bufferSpent * ratio));

  const resGroceries = roundMoney(reservedGroceries * ratio);
  const resRoutine = roundMoney(reservedRoutine * ratio);
  const resBuffer = roundMoney(reservedBuffer * ratio);

  const groceriesEnv = buildEnvelopePaceStatus({
    bucket: 'groceries',
    label: 'Compra do Mês',
    allocatedBudget: allocGroceries,
    directSpent: directGroceries,
    credit1xReserved: resGroceries,
    dayProgress,
  });
  const routineEnv = buildEnvelopePaceStatus({
    bucket: 'routine',
    label: 'Rotina & Crédito 1x',
    allocatedBudget: allocRoutine,
    directSpent: directRoutine,
    credit1xReserved: resRoutine,
    dayProgress,
  });
  const bufferEnv = buildEnvelopePaceStatus({
    bucket: 'buffer',
    label: 'Buffer de Imprevistos',
    allocatedBudget: allocBuffer,
    directSpent: directBuffer,
    credit1xReserved: resBuffer,
    dayProgress,
  });

  const totalAllocatedBudget = roundMoney(
    groceriesEnv.allocatedBudget + routineEnv.allocatedBudget + bufferEnv.allocatedBudget
  );
  const totalSpentToDate = roundMoney(
    groceriesEnv.spentToDate + routineEnv.spentToDate + bufferEnv.spentToDate
  );
  const credit1xReservedTotal = roundMoney(resGroceries + resRoutine + resBuffer);
  const totalRemainingBudget = roundMoney(totalAllocatedBudget - totalSpentToDate);
  const totalDailySafeSpend =
    dayProgress.daysRemaining > 0 && totalRemainingBudget > 0
      ? roundMoney(totalRemainingBudget / dayProgress.daysRemaining)
      : 0;
  const totalIdealSpentToDate = roundMoney(totalAllocatedBudget * dayProgress.elapsedRatio);
  const totalPaceDelta = roundMoney(totalIdealSpentToDate - totalSpentToDate);

  let overallStatus: Layer4SafeToSpendResult['overallStatus'] = 'on_track';
  if (
    totalSpentToDate > totalAllocatedBudget + 0.01 ||
    groceriesEnv.status === 'over_pace' ||
    routineEnv.status === 'over_pace' ||
    bufferEnv.status === 'over_pace'
  ) {
    overallStatus = 'over_pace';
  } else if (
    groceriesEnv.status === 'caution' ||
    routineEnv.status === 'caution' ||
    bufferEnv.status === 'caution'
  ) {
    overallStatus = 'caution';
  }

  const reallocation = computeLayer4AutoReallocation({
    cycleId: dayProgress.cycleId,
    groceriesBudget: groceriesEnv.allocatedBudget,
    groceriesSpent: groceriesEnv.spentToDate,
    routineBudget: routineEnv.allocatedBudget,
    routineSpent: routineEnv.spentToDate,
    bufferBudget: bufferEnv.allocatedBudget,
    bufferSpent: bufferEnv.spentToDate,
    daysRemaining: dayProgress.daysRemaining,
    minDailyReservePerSibling: params.minDailyReservePerSibling,
  });

  return {
    cycleId: dayProgress.cycleId,
    scope,
    dayProgress,
    layer4CapAmount,
    rawConfiguredTotal,
    isCappedByLayer4,
    totalAllocatedBudget,
    totalSpentToDate,
    credit1xReservedTotal,
    totalRemainingBudget,
    totalDailySafeSpend,
    totalIdealSpentToDate,
    totalPaceDelta,
    overallStatus,
    envelopes: {
      groceries: groceriesEnv,
      routine: routineEnv,
      buffer: bufferEnv,
    },
    reallocation,
  };
}
