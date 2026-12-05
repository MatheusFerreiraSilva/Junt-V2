import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ShieldCheck, Sparkles, TrendingUp, X } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { roundMoney } from '../../domain/waterfallEngine';
import type { WindfallRoutingOption } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export interface WindfallRouterModalProps {
  isOpen: boolean;
  cycleClosingSurplus: number;
  getOptions: (amount: number) => WindfallRoutingOption[];
  onClose: () => void;
  onExecute: (option: WindfallRoutingOption) => Promise<void>;
}

export const WindfallRouterModal: React.FC<WindfallRouterModalProps> = ({
  isOpen,
  cycleClosingSurplus,
  getOptions,
  onClose,
  onExecute,
}) => {
  const dialogRef = useDialogFocus(isOpen, onClose);

  const [amountStr, setAmountStr] = useState('1000');
  const [selectedOptionId, setSelectedOptionId] = useState<
    WindfallRoutingOption['optionId']
  >('triphasic_pilot');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const initialAmount = cycleClosingSurplus > 0 ? cycleClosingSurplus : 1000;
    setAmountStr(initialAmount.toFixed(2));
    setSelectedOptionId('triphasic_pilot');
    setErrorMsg(null);
    setBusy(false);
  }, [isOpen, cycleClosingSurplus]);

  const parsedAmount = roundMoney(Math.max(0, parseFloat(amountStr.replace(',', '.')) || 0));

  const options = useMemo(
    () => (parsedAmount > 0 ? getOptions(parsedAmount) : []),
    [parsedAmount, getOptions]
  );

  const selectedOption =
    options.find((o) => o.optionId === selectedOptionId) ?? options[0] ?? null;

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (!selectedOption || parsedAmount <= 0) {
      setErrorMsg('Informe um valor extra maior que zero.');
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      await onExecute(selectedOption);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar roteamento da bolada.');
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
        aria-labelledby="windfall-router-modal-title"
        className="w-full max-w-2xl rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#56F09A]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Roteador de Boladas · 13º, Bônus ou Sobra</span>
            </div>
            <h2 id="windfall-router-modal-title" className="text-base font-extrabold font-display mt-0.5">
              Compare 3 Rotas antes de Aplicar
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar roteador de boladas"
            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Amount Input */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="windfall-amount-input" className="text-xs font-bold text-[#9CA3AF]">
              Valor Extra para Rotear (R$)
            </label>
            {cycleClosingSurplus > 0 && (
              <button
                type="button"
                onClick={() => setAmountStr(cycleClosingSurplus.toFixed(2))}
                className="text-[11px] font-bold text-[#56F09A] hover:underline cursor-pointer tabular-nums"
              >
                Usar sobra do ciclo ({formatCurrency(cycleClosingSurplus, true)})
              </button>
            )}
          </div>
          <input
            id="windfall-amount-input"
            type="number"
            min="1"
            step="0.01"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] focus:border-[#56F09A] text-lg font-extrabold tabular-nums text-[#F4F5F7] outline-none"
          />
        </div>

        {/* 3 Comparison Cards */}
        {options.length === 0 ? (
          <p className="text-xs text-[#9CA3AF]">Informe um valor maior que zero para comparar rotas.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {options.map((opt) => {
              const selected = selectedOption?.optionId === opt.optionId;
              return (
                <button
                  key={opt.optionId}
                  type="button"
                  data-testid={`windfall-option-${opt.optionId}`}
                  onClick={() => setSelectedOptionId(opt.optionId)}
                  className={`text-left rounded-2xl border p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#1E2024] border-[#56F09A]'
                      : 'bg-[#1E2024] border-[#383D47] hover:border-[#4A515E]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#F4F5F7]">{opt.title}</span>
                      {selected && <CheckCircle2 className="w-4 h-4 text-[#56F09A] shrink-0" />}
                    </div>
                    <p className="text-[11px] text-[#9CA3AF] leading-relaxed">{opt.description}</p>

                    <div className="pt-2 border-t border-[#383D47] space-y-1 text-[11px] tabular-nums">
                      {opt.allocations.map((a, idx) => (
                        <div key={`${a.goalId}-${idx}`} className="flex items-center justify-between gap-2">
                          <span className="text-[#9CA3AF] truncate">{a.title}</span>
                          <strong className="text-[#F4F5F7] shrink-0">
                            {formatCurrency(a.amount)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#383D47] space-y-1 text-[11px] tabular-nums">
                    <div className="flex items-center justify-between gap-1 text-[#9CA3AF]">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-[#56F09A]" /> Escudo após:
                      </span>
                      <strong className="text-[#F4F5F7]">
                        {opt.newShieldCoverageMonths.toFixed(1).replace('.', ',')}m
                      </strong>
                    </div>
                    {opt.monthsSavedOnTopDream > 0 && (
                      <div className="flex items-center justify-between gap-1 text-[#7182E3]">
                        <span>Sonho #1 antecipa:</span>
                        <strong>-{opt.monthsSavedOnTopDream}m</strong>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-1 text-amber-300">
                      <span className="inline-flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" /> Riqueza 30a:
                      </span>
                      <strong>{formatCurrency(opt.projected30yWealthValue)}</strong>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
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
            type="button"
            disabled={busy || !selectedOption}
            onClick={() => void handleConfirm()}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Sparkles className="w-4 h-4" />
            <span>{busy ? 'Aplicando...' : 'Executar Roteamento'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
