import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { ActiveIncomeConfirmationModal } from '../components/ActiveIncomeConfirmationModal';
import { CollegeModeView } from '../components/CollegeModeView';
import { WindfallRouterModal } from '../components/investments/WindfallRouterModal';
import { DepositPiggyModal } from '../components/modals/DepositPiggyModal';
import { MonthSelector } from '../components/MonthSelector';
import { ScreenId } from '../components/Navigation';
import { CoupleMonogramPair, PartnerMonogram } from '../components/PartnerMonogram';
import { BillReserveVaultCard } from '../components/cards/BillReserveVaultCard';
import { SafeToSpendCard } from '../components/cards/SafeToSpendCard';
import { useFinance } from '../context/FinanceContext';
import { calculateSmartMonthlyRouting } from '../domain/shieldEngine';
import { roundMoney, type MandatoryGoalsStatus } from '../domain/waterfallEngine';
import { CategoryKey, ExpenseItem, PendingIncomeConfirmation, SurplusRouting } from '../types/finance';
import { formatCurrency, formatMonthYear, getMonthProgress } from '../utils/formatters';
import { monthKeyToCycleId } from '../utils/v23Helpers';

interface HomeScreenProps {
  onNavigate: (screen: ScreenId, categoryKey?: CategoryKey) => void;
  onOpenExpenseModal: (
    categoryKey?: CategoryKey,
    date?: string,
    toEdit?: ExpenseItem | null,
    isDivided?: boolean
  ) => void;
  onOpenIncomeModal: () => void;
  onOpenInstallmentModal?: () => void;
  onOpenDepositModal?: (bankId: string) => void;
  onOpenAIOnboardingModal?: () => void;
  onOpenBankSyncModal?: () => void;
  onOpenWeeklyPulse?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigate,
  onOpenExpenseModal,
  onOpenIncomeModal,
  onOpenDepositModal,
  onOpenBankSyncModal,
}) => {
  const {
    state,
    waterfallResult,
    shieldMetrics,
    shieldHealth,
    smartMonthlyRouting,
    investmentPolicy,
    shieldRecoveryMode,
    v23PillarGoals = [],
    executeSmartMonthlyRouting,
    getWindfallOptions,
    executeWindfallRouting,
    myAllowanceWallet,
    activeWave,
    v23Preferences,
    dualLedgerHistory6M,
    activeBudgetCycle,
    closeCycleAndRouteSurplus,
    simulateInstallment,
    householdConfig,
    currentUser,
    coupleAccount,
    verifiableCashSummary,
    v23MedicalShifts = [],
    activeCycleId,
    viewLens = 'couple',
    setViewLens,
    individualCycleSummary,
    billReserveVault = [],
    billReserveVaultBalance = 0,
    settleBillReserveEntry,
    settleBillReserveGroup,
    layer4SafeToSpend,
  } = useFinance();

  const [structureExpanded, setStructureExpanded] = useState(true);
  const [selectedConfirmation, setSelectedConfirmation] =
    useState<PendingIncomeConfirmation | null>(null);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [routingMessage, setRoutingMessage] = useState<string | null>(null);
  const [step1Busy, setStep1Busy] = useState(false);
  const [step1Feedback, setStep1Feedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [localDepositModalOpen, setLocalDepositModalOpen] = useState(false);
  const [isWindfallOpen, setIsWindfallOpen] = useState(false);
  const [showQuickSimulator, setShowQuickSimulator] = useState(false);
  const [simAmount, setSimAmount] = useState('1200');
  const [simInstallments, setSimInstallments] = useState('6');

  const quickSimResult = useMemo(() => {
    const val = parseFloat(simAmount.replace(',', '.')) || 0;
    const count = parseInt(simInstallments, 10) || 1;
    return simulateInstallment({
      purchaseAmount: val,
      installmentsCount: count,
      scope: 'house',
    });
  }, [simAmount, simInstallments, simulateInstallment]);

  const monthProgress = useMemo(() => getMonthProgress(state.currentMonth), [state.currentMonth]);

  const resolvedCycleId = activeCycleId || monthKeyToCycleId(state.currentMonth);
  const receivableShiftsCount = useMemo(() => {
    return (v23MedicalShifts || []).filter((s) => {
      if (s.status !== 'scheduled' && s.status !== 'pending_payment' && s.status !== 'overdue') {
        return false;
      }
      const shiftCycle = monthKeyToCycleId((s.shiftDate || s.expectedPayDate || '').slice(0, 7));
      return shiftCycle === resolvedCycleId;
    }).length;
  }, [v23MedicalShifts, resolvedCycleId]);

  if (state.appMode === 'faculdade') {
    return <CollegeModeView onOpenExpenseModal={() => onOpenExpenseModal()} />;
  }

  const { liquidity, mandatoryGoal, guards, allowance, closingLedgers } = waterfallResult;
  const { housing, installments, structure } = guards;
  const pendingConfirmations = state.pendingConfirmations || [];

  // Real-time liquidity values with safe fallback for partial test mocks
  const totalMonthPool =
    waterfallResult.totalMonthPool ??
    roundMoney((liquidity.newNetIncome || 0) + (liquidity.previousMonthCarryOver || 0));
  const mandatoryGoalsTarget =
    waterfallResult.mandatoryGoalsTarget ?? roundMoney(mandatoryGoal.mandatoryGoalAmount || 0);
  const mandatoryGoalsAllocated = waterfallResult.mandatoryGoalsAllocated ?? 0;
  const mandatoryGoalsRemaining =
    waterfallResult.mandatoryGoalsRemaining ??
    roundMoney(Math.max(0, mandatoryGoalsTarget - mandatoryGoalsAllocated));
  const mandatoryGoalsStatus: MandatoryGoalsStatus =
    waterfallResult.mandatoryGoalsStatus ??
    (mandatoryGoalsTarget > 0 && mandatoryGoalsAllocated >= mandatoryGoalsTarget - 0.01
      ? 'completed'
      : mandatoryGoalsAllocated > 0
      ? 'partial'
      : 'pending');
  const allowancesAllocatedTotal =
    waterfallResult.allowancesAllocatedTotal ??
    roundMoney(
      Math.max(0, allowance.unlockedAllowanceA || 0) +
        Math.max(0, allowance.unlockedAllowanceB || 0)
    );
  const taxVaultLockedTotal = Math.max(0, liquidity.taxVaultLockedTotal || 0);
  const safeBillReserveBalance = Math.max(
    0,
    billReserveVaultBalance || waterfallResult.billReserveVaultBalance || 0
  );
  const safeProgrammedLockedBalance = Math.max(
    0,
    waterfallResult.programmedPurchaseLockedBalance || 0
  );
  const totalAllocatedOrSpent =
    waterfallResult.totalAllocatedOrSpent ??
    roundMoney(
      mandatoryGoalsAllocated +
        (structure.actualStructureTotal || 0) +
        allowancesAllocatedTotal +
        taxVaultLockedTotal +
        safeBillReserveBalance +
        safeProgrammedLockedBalance
    );
  const freeCashInAccountNow =
    waterfallResult.freeCashInAccountNow ??
    roundMoney(Math.max(0, totalMonthPool - totalAllocatedOrSpent));
  const cashOvercommittedAmount =
    waterfallResult.cashOvercommittedAmount ??
    roundMoney(Math.max(0, totalAllocatedOrSpent - totalMonthPool));

  const poolBarBase = Math.max(totalMonthPool, totalAllocatedOrSpent, 1);
  const goalsBarPct = Math.max(0, (mandatoryGoalsAllocated / poolBarBase) * 100);
  const structureBarPct = Math.max(0, (structure.actualStructureTotal / poolBarBase) * 100);
  const allowancesBarPct = Math.max(0, (allowancesAllocatedTotal / poolBarBase) * 100);
  const taxVaultBarPct = Math.max(0, (taxVaultLockedTotal / poolBarBase) * 100);
  const vaultsReservedBarPct = Math.max(
    0,
    ((safeBillReserveBalance + safeProgrammedLockedBalance) / poolBarBase) * 100
  );
  const freeCashBarPct = Math.max(0, (freeCashInAccountNow / poolBarBase) * 100);

  const mandatoryStepPct =
    mandatoryGoalsTarget > 0
      ? Math.min(100, Math.round((mandatoryGoalsAllocated / mandatoryGoalsTarget) * 100))
      : 0;
  const structurePct = Math.min(
    100,
    Math.round((structure.ratio / Math.max(0.01, structure.capRate)) * 100)
  );
  const housingPct = Math.min(
    100,
    Math.round((housing.ratio / Math.max(0.01, housing.capRate)) * 100)
  );
  const structureMarginRemaining = Math.max(
    0,
    roundMoney(structure.margin ?? structure.capAmount - structure.actualStructureTotal)
  );

  // Individual lens derived fallback
  const safeIndividual = individualCycleSummary ?? {
    myPaidIncomeTotal: liquidity.newNetIncome * 0.5,
    myReceivableShiftsTotal: liquidity.receivableShiftsTotal * 0.5,
    myShiftHoursTotal: 0,
    myShiftCount: 0,
    myReceivableShiftCount: receivableShiftsCount,
    myAllowanceBalance: myAllowanceWallet.closingBalance,
    myAllowanceAllocation: myAllowanceWallet.monthlyAllocation,
    myCommonContributionShare: Math.max(
      0,
      liquidity.newNetIncome * 0.5 - myAllowanceWallet.monthlyAllocation
    ),
  };

  const individualBarBase = Math.max(
    safeIndividual.myAllowanceBalance + safeIndividual.myCommonContributionShare,
    safeIndividual.myPaidIncomeTotal,
    1
  );
  const myAllowanceBarPct = Math.min(
    100,
    Math.max(0, (Math.max(0, safeIndividual.myAllowanceBalance) / individualBarBase) * 100)
  );
  const myCommonShareBarPct = Math.min(
    100,
    Math.max(0, (Math.max(0, safeIndividual.myCommonContributionShare) / individualBarBase) * 100)
  );

  const subEnvelopes = [
    {
      key: 'housing',
      label: 'Moradia',
      amount: structure.housingTotal,
      sub: `${(housing.ratio * 100).toFixed(1)}% da renda · Teto ${(housing.capRate * 100).toFixed(0)}% (${formatCurrency(housing.capAmount)})`,
      ratio: housingPct,
      status: housing.status,
      note: null as string | null,
    },
    {
      key: 'fixed_essential',
      label: 'Fixos Essenciais',
      amount: structure.essentialFixedTotal,
      sub: 'Luz, água, internet, planos e seguros',
      ratio:
        structure.capAmount > 0
          ? Math.min(100, Math.round((structure.essentialFixedTotal / structure.capAmount) * 100))
          : 0,
      status: 'ok' as const,
      note: null,
    },
    {
      key: 'fixed_cancelable',
      label: 'Fixos Canceláveis',
      amount: structure.cancelableFixedTotal,
      sub: 'Assinaturas e streamings',
      ratio:
        structure.capAmount > 0
          ? Math.min(100, Math.round((structure.cancelableFixedTotal / structure.capAmount) * 100))
          : 0,
      status: 'ok' as const,
      note: 'Fora da Reserva',
    },
    {
      key: 'groceries',
      label: 'Compra do Mês',
      amount: layer4SafeToSpend?.envelopes.groceries.spentToDate ?? structure.groceriesAmount,
      sub: layer4SafeToSpend
        ? `Orçamento ref.: ${formatCurrency(layer4SafeToSpend.envelopes.groceries.allocatedBudget)} · ${formatCurrency(layer4SafeToSpend.envelopes.groceries.dailySafeBudget)}/dia`
        : activeBudgetCycle.groceriesBudget > 0
        ? `Orçamento ref.: ${formatCurrency(activeBudgetCycle.groceriesBudget)}`
        : 'Supermercado, feira e abastecimento',
      ratio: layer4SafeToSpend
        ? Math.min(100, Math.round(layer4SafeToSpend.envelopes.groceries.utilizationPct ?? 0))
        : structure.capAmount > 0
        ? Math.min(100, Math.round((structure.groceriesAmount / structure.capAmount) * 100))
        : 0,
      status:
        layer4SafeToSpend?.envelopes.groceries.status === 'over_pace'
          ? ('exceeded' as const)
          : layer4SafeToSpend?.envelopes.groceries.status === 'caution'
          ? ('warning' as const)
          : ('ok' as const),
      note: null,
    },
    {
      key: 'routine',
      label: 'Rotina',
      amount: layer4SafeToSpend?.envelopes.routine.spentToDate ?? structure.routineAmount,
      sub: layer4SafeToSpend
        ? `Orçamento ref.: ${formatCurrency(layer4SafeToSpend.envelopes.routine.allocatedBudget)} · ${formatCurrency(layer4SafeToSpend.envelopes.routine.dailySafeBudget)}/dia`
        : activeBudgetCycle.routineBudget > 0
        ? `Orçamento ref.: ${formatCurrency(activeBudgetCycle.routineBudget)}`
        : 'Mobilidade, farmácia e dia a dia',
      ratio: layer4SafeToSpend
        ? Math.min(100, Math.round(layer4SafeToSpend.envelopes.routine.utilizationPct ?? 0))
        : structure.capAmount > 0
        ? Math.min(100, Math.round((structure.routineAmount / structure.capAmount) * 100))
        : 0,
      status:
        layer4SafeToSpend?.envelopes.routine.status === 'over_pace'
          ? ('exceeded' as const)
          : layer4SafeToSpend?.envelopes.routine.status === 'caution'
          ? ('warning' as const)
          : ('ok' as const),
      note: null,
    },
    {
      key: 'buffer',
      label: 'Buffer de Imprevistos',
      amount: layer4SafeToSpend?.envelopes.buffer.spentToDate ?? structure.bufferAmount,
      sub: layer4SafeToSpend
        ? `Colchão rápido · limite ${formatCurrency(layer4SafeToSpend.envelopes.buffer.allocatedBudget)}`
        : activeBudgetCycle.unexpectedBufferLimit > 0
        ? `Colchão rápido · limite ${formatCurrency(activeBudgetCycle.unexpectedBufferLimit)}`
        : 'Colchão rápido antes de acionar o Escudo',
      ratio: layer4SafeToSpend
        ? Math.min(100, Math.round(layer4SafeToSpend.envelopes.buffer.utilizationPct ?? 0))
        : structure.capAmount > 0
        ? Math.min(100, Math.round((structure.bufferAmount / structure.capAmount) * 100))
        : 0,
      status:
        layer4SafeToSpend?.envelopes.buffer.status === 'over_pace'
          ? ('exceeded' as const)
          : layer4SafeToSpend?.envelopes.buffer.status === 'caution'
          ? ('warning' as const)
          : ('ok' as const),
      note: null,
    },
  ];

  // Dual-ledger 6M SVG geometry
  const svgWidth = 560;
  const svgHeight = 164;
  const padX = 28;
  const padY = 20;
  const allChartValues = dualLedgerHistory6M.flatMap((pt) => [
    pt.commonSurplus,
    pt.personalAllowanceSurplus,
    0,
  ]);
  const maxVal = Math.max(500, ...allChartValues);
  const minVal = Math.min(0, ...allChartValues);
  const span = Math.max(100, maxVal - minVal);
  const xAt = (idx: number) =>
    dualLedgerHistory6M.length <= 1
      ? svgWidth / 2
      : padX + (idx / (dualLedgerHistory6M.length - 1)) * (svgWidth - padX * 2);
  const yAt = (val: number) => padY + (1 - (val - minVal) / span) * (svgHeight - padY * 2);

  const commonPolyline = dualLedgerHistory6M
    .map((pt, i) => `${xAt(i)},${yAt(pt.commonSurplus)}`)
    .join(' ');
  const allowancePolyline = dualLedgerHistory6M
    .map((pt, i) => `${xAt(i)},${yAt(pt.personalAllowanceSurplus)}`)
    .join(' ');

  const handleCloseCycle = async (routing: SurplusRouting) => {
    setRoutingBusy(true);
    setRoutingMessage(null);
    try {
      await closeCycleAndRouteSurplus(routing);
      setRoutingMessage(
        routing === 'carry_over'
          ? 'Sobra encaminhada para o caixa do próximo mês.'
          : 'Sobra distribuída automaticamente para as metas do casal.'
      );
    } finally {
      setRoutingBusy(false);
    }
  };

  const isPartner2 = Boolean(
    (coupleAccount?.partner2Uid && currentUser?.uid && coupleAccount.partner2Uid === currentUser.uid) ||
      (householdConfig.memberUids.length >= 2 &&
        currentUser?.uid &&
        householdConfig.memberUids[1] === currentUser.uid)
  );
  const partnerRole: 'primary' | 'partner' = isPartner2 ? 'partner' : 'primary';
  const ownProfileName = isPartner2
    ? state.profile.partner2Name && state.profile.partner2Name !== 'Aguardando Par...'
      ? state.profile.partner2Name
      : currentUser?.displayName || 'Você'
    : state.profile.partner1Name || currentUser?.displayName || 'Você';
  const firstName = ownProfileName.trim().split(' ')[0] || 'Você';

  const scrollToCycleClosing = () => {
    const el = document.getElementById('fechamento-ciclo');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* BARRA SUPERIOR EXECUTIVA */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          {viewLens === 'couple' ? (
            <CoupleMonogramPair
              primaryName={state.profile.partner1Name || firstName}
              partnerName={state.profile.partner2Name}
              size="lg"
            />
          ) : (
            <PartnerMonogram name={ownProfileName} role={partnerRole} size="lg" />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#9CA3AF]">
              <span
                style={{
                  color: viewLens === 'couple' ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                }}
              >
                {viewLens === 'couple' ? 'Caixa Único' : 'Meu Espaço'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{formatMonthYear(state.currentMonth)}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F4F5F7] truncate">
              Olá, {firstName}
            </h1>
            <p className="text-xs text-[#9CA3AF] tabular-nums truncate">
              Dia {monthProgress.daysPassed} de {monthProgress.totalDays} ·{' '}
              {activeWave === 1 ? 'Onda 1 ativa (Piso garantido)' : 'Onda 2 liberada'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Lente de visualização"
            className="inline-flex items-center p-1 rounded-2xl bg-[#26292E] border border-[#383D47]"
          >
            <button
              type="button"
              aria-pressed={viewLens === 'couple'}
              onClick={() => setViewLens?.('couple')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewLens === 'couple'
                  ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#4A515E]'
                  : 'text-[#9CA3AF] hover:text-[#F4F5F7] border border-transparent'
              }`}
              style={
                viewLens === 'couple'
                  ? { borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }
                  : undefined
              }
            >
              Nós
            </button>
            <button
              type="button"
              aria-pressed={viewLens === 'individual'}
              onClick={() => setViewLens?.('individual')}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewLens === 'individual'
                  ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#4A515E]'
                  : 'text-[#9CA3AF] hover:text-[#F4F5F7] border border-transparent'
              }`}
              style={
                viewLens === 'individual'
                  ? { borderColor: 'var(--accent-secondary)', color: 'var(--accent-secondary)' }
                  : undefined
              }
            >
              Meu Espaço
            </button>
          </div>

          <MonthSelector compact />

          {closingLedgers.closingSurplus !== 0 && (
            <button
              type="button"
              onClick={scrollToCycleClosing}
              className="btn-outline min-h-[44px] px-3.5 text-xs whitespace-nowrap shrink-0"
              title="Fechar ou rotear sobra deste ciclo"
            >
              <RefreshCw className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              Fechar ciclo
            </button>
          )}
        </div>
      </header>

      {/* AÇÕES RÁPIDAS */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {onOpenBankSyncModal && (
          <button
            type="button"
            onClick={onOpenBankSyncModal}
            className="btn-outline min-h-[44px] px-3.5 text-xs whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Importar CSV
          </button>
        )}
        <button
          type="button"
          onClick={onOpenIncomeModal}
          className="btn-outline min-h-[44px] px-3.5 text-xs whitespace-nowrap shrink-0"
        >
          <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
          Entrada
        </button>
        <button
          type="button"
          onClick={() => onOpenExpenseModal()}
          className="btn-accent min-h-[44px] px-4 text-xs whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Lançar Gasto
        </button>
      </div>

      {/* ALERTA DE RECEBIMENTOS PENDENTES */}
      {pendingConfirmations.length > 0 && (
        <div className="animate-bento-in rounded-2xl p-4 bg-[#26292E] border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#F4F5F7]">
                {pendingConfirmations.length}{' '}
                {pendingConfirmations.length === 1
                  ? 'recebimento aguardando classificação'
                  : 'recebimentos aguardando classificação'}
              </p>
              <p className="text-xs text-[#9CA3AF]">
                Confirme se é renda líquida do mês ou transferência interna para manter a cascata exata.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedConfirmation(pendingConfirmations[0])}
            className="btn-outline min-h-[44px] px-4 text-xs whitespace-nowrap shrink-0"
          >
            Revisar agora
          </button>
        </div>
      )}

      {/* BLOCO 1 — HERO EXECUTIVO DE CAIXA VIVO (NÓS vs. MEU ESPAÇO) */}
      {viewLens === 'couple' ? (
        <section
          aria-label="Resumo executivo de caixa vivo"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        >
          {/* Card Principal (7 colunas): Livre na Conta Agora + Placa Comparativa 3 Colunas + Barra Segmentada */}
          <div className="animate-bento-in lg:col-span-7 rounded-3xl p-6 sm:p-7 bg-[#26292E] text-[#F4F5F7] border border-[#383D47] flex flex-col justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className="font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Livre na Conta Agora
                </span>
                <span className="text-[#9CA3AF] tabular-nums">
                  Escudo: {shieldMetrics.currentCoverageMonths.toFixed(1)}m /{' '}
                  {shieldMetrics.shieldTargetMonths}m
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <p
                  data-testid="free-cash-now-value"
                  className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums"
                  style={{
                    color: cashOvercommittedAmount > 0 ? '#FB7185' : '#F4F5F7',
                  }}
                >
                  {formatCurrency(freeCashInAccountNow)}
                </p>
                {cashOvercommittedAmount > 0 ? (
                  <span className="text-xs font-semibold text-rose-400 inline-flex items-center gap-1 tabular-nums">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Acima do bolo em {formatCurrency(cashOvercommittedAmount)}
                  </span>
                ) : totalMonthPool <= 0 && totalAllocatedOrSpent <= 0 ? (
                  <span className="text-xs font-semibold text-[#9CA3AF] inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Aguardando primeira entrada do mês
                  </span>
                ) : (
                  <span
                    className="text-xs font-semibold inline-flex items-center gap-1"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Disponível para executar próximos passos
                  </span>
                )}
              </div>
            </div>

            {/* Placa Comparativa em 3 Colunas Limpas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#383D47] tabular-nums">
              <div>
                <p className="text-xs font-semibold text-[#9CA3AF]">Bolo Total do Mês</p>
                <p
                  data-testid="total-month-pool-value"
                  className="mt-1 text-lg sm:text-xl font-bold text-[#F4F5F7]"
                >
                  {formatCurrency(totalMonthPool)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                  Renda líquida + sobra anterior
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#9CA3AF]">Já Alocado / Gasto</p>
                <p
                  data-testid="total-allocated-spent-value"
                  className="mt-1 text-lg sm:text-xl font-bold text-[#F4F5F7]"
                >
                  {formatCurrency(totalAllocatedOrSpent)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                  Metas aportadas + gastos + mesadas
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#9CA3AF]">Livre na Conta Agora</p>
                <p
                  className="mt-1 text-lg sm:text-xl font-bold"
                  style={{
                    color: cashOvercommittedAmount > 0 ? '#FB7185' : 'var(--accent-primary)',
                  }}
                >
                  {formatCurrency(freeCashInAccountNow)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                  Saldo ainda parado no caixa
                </p>
              </div>
            </div>

            {/* Barra Horizontal Segmentada da Execução do Bolo */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F4F5F7]">Execução do Bolo do Mês</span>
                <span className="text-[#9CA3AF] tabular-nums">
                  {totalMonthPool > 0
                    ? `${Math.min(100, Math.round((totalAllocatedOrSpent / totalMonthPool) * 100))}% executado`
                    : 'Ciclo sem entradas confirmadas'}
                </span>
              </div>

              <div
                className="relative h-3.5 w-full rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden flex"
                role="img"
                aria-label="Barra segmentada da execução do Bolo do Mês"
              >
                {goalsBarPct > 0 && (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${goalsBarPct}%` }}
                    title={`Metas Aportadas: ${formatCurrency(mandatoryGoalsAllocated)}`}
                  />
                )}
                {structureBarPct > 0 && (
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${structureBarPct}%`,
                      backgroundColor: 'var(--accent-secondary)',
                    }}
                    title={`Estrutura Gasta: ${formatCurrency(structure.actualStructureTotal)}`}
                  />
                )}
                {allowancesBarPct > 0 && (
                  <div
                    className="h-full bg-violet-400 transition-all duration-300"
                    style={{ width: `${allowancesBarPct}%` }}
                    title={`Mesadas: ${formatCurrency(allowancesAllocatedTotal)}`}
                  />
                )}
                {taxVaultBarPct > 0 && (
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${taxVaultBarPct}%` }}
                    title={`Cofre Fiscal: ${formatCurrency(taxVaultLockedTotal)}`}
                  />
                )}
                {vaultsReservedBarPct > 0 && (
                  <div
                    className="h-full bg-[#7182E3] transition-all duration-300"
                    style={{ width: `${vaultsReservedBarPct}%` }}
                    title={`Cofre de Fatura 1x + Pote 2A: ${formatCurrency(
                      safeBillReserveBalance + safeProgrammedLockedBalance
                    )}`}
                  />
                )}
                {freeCashBarPct > 0 && (
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${freeCashBarPct}%`,
                      backgroundColor: 'rgba(86, 240, 154, 0.35)',
                    }}
                    title={`Livre na Conta Agora: ${formatCurrency(freeCashInAccountNow)}`}
                  />
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
                <div>
                  <span className="text-[#9CA3AF] block">Metas Aportadas</span>
                  <span className="font-semibold text-emerald-400">
                    {formatCurrency(mandatoryGoalsAllocated)}
                  </span>
                </div>
                <div>
                  <span className="text-[#9CA3AF] block">Estrutura Gasta</span>
                  <span className="font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                    {formatCurrency(structure.actualStructureTotal)}
                  </span>
                </div>
                <div>
                  <span className="text-[#9CA3AF] block">Mesadas</span>
                  <span className="font-semibold text-violet-300">
                    {formatCurrency(allowancesAllocatedTotal)}
                  </span>
                </div>
                {taxVaultLockedTotal > 0 ? (
                  <div>
                    <span className="text-[#9CA3AF] block">Cofre Fiscal</span>
                    <span className="font-semibold text-amber-300">
                      {formatCurrency(taxVaultLockedTotal)}
                    </span>
                  </div>
                ) : (
                  <div>
                    <span className="text-[#9CA3AF] block">Livre Agora</span>
                    <span className="font-semibold" style={{ color: 'var(--accent-primary)' }}>
                      {formatCurrency(freeCashInAccountNow)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Linha compacta de referência, gordura resgatável e conciliação bancária */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-3.5 border-t border-[#383D47] text-xs">
              <div>
                <span className="text-[#9CA3AF] block">Base 3M (Parcelas)</span>
                <span className="font-semibold text-[#F4F5F7] tabular-nums">
                  {formatCurrency(liquidity.referenceIncome3M)}
                </span>
              </div>
              <div>
                <span className="text-[#9CA3AF] block">Plantões Pagos</span>
                <span
                  className="font-semibold tabular-nums"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {formatCurrency(liquidity.paidShiftsNetTotal)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                data-testid="home-pain-free-fat-link"
                className="text-left group cursor-pointer"
              >
                <span className="text-[#9CA3AF] block group-hover:text-[#F4F5F7] transition-colors">
                  Gordura Resgatável Sem Dor
                </span>
                <span
                  className="font-semibold tabular-nums inline-flex items-center gap-1"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {formatCurrency(
                    shieldHealth?.fatAvailableForWithdrawal ?? shieldMetrics.usableFatAmount,
                    true
                  )}
                  <ArrowUpRight className="w-3 h-3 shrink-0" />
                </span>
              </button>
              <div>
                <span className="text-[#9CA3AF] block">Conciliação Bancária</span>
                <span className="font-semibold text-[#F4F5F7] tabular-nums">
                  {!verifiableCashSummary || verifiableCashSummary.status === 'unknown'
                    ? 'Caixa livre não verificável'
                    : verifiableCashSummary.status === 'partial'
                    ? `Caixa livre verificável: ${formatCurrency((verifiableCashSummary.knownAccountsCashCents || 0) / 100, true)}`
                    : `Caixa livre verificável: ${formatCurrency(verifiableCashSummary.verifiedLiquidCashR$ ?? 0, true)}`}
                </span>
              </div>
            </div>
          </div>

          {/* Coluna Lateral (5 colunas): Plantões a Receber + Minha Mesada Livre */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => onNavigate('shifts')}
              style={{ animationDelay: '60ms' }}
              className="animate-bento-in flex-1 rounded-3xl bg-[#26292E] border border-[#383D47] hover:border-[#4A515E] p-5 text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center shrink-0">
                    <Stethoscope className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#F4F5F7]">Plantões a Receber</p>
                    <p className="text-[11px] text-[#9CA3AF]">Fora do caixa atual</p>
                  </div>
                </div>
                <span
                  className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  Escala <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <div>
                <p className="text-2xl font-extrabold text-[#F4F5F7] tabular-nums">
                  {formatCurrency(liquidity.receivableShiftsTotal)}
                </p>
                <p className="mt-1 text-xs text-[#9CA3AF] tabular-nums">
                  {receivableShiftsCount}{' '}
                  {receivableShiftsCount === 1
                    ? 'plantão agendado/aguardando repasse'
                    : 'plantões agendados/aguardando repasse'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('couple_hub')}
              style={{ animationDelay: '100ms' }}
              className="animate-bento-in flex-1 rounded-3xl bg-[#26292E] border border-[#383D47] hover:border-[#4A515E] p-5 text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#F4F5F7]">Minha Mesada Livre</p>
                    <p className="text-[11px] text-[#9CA3AF]">Privado · Onda {activeWave}</p>
                  </div>
                </div>
                <span
                  className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Carteira <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <div>
                <p
                  className="text-2xl font-extrabold tabular-nums"
                  style={{
                    color: myAllowanceWallet.closingBalance >= 0 ? '#F4F5F7' : '#FB7185',
                  }}
                >
                  {formatCurrency(myAllowanceWallet.closingBalance)}
                </p>
                <p className="mt-1 text-xs text-[#9CA3AF]">
                  Gastos só seus + 50% dos programas a dois
                </p>
              </div>
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-label="Resumo executivo individual"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch"
        >
          <div className="animate-bento-in lg:col-span-7 rounded-3xl p-6 sm:p-7 bg-[#26292E] text-[#F4F5F7] border border-[#383D47] flex flex-col justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  MEUS GANHOS LÍQUIDOS NO MÊS
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[#9CA3AF]">
                  <Lock className="w-3.5 h-3.5" />
                  Visão individual
                </span>
              </div>

              <p className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-[#F4F5F7]">
                {formatCurrency(safeIndividual.myPaidIncomeTotal)}
              </p>
              <p className="mt-1.5 text-sm text-[#9CA3AF] tabular-nums">
                Contribuição individual para o Caixa Único do casal ·{' '}
                {safeIndividual.myShiftHoursTotal}h de plantão registradas
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F4F5F7]">
                  Minha Mesada Livre vs. Cota no Caixa Comum
                </span>
                <span className="text-[#9CA3AF] tabular-nums">
                  {safeIndividual.myShiftCount}{' '}
                  {safeIndividual.myShiftCount === 1 ? 'plantão no ciclo' : 'plantões no ciclo'}
                </span>
              </div>

              <div
                className="h-3.5 w-full rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden flex"
                role="img"
                aria-label="Comparativo entre minha mesada livre e minha cota no caixa comum"
              >
                {myCommonShareBarPct > 0 && (
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${myCommonShareBarPct}%`,
                      backgroundColor: 'var(--accent-secondary)',
                    }}
                  />
                )}
                {myAllowanceBarPct > 0 && (
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${myAllowanceBarPct}%`,
                      backgroundColor: 'var(--accent-primary)',
                    }}
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums">
                <div>
                  <span className="text-[#9CA3AF] block">Minha Cota Aportada no Caixa Comum</span>
                  <span className="font-semibold text-[#F4F5F7]">
                    {formatCurrency(safeIndividual.myCommonContributionShare)}
                  </span>
                </div>
                <div>
                  <span className="text-[#9CA3AF] block">Minha Mesada Livre</span>
                  <span className="font-semibold text-[#F4F5F7]">
                    {formatCurrency(safeIndividual.myAllowanceBalance)}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3.5 border-t border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF]">
              <span>Carteira privada visível somente para {firstName}.</span>
              <span className="tabular-nums font-medium">
                {!verifiableCashSummary || verifiableCashSummary.status === 'unknown'
                  ? 'Caixa livre não verificável'
                  : verifiableCashSummary.status === 'partial'
                  ? `Caixa livre verificável: ${formatCurrency((verifiableCashSummary.knownAccountsCashCents || 0) / 100, true)}`
                  : `Caixa livre verificável: ${formatCurrency(verifiableCashSummary.verifiedLiquidCashR$ ?? 0, true)}`}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => onNavigate('shifts')}
              style={{ animationDelay: '60ms' }}
              className="animate-bento-in flex-1 rounded-3xl bg-[#26292E] border border-[#383D47] hover:border-[#4A515E] p-5 text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center shrink-0">
                    <Stethoscope className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#F4F5F7]">Meus Plantões a Receber</p>
                    <p className="text-[11px] text-[#9CA3AF]">Fora do caixa atual</p>
                  </div>
                </div>
                <span
                  className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  Escala <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <div>
                <p className="text-2xl font-extrabold text-[#F4F5F7] tabular-nums">
                  {formatCurrency(safeIndividual.myReceivableShiftsTotal)}
                </p>
                <p className="mt-1 text-xs text-[#9CA3AF] tabular-nums">
                  {safeIndividual.myReceivableShiftCount}{' '}
                  {safeIndividual.myReceivableShiftCount === 1
                    ? 'plantão agendado/aguardando repasse'
                    : 'plantões agendados/aguardando repasse'}
                </p>
              </div>
            </button>

            <div
              style={{ animationDelay: '100ms' }}
              className="animate-bento-in flex-1 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#F4F5F7]">Minha Carteira Privada</p>
                    <p className="text-[11px] text-[#9CA3AF]">Privado · Onda {activeWave}</p>
                  </div>
                </div>
                <p
                  className="text-xl font-extrabold tabular-nums"
                  style={{
                    color: safeIndividual.myAllowanceBalance >= 0 ? '#F4F5F7' : '#FB7185',
                  }}
                >
                  {formatCurrency(safeIndividual.myAllowanceBalance)}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('couple_hub')}
                  className="btn-accent min-h-[40px] flex-1 px-3 text-xs whitespace-nowrap"
                >
                  Lançar na Minha Mesada
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('couple_hub')}
                  className="btn-outline min-h-[40px] px-3 text-xs whitespace-nowrap shrink-0"
                >
                  Enviar Turbo
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* BLOCO 1B — COFRE DE FATURA (CRÉDITO 1x) */}
      <BillReserveVaultCard
        billReserveVault={billReserveVault}
        billReserveVaultBalance={safeBillReserveBalance}
        creditCards={householdConfig?.creditCards}
        expenses={state.expenses}
        viewLens={viewLens}
        myPartnerRole={
          coupleAccount?.partner2Uid && currentUser?.uid === coupleAccount.partner2Uid
            ? 'partner2'
            : 'partner1'
        }
        myUid={currentUser?.uid}
        onSettleEntry={async (entryId) => {
          if (settleBillReserveEntry) await settleBillReserveEntry(entryId);
        }}
        onSettleGroup={async (cardId, dueDate) => {
          if (settleBillReserveGroup) await settleBillReserveGroup(cardId, dueDate);
        }}
      />

      {/* BLOCO 2 — ROTEIRO DA CASCATA 60 / 30 / 10 (4 PASSOS NUMERADOS) */}
      <section aria-label="Roteiro da Cascata 60 / 30 / 10" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pt-1">
          <div>
            <p className="text-xs font-semibold text-[#9CA3AF]">Cascata Financeira do Casal</p>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#F4F5F7]">
              Roteiro da Cascata 60 / 30 / 10
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Siga a ordem para blindar suas metas antes de liberar o consumo
            </p>
          </div>
          <span className="text-xs text-[#9CA3AF] tabular-nums">
            Base 3M: {formatCurrency(liquidity.referenceIncome3M)}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* PASSO 1 — Pagar-se Primeiro (10% Obrigatório) */}
          <article
            data-testid="cascade-step-1"
            className="animate-bento-in lg:col-span-6 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className="w-8 h-8 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-sm font-bold tabular-nums shrink-0"
                    style={{
                      color:
                        mandatoryGoalsStatus === 'completed'
                          ? 'var(--accent-primary)'
                          : 'var(--accent-secondary)',
                    }}
                  >
                    1
                  </span>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#F4F5F7]">
                      Pagar-se Primeiro (10% Obrigatório)
                    </h3>
                    {mandatoryGoalsStatus === 'completed' ? (
                      <p className="mt-1 text-xs font-semibold text-emerald-400 tabular-nums">
                        Concluído · {formatCurrency(mandatoryGoalsAllocated)} aportados de{' '}
                        {formatCurrency(mandatoryGoalsTarget)} (10% do mês)
                      </p>
                    ) : totalMonthPool <= 0 && mandatoryGoalsTarget <= 0 && mandatoryGoalsAllocated <= 0 ? (
                      <p className="mt-1 text-xs font-semibold text-[#9CA3AF] tabular-nums">
                        Aguardando primeira entrada para calcular os 10%
                      </p>
                    ) : (
                      <p className="mt-1 text-xs font-semibold text-amber-300 tabular-nums">
                        Falta alocar {formatCurrency(mandatoryGoalsRemaining)} ·{' '}
                        {formatCurrency(mandatoryGoalsAllocated)} /{' '}
                        {formatCurrency(mandatoryGoalsTarget)}
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className={`text-xs font-bold whitespace-nowrap shrink-0 ${
                    mandatoryGoalsStatus === 'completed'
                      ? 'text-emerald-400'
                      : totalMonthPool <= 0 && mandatoryGoalsTarget <= 0 && mandatoryGoalsAllocated <= 0
                      ? 'text-[#9CA3AF]'
                      : 'text-amber-300'
                  }`}
                >
                  {mandatoryGoalsStatus === 'completed'
                    ? 'Concluído'
                    : totalMonthPool <= 0 && mandatoryGoalsTarget <= 0 && mandatoryGoalsAllocated <= 0
                    ? 'Aguardando'
                    : 'Em andamento'}
                </span>
              </div>

              <div className="h-2.5 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    mandatoryGoalsStatus === 'completed' ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                  style={{ width: `${mandatoryStepPct}%` }}
                />
              </div>

              <p className="text-xs text-[#9CA3AF] tabular-nums">
                Escudo: {(shieldHealth?.coverageMonths ?? shieldMetrics.currentCoverageMonths).toFixed(1)}m /{' '}
                {shieldHealth?.shieldTargetMonths ?? shieldMetrics.shieldTargetMonths}m ({formatCurrency(shieldHealth?.shieldBalance ?? shieldMetrics.currentShieldBalance)})
                {(shieldHealth?.isTankFull ?? shieldMetrics.isTankFull)
                  ? ' · Tanque cheio — aportes seguem para Sonhos & Patrimônio'
                  : ''}
              </p>

              {/* Live Protocol X 3-Pot Breakdown */}
              {(() => {
                const amountToPreview =
                  mandatoryGoalsRemaining > 0
                    ? mandatoryGoalsRemaining
                    : mandatoryGoalsTarget;
                const liveSplit =
                  shieldHealth && v23PillarGoals.length > 0 && amountToPreview > 0
                    ? calculateSmartMonthlyRouting({
                        investableAmount: amountToPreview,
                        goals: v23PillarGoals,
                        shieldHealth,
                        policy: investmentPolicy,
                        shieldRecoveryMode,
                      })
                    : smartMonthlyRouting;

                if (!liveSplit || amountToPreview <= 0) return null;

                const phaseLabel =
                  liveSplit.appliedMode === 'emergency_recovery'
                    ? `Recuperação (< ${shieldHealth?.shieldFloorMonths ?? 4}m)`
                    : liveSplit.appliedMode === 'temporary_focus'
                    ? 'Modo Foco Temporário'
                    : liveSplit.phase === 'cost_expansion_rebalance'
                    ? 'Reajuste Suave'
                    : liveSplit.phase === 'shield_complete_wealth_focus' ||
                      liveSplit.phase === 'phase_c_full_tank'
                    ? `Tanque Cheio (>= ${shieldHealth?.shieldTargetMonths ?? 10}m)`
                    : liveSplit.phase === 'shield_building' ||
                      liveSplit.phase === 'phase_b_growing_to_tank'
                    ? `Crescimento (${shieldHealth?.shieldFloorMonths ?? 4}m–${shieldHealth?.shieldTargetMonths ?? 10}m)`
                    : `Pré-${shieldHealth?.shieldFloorMonths ?? 4}m (Chão Intocável)`;

                return (
                  <div
                    data-testid="step1-protocol-x-breakdown"
                    className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#F4F5F7]">
                        Rateio Protocolo X · {phaseLabel}
                      </span>
                      <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                        Base: {formatCurrency(amountToPreview, true)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 tabular-nums">
                      <div>
                        <span className="text-[11px] text-[#9CA3AF] block">Escudo D+0</span>
                        <strong className="text-[#56F09A]">
                          {formatCurrency(liveSplit.byPillar.shield, true)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[11px] text-[#9CA3AF] block">Sonhos</span>
                        <strong className="text-[#7182E3]">
                          {formatCurrency(liveSplit.byPillar.dreams, true)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[11px] text-[#9CA3AF] block">Patrimônio</span>
                        <strong className="text-[#F4F5F7]">
                          {formatCurrency(liveSplit.byPillar.wealth, true)}
                        </strong>
                      </div>
                    </div>
                    {liveSplit.usedDreamsFallback && (
                      <p className="text-[11px] text-[#9CA3AF]">
                        Sem sonhos ativos na fila — fatia de Sonhos redirecionada automaticamente.
                      </p>
                    )}
                  </div>
                );
              })()}

              {step1Feedback && (
                <p
                  role={step1Feedback.type === 'error' ? 'alert' : 'status'}
                  className={`text-xs font-semibold ${
                    step1Feedback.type === 'error' ? 'text-rose-300' : 'text-[#56F09A]'
                  }`}
                >
                  {step1Feedback.text}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#383D47]">
              <span className="text-xs text-[#9CA3AF] tabular-nums">
                Meta do mês: {formatCurrency(mandatoryGoalsTarget)}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {mandatoryGoalsRemaining > 0 && executeSmartMonthlyRouting && (
                  <button
                    type="button"
                    disabled={step1Busy}
                    onClick={() => {
                      if (mandatoryGoalsRemaining > freeCashInAccountNow + 0.01) {
                        setStep1Feedback({
                          type: 'error',
                          text: `Saldo livre na conta agora (${formatCurrency(freeCashInAccountNow, true)}) insuficiente para executar o rateio de ${formatCurrency(mandatoryGoalsRemaining, true)}.`,
                        });
                        return;
                      }
                      setStep1Feedback(null);
                      setStep1Busy(true);
                      void executeSmartMonthlyRouting(
                        mandatoryGoalsRemaining,
                        'mandatory_10_percent'
                      )
                        .then(() => {
                          setStep1Feedback({
                            type: 'success',
                            text: `Rateio de ${formatCurrency(mandatoryGoalsRemaining, true)} aplicado nos 3 Pilares e deduzido do Livre Agora.`,
                          });
                        })
                        .catch((err: unknown) => {
                          setStep1Feedback({
                            type: 'error',
                            text:
                              err instanceof Error
                                ? err.message
                                : 'Não foi possível executar o rateio agora.',
                          });
                        })
                        .finally(() => setStep1Busy(false));
                    }}
                    className="btn-accent min-h-[40px] px-3.5 text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{step1Busy ? 'Executando...' : 'Executar Rateio Agora'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenDepositModal) {
                      onOpenDepositModal('__protocol_x_auto__');
                    } else {
                      setLocalDepositModalOpen(true);
                    }
                  }}
                  className="btn-outline min-h-[40px] px-3.5 text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Aporte Manual</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('goals')}
                  className="btn-ghost min-h-[40px] px-3 text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Investimentos
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>

          {/* PASSO 2 — Estrutura de Vida (Teto Máximo 60%) */}
          <article
            data-testid="cascade-step-2"
            className="animate-bento-in lg:col-span-6 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className="w-8 h-8 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-sm font-bold tabular-nums shrink-0"
                    style={{ color: 'var(--accent-secondary)' }}
                  >
                    2
                  </span>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#F4F5F7]">
                      Estrutura de Vida (Teto Máximo 60%)
                    </h3>
                    <p className="mt-1 text-xs text-[#9CA3AF] tabular-nums">
                      <strong className="text-[#F4F5F7]">
                        {formatCurrency(structure.actualStructureTotal)}
                      </strong>{' '}
                      gastos de {formatCurrency(structure.capAmount)} ·{' '}
                      {(structure.ratio * 100).toFixed(1)}%
                    </p>
                  </div>
                </div>
                <span
                  className={`text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                    structure.status === 'exceeded'
                      ? 'text-rose-400'
                      : structure.status === 'warning'
                      ? 'text-amber-300'
                      : 'text-[#F4F5F7]'
                  }`}
                >
                  Margem {formatCurrency(structureMarginRemaining)}
                </span>
              </div>

              <div className="h-2.5 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    structure.status === 'exceeded'
                      ? 'bg-rose-500'
                      : structure.status === 'warning'
                      ? 'bg-amber-400'
                      : ''
                  }`}
                  style={{
                    width: `${structurePct}%`,
                    backgroundColor:
                      structure.status === 'ok' ? 'var(--accent-secondary)' : undefined,
                  }}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                <div>
                  <span className="text-[#9CA3AF] block">Moradia (30%)</span>
                  <span className="font-semibold text-[#F4F5F7]">
                    {formatCurrency(housing.total)}
                  </span>
                </div>
                <div>
                  <span className="text-[#9CA3AF] block">Parcelas (Teto 20%)</span>
                  <span
                    className={`font-semibold ${
                      installments.status === 'blocked'
                        ? 'text-rose-400'
                        : installments.status === 'warning'
                        ? 'text-amber-300'
                        : 'text-[#F4F5F7]'
                    }`}
                  >
                    {formatCurrency(installments.total)} · {(installments.ratio * 100).toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="text-[#9CA3AF] block">Margem nos 60%</span>
                  <span className="font-semibold" style={{ color: 'var(--accent-primary)' }}>
                    {formatCurrency(structureMarginRemaining)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#383D47]">
              <button
                type="button"
                onClick={() => setShowQuickSimulator((prev) => !prev)}
                className="btn-ghost min-h-[40px] px-3 text-xs whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                Simular Parcela
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('transactions')}
                  className="btn-outline min-h-[40px] px-3 text-xs whitespace-nowrap cursor-pointer"
                >
                  Ver Detalhes
                </button>
                <button
                  type="button"
                  onClick={() => onOpenExpenseModal()}
                  className="btn-accent min-h-[40px] px-3.5 text-xs whitespace-nowrap cursor-pointer"
                >
                  + Lançar Gasto
                </button>
              </div>
            </div>
          </article>

          {/* PASSO 3 — Mesadas Híbridas Sem Vigilância (Onda 1 & Onda 2) */}
          <article
            data-testid="cascade-step-3"
            className="animate-bento-in lg:col-span-6 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-sm font-bold text-violet-300 tabular-nums shrink-0">
                    3
                  </span>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#F4F5F7]">
                      Mesadas Híbridas Sem Vigilância
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-violet-300">
                      {totalMonthPool <= 0
                        ? 'Aguardando entrada do mês para liberar mesadas'
                        : activeWave === 1
                        ? `Onda 1 (Piso) liberada · Onda 2 dia ${v23Preferences.wave2Day}`
                        : 'Onda 2 (Bônus) desbloqueada'}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-bold text-[#F4F5F7] tabular-nums shrink-0">
                  {formatCurrency(myAllowanceWallet.closingBalance)}
                </span>
              </div>

              <p className="text-xs text-[#9CA3AF] tabular-nums">
                Reservado no mês para carteiras do casal: {formatCurrency(allowancesAllocatedTotal)}.
                {activeWave === 1 && allowance.pendingWave2ComplementPerPartner > 0
                  ? ` +${formatCurrency(allowance.pendingWave2ComplementPerPartner)} previsto na Onda 2.`
                  : ' Seu saldo privado é visível só para você.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#383D47]">
              <span className="text-xs text-[#9CA3AF] inline-flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                Privacidade zero-vigilância
              </span>
              <button
                type="button"
                onClick={() => onNavigate('couple_hub')}
                className="btn-outline min-h-[40px] px-4 text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                Abrir Minha Mesada
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>

          {/* PASSO 4 — Sobra Livre & Fechamento do Ciclo */}
          <article
            data-testid="cascade-step-4"
            className="animate-bento-in lg:col-span-6 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className="w-8 h-8 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-sm font-bold tabular-nums shrink-0"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    4
                  </span>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#F4F5F7]">
                      Sobra Livre & Fechamento do Ciclo
                    </h3>
                    <p className="mt-1 text-xs text-[#9CA3AF]">
                      Destino atual:{' '}
                      <strong className="text-[#F4F5F7]">
                        {activeBudgetCycle.surplusRouting === 'goals'
                          ? 'Metas do Casal'
                          : 'Caixa do Próximo Mês'}
                      </strong>
                    </p>
                  </div>
                </div>
                <span
                  className="text-sm font-bold tabular-nums shrink-0"
                  style={{
                    color:
                      closingLedgers.closingSurplus >= 0 ? 'var(--accent-primary)' : '#FB7185',
                  }}
                >
                  {formatCurrency(closingLedgers.closingSurplus)}
                </span>
              </div>

              <p className="text-xs text-[#9CA3AF]">
                Ao encerrar o mês, você escolhe se a sobra do caixa comum vira aporte extra nos 3 Pilares ou reforço inicial do próximo ciclo.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#383D47]">
              <span className="text-xs text-[#9CA3AF] tabular-nums">
                {formatMonthYear(state.currentMonth)}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {closingLedgers.closingSurplus > 0 && getWindfallOptions && executeWindfallRouting && (
                  <button
                    type="button"
                    onClick={() => setIsWindfallOpen(true)}
                    className="btn-accent min-h-[40px] px-3.5 text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Rotear Sobra (Bolada)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={scrollToCycleClosing}
                  className="btn-outline min-h-[40px] px-4 text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Fechar / Destinar Sobra
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>
        </div>

        {/* Simulador rápido de parcelamento sob demanda */}
        {showQuickSimulator && (
          <div className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#F4F5F7]">
                  Simulador Rápido: Posso Parcelar?
                </h3>
                <p className="text-xs text-[#9CA3AF]">
                  Verifica o impacto sobre o teto fixo de 20% da Renda Base Conservadora e sobre a mesada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('installments')}
                style={{ color: 'var(--accent-primary)' }}
                className="text-xs font-semibold cursor-pointer"
              >
                Abrir simulador completo →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                  Valor total da compra (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] px-3 text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">Parcelas</label>
                <select
                  value={simInstallments}
                  onChange={(e) => setSimInstallments(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] px-3 text-sm font-semibold"
                >
                  {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      {n}x
                    </option>
                  ))}
                </select>
              </div>
              <div
                className={`rounded-xl p-3 border text-xs ${
                  quickSimResult.verdict === 'blocked'
                    ? 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    : quickSimResult.verdict === 'caution'
                    ? 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                    : 'bg-[#1E2024] border-[#383D47] text-[#F4F5F7]'
                }`}
              >
                <p className="font-bold tabular-nums">
                  {formatCurrency(quickSimResult.monthlyInstallment)}/mês · Impacto{' '}
                  {(quickSimResult.projectedInstallmentRatio * 100).toFixed(1)}%
                </p>
                <p className="mt-0.5 text-[#9CA3AF]">{quickSimResult.reason}</p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* VELOCÍMETRO SAFE-TO-SPEND (PROTOCOLO D.3 — CAMADA 4) */}
      <SafeToSpendCard />

      {/* DETALHAMENTO DOS SUB-ENVELOPES DA ESTRUTURA */}
      <section
        aria-label="Detalhamento dos envelopes da Estrutura"
        className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#F4F5F7]">
              Sub-envelopes da Estrutura de Vida
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              60% é teto máximo, nunca meta de gasto — o que não for usado fica livre no caixa comum.
            </p>
          </div>
          <button
            type="button"
            aria-expanded={structureExpanded}
            onClick={() => setStructureExpanded((prev) => !prev)}
            className="btn-outline min-h-[40px] px-3.5 text-xs shrink-0 cursor-pointer"
          >
            {structureExpanded ? (
              <>
                Ocultar 6 sub-envelopes <ChevronUp className="w-4 h-4" />
              </>
            ) : (
              <>
                Ver 6 sub-envelopes <ChevronDown className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

        {structureExpanded && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {subEnvelopes.map((env) => (
              <div
                key={env.key}
                className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#F4F5F7]">{env.label}</p>
                    <p className="text-[11px] text-[#9CA3AF]">
                      {env.sub}
                      {env.note ? ` · ${env.note}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-extrabold text-[#F4F5F7] tabular-nums shrink-0">
                    {formatCurrency(env.amount)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#26292E] border border-[#383D47] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      env.status === 'exceeded'
                        ? 'bg-rose-500'
                        : env.status === 'warning'
                        ? 'bg-amber-400'
                        : ''
                    }`}
                    style={{
                      width: `${Math.min(100, env.ratio)}%`,
                      backgroundColor: env.status === 'ok' ? 'var(--accent-secondary)' : undefined,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* HISTÓRICO MENSAL DE SOBRAS (DUPLO LEDGER 6M) + FECHAMENTO */}
      <section className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#F4F5F7]">
              Duplo Ledger de Sobras (Últimos 6 Meses)
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Evolução paralela da Sobra do Caixa Comum e da Sobra da Minha Mesada (privada).
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[#F4F5F7]">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
              Caixa Comum
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#F4F5F7]">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: 'var(--accent-secondary)' }}
              />
              Minha Mesada
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-44 min-w-[340px]"
            role="img"
            aria-label="Gráfico de evolução de 6 meses do Duplo Ledger de Sobras"
          >
            <line
              x1={padX}
              x2={svgWidth - padX}
              y1={yAt(0)}
              y2={yAt(0)}
              stroke="#383D47"
              strokeDasharray="4 4"
            />
            {dualLedgerHistory6M.length > 1 && (
              <>
                <polyline
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={commonPolyline}
                />
                <polyline
                  fill="none"
                  stroke="var(--accent-secondary)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={allowancePolyline}
                />
              </>
            )}
            {dualLedgerHistory6M.map((pt, idx) => (
              <g key={pt.cycleId}>
                <circle
                  cx={xAt(idx)}
                  cy={yAt(pt.commonSurplus)}
                  r="4.5"
                  fill="var(--accent-primary)"
                />
                <circle
                  cx={xAt(idx)}
                  cy={yAt(pt.personalAllowanceSurplus)}
                  r="4.5"
                  fill="var(--accent-secondary)"
                />
                <text
                  x={xAt(idx)}
                  y={svgHeight - 4}
                  textAnchor="middle"
                  className="fill-[#9CA3AF] text-[11px] font-semibold"
                >
                  {pt.label}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div
          id="fechamento-ciclo"
          className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div>
            <p className="text-xs font-semibold text-[#9CA3AF]">
              Fechamento de {formatMonthYear(state.currentMonth)} · Destino atual:{' '}
              {activeBudgetCycle.surplusRouting === 'goals'
                ? 'Metas do Casal'
                : 'Caixa do Próximo Mês'}
            </p>
            <p className="text-sm font-bold text-[#F4F5F7] tabular-nums mt-0.5">
              Sobra do Caixa Comum: {formatCurrency(closingLedgers.closingSurplus)} · Sobra da Minha
              Mesada: {formatCurrency(myAllowanceWallet.closingBalance)} (rollover automático)
            </p>
            {routingMessage && (
              <p
                className="mt-1 text-xs font-semibold inline-flex items-center gap-1"
                style={{ color: 'var(--accent-primary)' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {routingMessage}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={routingBusy}
              onClick={() => void handleCloseCycle('carry_over')}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeBudgetCycle.surplusRouting === 'carry_over'
                  ? 'bg-[#2F333A] text-[#F4F5F7] border-[#56F09A]'
                  : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
              }`}
              style={
                activeBudgetCycle.surplusRouting === 'carry_over'
                  ? { borderColor: 'var(--accent-primary)' }
                  : undefined
              }
            >
              Levar para o próximo mês
            </button>
            <button
              type="button"
              disabled={routingBusy}
              onClick={() => void handleCloseCycle('goals')}
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={
                activeBudgetCycle.surplusRouting === 'goals'
                  ? {
                      backgroundColor: 'var(--accent-primary)',
                      color: '#1E2024',
                      borderColor: 'var(--accent-primary)',
                    }
                  : {
                      backgroundColor: '#26292E',
                      color: '#9CA3AF',
                      borderColor: '#383D47',
                    }
              }
            >
              Enviar sobra para Metas
            </button>
          </div>
        </div>
      </section>

      {selectedConfirmation && (
        <ActiveIncomeConfirmationModal
          confirmation={selectedConfirmation}
          onClose={() => setSelectedConfirmation(null)}
        />
      )}

      {localDepositModalOpen && (
        <DepositPiggyModal
          isOpen={localDepositModalOpen}
          onClose={() => setLocalDepositModalOpen(false)}
          bank={null}
        />
      )}

      {isWindfallOpen && getWindfallOptions && executeWindfallRouting && (
        <WindfallRouterModal
          isOpen={isWindfallOpen}
          cycleClosingSurplus={closingLedgers.closingSurplus}
          getOptions={getWindfallOptions}
          onClose={() => setIsWindfallOpen(false)}
          onExecute={async (option) => {
            await executeWindfallRouting(option);
            setRoutingMessage(`Sobra de ${formatCurrency(option.windfallAmount, true)} roteada nos 3 Pilares.`);
          }}
        />
      )}

      {householdConfig.memberUids.length > 0 && (
        <p className="text-center text-[11px] text-[#9CA3AF]">
          Privacidade Blindada: apenas os saldos e metas compartilhadas aparecem aqui; sua mesada individual permanece visível só para você.
        </p>
      )}
    </div>
  );
};
