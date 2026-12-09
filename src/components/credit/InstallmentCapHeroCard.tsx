import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  ConservativeBaseIncomeResult,
  CreditDebitScope,
  InstallmentCommitmentResult,
  InstallmentTrafficLight,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface InstallmentCapHeroCardProps {
  commitment: InstallmentCommitmentResult;
  conservativeBase: ConservativeBaseIncomeResult;
  scope: CreditDebitScope;
  partnerName?: string;
}

const TRAFFIC_LIGHT_META: Record<
  InstallmentTrafficLight,
  {
    label: string;
    shortZone: string;
    containerClass: string;
    badgeClass: string;
    barClass: string;
    textColor: string;
  }
> = {
  green: {
    label: 'Zona Verde · Confortável',
    shortZone: 'Verde (≤ 60% do teto)',
    containerClass: 'bg-[#26292E] border-[#56F09A]/40',
    badgeClass: 'bg-[#56F09A]/12 text-[#56F09A] border-[#56F09A]/35',
    barClass: 'bg-[#56F09A]',
    textColor: 'text-[#56F09A]',
  },
  yellow: {
    label: 'Zona Amarela · Atenção Moderada',
    shortZone: 'Amarelo (60%–85% do teto)',
    containerClass: 'bg-[#26292E] border-amber-400/40',
    badgeClass: 'bg-amber-400/12 text-amber-300 border-amber-400/35',
    barClass: 'bg-amber-400',
    textColor: 'text-amber-300',
  },
  orange: {
    label: 'Zona Laranja · Pré-Teto (17%–20%)',
    shortZone: 'Laranja (> 85% do teto)',
    containerClass: 'bg-[#26292E] border-orange-400/45',
    badgeClass: 'bg-orange-400/15 text-orange-300 border-orange-400/40',
    barClass: 'bg-orange-400',
    textColor: 'text-orange-300',
  },
  red: {
    label: 'Zona Vermelha · Teto Excedido / Bloqueado',
    shortZone: 'Vermelho (> 100% do teto)',
    containerClass: 'bg-rose-500/10 border-rose-500/45',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/45',
    barClass: 'bg-rose-500',
    textColor: 'text-rose-300',
  },
};

export const InstallmentCapHeroCard: React.FC<InstallmentCapHeroCardProps> = ({
  commitment,
  conservativeBase,
  scope,
  partnerName,
}) => {
  const meta = TRAFFIC_LIGHT_META[commitment.trafficLight];
  const incomePct = Number.isFinite(commitment.currentRatio)
    ? Number((commitment.currentRatio * 100).toFixed(1))
    : commitment.currentCommittedMonthly > 0
    ? 100
    : 0;
  const utilizationPct = Math.min(100, Math.max(0, Math.round(commitment.capUtilizationPct)));
  const remainingMargin = Math.max(0, commitment.remainingCapacityMonthly);
  const overflow = Math.max(0, commitment.overflowMonthly);
  const excludedTotal =
    (conservativeBase.excludedOneOffBonusOrExtra || 0) +
    (conservativeBase.excludedDefaultedShifts || 0);

  return (
    <section
      aria-label="Semáforo do Teto Fixo de 20%"
      className={`rounded-3xl border p-5 sm:p-6 space-y-5 transition-colors ${meta.containerClass}`}
    >
      {/* Top Row: Title + Traffic Light Status */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9CA3AF]">
            <ShieldCheck className={`w-4 h-4 ${meta.textColor}`} />
            <span>
              Teto Fixo de 20% sobre Renda Base Conservadora
              {scope === 'individual' && partnerName ? ` · Meu Espaço (${partnerName})` : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <span className="text-3xl sm:text-4xl font-black font-display tabular-nums text-[#F4F5F7]">
              {incomePct}%
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#9CA3AF] tabular-nums">
              comprometido ({formatCurrency(commitment.currentCommittedMonthly)} de{' '}
              <strong className="text-[#F4F5F7]">{formatCurrency(commitment.capAmountMonthly)}</strong>/mês)
            </span>
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold ${meta.badgeClass}`}
        >
          {commitment.trafficLight === 'green' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          {commitment.trafficLight === 'yellow' && <AlertTriangle className="w-4 h-4 shrink-0" />}
          {commitment.trafficLight === 'orange' && <AlertTriangle className="w-4 h-4 shrink-0" />}
          {commitment.trafficLight === 'red' && <AlertOctagon className="w-4 h-4 shrink-0" />}
          <span>{commitment.billShieldFrozen ? 'Escudo de Fatura Congelado' : meta.label}</span>
        </div>
      </div>

      {/* Escudo de Fatura Freeze Alert */}
      {commitment.billShieldFrozen && commitment.billShieldReason && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-500/12 border border-rose-500/45 flex items-start gap-3 text-xs text-rose-200"
        >
          <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-rose-200">Escudo de Fatura Ativo — Novos Parcelamentos Bloqueados</p>
            <p className="leading-relaxed text-rose-200/90">{commitment.billShieldReason}</p>
          </div>
        </div>
      )}

      {/* 3 Executive Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
          <div className="text-[11px] font-semibold text-[#9CA3AF]">
            Renda Base Conservadora
          </div>
          <div className="text-lg font-black font-display tabular-nums text-[#F4F5F7]">
            {formatCurrency(conservativeBase.conservativeBaseMonthly)}
            <span className="text-xs font-semibold text-[#9CA3AF]">/mês</span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] tabular-nums">
            Fixos {formatCurrency(conservativeBase.fixedSalaryAndStipendMonthly)} · Plantões{' '}
            {formatCurrency(conservativeBase.recurringShiftNetAverage)}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
          <div className="text-[11px] font-semibold text-[#9CA3AF]">
            Margem Livre no Teto (20%)
          </div>
          <div
            className={`text-lg font-black font-display tabular-nums ${
              overflow > 0 ? 'text-rose-400' : 'text-[#56F09A]'
            }`}
          >
            {overflow > 0
              ? `-${formatCurrency(overflow)}/mês`
              : `${formatCurrency(remainingMargin)}/mês`}
          </div>
          <p className="text-[11px] text-[#9CA3AF] tabular-nums">
            {overflow > 0
              ? 'Excesso acima do limite de 20%'
              : `Uso atual: ${commitment.capUtilizationPct.toFixed(0)}% da faixa dedicada`}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
          <div className="text-[11px] font-semibold text-[#9CA3AF]">
            Planos Ativos &amp; Base Blindada
          </div>
          <div className="text-lg font-black font-display tabular-nums text-[#F4F5F7]">
            {commitment.activePlansCount}{' '}
            <span className="text-xs font-semibold text-[#9CA3AF]">
              {commitment.activePlansCount === 1 ? 'parcelamento' : 'parcelamentos'}
            </span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] tabular-nums">
            {excludedTotal > 0
              ? `${formatCurrency(excludedTotal)} em bônus/calotes fora da base`
              : `Amostra conservadora de ${conservativeBase.monthsSampled} ciclo(s)`}
          </p>
        </div>
      </div>

      {/* 4-Zone Progress Bar (Verde 60% / Amarelo 85% / Laranja 100% / Vermelho >100%) */}
      <div className="space-y-2 pt-1">
        <div className="relative h-3.5 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
          {/* Zone Markers at 60% (12% income) and 85% (17% income) */}
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-[#F4F5F7]/35 z-10"
            style={{ left: '60%' }}
          />
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-orange-300/60 z-10"
            style={{ left: '85%' }}
          />
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${meta.barClass}`}
            style={{ width: `${utilizationPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
          <span>0% Livre</span>
          <span className="text-[#56F09A]">≤ 12% Verde (60% teto)</span>
          <span className="text-amber-300">12%–17% Amarelo</span>
          <span className="text-orange-300">17%–20% Laranja</span>
          <span className="text-rose-300">&gt; 20% Vermelho</span>
        </div>
      </div>
    </section>
  );
};
