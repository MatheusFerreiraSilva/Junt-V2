import React from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { SmartMonthlyRoutingResult, ShieldHealthResult } from '../../domain/shieldEngine';
import type { Goal, InvestmentAllocationPolicy, InvestmentTimelineETA } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export interface InvestmentPhaseBannerProps {
  shieldHealth: ShieldHealthResult;
  smartRouting: SmartMonthlyRoutingResult;
  investmentPolicy: InvestmentAllocationPolicy;
  eta: InvestmentTimelineETA;
  goals: Goal[];
  onOpenRedeemFat?: () => void;
  onClearTemporaryFocus?: () => void;
}

const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

function formatEtaMonthYear(isoDate: string | null): string {
  if (!isoDate) return 'Sem previsão';
  const match = isoDate.match(/^(\d{4})-(\d{2})/);
  if (!match) return isoDate;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const label = MONTH_SHORT_PT[monthIdx] || match[2];
  return `${label}/${year}`;
}

function formatMonthsLabel(months: number | null): string {
  if (months === null) return 'Defina um aporte mensal';
  if (months <= 0) return 'Concluído';
  return months === 1 ? 'falta 1 mês' : `faltam ${months} meses`;
}

type CanonicalUiPhase =
  | 'phase_a_building_floor'
  | 'phase_b_growing_to_tank'
  | 'phase_c_full_tank'
  | 'emergency_recovery'
  | 'cost_expansion_rebalance'
  | 'temporary_focus';

function resolveUiPhase(
  shieldHealth: ShieldHealthResult,
  smartRouting: SmartMonthlyRoutingResult,
  policy: InvestmentAllocationPolicy
): CanonicalUiPhase {
  if (smartRouting.appliedMode === 'temporary_focus' || policy.mode === 'temporary_focus') {
    if (!shieldHealth.isBelowEmergencyFloor && !shieldHealth.effectiveRecoveryMode) {
      return 'temporary_focus';
    }
  }
  if (shieldHealth.phase === 'cost_expansion_rebalance') {
    return 'cost_expansion_rebalance';
  }
  if (
    smartRouting.appliedMode === 'emergency_recovery' ||
    shieldHealth.phase === 'emergency_recovery' ||
    (shieldHealth.effectiveRecoveryMode && shieldHealth.hasUnresolvedFloorBreach)
  ) {
    return 'emergency_recovery';
  }
  if (
    shieldHealth.phase === 'emergency_floor_building' ||
    shieldHealth.phase === 'phase_a_building_floor' ||
    shieldHealth.isBelowEmergencyFloor
  ) {
    return 'phase_a_building_floor';
  }
  if (
    shieldHealth.phase === 'shield_building' ||
    shieldHealth.phase === 'phase_b_growing_to_tank' ||
    !shieldHealth.isTankFull
  ) {
    return 'phase_b_growing_to_tank';
  }
  return 'phase_c_full_tank';
}

export const InvestmentPhaseBanner: React.FC<InvestmentPhaseBannerProps> = ({
  shieldHealth,
  smartRouting,
  investmentPolicy,
  eta,
  goals,
  onOpenRedeemFat,
  onClearTemporaryFocus,
}) => {
  const uiPhase = resolveUiPhase(shieldHealth, smartRouting, investmentPolicy);
  const focusedGoal = investmentPolicy.temporaryFocusGoalId
    ? goals.find((g) => g.id === investmentPolicy.temporaryFocusGoalId)
    : undefined;

  const pct = (r: number) => `${Math.round(r * 100)}%`;
  const phaseARatio = investmentPolicy.phaseRatios?.phaseA ?? { shield: 1, dreams: 0, wealth: 0 };
  const phaseBRatio = investmentPolicy.phaseRatios?.phaseB ?? { shield: 0.5, dreams: 0.25, wealth: 0.25 };
  const phaseCRatio = investmentPolicy.phaseRatios?.phaseC ?? { shield: 0, dreams: 0.75, wealth: 0.25 };
  const bNoDreamShield = Math.round((phaseBRatio.shield + phaseBRatio.dreams) * 100);
  const bNoDreamWealth = Math.round(phaseBRatio.wealth * 100);
  const cNoDreamWealth = Math.round((phaseCRatio.wealth + phaseCRatio.dreams) * 100);
  const cNoDreamShield = Math.round(phaseCRatio.shield * 100);

  const phaseMeta: Record<
    CanonicalUiPhase,
    {
      title: string;
      subtitle: string;
      badgeLabel: string;
      borderClass: string;
      accentClass: string;
      Icon: React.FC<{ className?: string }>;
    }
  > = {
    phase_a_building_floor: {
      title: `Fase Pré-${shieldHealth.shieldFloorMonths} Meses — Foco no Chão Intocável (${pct(phaseARatio.shield)} Escudo)`,
      subtitle:
        phaseARatio.shield >= 0.999
          ? 'Todo aporte mensal protege primeiro a base essencial de 4 meses antes de liberar Sonhos e Patrimônio.'
          : `Regra personalizada ativa na Fase A: ${pct(phaseARatio.shield)} Escudo / ${pct(phaseARatio.dreams)} Sonhos / ${pct(phaseARatio.wealth)} Patrimônio.`,
      badgeLabel:
        phaseARatio.shield >= 0.999
          ? 'Chão Intocável · 100% Escudo'
          : `Chão Intocável · ${Math.round(phaseARatio.shield * 100)} / ${Math.round(phaseARatio.dreams * 100)} / ${Math.round(phaseARatio.wealth * 100)}`,
      borderClass: 'border-amber-400/40',
      accentClass: 'text-amber-300',
      Icon: ShieldAlert,
    },
    phase_b_growing_to_tank: {
      title: `Fase de Crescimento (${shieldHealth.shieldFloorMonths}m–${shieldHealth.shieldTargetMonths}m) — Reserva + Liquidez Sem Dor`,
      subtitle: smartRouting.usedDreamsFallback
        ? `Sem sonhos ativos na fila: roteamento automático ajustado para ${bNoDreamShield}% Escudo e ${bNoDreamWealth}% Patrimônio.`
        : `Chão blindado! Aportes divididos em ${pct(phaseBRatio.shield)} Escudo, ${pct(phaseBRatio.dreams)} Sonhos e ${pct(phaseBRatio.wealth)} Patrimônio com rendimentos acelerando o Sonho #1.`,
      badgeLabel: smartRouting.usedDreamsFallback
        ? `Fallback Ativo · ${bNoDreamShield} / 0 / ${bNoDreamWealth}`
        : `Crescimento · ${Math.round(phaseBRatio.shield * 100)} / ${Math.round(phaseBRatio.dreams * 100)} / ${Math.round(phaseBRatio.wealth * 100)}`,
      borderClass: 'border-[#7182E3]/45',
      accentClass: 'text-[#7182E3]',
      Icon: TrendingUp,
    },
    phase_c_full_tank: {
      title: `Tanque Cheio (${shieldHealth.shieldTargetMonths}m+) — Escudo Completo, Aportes em Sonhos & Patrimônio`,
      subtitle: smartRouting.usedDreamsFallback
        ? `Tanque de ${shieldHealth.shieldTargetMonths} meses completo e sem sonhos ativos: ${cNoDreamWealth}% dos aportes constroem o Patrimônio de 30–50 anos.`
        : `Escudo saturado (${pct(phaseCRatio.shield)} de aportes novos): ${pct(phaseCRatio.dreams)} vão para Sonhos & Bens e ${pct(phaseCRatio.wealth)} para Patrimônio & Liberdade.`,
      badgeLabel: smartRouting.usedDreamsFallback
        ? `Tanque Cheio · ${cNoDreamShield} / 0 / ${cNoDreamWealth}`
        : `Tanque Cheio · ${Math.round(phaseCRatio.shield * 100)} / ${Math.round(phaseCRatio.dreams * 100)} / ${Math.round(phaseCRatio.wealth * 100)}`,
      borderClass: 'border-[#56F09A]/50',
      accentClass: 'text-[#56F09A]',
      Icon: ShieldCheck,
    },
    emergency_recovery: {
      title: 'Modo Recuperação de Emergência — Recompondo Chão de 4 Meses (100% Escudo)',
      subtitle:
        'O Escudo foi acionado abaixo do piso de segurança. Novos aportes são travados em 100% Escudo até retornar aos 4 meses.',
      badgeLabel: 'Recuperação · 100% Escudo',
      borderClass: 'border-rose-500/45',
      accentClass: 'text-rose-300',
      Icon: AlertTriangle,
    },
    cost_expansion_rebalance: {
      title: 'Reajuste Suave de Padrão de Vida — Recompondo Novo Chão (65/25/10)',
      subtitle: smartRouting.usedDreamsFallback
        ? 'A média móvel do custo essencial subiu sem saque no Escudo. Fallback ativo: 90% Escudo / 10% Patrimônio.'
        : 'O custo essencial subiu sem retirada de emergência: o motor recompõe o novo piso sem congelar Sonhos (65/25/10).',
      badgeLabel: smartRouting.usedDreamsFallback ? 'Reajuste · 90 / 0 / 10' : 'Reajuste · 65 / 25 / 10',
      borderClass: 'border-amber-400/45',
      accentClass: 'text-amber-300',
      Icon: Clock,
    },
    temporary_focus: {
      title: `Modo Foco Temporário Ativo${focusedGoal ? ` — ${focusedGoal.title}` : ''}`,
      subtitle:
        'Direcionamento temporário para concluir um objetivo prioritário, retornando ao piloto automático ao bater a meta.',
      badgeLabel: 'Foco Temporário',
      borderClass: 'border-[#7182E3]/50',
      accentClass: 'text-[#7182E3]',
      Icon: Target,
    },
  };

  const activeMeta = phaseMeta[uiPhase];
  const PhaseIcon = activeMeta.Icon;
  const topDreamEta = eta.dreamsEta[0] ?? null;

  return (
    <section
      aria-label="Banner da fase ativa e previsão de metas"
      className={`rounded-3xl bg-[#26292E] border ${activeMeta.borderClass} p-5 sm:p-6 space-y-5`}
    >
      {/* Top Row: Active Phase + Pain-Free Liquidity Callout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <PhaseIcon className={`w-4 h-4 shrink-0 ${activeMeta.accentClass}`} />
              <span className={activeMeta.accentClass}>{activeMeta.badgeLabel}</span>
              <span aria-hidden="true" className="text-[#6B7280]">
                ·
              </span>
              <span className="text-[#9CA3AF] tabular-nums">
                Aporte mensal base: {formatCurrency(eta.monthlyInvestableUsed, true)}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold font-display text-[#F4F5F7] text-balance">
              {activeMeta.title}
            </h3>
            <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed">
              {activeMeta.subtitle}
            </p>
          </div>

          {uiPhase === 'temporary_focus' && onClearTemporaryFocus && (
            <div>
              <button
                type="button"
                onClick={onClearTemporaryFocus}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#2F333A] border border-[#7182E3]/50 hover:border-[#7182E3] text-xs font-bold text-[#F4F5F7] cursor-pointer transition-colors"
              >
                Desativar Foco Temporário
              </button>
            </div>
          )}

          {shieldHealth.isTankFull && (
            <div
              data-testid="shield-full-tank-banner"
              className="rounded-2xl bg-[#56F09A]/10 border border-[#56F09A]/40 px-4 py-3 flex items-center gap-2.5 text-xs"
            >
              <Sparkles className="w-4 h-4 text-[#56F09A] shrink-0" />
              <span className="font-bold text-[#56F09A]">
                Tanque Cheio de {shieldHealth.shieldTargetMonths} meses concluído!
              </span>
              <span className="text-[#F4F5F7] hidden sm:inline">
                Aportes mensais cortados para 0% no Pote 1 e 100% redirecionados para Sonhos &amp; Patrimônio.
              </span>
            </div>
          )}
        </div>

        {/* Pain-Free Liquidity Card */}
        <div className="lg:col-span-5 rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <span className="text-xs font-bold text-[#9CA3AF] block">
              Disponível para Resgate Sem Dor
            </span>
            <strong
              data-testid="pain-free-liquidity-value"
              className="text-2xl sm:text-3xl font-black text-[#56F09A] tabular-nums block font-display"
            >
              {formatCurrency(shieldHealth.fatAvailableForWithdrawal, true)}
            </strong>
            <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
              Todo valor acima dos {shieldHealth.shieldFloorMonths} meses de piso — tanto da gordura 4m–10m quanto dos rendimentos pós-10m — pode ser usado sem dor.
            </p>
          </div>

          {shieldHealth.fatAvailableForWithdrawal > 0 && onOpenRedeemFat && (
            <button
              type="button"
              onClick={onOpenRedeemFat}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2F333A] border border-[#56F09A]/40 hover:border-[#56F09A] text-xs font-bold text-[#56F09A] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Resgatar Gordura Sem Dor</span>
            </button>
          )}
        </div>
      </div>

      {/* Multiphase ETA Timeline Strip */}
      <div
        aria-label="Linha do tempo preditiva de metas"
        className="grid grid-cols-1 md:grid-cols-3 gap-3"
      >
        {/* ETA 1: Chão 4m */}
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#9CA3AF]">
              <Calendar className="w-3.5 h-3.5 text-[#56F09A] shrink-0" />
              <span>Chão {shieldHealth.shieldFloorMonths} Meses</span>
            </div>
            <p className="text-sm font-extrabold text-[#F4F5F7] tabular-nums">
              {eta.floor4mEta.isAlreadyReached
                ? 'Concluído'
                : eta.floor4mEta.estimatedDateISO
                ? `Previsto para ${formatEtaMonthYear(eta.floor4mEta.estimatedDateISO)}`
                : 'Aguardando aporte'}
            </p>
            <p className="text-[11px] text-[#9CA3AF] tabular-nums">
              Alvo: {formatCurrency(eta.floor4mEta.targetAmount)} ·{' '}
              {formatMonthsLabel(eta.floor4mEta.monthsRemaining)}
            </p>
          </div>
          {eta.floor4mEta.isAlreadyReached && (
            <CheckCircle2 className="w-4 h-4 text-[#56F09A] shrink-0 mt-0.5" />
          )}
        </div>

        {/* ETA 2: Tanque Cheio 10m */}
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#9CA3AF]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#56F09A] shrink-0" />
              <span>Tanque Cheio {shieldHealth.shieldTargetMonths} Meses</span>
            </div>
            <p className="text-sm font-extrabold text-[#F4F5F7] tabular-nums">
              {eta.fullTank10mEta.isAlreadyReached
                ? 'Concluído'
                : eta.fullTank10mEta.estimatedDateISO
                ? `Previsto para ${formatEtaMonthYear(eta.fullTank10mEta.estimatedDateISO)}`
                : 'Aguardando aporte'}
            </p>
            <p className="text-[11px] text-[#9CA3AF] tabular-nums">
              Alvo: {formatCurrency(eta.fullTank10mEta.targetAmount)} ·{' '}
              {formatMonthsLabel(eta.fullTank10mEta.monthsRemaining)}
            </p>
          </div>
          {eta.fullTank10mEta.isAlreadyReached && (
            <CheckCircle2 className="w-4 h-4 text-[#56F09A] shrink-0 mt-0.5" />
          )}
        </div>

        {/* ETA 3: Sonho #1 da Fila */}
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#9CA3AF]">
              <Target className="w-3.5 h-3.5 text-[#7182E3] shrink-0" />
              <span className="truncate">
                Sonho #1: {topDreamEta ? topDreamEta.title : 'Fila vazia'}
              </span>
            </div>
            {topDreamEta ? (
              <>
                <p className="text-sm font-extrabold text-[#F4F5F7] tabular-nums">
                  {topDreamEta.isAlreadyReached
                    ? 'Concluído'
                    : topDreamEta.estimatedDateISO
                    ? `Previsto para ${formatEtaMonthYear(topDreamEta.estimatedDateISO)}`
                    : 'Aguardando aporte'}
                </p>
                <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                  {formatMonthsLabel(topDreamEta.monthsRemaining)}
                  {topDreamEta.acceleratedMonthsSaved > 0 ? (
                    <span className="text-[#56F09A] font-bold">
                      {' '}
                      · Acelerador economiza {topDreamEta.acceleratedMonthsSaved}{' '}
                      {topDreamEta.acceleratedMonthsSaved === 1 ? 'mês' : 'meses'}
                    </span>
                  ) : null}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-extrabold text-[#F4F5F7]">Nenhum sonho ativo</p>
                <p className="text-[11px] text-[#9CA3AF]">
                  75% Escudo / 25% Patrimônio até atingir 10m
                </p>
              </>
            )}
          </div>
          {topDreamEta?.isAlreadyReached && (
            <CheckCircle2 className="w-4 h-4 text-[#56F09A] shrink-0 mt-0.5" />
          )}
        </div>
      </div>
    </section>
  );
};
