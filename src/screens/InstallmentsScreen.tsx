import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingDown,
  Zap,
} from 'lucide-react';
import { AdvanceInstallmentModal } from '../components/AdvanceInstallmentModal';
import { BillReserveVaultCard } from '../components/cards/BillReserveVaultCard';
import { ProgrammedPurchasesCard } from '../components/cards/ProgrammedPurchasesCard';
import { FragmentationRadarCard } from '../components/credit/FragmentationRadarCard';
import { InstallmentCapHeroCard } from '../components/credit/InstallmentCapHeroCard';
import { InvoiceTripartitePanel } from '../components/credit/InvoiceTripartitePanel';
import { SmartPurchaseSimulatorCard } from '../components/credit/SmartPurchaseSimulatorCard';
import { SmartSpendingScoreCard } from '../components/credit/SmartSpendingScoreCard';
import { CATEGORIES_BASE, useFinance } from '../context/FinanceContext';
import {
  DEFAULT_NET_MONTHLY_CDI,
  DEFAULT_SHIELD_FLOOR_MONTHS,
  EXPENSE_ARCHETYPES_CATALOG,
  buildInvoiceTripartiteBreakdown,
  buildTwelveMonthCashForecast,
  computeConservativeBaseIncome,
  computeSmartSpendingScore,
  evaluateInstallmentCommitment,
  summarizeBillReserveVault,
} from '../domain/creditDebitEngine';
import { roundMoney } from '../domain/waterfallEngine';
import {
  CreditDebitScope,
  EconomyVaultBreakdown,
  InstallmentPlan,
  InstallmentPurchase,
  ProgrammedPurchaseEnvelope,
  ScreenId,
} from '../types/finance';
import {
  addMonths,
  formatCurrency,
  formatMonthYear,
  formatShortMonthYear,
} from '../utils/formatters';
import { buildInstallmentSchedule, remainingInstallmentValue } from '../utils/installmentMoney';
import { cycleIdToMonthKey } from '../utils/v23Helpers';

function normalizeCardBucketId(rawCardId?: string | null): string {
  const clean = (rawCardId || '').trim();
  if (!clean || clean === 'sem_cartao' || clean === 'default_card') {
    return 'default_card';
  }
  return clean;
}

interface InstallmentsScreenProps {
  onOpenInstallmentModal: () => void;
  onNavigate?: (screen: ScreenId) => void;
}

function resolvePlanShareForPartner(
  plan: InstallmentPlan,
  legacyMatch: InstallmentPurchase | undefined,
  myPartnerRole: 'partner1' | 'partner2'
): number {
  const splitRatio = plan.splitRatio ?? legacyMatch?.splitRatio;
  if (splitRatio) {
    const p1 = Number(splitRatio.partner1Pct) || 0;
    const p2 = Number(splitRatio.partner2Pct) || 0;
    const total = p1 + p2;
    if (total > 0) {
      return myPartnerRole === 'partner1' ? p1 / total : p2 / total;
    }
  }
  const paidBy = legacyMatch?.paidBy;
  if (paidBy === myPartnerRole) return 1;
  if (paidBy === 'partner1' || paidBy === 'partner2') return 0;
  return 0.5;
}

export const InstallmentsScreen: React.FC<InstallmentsScreenProps> = ({
  onOpenInstallmentModal,
  onNavigate,
}) => {
  const {
    state,
    currentUser,
    activeCycleId,
    householdConfig,
    waterfallResult,
    v23InstallmentPlans = [],
    activeInstallments = [],
    addCascadeTransaction,
    recordInstallmentPayment,
    reverseInstallmentPayment,
    deleteInstallment,
    viewLens = 'couple',
    creditDebitSummary,
    v23Transactions = [],
    v23MedicalShifts = [],
    billReserveVault = [],
    billReserveVaultBalance = 0,
    programmedPurchases = [],
    programmedPurchaseLockedBalance = 0,
    settleBillReserveEntry,
    settleBillReserveGroup,
    createProgrammedPurchase,
    fundProgrammedPurchase,
    completeProgrammedPurchasePix,
    cancelProgrammedPurchase,
    v23PillarGoals = [],
    investmentPolicy,
    shieldMetrics,
    threePotsSummary,
    rollingEssentialCost,
    coupleAccount,
    careerCosts = [],
  } = useFinance();

  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [selectedAdvanceInst, setSelectedAdvanceInst] = useState<InstallmentPurchase | null>(null);
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string>('all');

  const scope: CreditDebitScope = viewLens === 'individual' ? 'individual' : 'couple';
  const partnerUidMap = useMemo(
    () => ({
      partner1Uid: coupleAccount?.partner1Uid || householdConfig.memberUids?.[0] || currentUser?.uid,
      partner2Uid: coupleAccount?.partner2Uid || householdConfig.memberUids?.[1],
    }),
    [coupleAccount?.partner1Uid, coupleAccount?.partner2Uid, householdConfig.memberUids, currentUser?.uid]
  );

  const myPartnerRole: 'partner1' | 'partner2' = useMemo(() => {
    if (currentUser?.uid && partnerUidMap.partner2Uid === currentUser.uid) {
      return 'partner2';
    }
    return 'partner1';
  }, [currentUser?.uid, partnerUidMap.partner2Uid]);

  const myPartnerName =
    myPartnerRole === 'partner2'
      ? state.profile?.partner2Name || currentUser?.displayName || 'Você'
      : state.profile?.partner1Name || currentUser?.displayName || 'Você';

  const creditCards = useMemo(
    () => householdConfig.creditCards || [],
    [householdConfig.creditCards]
  );
  const legacyById = useMemo(
    () => new Map(activeInstallments.map((inst) => [inst.id, inst])),
    [activeInstallments]
  );

  // Scoped installment plans so Meu Espaço strictly filters/scales partner shares
  const scopedPlans = useMemo(() => {
    return v23InstallmentPlans
      .map((plan) => {
        const legacy = plan.id ? legacyById.get(plan.id) : undefined;
        const share =
          scope === 'individual' ? resolvePlanShareForPartner(plan, legacy, myPartnerRole) : 1;
        if (share <= 0) return null;
        return {
          plan:
            share < 1
              ? {
                  ...plan,
                  installmentAmount: Number((plan.installmentAmount * share).toFixed(2)),
                }
              : plan,
          rawPlan: plan,
          share,
          legacy,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [v23InstallmentPlans, legacyById, scope, myPartnerRole]);

  // Conservative base income for both couple and individual simulator modes
  const coupleConservativeBase = useMemo(() => {
    if (creditDebitSummary && creditDebitSummary.scope === 'couple') {
      return creditDebitSummary.conservativeBase;
    }
    const declaredCoupleFallback =
      (state.profile?.partner1Income || 0) + (state.profile?.partner2Income || 0) ||
      waterfallResult?.liquidity?.referenceIncome3M ||
      0;
    return computeConservativeBaseIncome({
      incomes: state.incomes || [],
      shifts: v23MedicalShifts,
      scope: 'couple',
      partnerUidMap,
      defaultShiftTaxRate: householdConfig.defaultShiftTaxRate,
      referenceMonthKey: state.currentMonth,
      fallbackFixedMonthlyIncome: declaredCoupleFallback,
    });
  }, [
    creditDebitSummary,
    state.incomes,
    state.currentMonth,
    state.profile?.partner1Income,
    state.profile?.partner2Income,
    waterfallResult?.liquidity?.referenceIncome3M,
    v23MedicalShifts,
    partnerUidMap,
    householdConfig.defaultShiftTaxRate,
  ]);

  const individualConservativeBase = useMemo(() => {
    if (creditDebitSummary && creditDebitSummary.scope === 'individual') {
      return creditDebitSummary.conservativeBase;
    }
    const partnerDeclared =
      myPartnerRole === 'partner2'
        ? state.profile?.partner2Income || 0
        : state.profile?.partner1Income || 0;
    const fallback =
      partnerDeclared > 0
        ? partnerDeclared
        : (coupleConservativeBase.conservativeBaseMonthly || 0) * 0.5;
    return computeConservativeBaseIncome({
      incomes: state.incomes || [],
      shifts: v23MedicalShifts,
      scope: 'individual',
      partnerId: myPartnerRole,
      partnerUidMap,
      defaultShiftTaxRate: householdConfig.defaultShiftTaxRate,
      referenceMonthKey: state.currentMonth,
      fallbackFixedMonthlyIncome: fallback,
    });
  }, [
    creditDebitSummary,
    myPartnerRole,
    state.profile?.partner1Income,
    state.profile?.partner2Income,
    state.incomes,
    state.currentMonth,
    coupleConservativeBase.conservativeBaseMonthly,
    v23MedicalShifts,
    partnerUidMap,
    householdConfig.defaultShiftTaxRate,
  ]);

  const activeConservativeBase =
    scope === 'individual' ? individualConservativeBase : coupleConservativeBase;

  const commitment = useMemo(() => {
    if (creditDebitSummary && creditDebitSummary.scope === scope) {
      return creditDebitSummary.installmentCommitment;
    }
    return evaluateInstallmentCommitment({
      conservativeBaseMonthly: activeConservativeBase.conservativeBaseMonthly,
      activePlans: v23InstallmentPlans,
      scope,
      partnerId: scope === 'individual' ? myPartnerRole : undefined,
      partnerUidMap,
      currentCycleId: activeCycleId,
      shifts: v23MedicalShifts,
      hospitals: householdConfig.hospitals,
      creditCards,
      billReserveVault,
      freeCashInAccountNow: waterfallResult?.freeCashInAccountNow,
    });
  }, [
    creditDebitSummary,
    scope,
    activeConservativeBase.conservativeBaseMonthly,
    v23InstallmentPlans,
    myPartnerRole,
    partnerUidMap,
    activeCycleId,
    v23MedicalShifts,
    householdConfig.hospitals,
    creditCards,
    billReserveVault,
    waterfallResult?.freeCashInAccountNow,
  ]);

  const invoiceTripartite = useMemo(() => {
    if (creditDebitSummary && creditDebitSummary.scope === scope) {
      return creditDebitSummary.invoiceTripartite;
    }
    return buildInvoiceTripartiteBreakdown({
      cycleId: activeCycleId,
      creditCards,
      transactions: v23Transactions,
      legacyExpenses: state.expenses || [],
      installmentPlans: scopedPlans.map((s) => s.plan),
      legacyInstallments: activeInstallments,
      billReserveVault,
    });
  }, [
    creditDebitSummary,
    scope,
    activeCycleId,
    creditCards,
    v23Transactions,
    state.expenses,
    scopedPlans,
    activeInstallments,
    billReserveVault,
  ]);

  const billReserveSummary = useMemo(() => {
    if (creditDebitSummary && creditDebitSummary.scope === scope) {
      return creditDebitSummary.billReserveSummary;
    }
    return summarizeBillReserveVault(billReserveVault);
  }, [creditDebitSummary, scope, billReserveVault]);

  const economyVaultBreakdown = useMemo<EconomyVaultBreakdown>(() => {
    if (
      creditDebitSummary &&
      creditDebitSummary.scope === scope &&
      creditDebitSummary.economyVaultBreakdown
    ) {
      return creditDebitSummary.economyVaultBreakdown;
    }
    return {
      cashDiscounts: 0,
      prepaymentDiscounts: 0,
      avoidedInterest: 0,
      total: 0,
    };
  }, [creditDebitSummary, scope]);

  const smartSpendingScore = useMemo(() => {
    if (
      creditDebitSummary &&
      creditDebitSummary.scope === scope &&
      creditDebitSummary.smartSpendingScore
    ) {
      return creditDebitSummary.smartSpendingScore;
    }
    return computeSmartSpendingScore({
      commitment,
      credit1xTotalInMonth: invoiceTripartite.layer4OneTimeCashVaultTotal,
      credit1xReservedInVaultTotal: roundMoney(
        billReserveSummary.activeReservedTotal + billReserveSummary.settledTotal
      ),
      cashArbitrageSavingsTotal: economyVaultBreakdown.cashDiscounts,
      prepaymentSavingsTotal: economyVaultBreakdown.prepaymentDiscounts,
      avoidedInterestTotal: economyVaultBreakdown.avoidedInterest,
    });
  }, [
    creditDebitSummary,
    scope,
    commitment,
    invoiceTripartite.layer4OneTimeCashVaultTotal,
    billReserveSummary.activeReservedTotal,
    billReserveSummary.settledTotal,
    economyVaultBreakdown.cashDiscounts,
    economyVaultBreakdown.prepaymentDiscounts,
    economyVaultBreakdown.avoidedInterest,
  ]);

  // 8-month Release Step Timeline (buildTwelveMonthCashForecast) over Conservative Base Income
  const releaseTimeline = useMemo(() => {
    const activeMonthKey = cycleIdToMonthKey(activeCycleId);
    const transactionsInStartCycle = v23Transactions.filter(
      (tx) => tx.cycleId === activeCycleId
    );
    const legacyExpensesInStartCycle = (state.expenses || []).filter(
      (exp) =>
        exp &&
        !exp.isSplitParent &&
        !exp.isExcludedFromMonthlyBudget &&
        exp.fundingSource !== 'personal_allowance' &&
        (exp.date || '').slice(0, 7) === activeMonthKey
    );

    const forecast = buildTwelveMonthCashForecast({
      startCycleId: activeCycleId,
      conservativeBaseMonthly: activeConservativeBase.conservativeBaseMonthly,
      fixedMonthlyCommitments: 0,
      variableMonthlyAverage: 0,
      activePlans: scopedPlans.map((s) => s.plan),
      receivableShifts: v23MedicalShifts.map((s) => ({
        hospitalId: s.hospitalId,
        institution: s.institution,
        shiftDate: s.shiftDate,
        expectedPayDate: s.expectedPayDate,
        grossAmount: s.grossAmount,
        netAmount: s.netAmount,
        v2Status: s.status,
      })),
      hospitals: householdConfig.hospitals,
      careerCosts,
      transactionsInStartCycle,
      legacyExpensesInStartCycle,
    });
    return forecast.slice(0, 8).map((month) => {
      const capPct =
        activeConservativeBase.conservativeBaseMonthly > 0
          ? Number(
              (
                (month.installmentsProjected / activeConservativeBase.conservativeBaseMonthly) *
                100
              ).toFixed(1)
            )
          : 0;
      return {
        ...month,
        incomePct: capPct,
      };
    });
  }, [
    activeCycleId,
    activeConservativeBase.conservativeBaseMonthly,
    scopedPlans,
    v23MedicalShifts,
    householdConfig.hospitals,
    careerCosts,
    v23Transactions,
    state.expenses,
  ]);

  const nextReleaseMilestone = useMemo(
    () => releaseTimeline.find((m, idx) => idx > 0 && m.hasReleaseStep) || null,
    [releaseTimeline]
  );

  // Filter displayed plans by selected card from InvoiceTripartitePanel
  const filteredPlans = useMemo(() => {
    if (selectedCardId === 'all') return scopedPlans;
    const normalizedFilter = normalizeCardBucketId(selectedCardId);
    return scopedPlans.filter(({ plan, legacy }) => {
      const cardKey = normalizeCardBucketId(plan.cardId || legacy?.bankName);
      return cardKey === normalizedFilter;
    });
  }, [scopedPlans, selectedCardId]);

  const completedInstallments = useMemo(() => {
    const list = (state.installments || []).filter((i) => !i.active);
    if (scope !== 'individual') return list;
    return list.filter((i) => i.paidBy === myPartnerRole || i.paidBy === 'both');
  }, [state.installments, scope, myPartnerRole]);

  // Protocolo X context values for Simulator IRR & Shield < 4m guard
  const shieldFloorMonths = householdConfig.shieldFloorMonths ?? DEFAULT_SHIELD_FLOOR_MONTHS;
  const shieldBalance =
    threePotsSummary?.shieldPot?.marketBalance ??
    shieldMetrics?.currentShieldBalance ??
    0;
  const monthlySurvivalBurnRate =
    rollingEssentialCost ?? shieldMetrics?.essentialMonthlyBase ?? 0;
  const netMonthlyCdi = useMemo(() => {
    const rawYield = investmentPolicy?.expectedAnnualNetYieldPct;
    const annual = typeof rawYield === 'number' ? rawYield : rawYield?.shield;
    if (typeof annual === 'number' && annual > 0) {
      return Math.pow(1 + annual / 100, 1 / 12) - 1;
    }
    return DEFAULT_NET_MONTHLY_CDI;
  }, [investmentPolicy?.expectedAnnualNetYieldPct]);

  const dreamsFreeForQueueBalance =
    threePotsSummary?.dreamsPot?.dreamsFreeForQueueBalance ??
    threePotsSummary?.dreamsPot?.marketBalance ??
    0;
  const displayProgrammedLockedBalance =
    threePotsSummary?.dreamsPot?.programmedPurchaseLockedBalance ??
    programmedPurchaseLockedBalance ??
    0;

  const safeCreateEnvelope = async (
    input: Omit<
      ProgrammedPurchaseEnvelope,
      'id' | 'createdAt' | 'currentAmount' | 'monthlyRequiredContribution' | 'status'
    > & {
      currentAmount?: number;
      monthlyRequiredContribution?: number;
    }
  ): Promise<ProgrammedPurchaseEnvelope> => {
    if (createProgrammedPurchase) {
      return createProgrammedPurchase(input);
    }
    return {
      id: `progenv_${Date.now()}`,
      title: input.title,
      targetAmount: input.targetAmount,
      currentAmount: input.currentAmount ?? 0,
      targetMonths: input.targetMonths ?? 3,
      monthlyRequiredContribution: input.monthlyRequiredContribution ?? 0,
      category: input.category || 'outro',
      status: 'saving',
      createdAt: new Date().toISOString(),
    };
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#F4F5F7] font-display tracking-tight">
            Crédito &amp; Débito
          </h2>
          <p className="text-xs sm:text-sm text-[#9CA3AF]">
            {scope === 'individual'
              ? `Visão individual de ${myPartnerName}: Fatura Tripartida, teto fixo de 20% sobre a Renda Base Conservadora e simulador inteligente.`
              : 'Fatura Tripartida (Camadas 2, 3 e 4), semáforo único de 20% sobre a Renda Base Conservadora e simulador de arbitragem.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setSelectedAdvanceInst(null);
              setIsAdvanceModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-[#2F333A] hover:border-[#4A515E] text-amber-300 border border-amber-500/35 transition-all cursor-pointer"
          >
            <Zap className="w-4 h-4" />
            <span>Adiantar Parcelas</span>
          </button>

          <button
            type="button"
            onClick={onOpenInstallmentModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] text-xs font-semibold transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Parcela</span>
          </button>
        </div>
      </div>

      {/* 1. Executive Hero: Fixed 20% Cap + 4-Zone Semáforo + Bill Shield */}
      <InstallmentCapHeroCard
        commitment={commitment}
        conservativeBase={activeConservativeBase}
        scope={scope}
        partnerName={myPartnerName}
      />

      {/* 2. Tripartite Invoice Panel + Fragmentation Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <InvoiceTripartitePanel
            invoiceTripartite={invoiceTripartite}
            billReserveSummary={billReserveSummary}
            cardPhysicalLimitAlert={commitment.cardPhysicalLimitAlert}
            cardPhysicalLimitDetails={commitment.cardPhysicalLimitDetails}
            creditCards={creditCards}
            selectedCardId={selectedCardId}
            onSelectCard={setSelectedCardId}
            onNavigateToSettings={onNavigate ? () => onNavigate('settings') : undefined}
            scope={scope}
          />
        </div>

        <div className="lg:col-span-5">
          <FragmentationRadarCard commitment={commitment} />
        </div>
      </div>

      {/* 2B. Smart Spending Score (A-D) & 3-Source Economy Vault */}
      <SmartSpendingScoreCard
        smartSpendingScore={smartSpendingScore}
        economyVaultBreakdown={economyVaultBreakdown}
        scope={scope}
        partnerName={myPartnerName}
      />

      {/* 3. Smart Purchase Simulator (8 Archetypes, Ticket×Term, 3-Exits, Pix IRR, Dated Event) */}
      <SmartPurchaseSimulatorCard
        currentMonth={state.currentMonth}
        currentCycleId={activeCycleId}
        globalScope={scope}
        coupleConservativeBaseMonthly={coupleConservativeBase.conservativeBaseMonthly}
        individualConservativeBaseMonthly={individualConservativeBase.conservativeBaseMonthly}
        partnerId={myPartnerRole}
        partnerUidMap={partnerUidMap}
        activePlans={v23InstallmentPlans}
        creditCards={creditCards}
        shifts={v23MedicalShifts}
        hospitals={householdConfig.hospitals || []}
        billReserveVault={billReserveVault}
        freeCashInAccountNow={waterfallResult?.freeCashInAccountNow ?? 0}
        shieldBalance={shieldBalance}
        monthlySurvivalBurnRate={monthlySurvivalBurnRate}
        shieldFloorMonths={shieldFloorMonths}
        netMonthlyCdi={netMonthlyCdi}
        onCreateProgrammedPurchase={createProgrammedPurchase}
        onRegisterPurchase={async (params) => {
          await addCascadeTransaction({
            destination: 'house_routine',
            title: params.title,
            amount: params.amount,
            date: params.date,
            bucket: 'routine',
            installmentsCount: params.installmentsCount,
            paymentMethod: params.paymentMethod,
            cardId: params.cardId,
            archetype: params.archetype,
            eventDate: params.eventDate,
            isInternationalEvent: params.isInternationalEvent,
            cashPriceForArbitrage: params.cashPriceForArbitrage,
          });
        }}
      />

      {/* 4. Release Step Timeline (8 Cycles over Conservative Base Income) */}
      <section
        aria-label="Degraus de Liberação das Parcelas"
        className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-[#F4F5F7] text-base font-display flex items-center gap-2">
              <TrendingDown className="w-5 h-5 text-[#56F09A]" />
              <span>Degraus de Liberação de Parcelas (8 Ciclos)</span>
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Projeção mensal sobre o teto fixo de 20% ({formatCurrency(commitment.capAmountMonthly)}/mês) mostrando os próximos alívios de caixa.
            </p>
          </div>
          {nextReleaseMilestone ? (
            <div className="text-xs font-bold text-[#56F09A] tabular-nums flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Próximo degrau em {formatMonthYear(nextReleaseMilestone.monthKey)}: +
                {formatCurrency(nextReleaseMilestone.releaseStepAmount)}/mês livre
              </span>
            </div>
          ) : (
            <span className="text-xs font-semibold text-[#9CA3AF] tabular-nums">
              Teto 20% = {formatCurrency(commitment.capAmountMonthly)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 items-end h-44 bg-[#1E2024] p-3 sm:p-4 rounded-2xl border border-[#383D47]">
          {(() => {
            const maxVal = Math.max(
              ...releaseTimeline.map((p) => p.installmentsProjected),
              commitment.capAmountMonthly,
              1000
            );
            return releaseTimeline.map((proj, idx) => {
              const heightPct = Math.min(
                100,
                Math.max(14, Math.round((proj.installmentsProjected / maxVal) * 100))
              );
              const capUtil =
                commitment.capAmountMonthly > 0
                  ? (proj.installmentsProjected / commitment.capAmountMonthly) * 100
                  : 0;
              const isRed = capUtil > 100;
              const isOrange = !isRed && capUtil > 85;
              const isYellow = !isRed && !isOrange && capUtil > 60;

              return (
                <div
                  key={proj.cycleId}
                  className="flex flex-col items-center justify-end h-full"
                >
                  <div className="text-[10px] font-bold text-[#F4F5F7] tabular-nums mb-1 whitespace-nowrap">
                    {formatCurrency(proj.installmentsProjected)}
                  </div>
                  <div
                    className={`w-full max-w-[52px] rounded-t-xl transition-all duration-700 ease-out flex items-end justify-center pb-1.5 ${
                      isRed
                        ? 'bg-rose-500'
                        : isOrange
                        ? 'bg-orange-400'
                        : isYellow
                        ? 'bg-amber-400'
                        : idx === 0
                        ? 'bg-[#7182E3]'
                        : 'bg-[#56F09A]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                    title={
                      proj.hasReleaseStep
                        ? `Libera +${formatCurrency(proj.releaseStepAmount)}/mês`
                        : undefined
                    }
                  >
                    <span
                      className={`text-[10px] font-black tabular-nums ${
                        idx === 0 && !isRed && !isOrange && !isYellow
                          ? 'text-[#F4F5F7]'
                          : 'text-[#1E2024]'
                      }`}
                    >
                      {proj.incomePct}%
                    </span>
                  </div>
                  <div className="text-[11px] font-bold text-[#9CA3AF] mt-1.5 text-center truncate max-w-full">
                    {formatShortMonthYear(proj.monthKey)}
                  </div>
                </div>
              );
            });
          })()}
        </div>
      </section>

      {/* 4B. Bill Reserve Vault (Crédito 1x Settlement) & Programmed Purchases (Pote 2A) */}
      <div className="space-y-5">
        <BillReserveVaultCard
          billReserveVault={billReserveVault}
          billReserveVaultBalance={billReserveVaultBalance}
          creditCards={creditCards}
          expenses={state.expenses || []}
          viewLens={viewLens}
          myPartnerRole={myPartnerRole}
          myUid={currentUser?.uid}
          onSettleEntry={async (entryId) => {
            if (settleBillReserveEntry) await settleBillReserveEntry(entryId);
          }}
          onSettleGroup={async (cardId, dueDate) => {
            if (settleBillReserveGroup) await settleBillReserveGroup(cardId, dueDate);
          }}
        />

        <ProgrammedPurchasesCard
          programmedPurchases={programmedPurchases}
          programmedPurchaseLockedBalance={displayProgrammedLockedBalance}
          dreamsFreeForQueueBalance={dreamsFreeForQueueBalance}
          freeCashInAccountNow={waterfallResult?.freeCashInAccountNow ?? 0}
          viewLens={viewLens}
          goals={v23PillarGoals}
          onCreateEnvelope={safeCreateEnvelope}
          onFundEnvelope={async (envelopeId, amount, source) => {
            if (fundProgrammedPurchase) await fundProgrammedPurchase(envelopeId, amount, source);
          }}
          onCompletePixPurchase={async (envelopeId) => {
            if (completeProgrammedPurchasePix) await completeProgrammedPurchasePix(envelopeId);
          }}
          onCancelEnvelope={async (envelopeId) => {
            if (cancelProgrammedPurchase) await cancelProgrammedPurchase(envelopeId);
          }}
        />
      </div>

      {/* 5. Active Installment Plans (Card-Filtered & Individual Lens Scoped) */}
      <section className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#383D47] pb-3">
          <div>
            <h3 className="font-bold text-[#F4F5F7] text-base font-display">
              Planos Parcelados ({filteredPlans.length})
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              {scope === 'individual'
                ? 'Apenas parcelamentos atribuídos à sua conta ou rateio proporcional individual.'
                : 'Todos os parcelamentos comuns impactam a Camada 3 (Teto Fixo de 20%).'}
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {invoiceTripartite.byCard.length > 0 && (
              <select
                aria-label="Filtrar planos por cartão"
                value={selectedCardId}
                onChange={(e) => setSelectedCardId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#1E2024] border border-[#383D47] text-xs font-semibold text-[#F4F5F7]"
              >
                <option value="all">Todos os cartões</option>
                {invoiceTripartite.byCard.map((c) => (
                  <option key={c.cardId} value={c.cardId}>
                    {c.cardName}
                  </option>
                ))}
              </select>
            )}

            <span className="text-xs font-bold text-[#F4F5F7] tabular-nums">
              Comprometido atual: {formatCurrency(commitment.currentCommittedMonthly)}/mês
            </span>
          </div>
        </div>

        {filteredPlans.length === 0 ? (
          <div className="text-center py-10 space-y-2">
            <p className="text-sm font-bold text-[#F4F5F7]">
              {selectedCardId !== 'all'
                ? 'Nenhum parcelamento ativo neste cartão.'
                : 'Nenhuma compra parcelada ativa no momento.'}
            </p>
            <p className="text-xs text-[#9CA3AF]">
              100% da margem do teto de 20% está disponível para planejamento.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPlans.map(({ plan, legacy, share }) => {
              const pct = Math.min(
                100,
                Math.round((plan.currentInstallment / Math.max(1, plan.totalInstallments)) * 100)
              );
              const remainingCount = Math.max(
                0,
                plan.totalInstallments - plan.currentInstallment + 1
              );
              const normalizedCardKey = normalizeCardBucketId(plan.cardId || legacy?.bankName);
              const cardCfg =
                creditCards.find((c) => c.id === normalizedCardKey) ??
                creditCards.find(
                  (c) => c.name.trim().toLowerCase() === normalizedCardKey.toLowerCase()
                );
              const cardLabel =
                cardCfg?.name ||
                (normalizedCardKey === 'default_card' ? 'Cartão Geral' : normalizedCardKey);
              const archetypeLabel = plan.archetype
                ? EXPENSE_ARCHETYPES_CATALOG[plan.archetype]?.title
                : undefined;

              return (
                <div
                  key={plan.id}
                  className="p-4 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <h4 className="font-bold text-[#F4F5F7] text-sm">{plan.title}</h4>
                      <div className="text-xs text-[#9CA3AF] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <CreditCard className="w-3 h-3 text-[#7182E3]" />
                          {cardLabel}
                        </span>
                        <span>·</span>
                        <span>
                          Parcela {plan.currentInstallment}/{plan.totalInstallments}
                        </span>
                        <span>·</span>
                        <span>
                          Fim {formatShortMonthYear(cycleIdToMonthKey(plan.endCycleId))}
                        </span>
                        {archetypeLabel && (
                          <>
                            <span>·</span>
                            <span className="text-[#D1D5DB]">{archetypeLabel}</span>
                          </>
                        )}
                        {scope === 'individual' && share < 1 && (
                          <>
                            <span>·</span>
                            <span className="text-[#7182E3]">Sua cota {Math.round(share * 100)}%</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-base font-black text-[#F4F5F7] tabular-nums">
                        {formatCurrency(plan.installmentAmount)}/mês
                      </div>
                      <div className="text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
                        Restante estimado: {formatCurrency(remainingCount * plan.installmentAmount)}
                      </div>
                    </div>
                  </div>

                  <div className="h-2 bg-[#1E2024] rounded-full overflow-hidden border border-[#383D47]">
                    <div
                      className="h-full bg-[#56F09A] rounded-full transition-all duration-700 ease-out"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {legacy ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#383D47]">
                      <button
                        type="button"
                        onClick={() => deleteInstallment(legacy.id)}
                        className="flex items-center gap-1 text-[#9CA3AF] hover:text-rose-400 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </button>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedScheduleId(
                              expandedScheduleId === legacy.id ? null : legacy.id
                            )
                          }
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#26292E] border border-[#383D47] hover:border-[#4A515E] text-[#F4F5F7] text-xs font-bold cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5 text-[#9CA3AF]" />
                          <span>Cronograma</span>
                          {expandedScheduleId === legacy.id ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAdvanceInst(legacy);
                            setIsAdvanceModalOpen(true);
                          }}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25 text-xs font-bold cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Adiantar</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => recordInstallmentPayment(legacy.id)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Quitar +1</span>
                        </button>
                      </div>
                    </div>
                  ) : plan.id ? (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#383D47]">
                      <button
                        type="button"
                        onClick={() => deleteInstallment(plan.id!)}
                        className="flex items-center gap-1 text-[#9CA3AF] hover:text-rose-400 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </button>
                      <span className="text-[11px] text-[#9CA3AF]">
                        Plano sincronizado na Camada 3
                      </span>
                    </div>
                  ) : null}

                  {legacy &&
                    expandedScheduleId === legacy.id &&
                    (() => {
                      const occurrences = buildInstallmentSchedule(legacy, state.currentMonth);
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-2">
                          {occurrences.map((occ) => {
                            const isSettled =
                              occ.status === 'pago' || occ.status === 'antecipado';
                            return (
                              <div
                                key={occ.occurrenceId}
                                className="p-2.5 rounded-xl bg-[#1E2024] border border-[#383D47] text-xs space-y-1"
                              >
                                <div className="flex justify-between font-bold text-[#F4F5F7]">
                                  <span className="tabular-nums">
                                    {occ.installmentNumber}/{legacy.installmentsCount}
                                  </span>
                                  <span className="uppercase text-[10px] text-[#9CA3AF]">
                                    {occ.status}
                                  </span>
                                </div>
                                <div className="flex justify-between text-[11px] tabular-nums">
                                  <span className="text-[#9CA3AF]">{occ.competenceMonth}</span>
                                  <span className="font-bold text-[#F4F5F7]">
                                    {formatCurrency(occ.amountR$)}
                                  </span>
                                </div>
                                <div className="flex justify-end pt-1">
                                  {isSettled ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        reverseInstallmentPayment(legacy.id, occ.installmentNumber)
                                      }
                                      className="flex items-center gap-1 text-[10px] font-bold text-rose-400 hover:underline cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      Estornar
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        recordInstallmentPayment(legacy.id, occ.installmentNumber)
                                      }
                                      className="flex items-center gap-1 text-[10px] font-bold text-[#56F09A] hover:underline cursor-pointer"
                                    >
                                      <Check className="w-3 h-3" />
                                      Quitar
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Quitadas */}
      {completedInstallments.length > 0 && (
        <section className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-3">
          <h3 className="font-bold text-[#F4F5F7] text-base font-display">
            Parcelas Quitadas ({completedInstallments.length})
          </h3>
          <div className="space-y-2">
            {completedInstallments.map((item) => {
              const cat = CATEGORIES_BASE[item.category];
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-[#F4F5F7]">
                      {cat?.emoji} {item.title}
                    </div>
                    <div className="text-[11px] text-[#9CA3AF] tabular-nums">
                      {item.installmentsCount}x quitadas · Total {formatCurrency(item.totalAmount)} · Fim em{' '}
                      {formatMonthYear(
                        addMonths(item.startMonth || state.currentMonth, (item.installmentsCount || 1) - 1)
                      )}
                    </div>
                  </div>
                  <div className="text-right font-bold text-[#56F09A] tabular-nums">
                    +
                    {formatCurrency(
                      remainingInstallmentValue(item) === 0
                        ? item.installmentAmount || item.installmentValue || 0
                        : item.installmentAmount || item.installmentValue || 0
                    )}
                    /mês livre
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <AdvanceInstallmentModal
        isOpen={isAdvanceModalOpen}
        onClose={() => {
          setIsAdvanceModalOpen(false);
          setSelectedAdvanceInst(null);
        }}
        targetInstallment={selectedAdvanceInst}
      />
    </div>
  );
};
