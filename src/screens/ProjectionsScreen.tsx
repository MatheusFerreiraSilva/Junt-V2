import React, { useCallback, useState, useMemo } from 'react';
import { Sparkles, Shield, Activity, Layers, Calculator, Clock } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { BigPurchaseSimulatorModal } from '../components/modals/BigPurchaseSimulatorModal';
import { formatCurrency, formatCompactCurrency } from '../utils/formatters';
import { selectAnnualYield, selectTotalProtectedAssets } from '../utils/domainSelectors';
import type { ScreenId } from '../types/finance';

interface ProjectionsScreenProps {
  onNavigate?: (screen: ScreenId) => void;
}

export const ProjectionsScreen: React.FC<ProjectionsScreenProps> = ({ onNavigate }) => {
  const {
    state,
    totalSavedInPiggyBanks,
    totalMonthlyPiggyDeposits,
    waterfallResult,
    shieldMetrics,
    investmentRouting,
    v23MedicalShifts,
  } = useFinance();

  const [extraMonthlyDeposit, setExtraMonthlyDeposit] = useState<number>(0);
  const [selectedHorizon, setSelectedHorizon] = useState<number>(10);
  const [isBigPurchaseOpen, setIsBigPurchaseOpen] = useState<boolean>(false);

  const mandatoryDeposit = waterfallResult.mandatoryGoal.mandatoryGoalAmount;
  const baseMonthlyContribution =
    totalMonthlyPiggyDeposits > 0 ? totalMonthlyPiggyDeposits : mandatoryDeposit;
  const totalMonthlySavings = baseMonthlyContribution + extraMonthlyDeposit;

  const totalProtectedAssets = useMemo(
    () => selectTotalProtectedAssets(state, 'casal').totalProtected,
    [state]
  );
  const initialCapital = totalProtectedAssets > 0 ? totalProtectedAssets : totalSavedInPiggyBanks;

  const annualYieldPct = selectAnnualYield(state);
  const annualYield = annualYieldPct / 100;
  const monthlyYield = annualYield > -1 ? Math.pow(1 + annualYield, 1 / 12) - 1 : -0.01;

  const horizons = useMemo(() => [5, 10, 20, 30], []);

  const calculateFutureValue = useCallback(
    (years: number, monthly: number, currentInitial: number) => {
      const totalMonths = years * 12;
      let total = currentInitial * Math.pow(1 + monthlyYield, totalMonths);
      if (monthlyYield > 0) {
        total += monthly * ((Math.pow(1 + monthlyYield, totalMonths) - 1) / monthlyYield);
      } else {
        total += monthly * totalMonths;
      }
      return Math.round(total);
    },
    [monthlyYield]
  );

  const projections = useMemo(() => {
    return horizons.map((yrs) => {
      const fv = calculateFutureValue(yrs, totalMonthlySavings, initialCapital);
      const totalDeposited = initialCapital + totalMonthlySavings * yrs * 12;
      const earnings = Math.max(0, fv - totalDeposited);
      const passiveIncomeMonth = Math.round(fv * (annualYield / 12));

      return {
        years: yrs,
        futureValue: fv,
        totalDeposited,
        earnings,
        passiveIncomeMonth,
      };
    });
  }, [horizons, totalMonthlySavings, initialCapital, annualYield, calculateFutureValue]);

  const activeProj = projections.find((p) => p.years === selectedHorizon) || projections[1];
  const maxFV = projections[projections.length - 1].futureValue || 1;

  const scheduledShifts = v23MedicalShifts.filter((s) => s.status === 'scheduled');
  const pendingPayShifts = v23MedicalShifts.filter((s) => s.status === 'pending_payment');

  return (
    <div className="space-y-6 pb-20 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#F4F5F7] font-display">
            Projeções, Escudo & Fluxo Médico
          </h2>
          <p className="text-xs sm:text-sm text-[#9CA3AF]">
            Separação entre caixa disponível hoje, plantões a receber e construção patrimonial de{' '}
            {state.profile.partner1Name} & {state.profile.partner2Name}.
          </p>
        </div>
      </div>

      {/* Main Vision Banner */}
      <div className="relative overflow-hidden bg-[#26292E] border border-[#383D47] text-[#F4F5F7] rounded-3xl p-6 sm:p-8">
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full blur-3xl opacity-15"
          style={{ background: 'radial-gradient(circle, var(--accent-secondary), transparent 70%)' }}
        />
        <div className="relative max-w-2xl">
          <span className="text-xs font-semibold tracking-wider text-[var(--accent-secondary)] tabular-nums">
            Horizonte de {selectedHorizon} anos juntos
          </span>
          <div className="text-3xl sm:text-5xl font-black tabular-nums font-display my-2 text-[#F4F5F7]">
            {formatCurrency(activeProj.futureValue)}
          </div>
          <div className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed mt-1">
            Com aporte de{' '}
            <strong className="tabular-nums text-[#F4F5F7]">{formatCurrency(totalMonthlySavings)}/mês</strong>, esse
            patrimônio gera cerca de{' '}
            <strong className="text-[var(--accent-primary)] font-extrabold text-base tabular-nums">
              {formatCurrency(activeProj.passiveIncomeMonth)}/mês
            </strong>{' '}
            de renda passiva real.
          </div>
        </div>
      </div>

      {/* Plantões a Receber (Fluxo Futuro) + Calibração do Escudo */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-[#26292E] rounded-3xl p-5 border border-[#383D47] space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[var(--accent-secondary)]/15 text-[var(--accent-secondary)] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-bold text-[#F4F5F7] text-sm sm:text-base font-display">
                Plantões a Receber (Fluxo Futuro)
              </h3>
              <p className="text-[11px] text-[#9CA3AF]">
                Regime de competência — não entra no caixa livre antes do pagamento.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-3 rounded-2xl bg-[#2F333A] border border-[var(--accent-primary)]/30">
              <span className="text-[11px] text-[var(--accent-primary)] block">
                Caixa Livre Hoje
              </span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {formatCurrency(waterfallResult.liquidity.totalAvailableCash)}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-[#2F333A] border border-amber-500/30">
              <span className="text-[11px] text-amber-300 block">
                Realizados a Receber
              </span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {formatCurrency(waterfallResult.liquidity.pendingPaymentShiftsTotal)}
              </strong>
              <span className="text-[10px] text-[#9CA3AF] tabular-nums">
                {pendingPayShifts.length} plantão(ões)
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-[#2F333A] border border-[var(--accent-secondary)]/30">
              <span className="text-[11px] text-[var(--accent-secondary)] block">
                Agendados na Escala
              </span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {formatCurrency(waterfallResult.liquidity.scheduledShiftsTotal)}
              </strong>
              <span className="text-[10px] text-[#9CA3AF] tabular-nums">
                {scheduledShifts.length} plantão(ões)
              </span>
            </div>
          </div>
        </section>

        <section className="bg-[#26292E] rounded-3xl p-5 border border-[#383D47] space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-bold text-[#F4F5F7] text-sm sm:text-base font-display">
                Calibração do Escudo & 3 Pilares
              </h3>
              <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                Piso 4m ({formatCurrency(shieldMetrics.shieldFloorAmount)}) e Teto 10m (
                {formatCurrency(shieldMetrics.shieldTargetAmount)}) sem Fixos Canceláveis.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-3 rounded-2xl bg-[#2F333A] border border-[#383D47]">
              <span className="text-[11px] text-[#9CA3AF] block">
                Cobertura Atual
              </span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {shieldMetrics.currentCoverageMonths.toFixed(1)} meses
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-[#2F333A] border border-[#383D47]">
              <span className="text-[11px] text-[#9CA3AF] block">
                Base Essencial/mês
              </span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {formatCurrency(shieldMetrics.essentialMonthlyBase)}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-[#2F333A] border border-[var(--accent-primary)]/30">
              <span className="text-[11px] text-[var(--accent-primary)] block">
                Gordura p/ Sonhos
              </span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {formatCurrency(shieldMetrics.usableFatAmount)}
              </strong>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#9CA3AF] tabular-nums">
              <Layers className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              Roteamento mensal nos 3 Pilares ({formatCurrency(investmentRouting.totalInvestableAmount)})
            </span>
            <span className="font-bold text-[#F4F5F7] tabular-nums">
              {investmentRouting.goalAllocations.length} meta(s)
            </span>
          </div>

          {(() => {
            const shieldPace =
              investmentRouting.byPillar.shield + shieldMetrics.estimatedMonthlyYield;
            const monthsToFullTank = shieldMetrics.isTankFull
              ? 0
              : shieldPace > 0
              ? Math.ceil(shieldMetrics.missingToTargetAmount / shieldPace)
              : null;
            return (
              <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-[#9CA3AF]">
                  <Clock className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Previsão para Tanque Cheio ({shieldMetrics.shieldTargetMonths}m)
                </span>
                <strong className="font-bold text-[var(--accent-primary)] tabular-nums">
                  {shieldMetrics.isTankFull
                    ? '100% Completo Hoje'
                    : monthsToFullTank !== null
                    ? `${monthsToFullTank} ${monthsToFullTank === 1 ? 'mês' : 'meses'} (ritmo de ${formatCurrency(shieldPace)}/mês)`
                    : 'Defina aporte mensal no Escudo'}
                </strong>
              </div>
            );
          })()}
        </section>
      </div>

      {/* Big Purchase Simulator Shortcut Card */}
      <section className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[var(--accent-secondary)]" />
            <h3 className="font-bold text-[#F4F5F7] text-base font-display">
              Simulador de Grandes Compras (Carro, Imóvel, Viagem)
            </h3>
          </div>
          <p className="text-xs text-[#9CA3AF] tabular-nums">
            Teste parcelas, custos invisíveis e entrada usando sua Gordura Aproveitável de{' '}
            <strong className="text-[#F4F5F7]">{formatCurrency(shieldMetrics.usableFatAmount)}</strong> sem furar o Chão de {shieldMetrics.shieldFloorMonths}m.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (onNavigate) {
              onNavigate('installments');
            } else {
              setIsBigPurchaseOpen(true);
            }
          }}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
        >
          <Calculator className="w-4 h-4" />
          <span>Abrir Simulador &ldquo;Posso Comprar?&rdquo;</span>
        </button>
      </section>

      {/* Horizon Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {horizons.map((yrs) => {
          const isSelected = selectedHorizon === yrs;
          const p = projections.find((item) => item.years === yrs);
          return (
            <button
              key={yrs}
              type="button"
              onClick={() => setSelectedHorizon(yrs)}
              className={`min-h-[48px] p-3.5 rounded-2xl border text-center transition-all cursor-pointer ${
                isSelected
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[#1E2024]'
                  : 'border-[#383D47] hover:border-[#4A515E] bg-[#26292E] text-[#F4F5F7]'
              }`}
            >
              <div className={`text-xs font-bold tracking-wider tabular-nums ${isSelected ? 'text-[#1E2024]/80' : 'text-[#9CA3AF]'}`}>
                {yrs} anos
              </div>
              <div className="text-sm sm:text-base font-extrabold tabular-nums mt-0.5">
                {formatCompactCurrency(p?.futureValue || 0)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Visual Future Growth Chart */}
      <div className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-[#F4F5F7] text-base font-display">
            Curva de Crescimento Patrimonial
          </h3>
          <span className="text-xs text-[#9CA3AF] tabular-nums">
            Rendimento real estimado: {annualYieldPct}% a.a.
          </span>
        </div>

        <div className="grid grid-cols-4 gap-3 pt-6 pb-2 items-end h-56">
          {projections.map((item) => {
            const heightPct = Math.max(12, Math.round((item.futureValue / maxFV) * 100));
            const isSelected = item.years === selectedHorizon;

            return (
              <button
                key={item.years}
                type="button"
                onClick={() => setSelectedHorizon(item.years)}
                className="flex flex-col items-center h-full justify-end cursor-pointer group"
              >
                <div className="text-[11px] font-bold text-[#F4F5F7] tabular-nums mb-2 text-center">
                  {formatCompactCurrency(item.futureValue)}
                </div>

                <div
                  className={`w-full max-w-[64px] rounded-2xl transition-all duration-700 ease-out relative overflow-hidden flex flex-col justify-end p-1 ${
                    isSelected
                      ? 'bg-[var(--accent-primary)]'
                      : 'bg-[#2F333A] group-hover:bg-[#383D47]'
                  }`}
                  style={{ height: `${heightPct}%` }}
                >
                  <div className={`w-full rounded-xl h-2 mb-1 ${isSelected ? 'bg-[#1E2024]/20' : 'bg-[#F4F5F7]/10'}`} />
                </div>

                <div className={`mt-2 text-xs font-bold tabular-nums ${isSelected ? 'text-[var(--accent-primary)]' : 'text-[#9CA3AF]'}`}>
                  {item.years} anos
                </div>
              </button>
            );
          })}
        </div>

        <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-[#9CA3AF] block">Aportado pelo casal:</span>
            <span className="font-extrabold text-[#F4F5F7] text-sm tabular-nums">
              {formatCurrency(activeProj.totalDeposited)}
            </span>
          </div>
          <div>
            <span className="text-[#9CA3AF] block">Juros compostos gerados:</span>
            <span className="font-extrabold text-[var(--accent-primary)] text-sm tabular-nums">
              +{formatCurrency(activeProj.earnings)}
            </span>
          </div>
          <div>
            <span className="text-[#9CA3AF] block">Renda passiva estimada:</span>
            <span className="font-extrabold text-[var(--accent-secondary)] text-sm tabular-nums">
              {formatCurrency(activeProj.passiveIncomeMonth)}/mês
            </span>
          </div>
        </div>
      </div>

      {/* Extra Deposit Simulator */}
      <div className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[var(--accent-secondary)]" />
          <h3 className="font-bold text-[#F4F5F7] text-base font-display">
            Simulador de Aporte Extra nos 3 Pilares
          </h3>
        </div>
        <p className="text-xs text-[#9CA3AF]">
          Base atual de aportes:{' '}
          <strong className="tabular-nums text-[#F4F5F7]">
            {formatCurrency(baseMonthlyContribution)}/mês
          </strong>
          . Ajuste o aporte extra mensal para projetar o impacto composto:
        </p>

        <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-[#9CA3AF] tabular-nums">
              Aporte extra mensal: <strong className="text-[var(--accent-primary)]">+{formatCurrency(extraMonthlyDeposit)}</strong>
            </span>
            <span className="text-[#F4F5F7] font-bold tabular-nums">
              Total mensal: {formatCurrency(totalMonthlySavings)}
            </span>
          </div>

          <input
            type="range"
            min="0"
            max="5000"
            step="100"
            value={extraMonthlyDeposit}
            onChange={(e) => setExtraMonthlyDeposit(parseInt(e.target.value, 10))}
            aria-label="Aporte extra mensal"
            className="w-full accent-[var(--accent-primary)]"
          />

          <div className="flex items-center gap-2 flex-wrap pt-1">
            {[0, 500, 1000, 2000, 3000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setExtraMonthlyDeposit(val)}
                className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                  extraMonthlyDeposit === val
                    ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                    : 'bg-[#2F333A] text-[#F4F5F7] border border-[#383D47] hover:border-[#4A515E]'
                }`}
              >
                +{formatCurrency(val)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <BigPurchaseSimulatorModal
        isOpen={isBigPurchaseOpen}
        onClose={() => setIsBigPurchaseOpen(false)}
      />
    </div>
  );
};
