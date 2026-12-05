import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  CheckCircle2,
  ShieldAlert,
  TrendingDown,
  X,
} from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import {
  DEFAULT_REAL_ANNUAL_RETURN_RATE,
  evaluateIOFWithdrawalGuard,
  type ShieldHealthResult,
} from '../../domain/shieldEngine';
import { roundMoney } from '../../domain/waterfallEngine';
import type {
  Goal,
  GoalContribution,
  GoalPillar,
  GoalRedemptionDestination,
  IOFWithdrawalGuardResult,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export type PillarRedemptionMode =
  | 'shield_fat'
  | 'emergency'
  | 'dream_purchase'
  | 'wealth_extraordinary';

export interface PillarRedemptionModalProps {
  isOpen: boolean;
  mode: PillarRedemptionMode;
  initialGoal: Goal | null;
  goals: Goal[];
  contributions: GoalContribution[];
  shieldHealth: ShieldHealthResult;
  previewIOF?: (potType: GoalPillar, amount: number) => IOFWithdrawalGuardResult;
  onClose: () => void;
  onConfirmRedemption: (params: {
    goalId: string;
    amount: number;
    reason: string;
    destination: GoalRedemptionDestination;
    confirmedEmergency: boolean;
  }) => Promise<void>;
}

const MODE_COPY: Record<
  PillarRedemptionMode,
  {
    title: string;
    subtitle: string;
    defaultReason: string;
    destination: GoalRedemptionDestination;
    accentClass: string;
  }
> = {
  shield_fat: {
    title: 'Resgatar Gordura Sem Dor (Acima de 4m)',
    subtitle:
      'Saque seguro dentro da margem excedente ao Chão Intocável, mantendo a proteção familiar intacta.',
    defaultReason: 'Uso da gordura líquida acima do chão de 4 meses',
    destination: 'cash_emergency',
    accentClass: 'text-[#56F09A]',
  },
  emergency: {
    title: 'Resgate de Emergência (< 4 Meses)',
    subtitle:
      'Acionamento emergencial do Escudo. Se cruzar o piso de 4 meses, novos aportes travam em 100% Escudo.',
    defaultReason: 'Emergência crítica de saúde ou imprevisto familiar',
    destination: 'cash_emergency',
    accentClass: 'text-rose-300',
  },
  dream_purchase: {
    title: 'Concluir Compra / Realizar Sonho',
    subtitle:
      'Registra a realização do objetivo do Pote 2 e baixa o saldo usado sem afetar o caixa do mês.',
    defaultReason: 'Realização de sonho planejado',
    destination: 'dream_purchase',
    accentClass: 'text-[#7182E3]',
  },
  wealth_extraordinary: {
    title: 'Resgate Extraordinário de Patrimônio (Pote 3)',
    subtitle:
      'Saque excepcional do cofre de 30–50 anos. Avalie o custo de oportunidade antes de confirmar.',
    defaultReason: 'Resgate patrimonial extraordinário',
    destination: 'wealth_redemption',
    accentClass: 'text-amber-300',
  },
};

export const PillarRedemptionModal: React.FC<PillarRedemptionModalProps> = ({
  isOpen,
  mode,
  initialGoal,
  goals,
  contributions,
  shieldHealth,
  previewIOF,
  onClose,
  onConfirmRedemption,
}) => {
  const dialogRef = useDialogFocus(isOpen, onClose);

  const candidateGoals = useMemo(() => {
    if (mode === 'shield_fat' || mode === 'emergency') {
      return goals.filter((g) => g.pillar === 'shield');
    }
    if (mode === 'dream_purchase') {
      return goals.filter((g) => g.pillar === 'dreams');
    }
    return goals.filter((g) => g.pillar === 'wealth');
  }, [goals, mode]);

  const [selectedGoalId, setSelectedGoalId] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [reason, setReason] = useState('');
  const [confirmEmergencyBreach, setConfirmEmergencyBreach] = useState(false);
  const [confirmOpportunityCost, setConfirmOpportunityCost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const defaultGoal =
      (initialGoal && candidateGoals.some((g) => g.id === initialGoal.id)
        ? initialGoal
        : candidateGoals[0]) ?? null;
    setSelectedGoalId(defaultGoal?.id || '');
    if (mode === 'dream_purchase' && defaultGoal && defaultGoal.currentAmount > 0) {
      setAmountStr(defaultGoal.currentAmount.toFixed(2));
    } else {
      setAmountStr('');
    }
    setReason(
      mode === 'dream_purchase' && defaultGoal
        ? `Realização de ${defaultGoal.title}`
        : MODE_COPY[mode].defaultReason
    );
    setConfirmEmergencyBreach(false);
    setConfirmOpportunityCost(false);
    setErrorMsg(null);
    setBusy(false);
  }, [isOpen, mode, initialGoal, candidateGoals]);

  const selectedGoal =
    candidateGoals.find((g) => g.id === selectedGoalId) ?? candidateGoals[0] ?? null;
  const parsedAmount = roundMoney(Math.max(0, parseFloat(amountStr.replace(',', '.')) || 0));

  const exceedsFatLimit =
    mode === 'shield_fat' && parsedAmount > shieldHealth.fatAvailableForWithdrawal + 0.005;

  const willBreachShieldFloor =
    selectedGoal?.pillar === 'shield' &&
    parsedAmount > 0 &&
    shieldHealth.shieldBalance - parsedAmount < shieldHealth.shieldFloorAmount - 0.005;

  const opportunityCost30y = useMemo(() => {
    if (parsedAmount <= 0) return 0;
    return roundMoney(parsedAmount * Math.pow(1 + DEFAULT_REAL_ANNUAL_RETURN_RATE, 30));
  }, [parsedAmount]);

  const iofPreview = useMemo(() => {
    if (
      mode === 'wealth_extraordinary' ||
      !selectedGoal ||
      parsedAmount <= 0
    ) {
      return null;
    }
    if (previewIOF) {
      return previewIOF(selectedGoal.pillar, parsedAmount);
    }
    const potGoalIds = goals
      .filter((g) => g.pillar === selectedGoal.pillar && g.id)
      .map((g) => g.id!);
    return evaluateIOFWithdrawalGuard(
      contributions,
      potGoalIds,
      parsedAmount,
      new Date().toISOString().slice(0, 10),
      selectedGoal.currentAmount
    );
  }, [mode, selectedGoal, parsedAmount, previewIOF, goals, contributions]);

  if (!isOpen) return null;

  const copy = MODE_COPY[mode];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedGoal?.id) {
      setErrorMsg('Nenhum cofre disponível para este resgate.');
      return;
    }
    if (parsedAmount <= 0) {
      setErrorMsg('Informe um valor maior que zero.');
      return;
    }
    if (parsedAmount > (selectedGoal.currentAmount || 0) + 0.005) {
      setErrorMsg('Saldo insuficiente no cofre selecionado.');
      return;
    }
    if (exceedsFatLimit) {
      setErrorMsg(
        `No modo Gordura Sem Dor o limite máximo é ${formatCurrency(
          shieldHealth.fatAvailableForWithdrawal,
          true
        )}. Para resgatar além disso, use o modo Emergência.`
      );
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('Informe o motivo para manter a auditoria patrimonial.');
      return;
    }
    if (willBreachShieldFloor && !confirmEmergencyBreach) {
      setErrorMsg(
        'Confirme explicitamente a perfuração do Chão Intocável de 4 meses para continuar.'
      );
      return;
    }
    if (mode === 'wealth_extraordinary' && !confirmOpportunityCost) {
      setErrorMsg(
        'Confirme que está ciente do custo de oportunidade de 30 anos para concluir o resgate.'
      );
      return;
    }

    setBusy(true);
    try {
      await onConfirmRedemption({
        goalId: selectedGoal.id,
        amount: parsedAmount,
        reason: reason.trim(),
        destination: copy.destination,
        confirmedEmergency: willBreachShieldFloor ? confirmEmergencyBreach : false,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível concluir o resgate.');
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
        aria-labelledby="pillar-redemption-modal-title"
        className="w-full max-w-lg rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className={`flex items-center gap-1.5 text-xs font-bold ${copy.accentClass}`}>
              <ArrowDownLeft className="w-4 h-4 shrink-0" />
              <span>Resgate Auditável</span>
            </div>
            <h2
              id="pillar-redemption-modal-title"
              className="text-base font-extrabold font-display mt-0.5"
            >
              {copy.title}
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-1">{copy.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de resgate"
            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {candidateGoals.length > 0 && (
            <div className="space-y-1.5">
              <label htmlFor="redemption-goal-select" className="text-xs font-bold text-[#9CA3AF] block">
                Cofre de Origem
              </label>
              <select
                id="redemption-goal-select"
                value={selectedGoalId}
                onChange={(e) => {
                  setSelectedGoalId(e.target.value);
                  setConfirmEmergencyBreach(false);
                }}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
              >
                {candidateGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({formatCurrency(g.currentAmount, true)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'shield_fat' && (
            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3 flex items-center justify-between gap-2 text-xs tabular-nums">
              <span className="text-[#9CA3AF]">Limite livre sem furar 4 meses</span>
              <button
                type="button"
                onClick={() =>
                  setAmountStr(Math.max(0, shieldHealth.fatAvailableForWithdrawal).toFixed(2))
                }
                className="font-extrabold text-[#56F09A] hover:underline cursor-pointer"
              >
                Usar máximo ({formatCurrency(shieldHealth.fatAvailableForWithdrawal, true)})
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="redemption-amount-input" className="text-xs font-bold text-[#9CA3AF] block">
              Valor do Resgate (R$)
            </label>
            <input
              id="redemption-amount-input"
              type="number"
              min="0.01"
              step="0.01"
              autoFocus
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0,00"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] focus:border-[#56F09A] text-lg font-extrabold tabular-nums text-[#F4F5F7] outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="redemption-reason-input" className="text-xs font-bold text-[#9CA3AF] block">
              Motivo / Descrição da Saída
            </label>
            <input
              id="redemption-reason-input"
              type="text"
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex: Pagamento à vista da viagem..."
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-medium text-[#F4F5F7]"
            />
          </div>

          {/* Anti-IOF Guard live feedback */}
          {iofPreview && parsedAmount > 0 && (
            <div
              data-testid="redemption-iof-radar"
              className={`rounded-2xl border p-3.5 text-xs space-y-1 tabular-nums ${
                iofPreview.hasIofWarning
                  ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                  : 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF]'
              }`}
            >
              {iofPreview.hasIofWarning ? (
                <div className="flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-amber-200">
                      Alerta Escudo Anti-IOF (&lt; 30 dias)
                    </p>
                    <p className="text-[11px]">
                      Livre de IOF hoje:{' '}
                      <strong className="text-[#F4F5F7]">
                        {formatCurrency(iofPreview.iofFreeAvailableNow, true)}
                      </strong>
                      . Parcela sujeita a ~{iofPreview.estimatedIofRatePct.toFixed(0)}% sobre o
                      rendimento (~{formatCurrency(iofPreview.estimatedIofFee, true)}).
                    </p>
                    {iofPreview.nextIofFreeDateISO && (
                      <p className="text-[11px] font-semibold text-amber-300">
                        Isenção de IOF em {iofPreview.daysUntilNextIofFree} dia(s) (
                        {iofPreview.nextIofFreeDateISO}).
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-[#56F09A]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Escudo Anti-IOF limpo: {formatCurrency(iofPreview.iofFreeAvailableNow, true)}{' '}
                    disponíveis sem incidência de IOF regressivo.
                  </span>
                </div>
              )}
            </div>
          )}

          {exceedsFatLimit && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200"
            >
              O valor excede a Gordura Sem Dor (
              {formatCurrency(shieldHealth.fatAvailableForWithdrawal, true)}). Use o botão
              Emergência (&lt;4m) se precisar acessar o Chão Intocável.
            </div>
          )}

          {/* Emergency < 4m warning + recovery lock notice */}
          {willBreachShieldFloor && mode !== 'shield_fat' && (
            <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmEmergencyBreach}
                onChange={(e) => setConfirmEmergencyBreach(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="block text-rose-100">
                  Atenção: Ativação Automática de Recuperação (100% Escudo)
                </strong>
                Confirmo que este resgate reduzirá o Escudo abaixo de{' '}
                {shieldHealth.shieldFloorMonths} meses (
                {formatCurrency(shieldHealth.shieldFloorAmount)}). Os próximos aportes mensais
                serão travados em 100% Escudo até recompor o chão.
              </span>
            </label>
          )}

          {/* Pote 3 Opportunity Cost 30y warning + checkbox */}
          {mode === 'wealth_extraordinary' && (
            <div className="rounded-2xl bg-amber-400/10 border border-amber-400/40 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start gap-2">
                <TrendingDown className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="tabular-nums">
                  <p className="font-bold text-amber-200">Custo de Oportunidade em 30 Anos</p>
                  <p className="text-[11px] text-[#F4F5F7] mt-0.5">
                    Sacando {formatCurrency(parsedAmount, true)} hoje, você deixa de acumular cerca
                    de{' '}
                    <strong data-testid="wealth-opportunity-cost-30y" className="text-amber-300">
                      {formatCurrency(opportunityCost30y, true)}
                    </strong>{' '}
                    reais em 30 anos (taxa real de {(DEFAULT_REAL_ANNUAL_RETURN_RATE * 100).toFixed(0)}
                    % a.a.).
                  </p>
                </div>
              </div>
              <label className="flex items-start gap-2 text-amber-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmOpportunityCost}
                  onChange={(e) => setConfirmOpportunityCost(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Estou ciente do impacto de longo prazo e confirmo o resgate extraordinário do Pote 3.
                </span>
              </label>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorMsg}</span>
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
              disabled={busy || exceedsFatLimit}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {busy ? 'Registrando...' : 'Confirmar Resgate'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
