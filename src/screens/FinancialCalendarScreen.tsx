import React, { useState, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Repeat,
  CheckCircle2,
  Clock,
  DollarSign,
  X,
  Check,
  RotateCcw,
  Activity,
  ShieldAlert,
} from 'lucide-react';
import { useFinance, CATEGORIES_BASE } from '../context/FinanceContext';
import { CategoryKey, PaidBy } from '../types/finance';
import { formatCurrency, formatMonthYear, getNextMonth, getPreviousMonth } from '../utils/formatters';
import {
  calculateCalendarEngine,
  CalendarObligation,
  clampDayToMonth,
  getDaysInMonth,
} from '../utils/calendarEngine';

import { FixedBillsPanelModal } from '../components/modals/FixedBillsPanelModal';

interface FinancialCalendarScreenProps {
  onOpenExpenseModal: (categoryKey?: CategoryKey, date?: string) => void;
  onOpenIncomeModal: (date?: string) => void;
  onOpenInstallmentModal: () => void;
}

export const FinancialCalendarScreen: React.FC<FinancialCalendarScreenProps> = ({
  onOpenExpenseModal,
  onOpenIncomeModal,
}) => {
  const {
    state,
    viewMode,
    addExpense,
    addSubscription,
    payFixedBill,
    unpayFixedBill,
    triggerCelebration,
    householdConfig,
    v23Preferences,
    waterfallResult,
    v23MedicalShifts,
  } = useFinance();

  const [isFixedPanelOpen, setIsFixedPanelOpen] = useState(false);

  // Current today string in YYYY-MM-DD
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const todayMonthStr = useMemo(() => todayStr.slice(0, 7), [todayStr]);

  // Selected Month (YYYY-MM) is strictly local to the Calendar screen and does NOT change global state
  const [activeMonth, setActiveMonth] = useState<string>(() => state.currentMonth || todayMonthStr);
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    todayStr.startsWith(activeMonth) ? todayStr : `${activeMonth}-01`
  );

  // Agenda view period: Next 7 days vs Next 30 days
  const [agendaPeriod, setAgendaPeriod] = useState<7 | 30>(7);

  // Local interactive simulation: postponed obligations due date overrides
  const [postponedObligations, setPostponedObligations] = useState<Record<string, string>>({});
  const [postponeModalItem, setPostponeModalItem] = useState<CalendarObligation | null>(null);
  const [postponeTargetDay, setPostponeTargetDay] = useState<number>(20);

  // Modal for adding a new recurring bill / subscription
  const [isAddBillOpen, setIsAddBillOpen] = useState(false);
  const [newBillTitle, setNewBillTitle] = useState('');
  const [newBillAmount, setNewBillAmount] = useState('');
  const [newBillCategory, setNewBillCategory] = useState<CategoryKey>('moradia');
  const [newBillDay, setNewBillDay] = useState<number>(10);
  const [newBillType, setNewBillType] = useState<'fixo' | 'assinatura'>('fixo');
  const [newBillPayer, setNewBillPayer] = useState<PaidBy>('both');

  // Compute canonical calendar results using the deterministic engine
  const calendarData = useMemo(() => {
    const wave2Complement = Math.max(
      0,
      (waterfallResult.allowance.fullMonthlyAllocationPerPartner || 0) - householdConfig.allowanceFloor
    );
    return calculateCalendarEngine(state, activeMonth, viewMode, {
      todayDateStr: todayStr,
      postponedObligations,
      includeAllowanceWaves: true,
      cycleStartDay: householdConfig.cycleStartDay,
      wave2Day: v23Preferences.wave2Day,
      allowanceFloor: householdConfig.allowanceFloor,
      wave2ComplementPerPartner: wave2Complement,
    });
  }, [
    state,
    activeMonth,
    viewMode,
    todayStr,
    postponedObligations,
    householdConfig.cycleStartDay,
    householdConfig.allowanceFloor,
    v23Preferences.wave2Day,
    waterfallResult.allowance.fullMonthlyAllocationPerPartner,
  ]);

  const { daysGrid, monthTotals, concentrationAlerts, agenda7Days, agenda30Days } = calendarData;
  const currentAgenda = agendaPeriod === 7 ? agenda7Days : agenda30Days;

  // Selected Day Details
  const selectedDayData = useMemo(() => {
    return daysGrid.find(d => d.dateStr === selectedDate) || null;
  }, [daysGrid, selectedDate]);

  // Navigation handlers (preserves local separation from global form competencies)
  const handlePrevMonth = () => {
    const prev = getPreviousMonth(activeMonth);
    setActiveMonth(prev);
    setSelectedDate(`${prev}-01`);
  };

  const handleNextMonth = () => {
    const next = getNextMonth(activeMonth);
    setActiveMonth(next);
    setSelectedDate(`${next}-01`);
  };

  const handleJumpToToday = () => {
    setActiveMonth(todayMonthStr);
    setSelectedDate(todayStr);
  };

  // Formatter for day full title
  const formattedSelectedDate = useMemo(() => {
    if (!selectedDate) return '';
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const weekdays = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
    const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    return `${weekdays[dateObj.getDay()]}, ${d} de ${months[m - 1]} de ${y}`;
  }, [selectedDate]);

  // Handler to pay an obligation canonically
  const handlePayObligation = (obligation: CalendarObligation) => {
    if (obligation.type === 'fixed_bill') {
      payFixedBill(obligation.sourceId, activeMonth);
      triggerCelebration();
    } else if (obligation.type === 'subscription') {
      addExpense({
        description: `[Assinatura] ${obligation.title}`,
        amount: obligation.originalAmount,
        category: obligation.category,
        date: selectedDate,
        paidBy: obligation.payer,
        notes: `Assinatura paga via Calendário (${obligation.sourceId})`,
        fundingSource: 'month_budget',
      });
      triggerCelebration();
    }
  };

  // Handler to unpay an obligation canonically
  const handleUnpayObligation = (obligation: CalendarObligation) => {
    if (obligation.type === 'fixed_bill') {
      unpayFixedBill(obligation.sourceId, activeMonth);
    }
  };

  // Postponement simulation handlers
  const handleConfirmPostpone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postponeModalItem) return;

    const [y, m] = activeMonth.split('-').map(Number);
    const safeDay = clampDayToMonth(y, m, postponeTargetDay);
    const newDueDate = `${activeMonth}-${String(safeDay).padStart(2, '0')}`;

    setPostponedObligations(prev => ({
      ...prev,
      [postponeModalItem.id]: newDueDate,
    }));

    setPostponeModalItem(null);
  };

  const handleRestoreOriginalDate = (obligationId: string) => {
    setPostponedObligations(prev => {
      const next = { ...prev };
      delete next[obligationId];
      return next;
    });
  };

  // Handler to create a new recurring fixed bill or subscription
  const handleCreateBill = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(newBillAmount.replace(',', '.'));
    if (!newBillTitle.trim() || !val || val <= 0) return;

    addSubscription({
      merchant: newBillTitle.trim(),
      amount: val,
      category: newBillCategory,
      frequency: 'mensal',
      dueDay: newBillDay,
      lastDate: `${activeMonth}-${newBillDay.toString().padStart(2, '0')}`,
      status: 'active',
      payer: newBillPayer,
      notes: newBillType === 'fixo' ? 'Gasto Fixo Mensal' : 'Assinatura Recorrente',
    });

    setIsAddBillOpen(false);
    setNewBillTitle('');
    setNewBillAmount('');
  };

  const careerMilestones = (['partner1', 'partner2'] as const).flatMap(partner => {
    if (viewMode !== 'couple' && viewMode !== partner) return [];
    const career = state.profile[partner === 'partner1' ? 'partner1Career' : 'partner2Career'];
    const name = state.profile[partner === 'partner1' ? 'partner1Name' : 'partner2Name'];
    return [
      { date: career?.graduationDate, label: 'Formatura prevista', name },
      { date: career?.residencyStartDate, label: 'Início previsto da residência', name },
    ].filter(item => item.date?.startsWith(activeMonth));
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-12 text-[#F4F5F7]">
      {/* ========================================================================= */}
      {/* TOP HEADER: TITLE, MONTH CONTROLS, VIEW MODE INDICATOR                    */}
      {/* ========================================================================= */}
      <div className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <span className="p-2 rounded-xl bg-[#2F333A] text-[var(--accent-primary)] border border-[#383D47] inline-flex">
              <CalendarIcon className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-[#F4F5F7] tracking-tight font-display">
              Calendário Financeiro
            </h1>
            <span className="text-[11px] font-bold text-[var(--accent-primary)]">
              · Agenda Integrada
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#9CA3AF]">
            Acompanhe compromissos reais, parcelas ativas e históricas, plantões e vencimentos dia a dia.
          </p>
        </div>

        {/* Month Selector Controls */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 flex-wrap">
          <button
            onClick={() => setIsFixedPanelOpen(true)}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-[#2F333A] hover:border-[#4A515E] text-[#F4F5F7] border border-[#383D47] transition-all cursor-pointer flex items-center gap-1.5"
          >
            <span>📌 Fixos do Mês</span>
          </button>

          <button
            onClick={handleJumpToToday}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-[#2F333A] hover:border-[#4A515E] border border-[#383D47] text-[#F4F5F7] transition-colors cursor-pointer"
            title="Ir para o mês e dia atual"
          >
            Hoje
          </button>

          <div className="flex items-center bg-[#1E2024] rounded-2xl p-1 border border-[#383D47]">
            <button
              onClick={handlePrevMonth}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] transition-colors cursor-pointer"
              title="Mês anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-3 text-xs sm:text-sm font-bold text-[#F4F5F7] min-w-[130px] text-center select-none tabular-nums">
              {formatMonthYear(activeMonth)}
            </span>

            <button
              onClick={handleNextMonth}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] transition-colors cursor-pointer"
              title="Próximo mês"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => setIsAddBillOpen(true)}
            className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold transition-all cursor-pointer active:scale-95 whitespace-nowrap"
            title="Adicionar nova conta fixa ou assinatura recorrente"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nova Conta Fixa</span>
            <span className="sm:hidden">Conta</span>
          </button>
        </div>
      </div>

      {/* Marcos da formação */}
      {careerMilestones.length > 0 && (
        <section className="bg-[#26292E] border border-[#383D47] rounded-3xl p-5">
          <h2 className="text-sm font-semibold text-[#F4F5F7]">Marcos da formação neste mês</h2>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            {careerMilestones.map((item, index) => (
              <div key={index} className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35">
                <p className="font-semibold text-sm text-[#F4F5F7]">{item.label}</p>
                <p className="text-xs text-[#9CA3AF] mt-1 tabular-nums">{item.name} · {item.date && new Date(item.date + 'T12:00:00').toLocaleDateString('pt-BR')}</p>
                <p className="text-[11px] text-[#9CA3AF] mt-2">Previsão informada por vocês. Nenhuma receita é antecipada.</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ========================================================================= */}
      {/* MONTH SUMMARY METRIC STRIP + ONDAS & PLANTÕES v2.3                         */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Receitas */}
        <div className="bg-[#26292E] rounded-2xl p-3.5 sm:p-4 border border-[#383D47]">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF] mb-1">
            <span className="font-semibold">Receitas do Mês</span>
            <ArrowUpRight className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div className="text-base sm:text-lg font-black text-[var(--accent-primary)] tabular-nums">
            {formatCurrency(monthTotals.income)}
          </div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">Entradas confirmadas</div>
        </div>

        {/* Gastos Realizados */}
        <div className="bg-[#26292E] rounded-2xl p-3.5 sm:p-4 border border-[#383D47]">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF] mb-1">
            <span className="font-semibold">Gastos Realizados</span>
            <ArrowDownRight className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-base sm:text-lg font-black text-rose-400 tabular-nums">
            {formatCurrency(monthTotals.expense)}
          </div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">Despesas pagas no mês</div>
        </div>

        {/* Saldo Líquido do Mês */}
        <div className="bg-[#26292E] rounded-2xl p-3.5 sm:p-4 border border-[#383D47]">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF] mb-1">
            <span className="font-semibold">Saldo Operacional</span>
            <DollarSign className={`w-4 h-4 ${monthTotals.balance >= 0 ? 'text-[var(--accent-primary)]' : 'text-rose-400'}`} />
          </div>
          <div className={`text-base sm:text-lg font-black tabular-nums ${monthTotals.balance >= 0 ? 'text-[var(--accent-primary)]' : 'text-rose-400'}`}>
            {formatCurrency(monthTotals.balance)}
          </div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">Entradas menos saídas</div>
        </div>

        {/* Compromissos Pendentes */}
        <div className="bg-[#26292E] rounded-2xl p-3.5 sm:p-4 border border-[#383D47]">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF] mb-1">
            <span className="font-semibold">A Pagar no Mês</span>
            <Repeat className="w-4 h-4 text-[var(--accent-secondary)]" />
          </div>
          <div className="text-base sm:text-lg font-black text-[var(--accent-secondary)] tabular-nums">
            {formatCurrency(monthTotals.commitmentsPending)}
          </div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">Essenciais, canceláveis e parcelas</div>
        </div>

        {/* Compromissos Já Quitados */}
        <div className="bg-[#26292E] rounded-2xl p-3.5 sm:p-4 border border-[#383D47] col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF] mb-1">
            <span className="font-semibold">Quitados do Mês</span>
            <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div className="text-base sm:text-lg font-black text-[var(--accent-primary)] tabular-nums">
            {formatCurrency(monthTotals.commitmentsPaid)}
          </div>
          <div className="text-[10px] text-[#9CA3AF] mt-0.5">Baixados no extrato</div>
        </div>
      </div>

      {/* Ondas da Mesada & Plantões (Competência vs Caixa) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-[#26292E] border border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-bold text-[var(--accent-secondary)] block">
              Ondas da Mesada Híbrida neste ciclo
            </span>
            <span className="text-[11px] text-[#9CA3AF] tabular-nums">
              Onda 1 (dia {householdConfig.cycleStartDay}): {formatCurrency(householdConfig.allowanceFloor)}/par ·
              Onda 2 (dia {v23Preferences.wave2Day}): libera complemento restante
            </span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-[#26292E] border border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-bold text-[var(--accent-primary)] block">
              Plantões: Competência vs Caixa
            </span>
            <span className="text-[11px] text-[#9CA3AF] tabular-nums">
              Agendados: {v23MedicalShifts.filter(s => s.status === 'scheduled').length} · A Receber:{' '}
              {v23MedicalShifts.filter(s => s.status === 'pending_payment').length} · Pagos:{' '}
              {v23MedicalShifts.filter(s => s.status === 'paid').length}
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ALERTA DE CONCENTRAÇÃO DE VENCIMENTOS                                     */}
      {/* ========================================================================= */}
      {concentrationAlerts.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-start gap-3 animate-in fade-in">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs">
            <strong className="text-amber-300 font-bold block">
              Alerta de Concentração de Vencimentos
            </strong>
            <p className="text-[#F4F5F7]/90 mt-0.5">
              {concentrationAlerts[0].message}. Vocês podem simular o adiamento de uma conta para aliviar o fluxo de caixa nos dias de maior pico.
            </p>
          </div>
          <button
            onClick={() => setSelectedDate(concentrationAlerts[0].dateStr)}
            className="px-3 py-1.5 rounded-xl bg-amber-500 text-[#1E2024] font-semibold text-xs shrink-0 cursor-pointer hover:brightness-105 tabular-nums"
          >
            Ver Dia {concentrationAlerts[0].dayNum}
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* UPCOMING AGENDA: PRÓXIMOS 7 OU 30 DIAS COM CAIXA INFORMADO               */}
      {/* ========================================================================= */}
      <div className="bg-[#26292E] border border-[#383D47] rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Clock className="w-4 h-4 text-[var(--accent-secondary)]" />
            <h3 className="text-xs sm:text-sm font-bold text-[#F4F5F7]">
              Agenda de Compromissos Futuros
            </h3>
            {/* Period switcher */}
            <div className="flex items-center bg-[#1E2024] rounded-xl p-0.5 border border-[#383D47] ml-1">
              <button
                type="button"
                onClick={() => setAgendaPeriod(7)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                  agendaPeriod === 7
                    ? 'bg-[var(--accent-secondary)] text-[#1E2024]'
                    : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                Próximos 7 dias
              </button>
              <button
                type="button"
                onClick={() => setAgendaPeriod(30)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                  agendaPeriod === 30
                    ? 'bg-[var(--accent-secondary)] text-[#1E2024]'
                    : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                Próximos 30 dias
              </button>
            </div>
          </div>

          {/* Cash reconciliation coverage badge */}
          {currentAgenda.hasCashReconciliation ? (
            <div className="text-[11px] font-bold flex items-center gap-2 tabular-nums">
              <span className="text-[#9CA3AF]">Caixa Livre: {formatCurrency(currentAgenda.availableCash)}</span>
              {currentAgenda.isCashSufficient ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-[var(--accent-primary)] border border-emerald-500/40">
                  Cobertura 100%
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/40">
                  Falta {formatCurrency(currentAgenda.cashDeficit)}
                </span>
              )}
            </div>
          ) : (
            <span className="text-[10px] text-[#9CA3AF]">
              Conectem contas bancárias para validar cobertura de caixa
            </span>
          )}
        </div>

        {currentAgenda.obligations.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {currentAgenda.obligations.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelectedDate(item.dueDate)}
                className="bg-[#2F333A] p-3 rounded-2xl border border-[#383D47] flex items-center justify-between gap-2 cursor-pointer hover:border-[#4A515E] transition-all text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#F4F5F7] truncate">
                    {item.title}
                  </div>
                  <div className="text-[10px] text-[#9CA3AF] flex items-center gap-1.5 mt-0.5 tabular-nums">
                    <span>Dia {item.dueDate.slice(-2)}</span>
                    <span>·</span>
                    <span className={item.status === 'vencido' ? 'text-rose-400 font-bold' : item.status === 'pago' ? 'text-[var(--accent-primary)] font-bold' : 'text-[var(--accent-secondary)] font-bold'}>
                      {item.status === 'pago' ? 'Pago' : item.status === 'vencido' ? 'Vencido' : 'Previsto'}
                    </span>
                    {item.isSimulatedPostponed && (
                      <span className="text-[9px] font-bold text-amber-300 bg-amber-500/20 px-1 py-0.2 rounded">
                        Simulado
                      </span>
                    )}
                  </div>
                </div>

                <div className="font-black text-[#F4F5F7] shrink-0 tabular-nums">
                  {formatCurrency(item.amount)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#9CA3AF] py-2">
            Nenhum compromisso agendado para os próximos {agendaPeriod} dias.
          </p>
        )}
      </div>

      {/* ========================================================================= */}
      {/* COLOR HEATMAP LEGEND                                                      */}
      {/* ========================================================================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF] bg-[#26292E] p-3 rounded-2xl border border-[#383D47]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-[#F4F5F7]">Cores dos Dias:</span>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-emerald-500/25 border border-emerald-400" />
            <span>Saldo Positivo</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-rose-500/25 border border-rose-400" />
            <span>Gasto Alto</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-amber-500/25 border border-amber-400" />
            <span>Gasto Moderado</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-[#F4F5F7]">Marcadores:</span>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Receita</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-400" />
            <span>Gasto</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[var(--accent-secondary)]" />
            <span>Conta/Assinatura</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>Parcela</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            <span>Plantão</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MAIN TWO-COLUMN VIEW: CALENDAR GRID + DAY DETAILS PANEL                   */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Calendar Month Grid (7 cols) */}
        <div className="lg:col-span-7 xl:col-span-8 bg-[#26292E] rounded-3xl p-4 sm:p-6 border border-[#383D47]">
          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2 text-center text-xs font-bold text-[#9CA3AF] select-none">
            <span>Dom</span>
            <span>Seg</span>
            <span>Ter</span>
            <span>Qua</span>
            <span>Qui</span>
            <span>Sex</span>
            <span>Sáb</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {daysGrid.map((day, idx) => {
              const isSelected = day.dateStr === selectedDate;

              let dayBgClass = 'bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] hover:border-[#4A515E]';

              if (day.isCurrentMonth) {
                if (day.totalIncome > 0 && day.totalExpense === 0) {
                  dayBgClass = 'bg-emerald-500/20 border border-emerald-500/60 text-emerald-200 font-bold';
                } else if (day.totalIncome > day.totalExpense) {
                  dayBgClass = 'bg-emerald-500/15 border border-emerald-500/45 text-emerald-200 font-bold';
                } else if (day.totalExpense > 0 && day.totalIncome === 0) {
                  if (day.totalExpense >= 500) {
                    dayBgClass = 'bg-rose-500/20 border border-rose-500/60 text-rose-200 font-bold';
                  } else if (day.totalExpense >= 150) {
                    dayBgClass = 'bg-rose-500/15 border border-rose-500/45 text-rose-200 font-bold';
                  } else {
                    dayBgClass = 'bg-amber-500/15 border border-amber-500/45 text-amber-200 font-bold';
                  }
                } else if (day.totalExpense > 0 && day.totalIncome > 0) {
                  if (day.net < 0) {
                    dayBgClass = 'bg-rose-500/15 border border-rose-500/45 text-rose-200 font-bold';
                  } else {
                    dayBgClass = 'bg-emerald-500/15 border border-emerald-500/45 text-emerald-200 font-bold';
                  }
                } else if (day.totalCommitments > 0) {
                  dayBgClass = 'bg-[var(--accent-secondary)]/15 border border-[var(--accent-secondary)]/50 text-[#F4F5F7] font-bold';
                } else {
                  dayBgClass = 'bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] hover:border-[#4A515E]';
                }
              } else {
                dayBgClass = 'opacity-30 bg-[#1E2024] border border-dashed border-[#383D47] text-[#6B7280] cursor-default pointer-events-none';
              }

              return (
                <button
                  key={`${day.dateStr}-${idx}`}
                  onClick={() => day.isCurrentMonth && setSelectedDate(day.dateStr)}
                  disabled={!day.isCurrentMonth}
                  className={`relative min-h-[62px] sm:min-h-[82px] p-1.5 sm:p-2.5 rounded-2xl border transition-all text-left flex flex-col justify-between select-none cursor-pointer group ${dayBgClass} ${
                    isSelected
                      ? 'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[#26292E] shadow-lg scale-[1.03] z-10 border-[var(--accent-primary)]'
                      : 'hover:scale-[1.01]'
                  } ${day.isToday ? 'border-2 border-[var(--accent-primary)]' : ''}`}
                >
                  {/* Top line: Day number + "Hoje" tag */}
                  <div className="flex items-center justify-between w-full">
                    <span className={`text-xs sm:text-sm font-black tabular-nums ${day.isToday ? 'text-[var(--accent-primary)]' : 'text-[#F4F5F7]'}`}>
                      {day.dayNum}
                    </span>
                    {day.isToday && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.2 rounded-md bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/40">
                        Hoje
                      </span>
                    )}
                  </div>

                  {/* Middle preview */}
                  {day.isCurrentMonth && (
                    <div className="hidden sm:block text-[11px] leading-tight font-bold truncate my-1 tabular-nums">
                      {day.totalIncome > 0 && (
                        <div className="text-[var(--accent-primary)] truncate">
                          +{formatCurrency(day.totalIncome, false)}
                        </div>
                      )}
                      {day.totalExpense > 0 && (
                        <div className="text-rose-300 truncate">
                          -{formatCurrency(day.totalExpense, false)}
                        </div>
                      )}
                      {day.totalExpense === 0 && day.totalIncome === 0 && day.totalCommitments > 0 && (
                        <div className="text-[var(--accent-secondary)] truncate">
                          {formatCurrency(day.totalCommitments, false)}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Bottom indicator dots */}
                  <div className="flex items-center gap-1.5 flex-wrap mt-auto">
                    {day.incomes.length > 0 && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400" title="Receita" />
                    )}
                    {day.expenses.length > 0 && (
                      <span className="w-2 h-2 rounded-full bg-rose-400" title="Gasto Realizado" />
                    )}
                    {day.obligations.some(o => o.type === 'fixed_bill' || o.type === 'subscription') && (
                      <span className="w-2 h-2 rounded-full bg-[var(--accent-secondary)]" title="Conta ou Assinatura" />
                    )}
                    {day.obligations.some(o => o.type === 'installment') && (
                      <span className="w-2 h-2 rounded-full bg-amber-400" title="Parcela de Cartão" />
                    )}
                    {day.medicalShiftsWorked.length > 0 && (
                      <span className="w-2 h-2 rounded-full bg-sky-400" title="Plantão Médico Trabalhado" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Interactive Day Details Panel */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          <div className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-5">
            {/* Header of Day */}
            <div className="border-b border-[#383D47] pb-3">
              <div className="text-xs font-bold text-[#9CA3AF] uppercase tracking-wider mb-0.5">
                Detalhes do Dia
              </div>
              <h2 className="text-base sm:text-lg font-bold text-[#F4F5F7] capitalize">
                {formattedSelectedDate}
              </h2>
            </div>

            {/* Daily Balance Ribbon */}
            {selectedDayData && (
              <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] text-center">
                <div>
                  <div className="text-[10px] text-[#9CA3AF] font-semibold">Ganhei</div>
                  <div className="text-xs sm:text-sm font-black text-[var(--accent-primary)] truncate tabular-nums">
                    +{formatCurrency(selectedDayData.totalIncome)}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-[#9CA3AF] font-semibold">Gastei</div>
                  <div className="text-xs sm:text-sm font-black text-rose-400 truncate tabular-nums">
                    -{formatCurrency(selectedDayData.totalExpense)}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-[#9CA3AF] font-semibold">Saldo</div>
                  <div className={`text-xs sm:text-sm font-black truncate tabular-nums ${selectedDayData.net >= 0 ? 'text-[var(--accent-primary)]' : 'text-rose-400'}`}>
                    {formatCurrency(selectedDayData.net)}
                  </div>
                </div>
              </div>
            )}

            {/* Action Bar for this Day: Transfere a data selecionada para os formulários */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => onOpenExpenseModal(undefined, selectedDate)}
                className="flex-1 bg-[var(--accent-secondary)] hover:brightness-110 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold text-[#1E2024] cursor-pointer active:scale-95 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Gastei Neste Dia</span>
              </button>

              <button
                onClick={() => onOpenIncomeModal(selectedDate)}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] cursor-pointer active:scale-95 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Receita Neste Dia</span>
              </button>
            </div>

            {/* Ledger Breakdown for the Day */}
            <div className="space-y-4 pt-1 max-h-[500px] overflow-y-auto pr-1">
              {/* 1. Receitas do Dia */}
              {selectedDayData && selectedDayData.incomes.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-primary)]">
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>Receitas Recebidas ({selectedDayData.incomes.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {selectedDayData.incomes.map(({ item, apportionedAmount }) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold text-[#F4F5F7] truncate">
                            {item.description}
                          </div>
                          <div className="text-[10px] text-[#9CA3AF]">
                            {item.recipient === 'partner1'
                              ? state.profile.partner1Name
                              : item.recipient === 'partner2'
                              ? state.profile.partner2Name
                              : 'Conta do Casal'}
                          </div>
                        </div>
                        <div className="font-black text-[var(--accent-primary)] shrink-0 tabular-nums">
                          +{formatCurrency(apportionedAmount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. Gastos Realizados */}
              {selectedDayData && selectedDayData.expenses.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-400">
                    <ArrowDownRight className="w-3.5 h-3.5" />
                    <span>Gastos Realizados ({selectedDayData.expenses.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {selectedDayData.expenses.map(({ item, apportionedAmount }) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 pr-2">
                          <span className="text-base shrink-0">
                            {CATEGORIES_BASE[item.category]?.emoji || '💸'}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-[#F4F5F7] truncate">
                              {item.description}
                            </div>
                            <div className="text-[10px] text-[#9CA3AF] flex items-center gap-1">
                              <span>{CATEGORIES_BASE[item.category]?.name || 'Gasto'}</span>
                              <span>·</span>
                              <span>
                                {item.paidBy === 'partner1'
                                  ? state.profile.partner1Name
                                  : item.paidBy === 'partner2'
                                  ? state.profile.partner2Name
                                  : 'Casal'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="font-black text-rose-400 shrink-0 tabular-nums">
                          -{formatCurrency(apportionedAmount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Plantões Médicos Trabalhados neste Dia */}
              {selectedDayData && selectedDayData.medicalShiftsWorked.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400">
                    <Activity className="w-3.5 h-3.5" />
                    <span>Plantão Realizado ({selectedDayData.medicalShiftsWorked.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {selectedDayData.medicalShiftsWorked.map(shift => (
                      <div
                        key={shift.id}
                        className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/35 flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold text-[#F4F5F7] truncate">
                            {shift.title} · {shift.hospitalName}
                          </div>
                          <div className="text-[10px] text-sky-300 tabular-nums">
                            {shift.durationHours}h · {shift.partner === 'partner1' ? state.profile.partner1Name : state.profile.partner2Name}
                          </div>
                        </div>
                        <span className="font-black text-sky-300 shrink-0 tabular-nums">
                          {formatCurrency(shift.netAmount ?? shift.grossAmount ?? 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Compromissos e Obrigações Agendadas */}
              {selectedDayData && selectedDayData.obligations.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--accent-secondary)]">
                    <Repeat className="w-3.5 h-3.5" />
                    <span>Compromissos Agendados ({selectedDayData.obligations.length})</span>
                  </div>
                  <div className="space-y-2">
                    {selectedDayData.obligations.map(obl => (
                      <div
                        key={obl.id}
                        className={`p-3 rounded-2xl border flex flex-col gap-2 text-xs transition-all ${
                          obl.status === 'pago'
                            ? 'bg-emerald-500/10 border-emerald-500/35'
                            : obl.status === 'vencido'
                            ? 'bg-rose-500/10 border-rose-500/35'
                            : 'bg-[#2F333A] border-[#383D47]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[#F4F5F7] truncate">
                              {obl.title}
                            </div>
                            <div className="text-[10px] text-[#9CA3AF] flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span>
                                {obl.type === 'fixed_bill'
                                  ? 'Conta Fixa'
                                  : obl.type === 'subscription'
                                  ? 'Assinatura'
                                  : obl.type === 'installment'
                                  ? 'Parcela Cartão'
                                  : obl.type === 'allowance_wave'
                                  ? `Onda ${obl.waveNumber || 1} Mesada`
                                  : 'Recebível'}
                              </span>
                              {obl.essentialClass && (
                                <span
                                  className={`font-bold ${
                                    obl.essentialClass === 'essential'
                                      ? 'text-sky-300'
                                      : 'text-amber-300'
                                  }`}
                                >
                                  · {obl.essentialClass === 'essential' ? 'Essencial' : 'Cancelável · Fora da Reserva'}
                                </span>
                              )}
                              <span>·</span>
                              <span
                                className={`font-bold ${
                                  obl.status === 'pago'
                                    ? 'text-[var(--accent-primary)]'
                                    : obl.status === 'vencido'
                                    ? 'text-rose-400'
                                    : 'text-[var(--accent-secondary)]'
                                }`}
                              >
                                {obl.status === 'pago' ? 'Pago' : obl.status === 'vencido' ? 'Vencido' : 'Previsto'}
                              </span>
                              {obl.isSimulatedPostponed && (
                                <span className="text-amber-300 font-bold">
                                  (Adiamento Simulado)
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="font-black text-[#F4F5F7] shrink-0 text-sm tabular-nums">
                            {formatCurrency(obl.amount)}
                          </div>
                        </div>

                        {/* Actions for this obligation */}
                        {obl.type !== 'allowance_wave' && (
                          <div className="flex items-center justify-end gap-2 pt-1.5 border-t border-[#383D47]">
                            {obl.status === 'pago' ? (
                              <button
                                type="button"
                                onClick={() => handleUnpayObligation(obl)}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
                              >
                                Desfazer Pagamento
                              </button>
                            ) : (
                              <>
                                {obl.isSimulatedPostponed ? (
                                  <button
                                    type="button"
                                    onClick={() => handleRestoreOriginalDate(obl.id)}
                                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-amber-300 hover:bg-amber-500/15 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Restaurar Data</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPostponeModalItem(obl);
                                      setPostponeTargetDay(Math.min(28, obl.dueDay + 7));
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold text-[var(--accent-secondary)] hover:bg-[#1E2024] cursor-pointer"
                                  >
                                    Simular Adiamento
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handlePayObligation(obl)}
                                  className="flex items-center gap-1 px-3 py-1 rounded-lg text-[10px] font-semibold bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] cursor-pointer active:scale-95"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Pagar</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Empty state */}
              {selectedDayData &&
                selectedDayData.expenses.length === 0 &&
                selectedDayData.incomes.length === 0 &&
                selectedDayData.obligations.length === 0 &&
                selectedDayData.medicalShiftsWorked.length === 0 && (
                  <div className="text-center py-8 text-[#9CA3AF] space-y-2">
                    <CalendarIcon className="w-8 h-8 mx-auto stroke-1" />
                    <p className="text-xs">
                      Nenhum lançamento, conta fixa ou parcela registrada para este dia.
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      Use os botões acima para lançar o que aconteceu!
                    </p>
                  </div>
                )}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL: ADICIONAR CONTA FIXA OU ASSINATURA                                 */}
      {/* ========================================================================= */}
      {isAddBillOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E2024]/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] shadow-2xl w-full max-w-md space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#383D47]">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[var(--accent-secondary)]">
                  <Repeat className="w-5 h-5" />
                </span>
                <h3 className="font-bold text-[#F4F5F7] text-base">
                  Nova Conta Fixa ou Assinatura
                </h3>
              </div>
              <button
                onClick={() => setIsAddBillOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-[#2F333A] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBill} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#9CA3AF] mb-1">Tipo de Despesa</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewBillType('fixo')}
                    className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      newBillType === 'fixo'
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    📄 Gasto Fixo (Luz, Aluguel...)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewBillType('assinatura')}
                    className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      newBillType === 'assinatura'
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    🔄 Assinatura (Streaming...)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#9CA3AF] mb-1">Nome da Conta / Fornecedor</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Aluguel, Internet, Netflix"
                  value={newBillTitle}
                  onChange={e => setNewBillTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] placeholder:text-[#6B7280] text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[var(--accent-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#9CA3AF] mb-1">Valor Previsto (R$)</label>
                  <input
                    type="text"
                    required
                    placeholder="0,00"
                    value={newBillAmount}
                    onChange={e => setNewBillAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] placeholder:text-[#6B7280] text-xs font-semibold tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[var(--accent-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#9CA3AF] mb-1">Dia de Vencimento</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={newBillDay}
                    onChange={e => setNewBillDay(parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-xs font-semibold tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[var(--accent-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#9CA3AF] mb-1">Categoria do Orçamento</label>
                <select
                  value={newBillCategory}
                  onChange={e => setNewBillCategory(e.target.value as CategoryKey)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[var(--accent-primary)]"
                >
                  <option value="moradia">🏠 Moradia (Aluguel, Luz, Gás)</option>
                  <option value="transporte">🚗 Transporte (Combustível, Seguro)</option>
                  <option value="comida">🍽️ Comida (Mercado, Feira)</option>
                  <option value="lazer">🍿 Lazer (Streaming, Assinaturas)</option>
                  <option value="protecao">🛡️ Proteção (Planos de Saúde)</option>
                  <option value="profissional">🩺 Profissional (CRM, Livros, Cursos)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#9CA3AF] mb-1">Origem no Fluxo</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewBillPayer('both')}
                    className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      newBillPayer === 'both'
                        ? 'bg-[var(--accent-secondary)] text-[#1E2024] border-[var(--accent-secondary)]'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Caixa Único (Casa)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewBillPayer('partner1')}
                    className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      newBillPayer === 'partner1'
                        ? 'bg-[var(--partner-a-color)] text-[#1E2024] border-[var(--partner-a-color)]'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {state.profile.partner1Name || 'Pessoa 1'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewBillPayer('partner2')}
                    className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      newBillPayer === 'partner2'
                        ? 'bg-[var(--partner-b-color)] text-[#1E2024] border-[var(--partner-b-color)]'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {state.profile.partner2Name || 'Pessoa 2'}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] font-semibold text-xs transition-all active:scale-98 cursor-pointer"
                >
                  Salvar Conta na Agenda
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: SIMULAR ADIAMENTO DE OBRIGAÇÃO                                      */}
      {/* ========================================================================= */}
      {postponeModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E2024]/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] shadow-2xl w-full max-w-md space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#383D47]">
              <div>
                <h3 className="font-bold text-[#F4F5F7] text-base">
                  Simular Adiamento de Vencimento
                </h3>
                <span className="text-xs text-[#9CA3AF] font-medium tabular-nums">
                  {postponeModalItem.title} · {formatCurrency(postponeModalItem.amount)}
                </span>
              </div>
              <button
                onClick={() => setPostponeModalItem(null)}
                className="w-8 h-8 rounded-full hover:bg-[#2F333A] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPostpone} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-xs space-y-1">
                <span className="font-bold text-amber-300 block">
                  Simulação de Planejamento de Fluxo
                </span>
                <p className="text-[#F4F5F7]/90">
                  Esta simulação projeta o alívio de caixa sem alterar o contrato com o emissor ou cobrar juros artificiais.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#9CA3AF] mb-1">
                  Nova data simulada no mês ({activeMonth})
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#9CA3AF]">Dia:</span>
                  <input
                    type="number"
                    min={1}
                    max={getDaysInMonth(parseInt(activeMonth.slice(0, 4), 10), parseInt(activeMonth.slice(5, 7), 10))}
                    value={postponeTargetDay}
                    onChange={e => setPostponeTargetDay(parseInt(e.target.value, 10) || 1)}
                    className="w-24 px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-sm font-black text-center tabular-nums"
                  />
                  <span className="text-xs text-[#9CA3AF] font-medium">
                    de {formatMonthYear(activeMonth)}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPostponeModalItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] font-semibold text-xs active:scale-95 cursor-pointer"
                >
                  Confirmar Simulação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PAINEL DE FIXOS DO MÊS (PROMPT 28I) */}
      <FixedBillsPanelModal
        isOpen={isFixedPanelOpen}
        onClose={() => setIsFixedPanelOpen(false)}
        initialMonth={activeMonth}
      />
    </div>
  );
};
