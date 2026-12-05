import React, { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import type { ShieldHealthResult } from '../../domain/shieldEngine';
import { roundMoney } from '../../domain/waterfallEngine';
import type {
  GoalPillar,
  InvestmentAllocationPolicy,
  ThreePotsSummary,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export interface MarkToMarketPotModalProps {
  isOpen: boolean;
  potType: GoalPillar | null;
  threePotsSummary: ThreePotsSummary;
  shieldHealth: ShieldHealthResult;
  policy: InvestmentAllocationPolicy;
  topDreamTitle?: string | null;
  onClose: () => void;
  onConfirm: (potType: GoalPillar, newBalance: number) => Promise<void>;
}

function formatSignedCurrency(val: number): string {
  const prefix = val >= 0 ? '+' : '';
  return `${prefix}${formatCurrency(val, true)}`;
}

export const MarkToMarketPotModal: React.FC<MarkToMarketPotModalProps> = ({
  isOpen,
  potType,
  threePotsSummary,
  shieldHealth,
  policy,
  topDreamTitle,
  onClose,
  onConfirm,
}) => {
  const activePot =
    potType === 'shield'
      ? threePotsSummary.shieldPot
      : potType === 'dreams'
      ? threePotsSummary.dreamsPot
      : potType === 'wealth'
      ? threePotsSummary.wealthPot
      : null;

  const [balanceStr, setBalanceStr] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && activePot) {
      setBalanceStr(activePot.marketBalance.toFixed(2));
      setErrorMsg(null);
      setBusy(false);
    }
  }, [isOpen, potType, activePot?.marketBalance]);

  if (!isOpen || !potType || !activePot) return null;

  const parsedBalance = roundMoney(
    Math.max(0, parseFloat(balanceStr.replace(',', '.')) || 0)
  );
  const periodDelta = roundMoney(parsedBalance - activePot.marketBalance);
  const projectedTotalYield = roundMoney(parsedBalance - activePot.principalContributed);

  let routingMessage =
    'Ajuste proporcional mantido dentro do próprio pote sem alterar o valor do nosso bolso.';
  if (potType === 'wealth') {
    routingMessage =
      'Rendimento retido integralmente no Pote 3 para acelerar os juros compostos de 30–50 anos.';
  } else if (periodDelta > 0) {
    if (shieldHealth.isBelowEmergencyFloor || shieldHealth.effectiveRecoveryMode) {
      routingMessage =
        'Escudo abaixo do chão de 4 meses — rendimento direcionado para reforçar o Pote 1.';
    } else if (policy.yieldRoutingStrategy !== 'proportional' && topDreamTitle) {
      routingMessage = `Creditado no Sonho #1 (${topDreamTitle}) pelo Acelerador de Juros.`;
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(balanceStr.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric < 0) {
      setErrorMsg('Informe um saldo líquido válido (maior ou igual a zero).');
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      await onConfirm(potType, roundMoney(numeric));
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar o saldo real do pote.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mtm-pot-modal-title"
        className="w-full max-w-md rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="mtm-pot-modal-title" className="text-base font-extrabold font-display">
              Atualizar Saldo Real — {activePot.title}
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5">{activePot.recommendedInstrument}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de saldo real"
            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3">
              <span className="text-[#9CA3AF] block">Do Nosso Bolso</span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] block mt-0.5">
                {formatCurrency(activePot.principalContributed, true)}
              </strong>
            </div>
            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3">
              <span className="text-[#9CA3AF] block">Saldo Anterior</span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] block mt-0.5">
                {formatCurrency(activePot.marketBalance, true)}
              </strong>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mtm-pot-balance-input"
              className="text-xs font-bold text-[#9CA3AF] block"
            >
              Saldo Líquido para Resgate Hoje (R$)
            </label>
            <input
              id="mtm-pot-balance-input"
              type="number"
              min="0"
              step="0.01"
              autoFocus
              value={balanceStr}
              onChange={(e) => setBalanceStr(e.target.value)}
              placeholder="0,00"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] focus:border-[#56F09A] text-lg font-extrabold tabular-nums text-[#F4F5F7] outline-none"
            />
          </div>

          {/* Live preview */}
          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 space-y-2 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9CA3AF]">Variação deste fechamento</span>
              <strong
                className={periodDelta >= 0 ? 'text-[#56F09A]' : 'text-rose-300'}
              >
                {formatSignedCurrency(periodDelta)}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9CA3AF]">Novo Rendimento Acumulado</span>
              <strong
                data-testid="mtm-preview-total-yield"
                className={projectedTotalYield >= 0 ? 'text-[#56F09A]' : 'text-rose-300'}
              >
                {formatSignedCurrency(projectedTotalYield)}
              </strong>
            </div>
            <div className="pt-2 border-t border-[#383D47] flex items-start gap-2 text-[11px] text-[#9CA3AF]">
              <Sparkles className="w-3.5 h-3.5 text-[#56F09A] shrink-0 mt-0.5" />
              <span>{routingMessage}</span>
            </div>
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
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{busy ? 'Salvando...' : 'Salvar Saldo Real'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
