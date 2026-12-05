import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Calculator,
  Calendar,
  CheckCircle2,
  Compass,
  Edit3,
  Plus,
  ShieldAlert,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { MonthSelector } from '../components/MonthSelector';
import { PartnerMonogram } from '../components/PartnerMonogram';
import { BigPurchaseSimulatorModal } from '../components/modals/BigPurchaseSimulatorModal';
import { InvestmentPhaseBanner } from '../components/investments/InvestmentPhaseBanner';
import { ShieldTankVisualizer } from '../components/investments/ShieldTankVisualizer';
import { ThreePotsOverviewGrid } from '../components/investments/ThreePotsOverviewGrid';
import { InvestmentChartsPanel } from '../components/investments/InvestmentChartsPanel';
import { MarkToMarketPotModal } from '../components/investments/MarkToMarketPotModal';
import {
  calculateInvestmentTimelineETA,
  calculateShieldHealth,
  calculateSmartMonthlyRouting,
  calculateThreePotsSummary,
  calculateWealthCpfAndRebalanceCompass,
  ensureSystemPillarVaults,
  evaluateIOFWithdrawalGuard,
  roundMoney,
  SYSTEM_SHIELD_VAULT_ID,
  SYSTEM_WEALTH_VAULT_ID,
  type BigPurchaseAssetType,
  type DreamLiquidityLayer,
  type Goal,
  type GoalContribution,
  type GoalPillar,
  type GoalRedemptionDestination,
  type InvestmentAllocationPolicy,
} from '../domain';
import { formatCurrency } from '../utils/formatters';

interface GoalsScreenProps {
  onOpenDepositModal?: (bankId: string) => void;
}

const PILLAR_SHORT_LABEL: Record<GoalPillar, string> = {
  shield: 'Escudo',
  dreams: 'Sonhos & Bens',
  wealth: 'Patrimônio',
};

function formatContributionSource(source: GoalContribution['source']): string {
  if (source === 'cycle_surplus') return 'Sobra do Mês';
  if (source === 'partner_allowance_sweep') return 'Aporte Extra';
  return '10% da Renda';
}

export const GoalsScreen: React.FC<GoalsScreenProps> = () => {
  const finance = useFinance();
  const {
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    v23Goals,
    v23GoalContributions,
    shieldMetrics,
    waterfallResult,
    activeBudgetCycle,
    investmentPolicy,
    shieldRecoveryMode,
    shieldHealth,
    smartMonthlyRouting,
    threePotsSummary,
    investmentTimelineETA,
    wealthCompass,
    rollingEssentialCost,
    createV23Goal,
    updateV23Goal,
    deleteV23Goal,
    contributeToV23Goal,
    updateV23GoalContribution,
    deleteV23GoalContribution,
    updateGoalContribution,
    deleteGoalContribution,
    withdrawFromV23Goal,
    redeemFromGoal,
    transferBetweenPillars,
    updatePotMarketBalance,
    previewWithdrawalIOF,
  } = finance;

  const editGoalContribution = updateGoalContribution ?? updateV23GoalContribution;
  const removeGoalContribution = deleteGoalContribution ?? deleteV23GoalContribution;

  // Fallback-safe Protocol X computations (supports both full FinanceProvider and partial unit mocks)
  const effectivePolicy = useMemo<InvestmentAllocationPolicy>(
    () =>
      investmentPolicy ?? {
        mode: 'auto_shield_phases',
        dreamDistributionMode: 'sequential_priority',
        yieldRoutingStrategy: 'accelerate_dreams',
        potMode: 'three_real_pots',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    [investmentPolicy]
  );

  const effectiveGoals = useMemo(
    () =>
      ensureSystemPillarVaults(v23Goals, {
        defaultShieldTarget: shieldMetrics?.shieldTargetAmount,
      }),
    [v23Goals, shieldMetrics?.shieldTargetAmount]
  );

  const effectiveRollingEssentialCost =
    rollingEssentialCost ?? shieldMetrics?.essentialMonthlyBase ?? 0;

  const effectiveShieldHealth = useMemo(() => {
    if (shieldHealth) return shieldHealth;
    const shieldBal = effectiveGoals
      .filter((g) => g.pillar === 'shield')
      .reduce((s, g) => s + Math.max(0, g.currentAmount || 0), 0);
    return calculateShieldHealth(
      shieldBal,
      effectiveRollingEssentialCost,
      householdConfig?.shieldFloorMonths ?? 4,
      householdConfig?.shieldTargetMonths ?? 10,
      Boolean(shieldRecoveryMode ?? householdConfig?.shieldRecoveryMode)
    );
  }, [
    shieldHealth,
    effectiveGoals,
    effectiveRollingEssentialCost,
    householdConfig?.shieldFloorMonths,
    householdConfig?.shieldTargetMonths,
    householdConfig?.shieldRecoveryMode,
    shieldRecoveryMode,
  ]);

  const effectiveMandatoryAmount = waterfallResult?.mandatoryGoal?.mandatoryGoalAmount ?? 0;

  const effectiveSmartRouting = useMemo(
    () =>
      smartMonthlyRouting ??
      calculateSmartMonthlyRouting({
        investableAmount: effectiveMandatoryAmount,
        goals: effectiveGoals,
        shieldHealth: effectiveShieldHealth,
        policy: effectivePolicy,
        shieldRecoveryMode: Boolean(shieldRecoveryMode),
      }),
    [
      smartMonthlyRouting,
      effectiveMandatoryAmount,
      effectiveGoals,
      effectiveShieldHealth,
      effectivePolicy,
      shieldRecoveryMode,
    ]
  );

  const effectiveThreePots = useMemo(
    () =>
      threePotsSummary ??
      calculateThreePotsSummary(effectiveGoals, effectiveShieldHealth, effectivePolicy),
    [threePotsSummary, effectiveGoals, effectiveShieldHealth, effectivePolicy]
  );

  const effectiveEta = useMemo(
    () =>
      investmentTimelineETA ??
      calculateInvestmentTimelineETA({
        goals: effectiveGoals,
        shieldHealth: effectiveShieldHealth,
        monthlyInvestableAmount: effectiveMandatoryAmount,
        policy: effectivePolicy,
      }),
    [
      investmentTimelineETA,
      effectiveGoals,
      effectiveShieldHealth,
      effectiveMandatoryAmount,
      effectivePolicy,
    ]
  );

  const effectiveWealthCompass = useMemo(
    () =>
      wealthCompass ??
      calculateWealthCpfAndRebalanceCompass(
        effectiveGoals.filter((g) => g.pillar === 'wealth'),
        effectivePolicy,
        {
          partnerAName: state.profile.partner1Name || 'Parceiro A',
          partnerBName: state.profile.partner2Name || 'Parceiro B',
        }
      ),
    [
      wealthCompass,
      effectiveGoals,
      effectivePolicy,
      state.profile.partner1Name,
      state.profile.partner2Name,
    ]
  );

  const cancelableFixedTotal = activeBudgetCycle?.cancelableFixedTotal ?? 0;
  const estimatedMonthlyYield =
    shieldMetrics?.estimatedMonthlyYield ??
    roundMoney(
      effectiveThreePots.shieldPot.marketBalance *
        (householdConfig?.monthlyNetYieldRate ?? 0.0085)
    );

  // Modal & UI states
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [simulatorGoal, setSimulatorGoal] = useState<Goal | null>(null);
  const [simulatorAsset, setSimulatorAsset] = useState<BigPurchaseAssetType | undefined>(undefined);

  const [mtmPotType, setMtmPotType] = useState<GoalPillar | null>(null);

  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionTab, setActionTab] = useState<'move' | 'goal'>('move');
  const [moveMode, setMoveMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [moveGoalId, setMoveGoalId] = useState<string>('');
  const [moveAmountStr, setMoveAmountStr] = useState<string>('');
  const [moveSource, setMoveSource] = useState<GoalContribution['source']>('mandatory_10_percent');
  const [moveReason, setMoveReason] = useState<string>('');
  const [moveDestination, setMoveDestination] =
    useState<GoalRedemptionDestination>('cash_emergency');
  const [confirmBelowFloor, setConfirmBelowFloor] = useState(false);

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalPillar, setGoalPillar] = useState<GoalPillar>('dreams');
  const [goalTargetStr, setGoalTargetStr] = useState('');
  const [goalCurrentStr, setGoalCurrentStr] = useState('0');
  const [goalDeadline, setGoalDeadline] = useState('');
  const [goalWeightStr, setGoalWeightStr] = useState('25');
  const [goalLiquidityLayer, setGoalLiquidityLayer] =
    useState<DreamLiquidityLayer>('short_term_d0');
  const [goalAdjustIpca, setGoalAdjustIpca] = useState(false);

  // Internal Pillar Transfer Modal state
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferFromId, setTransferFromId] = useState<string>(SYSTEM_SHIELD_VAULT_ID);
  const [transferToId, setTransferToId] = useState<string>(SYSTEM_WEALTH_VAULT_ID);
  const [transferAmountStr, setTransferAmountStr] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferConfirmBelowFloor, setTransferConfirmBelowFloor] = useState(false);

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

  const selectableGoals = useMemo(() => {
    const byId = new Map<string, Goal>();
    for (const g of v23Goals) {
      if (g.id) byId.set(g.id, g);
    }
    for (const g of effectiveGoals) {
      if (g.id && !byId.has(g.id)) {
        // Keep original shield/wealth goal if present, otherwise include system vault
        const hasSamePillarSystem =
          (g.pillar === 'shield' && v23Goals.some((orig) => orig.pillar === 'shield')) ||
          (g.pillar === 'wealth' && v23Goals.some((orig) => orig.pillar === 'wealth'));
        if (!hasSamePillarSystem) {
          byId.set(g.id, g);
        }
      }
    }
    return Array.from(byId.values());
  }, [v23Goals, effectiveGoals]);

  const goalTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of effectiveGoals) {
      if (g.id) map.set(g.id, g.title);
    }
    for (const g of v23Goals) {
      if (g.id) map.set(g.id, g.title);
    }
    const shieldGoal =
      v23Goals.find((g) => g.pillar === 'shield') ??
      effectiveGoals.find((g) => g.pillar === 'shield');
    if (shieldGoal) {
      if (!map.has('goal_escudo_principal')) map.set('goal_escudo_principal', shieldGoal.title);
      if (!map.has(SYSTEM_SHIELD_VAULT_ID)) map.set(SYSTEM_SHIELD_VAULT_ID, shieldGoal.title);
    } else {
      map.set(SYSTEM_SHIELD_VAULT_ID, 'Escudo de Segurança');
    }
    const wealthGoal =
      v23Goals.find((g) => g.pillar === 'wealth') ??
      effectiveGoals.find((g) => g.pillar === 'wealth');
    if (wealthGoal) {
      if (!map.has(SYSTEM_WEALTH_VAULT_ID)) map.set(SYSTEM_WEALTH_VAULT_ID, wealthGoal.title);
    }
    return map;
  }, [v23Goals, effectiveGoals]);

  const shieldGoal =
    v23Goals.find((g) => g.pillar === 'shield') ??
    effectiveGoals.find((g) => g.pillar === 'shield');

  const topDreamGoal = useMemo(
    () =>
      effectiveGoals
        .filter((g) => g.pillar === 'dreams')
        .sort((a, b) => (a.priorityOrder ?? 999) - (b.priorityOrder ?? 999))[0] ?? null,
    [effectiveGoals]
  );

  // Handlers
  const openSimulator = (goal?: Goal | null, asset?: BigPurchaseAssetType) => {
    setSimulatorGoal(goal ?? null);
    setSimulatorAsset(asset);
    setSimulatorOpen(true);
  };

  const openMoveModal = (
    goal?: Goal,
    direction: 'deposit' | 'withdraw' = 'deposit',
    presetEmergency = false
  ) => {
    setFeedbackError(null);
    setActionTab('move');
    setMoveMode(direction);
    setMoveGoalId(goal?.id || selectableGoals[0]?.id || SYSTEM_SHIELD_VAULT_ID);
    setMoveAmountStr('');
    setMoveSource('mandatory_10_percent');
    setMoveReason(presetEmergency ? 'Emergência de saúde / imprevisto crítico' : '');
    setMoveDestination(
      goal?.pillar === 'dreams'
        ? 'dream_purchase'
        : goal?.pillar === 'wealth'
        ? 'wealth_redemption'
        : 'cash_emergency'
    );
    setConfirmBelowFloor(presetEmergency);
    setActionModalOpen(true);
  };

  const openRedeemFromShield = (mode: 'shield_fat' | 'emergency') => {
    openMoveModal(shieldGoal, 'withdraw', mode === 'emergency');
  };

  const openCreateGoalModal = (defaultPillar: GoalPillar = 'dreams') => {
    setFeedbackError(null);
    setActionTab('goal');
    setEditingGoalId(null);
    setGoalTitle('');
    setGoalPillar(defaultPillar);
    setGoalTargetStr('');
    setGoalCurrentStr('0');
    setGoalDeadline('');
    setGoalWeightStr('25');
    setGoalLiquidityLayer('short_term_d0');
    setGoalAdjustIpca(false);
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
    setGoalLiquidityLayer(goal.dreamLiquidityLayer ?? 'short_term_d0');
    setGoalAdjustIpca(Boolean(goal.adjustForIpca));
    setActionModalOpen(true);
  };

  const openTransferModal = (fromPot: GoalPillar) => {
    setFeedbackError(null);
    const fromCandidates = effectiveGoals.filter((g) => g.pillar === fromPot && g.id);
    const toCandidates = effectiveGoals.filter((g) => g.pillar !== fromPot && g.id);
    setTransferFromId(fromCandidates[0]?.id || SYSTEM_SHIELD_VAULT_ID);
    setTransferToId(toCandidates[0]?.id || SYSTEM_WEALTH_VAULT_ID);
    setTransferAmountStr('');
    setTransferReason('');
    setTransferConfirmBelowFloor(false);
    setTransferModalOpen(true);
  };

  const selectedMoveGoal =
    selectableGoals.find((g) => g.id === moveGoalId) ??
    effectiveGoals.find((g) => g.id === moveGoalId) ??
    null;

  const parsedMoveAmount = roundMoney(
    Math.max(0, parseFloat(moveAmountStr.replace(',', '.')) || 0)
  );

  const willBreachShieldFloor =
    moveMode === 'withdraw' &&
    selectedMoveGoal?.pillar === 'shield' &&
    parsedMoveAmount > 0 &&
    effectiveShieldHealth.shieldBalance - parsedMoveAmount <
      effectiveShieldHealth.shieldFloorAmount - 0.005;

  const iofPreview = useMemo(() => {
    if (moveMode !== 'withdraw' || !selectedMoveGoal || parsedMoveAmount <= 0) {
      return null;
    }
    if (previewWithdrawalIOF) {
      return previewWithdrawalIOF(selectedMoveGoal.pillar, parsedMoveAmount);
    }
    const ids = effectiveGoals
      .filter((g) => g.pillar === selectedMoveGoal.pillar && g.id)
      .map((g) => g.id!);
    const potBal =
      selectedMoveGoal.pillar === 'shield'
        ? effectiveThreePots.shieldPot.marketBalance
        : selectedMoveGoal.pillar === 'dreams'
        ? effectiveThreePots.dreamsPot.marketBalance
        : effectiveThreePots.wealthPot.marketBalance;
    return evaluateIOFWithdrawalGuard(
      v23GoalContributions,
      ids,
      parsedMoveAmount,
      new Date().toISOString().slice(0, 10),
      potBal
    );
  }, [
    moveMode,
    selectedMoveGoal,
    parsedMoveAmount,
    previewWithdrawalIOF,
    effectiveGoals,
    effectiveThreePots,
    v23GoalContributions,
  ]);

  const handleSubmitMove = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackMsg(null);

    if (!moveGoalId) {
      setFeedbackError('Selecione um cofre ou meta.');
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
      } else if (redeemFromGoal) {
        const res = await redeemFromGoal({
          goalId: moveGoalId,
          amount: parsedMoveAmount,
          reason:
            moveReason.trim() ||
            (selectedMoveGoal?.pillar === 'dreams'
              ? `Realização de ${selectedMoveGoal.title}`
              : 'Resgate de liquidez'),
          destination: moveDestination,
          confirmedEmergency: confirmBelowFloor,
        });
        setFeedbackMsg(
          res.triggerShieldRecoveryMode
            ? `Resgate de emergência de ${formatCurrency(parsedMoveAmount)} registrado. Modo Recuperação 100% Escudo ativado.`
            : `Resgate de ${formatCurrency(parsedMoveAmount)} registrado com sucesso.`
        );
      } else {
        await withdrawFromV23Goal(moveGoalId, parsedMoveAmount, {
          allowBelowShieldFloor: confirmBelowFloor,
        });
        setFeedbackMsg(`Resgate de ${formatCurrency(parsedMoveAmount)} registrado.`);
      }
      setActionModalOpen(false);
    } catch (err: unknown) {
      setFeedbackError(
        err instanceof Error ? err.message : 'Não foi possível concluir a movimentação.'
      );
    } finally {
      setBusyAction(false);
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
      setFeedbackError('Informe o nome do objetivo.');
      return;
    }
    if (targetVal <= 0) {
      setFeedbackError('Informe um valor alvo maior que zero.');
      return;
    }

    setBusyAction(true);
    try {
      const dreamFields =
        goalPillar === 'dreams'
          ? {
              dreamLiquidityLayer: goalLiquidityLayer,
              adjustForIpca: goalAdjustIpca,
              annualIpcaRatePct: goalAdjustIpca ? 4.5 : 0,
            }
          : {};

      if (editingGoalId) {
        await updateV23Goal(editingGoalId, {
          title: goalTitle.trim(),
          pillar: goalPillar,
          targetAmount: targetVal,
          currentAmount: Math.max(0, currentVal),
          deadline: goalDeadline.trim() || null,
          autoAllocateWeight: weightVal,
          ...dreamFields,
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
          ...dreamFields,
        });
        setFeedbackMsg(
          `Objetivo "${goalTitle.trim()}" criado em ${PILLAR_SHORT_LABEL[goalPillar]}.`
        );
      }
      setActionModalOpen(false);
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao salvar objetivo.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    setFeedbackMsg(null);
    const amt = roundMoney(Math.max(0, parseFloat(transferAmountStr.replace(',', '.')) || 0));
    if (!transferFromId || !transferToId || transferFromId === transferToId) {
      setFeedbackError('Escolha cofres de origem e destino diferentes.');
      return;
    }
    if (amt <= 0) {
      setFeedbackError('Informe um valor maior que zero para remanejar.');
      return;
    }
    if (!transferBetweenPillars) {
      setFeedbackError('Remanejamento entre potes indisponível neste contexto.');
      return;
    }
    setBusyAction(true);
    try {
      await transferBetweenPillars({
        fromGoalId: transferFromId,
        toGoalId: transferToId,
        amount: amt,
        reason: transferReason.trim() || 'Remanejamento interno entre potes',
        confirmedBelowFloor: transferConfirmBelowFloor,
      });
      setTransferModalOpen(false);
      setFeedbackMsg(`Remanejamento de ${formatCurrency(amt)} concluído entre os potes.`);
    } catch (err: unknown) {
      setFeedbackError(
        err instanceof Error ? err.message : 'Não foi possível concluir o remanejamento.'
      );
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
    if (
      !goal.id ||
      goal.isSystemVault ||
      goal.id === 'goal_escudo_principal' ||
      goal.id === SYSTEM_SHIELD_VAULT_ID ||
      goal.id === SYSTEM_WEALTH_VAULT_ID
    ) {
      return;
    }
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

  const handleConfirmMarkToMarket = async (potType: GoalPillar, newBalance: number) => {
    if (!updatePotMarketBalance) {
      throw new Error('Atualização de saldo real por pote indisponível.');
    }
    const res = await updatePotMarketBalance(potType, newBalance);
    const label = PILLAR_SHORT_LABEL[potType];
    setFeedbackMsg(
      res.didAccelerateDream && res.yieldRoutedToDreamLabel
        ? `Saldo real de ${label} atualizado (${formatCurrency(newBalance, true)}) · Rendimento acelerou ${res.yieldRoutedToDreamLabel}!`
        : `Saldo real de ${label} atualizado para ${formatCurrency(newBalance, true)}.`
    );
  };

  // Contribution Edit / Delete handlers
  const openEditContribModal = (contrib: GoalContribution) => {
    setEditContribError(null);
    setConfirmDeleteContribId(null);
    setEditingContrib(contrib);
    const hasExactGoal = v23Goals.some((g) => g.id === contrib.goalId);
    const shieldFallback =
      contrib.goalId === 'goal_escudo_principal' || contrib.goalId === SYSTEM_SHIELD_VAULT_ID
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

  const recentFinancialOps = (state.financialOperations || []).slice(0, 6);
  const transferFromGoal = effectiveGoals.find((g) => g.id === transferFromId);
  const parsedTransferAmount = roundMoney(
    Math.max(0, parseFloat(transferAmountStr.replace(',', '.')) || 0)
  );
  const transferBreachesFloor =
    transferFromGoal?.pillar === 'shield' &&
    parsedTransferAmount > 0 &&
    effectiveShieldHealth.shieldBalance - parsedTransferAmount <
      effectiveShieldHealth.shieldFloorAmount - 0.005;

  return (
    <div className="space-y-6 pb-20 max-w-6xl mx-auto text-[#F4F5F7]">
      {/* HEADER CLEAN */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383D47] pb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold font-display tracking-tight text-[#F4F5F7]">
            Investimentos &amp; Patrimônio
          </h2>
          <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
            Protocolo X — 3 Potes Reais com Liquidez e Juros Compostos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <MonthSelector compact />

          <button
            type="button"
            onClick={() => openSimulator(null)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#26292E] border border-[#383D47] hover:border-[#7182E3] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Calculator className="w-4 h-4 text-[#7182E3]" />
            <span>Posso Comprar?</span>
          </button>

          <button
            type="button"
            onClick={() => openMoveModal(shieldGoal, 'deposit')}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer transition-opacity"
          >
            <Plus className="w-4 h-4" />
            <span>+ Aportar</span>
          </button>
        </div>
      </header>

      {/* FEEDBACK BANNERS */}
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

      {feedbackError && !actionModalOpen && !transferModalOpen && (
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
            aria-label="Fechar alerta"
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. BANNER INTELIGENTE DA FASE ATIVA + ETA MULTIFÁSICO */}
      <InvestmentPhaseBanner
        shieldHealth={effectiveShieldHealth}
        smartRouting={effectiveSmartRouting}
        investmentPolicy={effectivePolicy}
        eta={effectiveEta}
        goals={effectiveGoals}
        onOpenRedeemFat={() => openRedeemFromShield('shield_fat')}
      />

      {/* 2. TANQUE VISUAL DO ESCUDO (0m -> 4m -> 10m -> >10m) */}
      <ShieldTankVisualizer
        shieldPot={effectiveThreePots.shieldPot}
        shieldHealth={effectiveShieldHealth}
        rollingEssentialCost={effectiveRollingEssentialCost}
        cancelableFixedTotal={cancelableFixedTotal}
        estimatedMonthlyYield={estimatedMonthlyYield}
        onOpenMarkToMarket={() => setMtmPotType('shield')}
        onOpenRedeemModal={(mode) => openRedeemFromShield(mode)}
        onOpenSimulator={() => openSimulator(null)}
      />

      {/* 3. CONSOLIDADO DO PORTFÓLIO + GRID DOS 3 POTES REAIS */}
      <ThreePotsOverviewGrid
        threePotsSummary={effectiveThreePots}
        shieldHealth={effectiveShieldHealth}
        smartRouting={effectiveSmartRouting}
        goals={effectiveGoals}
        wealthCompass={effectiveWealthCompass}
        mandatoryMonthlyAmount={effectiveMandatoryAmount}
        onOpenDepositModal={(g) => openMoveModal(g ?? shieldGoal, 'deposit')}
        onOpenMarkToMarket={(pot) => setMtmPotType(pot)}
        onOpenNewDreamModal={() => openCreateGoalModal('dreams')}
        onOpenCompleteDreamPurchase={(dream) => openMoveModal(dream, 'withdraw')}
        onOpenSimulateDream={(dream) => openSimulator(dream)}
        onOpenEditGoal={(g) => openEditGoalModal(g)}
        onDeleteGoal={(g) => void handleDeleteGoal(g)}
        onOpenPillarTransfer={(fromPot) => openTransferModal(fromPot)}
        onQuickRouteDeposit={(id, amt) => void handleQuickRouteDeposit(id, amt)}
        busyAction={busyAction}
      />

      {/* 4. PAINEL DE GRÁFICOS INTERATIVOS (3 ABAS) */}
      <InvestmentChartsPanel
        threePotsSummary={effectiveThreePots}
        contributions={v23GoalContributions}
        smartRouting={effectiveSmartRouting}
        monthlyInvestableBase={effectiveMandatoryAmount}
      />

      {/* 5. EXTRATO UNIFICADO DE APORTES & MOVIMENTAÇÕES */}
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
          <Compass className="w-5 h-5 text-[#7182E3] shrink-0" />
        </div>

        {v23GoalContributions.length === 0 && recentFinancialOps.length === 0 ? (
          <p className="text-xs text-[#9CA3AF]">
            Nenhum aporte registrado ainda neste ciclo.
          </p>
        ) : (
          <div className="space-y-2">
            {v23GoalContributions.slice(0, 12).map((contrib, idx) => {
              const p1Uid =
                coupleAccount?.partner1Uid || householdConfig?.memberUids?.[0] || currentUser?.uid;
              const p2Uid =
                coupleAccount?.partner2Uid ||
                householdConfig?.memberUids?.find((id) => id && id !== p1Uid);
              const isPartner2 = Boolean(p2Uid && contrib.contributorUid === p2Uid);
              const contributorName = isPartner2
                ? state.profile.partner2Name !== 'Aguardando Par...'
                  ? state.profile.partner2Name
                  : coupleAccount?.partner2Name || 'Pessoa 2'
                : state.profile.partner1Name || currentUser?.displayName || 'Você';

              const goalTitle = goalTitleById.get(contrib.goalId) || 'Objetivo do Casal';
              const isConfirmingDelete = Boolean(
                contrib.id && confirmDeleteContribId === contrib.id
              );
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
                          {formatContributionSource(contrib.source)} · {contributorName} ·{' '}
                          {contrib.date}
                        </p>
                        {contrib.note && (
                          <p className="text-[11px] text-[#9CA3AF] truncate">{contrib.note}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <strong className="text-sm font-extrabold text-[#56F09A] tabular-nums">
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

      {/* MARK-TO-MARKET MODAL PER POT */}
      <MarkToMarketPotModal
        isOpen={mtmPotType !== null}
        potType={mtmPotType}
        threePotsSummary={effectiveThreePots}
        shieldHealth={effectiveShieldHealth}
        policy={effectivePolicy}
        topDreamTitle={topDreamGoal?.title ?? null}
        onClose={() => setMtmPotType(null)}
        onConfirm={handleConfirmMarkToMarket}
      />

      {/* UNIFIED ACTION MODAL: APORTAR / RESGATAR / CRIAR OU EDITAR META */}
      {actionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="goals-action-modal-title"
            className="w-full max-w-lg rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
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
                    ? 'bg-[#56F09A] text-[#1E2024] border-[#56F09A]'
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
                    ? 'bg-[#56F09A] text-[#1E2024] border-[#56F09A]'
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
                    Objetivo / Pote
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
                    {selectableGoals.map((g) => (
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

                {moveMode === 'deposit' ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="move-source-select"
                      className="text-xs font-bold text-[#9CA3AF] block"
                    >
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
                      <option value="partner_allowance_sweep">Aporte Extra</option>
                    </select>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="move-destination-select"
                        className="text-xs font-bold text-[#9CA3AF] block"
                      >
                        Destino do Resgate
                      </label>
                      <select
                        id="move-destination-select"
                        value={moveDestination}
                        onChange={(e) =>
                          setMoveDestination(e.target.value as GoalRedemptionDestination)
                        }
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-medium text-[#F4F5F7]"
                      >
                        <option value="cash_emergency">Conta Corrente / Emergência</option>
                        <option value="dream_purchase">Concluir Compra de Sonho</option>
                        <option value="wealth_redemption">Resgate Patrimonial</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="move-reason-input"
                        className="text-xs font-bold text-[#9CA3AF] block"
                      >
                        Motivo do Resgate
                      </label>
                      <input
                        id="move-reason-input"
                        type="text"
                        value={moveReason}
                        onChange={(e) => setMoveReason(e.target.value)}
                        placeholder="Ex: Compra de passagens, reparo urgente..."
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-medium text-[#F4F5F7]"
                      />
                    </div>
                  </div>
                )}

                {iofPreview?.hasIofWarning && (
                  <div className="p-3 rounded-xl bg-amber-400/15 border border-amber-400/40 text-xs text-amber-200 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                    <div>
                      <p className="font-bold">Alerta de IOF (&lt; 30 dias)</p>
                      <p className="text-[11px] mt-0.5 tabular-nums">
                        {formatCurrency(iofPreview.amountSubjectToIof, true)} de aportes recentes
                        sujeitos a ~{iofPreview.estimatedIofRatePct.toFixed(0)}% de IOF sobre o
                        rendimento (~{formatCurrency(iofPreview.estimatedIofFee, true)}). Isento após{' '}
                        {iofPreview.daysUntilNextIofFree} dia(s)
                        {iofPreview.nextIofFreeDateISO
                          ? ` (${iofPreview.nextIofFreeDateISO})`
                          : ''}
                        .
                      </p>
                    </div>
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
                      Confirmo que este resgate é uma emergência e reduzirá o Escudo abaixo do
                      Chão Intocável de {effectiveShieldHealth.shieldFloorMonths} meses (
                      {formatCurrency(effectiveShieldHealth.shieldFloorAmount)}).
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
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-50"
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
                    placeholder="Ex: Viagem Europa, Troca do Carro, Entrada Imóvel..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="goal-pillar-select"
                      className="text-xs font-bold text-[#9CA3AF] block"
                    >
                      Pilar
                    </label>
                    <select
                      id="goal-pillar-select"
                      value={goalPillar}
                      onChange={(e) => setGoalPillar(e.target.value as GoalPillar)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                    >
                      <option value="dreams">Sonhos &amp; Bens</option>
                      <option value="wealth">Patrimônio &amp; Liberdade</option>
                      <option value="shield">Escudo de Segurança</option>
                    </select>
                  </div>

                  {goalPillar === 'dreams' && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="goal-layer-select"
                        className="text-xs font-bold text-[#9CA3AF] block"
                      >
                        Camada de Liquidez
                      </label>
                      <select
                        id="goal-layer-select"
                        value={goalLiquidityLayer}
                        onChange={(e) =>
                          setGoalLiquidityLayer(e.target.value as DreamLiquidityLayer)
                        }
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                      >
                        <option value="short_term_d0">Curto Prazo (D+0 · até 2 anos)</option>
                        <option value="medium_term_fixed">Médio Prazo (IPCA / LCI · 2–5 anos)</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="goal-target-input"
                      className="text-xs font-bold text-[#9CA3AF] block"
                    >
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
                    <label
                      htmlFor="goal-current-input"
                      className="text-xs font-bold text-[#9CA3AF] block"
                    >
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
                    <label
                      htmlFor="goal-weight-input"
                      className="text-xs font-bold text-[#9CA3AF] block"
                    >
                      Peso no Rateio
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
                    <label
                      htmlFor="goal-deadline-input"
                      className="text-xs font-bold text-[#9CA3AF] block"
                    >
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

                {goalPillar === 'dreams' && (
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#1E2024] border border-[#383D47] text-xs text-[#F4F5F7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={goalAdjustIpca}
                      onChange={(e) => setGoalAdjustIpca(e.target.checked)}
                    />
                    <span>Corrigir meta pelo IPCA estimado (+4,5% a.a.) na linha do tempo</span>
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
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Target className="w-4 h-4" />
                    <span>
                      {busyAction ? 'Salvando...' : editingGoalId ? 'Salvar Alterações' : 'Criar Meta'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* INTERNAL PILLAR TRANSFER MODAL */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="transfer-pillars-title"
            className="w-full max-w-md rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-[#7182E3]" />
                <h2 id="transfer-pillars-title" className="text-base font-extrabold font-display">
                  Remanejar Entre Potes
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                aria-label="Fechar modal de remanejamento"
                className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitTransfer(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="transfer-from" className="text-xs font-bold text-[#9CA3AF] block">
                  Origem
                </label>
                <select
                  id="transfer-from"
                  value={transferFromId}
                  onChange={(e) => setTransferFromId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                >
                  {effectiveGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({formatCurrency(g.currentAmount)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="transfer-to" className="text-xs font-bold text-[#9CA3AF] block">
                  Destino
                </label>
                <select
                  id="transfer-to"
                  value={transferToId}
                  onChange={(e) => setTransferToId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7]"
                >
                  {effectiveGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({formatCurrency(g.currentAmount)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="transfer-amount" className="text-xs font-bold text-[#9CA3AF] block">
                  Valor a Remanejar (R$)
                </label>
                <input
                  id="transfer-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={transferAmountStr}
                  onChange={(e) => setTransferAmountStr(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-base font-bold tabular-nums text-[#F4F5F7]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="transfer-reason" className="text-xs font-bold text-[#9CA3AF] block">
                  Motivo (Opcional)
                </label>
                <input
                  id="transfer-reason"
                  type="text"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="Ex: Mover gordura acima de 4m para Sonho #1"
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-medium text-[#F4F5F7]"
                />
              </div>

              {transferBreachesFloor && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transferConfirmBelowFloor}
                    onChange={(e) => setTransferConfirmBelowFloor(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Confirmo que este remanejamento reduz o Escudo abaixo do Chão Intocável de{' '}
                    {effectiveShieldHealth.shieldFloorMonths} meses.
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
                  onClick={() => setTransferModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyAction ? 'Transferindo...' : 'Confirmar Remanejamento'}
                </button>
              </div>
            </form>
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
                  {selectableGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({formatCurrency(g.currentAmount)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-contrib-amount"
                    className="text-xs font-bold text-[#9CA3AF] block"
                  >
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
                  <label
                    htmlFor="edit-contrib-date"
                    className="text-xs font-bold text-[#9CA3AF] block"
                  >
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
                <label
                  htmlFor="edit-contrib-source"
                  className="text-xs font-bold text-[#9CA3AF] block"
                >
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
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-50"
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
