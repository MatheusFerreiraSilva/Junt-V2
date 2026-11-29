import React, { useEffect, useMemo, useState } from 'react';
import {
  Stethoscope,
  Plus,
  Calendar,
  Clock,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  Link,
  Edit2,
  Trash2,
  Flame,
  Award,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { MedicalShift } from '../types/finance';
import {
  SECTOR_CONFIG,
  CONTRACT_CONFIG,
  calculateShiftMetrics,
  calculateHourlyYieldRanking,
  projectCashFlowTimeline,
  isPerformedShift,
  getShiftBalance,
} from '../utils/shiftsEngine';
import { formatCurrency, formatMonthYear, getNextMonth, getPreviousMonth } from '../utils/formatters';
import { MedicalShiftModal } from '../components/modals/MedicalShiftModal';
import { ReconcileShiftPaymentModal } from '../components/modals/ReconcileShiftPaymentModal';

export const MedicalShiftsScreen: React.FC = () => {
  const {
    medicalShifts,
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    viewLens = 'couple',
    setViewLens,
    setCurrentMonth,
    totalActiveInstallmentsAmountMonth,
    deleteMedicalShift,
    undoShiftReconciliation,
    monthlyFixedExpensesAvg,
  } = useFinance();

  const myUid = currentUser?.uid || 'local-user';
  const myPartnerRole: 'partner1' | 'partner2' =
    (coupleAccount?.partner2Uid && coupleAccount.partner2Uid === myUid) ||
    (householdConfig.memberUids.length >= 2 && householdConfig.memberUids[1] === myUid)
      ? 'partner2'
      : 'partner1';

  // State synced with global month and global executive lens
  const [partnerFilter, setPartnerFilter] = useState<'both' | 'partner1' | 'partner2'>(() =>
    viewLens === 'individual' ? myPartnerRole : 'both'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'received' | 'overdue'>('all');
  const selectedMonth = state.currentMonth;

  useEffect(() => {
    setPartnerFilter(viewLens === 'individual' ? myPartnerRole : 'both');
  }, [viewLens, myPartnerRole]);

  // Modal states
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<MedicalShift | null>(null);
  const [reconcilingShift, setReconcilingShift] = useState<MedicalShift | null>(null);

  // Partner names
  const p1Name = state?.profile?.partner1Name || 'Parceiro 1';
  const p2Name =
    !state?.profile?.partner2Name || state.profile.partner2Name === 'Aguardando Par...'
      ? 'Parceiro 2'
      : state.profile.partner2Name;

  // Filtered shifts by partner
  const partnerShifts = useMemo(() => {
    const list = medicalShifts || [];
    if (partnerFilter === 'both') return list;
    return list.filter((s) => s.partner === partnerFilter);
  }, [medicalShifts, partnerFilter]);

  // Monthly Metrics based on exact integer-cent allocations
  const monthlyMetrics = useMemo(() => {
    return calculateShiftMetrics(partnerShifts, selectedMonth, partnerFilter, state.shiftIncomeAllocations || []);
  }, [partnerShifts, selectedMonth, partnerFilter, state.shiftIncomeAllocations]);

  // Hourly Yield Ranking
  const hourlyRanking = useMemo(() => {
    return calculateHourlyYieldRanking(partnerShifts);
  }, [partnerShifts]);

  // Proportional share of couple fixed expenses: individual filters do NOT inherit 100% of couple fixed costs
  const coupleIncome = (state.profile?.partner1Income || 0) + (state.profile?.partner2Income || 0);
  const partnerShareRatio =
    partnerFilter === 'partner1'
      ? (coupleIncome > 0 ? (state.profile?.partner1Income || 0) / coupleIncome : 0.5)
      : partnerFilter === 'partner2'
      ? (coupleIncome > 0 ? (state.profile?.partner2Income || 0) / coupleIncome : 0.5)
      : 1.0;

  const totalFixedExpensesAmount = Math.round(
    (monthlyFixedExpensesAvg + (totalActiveInstallmentsAmountMonth || 0)) * partnerShareRatio
  );
  const averageMonthlyIncome = partnerFilter === 'partner1' ? state.profile.partner1Income : partnerFilter === 'partner2' ? state.profile.partner2Income : state.profile.partner1Income + state.profile.partner2Income;
  const includedCareers = partnerFilter === 'partner1' ? [state.profile.partner1Career] : partnerFilter === 'partner2' ? [state.profile.partner2Career] : [state.profile.partner1Career, state.profile.partner2Career];
  const canPlanShifts = includedCareers.every(career => career && ['residencia', 'atuacao'].includes(career.stage));

  // Cash Flow Timeline for next 6 months with allocations and career stages
  const cashFlowTimeline = useMemo(() => {
    return projectCashFlowTimeline(
      partnerShifts,
      totalFixedExpensesAmount,
      averageMonthlyIncome,
      selectedMonth,
      6,
      state.shiftIncomeAllocations || [],
      {
        partnerFilter,
        partner1Career: state.profile?.partner1Career,
        partner2Career: state.profile?.partner2Career,
      }
    );
  }, [partnerShifts, totalFixedExpensesAmount, averageMonthlyIncome, selectedMonth, state.shiftIncomeAllocations, partnerFilter, state.profile?.partner1Career, state.profile?.partner2Career]);

  // Prescription for selected month
  const activeMonthProjection = useMemo(() => {
    return cashFlowTimeline.find((t) => t.monthKey === selectedMonth) || cashFlowTimeline[0];
  }, [cashFlowTimeline, selectedMonth]);

  const recommendations = activeMonthProjection?.recommendation;

  // Filtered shifts for the list view
  const displayShifts = useMemo(() => {
    const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
    return partnerShifts.filter((shift) => {
      const matchesMonth =
        shift.dateWorked.startsWith(selectedMonth) ||
        (shift.estimatedPayDate && shift.estimatedPayDate.startsWith(selectedMonth));

      if (!matchesMonth) return false;

      const isOverdue =
        shift.status === 'overdue' || (shift.status === 'pending' && shift.estimatedPayDate < todayStr);

      if (statusFilter === 'all') return true;
      if (statusFilter === 'received') return shift.status === 'received';
      if (statusFilter === 'overdue') return isOverdue;
      if (statusFilter === 'pending') return shift.status === 'pending' && !isOverdue;
      return true;
    }).sort((a, b) => new Date(b.dateWorked).getTime() - new Date(a.dateWorked).getTime());
  }, [partnerShifts, selectedMonth, statusFilter]);

  // Month navigation helpers (synced globally)
  const handlePrevMonth = () => {
    setCurrentMonth(getPreviousMonth(selectedMonth));
  };

  const handleNextMonth = () => {
    setCurrentMonth(getNextMonth(selectedMonth));
  };

  const formattedMonthLabel = useMemo(() => {
    return formatMonthYear(selectedMonth);
  }, [selectedMonth]);

  const handleEdit = (shift: MedicalShift) => {
    setEditingShift(shift);
    setIsShiftModalOpen(true);
  };

  const handleOpenNewShift = () => {
    setEditingShift(null);
    setIsShiftModalOpen(true);
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#26292E] p-5 sm:p-6 rounded-[28px] border border-[#383D47]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[var(--accent-primary)] text-xs font-semibold">
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Escalas & Plantões Médicos</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F4F5F7] tracking-tight">
            Gestão de Plantões & Caixa
          </h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] max-w-xl">
            Previsão real de recebimento (D+30 a D+90), termômetro R$/hora e prevenção contra meses secos do casal.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            onClick={handleOpenNewShift}
            className="px-4 py-2.5 rounded-2xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] font-semibold text-xs transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Novo Plantão
          </button>
        </div>
      </div>

      {viewLens === 'individual' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#26292E] border border-[#383D47] px-4 py-3 text-xs"
        >
          <div className="flex items-center gap-2 text-[#F4F5F7]">
            <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
            <span>Filtro ativo: Meu Espaço (mostrando apenas seus registros)</span>
          </div>
          <button
            type="button"
            onClick={() => setViewLens?.('couple')}
            className="min-h-[36px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] font-semibold text-[#F4F5F7] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Voltar para Nós (Casal)
          </button>
        </div>
      )}

      {/* Control Bar: Partner Toggle & Month Picker */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#26292E] p-3.5 rounded-2xl border border-[#383D47]">
        {/* Partner Filter */}
        <div className="flex items-center gap-1.5 bg-[#1E2024] border border-[#383D47] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setPartnerFilter('both')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              partnerFilter === 'both'
                ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#4A515E]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            Casal (Todos)
          </button>
          <button
            type="button"
            onClick={() => setPartnerFilter('partner1')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              partnerFilter === 'partner1'
                ? 'bg-[var(--partner-a-color)] text-[#1E2024]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            <span>👨‍⚕️</span> {p1Name}
          </button>
          <button
            type="button"
            onClick={() => setPartnerFilter('partner2')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              partnerFilter === 'partner2'
                ? 'bg-[var(--partner-b-color)] text-[#1E2024]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            <span>👩‍⚕️</span> {p2Name}
          </button>
        </div>

        {/* Month Navigation */}
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="p-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
            title="Mês anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] capitalize min-w-[130px] text-center">
            {formattedMonthLabel}
          </div>
          <button
            type="button"
            onClick={handleNextMonth}
            className="p-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
            title="Próximo mês"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bento Grid Layer 1: Monthly Numbers */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        {/* Hours Worked */}
        <div className="p-4 rounded-[22px] bg-[#26292E] border border-[#383D47] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#9CA3AF]">Horas em Plantão</span>
            <Clock className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-[#F4F5F7] tabular-nums">
              {monthlyMetrics.totalHours}h
            </span>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
              {monthlyMetrics.shiftsCount} plantões neste mês
            </p>
          </div>
        </div>

        {/* Total Expected Gross */}
        <div className="p-4 rounded-[22px] bg-[#26292E] border border-[#383D47] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#9CA3AF]">Produção Bruta</span>
            <DollarSign className="w-4 h-4 text-[var(--accent-secondary)]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-[#F4F5F7] tabular-nums">
              {formatCurrency(monthlyMetrics.totalGross)}
            </span>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
              Média R$ {monthlyMetrics.averageRatePerHour}/h
            </p>
          </div>
        </div>

        {/* Already Received */}
        <div className="p-4 rounded-[22px] bg-[#26292E] border border-[#383D47] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--accent-primary)]">
              Já Recebido
            </span>
            <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-[var(--accent-primary)] tabular-nums">
              {formatCurrency(monthlyMetrics.totalReceived)}
            </span>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5">
              Em conta / Extrato conciliado
            </p>
          </div>
        </div>

        {/* Pending & Overdue */}
        <div className="p-4 rounded-[22px] bg-[#26292E] border border-[#383D47] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300">
              A receber
            </span>
            {monthlyMetrics.totalOverdue > 0 ? (
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            ) : (
              <Clock className="w-4 h-4 text-amber-400" />
            )}
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-amber-300 tabular-nums">
              {formatCurrency(monthlyMetrics.totalPending)}
            </span>
            {monthlyMetrics.totalOverdue > 0 ? (
              <p className="text-[11px] text-rose-400 font-bold mt-0.5 flex items-center gap-1 tabular-nums">
                <span>⚠️</span> {formatCurrency(monthlyMetrics.totalOverdue)} em atraso
              </p>
            ) : (
              <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                Dentro do prazo de faturamento
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Bento Grid Layer 2: Yield Thermometer & Cash Flow Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Hourly Yield Thermometer (5 Cols) */}
        <div className="lg:col-span-5 p-5 rounded-[26px] bg-[#26292E] border border-[#383D47] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-[#F4F5F7]">
                  Termômetro de Rentabilidade
                </h3>
                <p className="text-[11px] text-[#9CA3AF]">Qual plantão vale mais por hora de sono e esforço?</p>
              </div>
            </div>
            <Award className="w-4 h-4 text-amber-400" />
          </div>

          {/* Ranking list */}
          <div className="space-y-2.5">
            {hourlyRanking.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-4 text-center">
                Cadastre seus plantões para visualizar o ranking de R$/hora.
              </p>
            ) : (
              hourlyRanking.map((item, idx) => {
                const isBest = idx === 0;
                const sectorConf = SECTOR_CONFIG[item.sector];
                return (
                  <div
                    key={item.key}
                    className={`p-3 rounded-2xl border transition-all ${
                      isBest
                        ? 'bg-amber-500/10 border-amber-500/35'
                        : 'bg-[#2F333A] border-[#383D47]'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center tabular-nums ${
                          isBest
                            ? 'bg-amber-400 text-[#1E2024] font-extrabold text-xs'
                            : 'bg-[#1E2024] text-[#9CA3AF] font-bold text-xs border border-[#383D47]'
                        }`}>
                          #{idx + 1}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs text-[#F4F5F7]">
                              {item.hospitalName}
                            </span>
                            {isBest && (
                              <span className="text-[10px] text-amber-300 font-semibold">
                                · Mais Rentável
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-[11px] text-[#9CA3AF] tabular-nums">
                            <span>{sectorConf?.emoji}</span>
                            <span>{sectorConf?.label || item.sector}</span>
                            <span>·</span>
                            <span>{item.shiftsCount} plantões</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-black text-sm text-[#F4F5F7] tabular-nums">
                          R$ {item.ratePerHour}/h
                        </div>
                        <span className="text-[10px] text-[#9CA3AF] font-medium tabular-nums">
                          {formatCurrency(item.totalEarned)} total
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Cash Flow Timeline & Dry Month Detector (7 Cols) */}
        <div className="lg:col-span-7 p-5 rounded-[26px] bg-[#26292E] border border-[#383D47] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] flex items-center justify-center">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-[#F4F5F7]">
                  Previsão de Fluxo de Caixa (Próximos 6 Meses)
                </h3>
                <p className="text-[11px] text-[#9CA3AF]">
                  Calculado com os prazos reais de pagamento (CLT D+5, PJ D+30 a D+90)
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-[#9CA3AF] block">Contas Fixas do Casal</span>
              <span className="font-bold text-xs text-rose-400 tabular-nums">
                {formatCurrency(totalFixedExpensesAmount)}/mês
              </span>
            </div>
          </div>

          {/* Timeline Monthly Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {cashFlowTimeline.map((item) => {
              const isSelected = item.monthKey === selectedMonth;
              const isDry = item.recommendation.isDryMonth;
              return (
                <div
                  key={item.monthKey}
                  onClick={() => setCurrentMonth(item.monthKey)}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10'
                      : 'border-[#383D47] bg-[#2F333A] hover:border-[#4A515E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#F4F5F7] capitalize">
                      {item.monthLabel}
                    </span>
                    {isDry ? (
                      <span className="text-[10px] font-bold text-rose-400">
                        Alerta Seco
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-[var(--accent-primary)]">
                        Seguro
                      </span>
                    )}
                  </div>

                  <div className="mt-2 space-y-0.5">
                    <span className="text-[10px] text-[#9CA3AF] block">Entrada Prevista:</span>
                    <span className={`text-sm font-extrabold block tabular-nums ${
                      isDry ? 'text-amber-300' : 'text-[var(--accent-primary)]'
                    }`}>
                      {formatCurrency(item.projectedIncome)}
                    </span>
                    <div className="text-[10px] text-[#9CA3AF] tabular-nums">
                      Cobertura: {(item.coverageRatio * 100).toFixed(0)}% das contas
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {(!canPlanShifts || !recommendations?.averageShiftValue) && (
            <p className="text-xs text-[#9CA3AF] leading-relaxed p-4 rounded-xl bg-[#1E2024] border border-[#383D47]">
              {canPlanShifts
                ? 'Cadastre um plantão realizado para estimar quantidades a partir dos seus próprios valores.'
                : 'Seu planejamento respeita a etapa de cada pessoa. Bolsa e ajuda familiar podem compor o orçamento; plantões não são sugeridos durante a graduação ou preparação.'}
            </p>
          )}
          {/* 3-Tier Recommendation Engine Banner */}
          {recommendations && canPlanShifts && recommendations.averageShiftValue > 0 && (
            <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span className="text-xs font-bold text-[#F4F5F7]">
                    Cenário financeiro de {formattedMonthLabel}
                  </span>
                </div>
                <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                  Valor médio por plantão: <strong className="text-[#F4F5F7]">{formatCurrency(recommendations.averageShiftValue)}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {/* Level 1: Fixed Expenses */}
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[10px] font-bold uppercase text-rose-400 block">
                    1. Blindagem de Contas
                  </span>
                  <p className="font-extrabold text-sm text-[#F4F5F7] mt-1 tabular-nums">
                    {recommendations.shiftsToCoverFixed === 0
                      ? '✅ Contas cobertas'
                      : `+${recommendations.shiftsToCoverFixed} plantões`}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
                    Para comparar com o total de contas fixas ({formatCurrency(totalFixedExpensesAmount)}) informado.
                  </p>
                </div>

                {/* Level 2: Maintain Lifestyle */}
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[10px] font-bold uppercase text-amber-300 block">
                    2. Estilo de Vida
                  </span>
                  <p className="font-extrabold text-sm text-[#F4F5F7] mt-1 tabular-nums">
                    {recommendations.shiftsToMaintainLifestyle === 0
                      ? '✅ Na média mensal'
                      : `+${recommendations.shiftsToMaintainLifestyle} plantões`}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
                    Para manter a média de renda e conforto de vocês ({formatCurrency(averageMonthlyIncome)}).
                  </p>
                </div>

                {/* Level 3: Accelerate Growth */}
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[10px] font-bold uppercase text-[var(--accent-primary)] block">
                    3. Acelerar Sonhos
                  </span>
                  <p className="font-extrabold text-sm text-[#F4F5F7] mt-1 tabular-nums">
                    +{recommendations.shiftsToAccelerateGains} plantões
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                    Cenário opcional com 20% a mais de renda. Não considera sua disponibilidade.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Shifts Feed & Status Filters */}
      <div className="bg-[#26292E] p-5 rounded-[28px] border border-[#383D47] space-y-4">
        {/* Filter Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#383D47]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#F4F5F7] tabular-nums">
              Plantões de {formattedMonthLabel} ({displayShifts.length})
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'pending', label: 'A Receber' },
              { id: 'received', label: 'Recebidos' },
              { id: 'overdue', label: 'Atrasados' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as any)}
                className={`px-3 py-1 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                    : 'bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* List of Shifts */}
        {displayShifts.length === 0 ? (
          <div className="text-center py-10 space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] flex items-center justify-center">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#F4F5F7]">
                Nenhum plantão encontrado com estes filtros
              </p>
              <p className="text-xs text-[#9CA3AF] max-w-sm mx-auto mt-0.5">
                Clique em &ldquo;+ Novo Plantão&rdquo; para registrar uma nova escala ou navegue pelos outros meses.
              </p>
            </div>
            <button
              onClick={handleOpenNewShift}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] font-semibold text-xs hover:brightness-105 transition-all cursor-pointer"
            >
              + Adicionar Plantão
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {displayShifts.map((shift) => {
              const contract = CONTRACT_CONFIG[shift.contractType];
              const sectorConf = SECTOR_CONFIG[shift.sector];
              const balance = getShiftBalance(shift, state.shiftIncomeAllocations || []);
              const receivedAmount = balance.receivedAmount;
              const outstandingAmount = balance.pendingAmount;
              const overallocatedAmount = balance.overallocatedAmount;
              const isReceived = balance.isFullyPaid;
              const allocatedCents = (state.shiftIncomeAllocations || []).reduce((sum, ledger) => sum + (ledger.allocations[shift.id] || 0), 0);
              const executionLabel = ({ scheduled: 'Agendado', performed: 'Realizado', cancelled: 'Cancelado', replaced: 'Substituído' })[shift.executionStatus || (isPerformedShift(shift) ? 'performed' : 'scheduled')];
              const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
              const isOverdue =
                shift.status === 'overdue' || (shift.status === 'pending' && shift.estimatedPayDate < todayStr);
              const hourly = shift.durationHours > 0 ? shift.grossAmount / shift.durationHours : 0;

              return (
                <div
                  key={shift.id}
                  className={`p-4 rounded-[22px] border transition-all flex flex-col justify-between space-y-3 ${
                    isReceived
                      ? 'bg-[#2F333A] border-[var(--accent-primary)]/40'
                      : isOverdue
                      ? 'bg-[#2F333A] border-rose-500/40'
                      : 'bg-[#2F333A] border-[#383D47] hover:border-[#4A515E]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-2xl flex items-center justify-center text-lg shrink-0 ${
                        isReceived
                          ? 'bg-[var(--accent-primary)]/15'
                          : isOverdue
                          ? 'bg-rose-500/15'
                          : 'bg-[var(--accent-secondary)]/15'
                      }`}>
                        {sectorConf?.emoji || '🩺'}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-[#9CA3AF]">
                          <span className="font-bold text-[#F4F5F7]">
                            {shift.partner === 'partner1' ? `👨‍⚕️ ${p1Name}` : `👩‍⚕️ ${p2Name}`}
                          </span>
                          <span>·</span>
                          <span className="font-semibold tabular-nums">{shift.durationHours}h</span>
                          {shift.startTime && shift.endTime && (
                            <>
                              <span>·</span>
                              <span className="text-[var(--accent-secondary)] font-medium tabular-nums">
                                {shift.startTime}–{shift.endTime}{shift.endTime <= shift.startTime ? ' 🌙' : ''}
                              </span>
                            </>
                          )}
                          {Boolean(shift.commuteMinutes) && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums">🚗 {shift.commuteMinutes}m</span>
                            </>
                          )}
                        </div>
                        <h4 className="font-bold text-sm text-[#F4F5F7] mt-0.5">
                          {shift.hospitalName}
                        </h4>
                        <p className="text-[11px] text-[#9CA3AF]">
                          {shift.title} · {contract?.short} · {executionLabel}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-sm font-black text-[#F4F5F7] block tabular-nums">
                        {formatCurrency(balance.expectedAmount)}
                      </span>
                      <span className="text-[10px] text-[#9CA3AF] font-medium tabular-nums">
                        R$ {hourly.toFixed(0)}/h
                      </span>
                    </div>
                  </div>

                  {/* Dates & Payment Details */}
                  <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47] text-xs flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-[#9CA3AF] block">{isPerformedShift(shift) ? 'Realizado em:' : 'Data do trabalho:'}</span>
                      <span className="font-semibold text-[#F4F5F7] tabular-nums">
                        {new Date(shift.dateWorked + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-[#9CA3AF] block">
                        {isReceived ? 'Recebido em:' : 'Previsão de Crédito:'}
                      </span>
                      <span className={`font-bold tabular-nums ${
                        isReceived
                          ? 'text-[var(--accent-primary)]'
                          : isOverdue
                          ? 'text-rose-400'
                          : 'text-amber-300'
                      }`}>
                        {isReceived && shift.actualPayDate
                          ? new Date(shift.actualPayDate + 'T12:00:00').toLocaleDateString('pt-BR')
                          : new Date(shift.estimatedPayDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-[#26292E] border border-[var(--accent-primary)]/25">
                      <span className="block text-[10px] text-[#9CA3AF]">Recebido e alocado</span>
                      <strong className="text-[var(--accent-primary)] tabular-nums">{formatCurrency(receivedAmount)}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-[#26292E] border border-amber-500/25">
                      <span className="block text-[10px] text-[#9CA3AF]">Saldo a receber</span>
                      <strong className="text-amber-300 tabular-nums">{formatCurrency(outstandingAmount)}</strong>
                    </div>
                  </div>
                  {overallocatedAmount > 0 && (
                    <div className="p-2 rounded-lg bg-[var(--accent-secondary)]/10 border border-[var(--accent-secondary)]/30 text-[11px] text-[#F4F5F7] tabular-nums">
                      <span>Diferença alocada a maior: </span>
                      <strong className="text-[var(--accent-secondary)]">+{formatCurrency(overallocatedAmount)}</strong>
                    </div>
                  )}
                  {allocatedCents > 0 && (
                    <button
                      type="button"
                      className="text-xs text-[#9CA3AF] hover:text-[#F4F5F7] underline underline-offset-4 text-left cursor-pointer"
                      onClick={() => undoShiftReconciliation(shift.id)}
                    >
                      Desfazer vínculo com recebimentos
                    </button>
                  )}
                  {/* Open Finance badge if linked */}
                  {shift.linkedIncomeId && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-primary)] bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/25 px-2.5 py-1 rounded-lg">
                      <Link className="w-3.5 h-3.5" />
                      Reconciliado com extrato Open Finance
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between pt-2 border-t border-[#383D47]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEdit(shift)}
                        className="p-1.5 rounded-lg hover:bg-[#26292E] text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
                        title="Editar plantão"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMedicalShift(shift.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-500/15 text-[#9CA3AF] hover:text-rose-400 cursor-pointer"
                        title="Excluir plantão"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {!isReceived && isPerformedShift(shift) ? (
                      <button
                        type="button"
                        onClick={() => setReconcilingShift(shift)}
                        className="px-3 py-1.5 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] font-semibold text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Dar Baixa / Extrato
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-[var(--accent-primary)] flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {isReceived ? 'Recebido' : 'Aguardando realização'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      <MedicalShiftModal key={(editingShift?.id || 'new') + String(isShiftModalOpen)}
        isOpen={isShiftModalOpen}
        onClose={() => {
          setIsShiftModalOpen(false);
          setEditingShift(null);
        }}
        shiftToEdit={editingShift}
      />

      <ReconcileShiftPaymentModal key={reconcilingShift?.id || 'closed'}
        isOpen={!!reconcilingShift}
        onClose={() => setReconcilingShift(null)}
        shift={reconcilingShift}
      />
    </div>
  );
};
