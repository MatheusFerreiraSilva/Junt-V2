import React from 'react';
import { AlertTriangle, CheckCircle2, Radar } from 'lucide-react';
import {
  FRAGMENTATION_MAX_ACTIVE_PLANS,
  MICRO_INSTALLMENT_CAP_SHARE_THRESHOLD,
} from '../../domain/creditDebitEngine';
import { InstallmentCommitmentResult } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface FragmentationRadarCardProps {
  commitment: InstallmentCommitmentResult;
}

export const FragmentationRadarCard: React.FC<FragmentationRadarCardProps> = ({
  commitment,
}) => {
  const isAlert = commitment.fragmentationAlert;
  const microSharePct = Number((commitment.microInstallmentsShareOfCap * 100).toFixed(1));
  const thresholdPct = Math.round(MICRO_INSTALLMENT_CAP_SHARE_THRESHOLD * 100);

  return (
    <section
      aria-label="Radar de Pulverização de Parcelas"
      className={`rounded-3xl p-5 sm:p-6 border space-y-4 ${
        isAlert
          ? 'bg-amber-500/10 border-amber-500/45'
          : 'bg-[#26292E] border-[#383D47]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-2xl border flex items-center justify-center shrink-0 ${
              isAlert
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                : 'bg-[#2F333A] border-[#383D47] text-[#56F09A]'
            }`}
          >
            <Radar className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <h3 className="text-base font-extrabold text-[#F4F5F7] font-display">
              Radar de Pulverização
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Monitora excesso de compras parceladas simultâneas (&gt; {FRAGMENTATION_MAX_ACTIVE_PLANS}) e micro-parcelas (&lt; 3% da renda) tomando &gt; {thresholdPct}% do teto.
            </p>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold ${
            isAlert
              ? 'bg-amber-500/15 text-amber-300 border-amber-400/40'
              : 'bg-[#56F09A]/12 text-[#56F09A] border-[#56F09A]/35'
          }`}
        >
          {isAlert ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Pulverização Detectada</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Carteira Concentrada</span>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
          <div className="text-[11px] font-semibold text-[#9CA3AF]">
            Parcelamentos Ativos Simultâneos
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-xl font-black font-display tabular-nums ${
                commitment.activePlansCount > FRAGMENTATION_MAX_ACTIVE_PLANS
                  ? 'text-amber-300'
                  : 'text-[#F4F5F7]'
              }`}
            >
              {commitment.activePlansCount}
            </span>
            <span className="text-xs text-[#9CA3AF] tabular-nums">
              / máx. recomendado {FRAGMENTATION_MAX_ACTIVE_PLANS}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
          <div className="text-[11px] font-semibold text-[#9CA3AF]">
            Micro-Parcelas (&lt; 3% da Renda Base)
          </div>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-xl font-black font-display tabular-nums ${
                microSharePct > thresholdPct ? 'text-amber-300' : 'text-[#F4F5F7]'
              }`}
            >
              {microSharePct}%
            </span>
            <span className="text-xs text-[#9CA3AF] tabular-nums">
              do teto ({formatCurrency(commitment.microInstallmentsMonthlyTotal)}/mês · máx {thresholdPct}%)
            </span>
          </div>
        </div>
      </div>

      {isAlert ? (
        <ul className="space-y-1.5 text-xs text-amber-200 border-t border-amber-500/30 pt-3">
          {commitment.fragmentationReasons.map((reason, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-[#9CA3AF]">
          Quantidade de planos e participação de micro-parcelas estão dentro da faixa disciplinada; evite parcelar itens cotidianos abaixo de 1,5% da Renda Base.
        </p>
      )}
    </section>
  );
};
