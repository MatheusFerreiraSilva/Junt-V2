import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Sparkles, Target, X } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import type { ShieldHealthResult } from '../../domain/shieldEngine';
import { roundMoney } from '../../domain/waterfallEngine';
import type {
  DreamLiquidityLayer,
  Goal,
  InvestmentAllocationPolicy,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export interface DreamManagerModalProps {
  isOpen: boolean;
  editingGoal: Goal | null;
  existingDreamsCount: number;
  shieldHealth: ShieldHealthResult;
  policy: InvestmentAllocationPolicy;
  onClose: () => void;
  onSaveDream: (payload: {
    editingGoalId?: string;
    goalData: Omit<Goal, 'id'>;
    activateFocus: boolean;
    focusRatio: number;
    clearFocus: boolean;
  }) => Promise<void>;
}

function monthsUntilIso(dateIso: string): number | null {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return null;
  const target = new Date(`${dateIso}T00:00:00`);
  const now = new Date();
  if (Number.isNaN(target.getTime())) return null;
  const diffMonths =
    (target.getFullYear() - now.getFullYear()) * 12 +
    (target.getMonth() - now.getMonth());
  return Math.max(0, diffMonths);
}

export const DreamManagerModal: React.FC<DreamManagerModalProps> = ({
  isOpen,
  editingGoal,
  existingDreamsCount,
  shieldHealth,
  policy,
  onClose,
  onSaveDream,
}) => {
  const dialogRef = useDialogFocus(isOpen, onClose);

  const [title, setTitle] = useState('');
  const [targetStr, setTargetStr] = useState('');
  const [currentStr, setCurrentStr] = useState('0');
  const [deadline, setDeadline] = useState('');
  const [priorityOrderStr, setPriorityOrderStr] = useState('1');
  const [weightStr, setWeightStr] = useState('25');
  const [liquidityLayer, setLiquidityLayer] = useState<DreamLiquidityLayer>('short_term_d0');
  const [layerManuallyChosen, setLayerManuallyChosen] = useState(false);
  const [adjustForIpca, setAdjustForIpca] = useState(false);
  const [ipcaRateStr, setIpcaRateStr] = useState('4.5');
  const [activateFocus, setActivateFocus] = useState(false);
  const [focusRatioPctStr, setFocusRatioPctStr] = useState('75');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isCurrentlyFocused = Boolean(
    editingGoal?.id &&
      policy.mode === 'temporary_focus' &&
      policy.temporaryFocusGoalId === editingGoal.id
  );

  const focusBlockedByFloor =
    shieldHealth.isBelowEmergencyFloor || shieldHealth.effectiveRecoveryMode;

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setBusy(false);
    if (editingGoal) {
      setTitle(editingGoal.title || '');
      setTargetStr(String(editingGoal.targetAmount || ''));
      setCurrentStr(String(editingGoal.currentAmount ?? 0));
      setDeadline(editingGoal.deadline || '');
      setPriorityOrderStr(String(editingGoal.priorityOrder ?? 1));
      setWeightStr(String(editingGoal.autoAllocateWeight ?? 25));
      setLiquidityLayer(editingGoal.dreamLiquidityLayer ?? 'short_term_d0');
      setLayerManuallyChosen(Boolean(editingGoal.dreamLiquidityLayer));
      setAdjustForIpca(Boolean(editingGoal.adjustForIpca));
      setIpcaRateStr(String(editingGoal.annualIpcaRatePct ?? 4.5));
      const isFocused =
        policy.mode === 'temporary_focus' && policy.temporaryFocusGoalId === editingGoal.id;
      setActivateFocus(isFocused);
      setFocusRatioPctStr(
        String(Math.round(((policy.temporaryFocusRatio ?? 0.75) || 0.75) * 100))
      );
    } else {
      setTitle('');
      setTargetStr('');
      setCurrentStr('0');
      setDeadline('');
      setPriorityOrderStr(String(existingDreamsCount + 1));
      setWeightStr('25');
      setLiquidityLayer('short_term_d0');
      setLayerManuallyChosen(false);
      setAdjustForIpca(false);
      setIpcaRateStr('4.5');
      setActivateFocus(false);
      setFocusRatioPctStr('75');
    }
  }, [isOpen, editingGoal, existingDreamsCount, policy]);

  const handleDeadlineChange = (val: string) => {
    setDeadline(val);
    if (!layerManuallyChosen) {
      const m = monthsUntilIso(val);
      if (m !== null && m > 12) {
        setLiquidityLayer('medium_term_fixed');
      } else if (m !== null) {
        setLiquidityLayer('short_term_d0');
      }
    }
  };

  const suggestedLayerHint = useMemo(() => {
    const m = monthsUntilIso(deadline);
    if (m === null) return 'Sugestão padrão: Camada 2A (D+0) para metas até 12 meses.';
    if (m > 12) {
      return `Prazo de ${m} meses (> 12m): recomendado Camada 2B (Tesouro Selic/IPCA+ / LCI).`;
    }
    return `Prazo de ${m} mês(es) (<= 12m): recomendado Camada 2A (Liquidez D+0).`;
  }, [deadline]);

  const ipcaPreviewTarget = useMemo(() => {
    const base = roundMoney(Math.max(0, parseFloat(targetStr.replace(',', '.')) || 0));
    const rate = Math.max(0, parseFloat(ipcaRateStr.replace(',', '.')) || 0);
    if (!adjustForIpca || base <= 0 || rate <= 0) return base;
    const months = monthsUntilIso(deadline) ?? 24;
    const years = Math.max(0.25, months / 12);
    return roundMoney(base * Math.pow(1 + rate / 100, years));
  }, [targetStr, ipcaRateStr, adjustForIpca, deadline]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanTitle = title.trim();
    const targetAmount = roundMoney(parseFloat(targetStr.replace(',', '.')) || 0);
    const currentAmount = roundMoney(Math.max(0, parseFloat(currentStr.replace(',', '.')) || 0));
    const priorityOrder = Math.max(1, Math.trunc(Number(priorityOrderStr) || 1));
    const autoAllocateWeight = Math.max(
      1,
      Math.min(1000, parseFloat(weightStr.replace(',', '.')) || 25)
    );
    const annualIpcaRatePct = adjustForIpca
      ? Math.max(0, Math.min(30, parseFloat(ipcaRateStr.replace(',', '.')) || 4.5))
      : 0;
    const focusRatioPct = Math.max(25, Math.min(100, Number(focusRatioPctStr) || 75));

    if (!cleanTitle) {
      setErrorMsg('Informe o nome do sonho ou projeto.');
      return;
    }
    if (targetAmount <= 0) {
      setErrorMsg('Informe um valor alvo maior que zero.');
      return;
    }

    setBusy(true);
    try {
      await onSaveDream({
        editingGoalId: editingGoal?.id,
        goalData: {
          title: cleanTitle,
          pillar: 'dreams',
          targetAmount,
          currentAmount,
          deadline: deadline.trim() || null,
          autoAllocateWeight,
          priorityOrder,
          dreamLiquidityLayer: liquidityLayer,
          adjustForIpca,
          annualIpcaRatePct,
        },
        activateFocus: !focusBlockedByFloor && activateFocus,
        focusRatio: focusRatioPct / 100,
        clearFocus: isCurrentlyFocused && !activateFocus,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível salvar o sonho.');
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
        aria-labelledby="dream-manager-modal-title"
        className="w-full max-w-lg rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#7182E3]">
              <Target className="w-4 h-4 shrink-0" />
              <span>Pote 2 · Sonhos &amp; Bens</span>
            </div>
            <h2 id="dream-manager-modal-title" className="text-base font-extrabold font-display mt-0.5">
              {editingGoal ? `Editar Sonho: ${editingGoal.title}` : 'Novo Sonho na Fila'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de sonho"
            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="dream-title-input" className="text-xs font-bold text-[#9CA3AF] block">
              Nome do Sonho / Bem
            </label>
            <input
              id="dream-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Viagem Itália, Reserva Carro, Reforma..."
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] focus:border-[#7182E3] text-sm font-semibold text-[#F4F5F7] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="dream-target-input" className="text-xs font-bold text-[#9CA3AF] block">
                Meta Alvo Hoje (R$)
              </label>
              <input
                id="dream-target-input"
                type="number"
                min="1"
                step="0.01"
                value={targetStr}
                onChange={(e) => setTargetStr(e.target.value)}
                placeholder="15000"
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="dream-current-input" className="text-xs font-bold text-[#9CA3AF] block">
                Saldo Alocado (R$)
              </label>
              <input
                id="dream-current-input"
                type="number"
                min="0"
                step="0.01"
                value={currentStr}
                onChange={(e) => setCurrentStr(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="dream-priority-input" className="text-xs font-bold text-[#9CA3AF] block">
                Ordem na Fila
              </label>
              <input
                id="dream-priority-input"
                type="number"
                min="1"
                max="99"
                value={priorityOrderStr}
                onChange={(e) => setPriorityOrderStr(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="dream-weight-input" className="text-xs font-bold text-[#9CA3AF] block">
                Peso Rateio
              </label>
              <input
                id="dream-weight-input"
                type="number"
                min="1"
                max="1000"
                value={weightStr}
                onChange={(e) => setWeightStr(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="dream-deadline-input" className="text-xs font-bold text-[#9CA3AF] block">
                Prazo Alvo
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-2.5 top-3.5 pointer-events-none" />
                <input
                  id="dream-deadline-input"
                  type="date"
                  value={deadline}
                  onChange={(e) => handleDeadlineChange(e.target.value)}
                  className="w-full min-h-[44px] pl-8 pr-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#F4F5F7]"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="dream-layer-select" className="text-xs font-bold text-[#9CA3AF] block">
              Sub-camada de Liquidez
            </label>
            <select
              id="dream-layer-select"
              value={liquidityLayer}
              onChange={(e) => {
                setLayerManuallyChosen(true);
                setLiquidityLayer(e.target.value as DreamLiquidityLayer);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#F4F5F7]"
            >
              <option value="short_term_d0">Camada 2A · Curto Prazo D+0 (&lt;= 12 meses)</option>
              <option value="medium_term_fixed">
                Camada 2B · Médio Prazo LCI/IPCA+ (&gt; 12 meses)
              </option>
            </select>
            <p className="text-[11px] text-[#9CA3AF]">{suggestedLayerHint}</p>
          </div>

          {/* IPCA Correction */}
          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 space-y-2.5">
            <label className="flex items-start gap-2.5 text-xs font-semibold text-[#F4F5F7] cursor-pointer">
              <input
                type="checkbox"
                checked={adjustForIpca}
                onChange={(e) => setAdjustForIpca(e.target.checked)}
                className="mt-0.5"
              />
              <span>Corrigir alvo pela inflação estimada (IPCA) na previsão de datas</span>
            </label>

            {adjustForIpca && (
              <div className="grid grid-cols-2 gap-3 pt-1 items-end">
                <div className="space-y-1">
                  <label htmlFor="dream-ipca-rate" className="text-[11px] text-[#9CA3AF] block">
                    IPCA Anual Estimado (% a.a.)
                  </label>
                  <input
                    id="dream-ipca-rate"
                    type="number"
                    min="0"
                    max="25"
                    step="0.1"
                    value={ipcaRateStr}
                    onChange={(e) => setIpcaRateStr(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold tabular-nums text-[#F4F5F7]"
                  />
                </div>
                <div className="text-xs tabular-nums">
                  <span className="text-[11px] text-[#9CA3AF] block">Alvo Projetado c/ IPCA</span>
                  <strong className="text-sm font-extrabold text-[#7182E3]">
                    {formatCurrency(ipcaPreviewTarget)}
                  </strong>
                </div>
              </div>
            )}
          </div>

          {/* Temporary Focus Toggle */}
          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 space-y-2.5">
            <label
              className={`flex items-start gap-2.5 text-xs font-semibold ${
                focusBlockedByFloor ? 'text-[#6B7280] cursor-not-allowed' : 'text-[#F4F5F7] cursor-pointer'
              }`}
            >
              <input
                type="checkbox"
                disabled={focusBlockedByFloor}
                checked={!focusBlockedByFloor && activateFocus}
                onChange={(e) => setActivateFocus(e.target.checked)}
                className="mt-0.5"
              />
              <span className="flex-1">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#56F09A]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Ativar Modo Foco Temporário neste Sonho
                </span>
                <span className="block text-[11px] text-[#9CA3AF] mt-0.5 font-normal">
                  {focusBlockedByFloor
                    ? 'Bloqueado enquanto o Escudo estiver abaixo do Chão Intocável de 4 meses.'
                    : 'Concentra o percentual escolhido nos próximos aportes até concluir esta meta.'}
                </span>
              </span>
            </label>

            {!focusBlockedByFloor && activateFocus && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <label htmlFor="dream-focus-ratio" className="text-[11px] text-[#9CA3AF]">
                  Percentual do aporte mensal no Foco (%)
                </label>
                <input
                  id="dream-focus-ratio"
                  type="number"
                  min="25"
                  max="100"
                  step="5"
                  value={focusRatioPctStr}
                  onChange={(e) => setFocusRatioPctStr(e.target.value)}
                  className="w-24 min-h-[38px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold tabular-nums text-[#F4F5F7] text-right"
                />
              </div>
            )}
          </div>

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
              disabled={busy}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Target className="w-4 h-4" />
              <span>
                {busy ? 'Salvando...' : editingGoal ? 'Salvar Alterações' : 'Criar Sonho'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
