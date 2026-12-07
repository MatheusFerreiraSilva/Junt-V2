import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  PackageCheck,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Goal,
  ProgrammedPurchaseEnvelope,
  ViewLens,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { roundMoney } from '../../domain/waterfallEngine';

interface ProgrammedPurchasesCardProps {
  programmedPurchases: ProgrammedPurchaseEnvelope[];
  programmedPurchaseLockedBalance: number;
  dreamsFreeForQueueBalance: number;
  freeCashInAccountNow: number;
  viewLens?: ViewLens;
  goals?: Goal[];
  onCreateEnvelope: (
    input: Omit<
      ProgrammedPurchaseEnvelope,
      'id' | 'createdAt' | 'currentAmount' | 'monthlyRequiredContribution' | 'status'
    > & {
      currentAmount?: number;
      monthlyRequiredContribution?: number;
    }
  ) => Promise<ProgrammedPurchaseEnvelope>;
  onFundEnvelope: (
    envelopeId: string,
    amount: number,
    source: 'free_cash' | 'pot2_free'
  ) => Promise<void>;
  onCompletePixPurchase: (envelopeId: string) => Promise<void>;
  onCancelEnvelope: (envelopeId: string) => Promise<void>;
}

const CATEGORY_OPTIONS = [
  { value: 'profissional', label: 'Equipamento / Trabalho' },
  { value: 'moradia', label: 'Casa & Eletro' },
  { value: 'transporte', label: 'Mobilidade' },
  { value: 'lazer', label: 'Viagem / Lazer' },
  { value: 'outro', label: 'Outro Bem Durável' },
];

export const ProgrammedPurchasesCard: React.FC<ProgrammedPurchasesCardProps> = ({
  programmedPurchases = [],
  programmedPurchaseLockedBalance = 0,
  dreamsFreeForQueueBalance = 0,
  freeCashInAccountNow = 0,
  viewLens = 'couple',
  goals = [],
  onCreateEnvelope,
  onFundEnvelope,
  onCompletePixPurchase,
  onCancelEnvelope,
}) => {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [targetAmountInput, setTargetAmountInput] = useState('');
  const [targetMonthsInput, setTargetMonthsInput] = useState('4');
  const [discountPctInput, setDiscountPctInput] = useState('10');
  const [categoryInput, setCategoryInput] = useState('profissional');

  const [fundingEnvelopeId, setFundingEnvelopeId] = useState<string | null>(null);
  const [fundAmountInput, setFundAmountInput] = useState('');
  const [fundSource, setFundSource] = useState<'free_cash' | 'pot2_free'>('free_cash');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const activeEnvelopes = useMemo(
    () =>
      programmedPurchases.filter(
        (env) => env && (env.status === 'saving' || env.status === 'ready')
      ),
    [programmedPurchases]
  );

  const purchasedEnvelopes = useMemo(
    () => programmedPurchases.filter((env) => env && env.status === 'purchased'),
    [programmedPurchases]
  );

  const totalPixSavingsAchieved = useMemo(
    () =>
      roundMoney(
        purchasedEnvelopes.reduce((sum, env) => {
          const pct = Math.max(0, Math.min(90, env.cashDiscountPct ?? 0)) / 100;
          if (pct <= 0) return sum;
          const full = env.targetAmount / (1 - pct);
          return sum + Math.max(0, full - env.targetAmount);
        }, 0)
      ),
    [purchasedEnvelopes]
  );

  const displayLockedBalance = useMemo(() => {
    if (viewLens !== 'individual') return roundMoney(programmedPurchaseLockedBalance);
    const ratio = goals.some((g) => g.pillar === 'dreams') ? 0.5 : 0.5;
    return roundMoney(programmedPurchaseLockedBalance * ratio);
  }, [goals, programmedPurchaseLockedBalance, viewLens]);

  const parsedTarget = Number(targetAmountInput.replace(',', '.')) || 0;
  const parsedMonths = Math.max(1, Math.trunc(Number(targetMonthsInput) || 1));
  const parsedDiscountPct = Math.max(0, Math.min(80, Number(discountPctInput.replace(',', '.')) || 0));
  const suggestedMonthly = parsedTarget > 0 ? roundMoney(parsedTarget / parsedMonths) : 0;
  const previewDiscountSavings =
    parsedTarget > 0 && parsedDiscountPct > 0
      ? roundMoney(parsedTarget / (1 - parsedDiscountPct / 100) - parsedTarget)
      : 0;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!titleInput.trim() || parsedTarget <= 0) {
      setErrorMsg('Informe o nome da compra e um valor meta maior que zero.');
      return;
    }
    setBusyId('create');
    try {
      await onCreateEnvelope({
        title: titleInput.trim(),
        targetAmount: roundMoney(parsedTarget),
        targetMonths: parsedMonths,
        cashDiscountPct: parsedDiscountPct,
        category: categoryInput,
      });
      setTitleInput('');
      setTargetAmountInput('');
      setTargetMonthsInput('4');
      setDiscountPctInput('10');
      setIsCreateOpen(false);
      setFeedbackMsg('Envelope de Compra Programada criado no Pote 2A.');
      setTimeout(() => setFeedbackMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível criar o envelope.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenFund = (env: ProgrammedPurchaseEnvelope) => {
    if (!env.id) return;
    const remaining = roundMoney(Math.max(0, env.targetAmount - env.currentAmount));
    const suggested = Math.min(
      remaining > 0 ? remaining : env.monthlyRequiredContribution || 500,
      env.monthlyRequiredContribution > 0 ? env.monthlyRequiredContribution : remaining
    );
    setFundingEnvelopeId(env.id);
    setFundAmountInput(suggested > 0 ? suggested.toFixed(2) : '');
    setFundSource('free_cash');
    setErrorMsg('');
  };

  const handleFundSubmit = async (e: React.FormEvent, env: ProgrammedPurchaseEnvelope) => {
    e.preventDefault();
    if (!env.id) return;
    setErrorMsg('');
    const parsedAmt = Number(fundAmountInput.replace(',', '.'));
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setErrorMsg('Informe um valor válido maior que zero para aportar.');
      return;
    }
    setBusyId(env.id);
    try {
      await onFundEnvelope(env.id, parsedAmt, fundSource);
      setFundingEnvelopeId(null);
      setFeedbackMsg(
        `Aporte de ${formatCurrency(parsedAmt)} carimbado em "${env.title}" no Pote 2A.`
      );
      setTimeout(() => setFeedbackMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao aportar na Compra Programada.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompletePix = async (env: ProgrammedPurchaseEnvelope) => {
    if (!env.id) return;
    setErrorMsg('');
    setBusyId(env.id);
    try {
      await onCompletePixPurchase(env.id);
      setFeedbackMsg(
        `"${env.title}" comprada à vista no Pix sem comprometer o orçamento do mês.`
      );
      setTimeout(() => setFeedbackMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao concluir compra no Pix.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelEnvelope = async (env: ProgrammedPurchaseEnvelope) => {
    if (!env.id) return;
    setErrorMsg('');
    setBusyId(env.id);
    try {
      await onCancelEnvelope(env.id);
      setConfirmCancelId(null);
      setFeedbackMsg(
        `Envelope "${env.title}" cancelado — R$ ${env.currentAmount.toFixed(2)} liberado do carimbo 2A.`
      );
      setTimeout(() => setFeedbackMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao cancelar envelope.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-label="Compras Programadas Pote 2A"
      data-testid="programmed-purchases-card"
      className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#7182E3]/15 border border-[#7182E3]/35 text-[#7182E3] flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#F4F5F7]">
              Compras Programadas (Pote 2A · Blindado)
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5 tabular-nums">
              Envelopes carimbados à vista — protegidos contra varreduras da Fila de Sonhos. Livre
              em Sonhos: <strong className="text-[#F4F5F7]">{formatCurrency(dreamsFreeForQueueBalance)}</strong>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4">
          <div className="sm:text-right tabular-nums">
            <span className="block text-[11px] text-[#9CA3AF]">
              {viewLens === 'individual' ? 'Sua cota (50%) no Pote 2A' : 'Carimbado no Pote 2A'}
            </span>
            <strong
              data-testid="programmed-purchases-locked-total"
              className="text-xl font-extrabold text-[#7182E3]"
            >
              {formatCurrency(displayLockedBalance)}
            </strong>
          </div>

          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setIsCreateOpen((v) => !v);
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#7182E3] text-[#F4F5F7] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Compra Programada</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div
          role="status"
          className="rounded-2xl bg-[#56F09A]/10 border border-[#56F09A]/30 px-4 py-2.5 text-xs text-[#56F09A] font-medium flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="text-xs text-rose-300 font-medium">
          {errorMsg}
        </p>
      )}

      {isCreateOpen && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-2xl bg-[#1E2024] border border-[#7182E3]/40 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#F4F5F7]">Criar Envelope no Pote 2A</h3>
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              aria-label="Fechar criação de compra programada"
              className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#2F333A] text-[#9CA3AF] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="prog-title"
                className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
              >
                Item Planejado
              </label>
              <input
                id="prog-title"
                type="text"
                required
                placeholder="Ex: Notebook / MacBook Pro"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7]"
              />
            </div>

            <div>
              <label
                htmlFor="prog-target"
                className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
              >
                Meta à Vista (R$)
              </label>
              <input
                id="prog-target"
                type="number"
                min="1"
                step="0.01"
                required
                placeholder="4000.00"
                value={targetAmountInput}
                onChange={(e) => setTargetAmountInput(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="prog-months"
                className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
              >
                Prazo (meses)
              </label>
              <input
                id="prog-months"
                type="number"
                min="1"
                max="36"
                value={targetMonthsInput}
                onChange={(e) => setTargetMonthsInput(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="prog-discount"
                className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
              >
                Desconto Pix (%)
              </label>
              <input
                id="prog-discount"
                type="number"
                min="0"
                max="80"
                step="0.5"
                value={discountPctInput}
                onChange={(e) => setDiscountPctInput(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="prog-category"
                className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
              >
                Categoria
              </label>
              <select
                id="prog-category"
                value={categoryInput}
                onChange={(e) => setCategoryInput(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7]"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 flex items-center justify-between rounded-xl bg-[#26292E] border border-[#383D47] px-3.5 py-2 text-xs tabular-nums">
              <span className="text-[#9CA3AF]">
                Aporte sugerido:{' '}
                <strong className="text-[#F4F5F7]">{formatCurrency(suggestedMonthly)}/mês</strong>
              </span>
              {previewDiscountSavings > 0 && (
                <span className="text-[#56F09A] font-semibold">
                  Economia no Pix: ~{formatCurrency(previewDiscountSavings)}
                </span>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold text-[#9CA3AF] hover:bg-[#2F333A] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer hover:brightness-105"
            >
              {busyId === 'create' ? 'Criando...' : 'Criar Envelope 2A'}
            </button>
          </div>
        </form>
      )}

      {activeEnvelopes.length === 0 ? (
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 text-xs text-[#9CA3AF]">
          Nenhuma Compra Programada ativa no Pote 2A. Crie um envelope para juntar à vista com
          desconto no Pix sem comprometer o limite de 20% de parcelas.
        </div>
      ) : (
        <div className="space-y-3">
          {activeEnvelopes.map((env) => {
            const pct =
              env.targetAmount > 0
                ? Math.min(100, Math.round((env.currentAmount / env.targetAmount) * 100))
                : 0;
            const isReady =
              env.status === 'ready' || env.currentAmount >= env.targetAmount - 0.005;
            const remaining = roundMoney(Math.max(0, env.targetAmount - env.currentAmount));
            const discountPct = Math.max(0, Math.min(90, env.cashDiscountPct ?? 0));
            const estimatedSavings =
              discountPct > 0
                ? roundMoney(env.targetAmount / (1 - discountPct / 100) - env.targetAmount)
                : 0;
            const isFunding = fundingEnvelopeId === env.id;
            const isConfirmingCancel = confirmCancelId === env.id;

            return (
              <div
                key={env.id || env.title}
                data-testid={env.id ? `programmed-envelope-${env.id}` : undefined}
                className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[#F4F5F7]">{env.title}</h3>
                      <span
                        className={`text-[11px] font-semibold ${
                          isReady ? 'text-[#56F09A]' : 'text-[#7182E3]'
                        }`}
                      >
                        {isReady ? '· Meta Atingida (Pronto para Pix)' : `· ${pct}% carimbado`}
                      </span>
                    </div>
                    <p className="text-xs text-[#9CA3AF] tabular-nums">
                      Meta {formatCurrency(env.targetAmount)}
                      {env.monthlyRequiredContribution > 0
                        ? ` · Aporte sugerido ${formatCurrency(env.monthlyRequiredContribution)}/mês`
                        : ''}
                      {estimatedSavings > 0
                        ? ` · Economia Pix est. ${formatCurrency(estimatedSavings)}`
                        : ''}
                    </p>
                  </div>

                  <div className="sm:text-right tabular-nums">
                    <strong className="text-base font-extrabold text-[#F4F5F7]">
                      {formatCurrency(env.currentAmount)}
                    </strong>
                    <span className="block text-[11px] text-[#9CA3AF]">
                      {remaining > 0 ? `Faltam ${formatCurrency(remaining)}` : '100% financiado'}
                    </span>
                  </div>
                </div>

                <div className="w-full h-2.5 rounded-full bg-[#2F333A] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isReady ? 'bg-[#56F09A]' : 'bg-[#7182E3]'
                    }`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>

                {isFunding && env.id && (
                  <form
                    onSubmit={(e) => void handleFundSubmit(e, env)}
                    className="rounded-xl bg-[#26292E] border border-[#383D47] p-3 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor={`fund-amt-${env.id}`}
                          className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
                        >
                          Valor do Aporte (R$)
                        </label>
                        <input
                          id={`fund-amt-${env.id}`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={fundAmountInput}
                          onChange={(e) => setFundAmountInput(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-lg bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`fund-src-${env.id}`}
                          className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
                        >
                          Origem do Saldo
                        </label>
                        <select
                          id={`fund-src-${env.id}`}
                          value={fundSource}
                          onChange={(e) =>
                            setFundSource(e.target.value as 'free_cash' | 'pot2_free')
                          }
                          className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-lg bg-[#2F333A] border border-[#383D47] text-[#F4F5F7]"
                        >
                          <option value="free_cash">
                            Livre na Conta Agora ({formatCurrency(freeCashInAccountNow)})
                          </option>
                          <option value="pot2_free">
                            Livre para Sonhos · Pote 2 ({formatCurrency(dreamsFreeForQueueBalance)})
                          </option>
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setFundingEnvelopeId(null)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#9CA3AF] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === env.id}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer"
                      >
                        {busyId === env.id ? 'Carimbando...' : 'Confirmar Aporte 2A'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!isReady && (
                    <button
                      type="button"
                      onClick={() => handleOpenFund(env)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#7182E3] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#7182E3]" />
                      <span>Aportar</span>
                    </button>
                  )}

                  {isReady && (
                    <button
                      type="button"
                      disabled={busyId === env.id}
                      onClick={() => void handleCompletePix(env)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-105 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Meta Atingida — Comprar no Pix Agora</span>
                    </button>
                  )}

                  {isConfirmingCancel ? (
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        disabled={busyId === env.id}
                        onClick={() => void handleCancelEnvelope(env)}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-bold text-rose-200 cursor-pointer"
                      >
                        Confirmar Liberação
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(null)}
                        className="min-h-[40px] px-3 py-2 rounded-xl text-xs text-[#9CA3AF] cursor-pointer"
                      >
                        Voltar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelId(env.id || null)}
                      className="min-h-[40px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-rose-400/50 text-xs font-semibold text-[#9CA3AF] hover:text-rose-200 inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Cancelar / Liberar Saldo</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {purchasedEnvelopes.length > 0 && (
        <div className="pt-2 border-t border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF] tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-[#F4F5F7] font-semibold">
            <PackageCheck className="w-4 h-4 text-[#56F09A]" />
            {purchasedEnvelopes.length} compra(s) concluída(s) à vista no Pote 2A
          </span>
          {totalPixSavingsAchieved > 0 && (
            <span className="text-[#56F09A] font-bold">
              Economia acumulada no Pix: {formatCurrency(totalPixSavingsAchieved)}
            </span>
          )}
        </div>
      )}
    </section>
  );
};
