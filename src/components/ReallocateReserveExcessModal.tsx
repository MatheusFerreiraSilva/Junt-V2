import React, { useState } from 'react';
import {
  X,
  Shield,
  Target,
  Unlock,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../utils/formatters';

interface ReallocateReserveExcessModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ReallocateReserveExcessModal: React.FC<ReallocateReserveExcessModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    state,
    emergencyReserveFloorAmount,
    emergencyReserveExcessAmount,
    reallocateReserveExcess,
  } = useFinance();

  const [targetType, setTargetType] = useState<'goal' | 'freedom'>('goal');
  const [selectedGoalId, setSelectedGoalId] = useState<string>(
    state.piggyBanks.find(g => !g.completed)?.id || (state.piggyBanks[0]?.id ?? '')
  );
  const [amountInput, setAmountInput] = useState<string>('');
  const [reallocError, setReallocError] = useState<string>('');
  const [needsCompletedConfirmation, setNeedsCompletedConfirmation] = useState(false);
  const [confirmedCompleted, setConfirmedCompleted] = useState(false);

  if (!isOpen) return null;

  const numericAmount = parseFloat(amountInput) || 0;
  const maxExcess = emergencyReserveExcessAmount;
  const isExceeding = numericAmount > maxExcess;
  const isValidAmount = numericAmount > 0 && !isExceeding;

  const selectedGoal = state.piggyBanks.find(g => g.id === selectedGoalId);

  const handlePercentageQuick = (pct: number) => {
    const val = Math.round(maxExcess * (pct / 100));
    setAmountInput(val.toString());
    if (reallocError) setReallocError('');
  };

  const handleClose = () => {
    setReallocError('');
    setNeedsCompletedConfirmation(false);
    setConfirmedCompleted(false);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) return;

    try {
      setReallocError('');
      reallocateReserveExcess(
        numericAmount,
        targetType,
        targetType === 'goal' ? selectedGoalId : undefined,
        targetType === 'goal' ? selectedGoal?.name : 'Bloco 3 Liberdade',
        { completedGoalContributionConfirmed: confirmedCompleted }
      );
      setNeedsCompletedConfirmation(false);
      setConfirmedCompleted(false);
      onClose();
    } catch (err: any) {
      const code = err?.code;
      const msg = err?.message || 'Não foi possível concluir a realocação do excesso.';
      if (code === 'CONFIRMATION_REQUIRED' || /CONFIRMATION_REQUIRED|conclu[ií]d/i.test(msg)) {
        setNeedsCompletedConfirmation(true);
      }
      setReallocError(msg);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-xl bg-[#26292E] rounded-3xl shadow-2xl border border-[#383D47] max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-5 sm:p-6 bg-[#26292E]/95 backdrop-blur-md border-b border-[#383D47]">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#2F333A] border border-[#383D47] text-[var(--accent-primary)] flex items-center justify-center text-xl font-bold">
              ✨
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#F4F5F7] font-display">
                Realocar Excesso da Reserva
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                Transfira o excedente da reserva para acelerar objetivos mantendo o piso sagrado blindado.
              </p>
            </div>
          </div>

          <button
            onClick={handleClose}
            className="p-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] hover:border-[#4A515E] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
          {reallocError && (
            <p
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300"
            >
              {reallocError}
            </p>
          )}

          {needsCompletedConfirmation && targetType === 'goal' && (
            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs font-semibold text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedCompleted}
                onChange={(e) => setConfirmedCompleted(e.target.checked)}
                className="mt-0.5 rounded accent-amber-400 bg-[#2F333A] border-[#383D47]"
              />
              <span>Confirmo que desejo transferir excesso para esta meta já concluída e utilizada.</span>
            </label>
          )}
          {/* Reserve Status Callout (Piso vs Excesso) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#1E2024] border border-[var(--accent-primary)]/30 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#F4F5F7]">
              <span className="flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>Status da Reserva de Proteção</span>
              </span>
              <span className="tabular-nums font-black text-[var(--accent-primary)]">
                Total Hoje: {formatCurrency(state.protectionCurrentAmount)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47]">
                <span className="text-[11px] font-semibold text-[#9CA3AF] block">
                  🛡️ Piso Blindado (3 Meses)
                </span>
                <span className="text-sm sm:text-base font-black text-[#F4F5F7] tabular-nums block mt-0.5">
                  {formatCurrency(emergencyReserveFloorAmount)}
                </span>
                <span className="text-[10px] text-[var(--accent-primary)] font-semibold">
                  Intocável contra compras
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47]">
                <span className="text-[11px] font-semibold text-[var(--accent-primary)] block">
                  🌟 Excesso Disponível
                </span>
                <span className="text-sm sm:text-base font-black text-[var(--accent-primary)] tabular-nums block mt-0.5">
                  {formatCurrency(maxExcess)}
                </span>
                <span className="text-[10px] text-[#9CA3AF] font-semibold">
                  Liberado p/ transferir
                </span>
              </div>
            </div>
          </div>

          {/* Destination Selection */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-[#9CA3AF] block">
              1. Para onde desejam transferir o excesso?
            </label>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTargetType('goal')}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  targetType === 'goal'
                    ? 'bg-[#2F333A] border-[var(--accent-secondary)] text-[#F4F5F7] font-bold'
                    : 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                  <Target className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <span>Cofrinho / Objetivo</span>
                </div>
                <div className="text-[11px] text-[#9CA3AF]">
                  Viagens, Carro, Reforma, Sonhos
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTargetType('freedom')}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  targetType === 'freedom'
                    ? 'bg-[#2F333A] border-[var(--accent-primary)] text-[#F4F5F7] font-bold'
                    : 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                  <Unlock className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>Bloco 3 Liberdade</span>
                </div>
                <div className="text-[11px] text-[#9CA3AF]">
                  Investimentos de Longo Prazo
                </div>
              </button>
            </div>

            {targetType === 'goal' && (
              <div className="space-y-1 pt-1">
                <label className="text-[11px] font-bold text-[#9CA3AF] block">
                  Escolha o Cofrinho de destino:
                </label>
                <select
                  value={selectedGoalId}
                  onChange={e => {
                    setSelectedGoalId(e.target.value);
                    setNeedsCompletedConfirmation(false);
                    setConfirmedCompleted(false);
                    if (reallocError) setReallocError('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  {state.piggyBanks.map(g => (
                    <option key={g.id} value={g.id}>
                      {g.emoji} {g.name} — Atual: {formatCurrency(g.currentAmount)} / Meta: {formatCurrency(g.targetAmount)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Amount Input & Quick Percentage Buttons */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#9CA3AF]">
                2. Quanto desejam transferir?
              </label>
              <span className="text-xs font-bold text-[var(--accent-primary)] tabular-nums">
                Disponível: {formatCurrency(maxExcess)}
              </span>
            </div>

            <div className="relative">
              <span className="absolute left-4 top-3 text-base font-extrabold text-[#6B7280]">R$</span>
              <input
                type="number"
                step="0.01"
                placeholder="0,00"
                value={amountInput}
                onChange={e => setAmountInput(e.target.value)}
                className={`w-full pl-12 pr-4 py-3 rounded-2xl bg-[#2F333A] border text-base font-black tabular-nums transition-all focus:outline-none ${
                  isExceeding
                    ? 'border-rose-500 text-rose-400'
                    : 'border-[#383D47] focus:border-[var(--accent-primary)] text-[#F4F5F7] placeholder-[#6B7280]'
                }`}
              />
            </div>

            {/* Quick % buttons */}
            <div className="grid grid-cols-4 gap-2">
              {[25, 50, 75, 100].map(pct => (
                <button
                  type="button"
                  key={pct}
                  onClick={() => handlePercentageQuick(pct)}
                  disabled={maxExcess <= 0}
                  className="py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] hover:border-[#4A515E] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  {pct}% {pct === 100 ? '(Tudo)' : ''}
                </button>
              ))}
            </div>

            {isExceeding && (
              <div className="text-xs text-rose-400 font-bold flex items-center gap-1">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>O valor excede o excesso disponível ({formatCurrency(maxExcess)}). O piso de 3 meses não pode ser violado.</span>
              </div>
            )}
          </div>

          {/* Live Remaining Reserve Feedback */}
          {isValidAmount && (
            <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] text-xs flex items-center justify-between">
              <span className="text-[#9CA3AF] font-medium">
                Saldo restante na reserva após realocação:
              </span>
              <strong className="text-[var(--accent-primary)] font-black tabular-nums font-display">
                {formatCurrency(state.protectionCurrentAmount - numericAmount)}
              </strong>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#383D47]">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] text-xs font-bold transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={!isValidAmount}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
                isValidAmount
                  ? 'bg-[var(--accent-primary)] hover:opacity-90 text-[#1E2024] cursor-pointer'
                  : 'bg-[#2F333A] text-[#6B7280] border border-[#383D47] cursor-not-allowed opacity-60'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Confirmar Transferência</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
