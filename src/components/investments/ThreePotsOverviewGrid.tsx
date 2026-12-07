import React from 'react';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUp,
  Calculator,
  CheckCircle2,
  Compass,
  Edit3,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { ShieldHealthResult, SmartMonthlyRoutingResult } from '../../domain/shieldEngine';
import type {
  Goal,
  GoalPillar,
  InvestmentAllocationPolicy,
  ThreePotsSummary,
  WealthCpfRebalanceCompass,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export interface ThreePotsOverviewGridProps {
  threePotsSummary: ThreePotsSummary;
  shieldHealth: ShieldHealthResult;
  smartRouting: SmartMonthlyRoutingResult;
  goals: Goal[];
  wealthCompass: WealthCpfRebalanceCompass;
  policy?: InvestmentAllocationPolicy;
  mandatoryMonthlyAmount: number;
  onOpenDepositModal: (goal?: Goal) => void;
  onOpenMarkToMarket: (potType: GoalPillar) => void;
  onOpenNewDreamModal: () => void;
  onOpenCompleteDreamPurchase: (goal: Goal) => void;
  onOpenSimulateDream?: (goal: Goal) => void;
  onOpenEditGoal?: (goal: Goal) => void;
  onDeleteGoal?: (goal: Goal) => void;
  onMoveDreamPriority?: (goal: Goal, direction: 'up' | 'down') => void;
  onClearTemporaryFocus?: () => void;
  onOpenPillarTransfer?: (fromPot: GoalPillar) => void;
  onOpenWealthCompass?: () => void;
  onOpenRedeemWealth?: () => void;
  onQuickRouteDeposit?: (goalId: string, amount: number) => void;
  busyAction?: boolean;
}

function formatSignedCurrency(val: number): string {
  const prefix = val >= 0 ? '+' : '';
  return `${prefix}${formatCurrency(val, true)}`;
}

export const ThreePotsOverviewGrid: React.FC<ThreePotsOverviewGridProps> = ({
  threePotsSummary,
  shieldHealth,
  smartRouting,
  goals,
  wealthCompass,
  policy,
  mandatoryMonthlyAmount,
  onOpenDepositModal,
  onOpenMarkToMarket,
  onOpenNewDreamModal,
  onOpenCompleteDreamPurchase,
  onOpenSimulateDream,
  onOpenEditGoal,
  onDeleteGoal,
  onMoveDreamPriority,
  onClearTemporaryFocus,
  onOpenPillarTransfer,
  onOpenWealthCompass,
  onOpenRedeemWealth,
  onQuickRouteDeposit,
  busyAction = false,
}) => {
  const { shieldPot, dreamsPot, wealthPot, totalPortfolio } = threePotsSummary;

  const dreamGoals = goals
    .filter((g) => g.pillar === 'dreams')
    .sort((a, b) => {
      const pa = a.priorityOrder ?? Number.MAX_SAFE_INTEGER;
      const pb = b.priorityOrder ?? Number.MAX_SAFE_INTEGER;
      if (pa !== pb) return pa - pb;
      return (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31');
    });

  const shieldGoal = goals.find((g) => g.pillar === 'shield');
  const wealthGoal = goals.find((g) => g.pillar === 'wealth');
  const yieldAcceleratorActive = shieldHealth.isFloorSecured && dreamGoals.length > 0;
  const focusedDreamId =
    policy?.mode === 'temporary_focus' ? policy.temporaryFocusGoalId : null;

  return (
    <section aria-label="Consolidado e Grid dos 3 Potes Reais" className="space-y-4">
      {/* Consolidated Portfolio Summary Card */}
      <div className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="text-xs font-bold text-[#9CA3AF] block">
            Patrimônio Total · Ativos Guardados nos 3 Potes
          </span>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h3
              data-testid="portfolio-total-balance"
              className="text-2xl sm:text-3xl font-black font-display text-[#F4F5F7] tabular-nums"
            >
              {formatCurrency(totalPortfolio.marketBalance, true)}
            </h3>
            <span className="text-xs text-[#9CA3AF] tabular-nums">
              Do Nosso Bolso:{' '}
              <strong className="text-[#F4F5F7]">
                {formatCurrency(totalPortfolio.principalContributed, true)}
              </strong>{' '}
              · Juros Acumulados:{' '}
              <strong
                className={
                  totalPortfolio.yieldEarned >= 0 ? 'text-[#56F09A]' : 'text-rose-300'
                }
              >
                {formatSignedCurrency(totalPortfolio.yieldEarned)}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenPillarTransfer && (
            <button
              type="button"
              onClick={() => onOpenPillarTransfer('shield')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#7182E3] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#7182E3]" />
              <span>Remanejar Entre Potes</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenDepositModal(shieldGoal)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:opacity-90 transition-opacity"
          >
            <Plus className="w-4 h-4" />
            <span>
              + Registrar Aporte (10% · {formatCurrency(mandatoryMonthlyAmount)})
            </span>
          </button>
        </div>
      </div>

      {/* 3 Real Pots Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* POT 1: SHIELD */}
        <article
          data-testid="pot-card-shield"
          className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#56F09A]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Pote 1 · Escudo D+0</span>
                </div>
                <p className="text-[11px] text-[#9CA3AF]">
                  Cofre único automático · {shieldPot.recommendedInstrument}
                </p>
              </div>
              <span className="text-xs font-bold tabular-nums text-[#F4F5F7]">
                {shieldHealth.coverageMonths.toFixed(1).replace('.', ',')}m
              </span>
            </div>

            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 space-y-2 tabular-nums">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-[#9CA3AF]">Saldo Real Líquido</span>
                <strong
                  data-testid="pot-balance-shield"
                  className="text-lg font-black text-[#F4F5F7]"
                >
                  {formatCurrency(shieldPot.marketBalance, true)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9CA3AF]">Do Nosso Bolso</span>
                <strong data-testid="pot-principal-shield" className="text-[#F4F5F7]">
                  {formatCurrency(shieldPot.principalContributed, true)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9CA3AF]">Juros Ganhos</span>
                <strong
                  data-testid="pot-yield-shield"
                  className={
                    shieldPot.yieldEarned >= 0 ? 'text-[#56F09A]' : 'text-rose-300'
                  }
                >
                  {formatSignedCurrency(shieldPot.yieldEarned)}
                </strong>
              </div>
            </div>

            <div className="text-xs text-[#9CA3AF] space-y-1 tabular-nums">
              <p>
                Roteamento do mês:{' '}
                <strong className="text-[#F4F5F7]">
                  {formatCurrency(smartRouting.byPillar.shield, true)}
                </strong>{' '}
                ({Math.round(smartRouting.appliedPillarRatios.shield * 100)}%)
              </p>
              <p>
                {shieldHealth.isTankFull
                  ? 'Tanque cheio (10m): aportes mensais zerados automaticamente.'
                  : `Faltam ${formatCurrency(shieldHealth.missingToTargetAmount)} para 10 meses.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#383D47]">
            <button
              type="button"
              data-testid="mtm-btn-shield"
              onClick={() => onOpenMarkToMarket('shield')}
              className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#56F09A] text-xs font-bold text-[#F4F5F7] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#56F09A]" />
              <span>Atualizar Saldo Real</span>
            </button>
            {shieldGoal && smartRouting.byPillar.shield > 0 && onQuickRouteDeposit && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  onQuickRouteDeposit(shieldGoal.id || 'vault_shield', smartRouting.byPillar.shield)
                }
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#56F09A]/15 border border-[#56F09A]/40 text-xs font-bold text-[#56F09A] whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Aportar {formatCurrency(smartRouting.byPillar.shield)}
              </button>
            )}
          </div>
        </article>

        {/* POT 2: DREAMS & PROJECTS */}
        <article
          data-testid="pot-card-dreams"
          className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#7182E3]">
                  <Target className="w-4 h-4 shrink-0" />
                  <span>Pote 2 · Sonhos &amp; Bens</span>
                </div>
                <p className="text-[11px] text-[#9CA3AF]">
                  Pote consolidado · Fila 1º → 2º → 3º
                </p>
              </div>
              {yieldAcceleratorActive && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#56F09A]/15 border border-[#56F09A]/40 text-[10px] font-bold text-[#56F09A] whitespace-nowrap">
                  <Sparkles className="w-3 h-3" />
                  Acelerador de Juros Ativo
                </span>
              )}
            </div>

            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 space-y-2 tabular-nums">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-[#9CA3AF]">Saldo Real Líquido</span>
                <strong
                  data-testid="pot-balance-dreams"
                  className="text-lg font-black text-[#F4F5F7]"
                >
                  {formatCurrency(dreamsPot.marketBalance, true)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9CA3AF]">Do Nosso Bolso</span>
                <strong data-testid="pot-principal-dreams" className="text-[#F4F5F7]">
                  {formatCurrency(dreamsPot.principalContributed, true)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9CA3AF]">Juros Ganhos</span>
                <strong
                  data-testid="pot-yield-dreams"
                  className={
                    dreamsPot.yieldEarned >= 0 ? 'text-[#56F09A]' : 'text-rose-300'
                  }
                >
                  {formatSignedCurrency(dreamsPot.yieldEarned)}
                </strong>
              </div>
              <div className="pt-2 border-t border-[#383D47] space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#9CA3AF]">Livre para Sonhos (Fila)</span>
                  <strong
                    data-testid="pot-dreams-free-queue"
                    className="text-[#F4F5F7]"
                  >
                    {formatCurrency(
                      dreamsPot.dreamsFreeForQueueBalance ?? dreamsPot.marketBalance,
                      true
                    )}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#9CA3AF]">Carimbado em Compras Programadas (2A)</span>
                  <strong
                    data-testid="pot-dreams-programmed-locked"
                    className="text-[#7182E3]"
                  >
                    {formatCurrency(dreamsPot.programmedPurchaseLockedBalance ?? 0, true)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Priority Queue */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#9CA3AF]">
                  Fila de Prioridade ({dreamGoals.length})
                </span>
                <button
                  type="button"
                  onClick={onOpenNewDreamModal}
                  className="text-[11px] font-bold text-[#7182E3] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Novo Sonho</span>
                </button>
              </div>

              {dreamGoals.length === 0 ? (
                <p className="text-xs text-[#9CA3AF] rounded-xl bg-[#1E2024] border border-[#383D47] p-3">
                  Nenhum sonho na fila. Sem sonhos ativos, o motor direciona automaticamente a fatia para Escudo e Patrimônio.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                  {dreamGoals.map((dream, index) => {
                    const pct =
                      dream.targetAmount > 0
                        ? Math.min(100, (dream.currentAmount / dream.targetAmount) * 100)
                        : 0;
                    const layerLabel =
                      dream.dreamLiquidityLayer === 'medium_term_fixed'
                        ? 'Camada 2B · IPCA/LCI'
                        : 'Camada 2A · D+0';
                    const isFocused = Boolean(dream.id && focusedDreamId === dream.id);
                    return (
                      <div
                        key={dream.id || dream.title}
                        data-testid={dream.id ? `dream-item-${dream.id}` : undefined}
                        className="rounded-xl bg-[#1E2024] border border-[#383D47] p-2.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-[#F4F5F7] truncate">
                              {index + 1}º · {dream.title}
                            </p>
                            <p className="text-[10px] text-[#9CA3AF] tabular-nums">
                              {layerLabel}
                              {dream.adjustForIpca
                                ? ` · IPCA (+${(dream.annualIpcaRatePct ?? 4.5)
                                    .toFixed(1)
                                    .replace('.', ',')}%)`
                                : ''}
                              {' · '}
                              {formatCurrency(dream.currentAmount)} /{' '}
                              {formatCurrency(dream.targetAmount)} ({pct.toFixed(0)}%)
                            </p>
                            {isFocused && (
                              <div className="mt-1 flex items-center gap-2 text-[10px]">
                                <span
                                  data-testid="dream-active-focus-badge"
                                  className="font-bold text-[#56F09A] inline-flex items-center gap-1"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  Modo Foco Ativo (
                                  {Math.round(((policy?.temporaryFocusRatio ?? 0.75) || 0.75) * 100)}
                                  %)
                                </span>
                                {onClearTemporaryFocus && (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={onClearTemporaryFocus}
                                    className="font-bold text-[#9CA3AF] hover:text-[#F4F5F7] underline cursor-pointer"
                                  >
                                    Desativar Foco
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {onMoveDreamPriority && dreamGoals.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={index === 0 || busyAction}
                                  onClick={() => onMoveDreamPriority(dream, 'up')}
                                  title={`Subir prioridade de ${dream.title}`}
                                  aria-label={`Subir prioridade de ${dream.title}`}
                                  className="w-7 h-7 rounded-lg bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer disabled:opacity-35"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === dreamGoals.length - 1 || busyAction}
                                  onClick={() => onMoveDreamPriority(dream, 'down')}
                                  title={`Descer prioridade de ${dream.title}`}
                                  aria-label={`Descer prioridade de ${dream.title}`}
                                  className="w-7 h-7 rounded-lg bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer disabled:opacity-35"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </>
                            )}
                            {onOpenSimulateDream && (
                              <button
                                type="button"
                                onClick={() => onOpenSimulateDream(dream)}
                                title={`Simular ${dream.title}`}
                                aria-label={`Simular compra de ${dream.title}`}
                                className="w-7 h-7 rounded-lg bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#7182E3] hover:border-[#7182E3] cursor-pointer"
                              >
                                <Calculator className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onOpenEditGoal && (
                              <button
                                type="button"
                                onClick={() => onOpenEditGoal(dream)}
                                title={`Editar ${dream.title}`}
                                aria-label={`Editar ${dream.title}`}
                                className="w-7 h-7 rounded-lg bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            )}
                            {onDeleteGoal && dream.id && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => onDeleteGoal(dream)}
                                title={`Excluir ${dream.title}`}
                                aria-label={`Excluir ${dream.title}`}
                                className="w-7 h-7 rounded-lg bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-rose-300 cursor-pointer disabled:opacity-35"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="h-1.5 rounded-full bg-[#26292E] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#7182E3]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onOpenDepositModal(dream)}
                            className="text-[11px] font-bold text-[#56F09A] hover:underline cursor-pointer"
                          >
                            Aportar
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenCompleteDreamPurchase(dream)}
                            className="text-[11px] font-bold text-[#7182E3] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Concluir Compra</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#383D47]">
            <button
              type="button"
              data-testid="mtm-btn-dreams"
              onClick={() => onOpenMarkToMarket('dreams')}
              className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#7182E3] text-xs font-bold text-[#F4F5F7] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#7182E3]" />
              <span>Atualizar Saldo Real</span>
            </button>
            {onOpenPillarTransfer && (
              <button
                type="button"
                onClick={() => onOpenPillarTransfer('dreams')}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#7182E3] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#7182E3]" />
                <span>Remanejar</span>
              </button>
            )}
          </div>
        </article>

        {/* POT 3: WEALTH & FREEDOM (30-50 YEARS) */}
        <article
          data-testid="pot-card-wealth"
          className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  <span>Pote 3 · Patrimônio (30–50 Anos)</span>
                </div>
                <p className="text-[11px] text-[#9CA3AF]">
                  Longo prazo · {wealthPot.recommendedInstrument}
                </p>
              </div>
              <Compass className="w-4 h-4 text-amber-300 shrink-0" />
            </div>

            <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 space-y-2 tabular-nums">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-[#9CA3AF]">Saldo Real Líquido</span>
                <strong
                  data-testid="pot-balance-wealth"
                  className="text-lg font-black text-[#F4F5F7]"
                >
                  {formatCurrency(wealthPot.marketBalance, true)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9CA3AF]">Do Nosso Bolso</span>
                <strong data-testid="pot-principal-wealth" className="text-[#F4F5F7]">
                  {formatCurrency(wealthPot.principalContributed, true)}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#9CA3AF]">Juros / Valorização</span>
                <strong
                  data-testid="pot-yield-wealth"
                  className={
                    wealthPot.yieldEarned >= 0 ? 'text-[#56F09A]' : 'text-rose-300'
                  }
                >
                  {formatSignedCurrency(wealthPot.yieldEarned)}
                </strong>
              </div>
            </div>

            {/* CPF Balance 50/50 + Rebalancing Compass without selling */}
            <div
              data-testid="wealth-compass-summary"
              className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2 tabular-nums">
                <span className="font-bold text-[#F4F5F7]">
                  Equilíbrio por CPF ({wealthCompass.targetPartnerAPct.toFixed(0)}/
                  {wealthCompass.targetPartnerBPct.toFixed(0)})
                </span>
                <span className="text-[11px] text-[#9CA3AF]">
                  {wealthCompass.partnerAName}: {wealthCompass.partnerACurrentPct.toFixed(0)}% ·{' '}
                  {wealthCompass.partnerBName}: {wealthCompass.partnerBCurrentPct.toFixed(0)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#26292E] overflow-hidden flex">
                <div
                  className="h-full bg-[#56F09A]"
                  style={{ width: `${Math.min(100, Math.max(0, wealthCompass.partnerACurrentPct))}%` }}
                />
                <div
                  className="h-full bg-[#7182E3]"
                  style={{ width: `${Math.min(100, Math.max(0, wealthCompass.partnerBCurrentPct))}%` }}
                />
              </div>
              <p className="text-[11px] text-[#9CA3AF]">
                Próximo aporte sugerido no CPF de{' '}
                <strong data-testid="wealth-compass-next-partner" className="text-[#56F09A]">
                  {wealthCompass.recommendedNextDepositPartnerName}
                </strong>
                {wealthCompass.recommendedNextAssetClass ? (
                  <>
                    {' '}
                    · Classe prioritária sem venda:{' '}
                    <strong data-testid="wealth-compass-next-class" className="text-[#F4F5F7]">
                      {wealthCompass.recommendedNextAssetClass}
                    </strong>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#383D47]">
            <button
              type="button"
              data-testid="mtm-btn-wealth"
              onClick={() => onOpenMarkToMarket('wealth')}
              className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-amber-300 text-xs font-bold text-[#F4F5F7] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-300" />
              <span>Atualizar Saldo Real</span>
            </button>
            {onOpenWealthCompass && (
              <button
                type="button"
                onClick={onOpenWealthCompass}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-amber-300 text-xs font-bold text-amber-300 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Bússola CPF &amp; Classes</span>
              </button>
            )}
            {onOpenRedeemWealth && (
              <button
                type="button"
                disabled={wealthPot.marketBalance <= 0}
                onClick={onOpenRedeemWealth}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-rose-400/60 text-xs font-bold text-rose-300 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-40 transition-colors"
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Resgate Extraordinário</span>
              </button>
            )}
            {wealthGoal && smartRouting.byPillar.wealth > 0 && onQuickRouteDeposit && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  onQuickRouteDeposit(wealthGoal.id || 'vault_wealth', smartRouting.byPillar.wealth)
                }
                className="min-h-[40px] px-3 py-2 rounded-xl bg-amber-400/15 border border-amber-400/40 text-xs font-bold text-amber-300 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Aportar {formatCurrency(smartRouting.byPillar.wealth)}
              </button>
            )}
          </div>
        </article>
      </div>
    </section>
  );
};
