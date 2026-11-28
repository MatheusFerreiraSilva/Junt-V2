import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Gift,
  HeartHandshake,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency, formatMonthYear } from '../utils/formatters';
import { MonthSelector } from '../components/MonthSelector';
import { JuntoLogo } from '../components/JuntoLogo';

type MesadaTab = 'shared' | 'solo';

export const CoupleHubScreen: React.FC = () => {
  const {
    state,
    currentUser,
    activeCycleId,
    activeWave,
    v23Preferences,
    waterfallResult,
    myAllowanceWallet,
    myAllowanceExpenses,
    v23SharedAllowanceExpenses,
    v23Goals,
    sendAllowanceBoost,
    sweepAllowanceToGoals,
    toggleAllowanceWave,
    addCascadeTransaction,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<MesadaTab>('shared');

  // Sovereign Action Modals
  const [showBoostModal, setShowBoostModal] = useState(false);
  const [boostAmount, setBoostAmount] = useState('200');
  const [boostBusy, setBoostBusy] = useState(false);

  const [showSweepModal, setShowSweepModal] = useState(false);
  const [sweepGoalId, setSweepGoalId] = useState('');
  const [sweepAmount, setSweepAmount] = useState('250');
  const [sweepBusy, setSweepBusy] = useState(false);

  // Quick add inside Mesada
  const [showQuickAdd, setShowQuickAdd] = useState<'solo_allowance' | 'shared_allowance' | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const myName = (
    currentUser?.displayName ||
    state.profile.partner1Name ||
    'Você'
  ).split(' ')[0];

  const partnerName =
    state.profile.partner2Name && state.profile.partner2Name !== 'Aguardando Par...'
      ? state.profile.partner2Name.split(' ')[0]
      : 'Seu Par';

  const sharedInCycle = useMemo(
    () => v23SharedAllowanceExpenses.filter((item) => item.cycleId === activeCycleId),
    [v23SharedAllowanceExpenses, activeCycleId]
  );

  const mySoloInCycle = useMemo(
    () => myAllowanceExpenses.filter((item) => item.cycleId === activeCycleId),
    [myAllowanceExpenses, activeCycleId]
  );

  const selectedGoalId = sweepGoalId || v23Goals[0]?.id || '';

  const handleSendBoost = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedbackMsg(null);
    const amount = parseFloat(boostAmount.replace(',', '.')) || 0;
    if (amount <= 0) {
      setErrorMsg('Informe um valor positivo para enviar o Turbo.');
      return;
    }
    setBoostBusy(true);
    try {
      await sendAllowanceBoost(amount);
      setShowBoostModal(false);
      setFeedbackMsg(`Turbo silencioso de ${formatCurrency(amount)} enviado para ${partnerName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar Turbo.');
    } finally {
      setBoostBusy(false);
    }
  };

  const handleSweepToGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedbackMsg(null);
    const amount = parseFloat(sweepAmount.replace(',', '.')) || 0;
    if (!selectedGoalId) {
      setErrorMsg('Escolha uma meta para ajudar.');
      return;
    }
    if (amount <= 0) {
      setErrorMsg('Informe um valor maior que zero.');
      return;
    }
    setSweepBusy(true);
    try {
      await sweepAllowanceToGoals(selectedGoalId, amount);
      setShowSweepModal(false);
      const goalTitle = v23Goals.find((g) => g.id === selectedGoalId)?.title || 'Meta do casal';
      setFeedbackMsg(
        `Aporte Extra de ${myName}: ${formatCurrency(amount)} enviado para ${goalTitle}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível transferir para a meta.');
    } finally {
      setSweepBusy(false);
    }
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showQuickAdd) return;
    setErrorMsg(null);
    const amount = parseFloat(quickAmount.replace(',', '.')) || 0;
    if (amount <= 0) {
      setErrorMsg('Informe um valor maior que zero.');
      return;
    }
    setQuickBusy(true);
    try {
      await addCascadeTransaction({
        destination: showQuickAdd,
        title:
          quickTitle.trim() ||
          (showQuickAdd === 'shared_allowance' ? 'Programa a dois' : 'Gasto pessoal'),
        amount,
        date: `${state.currentMonth}-10`,
      });
      setQuickTitle('');
      setQuickAmount('');
      setShowQuickAdd(null);
      setFeedbackMsg(
        showQuickAdd === 'shared_allowance'
          ? `Programa a dois registrado (${formatCurrency(amount / 2)} de cada mesada).`
          : 'Gasto registrado exclusivamente na sua carteira privada.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao lançar gasto.');
    } finally {
      setQuickBusy(false);
    }
  };

  const { allowance } = waterfallResult;

  return (
    <div className="space-y-6 pb-8 text-[#F4F5F7]">
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span
              className="inline-flex items-center gap-1.5"
              style={{ color: 'var(--partner-a-color)' }}
            >
              <Lock className="w-3.5 h-3.5" />
              Privacidade Blindada · Carteira de {myName}
            </span>
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#26292E] border border-[#383D47] text-[11px] text-[#9CA3AF]"
              title="Carteira sincronizada com privacidade individual"
            >
              <JuntoLogo size="xs" animation="spin-slow" />
              Sincronia blindada
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F4F5F7] mt-1">
            Mesada Híbrida
          </h1>
          <p className="text-xs text-[#9CA3AF] mt-0.5">
            {formatMonthYear(state.currentMonth)} · Autonomia individual sem vigilância e encontros a dois 50/50.
          </p>
        </div>

        <MonthSelector />
      </header>

      {feedbackMsg && (
        <div
          role="status"
          className="rounded-2xl p-3.5 bg-[#26292E] border border-[#383D47] text-xs font-semibold flex items-center justify-between gap-2"
          style={{ color: 'var(--accent-primary)' }}
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedbackMsg}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-[#9CA3AF] hover:text-[#F4F5F7] p-1 cursor-pointer"
            aria-label="Dispensar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl p-3.5 bg-rose-950/40 border border-rose-500/40 text-xs font-semibold text-rose-200 flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Fechar erro" className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* PRIVATE HEADER CARD */}
      <section className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold" style={{ color: 'var(--partner-a-color)' }}>
              <Wallet className="w-4 h-4" />
              <span>Saldo Privado Disponível</span>
              <span className="text-[#9CA3AF]">·</span>
              <span className="text-[#9CA3AF]">
                Onda {activeWave} de 2 ({activeWave === 1 ? 'Piso Garantido' : 'Cota Completa'})
              </span>
            </div>

            <p
              className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums"
              style={{
                color: myAllowanceWallet.closingBalance >= 0 ? '#F4F5F7' : '#FB7185',
              }}
            >
              {formatCurrency(myAllowanceWallet.closingBalance)}
            </p>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Visível apenas para você ({myName}). O saldo e gastos livres de {partnerName} são privados.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleAllowanceWave()}
              className="btn-outline min-h-[44px] px-3.5 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              {activeWave === 1
                ? `Liberar Onda 2 (+${formatCurrency(allowance.pendingWave2ComplementPerPartner)})`
                : `Voltar para Onda 1 (Dia ${v23Preferences.wave2Day})`}
            </button>
          </div>
        </div>

        {/* Couple Proportional Division Bar (50/50 Shared Programs) */}
        <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#383D47] bg-[#2F333A] text-[10px] font-bold"
                style={{ color: 'var(--partner-a-color)' }}
              >
                {(myName.trim()[0] || 'A').toUpperCase()}
              </span>
              <span className="font-bold" style={{ color: 'var(--partner-a-color)' }}>
                {myName} · 50%
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#9CA3AF]">
              Divisão dos Programas a Dois
            </span>
            <div className="flex items-center gap-2">
              <span className="font-bold" style={{ color: 'var(--partner-b-color)' }}>
                {partnerName} · 50%
              </span>
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#383D47] bg-[#2F333A] text-[10px] font-bold"
                style={{ color: 'var(--partner-b-color)' }}
              >
                {(partnerName.trim()[0] || 'B').toUpperCase()}
              </span>
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#26292E] border border-[#383D47] overflow-hidden flex">
            <div
              className="h-full transition-all duration-300"
              style={{ width: '50%', backgroundColor: 'var(--partner-a-color)' }}
            />
            <div
              className="h-full transition-all duration-300"
              style={{ width: '50%', backgroundColor: 'var(--partner-b-color)' }}
            />
          </div>
        </div>

        {/* 6 Explicit Wallet Components */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4 border-t border-[#383D47]">
          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3">
            <span className="text-[11px] font-medium text-[#9CA3AF] block">
              Rollover Anterior
            </span>
            <span className="text-sm font-bold text-[#F4F5F7] tabular-nums">
              +{formatCurrency(myAllowanceWallet.rolloverFromPrevious)}
            </span>
          </div>

          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3">
            <span className="text-[11px] font-medium text-[#9CA3AF] block">
              Alocação do Mês
            </span>
            <span
              className="text-sm font-bold tabular-nums"
              style={{ color: 'var(--accent-primary)' }}
            >
              +{formatCurrency(myAllowanceWallet.monthlyAllocation)}
            </span>
          </div>

          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3">
            <span className="text-[11px] font-medium text-[#9CA3AF] block">
              Boosts Líquidos
            </span>
            <span className="text-sm font-bold text-[#F4F5F7] tabular-nums">
              {myAllowanceWallet.boostsNet >= 0 ? '+' : ''}
              {formatCurrency(myAllowanceWallet.boostsNet)}
            </span>
          </div>

          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3">
            <span className="text-[11px] font-medium text-[#9CA3AF] block">
              Só Meu
            </span>
            <span className="text-sm font-bold text-rose-400 tabular-nums">
              -{formatCurrency(myAllowanceWallet.soloSpent)}
            </span>
          </div>

          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3">
            <span className="text-[11px] font-medium text-[#9CA3AF] block">
              Metade Dos Dois
            </span>
            <span className="text-sm font-bold text-rose-400 tabular-nums">
              -{formatCurrency(myAllowanceWallet.jointAllowanceShareSpent)}
            </span>
          </div>

          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3">
            <span className="text-[11px] font-medium text-[#9CA3AF] block">
              Aporte em Metas
            </span>
            <span
              className="text-sm font-bold tabular-nums"
              style={{ color: 'var(--accent-secondary)' }}
            >
              -{formatCurrency(myAllowanceWallet.sweptToSharedGoals)}
            </span>
          </div>
        </div>
      </section>

      {/* 3 SOVEREIGN ACTIONS */}
      <section aria-label="Ações da mesada" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setShowBoostModal(true);
          }}
          className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] hover:border-[#4A515E] p-5 text-left flex flex-col justify-between gap-3 cursor-pointer transition-colors"
        >
          <div className="w-10 h-10 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-center">
            <Gift className="w-5 h-5" style={{ color: 'var(--partner-b-color)' }} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#F4F5F7]">
              Enviar Turbo para {partnerName}
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Presente silencioso da sua mesada, sem motivo obrigatório e sem criar dívida.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setShowSweepModal(true);
          }}
          style={{ animationDelay: '60ms' }}
          className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] hover:border-[#4A515E] p-5 text-left flex flex-col justify-between gap-3 cursor-pointer transition-colors"
        >
          <div className="w-10 h-10 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-center">
            <Target className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#F4F5F7]">
              Ajudar nas Metas
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Transfira saldo livre para uma meta do casal como Aporte Extra de {myName}.
            </p>
          </div>
        </button>

        <div
          style={{ animationDelay: '120ms' }}
          className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-5 flex flex-col justify-between gap-3"
        >
          <div className="w-10 h-10 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-center">
            <Sparkles className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#F4F5F7]">
              Rollover Automático
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-1 tabular-nums">
              O saldo de {formatCurrency(Math.max(0, myAllowanceWallet.closingBalance))} acumula
              automaticamente na sua carteira do próximo mês.
            </p>
          </div>
        </div>
      </section>

      {/* 2 CLEAN TABS: Programas a Dois vs Meus Gastos Livres */}
      <section className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Visões da Mesada"
            className="inline-flex p-1 rounded-2xl bg-[#1E2024] border border-[#383D47]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'shared'}
              onClick={() => setActiveTab('shared')}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'shared'
                  ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#383D47]'
                  : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
              style={activeTab === 'shared' ? { borderColor: 'var(--partner-b-color)' } : undefined}
            >
              <Users className="w-4 h-4" style={{ color: 'var(--partner-b-color)' }} />
              Programas a Dois ({sharedInCycle.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'solo'}
              onClick={() => setActiveTab('solo')}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === 'solo'
                  ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#383D47]'
                  : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
              style={activeTab === 'solo' ? { borderColor: 'var(--partner-a-color)' } : undefined}
            >
              <Lock className="w-4 h-4" style={{ color: 'var(--partner-a-color)' }} />
              Meus Gastos Livres ({mySoloInCycle.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              setShowQuickAdd(activeTab === 'shared' ? 'shared_allowance' : 'solo_allowance')
            }
            className="btn-accent min-h-[44px] px-4 text-xs"
          >
            <Plus className="w-4 h-4" />
            {activeTab === 'shared' ? 'Novo Programa a Dois' : 'Novo Gasto Só Meu'}
          </button>
        </div>

        {/* Inline quick-add form */}
        {showQuickAdd && (
          <form
            onSubmit={(e) => void handleQuickSubmit(e)}
            className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                {showQuickAdd === 'shared_allowance'
                  ? 'Descrição (Programa a Dois — 50/50)'
                  : 'Descrição (Só Meu — Privado)'}
              </label>
              <input
                type="text"
                placeholder={
                  showQuickAdd === 'shared_allowance'
                    ? 'Ex: Jantar sexta, Cinema...'
                    : 'Ex: Presente, Café, Hobby...'
                }
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#383D47] bg-[#2F333A] text-sm text-[#F4F5F7] placeholder-[#6B7280]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                Valor (R$)
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="0,00"
                value={quickAmount}
                onChange={(e) => setQuickAmount(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#383D47] bg-[#2F333A] text-sm text-[#F4F5F7] tabular-nums"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={quickBusy}
                className="btn-accent flex-1 min-h-[44px] text-xs"
              >
                Salvar
              </button>
              <button
                type="button"
                onClick={() => setShowQuickAdd(null)}
                className="btn-outline min-h-[44px] px-3 text-xs"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* TAB 1: Programas a Dois */}
        {activeTab === 'shared' && (
          <div className="space-y-3">
            {sharedInCycle.length === 0 ? (
              <div className="text-center py-10 text-sm text-[#9CA3AF]">
                <HeartHandshake className="w-8 h-8 mx-auto mb-2 opacity-60" />
                Nenhum programa a dois registrado neste mês ainda.
              </div>
            ) : (
              sharedInCycle.map((item, idx) => (
                <div
                  key={item.id || `${item.date}-${idx}`}
                  className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-bold text-[#F4F5F7]">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#9CA3AF]">
                      {item.date} · {item.category}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="text-sm font-extrabold text-[#F4F5F7] tabular-nums">
                      {formatCurrency(item.totalAmount)}
                    </p>
                    <p
                      className="text-xs font-semibold tabular-nums"
                      style={{ color: 'var(--partner-b-color)' }}
                    >
                      Sua metade: {formatCurrency(item.splitPerPartner)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: Meus Gastos Livres (Strictly Private) */}
        {activeTab === 'solo' && (
          <div className="space-y-3">
            <div
              className="rounded-xl bg-[#1E2024] border border-[#383D47] px-3.5 py-2.5 text-xs flex items-center gap-2"
              style={{ color: 'var(--partner-a-color)' }}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Lista privada de {myName} — nunca exibida na conta de {partnerName}.</span>
            </div>

            {mySoloInCycle.length === 0 ? (
              <div className="text-center py-10 text-sm text-[#9CA3AF]">
                Nenhum gasto pessoal registrado neste mês.
              </div>
            ) : (
              mySoloInCycle.map((item, idx) => (
                <div
                  key={item.id || `${item.date}-${idx}`}
                  className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[#F4F5F7]">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#9CA3AF]">
                      {item.date}
                      {item.installmentInfo
                        ? ` · Parcela ${item.installmentInfo.currentInstallment}/${item.installmentInfo.totalInstallments}`
                        : ''}
                    </p>
                  </div>
                  <p
                    className="text-sm font-extrabold tabular-nums shrink-0"
                    style={{ color: 'var(--partner-a-color)' }}
                  >
                    {formatCurrency(item.amount)}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* MODAL: Enviar Turbo (Zero Reason / Zero Debt) */}
      {showBoostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="boost-modal-title"
            className="w-full max-w-md rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="boost-modal-title" className="text-base font-bold text-[#F4F5F7]">
                Enviar Turbo para {partnerName}
              </h2>
              <button
                type="button"
                onClick={() => setShowBoostModal(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9CA3AF] hover:bg-[#2F333A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#9CA3AF]">
              Transferência silenciosa da sua mesada para a mesada de {partnerName}. Sem motivo, sem cobrança e sem registro de dívida.
            </p>

            <form onSubmit={(e) => void handleSendBoost(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="boost-amount-input"
                  className="block text-xs font-semibold text-[#9CA3AF] mb-1"
                >
                  Valor do Turbo (R$)
                </label>
                <input
                  id="boost-amount-input"
                  type="number"
                  step="0.01"
                  min="1"
                  value={boostAmount}
                  onChange={(e) => setBoostAmount(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-lg font-bold tabular-nums"
                />
              </div>

              <div className="flex gap-2">
                {[100, 200, 500].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setBoostAmount(String(v))}
                    className="flex-1 min-h-[38px] rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-bold tabular-nums cursor-pointer"
                  >
                    R$ {v}
                  </button>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowBoostModal(false)}
                  className="btn-outline min-h-[44px] px-4 text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={boostBusy}
                  className="btn-accent flex-1 min-h-[44px] text-xs"
                >
                  <Gift className="w-4 h-4" />
                  {boostBusy ? 'Enviando...' : 'Enviar Turbo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Ajudar nas Metas (Sweep) */}
      {showSweepModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sweep-modal-title"
            className="w-full max-w-md rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 id="sweep-modal-title" className="text-base font-bold text-[#F4F5F7]">
                Ajudar nas Metas do Casal
              </h2>
              <button
                type="button"
                onClick={() => setShowSweepModal(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9CA3AF] hover:bg-[#2F333A] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSweepToGoal(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="sweep-goal-select"
                  className="block text-xs font-semibold text-[#9CA3AF] mb-1"
                >
                  Meta de destino
                </label>
                <select
                  id="sweep-goal-select"
                  value={selectedGoalId}
                  onChange={(e) => setSweepGoalId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-sm font-medium"
                >
                  {v23Goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({formatCurrency(g.currentAmount)} / {formatCurrency(g.targetAmount)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="sweep-amount-input"
                  className="block text-xs font-semibold text-[#9CA3AF] mb-1"
                >
                  Valor do aporte (disponível: {formatCurrency(Math.max(0, myAllowanceWallet.closingBalance))})
                </label>
                <input
                  id="sweep-amount-input"
                  type="number"
                  step="0.01"
                  min="1"
                  value={sweepAmount}
                  onChange={(e) => setSweepAmount(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-lg font-bold tabular-nums"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowSweepModal(false)}
                  className="btn-outline min-h-[44px] px-4 text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sweepBusy}
                  className="btn-accent flex-1 min-h-[44px] text-xs"
                >
                  <Target className="w-4 h-4" />
                  {sweepBusy ? 'Transferindo...' : `Registrar Aporte Extra de ${myName}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
