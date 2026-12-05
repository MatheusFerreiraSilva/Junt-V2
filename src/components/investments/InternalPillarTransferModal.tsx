import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, ShieldCheck, X } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import type { ShieldHealthResult } from '../../domain/shieldEngine';
import { roundMoney } from '../../domain/waterfallEngine';
import type { Goal, GoalPillar } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export interface InternalPillarTransferModalProps {
  isOpen: boolean;
  initialFromPot: GoalPillar;
  goals: Goal[];
  shieldHealth: ShieldHealthResult;
  onClose: () => void;
  onConfirmTransfer: (params: {
    fromGoalId: string;
    toGoalId: string;
    amount: number;
    reason?: string;
    confirmedBelowFloor: boolean;
  }) => Promise<void>;
}

export const InternalPillarTransferModal: React.FC<InternalPillarTransferModalProps> = ({
  isOpen,
  initialFromPot,
  goals,
  shieldHealth,
  onClose,
  onConfirmTransfer,
}) => {
  const dialogRef = useDialogFocus(isOpen, onClose);

  const [fromGoalId, setFromGoalId] = useState('');
  const [toGoalId, setToGoalId] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [reason, setReason] = useState('');
  const [confirmedBelowFloor, setConfirmedBelowFloor] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const fromCandidate =
      goals.find((g) => g.pillar === initialFromPot && g.id) ??
      goals.find((g) => g.id);
    const toCandidate =
      goals.find((g) => g.id && g.id !== fromCandidate?.id && g.pillar !== initialFromPot) ??
      goals.find((g) => g.id && g.id !== fromCandidate?.id);
    setFromGoalId(fromCandidate?.id || '');
    setToGoalId(toCandidate?.id || '');
    setAmountStr('');
    setReason('');
    setConfirmedBelowFloor(false);
    setErrorMsg(null);
    setBusy(false);
  }, [isOpen, initialFromPot, goals]);

  if (!isOpen) return null;

  const fromGoal = goals.find((g) => g.id === fromGoalId) ?? null;
  const parsedAmount = roundMoney(Math.max(0, parseFloat(amountStr.replace(',', '.')) || 0));

  const exceedsFromBalance =
    Boolean(fromGoal) && parsedAmount > (fromGoal?.currentAmount || 0) + 0.005;

  const breachesShieldFloor =
    fromGoal?.pillar === 'shield' &&
    parsedAmount > 0 &&
    shieldHealth.shieldBalance - parsedAmount < shieldHealth.shieldFloorAmount - 0.005;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fromGoalId || !toGoalId || fromGoalId === toGoalId) {
      setErrorMsg('Escolha cofres de origem e destino diferentes.');
      return;
    }
    if (parsedAmount <= 0) {
      setErrorMsg('Informe um valor positivo para remanejar.');
      return;
    }
    if (exceedsFromBalance) {
      setErrorMsg('Saldo insuficiente no cofre de origem.');
      return;
    }
    if (breachesShieldFloor && !confirmedBelowFloor) {
      setErrorMsg(
        'Este remanejamento cruza o Chão Intocável de 4 meses. Marque a confirmação abaixo ou reduza o valor.'
      );
      return;
    }

    setBusy(true);
    try {
      await onConfirmTransfer({
        fromGoalId,
        toGoalId,
        amount: parsedAmount,
        reason: reason.trim() || 'Remanejamento interno entre potes',
        confirmedBelowFloor,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível concluir o remanejamento.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="internal-transfer-modal-title"
        className="w-full max-w-md rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#7182E3]">
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>Custo Zero · Movimentação Interna</span>
            </div>
            <h2
              id="internal-transfer-modal-title"
              className="text-base font-extrabold font-display mt-0.5"
            >
              Remanejar Entre Potes
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de remanejamento"
            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#56F09A]/10 border border-[#56F09A]/35 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#F4F5F7]">
          <ShieldCheck className="w-4 h-4 text-[#56F09A] shrink-0 mt-0.5" />
          <span>
            <strong>Sem saída de caixa:</strong> o remanejamento conserva 100% do valor do seu bolso
            e não altera o saldo Livre na Conta Agora.
          </span>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="transfer-from-select" className="text-xs font-bold text-[#9CA3AF] block">
              Cofre de Origem
            </label>
            <select
              id="transfer-from-select"
              value={fromGoalId}
              onChange={(e) => {
                setFromGoalId(e.target.value);
                setConfirmedBelowFloor(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
            >
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({formatCurrency(g.currentAmount, true)})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="transfer-to-select" className="text-xs font-bold text-[#9CA3AF] block">
              Cofre de Destino
            </label>
            <select
              id="transfer-to-select"
              value={toGoalId}
              onChange={(e) => setToGoalId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
            >
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({formatCurrency(g.currentAmount, true)})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="transfer-amount-input" className="text-xs font-bold text-[#9CA3AF]">
                Valor a Remanejar (R$)
              </label>
              {fromGoal?.pillar === 'shield' && shieldHealth.fatAvailableForWithdrawal > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setAmountStr(shieldHealth.fatAvailableForWithdrawal.toFixed(2))
                  }
                  className="text-[11px] font-bold text-[#56F09A] hover:underline cursor-pointer tabular-nums"
                >
                  Máx. sem furar 4m ({formatCurrency(shieldHealth.fatAvailableForWithdrawal)})
                </button>
              )}
            </div>
            <input
              id="transfer-amount-input"
              type="number"
              min="0.01"
              step="0.01"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0,00"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-base font-bold tabular-nums text-[#F4F5F7]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="transfer-reason-input" className="text-xs font-bold text-[#9CA3AF] block">
              Motivo (Opcional)
            </label>
            <input
              id="transfer-reason-input"
              type="text"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex: Mover gordura acima de 4m para o Sonho #1"
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-medium text-[#F4F5F7]"
            />
          </div>

          {breachesShieldFloor && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedBelowFloor}
                onChange={(e) => setConfirmedBelowFloor(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Confirmo que este remanejamento reduz o Escudo abaixo do Chão Intocável de{' '}
                {shieldHealth.shieldFloorMonths} meses.
              </span>
            </label>
          )}

          {errorMsg && (
            <p role="alert" className="text-xs font-semibold text-rose-300">
              {errorMsg}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy || exceedsFromBalance}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-45"
            >
              {busy ? 'Transferindo...' : 'Confirmar Remanejamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
