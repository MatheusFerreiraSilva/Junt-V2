import React, { useMemo, useState } from 'react';
import { BarChart3, PieChart, TrendingUp } from 'lucide-react';
import { DonutChart } from '../DonutChart';
import { projectWealthCompoundCurve, type SmartMonthlyRoutingResult } from '../../domain/shieldEngine';
import type { GoalContribution, ThreePotsSummary } from '../../types/finance';
import { formatCompactCurrency, formatCurrency, formatShortMonthYear } from '../../utils/formatters';

export interface InvestmentChartsPanelProps {
  threePotsSummary: ThreePotsSummary;
  contributions: GoalContribution[];
  smartRouting: SmartMonthlyRoutingResult;
  monthlyInvestableBase: number;
  defaultAnnualRealRatePct?: number;
}

type ChartTabId = 'principal_vs_yield' | 'pots_distribution' | 'compound_50y';

export const InvestmentChartsPanel: React.FC<InvestmentChartsPanelProps> = ({
  threePotsSummary,
  contributions,
  smartRouting,
  monthlyInvestableBase,
  defaultAnnualRealRatePct = 8,
}) => {
  const [activeTab, setActiveTab] = useState<ChartTabId>('principal_vs_yield');

  const initialWealthMonthly = Math.max(
    500,
    Math.round(smartRouting.byPillar.wealth || monthlyInvestableBase * 0.25 || 1000)
  );
  const [simMonthlyContribution, setSimMonthlyContribution] = useState<number>(initialWealthMonthly);
  const [simAnnualRatePct, setSimAnnualRatePct] = useState<number>(defaultAnnualRealRatePct);

  const { shieldPot, dreamsPot, wealthPot, totalPortfolio } = threePotsSummary;

  // Tab 1: Monthly cumulative evolution (Principal vs Yield)
  const evolutionSeries = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const c of contributions) {
      if (!c || !(c.amount > 0)) continue;
      const monthKey = c.date?.slice(0, 7) || c.cycleId.replace('_', '-');
      byMonth.set(monthKey, (byMonth.get(monthKey) ?? 0) + c.amount);
    }

    const sortedMonths = Array.from(byMonth.keys()).sort();
    const totalYield = totalPortfolio.yieldEarned;

    if (sortedMonths.length === 0) {
      if (totalPortfolio.marketBalance <= 0) return [];
      return [
        {
          label: 'Atual',
          principal: totalPortfolio.principalContributed,
          yieldVal: Math.max(0, totalYield),
          total: totalPortfolio.marketBalance,
        },
      ];
    }

    const totalContribsSum = sortedMonths.reduce((s, m) => s + (byMonth.get(m) ?? 0), 0);
    const baselineOffset = Math.max(0, totalPortfolio.principalContributed - totalContribsSum);

    let runningPrincipal = baselineOffset;
    return sortedMonths.slice(-6).map((monthKey, idx, arr) => {
      runningPrincipal += byMonth.get(monthKey) ?? 0;
      const progress = arr.length > 1 ? (idx + 1) / arr.length : 1;
      const accruedYield = Math.max(0, Math.round(totalYield * progress * 100) / 100);
      return {
        label: /^\d{4}-\d{2}$/.test(monthKey) ? formatShortMonthYear(monthKey) : monthKey,
        principal: runningPrincipal,
        yieldVal: accruedYield,
        total: runningPrincipal + accruedYield,
      };
    });
  }, [contributions, totalPortfolio]);

  const maxEvoTotal = Math.max(1, ...evolutionSeries.map((p) => p.total));

  // Tab 2: Current vs Phase Target distribution
  const totalBalance = Math.max(totalPortfolio.marketBalance, 0);
  const potRows = [
    {
      label: 'Escudo D+0',
      currentValue: shieldPot.marketBalance,
      currentPct: totalBalance > 0 ? (shieldPot.marketBalance / totalBalance) * 100 : 0,
      targetPct: Math.round(smartRouting.appliedPillarRatios.shield * 100),
      color: '#56F09A',
    },
    {
      label: 'Sonhos & Bens',
      currentValue: dreamsPot.marketBalance,
      currentPct: totalBalance > 0 ? (dreamsPot.marketBalance / totalBalance) * 100 : 0,
      targetPct: Math.round(smartRouting.appliedPillarRatios.dreams * 100),
      color: '#7182E3',
    },
    {
      label: 'Patrimônio (30–50a)',
      currentValue: wealthPot.marketBalance,
      currentPct: totalBalance > 0 ? (wealthPot.marketBalance / totalBalance) * 100 : 0,
      targetPct: Math.round(smartRouting.appliedPillarRatios.wealth * 100),
      color: '#F5B95E',
    },
  ];

  // Tab 3: 10/20/30/50 Year Projection
  const compoundCurve = useMemo(
    () =>
      projectWealthCompoundCurve({
        initialBalance: wealthPot.marketBalance,
        initialPrincipal: wealthPot.principalContributed,
        monthlyContribution: simMonthlyContribution,
        annualRealRate: simAnnualRatePct / 100,
        horizonsYears: [10, 20, 30, 50],
      }),
    [wealthPot.marketBalance, wealthPot.principalContributed, simMonthlyContribution, simAnnualRatePct]
  );

  const horizonPoints = [10, 20, 30, 50]
    .map((y) => compoundCurve.milestones[y])
    .filter(Boolean);
  const maxCompoundTotal = Math.max(1, ...horizonPoints.map((p) => p.totalBalance));

  return (
    <section
      aria-label="Painel de gráficos de evolução e projeção"
      className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-5"
    >
      {/* Header & Interactive Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold font-display text-[#F4F5F7]">
            Análise Patrimonial &amp; Projeção Composta
          </h3>
          <p className="text-xs text-[#9CA3AF]">
            Acompanhe capital próprio vs. rendimentos, equilíbrio dos 3 Potes e horizonte de 50 anos.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Visualizações gráficas de investimentos"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-[#1E2024] border border-[#383D47]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'principal_vs_yield'}
            onClick={() => setActiveTab('principal_vs_yield')}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'principal_vs_yield'
                ? 'bg-[#2F333A] text-[#56F09A] border border-[#383D47]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Bolso vs. Juros</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pots_distribution'}
            onClick={() => setActiveTab('pots_distribution')}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'pots_distribution'
                ? 'bg-[#2F333A] text-[#56F09A] border border-[#383D47]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            <PieChart className="w-3.5 h-3.5" />
            <span>Distribuição 3 Potes</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'compound_50y'}
            onClick={() => setActiveTab('compound_50y')}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === 'compound_50y'
                ? 'bg-[#2F333A] text-[#56F09A] border border-[#383D47]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Curva 10–50 Anos</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Do Nosso Bolso vs Juros Ganhos */}
      {activeTab === 'principal_vs_yield' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5">
              <span className="text-[#9CA3AF] block">Do Nosso Bolso (Principal)</span>
              <strong className="text-base font-extrabold text-[#7182E3] block mt-0.5">
                {formatCurrency(totalPortfolio.principalContributed, true)}
              </strong>
            </div>
            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5">
              <span className="text-[#9CA3AF] block">Juros Ganhos Acumulados</span>
              <strong
                className={`text-base font-extrabold block mt-0.5 ${
                  totalPortfolio.yieldEarned >= 0 ? 'text-[#56F09A]' : 'text-rose-300'
                }`}
              >
                {totalPortfolio.yieldEarned >= 0 ? '+' : ''}
                {formatCurrency(totalPortfolio.yieldEarned, true)}
              </strong>
            </div>
            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5">
              <span className="text-[#9CA3AF] block">Rentabilidade s/ Bolso</span>
              <strong className="text-base font-extrabold text-[#F4F5F7] block mt-0.5">
                {totalPortfolio.yieldSharePct.toFixed(2).replace('.', ',')}%
              </strong>
            </div>
          </div>

          {evolutionSeries.length === 0 ? (
            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-6 text-center text-xs text-[#9CA3AF]">
              Registre seu primeiro aporte ou atualize o saldo real de um pote para visualizar a evolução entre capital aportado e juros ganhos.
            </div>
          ) : (
            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#F4F5F7]">Evolução Mensal Acumulada</span>
                <div className="flex items-center gap-4 text-[11px] text-[#9CA3AF]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#7182E3]" />
                    Do Nosso Bolso
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#56F09A]" />
                    Juros Ganhos
                  </span>
                </div>
              </div>

              <svg
                viewBox="0 0 600 180"
                className="w-full h-44 overflow-visible"
                role="img"
                aria-label="Gráfico de barras empilhadas Do Nosso Bolso versus Juros Ganhos"
              >
                {evolutionSeries.map((pt, idx) => {
                  const slotWidth = 600 / evolutionSeries.length;
                  const barWidth = Math.min(54, slotWidth * 0.52);
                  const x = idx * slotWidth + (slotWidth - barWidth) / 2;
                  const chartHeight = 132;
                  const baseLineY = 148;
                  const principalH = (pt.principal / maxEvoTotal) * chartHeight;
                  const yieldH = (pt.yieldVal / maxEvoTotal) * chartHeight;
                  return (
                    <g key={pt.label}>
                      <rect
                        x={x}
                        y={baseLineY - principalH}
                        width={barWidth}
                        height={Math.max(2, principalH)}
                        rx={4}
                        fill="#7182E3"
                      />
                      {yieldH > 0 && (
                        <rect
                          x={x}
                          y={baseLineY - principalH - yieldH}
                          width={barWidth}
                          height={Math.max(2, yieldH)}
                          rx={4}
                          fill="#56F09A"
                        />
                      )}
                      <text
                        x={x + barWidth / 2}
                        y={Math.max(12, baseLineY - principalH - yieldH - 6)}
                        textAnchor="middle"
                        fill="#9CA3AF"
                        fontSize="10"
                        fontWeight="700"
                      >
                        {formatCompactCurrency(pt.total)}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={168}
                        textAnchor="middle"
                        fill="#9CA3AF"
                        fontSize="11"
                        fontWeight="600"
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Distribuição dos 3 Potes Reais */}
      {activeTab === 'pots_distribution' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5 flex justify-center">
            <DonutChart
              data={[
                { label: 'Escudo D+0', value: shieldPot.marketBalance, color: '#56F09A' },
                { label: 'Sonhos & Bens', value: dreamsPot.marketBalance, color: '#7182E3' },
                { label: 'Patrimônio', value: wealthPot.marketBalance, color: '#F5B95E' },
              ]}
              size={220}
              thickness={36}
              centerTitle="Ativos Guardados"
              centerSubtitle="3 Potes Reais"
            />
          </div>

          <div className="lg:col-span-7 space-y-3">
            <p className="text-xs font-bold text-[#F4F5F7]">
              Distribuição Atual vs. Alvo de Aporte da Fase Ativa
            </p>
            {potRows.map((row) => (
              <div
                key={row.label}
                className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 space-y-2 text-xs tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#F4F5F7]">{row.label}</span>
                  <span className="text-[#9CA3AF]">
                    Atual: <strong className="text-[#F4F5F7]">{row.currentPct.toFixed(1)}%</strong> ({formatCurrency(row.currentValue)}) · Alvo da fase: <strong style={{ color: row.color }}>{row.targetPct}%</strong>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#26292E] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, row.currentPct))}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Projeção Composta 10, 20, 30 e 50 Anos (Pote 3) */}
      {activeTab === 'compound_50y' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#1E2024] border border-[#383D47] p-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <label htmlFor="sim-monthly-p3" className="font-bold text-[#9CA3AF]">
                  Aporte Mensal no Pote 3
                </label>
                <strong className="text-[#56F09A]">{formatCurrency(simMonthlyContribution)}/mês</strong>
              </div>
              <input
                id="sim-monthly-p3"
                type="range"
                min={200}
                max={25000}
                step={200}
                value={simMonthlyContribution}
                onChange={(e) => setSimMonthlyContribution(Number(e.target.value))}
                className="w-full accent-[#56F09A] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <label htmlFor="sim-rate-p3" className="font-bold text-[#9CA3AF]">
                  Rentabilidade Real Anual (acima da inflação)
                </label>
                <strong className="text-[#7182E3]">
                  {simAnnualRatePct.toFixed(1).replace('.', ',')}% a.a.
                </strong>
              </div>
              <input
                id="sim-rate-p3"
                type="range"
                min={4}
                max={15}
                step={0.5}
                value={simAnnualRatePct}
                onChange={(e) => setSimAnnualRatePct(Number(e.target.value))}
                className="w-full accent-[#7182E3] cursor-pointer"
              />
            </div>
          </div>

          {/* 4 Horizon Cards + Visual Bars */}
          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-4">
            <svg
              viewBox="0 0 600 175"
              className="w-full h-44 overflow-visible"
              role="img"
              aria-label="Projeção composta em 10, 20, 30 e 50 anos"
            >
              {horizonPoints.map((pt, idx) => {
                const slotWidth = 600 / horizonPoints.length;
                const barWidth = 58;
                const x = idx * slotWidth + (slotWidth - barWidth) / 2;
                const chartHeight = 126;
                const baseLineY = 144;
                const principalH = (pt.principalAccumulated / maxCompoundTotal) * chartHeight;
                const interestH = (pt.interestEarned / maxCompoundTotal) * chartHeight;
                return (
                  <g key={pt.year}>
                    <rect
                      x={x}
                      y={baseLineY - principalH}
                      width={barWidth}
                      height={Math.max(2, principalH)}
                      rx={4}
                      fill="#7182E3"
                    />
                    {interestH > 0 && (
                      <rect
                        x={x}
                        y={baseLineY - principalH - interestH}
                        width={barWidth}
                        height={Math.max(2, interestH)}
                        rx={4}
                        fill="#56F09A"
                      />
                    )}
                    <text
                      x={x + barWidth / 2}
                      y={Math.max(12, baseLineY - principalH - interestH - 6)}
                      textAnchor="middle"
                      fill="#F4F5F7"
                      fontSize="10"
                      fontWeight="700"
                    >
                      {formatCompactCurrency(pt.totalBalance)}
                    </text>
                    <text
                      x={x + barWidth / 2}
                      y={164}
                      textAnchor="middle"
                      fill="#9CA3AF"
                      fontSize="11"
                      fontWeight="700"
                    >
                      {pt.year} anos
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
              {horizonPoints.map((pt) => (
                <div
                  key={pt.year}
                  className="rounded-xl bg-[#26292E] border border-[#383D47] p-3 space-y-1"
                >
                  <span className="font-bold text-[#9CA3AF] block">{pt.year} Anos</span>
                  <strong className="text-sm font-black text-[#F4F5F7] block">
                    {formatCurrency(pt.totalBalance)}
                  </strong>
                  <span className="text-[11px] text-[#7182E3] block">
                    Bolso: {formatCurrency(pt.principalAccumulated)}
                  </span>
                  <span className="text-[11px] text-[#56F09A] block">
                    Juros: +{formatCurrency(pt.interestEarned)}
                  </span>
                  <span className="text-[10px] text-[#9CA3AF] block pt-0.5">
                    Renda passiva est.: {formatCurrency(pt.passiveMonthlyIncomeEstimate)}/mês
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
