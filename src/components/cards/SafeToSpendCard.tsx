import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Gauge,
  ShieldAlert,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { EnvelopePaceStatus } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

const STATUS_LABEL_MAP: Record<EnvelopePaceStatus['status'], string> = {
  on_track: 'No Ritmo',
  caution: 'Atenção',
  over_pace: 'Acima do Ritmo',
};

const BUCKET_NAME_MAP: Record<string, string> = {
  groceries: 'Compra do Mês',
  routine: 'Rotina & Crédito 1x',
  buffer: 'Buffer de Imprevistos',
};

export const SafeToSpendCard: React.FC = () => {
  const { layer4SafeToSpend, applyLayer4AutoRebalance } = useFinance();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!layer4SafeToSpend) return null;

  const { dayProgress, reallocation, envelopes } = layer4SafeToSpend;
  const envelopeList: EnvelopePaceStatus[] = [
    envelopes.groceries,
    envelopes.routine,
    envelopes.buffer,
  ];

  const handleApplyRebalance = async () => {
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const applied = await applyLayer4AutoRebalance();
      if (applied) {
        setFeedback(
          `Rebalanceamento de ${formatCurrency(applied.totalReallocated, true)} aplicado dentro da Camada 4.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível aplicar o auto-balanceamento agora.'
      );
    } finally {
      setBusy(false);
    }
  };

  const statusTone =
    layer4SafeToSpend.overallStatus === 'over_pace'
      ? 'text-rose-400 border-rose-500/40 bg-rose-500/10'
      : layer4SafeToSpend.overallStatus === 'caution'
      ? 'text-amber-300 border-amber-500/40 bg-amber-500/10'
      : 'text-[#56F09A] border-[#56F09A]/30 bg-[#56F09A]/10';

  const dayCaption =
    dayProgress.cycleState === 'past'
      ? `Ciclo encerrado (${dayProgress.totalDaysInCycle} dias) · 0 dias restantes`
      : dayProgress.cycleState === 'future'
      ? `Ciclo futuro · ${dayProgress.totalDaysInCycle} dias previstos`
      : `Dia ${dayProgress.elapsedDays} de ${dayProgress.totalDaysInCycle} · ${dayProgress.daysRemaining} ${dayProgress.daysRemaining === 1 ? 'dia restante' : 'dias restantes'}`;

  return (
    <section
      data-testid="safe-to-spend-card"
      aria-label="Ritmo Safe-to-Spend da Camada 4"
      className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Gauge className="w-4 h-4 text-[#56F09A]" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#F4F5F7] font-display">
              Ritmo Safe-to-Spend · Camada 4 (15%)
            </h2>
            <span
              className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${statusTone}`}
            >
              {STATUS_LABEL_MAP[layer4SafeToSpend.overallStatus]}
            </span>
          </div>
          <p className="text-xs text-[#9CA3AF] tabular-nums">
            {dayCaption} · Teto Camada 4: {formatCurrency(layer4SafeToSpend.layer4CapAmount)}
            {layer4SafeToSpend.credit1xReservedTotal > 0 && (
              <>
                {' '}
                · Inclui {formatCurrency(layer4SafeToSpend.credit1xReservedTotal)} em Crédito 1x no Cofre
              </>
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] px-4 py-3 flex items-center justify-between lg:justify-end gap-5 tabular-nums">
          <div>
            <span className="text-[11px] font-semibold text-[#9CA3AF] block">
              Livre por Dia Hoje
            </span>
            <strong
              data-testid="safe-to-spend-daily"
              className="text-xl sm:text-2xl font-black text-[#56F09A]"
            >
              {formatCurrency(layer4SafeToSpend.totalDailySafeSpend)}/dia
            </strong>
          </div>
          <div className="h-8 w-px bg-[#383D47]" />
          <div className="text-right">
            <span className="text-[11px] font-semibold text-[#9CA3AF] block">
              Ritmo vs. Ideal
            </span>
            <strong
              className={`text-sm font-extrabold ${
                layer4SafeToSpend.totalPaceDelta >= 0 ? 'text-[#56F09A]' : 'text-rose-400'
              }`}
            >
              {layer4SafeToSpend.totalPaceDelta >= 0 ? '+' : ''}
              {formatCurrency(layer4SafeToSpend.totalPaceDelta)}
            </strong>
          </div>
        </div>
      </div>

      {/* 3 Layer-4 Envelopes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 tabular-nums">
        {envelopeList.map((env) => {
          const pct = Math.min(100, Math.max(0, env.utilizationPct ?? 0));
          const idealPct = Math.min(100, Math.max(0, dayProgress.elapsedRatio * 100));
          const barColor =
            env.status === 'over_pace'
              ? 'bg-rose-500'
              : env.status === 'caution'
              ? 'bg-amber-400'
              : env.bucket === 'groceries'
              ? 'bg-[#56F09A]'
              : env.bucket === 'routine'
              ? 'bg-[#7182E3]'
              : 'bg-[#56F09A]';

          return (
            <div
              key={env.bucket}
              data-testid={`safe-envelope-${env.bucket}`}
              className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[#F4F5F7]">
                    {env.label || BUCKET_NAME_MAP[env.bucket]}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF]">
                    {formatCurrency(env.spentToDate)} de {formatCurrency(env.allocatedBudget)}
                    {(env.credit1xReserved ?? 0) > 0 && (
                      <span> · 1x {formatCurrency(env.credit1xReserved ?? 0)}</span>
                    )}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-bold ${
                    env.status === 'over_pace'
                      ? 'text-rose-400'
                      : env.status === 'caution'
                      ? 'text-amber-300'
                      : 'text-[#56F09A]'
                  }`}
                >
                  {STATUS_LABEL_MAP[env.status]}
                </span>
              </div>

              {/* Progress bar + day pace marker */}
              <div className="relative h-2.5 rounded-md bg-[#26292E] border border-[#383D47] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${pct}%` }}
                />
                {dayProgress.cycleState === 'active' && (
                  <div
                    title={`Ritmo ideal do dia (${idealPct.toFixed(0)}%)`}
                    className="absolute top-0 bottom-0 w-0.5 bg-[#F4F5F7]/75"
                    style={{ left: `${idealPct}%` }}
                  />
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                <span>
                  Disponível:{' '}
                  <strong
                    className={
                      env.remainingBudget < 0 ? 'text-rose-400' : 'text-[#F4F5F7]'
                    }
                  >
                    {formatCurrency(env.remainingBudget)}
                  </strong>
                </span>
                <span>
                  <strong className="text-[#F4F5F7]">
                    {formatCurrency(env.dailySafeBudget)}
                  </strong>
                  /dia
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Auto-rebalance banner (strictly inside Layer 4) */}
      {reallocation.hasOverspend && (
        <div
          data-testid="layer4-rebalance-banner"
          className={`rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
            reallocation.remainingUncovered > 0.01
              ? 'bg-rose-500/10 border-rose-500/40'
              : 'bg-[#2F333A] border-[#7182E3]/50'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            {reallocation.remainingUncovered > 0.01 ? (
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <ArrowRightLeft className="w-4 h-4 text-[#7182E3] shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-bold text-[#F4F5F7]">
                Estouro na Camada 4 detectado ({formatCurrency(reallocation.totalOverspend)})
              </p>
              <p className="text-[#D1D5DB] tabular-nums">
                {reallocation.coveredByBuffer > 0 && (
                  <span>
                    Buffer absorve {formatCurrency(reallocation.coveredByBuffer)}
                    {reallocation.coveredBySibling > 0 ? ' · ' : ''}
                  </span>
                )}
                {reallocation.coveredBySibling > 0 && (
                  <span>
                    Irmão na Camada 4 absorve {formatCurrency(reallocation.coveredBySibling)}
                  </span>
                )}
                {reallocation.remainingUncovered > 0.01 && (
                  <span className="text-rose-300 font-semibold">
                    {reallocation.totalReallocated > 0 ? ' · ' : ''}
                    Saldo descoberto de {formatCurrency(reallocation.remainingUncovered)} reduzirá a Sobra / Camada 6.
                  </span>
                )}
              </p>
            </div>
          </div>

          {reallocation.canApplyRebalance && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleApplyRebalance()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#56F09A] hover:opacity-90 text-[#1E2024] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <ArrowRightLeft className="w-4 h-4" />
              <span>{busy ? 'Aplicando...' : 'Aplicar Auto-Balanceamento'}</span>
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="p-3 rounded-2xl bg-[#56F09A]/15 border border-[#56F09A]/40 text-[#56F09A] text-xs font-bold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
};
