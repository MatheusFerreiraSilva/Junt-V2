import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  Calendar,
  CheckCircle2,
  Compass,
  Edit3,
  Lock,
  Plus,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { DonutChart } from '../components/DonutChart';
import { PartnerMonogram } from '../components/PartnerMonogram';
import { BigPurchaseSimulatorModal } from '../components/modals/BigPurchaseSimulatorModal';
import { roundMoney } from '../domain/waterfallEngine';
import type { BigPurchaseAssetType } from '../domain/shieldEngine';
import type { Goal, GoalContribution, GoalPillar } from '../types/finance';
import { formatCurrency } from '../utils/formatters';

interface GoalsScreenProps {
  onOpenDepositModal?: (bankId: string) => void;
}

const PILLAR_META: Record<
  GoalPillar,
  { label: string; shortLabel: string; description: string; color: string }
> = {
  shield: {
    label: 'Pilar 1 · Escudo de Segurança',
    shortLabel: 'Escudo',
    description: 'Reserva calibrada pelo Custo Essencial Real de 3 meses, sem Fixos Canceláveis.',
    color: '#56F09A',
  },
  dreams: {
    label: 'Pilar 2 · Sonhos & Bens',
    shortLabel: 'Sonhos & Bens',
    description: 'Viagens, troca de carro, entrada de imóvel e aquisições planejadas sem dívida cara.',
    color: '#7182E3',
  },
  wealth: {
    label: 'Pilar 3 · Patrimônio & Liberdade',
    shortLabel: 'Patrimônio',
    description: 'Acumulação de longo prazo e independência financeira do casal.',
    color: '#F59E0B',
  },
};

function formatContributionSource(source: GoalContribution['source']): string {
  if (source === 'cycle_surplus') return 'Sobra do Mês';
  if (source === 'partner_allowance_sweep') return 'Aporte Extra';
  return '10% da Renda';
}

export const GoalsScreen: React.FC<GoalsScreenProps> = () => {
  const {
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    v23Goals,
    v23GoalContributions,
    shieldMetrics,
    investmentRouting,
    waterfallResult,
    activeBudgetCycle,
    myAllowanceWallet,
    createV23Goal,
    updateV23Goal,
    deleteV23Goal,
    contributeToV23Goal,
    updateV23GoalContribution,
    deleteV23GoalContribution,
    updateGoalContribution,
    deleteGoalContribution,
    withdrawFromV23Goal,
  } = useFinance();

  const editGoalContribution = updateGoalContribution ?? updateV23GoalContribution;
  const removeGoalContribution = deleteGoalContribution ?? deleteV23GoalContribution;

  const [activePillar, setActivePillar] = useState<GoalPillar>('shield');

  // Big Purchase Simulator modal state
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [simulatorGoal, setSimulatorGoal] = useState<Goal | null>(null);
  const [simulatorAsset, setSimulatorAsset] = useState<BigPurchaseAssetType | undefined>(undefined);

  // Unified Action Modal (Deposit / Withdraw / Create / Edit Goal)
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionTab, setActionTab] = useState<'move' | 'goal'>('move');
  const [moveMode, setMoveMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [moveGoalId, setMoveGoalId] = useState<string>('');
  const [moveAmountStr, setMoveAmountStr] = useState<string>('');
  const [moveSource, setMoveSource] = useState<GoalContribution['source']>('mandatory_10_percent');
  const [confirmBelowFloor, setConfirmBelowFloor] = useState(false);

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalPillar, setGoalPillar] = useState<GoalPillar>('dreams');
  const [goalTargetStr, setGoalTargetStr] = useState('');
  const [goalCurrentStr, setGoalCurrentStr] = useState('0');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalWeightStr, setGoalWeightStr] = useState('25');

  const [busyAction, setBusyAction] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // Edit / Delete Contribution state
  const [editingContrib, setEditingContrib] = useState<GoalContribution | null>(null);
  const [editContribGoalId, setEditContribGoalId] = useState('');
  const [editContribAmountStr, setEditContribAmountStr] = useState('');
  const [editContribSource, setEditContribSource] =
    useState<GoalContribution['source']>('mandatory_10_percent');
  const [editContribDate, setEditContribDate] = useState('');
  const [editContribNote, setEditContribNote] = useState('');
  const [editContribError, setEditContribError] = useState<string | null>(null);
  const [confirmDeleteContribId, setConfirmDeleteContribId] = useState<string | null>(null);
  const [busyContribId, setBusyContribId] = useState<string | null>(null);

  const goalsByPillar = useMemo(() => {
    const grouped: Record<GoalPillar, Goal[]> = {
      shield: [],
      dreams: [],
      wealth: [],
    };
    for (const g of v23Goals) {
      grouped[g.pillar]?.push(g);
    }
    return grouped;
  }, [v23Goals]);

  const pillarTotals = useMemo(
    () => ({
      shield: goalsByPillar.shield.reduce((s, g) => s + Math.max(0, g.currentAmount || 0), 0),
      dreams: goalsByPillar.dreams.reduce((s, g) => s + Math.max(0, g.currentAmount || 0), 0),
      wealth: goalsByPillar.wealth.reduce((s, g) => s + Math.max(0, g.currentAmount || 0), 0),
    }),
    [goalsByPillar]
  );

  const allocationByGoalId = useMemo(() => {
    const map = new Map<string, (typeof investmentRouting.goalAllocations)[number]>();
    for (const alloc of investmentRouting.goalAllocations) {
      map.set(alloc.goalId, alloc);
    }
    return map;
  }, [investmentRouting.goalAllocations]);

  const goalTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of v23Goals) {
      if (g.id) map.set(g.id, g.title);
    }
    const shieldGoal = v23Goals.find((g) => g.pillar === 'shield');
    if (shieldGoal) {
      if (!map.has('goal_escudo_principal')) map.set('goal_escudo_principal', shieldGoal.title);
      if (!map.has('vault_shield')) map.set('vault_shield', shieldGoal.title);
    } else {
      map.set('vault_shield', 'Escudo de Segurança');
    }
    const wealthGoal = v23Goals.find((g) => g.pillar === 'wealth');
    if (wealthGoal) {
      if (!map.has('vault_wealth')) map.set('vault_wealth', wealthGoal.title);
    }
    return map;
  }, [v23Goals]);

  // Shield dual-threshold bar percentages
  const shieldMaxScale = Math.max(
    shieldMetrics.shieldTargetAmount,
    shieldMetrics.currentShieldBalance,
    1
  );
  const floorMarkerPct =
    shieldMaxScale > 0
      ? Math.min(100, (shieldMetrics.shieldFloorAmount / shieldMaxScale) * 100)
      : 40;
  const targetMarkerPct =
    shieldMaxScale > 0
      ? Math.min(100, (shieldMetrics.shieldTargetAmount / shieldMaxScale) * 100)
      : 100;
  const currentFillPct =
    shieldMaxScale > 0
      ? Math.min(100, (shieldMetrics.currentShieldBalance / shieldMaxScale) * 100)
      : 0;

  const optionalSurplusRouted =
    activeBudgetCycle.surplusRouting === 'goals'
      ? Math.max(0, waterfallResult.closingLedgers.closingSurplus)
      : 0;
  const extraSweeps = Math.max(0, myAllowanceWallet.sweptToSharedGoals || 0);

  const openSimulator = (goal?: Goal | null, asset?: BigPurchaseAssetType) => {
    setSimulatorGoal(goal ?? null);
    setSimulatorAsset(asset);
    setSimulatorOpen(true);
  };

  const openMoveModal = (goal?: Goal, direction: 'deposit' | 'withdraw' = 'deposit') => {
    setFeedbackError(null);
    setActionTab('move');
    setMoveMode(direction);
    setMoveGoalId(goal?.id || v23Goals[0]?.id || 'goal_escudo_principal');
    setMoveAmountStr('');
    setMoveSource('mandatory_10_percent');
    setConfirmBelowFloor(false);
    setActionModalOpen(true);
  };

  const openCreateGoalModal = (defaultPillar: GoalPillar = activePillar) => {
    setFeedbackError(null);
    setActionTab('goal');
    setEditingGoalId(null);
    setGoalTitle('');
    setGoalPillar(defaultPillar);
    setGoalTargetStr('');
    setGoalCurrentStr('0');
    setGoalDeadline('');
    setGoalWeightStr('25');
    setActionModalOpen(true);
  };

  const openEditGoalModal = (goal: Goal) => {
    setFeedbackError(null);
    setActionTab('goal');
    setEditingGoalId(goal.id || null);
    setGoalTitle(goal.title);
    setGoalPillar(goal.pillar);
    setGoalTargetStr(String(goal.targetAmount));
    setGoalCurrentStr(String(goal.currentAmount));
    setGoalDeadline(goal.deadline || '');
    setGoalWeightStr(String(goal.autoAllocateWeight ?? 25));
    setActionModalOpen(true);
  };

  const selectedMoveGoal = v23Goals.find((g) => g.id === moveGoalId) || null;
  const parsedMoveAmount = roundMoney(
    Math.max(0, parseFloat(moveAmountStr.replace(',', '.')) || 0)
  );
  const willBreachShieldFloor =
    moveMode === 'withdraw' &&
    selectedMoveGoal?.pillar === 'shield' &&
    parsedMoveAmount > 0 &&
    shieldMetrics.currentShieldBalance - parsedMoveAmount <
      shieldMetrics.shieldFloorAmount - 0.005;

  const handleSubmitMove = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackMsg(null);
    if (!moveGoalId) {
      setFeedbackError('Selecione um objetivo.');
      return;
    }
    if (parsedMoveAmount <= 0) {
      setFeedbackError('Informe um valor maior que zero.');
      return;
    }
    setBusyAction(true);
    try {
      if (moveMode === 'deposit') {
        await contributeToV23Goal(moveGoalId, parsedMoveAmount, moveSource);
        setFeedbackMsg(`Aporte de ${formatCurrency(parsedMoveAmount)} registrado com sucesso.`);
      } else {
        await withdrawFromV23Goal(moveGoalId, parsedMoveAmount, {
          allowBelowShieldFloor: confirmBelowFloor,
        });
        setFeedbackMsg(`Resgate de ${formatCurrency(parsedMoveAmount)} registrado.`);
      }
      setActionModalOpen(false);
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Não foi possível concluir a movimentação.');
    } finally {
      setBusyAction(false);
    }
  };

  const openEditContribModal = (contrib: GoalContribution) => {
    setEditContribError(null);
    setConfirmDeleteContribId(null);
    setEditingContrib(contrib);
    const hasExactGoal = v23Goals.some((g) => g.id === contrib.goalId);
    const shieldFallback =
      contrib.goalId === 'goal_escudo_principal' || contrib.goalId === 'vault_shield'
        ? v23Goals.find((g) => g.pillar === 'shield')?.id
        : undefined;
    setEditContribGoalId(hasExactGoal ? contrib.goalId : shieldFallback || contrib.goalId);
    setEditContribAmountStr(String(contrib.amount));
    setEditContribSource(contrib.source);
    setEditContribDate(contrib.date || new Date().toISOString().slice(0, 10));
    setEditContribNote(contrib.note || '');
  };

  const handleSubmitEditContrib = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContrib?.id) return;
    setEditContribError(null);
    setFeedbackMsg(null);
    const parsedAmt = roundMoney(parseFloat(editContribAmountStr.replace(',', '.')) || 0);
    if (parsedAmt <= 0) {
      setEditContribError('Informe um valor maior que zero.');
      return;
    }
    if (!editContribGoalId) {
      setEditContribError('Selecione o objetivo do aporte.');
      return;
    }
    setBusyAction(true);
    setBusyContribId(editingContrib.id);
    try {
      const trimmedNote = editContribNote.trim();
      await editGoalContribution(editingContrib.id, {
        goalId: editContribGoalId,
        amount: parsedAmt,
        source: editContribSource,
        date: editContribDate,
        ...(trimmedNote
          ? { note: trimmedNote }
          : editingContrib.note
            ? { note: null }
            : {}),
      });
      setEditingContrib(null);
      setFeedbackMsg('Aporte atualizado e saldo das metas sincronizado.');
    } catch (err: unknown) {
      setEditContribError(
        err instanceof Error ? err.message : 'Não foi possível atualizar o aporte.'
      );
    } finally {
      setBusyAction(false);
      setBusyContribId(null);
    }
  };

  const handleConfirmDeleteContrib = async (contrib: GoalContribution) => {
    if (!contrib.id) return;
    setFeedbackError(null);
    setFeedbackMsg(null);
    setBusyContribId(contrib.id);
    try {
      await removeGoalContribution(contrib.id);
      setConfirmDeleteContribId(null);
      setFeedbackMsg(
        `Aporte de ${formatCurrency(contrib.amount)} excluído e saldo revertido.`
      );
    } catch (err: unknown) {
      setFeedbackError(
        err instanceof Error ? err.message : 'Não foi possível excluir o aporte.'
      );
    } finally {
      setBusyContribId(null);
    }
  };

  const handleSubmitGoalForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackMsg(null);
    const targetVal = roundMoney(parseFloat(goalTargetStr.replace(',', '.')) || 0);
    const currentVal = roundMoney(parseFloat(goalCurrentStr.replace(',', '.')) || 0);
    const weightVal = Math.max(0, Math.min(1000, parseFloat(goalWeightStr.replace(',', '.')) || 0));

    if (!goalTitle.trim()) {
      setFeedbackError('Informe o nome da meta.');
      return;
    }
    if (targetVal <= 0) {
      setFeedbackError('Informe um valor alvo maior que zero.');
      return;
    }

    setBusyAction(true);
    try {
      if (editingGoalId) {
        await updateV23Goal(editingGoalId, {
          title: goalTitle.trim(),
          pillar: goalPillar,
          targetAmount: targetVal,
          currentAmount: Math.max(0, currentVal),
          deadline: goalDeadline.trim() || null,
          autoAllocateWeight: weightVal,
        });
        setFeedbackMsg(`Objetivo "${goalTitle.trim()}" atualizado.`);
      } else {
        await createV23Goal({
          title: goalTitle.trim(),
          pillar: goalPillar,
          targetAmount: targetVal,
          currentAmount: Math.max(0, currentVal),
          deadline: goalDeadline.trim() || null,
          autoAllocateWeight: weightVal,
        });
        setActivePillar(goalPillar);
        setFeedbackMsg(`Objetivo "${goalTitle.trim()}" criado no pilar ${PILLAR_META[goalPillar].shortLabel}.`);
      }
      setActionModalOpen(false);
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao salvar objetivo.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleQuickRouteDeposit = async (goalId: string, amount: number) => {
    setFeedbackError(null);
    setFeedbackMsg(null);
    setBusyAction(true);
    try {
      await contributeToV23Goal(goalId, amount, 'mandatory_10_percent');
      setFeedbackMsg(`Aporte mensal de ${formatCurrency(amount)} registrado.`);
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao registrar aporte.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteGoal = async (goal: Goal) => {
    if (!goal.id || goal.id === 'goal_escudo_principal') return;
    setFeedbackError(null);
    setFeedbackMsg(null);
    setBusyAction(true);
    try {
      await deleteV23Goal(goal.id);
      setFeedbackMsg(`Meta "${goal.title}" removida.`);
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao remover objetivo.');
    } finally {
      setBusyAction(false);
    }
  };

  const yieldPctText = (shieldMetrics.monthlyNetYieldRate * 100)
    .toFixed(2)
    .replace('.', ',');

  const recentFinancialOps = (state.financialOperations || []).slice(0, 6);
  const displayedGoals = goalsByPillar[activePillar];

  return (
    <div className="space-y-6 pb-20 max-w-6xl mx-auto text-[#F4F5F7]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383D47] pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold font-display tracking-tight text-[#F4F5F7]">
            Investimentos nos 3 Pilares
          </h2>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Protocolo C.1 · Escudo essencial, Sonhos sem dívida cara e Patrimônio de longo prazo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openSimulator(null)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#26292E] border border-[#383D47] hover:border-[var(--accent-secondary)] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Calculator className="w-4 h-4 text-[var(--accent-secondary)]" />
            <span>Posso Comprar?</span>
          </button>

          <button
            type="button"
            onClick={() => openMoveModal(v23Goals[0], 'deposit')}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer transition-opacity"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Aporte / Nova Meta</span>
          </button>
        </div>
      </header>

      {/* Inline Feedback Banners */}
      {feedbackMsg && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-[#56F09A]/15 border border-[#56F09A]/40 text-[#56F09A] text-xs font-bold flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedbackMsg}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            aria-label="Fechar aviso"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {feedbackError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {feedbackError}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            aria-label="Fechar erro"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HERO CARD: PILAR 1 — ESCUDO DE SEGURANÇA */}
      <section
        aria-label="Pilar 1 — Escudo de Segurança"
        className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[var(--accent-primary)]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                Pilar 1 · Escudo de Segurança
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h3 className="text-3xl sm:text-4xl font-black tabular-nums font-display text-[#F4F5F7]">
                {formatCurrency(shieldMetrics.currentShieldBalance)}
              </h3>
              <span className="text-xs font-bold text-[#9CA3AF] tabular-nums">
                {shieldMetrics.currentCoverageMonths.toFixed(1)} meses de cobertura · +
                {formatCurrency(shieldMetrics.estimatedMonthlyYield)}/mês ({yieldPctText}% a.m.)
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#F4F5F7]">
              Baseada no seu Custo Essencial Real de{' '}
              <strong className="tabular-nums text-[var(--accent-primary)]">
                {formatCurrency(shieldMetrics.essentialMonthlyBase)}/mês
              </strong>{' '}
              (média de 3 meses)
            </p>
            <p className="text-xs text-[#9CA3AF] tabular-nums">
              {formatCurrency(activeBudgetCycle.cancelableFixedTotal)} de Fixos Canceláveis (streamings/assinaturas) excluídos automaticamente da reserva.
            </p>
          </div>

          {/* Gordura Aproveitável Card */}
          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] px-4 py-3 min-w-[210px]">
            <span className="text-[11px] font-semibold text-[#9CA3AF] block">
              Gordura Aproveitável (acima de {shieldMetrics.shieldFloorMonths}m)
            </span>
            <strong
              data-testid="shield-usable-fat"
              className="text-xl font-extrabold text-[var(--accent-primary)] tabular-nums block mt-0.5"
            >
              {formatCurrency(shieldMetrics.usableFatAmount)}
            </strong>
            <span className="text-[11px] text-[#9CA3AF] tabular-nums">
              Livre para entradas sem furar o Chão de {formatCurrency(shieldMetrics.shieldFloorAmount)}
            </span>
          </div>
        </div>

        {/* Dual-Threshold Progress Meter */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[#F4F5F7]">
              <Lock className="w-3.5 h-3.5 text-amber-300" />
              Chão Intocável ({shieldMetrics.shieldFloorMonths}m):{' '}
              {formatCurrency(shieldMetrics.shieldFloorAmount)}
            </span>
            <span className="text-[#9CA3AF]">
              Tanque Cheio ({shieldMetrics.shieldTargetMonths}m):{' '}
              <strong className="text-[#F4F5F7]">
                {formatCurrency(shieldMetrics.shieldTargetAmount)}
              </strong>
            </span>
          </div>

          <div className="relative h-4 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${currentFillPct}%`,
                backgroundColor: shieldMetrics.isTankFull
                  ? '#56F09A'
                  : shieldMetrics.isFloorSecured
                  ? '#7182E3'
                  : '#F59E0B',
              }}
            />
            {shieldMetrics.shieldTargetAmount > 0 && (
              <div
                aria-label="Marcador do Chão Intocável"
                title={`Chão Intocável (${shieldMetrics.shieldFloorMonths}m)`}
                className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
                style={{ left: `${Math.min(99, Math.max(1, floorMarkerPct))}%` }}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF] tabular-nums">
            <span>
              {shieldMetrics.isFloorSecured
                ? `Chão de ${shieldMetrics.shieldFloorMonths} meses protegido`
                : `Faltam ${formatCurrency(shieldMetrics.missingToFloorAmount)} para blindar o Chão`}
            </span>
            <span>
              {shieldMetrics.isTankFull
                ? `Meta de ${shieldMetrics.shieldTargetMonths} meses atingida (${targetMarkerPct.toFixed(0)}%)`
                : `Faltam ${formatCurrency(shieldMetrics.missingToTargetAmount)} para Tanque Cheio (${shieldMetrics.shieldTargetMonths}m)`}
            </span>
          </div>
        </div>

        {/* Full Tank Celebratory Banner */}
        {shieldMetrics.isTankFull && (
          <div
            data-testid="shield-full-tank-banner"
            className="rounded-2xl bg-[#56F09A]/10 border border-[#56F09A]/40 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-[#56F09A] shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-extrabold text-[#56F09A]">
                  Tanque Cheio de {shieldMetrics.shieldTargetMonths} meses concluído!
                </p>
                <p className="text-[#F4F5F7] mt-0.5 tabular-nums">
                  Os 10% obrigatórios ({formatCurrency(waterfallResult.mandatoryGoal.mandatoryGoalAmount)}/mês) agora são redirecionados automaticamente para Sonhos & Bens e Patrimônio.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openSimulator(null)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Simular Grande Compra
            </button>
          </div>
        )}
      </section>

      {/* SEGMENTED NAVIGATION OF THE 3 PILLARS */}
      <section className="space-y-4">
        <div
          role="tablist"
          aria-label="Pilares de investimento"
          className="grid grid-cols-3 gap-2"
        >
          {(['shield', 'dreams', 'wealth'] as GoalPillar[]).map((pillar) => {
            const meta = PILLAR_META[pillar];
            const active = activePillar === pillar;
            const count = goalsByPillar[pillar].length;
            return (
              <button
                key={pillar}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActivePillar(pillar)}
                className={`min-h-[52px] px-3 sm:px-4 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2F333A] border-[var(--accent-primary)] text-[#F4F5F7]'
                    : 'bg-[#26292E] border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-extrabold whitespace-nowrap">
                    {meta.shortLabel}
                  </span>
                  <span className="text-[11px] font-bold tabular-nums opacity-80">
                    {count}
                  </span>
                </div>
                <p className="text-xs font-bold tabular-nums mt-0.5 text-[#F4F5F7]">
                  {formatCurrency(pillarTotals[pillar])}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Pillar Header & Add Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div>
            <h3 className="text-base font-extrabold font-display text-[#F4F5F7]">
              {PILLAR_META[activePillar].label}
            </h3>
            <p className="text-xs text-[#9CA3AF]">{PILLAR_META[activePillar].description}</p>
          </div>
          <button
            type="button"
            onClick={() => openCreateGoalModal(activePillar)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#26292E] border border-[#383D47] hover:border-[var(--accent-primary)] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>Nova Meta em {PILLAR_META[activePillar].shortLabel}</span>
          </button>
        </div>

        {/* Pillar Specific Details + Goal Cards */}
        {activePillar === 'shield' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-4 rounded-2xl bg-[#26292E] border border-[#383D47]">
              <span className="text-[#9CA3AF] block">Faltam para 4m (Chão)</span>
              <strong className="text-lg font-extrabold text-[#F4F5F7] tabular-nums block mt-0.5">
                {formatCurrency(shieldMetrics.missingToFloorAmount)}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-[#26292E] border border-[#383D47]">
              <span className="text-[#9CA3AF] block">Faltam para 10m (Tanque Cheio)</span>
              <strong className="text-lg font-extrabold text-[#F4F5F7] tabular-nums block mt-0.5">
                {formatCurrency(shieldMetrics.missingToTargetAmount)}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-[#26292E] border border-[#383D47]">
              <span className="text-[#9CA3AF] block">Rendimento Líquido Projetado</span>
              <strong className="text-lg font-extrabold text-[var(--accent-primary)] tabular-nums block mt-0.5">
                +{formatCurrency(shieldMetrics.estimatedMonthlyYield)}/mês
              </strong>
            </div>
          </div>
        )}

        {displayedGoals.length === 0 ? (
          <div className="rounded-3xl bg-[#26292E] border border-[#383D47] p-6 text-center space-y-3">
            <p className="text-sm font-bold text-[#F4F5F7]">
              Nenhuma meta cadastrada em {PILLAR_META[activePillar].shortLabel} ainda.
            </p>
            <p className="text-xs text-[#9CA3AF]">
              Crie objetivos para que os 10% obrigatórios e sobras do mês trabalhem automaticamente para o casal.
            </p>
            <button
              type="button"
              onClick={() => openCreateGoalModal(activePillar)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Criar primeira meta</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {displayedGoals.map((goal) => {
              const pct =
                goal.targetAmount > 0
                  ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                  : 0;
              const routed = goal.id ? allocationByGoalId.get(goal.id) : undefined;

              return (
                <article
                  key={goal.id || goal.title}
                  className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-base font-extrabold text-[#F4F5F7] truncate">
                        {goal.title}
                      </h4>
                      <p className="text-xs text-[#9CA3AF] tabular-nums mt-0.5">
                        Peso de rateio: {goal.autoAllocateWeight ?? 0}
                        {goal.deadline ? ` · Prazo: ${goal.deadline}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditGoalModal(goal)}
                        aria-label={`Editar ${goal.title}`}
                        className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {goal.id && goal.id !== 'goal_escudo_principal' && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteGoal(goal)}
                          aria-label={`Excluir ${goal.title}`}
                          className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 tabular-nums">
                      <span className="text-xl font-black text-[#F4F5F7]">
                        {formatCurrency(goal.currentAmount)}
                      </span>
                      <span className="text-xs font-semibold text-[#9CA3AF]">
                        de {formatCurrency(goal.targetAmount)} ({pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: PILLAR_META[goal.pillar].color,
                        }}
                      />
                    </div>
                  </div>

                  {routed && routed.amount > 0 && (
                    <div className="p-2.5 rounded-xl bg-[#1E2024] border border-[#383D47] text-xs flex items-center justify-between gap-2 tabular-nums">
                      <span className="text-[#9CA3AF]">
                        Roteamento sugerido este mês
                        {routed.overflowedFromShield > 0
                          ? ` (+${formatCurrency(routed.overflowedFromShield)} excedente do Escudo)`
                          : ''}
                      </span>
                      <strong className="text-[var(--accent-primary)]">
                        {formatCurrency(routed.amount)}
                      </strong>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openMoveModal(goal, 'deposit')}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Aportar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openMoveModal(goal, 'withdraw')}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>Resgatar</span>
                    </button>
                    {goal.pillar === 'dreams' && (
                      <button
                        type="button"
                        onClick={() => openSimulator(goal)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2F333A] border border-[var(--accent-secondary)]/50 text-xs font-bold text-[var(--accent-secondary)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Calculator className="w-3.5 h-3.5" />
                        <span>Simular Compra deste Objetivo</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* INTEGRATED MONTHLY ROUTING GUIDE + ASSET DISTRIBUTION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Guia de Roteamento do Mês */}
        <div className="lg:col-span-7 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold font-display text-[#F4F5F7]">
                Guia de Roteamento do Mês (3 Pilares)
              </h3>
              <p className="text-xs text-[#9CA3AF] mt-0.5 tabular-nums">
                Total roteável: {formatCurrency(investmentRouting.totalInvestableAmount)}
                {investmentRouting.didCutShieldForFullTank
                  ? ' · Escudo 100% Cheio — 100% redirecionado para Sonhos & Patrimônio'
                  : investmentRouting.shieldOverflowRedirected > 0
                  ? ` · +${formatCurrency(investmentRouting.shieldOverflowRedirected)} excedente do Escudo redirecionado`
                  : ''}
              </p>
            </div>
            <TrendingUp className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
          </div>

          {/* 3 Inflow summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[#9CA3AF] block">10% Obrigatórios no Topo</span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums block mt-0.5">
                {formatCurrency(waterfallResult.mandatoryGoal.mandatoryGoalAmount)}
              </strong>
            </div>
            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[#9CA3AF] block">Sobra do Caixa Comum</span>
              <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums block mt-0.5">
                {formatCurrency(optionalSurplusRouted)}
              </strong>
            </div>
            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[#9CA3AF] block">Aportes Extras das Mesadas</span>
              <strong className="text-sm font-extrabold text-[var(--accent-primary)] tabular-nums block mt-0.5">
                {formatCurrency(extraSweeps)}
              </strong>
            </div>
          </div>

          {/* Per-goal routing breakdown */}
          <div className="space-y-2">
            {investmentRouting.goalAllocations.length === 0 ? (
              <p className="text-xs text-[#9CA3AF]">
                Registre receitas liquidadas no mês para calcular a distribuição automática dos 10%.
              </p>
            ) : (
              investmentRouting.goalAllocations.map((alloc) => (
                <div
                  key={alloc.goalId}
                  className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#F4F5F7] truncate">{alloc.title}</p>
                    <p className="text-[11px] text-[#9CA3AF]">
                      {PILLAR_META[alloc.pillar].shortLabel}
                      {alloc.overflowedFromShield > 0
                        ? ` · inclui +${formatCurrency(alloc.overflowedFromShield)} transbordo do Escudo`
                        : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <strong className="text-sm font-extrabold text-[var(--accent-primary)] tabular-nums">
                      {formatCurrency(alloc.amount)}
                    </strong>
                    {alloc.amount > 0 && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleQuickRouteDeposit(alloc.goalId, alloc.amount)}
                        className="min-h-[34px] px-3 py-1 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[var(--accent-primary)] text-xs font-bold text-[#F4F5F7] whitespace-nowrap cursor-pointer"
                      >
                        Registrar Aporte
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Distribuição dos Ativos Guardados */}
        <div className="lg:col-span-5 rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-base font-extrabold font-display text-[#F4F5F7]">
              Distribuição dos Ativos Guardados
            </h3>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              Soma real nos 3 Pilares sem mistura com passivos ou contas de mesada privada.
            </p>
          </div>

          <div className="flex justify-center py-1">
            <DonutChart
              data={[
                { label: 'Escudo de Segurança', value: pillarTotals.shield, color: '#56F09A' },
                { label: 'Sonhos & Bens', value: pillarTotals.dreams, color: '#7182E3' },
                { label: 'Patrimônio & Liberdade', value: pillarTotals.wealth, color: '#F59E0B' },
              ]}
              size={220}
              thickness={38}
              centerTitle="Ativos Guardados"
              centerSubtitle="3 Pilares"
            />
          </div>
        </div>
      </section>

      {/* UNIFIED CONTRIBUTIONS LEDGER */}
      <section className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold font-display text-[#F4F5F7]">
              Extrato Unificado de Aportes
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Origens auditáveis sem expor saldos individuais das mesadas privadas.
            </p>
          </div>
          <Compass className="w-5 h-5 text-[var(--accent-secondary)] shrink-0" />
        </div>

        {v23GoalContributions.length === 0 && recentFinancialOps.length === 0 ? (
          <p className="text-xs text-[#9CA3AF]">
            Nenhum aporte registrado ainda neste ciclo.
          </p>
        ) : (
          <div className="space-y-2">
            {v23GoalContributions.slice(0, 12).map((contrib, idx) => {
              const p1Uid =
                coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid;
              const p2Uid =
                coupleAccount?.partner2Uid ||
                householdConfig.memberUids.find((id) => id && id !== p1Uid);
              const isPartner2 = Boolean(p2Uid && contrib.contributorUid === p2Uid);
              const contributorName = isPartner2
                ? state.profile.partner2Name !== 'Aguardando Par...'
                  ? state.profile.partner2Name
                  : coupleAccount?.partner2Name || 'Pessoa 2'
                : state.profile.partner1Name || currentUser?.displayName || 'Você';

              const goalTitle = goalTitleById.get(contrib.goalId) || 'Objetivo do Casal';
              const isConfirmingDelete = Boolean(contrib.id && confirmDeleteContribId === contrib.id);
              const isBusyRow = Boolean(contrib.id && busyContribId === contrib.id);

              return (
                <div
                  key={contrib.id || `${contrib.goalId}-${idx}`}
                  data-testid={contrib.id ? `contrib-row-${contrib.id}` : undefined}
                  className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PartnerMonogram
                        name={contributorName}
                        role={isPartner2 ? 'partner' : 'primary'}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-[#F4F5F7] truncate">{goalTitle}</p>
                        <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                          {formatContributionSource(contrib.source)} · {contributorName} · {contrib.date}
                        </p>
                        {contrib.note && (
                          <p className="text-[11px] text-[#9CA3AF] truncate">{contrib.note}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <strong className="text-sm font-extrabold text-[var(--accent-primary)] tabular-nums">
                        +{formatCurrency(contrib.amount)}
                      </strong>
                      {contrib.id && (
                        <>
                          <button
                            type="button"
                            disabled={isBusyRow}
                            onClick={() => openEditContribModal(contrib)}
                            aria-label={`Editar aporte de ${goalTitle}`}
                            title="Editar aporte"
                            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#9CA3AF] hover:text-[#F4F5F7] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusyRow}
                            onClick={() =>
                              setConfirmDeleteContribId(isConfirmingDelete ? null : contrib.id!)
                            }
                            aria-label={`Excluir aporte de ${goalTitle}`}
                            title="Excluir aporte"
                            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-rose-500/50 text-[#9CA3AF] hover:text-rose-300 inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isConfirmingDelete && (
                    <div className="pt-2 border-t border-[#383D47] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-rose-300">
                        Excluir aporte e estornar {formatCurrency(contrib.amount)} de {goalTitle}?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusyRow}
                          onClick={() => setConfirmDeleteContribId(null)}
                          className="min-h-[34px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-[11px] font-semibold text-[#F4F5F7] cursor-pointer disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={isBusyRow}
                          onClick={() => void handleConfirmDeleteContrib(contrib)}
                          className="min-h-[34px] px-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-[#1E2024] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isBusyRow ? 'Excluindo...' : 'Confirmar exclusão'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {recentFinancialOps.map((op) => (
              <div
                key={op.id}
                className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#F4F5F7] truncate">
                    {op.notes || op.targetRef?.name || op.type}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                    <span>{op.id}</span> · {op.date}
                  </p>
                </div>
                <strong className="text-sm font-extrabold text-[#F4F5F7] tabular-nums shrink-0">
                  {formatCurrency((op.amountCents || 0) / 100)}
                </strong>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* UNIFIED MODAL: APORTAR / RESGATAR / CRIAR OU EDITAR META */}
      {actionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="goals-action-modal-title"
            className="w-full max-w-lg rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="goals-action-modal-title" className="text-base font-extrabold font-display">
                {actionTab === 'move'
                  ? 'Registrar Aporte ou Resgate'
                  : editingGoalId
                  ? 'Editar Objetivo'
                  : 'Novo Objetivo nos 3 Pilares'}
              </h2>
              <button
                type="button"
                onClick={() => setActionModalOpen(false)}
                aria-label="Fechar modal"
                className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActionTab('move')}
                className={`min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer ${
                  actionTab === 'move'
                    ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                    : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47]'
                }`}
              >
                Aportar / Resgatar
              </button>
              <button
                type="button"
                onClick={() => setActionTab('goal')}
                className={`min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer ${
                  actionTab === 'goal'
                    ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                    : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47]'
                }`}
              >
                {editingGoalId ? 'Editar Meta' : 'Nova Meta'}
              </button>
            </div>

            {actionTab === 'move' ? (
              <form onSubmit={(e) => void handleSubmitMove(e)} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMoveMode('deposit');
                      setConfirmBelowFloor(false);
                    }}
                    className={`min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer ${
                      moveMode === 'deposit'
                        ? 'bg-[#56F09A]/20 text-[#56F09A] border-[#56F09A]/50'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47]'
                    }`}
                  >
                    Aportar
                  </button>
                  <button
                    type="button"
                    onClick={() => setMoveMode('withdraw')}
                    className={`min-h-[40px] rounded-xl text-xs font-bold border cursor-pointer ${
                      moveMode === 'withdraw'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47]'
                    }`}
                  >
                    Resgatar
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="move-goal-select" className="text-xs font-bold text-[#9CA3AF] block">
                    Objetivo
                  </label>
                  <select
                    id="move-goal-select"
                    value={moveGoalId}
                    onChange={(e) => {
                      setMoveGoalId(e.target.value);
                      setConfirmBelowFloor(false);
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                  >
                    {v23Goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title} ({formatCurrency(g.currentAmount)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="move-amount-input" className="text-xs font-bold text-[#9CA3AF] block">
                    Valor (R$)
                  </label>
                  <input
                    id="move-amount-input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={moveAmountStr}
                    onChange={(e) => setMoveAmountStr(e.target.value)}
                    placeholder="500,00"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-base font-bold tabular-nums text-[#F4F5F7]"
                  />
                </div>

                {moveMode === 'deposit' && (
                  <div className="space-y-1.5">
                    <label htmlFor="move-source-select" className="text-xs font-bold text-[#9CA3AF] block">
                      Origem do Aporte
                    </label>
                    <select
                      id="move-source-select"
                      value={moveSource}
                      onChange={(e) =>
                        setMoveSource(e.target.value as GoalContribution['source'])
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-medium text-[#F4F5F7]"
                    >
                      <option value="mandatory_10_percent">10% da Renda</option>
                      <option value="cycle_surplus">Sobra do Mês</option>
                    </select>
                  </div>
                )}

                {willBreachShieldFloor && (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmBelowFloor}
                      onChange={(e) => setConfirmBelowFloor(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Confirmo que este resgate é uma emergência e reduzirá o Escudo abaixo do Chão Intocável de{' '}
                      {shieldMetrics.shieldFloorMonths} meses ({formatCurrency(shieldMetrics.shieldFloorAmount)}).
                    </span>
                  </label>
                )}

                {feedbackError && (
                  <p role="alert" className="text-xs font-semibold text-rose-300">
                    {feedbackError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActionModalOpen(false)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-bold cursor-pointer"
                  >
                    {busyAction
                      ? 'Salvando...'
                      : moveMode === 'deposit'
                      ? 'Confirmar Aporte'
                      : 'Confirmar Resgate'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={(e) => void handleSubmitGoalForm(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="goal-title-input" className="text-xs font-bold text-[#9CA3AF] block">
                    Nome do Objetivo
                  </label>
                  <input
                    id="goal-title-input"
                    type="text"
                    value={goalTitle}
                    onChange={(e) => setGoalTitle(e.target.value)}
                    placeholder="Ex: Viagem Europa, Entrada Apartamento, FIIs..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="goal-pillar-select" className="text-xs font-bold text-[#9CA3AF] block">
                    Pilar
                  </label>
                  <select
                    id="goal-pillar-select"
                    value={goalPillar}
                    onChange={(e) => setGoalPillar(e.target.value as GoalPillar)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                  >
                    <option value="shield">Escudo de Segurança</option>
                    <option value="dreams">Sonhos & Bens</option>
                    <option value="wealth">Patrimônio & Liberdade</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="goal-target-input" className="text-xs font-bold text-[#9CA3AF] block">
                      Meta Alvo (R$)
                    </label>
                    <input
                      id="goal-target-input"
                      type="number"
                      min="1"
                      step="100"
                      value={goalTargetStr}
                      onChange={(e) => setGoalTargetStr(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="goal-current-input" className="text-xs font-bold text-[#9CA3AF] block">
                      Saldo Atual (R$)
                    </label>
                    <input
                      id="goal-current-input"
                      type="number"
                      min="0"
                      step="100"
                      value={goalCurrentStr}
                      onChange={(e) => setGoalCurrentStr(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="goal-weight-input" className="text-xs font-bold text-[#9CA3AF] block">
                      Peso no Rateio dos 10%
                    </label>
                    <input
                      id="goal-weight-input"
                      type="number"
                      min="0"
                      max="1000"
                      value={goalWeightStr}
                      onChange={(e) => setGoalWeightStr(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="goal-deadline-input" className="text-xs font-bold text-[#9CA3AF] block">
                      Prazo Opcional
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-3.5 pointer-events-none" />
                      <input
                        id="goal-deadline-input"
                        type="date"
                        value={goalDeadline}
                        onChange={(e) => setGoalDeadline(e.target.value)}
                        className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#F4F5F7]"
                      />
                    </div>
                  </div>
                </div>

                {feedbackError && (
                  <p role="alert" className="text-xs font-semibold text-rose-300">
                    {feedbackError}
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActionModalOpen(false)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Target className="w-4 h-4" />
                    <span>{busyAction ? 'Salvando...' : editingGoalId ? 'Salvar Alterações' : 'Criar Meta'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* EDIT CONTRIBUTION MODAL */}
      {editingContrib && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-contrib-modal-title"
            className="w-full max-w-md rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="edit-contrib-modal-title" className="text-base font-extrabold font-display">
                Editar Aporte
              </h2>
              <button
                type="button"
                onClick={() => setEditingContrib(null)}
                aria-label="Fechar modal de edição de aporte"
                className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitEditContrib(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="edit-contrib-goal" className="text-xs font-bold text-[#9CA3AF] block">
                  Objetivo
                </label>
                <select
                  id="edit-contrib-goal"
                  value={editContribGoalId}
                  onChange={(e) => setEditContribGoalId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                >
                  {v23Goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({formatCurrency(g.currentAmount)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="edit-contrib-amount" className="text-xs font-bold text-[#9CA3AF] block">
                    Valor (R$)
                  </label>
                  <input
                    id="edit-contrib-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={editContribAmountStr}
                    onChange={(e) => setEditContribAmountStr(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="edit-contrib-date" className="text-xs font-bold text-[#9CA3AF] block">
                    Data do Aporte
                  </label>
                  <input
                    id="edit-contrib-date"
                    type="date"
                    value={editContribDate}
                    onChange={(e) => setEditContribDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#F4F5F7]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-contrib-source" className="text-xs font-bold text-[#9CA3AF] block">
                  Origem do Aporte
                </label>
                <select
                  id="edit-contrib-source"
                  value={editContribSource}
                  onChange={(e) =>
                    setEditContribSource(e.target.value as GoalContribution['source'])
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-medium text-[#F4F5F7]"
                >
                  <option value="mandatory_10_percent">10% da Renda</option>
                  <option value="cycle_surplus">Sobra do Mês</option>
                  <option value="partner_allowance_sweep">Aporte Extra</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-contrib-note" className="text-xs font-bold text-[#9CA3AF] block">
                  Observação Opcional
                </label>
                <input
                  id="edit-contrib-note"
                  type="text"
                  maxLength={300}
                  placeholder="Ex: CDB Liquidez Diária Banco X"
                  value={editContribNote}
                  onChange={(e) => setEditContribNote(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-medium text-[#F4F5F7]"
                />
              </div>

              {editContribError && (
                <p role="alert" className="text-xs font-semibold text-rose-300">
                  {editContribError}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingContrib(null)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction || busyContribId === editingContrib.id}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyAction ? 'Salvando...' : 'Salvar Aporte'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BIG PURCHASE SIMULATOR MODAL */}
      <BigPurchaseSimulatorModal
        isOpen={simulatorOpen}
        onClose={() => setSimulatorOpen(false)}
        initialGoal={simulatorGoal}
        initialAssetType={simulatorAsset}
      />
    </div>
  );
};
