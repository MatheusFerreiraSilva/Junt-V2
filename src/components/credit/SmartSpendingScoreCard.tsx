import React from 'react';
import { Award, CheckCircle2, PiggyBank, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import type {
  CreditDebitScope,
  EconomyVaultBreakdown,
  SmartSpendingGrade,
  SmartSpendingScoreResult,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface SmartSpendingScoreCardProps {
  smartSpendingScore: SmartSpendingScoreResult;
  economyVaultBreakdown: EconomyVaultBreakdown;
  scope: CreditDebitScope;
  partnerName?: string;
}

const GRADE_STYLE: Record<
  SmartSpendingGrade,
  {
    verdict: string;
    boxClass: string;
    textClass: string;
    barClass: string;
  }
> = {
  A: {
    verdict: 'Excelente · Caixa Protegido',
    boxClass: 'bg-[#56F09A]/15 border-[#56F09A]/45 text-[#56F09A]',
    textClass: 'text-[#56F09A]',
    barClass: 'bg-[#56F09A]',
  },
  B: {
    verdict: 'Saudável · Sob Controle',
    boxClass: 'bg-[#7182E3]/15 border-[#7182E3]/45 text-[#7182E3]',
    textClass: 'text-[#7182E3]',
    barClass: 'bg-[#7182E3]',
  },
  C: {
    verdict: 'Atenção · Margem Pressionada',
    boxClass: 'bg-amber-400/15 border-amber-400/45 text-amber-300',
    textClass: 'text-amber-300',
    barClass: 'bg-amber-400',
  },
  D: {
    verdict: 'Crítico · Priorizar Quitação',
    boxClass: 'bg-rose-500/15 border-rose-500/45 text-rose-300',
    textClass: 'text-rose-300',
    barClass: 'bg-rose-500',
  },
};

export const SmartSpendingScoreCard: React.FC<SmartSpendingScoreCardProps> = ({
  smartSpendingScore,
  economyVaultBreakdown,
  scope,
  partnerName,
}) => {
  const gradeMeta = GRADE_STYLE[smartSpendingScore.grade];

  const pillars = [
    {
      id: 'cap',
      label: 'Disciplina no Teto Fixo de 20%',
      score: smartSpendingScore.breakdown.installmentCapDisciplineScore,
      max: 30,
      accentClass: 'bg-[#56F09A]',
    },
    {
      id: 'frag',
      label: 'Controle de Pulverização',
      score: smartSpendingScore.breakdown.fragmentationControlScore,
      max: 20,
      accentClass: 'bg-[#7182E3]',
    },
    {
      id: 'arb',
      label: 'Cofre de Economia & Arbitragem',
      score: smartSpendingScore.breakdown.cashArbitrageScore,
      max: 20,
      accentClass: 'bg-[#56F09A]',
    },
    {
      id: 'vault',
      label: 'Cobertura do Cofre de Fatura 1x',
      score: smartSpendingScore.breakdown.billReserveComplianceScore,
      max: 30,
      accentClass: 'bg-[#7182E3]',
    },
  ];

  return (
    <section
      aria-label="Score Inteligente de Compras e Cofre de Economia"
      data-testid="smart-spending-score-card"
      className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-5"
    >
      {/* Top Row: Title + Grade A-D Emblem */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#383D47] pb-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#56F09A]/12 border border-[#56F09A]/35 text-[#56F09A] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <h3 className="text-base font-extrabold text-[#F4F5F7] font-display">
              Score Inteligente de Compras &amp; Cofre de Economia
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              {scope === 'individual' && partnerName
                ? `Visão individual de ${partnerName} · nota calculada sobre suas cotas de parcelas, faturas 1x e descontos conquistados.`
                : 'Avaliação contínua de disciplina no teto de 20%, controle de pulverização, reservas 1x e ganhos à vista.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 tabular-nums">
          <div className="text-right">
            <div
              data-testid="smart-spending-score-value"
              className="text-lg sm:text-xl font-black text-[#F4F5F7] font-display"
            >
              {smartSpendingScore.score}/100 pts
            </div>
            <div className={`text-xs font-semibold ${gradeMeta.textClass}`}>
              {gradeMeta.verdict}
            </div>
          </div>

          <div
            data-testid="smart-spending-grade"
            aria-label={`Nota ${smartSpendingScore.grade}`}
            className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-2xl font-black font-display shrink-0 ${gradeMeta.boxClass}`}
          >
            {smartSpendingScore.grade}
          </div>
        </div>
      </div>

      {/* Main Content: 4 Score Pillars + 3-Source Economy Vault */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: 4 Pillars */}
        <div className="lg:col-span-7 bg-[#1E2024] rounded-2xl border border-[#383D47] p-4 space-y-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#F4F5F7] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#56F09A]" />
              Composição do Score (4 Pilares)
            </span>
            <span className="text-[#9CA3AF] tabular-nums">
              Meta saudável: ≥ 70 pts (Nota A/B)
            </span>
          </div>

          <div className="space-y-3">
            {pillars.map((pillar) => {
              const pct = Math.min(100, Math.max(0, Math.round((pillar.score / pillar.max) * 100)));
              return (
                <div key={pillar.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[#D1D5DB] font-medium">{pillar.label}</span>
                    <span className="font-bold text-[#F4F5F7]">
                      {pillar.score}/{pillar.max} pts
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#2F333A] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${pillar.accentClass}`}
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: 3-Source Economy Vault */}
        <div className="lg:col-span-5 bg-[#1E2024] rounded-2xl border border-[#383D47] p-4 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-[#F4F5F7] flex items-center gap-1.5">
                <PiggyBank className="w-4 h-4 text-[#56F09A]" />
                Cofre de Economia
              </span>
              <p className="text-[11px] text-[#9CA3AF]">
                Ganho real acumulado em decisões inteligentes
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-[#56F09A] shrink-0" />
          </div>

          <div className="tabular-nums">
            <div className="text-[11px] font-semibold text-[#9CA3AF]">
              Total Economizado Acumulado
            </div>
            <div
              data-testid="economy-vault-total"
              className="text-2xl sm:text-3xl font-black text-[#56F09A] font-display tracking-tight"
            >
              {formatCurrency(economyVaultBreakdown.total)}
            </div>
            {(economyVaultBreakdown.cycleTotal ?? 0) > 0 && (
              <div
                data-testid="economy-vault-cycle-gain"
                className="text-[11px] font-semibold text-[#56F09A] mt-0.5"
              >
                Neste ciclo: +{formatCurrency(economyVaultBreakdown.cycleTotal ?? 0)}
              </div>
            )}
          </div>

          <div className="border-t border-[#383D47] pt-3 space-y-2 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9CA3AF]">Descontos à Vista / Pix (Pote 2A &amp; 1x)</span>
              <strong data-testid="economy-vault-cash" className="text-[#F4F5F7] font-bold">
                {formatCurrency(economyVaultBreakdown.cashDiscounts)}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9CA3AF]">Descontos em Antecipações</span>
              <strong data-testid="economy-vault-prepayment" className="text-[#F4F5F7] font-bold">
                {formatCurrency(economyVaultBreakdown.prepaymentDiscounts)}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9CA3AF]">Juros &amp; Custo Evitados</span>
              <strong data-testid="economy-vault-avoided" className="text-[#7182E3] font-bold">
                {formatCurrency(economyVaultBreakdown.avoidedInterest)}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Actionable Insights */}
      {smartSpendingScore.insights.length > 0 && (
        <ul className="border-t border-[#383D47] pt-3.5 space-y-1.5 text-xs text-[#D1D5DB]">
          {smartSpendingScore.insights.map((insight, idx) => (
            <li key={idx} className="flex items-start gap-2">
              {smartSpendingScore.grade === 'A' || smartSpendingScore.grade === 'B' ? (
                <Sparkles className="w-3.5 h-3.5 text-[#56F09A] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
              )}
              <span>{insight}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
