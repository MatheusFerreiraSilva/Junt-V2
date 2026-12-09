import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Lock, ShieldCheck, Sparkles, Users, X } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { TransactionBucket } from '../../types/finance';
import { formatCurrency, formatMonthYear } from '../../utils/formatters';
import { cycleIdToMonthKey, TRANSACTION_BUCKET_META } from '../../utils/v23Helpers';

interface InstallmentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const HOUSE_BUCKETS: TransactionBucket[] = [
  'routine',
  'housing',
  'groceries',
  'fixed_essential',
  'fixed_cancelable',
  'buffer',
];

export const InstallmentModal: React.FC<InstallmentModalProps> = ({ isOpen, onClose }) => {
  const {
    state,
    householdConfig,
    simulateInstallment,
    addCascadeTransaction,
    triggerCelebration,
  } = useFinance();

  const [scope, setScope] = useState<'house' | 'solo_allowance'>('house');
  const [bucket, setBucket] = useState<TransactionBucket>('routine');
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [installmentsCount, setInstallmentsCount] = useState(6);
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  );
  const creditCards = householdConfig.creditCards || [];
  const [selectedCardId, setSelectedCardId] = useState(creditCards[0]?.id || '');
  const [saving, setSaving] = useState(false);
  const [successCelebration, setSuccessCelebration] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const dialogRef = useDialogFocus(isOpen, onClose);

  const parsedTotal = parseFloat(totalAmount.replace(',', '.')) || 0;
  const simulation = useMemo(
    () =>
      simulateInstallment({
        purchaseAmount: parsedTotal,
        installmentsCount,
        scope,
      }),
    [parsedTotal, installmentsCount, scope, simulateInstallment]
  );

  if (!isOpen) return null;

  const resetAndClose = () => {
    setErrorMsg('');
    setTitle('');
    setTotalAmount('');
    setInstallmentsCount(6);
    setScope('house');
    setBucket('routine');
    setSelectedCardId(creditCards[0]?.id || '');
    setSuccessCelebration(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!title.trim()) {
      setErrorMsg('Informe o nome da compra parcelada.');
      return;
    }
    if (parsedTotal <= 0) {
      setErrorMsg('Informe um valor total maior que zero.');
      return;
    }
    if (simulation.verdict === 'blocked') {
      setErrorMsg(simulation.reason);
      return;
    }

    setSaving(true);
    try {
      const resolvedCardId =
        scope === 'house' ? selectedCardId || creditCards[0]?.id || undefined : undefined;
      await addCascadeTransaction({
        destination: scope === 'house' ? 'house_routine' : 'solo_allowance',
        title: title.trim(),
        amount: parsedTotal,
        date: purchaseDate || `${state.currentMonth}-10`,
        bucket: scope === 'house' ? bucket : undefined,
        installmentsCount,
        ...(resolvedCardId ? { cardId: resolvedCardId } : {}),
      });
      setSuccessCelebration(true);
      triggerCelebration();
      setTimeout(() => {
        resetAndClose();
      }, 1100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível registrar o parcelamento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Registrar parcelamento"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E2024]/80 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="absolute inset-0" onClick={resetAndClose} />

      <div className="relative z-10 w-full max-w-lg bg-[#26292E] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden flex flex-col max-h-[92vh] text-[#F4F5F7]">
        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-[#383D47] shrink-0">
          <div>
            <h3 className="font-extrabold text-[#F4F5F7] text-base font-display">
              Nova Compra Parcelada
            </h3>
            <p className="text-[11px] text-[#9CA3AF]">
              Simulação automática pelo teto fixo de 20% (Renda Base Conservadora) ou piso da mesada
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="w-10 h-10 rounded-2xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {successCelebration ? (
            <div className="py-10 flex flex-col items-center justify-center text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] flex items-center justify-center">
                <Check className="w-7 h-7 stroke-[3]" />
              </div>
              <h4 className="text-xl font-extrabold font-display text-[#F4F5F7]">
                Parcelamento Registrado
              </h4>
              <p className="text-xs text-[#9CA3AF] tabular-nums">
                {title}: {installmentsCount}x de {formatCurrency(simulation.monthlyInstallment)} · Quitação em{' '}
                {formatMonthYear(cycleIdToMonthKey(simulation.payoffCycleId))}
              </p>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Escopo */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScope('house')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    scope === 'house'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[#F4F5F7]'
                      : 'border-[#383D47] bg-[#2F333A] text-[#9CA3AF] hover:border-[#4A515E]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#F4F5F7]">
                    <Users className="w-4 h-4 text-[var(--accent-primary)]" />
                    <span>Caixa Único (Casa)</span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-1">
                    Teto fixo de 20% da Renda Base Conservadora
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setScope('solo_allowance')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    scope === 'solo_allowance'
                      ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 text-[#F4F5F7]'
                      : 'border-[#383D47] bg-[#2F333A] text-[#9CA3AF] hover:border-[#4A515E]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#F4F5F7]">
                    <Lock className="w-4 h-4 text-[var(--accent-secondary)]" />
                    <span>Mesada — Só Minha</span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-1 tabular-nums">
                    Privada · até {formatCurrency(householdConfig.allowanceFloor * 0.5)}/mês
                  </p>
                </button>
              </div>

              {/* Descrição & Valor */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#9CA3AF] mb-1">
                    Descrição da compra
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex: Geladeira Inverter, Passagens, Estetoscópio"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#9CA3AF] mb-1">
                      Valor Total (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      placeholder="0,00"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-extrabold text-[#F4F5F7] placeholder:text-[#6B7280] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#9CA3AF] mb-1">
                      Data da Compra
                    </label>
                    <input
                      type="date"
                      value={purchaseDate}
                      onChange={(e) => setPurchaseDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                </div>
              </div>

              {/* Parcelas */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[#9CA3AF]">
                    Número de parcelas
                  </label>
                  <span className="text-xs font-extrabold tabular-nums text-[#F4F5F7]">
                    {installmentsCount}x de {formatCurrency(simulation.monthlyInstallment)}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {[2, 3, 4, 6, 10, 12].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setInstallmentsCount(count)}
                      className={`py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer tabular-nums ${
                        installmentsCount === count
                          ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                          : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                      }`}
                    >
                      {count}x
                    </button>
                  ))}
                </div>
              </div>

              {scope === 'house' && (
                <div>
                  <label className="block text-xs font-bold text-[#9CA3AF] mb-1.5">
                    Sub-envelope da Estrutura
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {HOUSE_BUCKETS.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBucket(b)}
                        className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border text-left transition-colors cursor-pointer ${
                          bucket === b
                            ? 'bg-[var(--accent-primary)]/15 border-[var(--accent-primary)] text-[var(--accent-primary)]'
                            : 'bg-[#2F333A] border-[#383D47] text-[#9CA3AF] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                        }`}
                      >
                        {TRANSACTION_BUCKET_META[b].shortLabel}
                      </button>
                    ))}
                  </div>

                  {creditCards.length > 0 && (
                    <div className="mt-3">
                      <label
                        htmlFor="installment-card-select"
                        className="block text-xs font-bold text-[#9CA3AF] mb-1"
                      >
                        Cartão vinculado
                      </label>
                      <select
                        id="installment-card-select"
                        value={selectedCardId || creditCards[0]?.id || ''}
                        onChange={(e) => setSelectedCardId(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-medium text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
                      >
                        {creditCards.map((card) => (
                          <option key={card.id} value={card.id}>
                            {card.name}
                            {card.last4 ? ` •••• ${card.last4}` : ''} (fecha dia {card.closingDay}, vence dia {card.dueDay})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* Guard Result */}
              {parsedTotal > 0 && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs space-y-1 ${
                    simulation.verdict === 'blocked'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                      : simulation.verdict === 'caution'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      : 'bg-[var(--accent-primary)]/10 border-[var(--accent-primary)]/30 text-[var(--accent-primary)]'
                  }`}
                >
                  <div className="flex items-center justify-between font-extrabold">
                    <span className="flex items-center gap-1.5">
                      {simulation.verdict === 'blocked' ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        <ShieldCheck className="w-4 h-4" />
                      )}
                      {simulation.verdict === 'blocked'
                        ? 'Parcelamento Bloqueado pela Trava'
                        : simulation.verdict === 'caution'
                        ? 'Zona de Atenção'
                        : 'Aprovado na Trava'}
                    </span>
                    <span className="tabular-nums">
                      {(simulation.projectedInstallmentRatio * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#F4F5F7]/90">{simulation.reason}</p>
                  {scope === 'house' && simulation.allowanceReductionPerPartner > 0 && (
                    <p className="text-[11px] font-bold tabular-nums">
                      Impacto na mesada de cada um: -{formatCurrency(simulation.allowanceReductionPerPartner)}/mês · Quitação em{' '}
                      {formatMonthYear(cycleIdToMonthKey(simulation.payoffCycleId))}
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#383D47]">
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || parsedTotal <= 0 || !title.trim() || simulation.verdict === 'blocked'}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-semibold hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{saving ? 'Registrando...' : 'Confirmar Parcelamento'}</span>
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
