import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import { CoupleMonogramPair, PartnerMonogram } from '../components/PartnerMonogram';
import { ActiveIncomeConfirmationModal } from '../components/ActiveIncomeConfirmationModal';
import { CollegeModeView } from '../components/CollegeModeView';
import { MonthSelector } from '../components/MonthSelector';
import { ScreenId } from '../components/Navigation';
import { useFinance } from '../context/FinanceContext';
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
  onOpenBankSyncModal,
}) => {
  const {
    state,
    waterfallResult,
    shieldMetrics,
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
  } = useFinance();

  const [structureExpanded, setStructureExpanded] = useState(true);
  const [selectedConfirmation, setSelectedConfirmation] =
    useState<PendingIncomeConfirmation | null>(null);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [routingMessage, setRoutingMessage] = useState<string | null>(null);

  // Quick pre-purchase simulator drawer state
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
      if (s.status !== 'scheduled' && s.status !== 'pending_payment') return false;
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

  const structurePct = Math.min(100, Math.round((structure.ratio / Math.max(0.01, structure.capRate)) * 100));
  const housingPct = Math.min(100, Math.round((housing.ratio / Math.max(0.01, housing.capRate)) * 100));
  const installmentTrackPct = Math.min(
    100,
    Math.round((installments.ratio / Math.max(0.01, installments.maxRate)) * 100)
  );

  // 4-segment Cascata 60/30/10 bar geometry
  const unlockedAllowancesTotal = Math.max(
    0,
    (allowance.unlockedAllowanceA || 0) + (allowance.unlockedAllowanceB || 0)
  );
  const positiveSurplus = Math.max(0, closingLedgers.closingSurplus);
  const cascadeAllocatedSum =
    Math.max(0, mandatoryGoal.mandatoryGoalAmount) +
    Math.max(0, structure.actualStructureTotal) +
    unlockedAllowancesTotal +
    positiveSurplus;
  const cascadeBarBase = Math.max(
    liquidity.totalAvailableCash,
    liquidity.newNetIncome,
    cascadeAllocatedSum,
    1
  );
  const goalsSegPct = Math.max(0, (mandatoryGoal.mandatoryGoalAmount / cascadeBarBase) * 100);
  const structureSegPct = Math.max(0, (structure.actualStructureTotal / cascadeBarBase) * 100);
  const allowanceSegPct = Math.max(0, (unlockedAllowancesTotal / cascadeBarBase) * 100);
  const surplusSegPct = Math.max(0, (positiveSurplus / cascadeBarBase) * 100);
  const structureCapMarkerPct = Math.min(
    98,
    Math.max(4, ((mandatoryGoal.mandatoryGoalAmount + structure.capAmount) / cascadeBarBase) * 100)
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
    myCommonContributionShare: Math.max(0, liquidity.newNetIncome * 0.5 - myAllowanceWallet.monthlyAllocation),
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
      amount: structure.groceriesAmount,
      sub: 'Supermercado, feira e abastecimento',
      ratio:
        structure.capAmount > 0
          ? Math.min(100, Math.round((structure.groceriesAmount / structure.capAmount) * 100))
          : 0,
      status: 'ok' as const,
      note: null,
    },
    {
      key: 'routine',
      label: 'Rotina',
      amount: structure.routineAmount,
      sub: 'Mobilidade, farmácia e dia a dia',
      ratio:
        structure.capAmount > 0
          ? Math.min(100, Math.round((structure.routineAmount / structure.capAmount) * 100))
          : 0,
      status: 'ok' as const,
      note: null,
    },
    {
      key: 'buffer',
      label: 'Buffer de Imprevistos',
      amount: structure.bufferAmount,
      sub: 'Colchão rápido antes de acionar o Escudo',
      ratio:
        structure.capAmount > 0
          ? Math.min(100, Math.round((structure.bufferAmount / structure.capAmount) * 100))
          : 0,
      status: 'ok' as const,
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
  const yAt = (val: number) =>
    padY + (1 - (val - minVal) / span) * (svgHeight - padY * 2);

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
        {/* Esquerda: Monograma + Saudação + Ciclo/Onda */}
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
              <span style={{ color: viewLens === 'couple' ? 'var(--accent-primary)' : 'var(--accent-secondary)' }}>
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
              {activeWave === 1
                ? 'Onda 1 ativa (Piso garantido)'
                : 'Onda 2 liberada'}
            </p>
          </div>
        </div>

        {/* Centro/Direita: Seletor de Lente (Nós | Meu Espaço) + MonthSelector compacto + Virar Ciclo */}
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

      {/* Ações rápidas compactas */}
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

      {/* Pending income confirmation alert (bank/shift) */}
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

      {/* HERO BENTO GRID (12 COLUNAS) — MODO A (NÓS) vs MODO B (MEU ESPAÇO) */}
      {viewLens === 'couple' ? (
        <section aria-label="Resumo executivo do casal" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Card Principal (7 colunas): Disponibilidade Total do Mês + Cascata 60/30/10 */}
          <div className="animate-bento-in lg:col-span-7 rounded-3xl p-6 sm:p-7 bg-[#26292E] text-[#F4F5F7] border border-[#383D47] flex flex-col justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  DISPONIBILIDADE TOTAL DO MÊS
                </span>
                <span className="text-xs text-[#9CA3AF] tabular-nums">
                  Escudo: {shieldMetrics.currentCoverageMonths.toFixed(1)}m /{' '}
                  {shieldMetrics.shieldTargetMonths}m
                </span>
              </div>

              <p className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-[#F4F5F7]">
                {formatCurrency(liquidity.totalAvailableCash)}
              </p>
              <p className="mt-1.5 text-sm text-[#9CA3AF] tabular-nums">
                {liquidity.previousMonthCarryOver !== 0
                  ? `${formatCurrency(liquidity.newNetIncome)} de renda líquida + ${formatCurrency(liquidity.previousMonthCarryOver)} de sobra do último mês`
                  : `${formatCurrency(liquidity.newNetIncome)} de renda líquida no ciclo · Sem sobra anterior`}
              </p>
            </div>

            {/* Barra Horizontal Segmentada da Cascata 60 / 30 / 10 */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F4F5F7]">
                  Distribuição da Cascata 60 / 30 / 10
                </span>
                <span className="text-[#9CA3AF] tabular-nums">
                  Estrutura em {(structure.ratio * 100).toFixed(1).replace('.', ',')}% (teto{' '}
                  {(structure.capRate * 100).toFixed(0)}%)
                </span>
              </div>

              <div
                className="relative h-3.5 w-full rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden flex"
                role="img"
                aria-label="Barra segmentada da Cascata 60 30 10"
              >
                {goalsSegPct > 0 && (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${goalsSegPct}%` }}
                    title={`Metas 10%: ${formatCurrency(mandatoryGoal.mandatoryGoalAmount)}`}
                  />
                )}
                {structureSegPct > 0 && (
                  <div
                    className="h-full transition-all duration-500"
                    style={{
                      width: `${structureSegPct}%`,
                      backgroundColor: 'var(--accent-secondary)',
                    }}
                    title={`Estrutura Real: ${formatCurrency(structure.actualStructureTotal)}`}
                  />
                )}
                {allowanceSegPct > 0 && (
                  <div
                    className="h-full bg-violet-400 transition-all duration-500"
                    style={{ width: `${allowanceSegPct}%` }}
                    title={`Mesadas Liberadas: ${formatCurrency(unlockedAllowancesTotal)}`}
                  />
                )}
                {surplusSegPct > 0 && (
                  <div
                    className="h-full transition-all duration-500"
                    style={{
                      width: `${surplusSegPct}%`,
                      backgroundColor: 'var(--accent-primary)',
                    }}
                    title={`Sobra Projetada: ${formatCurrency(positiveSurplus)}`}
                  />
                )}
                <span
                  aria-hidden="true"
                  title="Teto 60% da Estrutura"
                  className="absolute top-0 bottom-0 border-l-2 border-dashed border-[#F4F5F7]/75"
                  style={{ left: `${structureCapMarkerPct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
                <div className="flex items-start gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 mt-1 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[#9CA3AF] block">Metas 10%</span>
                    <span className="font-semibold text-[#F4F5F7]">
                      {formatCurrency(mandatoryGoal.mandatoryGoalAmount)}
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-sm mt-1 shrink-0"
                    style={{ backgroundColor: 'var(--accent-secondary)' }}
                  />
                  <div className="min-w-0">
                    <span className="text-[#9CA3AF] block">Estrutura Real</span>
                    <span className="font-semibold text-[#F4F5F7]">
                      {formatCurrency(structure.actualStructureTotal)}
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm bg-violet-400 mt-1 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[#9CA3AF] block">Mesadas Liberadas</span>
                    <span className="font-semibold text-[#F4F5F7]">
                      {formatCurrency(unlockedAllowancesTotal)}
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-sm mt-1 shrink-0"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                  <div className="min-w-0">
                    <span className="text-[#9CA3AF] block">Sobra Projetada</span>
                    <span
                      className="font-semibold"
                      style={{
                        color:
                          closingLedgers.closingSurplus >= 0
                            ? 'var(--accent-primary)'
                            : '#FB7185',
                      }}
                    >
                      {formatCurrency(closingLedgers.closingSurplus)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Linha compacta de referência e conciliação bancária */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3.5 border-t border-[#383D47] text-xs">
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
                    <p className="text-xs font-semibold text-[#F4F5F7]">
                      Plantões a Receber
                    </p>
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
                    <p className="text-xs font-semibold text-[#F4F5F7]">
                      Minha Mesada Livre
                    </p>
                    <p className="text-[11px] text-[#9CA3AF]">
                      Privado · Onda {activeWave}
                    </p>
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
                    color:
                      myAllowanceWallet.closingBalance >= 0
                        ? '#F4F5F7'
                        : '#FB7185',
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
        <section aria-label="Resumo executivo individual" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Card Principal (7 colunas): Meus Ganhos Líquidos no Mês */}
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

            {/* Barra comparativa: Minha Mesada Livre vs. Minha Cota Aportada no Caixa Comum */}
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
                    className="h-full transition-all duration-500"
                    style={{
                      width: `${myCommonShareBarPct}%`,
                      backgroundColor: 'var(--accent-secondary)',
                    }}
                  />
                )}
                {myAllowanceBarPct > 0 && (
                  <div
                    className="h-full transition-all duration-500"
                    style={{
                      width: `${myAllowanceBarPct}%`,
                      backgroundColor: 'var(--accent-primary)',
                    }}
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="flex items-start gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-sm mt-1 shrink-0"
                    style={{ backgroundColor: 'var(--accent-secondary)' }}
                  />
                  <div>
                    <span className="text-[#9CA3AF] block">Minha Cota Aportada no Caixa Comum</span>
                    <span className="font-semibold text-[#F4F5F7]">
                      {formatCurrency(safeIndividual.myCommonContributionShare)}
                    </span>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-sm mt-1 shrink-0"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                  <div>
                    <span className="text-[#9CA3AF] block">Minha Mesada Livre</span>
                    <span className="font-semibold text-[#F4F5F7]">
                      {formatCurrency(safeIndividual.myAllowanceBalance)}
                    </span>
                  </div>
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

          {/* Coluna Lateral (5 colunas): Meus Plantões a Receber + Minha Carteira Privada */}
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
                    <p className="text-xs font-semibold text-[#F4F5F7]">
                      Meus Plantões a Receber
                    </p>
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
                    <p className="text-xs font-semibold text-[#F4F5F7]">
                      Minha Carteira Privada
                    </p>
                    <p className="text-[11px] text-[#9CA3AF]">
                      Privado · Onda {activeWave}
                    </p>
                  </div>
                </div>
                <p
                  className="text-xl font-extrabold tabular-nums"
                  style={{
                    color:
                      safeIndividual.myAllowanceBalance >= 0
                        ? '#F4F5F7'
                        : '#FB7185',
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

      {/* CASCATA 60/30/10 — BENTO GRID */}
      <section aria-label="Cascata 60/30/10" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-12 flex items-center justify-between gap-2 pt-1">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#F4F5F7]">
            Cascata Financeira do Casal
          </h2>
          <span className="text-xs text-[#9CA3AF]">
            Metas 10% · Estrutura até 60% · Mesada Híbrida 30%
          </span>
        </div>
        {/* Bloco 1: Meta Obrigatória 10% */}
        <div
          style={{ animationDelay: '120ms' }}
          className="animate-bento-in lg:col-span-5 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p
                className="text-xs font-semibold"
                style={{ color: 'var(--accent-secondary)' }}
              >
                Bloco 1 · Meta Obrigatória ({(mandatoryGoal.mandatoryGoalRate * 100).toFixed(0)}%)
              </p>
              <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#F4F5F7] tabular-nums">
                {formatCurrency(mandatoryGoal.mandatoryGoalAmount)}
              </p>
              <p className="mt-1 text-xs text-[#9CA3AF]">
                Pague-se Primeiro · separado no topo antes dos gastos
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
            </div>
          </div>

          <div className="space-y-2.5">
            {mandatoryGoal.mandatoryGoalBreakdown.length === 0 ? (
              <p className="text-xs text-[#9CA3AF]">
                Cadastre metas em Objetivos para dividir automaticamente este aporte.
              </p>
            ) : (
              mandatoryGoal.mandatoryGoalBreakdown.slice(0, 4).map((item) => {
                const sharePct =
                  mandatoryGoal.mandatoryGoalAmount > 0
                    ? Math.round((item.amount / mandatoryGoal.mandatoryGoalAmount) * 100)
                    : 0;
                return (
                  <div key={item.goalId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F4F5F7] truncate pr-2">
                        {item.title}
                      </span>
                      <span className="font-bold text-[#F4F5F7] tabular-nums shrink-0">
                        {formatCurrency(item.amount)} · {sharePct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700 ease-out"
                        style={{
                          width: `${Math.min(100, sharePct)}%`,
                          backgroundColor: 'var(--accent-secondary)',
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-2 border-t border-[#383D47] flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#9CA3AF] tabular-nums">
              <span>
                Escudo: {shieldMetrics.currentCoverageMonths.toFixed(1)}m/{shieldMetrics.shieldTargetMonths}m ({formatCurrency(shieldMetrics.currentShieldBalance)})
              </span>
              {shieldMetrics.isTankFull && (
                <span className="block text-[11px] font-semibold text-[var(--accent-primary)]">
                  Escudo 100% Cheio — 10% indo para Sonhos & Patrimônio
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              style={{ color: 'var(--accent-secondary)' }}
              className="text-xs font-semibold inline-flex items-center gap-1 min-h-[36px] whitespace-nowrap cursor-pointer"
            >
              Ver 3 Pilares <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Bloco 3: Trava de Parcelas 10%-20% + Card Minha Mesada */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Bloco 3 — Trava de Parcelas */}
          <div
            style={{ animationDelay: '180ms' }}
            className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#9CA3AF]">
                    Bloco 3 · Trava de Parcelas
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-[#F4F5F7] tabular-nums">
                    {formatCurrency(installments.total)}
                  </p>
                </div>
                <CreditCard className="w-5 h-5 text-[#9CA3AF] shrink-0" />
              </div>
              <p className="mt-1 text-xs text-[#9CA3AF] tabular-nums">
                {(installments.ratio * 100).toFixed(1)}% da média 3M (
                {formatCurrency(installments.referenceIncome3M)})
              </p>
            </div>

            {/* 10% - 15% - 20% markers track */}
            <div className="space-y-1.5">
              <div className="relative h-3 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ease-out ${
                    installments.status === 'blocked'
                      ? 'bg-rose-500'
                      : installments.status === 'warning'
                      ? 'bg-amber-400'
                      : ''
                  }`}
                  style={{
                    width: `${installmentTrackPct}%`,
                    backgroundColor:
                      installments.status === 'ok' ? 'var(--accent-primary)' : undefined,
                  }}
                />
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-0.5 bg-[#F4F5F7]/30"
                  style={{ left: '50%' }}
                />
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-0.5 bg-[#F4F5F7]/50"
                  style={{ left: '75%' }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-medium text-[#9CA3AF] tabular-nums">
                <span>0%</span>
                <span>10% ({formatCurrency(installments.minAmount)})</span>
                <span>15% alvo</span>
                <span>20% máx</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowQuickSimulator((prev) => !prev)}
                className="btn-outline min-h-[44px] flex-1 text-xs px-3"
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                Simular Compra Parcelada
              </button>
              <button
                type="button"
                onClick={() => onNavigate('installments')}
                className="btn-ghost min-h-[44px] text-xs px-3"
              >
                Detalhes
              </button>
            </div>
          </div>

          {/* Card Resumo Minha Mesada Híbrida (Zero-Surveillance) */}
          <div
            style={{ animationDelay: '240ms' }}
            className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p
                  className="text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  <Lock className="w-3.5 h-3.5" />
                  Minha Mesada · {firstName}
                </p>
                <p
                  className="mt-1 text-2xl font-extrabold tabular-nums"
                  style={{
                    color:
                      myAllowanceWallet.closingBalance >= 0
                        ? '#F4F5F7'
                        : '#FB7185',
                  }}
                >
                  {formatCurrency(myAllowanceWallet.closingBalance)}
                </p>
              </div>
              <Wallet className="w-5 h-5 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
            </div>

            <div className="space-y-1.5 text-xs text-[#9CA3AF] tabular-nums">
              <p className="font-semibold text-[#F4F5F7]">
                Onda {activeWave} de 2 ·{' '}
                {activeWave === 1
                  ? `Piso liberado (Onda 2 dia ${v23Preferences.wave2Day})`
                  : 'Cota completa liberada'}
              </p>
              <p>
                Só meu: {formatCurrency(myAllowanceWallet.soloSpent)} · Metade dos dois:{' '}
                {formatCurrency(myAllowanceWallet.jointAllowanceShareSpent)}
              </p>
              {activeWave === 1 && allowance.pendingWave2ComplementPerPartner > 0 && (
                <p style={{ color: 'var(--accent-primary)' }} className="font-medium">
                  +{formatCurrency(allowance.pendingWave2ComplementPerPartner)} previsto na Onda 2
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('couple_hub')}
              className="btn-accent min-h-[44px] w-full text-xs"
            >
              Abrir Carteira de Mesada
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Quick Simulator Drawer when opened */}
        {showQuickSimulator && (
          <div className="lg:col-span-12 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#F4F5F7]">
                  Simulador Rápido: Posso Parcelar?
                </h2>
                <p className="text-xs text-[#9CA3AF]">
                  Verifica o impacto sobre a trava de 10%–20% da renda 3M e sobre a mesada.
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
                <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                  Parcelas
                </label>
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

        {/* Bloco 2: Estrutura de Vida <= 60% */}
        <div
          style={{ animationDelay: '300ms' }}
          className="animate-bento-in lg:col-span-12 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p
                className="text-xs font-semibold"
                style={{ color: 'var(--accent-secondary)' }}
              >
                Bloco 2 · Estrutura de Vida (Teto {(structure.capRate * 100).toFixed(0)}%)
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#F4F5F7] tabular-nums">
                  {formatCurrency(structure.actualStructureTotal)}
                </span>
                <span className="text-sm font-medium text-[#9CA3AF] tabular-nums">
                  de {formatCurrency(structure.capAmount)} · {(structure.ratio * 100).toFixed(1)}% da renda
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {structure.savingsBelowCap > 0 && (
                <div className="rounded-xl bg-[#1E2024] border border-[#383D47] px-3.5 py-2 text-xs">
                  <span
                    className="block font-semibold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Economia preservada no caixa
                  </span>
                  <span className="font-bold text-[#F4F5F7] tabular-nums text-sm">
                    {formatCurrency(structure.savingsBelowCap)}
                  </span>
                </div>
              )}

              <button
                type="button"
                aria-expanded={structureExpanded}
                onClick={() => setStructureExpanded((prev) => !prev)}
                className="btn-outline min-h-[44px] px-3.5 text-xs"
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
          </div>

          <div className="space-y-1.5">
            <div className="h-3 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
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
            <p className="text-xs text-[#9CA3AF]">
              60% é teto máximo, nunca meta de gasto — o que não for usado fica livre no caixa comum.
            </p>
          </div>

          {structureExpanded && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
              {subEnvelopes.map((env) => (
                <div
                  key={env.key}
                  className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#F4F5F7]">
                        {env.label}
                      </p>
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
                      className={`h-full rounded-full transition-all duration-700 ease-out ${
                        env.status === 'exceeded'
                          ? 'bg-rose-500'
                          : env.status === 'warning'
                          ? 'bg-amber-400'
                          : ''
                      }`}
                      style={{
                        width: `${Math.min(100, env.ratio)}%`,
                        backgroundColor:
                          env.status === 'ok' ? 'var(--accent-secondary)' : undefined,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* EVOLUÇÃO 6 MESES DO DUPLO LEDGER DE SOBRAS + FECHAMENTO DO CICLO */}
      <section
        style={{ animationDelay: '360ms' }}
        className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-5"
      >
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

        {/* Cycle closing action bar */}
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

      {householdConfig.memberUids.length > 0 && (
        <p className="text-center text-[11px] text-[#9CA3AF]">
          Privacidade Blindada: apenas os saldos e metas compartilhadas aparecem aqui; sua mesada individual permanece visível só para você.
        </p>
      )}
    </div>
  );
};
