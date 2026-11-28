import React, { useState, useMemo } from 'react';
import { X, Check, AlertTriangle, Sparkles } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { SavingsPiggyBank } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { CategoryReinforcementModal } from './CategoryReinforcementModal';

interface DepositPiggyModalProps {
  isOpen: boolean;
  onClose: () => void;
  bank: SavingsPiggyBank | null;
}

export const DepositPiggyModal: React.FC<DepositPiggyModalProps> = ({ isOpen, onClose, bank }) => {
  const { state, depositToPiggyBank, withdrawFromPiggyBank, previewWithdrawal } = useFinance();
  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [amount, setAmount] = useState<string>('');
  const [netAmountInput, setNetAmountInput] = useState<string>('');
  const [withdrawalChannel, setWithdrawalChannel] = useState<'asset_redemption' | 'virtual_reallocation'>('asset_redemption');
  const [executionMode, setExecutionMode] = useState<'pending_settlement' | 'occurred_manual'>('occurred_manual');
  const [destinationAccountId, setDestinationAccountId] = useState<string>('');
  const [overrideDivergence, setOverrideDivergence] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [needsCompletedConfirmation, setNeedsCompletedConfirmation] = useState(false);
  const [confirmedCompleted, setConfirmedCompleted] = useState(false);
  const [isReinforceOpen, setIsReinforceOpen] = useState(false);

  const checkingAccounts = useMemo(
    () => (state.linkedAccounts || []).filter(a => a.accountType === 'corrente' || a.accountType === 'poupanca'),
    [state.linkedAccounts]
  );

  const grossVal = parseFloat(amount.replace(',', '.')) || 0;
  const parsedNet = netAmountInput.trim() ? parseFloat(netAmountInput.replace(',', '.')) : grossVal;
  const netVal = Number.isFinite(parsedNet) && parsedNet > 0 ? parsedNet : grossVal;

  const withdrawalPreview = useMemo(() => {
    if (!bank || mode !== 'withdraw' || grossVal <= 0) return null;
    return previewWithdrawal({
      goalId: bank.id,
      sourceType: 'piggy_bank',
      grossAmountR$: grossVal,
      netAmountR$: netVal,
      withdrawalChannel,
      executionMode,
      destinationAccountId: destinationAccountId || undefined,
      overrideInsufficientPlanning: overrideDivergence,
    });
  }, [
    bank,
    mode,
    grossVal,
    netVal,
    withdrawalChannel,
    executionMode,
    destinationAccountId,
    overrideDivergence,
    previewWithdrawal,
  ]);

  if (!isOpen || !bank) return null;

  const quickVals = [100, 200, 500, 1000, 1500];

  const handleClose = () => {
    setErrorMsg('');
    setNeedsCompletedConfirmation(false);
    setConfirmedCompleted(false);
    setNetAmountInput('');
    setOverrideDivergence(false);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) {
      setErrorMsg('Informe um valor maior que zero.');
      return;
    }

    try {
      setErrorMsg('');
      if (mode === 'deposit') {
        depositToPiggyBank(bank.id, val, 'both', undefined, {
          completedGoalContributionConfirmed: confirmedCompleted,
        });
      } else {
        const finalNet = netAmountInput.trim() ? parseFloat(netAmountInput.replace(',', '.')) : val;
        if (!Number.isFinite(finalNet) || finalNet <= 0) {
          setErrorMsg('Informe um valor líquido válido maior que zero.');
          return;
        }
        withdrawFromPiggyBank(bank.id, val, {
          withdrawalChannel,
          executionMode,
          grossAmountR$: val,
          netAmountR$: finalNet,
          destinationAccountId: destinationAccountId || undefined,
          overrideInsufficientPlanning: overrideDivergence,
        });
      }
      setAmount('');
      setNetAmountInput('');
      setOverrideDivergence(false);
      setNeedsCompletedConfirmation(false);
      setConfirmedCompleted(false);
      onClose();
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível concluir a movimentação no cofrinho.';
      setErrorMsg(msg);
      if (msg.includes('concluída') || msg.includes('CONFIRMATION_REQUIRED')) {
        setNeedsCompletedConfirmation(true);
      }
    }
  };

  const diffR$ = withdrawalPreview ? withdrawalPreview.differenceToReviewCents / 100 : Math.max(0, grossVal - netVal);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E2024]/80 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Click outside backdrop */}
      <div className="absolute inset-0" onClick={handleClose} />

      <div className="relative z-10 w-full max-w-md bg-[#26292E] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden text-[#F4F5F7] transition-colors max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-[#383D47] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-2xl shrink-0">{bank.emoji}</span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#F4F5F7] text-sm sm:text-base font-display truncate">{bank.name}</h3>
              <p className="text-[11px] text-[#9CA3AF] truncate tabular-nums">Guardado até agora: {formatCurrency(bank.currentAmount)}</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="w-10 h-10 rounded-2xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors shrink-0 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {errorMsg && (
            <p
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300"
            >
              {errorMsg}
            </p>
          )}

          {needsCompletedConfirmation && mode === 'deposit' && (
            <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={confirmedCompleted}
                onChange={e => setConfirmedCompleted(e.target.checked)}
                className="rounded border-[#383D47] bg-[#2F333A] text-amber-400 focus:ring-amber-400"
              />
              <span className="font-bold text-amber-300">
                Confirmar aporte extra nesta meta já concluída e integralmente utilizada
              </span>
            </label>
          )}

          {/* Mode Switcher */}
          <div className="flex items-center p-1 bg-[#1E2024] border border-[#383D47] rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setMode('deposit');
                setErrorMsg('');
              }}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mode === 'deposit'
                  ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/40'
                  : 'text-[#9CA3AF] hover:text-[#F4F5F7] border border-transparent'
              }`}
            >
              🌱 Guardar Dinheiro
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('withdraw');
                setErrorMsg('');
                setNeedsCompletedConfirmation(false);
                setConfirmedCompleted(false);
              }}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mode === 'withdraw'
                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/40'
                  : 'text-[#9CA3AF] hover:text-[#F4F5F7] border border-transparent'
              }`}
            >
              💸 Retirar do Cofrinho
            </button>
          </div>

          <div className="text-center">
            <label className="block text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider mb-2">
              {mode === 'deposit' ? 'Quanto vocês querem guardar agora?' : 'Valor bruto a retirar (R$)'}
            </label>
            <div className="relative max-w-xs mx-auto">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-[#6B7280]">R$</span>
              <input
                type="number"
                step="0.01"
                autoFocus
                value={amount}
                onChange={e => {
                  setAmount(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="0,00"
                className="w-full pl-14 pr-4 py-3.5 text-2xl font-extrabold text-[#F4F5F7] placeholder:text-[#6B7280] bg-[#2F333A] border border-[#383D47] rounded-2xl text-center focus:outline-none focus:border-[var(--accent-primary)] transition-all tabular-nums"
              />
            </div>
          </div>

          {/* Quick buttons */}
          <div className="flex flex-wrap justify-center gap-1.5">
            {quickVals.map(val => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setAmount(val.toString());
                  if (errorMsg) setErrorMsg('');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-xs font-semibold text-[#F4F5F7] transition-colors tabular-nums cursor-pointer"
              >
                +{val}
              </button>
            ))}
          </div>

          {mode === 'withdraw' && (
            <div className="space-y-3 p-3.5 rounded-2xl bg-[#2F333A] border border-[#383D47] text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                  Canal do Resgate
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWithdrawalChannel('asset_redemption')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      withdrawalChannel === 'asset_redemption'
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Resgate real de ativo
                  </button>
                  <button
                    type="button"
                    onClick={() => setWithdrawalChannel('virtual_reallocation')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      withdrawalChannel === 'virtual_reallocation'
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Realocação virtual (mesma conta)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                  Estágio da Liquidação
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExecutionMode('pending_settlement')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      executionMode === 'pending_settlement'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                        : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Solicitar / Planejar (em liquidação)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExecutionMode('occurred_manual')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      executionMode === 'occurred_manual'
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Registrar que ocorreu no banco
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="piggy-net-amount" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                    Valor líquido recebido (R$)
                  </label>
                  <input
                    id="piggy-net-amount"
                    type="number"
                    step="0.01"
                    value={netAmountInput}
                    onChange={e => setNetAmountInput(e.target.value)}
                    placeholder={amount || 'Mesmo do bruto'}
                    className="w-full px-3 py-2 rounded-xl bg-[#26292E] border border-[#383D47] text-xs font-bold text-[#F4F5F7] placeholder:text-[#6B7280] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                {withdrawalChannel === 'asset_redemption' && checkingAccounts.length > 0 && (
                  <div>
                    <label htmlFor="piggy-dest-account" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                      Conta corrente destino
                    </label>
                    <select
                      id="piggy-dest-account"
                      value={destinationAccountId}
                      onChange={e => setDestinationAccountId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#26292E] border border-[#383D47] text-xs font-bold text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
                    >
                      <option value="">Selecionar conta destino</option>
                      {checkingAccounts.map(acc => (
                        <option key={acc.id} value={acc.canonicalAccountId || acc.id}>
                          {acc.bankName} ({acc.accountType})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {diffR$ > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] font-semibold text-amber-300 tabular-nums">
                  Diferença a revisar: <strong>{formatCurrency(diffR$)}</strong> (sem inventar IR/IOF/taxa)
                </div>
              )}

              {grossVal > bank.currentAmount && (
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={overrideDivergence}
                    onChange={e => setOverrideDivergence(e.target.checked)}
                    className="mt-0.5 rounded border-rose-500/50 bg-[#26292E] text-rose-400 focus:ring-rose-500"
                  />
                  <span className="font-bold text-rose-300 tabular-nums">
                    Registrar divergência ocorrida no banco (saldo planejado {formatCurrency(bank.currentAmount)} insuficiente)
                  </span>
                </label>
              )}

              {withdrawalPreview && (
                <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47] space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-[#F4F5F7]">
                    <span>Prévia da Operação</span>
                    <span className="text-[var(--accent-primary)] tabular-nums">Renda nova gerada: R$ 0,00</span>
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                    <span>Bruto: {formatCurrency(withdrawalPreview.grossAmountCents / 100)}</span>
                    <span>Líquido: {formatCurrency(withdrawalPreview.netAmountCents / 100)}</span>
                    <span>Livre p/ caixa: {formatCurrency(withdrawalPreview.freeCashNetCents / 100)}</span>
                  </div>
                  {withdrawalPreview.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-1 text-[10px] text-amber-300">
                      <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="text-center text-xs text-[#9CA3AF] bg-[#2F333A] p-3 rounded-2xl border border-[#383D47] tabular-nums">
            {mode === 'deposit' ? (
              <>
                Meta do cofrinho: <strong className="text-[#F4F5F7]">{formatCurrency(bank.targetAmount)}</strong>. Falta{' '}
                <strong className="text-[var(--accent-primary)] font-bold">
                  {formatCurrency(
                    Math.max(
                      0,
                      bank.targetAmount - (bank.currentAmount + (parseFloat(amount.replace(',', '.')) || 0))
                    )
                  )}
                </strong>
                .
              </>
            ) : grossVal > bank.currentAmount ? (
              <span className="text-rose-400 font-bold">
                Valor acima do saldo disponível ({formatCurrency(bank.currentAmount)}).
              </span>
            ) : (
              <>
                Saldo restante ficará em:{' '}
                <strong className="text-[#F4F5F7] font-bold">
                  {formatCurrency(bank.currentAmount - grossVal)}
                </strong>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <div className="flex items-center gap-2">
              {bank.currentAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setIsReinforceOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--accent-secondary)]/15 hover:bg-[var(--accent-secondary)]/25 text-[var(--accent-secondary)] border border-[var(--accent-secondary)]/40 font-black text-xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Reforçar Categoria</span>
                </button>
              )}
              <button
                type="submit"
                disabled={!amount || grossVal <= 0}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-xs shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer ${
                  mode === 'deposit'
                    ? 'bg-[var(--accent-primary)] text-[#1E2024] hover:brightness-105'
                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                }`}
              >
                <Check className="w-4 h-4" />
                {mode === 'deposit'
                  ? 'Guardar no Cofrinho'
                  : executionMode === 'pending_settlement'
                  ? 'Solicitar / Planejar Resgate'
                  : 'Confirmar Retirada'}
              </button>
            </div>
          </div>
        </form>
      </div>

      <CategoryReinforcementModal
        isOpen={isReinforceOpen}
        onClose={() => {
          setIsReinforceOpen(false);
          onClose();
        }}
        initialSourceId={bank.id}
        initialSourceKind="piggy_bank"
      />
    </div>
  );
};
