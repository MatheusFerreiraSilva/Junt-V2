import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Compass,
  Edit3,
  Plus,
  Sparkles,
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
import { DreamManagerModal } from '../components/investments/DreamManagerModal';
import {
  PillarRedemptionModal,
  type PillarRedemptionMode,
} from '../components/investments/PillarRedemptionModal';
import { InternalPillarTransferModal } from '../components/investments/InternalPillarTransferModal';
import { WindfallRouterModal } from '../components/investments/WindfallRouterModal';
import { WealthCompassModal } from '../components/investments/WealthCompassModal';
import { ProgrammedPurchasesCard } from '../components/cards/ProgrammedPurchasesCard';
import { useDialogFocus } from '../hooks/useDialogFocus';
import {
  calculateInvestmentTimelineETA,
  calculateShieldHealth,
  calculateSmartMonthlyRouting,
  calculateThreePotsSummary,
  calculateWealthCpfAndRebalanceCompass,
  calculateWindfallRoutingOptions,
  ensureSystemPillarVaults,
  evaluateIOFWithdrawalGuard,
  roundMoney,
  SYSTEM_SHIELD_VAULT_ID,
  SYSTEM_WEALTH_VAULT_ID,
  type BigPurchaseAssetType,
  type Goal,
  type GoalContribution,
  type GoalPillar,
  type GoalRedemptionDestination,
  type InvestmentAllocationPolicy,
  type WindfallRoutingOption,
} from '../domain';
import type { ScreenId } from '../types/finance';
import { formatCurrency } from '../utils/formatters';

interface GoalsScreenProps {
  onOpenDepositModal?: (bankId: string) => void;
  onNavigate?: (screen: ScreenId) => void;
}

const PILLAR_SHORT_LABEL: Record<GoalPillar, string> = {
  shield: 'Escudo',
  dreams: 'Sonhos & Bens',
  wealth: 'Patrimônio',
};

function formatContributionSource(source: GoalContribution['source']): string {
  if (source === 'cycle_surplus') return 'Sobra do Mês';
  if (source === 'partner_allowance_sweep') return 'Aporte Extra';
  if (source === 'programmed_purchase_free_cash') return 'Compra Programada (Pote 2A)';
  return '10% da Renda';
}

export const GoalsScreen: React.FC<GoalsScreenProps> = ({ onNavigate }) => {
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
    getWindfallOptions,
    executeWindfallRouting,
    activateTemporaryFocus,
    clearTemporaryFocus,
    updateInvestmentPolicy,
    viewLens = 'couple',
    programmedPurchases = [],
    programmedPurchaseLockedBalance = 0,
    createProgrammedPurchase,
    fundProgrammedPurchase,
    completeProgrammedPurchasePix,
    cancelProgrammedPurchase,
  } = finance;

  const editGoalContribution = updateGoalContribution ?? updateV23GoalContribution;
  const removeGoalContribution = deleteGoalContribution ?? deleteV23GoalContribution;

  // Fallback-safe Protocol X computations (supports full FinanceProvider and partial unit mocks)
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
  const closingSurplus = waterfallResult?.closingLedgers?.closingSurplus ?? 0;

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
      calculateThreePotsSummary(
        effectiveGoals,
        effectiveShieldHealth,
        effectivePolicy,
        programmedPurchases
      ),
    [threePotsSummary, effectiveGoals, effectiveShieldHealth, effectivePolicy, programmedPurchases]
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

  const partnerIdentity = useMemo(() => {
    const p1Uid =
      coupleAccount?.partner1Uid || householdConfig?.memberUids?.[0] || currentUser?.uid || 'partnerA';
    const p2Uid =
      coupleAccount?.partner2Uid ||
      householdConfig?.memberUids?.find((id) => id && id !== p1Uid) ||
      'partnerB';
    const partnerAName =
      state.profile.partner1Name || currentUser?.displayName || 'Parceiro A';
    const partnerBName =
      state.profile.partner2Name && state.profile.partner2Name !== 'Aguardando Par...'
        ? state.profile.partner2Name
        : coupleAccount?.partner2Name || 'Parceiro B';
    return { p1Uid, p2Uid, partnerAName, partnerBName };
  }, [coupleAccount, householdConfig?.memberUids, currentUser, state.profile]);

  const effectiveWealthCompass = useMemo(
    () =>
      wealthCompass ??
      calculateWealthCpfAndRebalanceCompass(
        effectiveGoals.filter((g) => g.pillar === 'wealth'),
        effectivePolicy,
        {
          partnerAUid: partnerIdentity.p1Uid,
          partnerBUid: partnerIdentity.p2Uid,
          partnerAName: partnerIdentity.partnerAName,
          partnerBName: partnerIdentity.partnerBName,
        }
      ),
    [wealthCompass, effectiveGoals, effectivePolicy, partnerIdentity]
  );

  const cancelableFixedTotal = activeBudgetCycle?.cancelableFixedTotal ?? 0;
  const estimatedMonthlyYield =
    shieldMetrics?.estimatedMonthlyYield ??
    roundMoney(
      effectiveThreePots.shieldPot.marketBalance *
        (householdConfig?.monthlyNetYieldRate ?? 0.0085)
    );

  // Modal & UI states (clean, zero legacy forms)
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [simulatorGoal, setSimulatorGoal] = useState<Goal | null>(null);
  const [simulatorAsset, setSimulatorAsset] = useState<BigPurchaseAssetType | undefined>(undefined);

  const [mtmPotType, setMtmPotType] = useState<GoalPillar | null>(null);

  // Deposit Modal state
  const [depositModalOpen, setDepositModalOpen] = useState(false);
  const [depositGoalId, setDepositGoalId] = useState<string>('');
  const [depositAmountStr, setDepositAmountStr] = useState<string>('');
  const [depositSource, setDepositSource] =
    useState<GoalContribution['source']>('mandatory_10_percent');
  const [depositError, setDepositError] = useState<string | null>(null);

  // Protocol X Modals
  const [dreamModalOpen, setDreamModalOpen] = useState(false);
  const [editingDream, setEditingDream] = useState<Goal | null>(null);

  const [redemptionModalOpen, setRedemptionModalOpen] = useState(false);
  const [redemptionMode, setRedemptionMode] = useState<PillarRedemptionMode>('shield_fat');
  const [redemptionInitialGoal, setRedemptionInitialGoal] = useState<Goal | null>(null);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferInitialFromPot, setTransferInitialFromPot] = useState<GoalPillar>('shield');

  const [windfallModalOpen, setWindfallModalOpen] = useState(false);
  const [compassModalOpen, setCompassModalOpen] = useState(false);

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

  const depositDialogRef = useDialogFocus(depositModalOpen, () => setDepositModalOpen(false));
  const editContribDialogRef = useDialogFocus(Boolean(editingContrib), () =>
    setEditingContrib(null)
  );

  const selectableGoals = useMemo(() => {
    const byId = new Map<string, Goal>();
    for (const g of v23Goals) {
      if (g.id) byId.set(g.id, g);
    }
    for (const g of effectiveGoals) {
      if (g.id && !byId.has(g.id)) {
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
    const shieldG =
      v23Goals.find((g) => g.pillar === 'shield') ??
      effectiveGoals.find((g) => g.pillar === 'shield');
    if (shieldG) {
      if (!map.has('goal_escudo_principal')) map.set('goal_escudo_principal', shieldG.title);
      if (!map.has(SYSTEM_SHIELD_VAULT_ID)) map.set(SYSTEM_SHIELD_VAULT_ID, shieldG.title);
    } else {
      map.set(SYSTEM_SHIELD_VAULT_ID, 'Escudo de Segurança');
    }
    const wealthG =
      v23Goals.find((g) => g.pillar === 'wealth') ??
      effectiveGoals.find((g) => g.pillar === 'wealth');
    if (wealthG) {
      if (!map.has(SYSTEM_WEALTH_VAULT_ID)) map.set(SYSTEM_WEALTH_VAULT_ID, wealthG.title);
    }
    return map;
  }, [v23Goals, effectiveGoals]);

  const shieldGoal =
    v23Goals.find((g) => g.pillar === 'shield') ??
    effectiveGoals.find((g) => g.pillar === 'shield') ??
    null;

  const wealthGoal =
    v23Goals.find((g) => g.pillar === 'wealth') ??
    effectiveGoals.find((g) => g.pillar === 'wealth') ??
    null;

  const dreamGoals = useMemo(
    () =>
      effectiveGoals
        .filter((g) => g.pillar === 'dreams')
        .sort((a, b) => {
          const pa = a.priorityOrder ?? Number.MAX_SAFE_INTEGER;
          const pb = b.priorityOrder ?? Number.MAX_SAFE_INTEGER;
          if (pa !== pb) return pa - pb;
          return (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31');
        }),
    [effectiveGoals]
  );

  const topDreamGoal = dreamGoals[0] ?? null;

  // Handlers
  const openSimulator = (goal?: Goal | null, asset?: BigPurchaseAssetType) => {
    if (onNavigate && !goal && !asset) {
      onNavigate('installments');
      return;
    }
    setSimulatorGoal(goal ?? null);
    setSimulatorAsset(asset);
    setSimulatorOpen(true);
  };

  const openDepositModal = (goal?: Goal | null) => {
    setDepositError(null);
    setFeedbackError(null);
    setDepositGoalId(goal?.id || selectableGoals[0]?.id || SYSTEM_SHIELD_VAULT_ID);
    setDepositAmountStr('');
    setDepositSource('mandatory_10_percent');
    setDepositModalOpen(true);
  };

  const openRedemptionModal = (mode: PillarRedemptionMode, goal?: Goal | null) => {
    setFeedbackError(null);
    setRedemptionMode(mode);
    setRedemptionInitialGoal(
      goal ??
        (mode === 'wealth_extraordinary'
          ? wealthGoal
          : mode === 'dream_purchase'
          ? topDreamGoal
          : shieldGoal)
    );
    setRedemptionModalOpen(true);
  };

  const openDreamModal = (dream?: Goal | null) => {
    setFeedbackError(null);
    setEditingDream(dream ?? null);
    setDreamModalOpen(true);
  };

  const openTransferModal = (fromPot: GoalPillar) => {
    setFeedbackError(null);
    setTransferInitialFromPot(fromPot);
    setTransferModalOpen(true);
  };

  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepositError(null);
    setFeedbackMsg(null);

    const parsedAmount = roundMoney(
      Math.max(0, parseFloat(depositAmountStr.replace(',', '.')) || 0)
    );
    if (!depositGoalId) {
      setDepositError('Selecione um cofre ou meta de destino.');
      return;
    }
    if (parsedAmount <= 0) {
      setDepositError('Informe um valor maior que zero.');
      return;
    }

    setBusyAction(true);
    try {
      await contributeToV23Goal(depositGoalId, parsedAmount, depositSource);
      setDepositModalOpen(false);
      setFeedbackMsg(`Aporte de ${formatCurrency(parsedAmount)} registrado com sucesso.`);
    } catch (err: unknown) {
      setDepositError(
        err instanceof Error ? err.message : 'Não foi possível registrar o aporte.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveDream = async (payload: {
    editingGoalId?: string;
    goalData: Omit<Goal, 'id'>;
    activateFocus: boolean;
    focusRatio: number;
    clearFocus: boolean;
  }) => {
    setFeedbackError(null);
    setFeedbackMsg(null);
    let savedId = payload.editingGoalId;

    if (payload.editingGoalId) {
      await updateV23Goal(payload.editingGoalId, payload.goalData);
    } else {
      const created = await createV23Goal(payload.goalData);
      savedId = created?.id;
    }

    if (payload.activateFocus && savedId && activateTemporaryFocus) {
      await activateTemporaryFocus(
        savedId,
        payload.focusRatio,
        `Foco temporário em ${payload.goalData.title}`
      );
    } else if (payload.clearFocus && clearTemporaryFocus) {
      await clearTemporaryFocus();
    }

    setFeedbackMsg(
      payload.editingGoalId
        ? `Sonho "${payload.goalData.title}" atualizado na fila de prioridade.`
        : `Sonho "${payload.goalData.title}" adicionado à fila do Pote 2.`
    );
  };

  const handleMoveDreamPriority = async (dream: Goal, direction: 'up' | 'down') => {
    const idx = dreamGoals.findIndex((g) => g.id && g.id === dream.id);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= dreamGoals.length) return;

    const targetDream = dreamGoals[swapIdx];
    if (!dream.id || !targetDream?.id) return;

    const dreamOrder = dream.priorityOrder ?? idx + 1;
    const targetOrder = targetDream.priorityOrder ?? swapIdx + 1;
    const nextDreamOrder = dreamOrder === targetOrder ? swapIdx + 1 : targetOrder;
    const nextTargetOrder = dreamOrder === targetOrder ? idx + 1 : dreamOrder;

    setFeedbackError(null);
    setBusyAction(true);
    try {
      await updateV23Goal(dream.id, { priorityOrder: nextDreamOrder });
      await updateV23Goal(targetDream.id, { priorityOrder: nextTargetOrder });
      setFeedbackMsg(`Ordem da fila atualizada para "${dream.title}".`);
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao reordenar fila.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSafeDeleteDream = async (goal: Goal) => {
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
      const remaining = roundMoney(Math.max(0, goal.currentAmount || 0));
      let transferredNote = '';

      if (remaining > 0.005) {
        const nextDream = dreamGoals.find((d) => d.id && d.id !== goal.id);
        const fallbackTarget = nextDream ?? shieldGoal ?? wealthGoal;
        if (!fallbackTarget?.id || !transferBetweenPillars) {
          throw new Error(
            'Não foi encontrado cofre de destino para preservar o saldo antes de excluir este sonho.'
          );
        }
        await transferBetweenPillars({
          fromGoalId: goal.id,
          toGoalId: fallbackTarget.id,
          amount: remaining,
          reason: `Transferência segura ao remover sonho "${goal.title}"`,
          confirmedBelowFloor: false,
        });
        transferredNote = ` Saldo de ${formatCurrency(remaining)} transferido para "${fallbackTarget.title}".`;
      }

      if (
        effectivePolicy.mode === 'temporary_focus' &&
        effectivePolicy.temporaryFocusGoalId === goal.id &&
        clearTemporaryFocus
      ) {
        await clearTemporaryFocus();
      }

      await deleteV23Goal(goal.id);
      setFeedbackMsg(`Meta "${goal.title}" removida.${transferredNote}`);
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao remover objetivo.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmRedemption = async (params: {
    goalId: string;
    amount: number;
    reason: string;
    destination: GoalRedemptionDestination;
    confirmedEmergency: boolean;
  }) => {
    setFeedbackError(null);
    setFeedbackMsg(null);

    if (redeemFromGoal) {
      const res = await redeemFromGoal(params);
      setFeedbackMsg(
        res.triggerShieldRecoveryMode
          ? `Resgate de emergência de ${formatCurrency(
              params.amount
            )} registrado. Modo Recuperação 100% Escudo ativado.`
          : `Resgate de ${formatCurrency(params.amount)} registrado na auditoria.`
      );
      return;
    }

    await withdrawFromV23Goal(params.goalId, params.amount, {
      allowBelowShieldFloor: params.confirmedEmergency,
    });
    setFeedbackMsg(`Resgate de ${formatCurrency(params.amount)} registrado.`);
  };

  const handleConfirmTransfer = async (params: {
    fromGoalId: string;
    toGoalId: string;
    amount: number;
    reason?: string;
    confirmedBelowFloor: boolean;
  }) => {
    if (!transferBetweenPillars) {
      throw new Error('Remanejamento entre potes indisponível neste contexto.');
    }
    setFeedbackError(null);
    setFeedbackMsg(null);
    await transferBetweenPillars(params);
    setFeedbackMsg(
      `Remanejamento interno de ${formatCurrency(
        params.amount
      )} concluído sem impacto no caixa do mês.`
    );
  };

  const handleGetWindfallOptions = (amount: number): WindfallRoutingOption[] => {
    if (getWindfallOptions) {
      return getWindfallOptions(amount);
    }
    return calculateWindfallRoutingOptions(
      amount,
      effectiveGoals,
      effectiveShieldHealth,
      effectivePolicy
    );
  };

  const handleExecuteWindfall = async (option: WindfallRoutingOption) => {
    setFeedbackError(null);
    setFeedbackMsg(null);
    if (executeWindfallRouting) {
      await executeWindfallRouting(option);
    } else {
      for (const alloc of option.allocations) {
        if (alloc.amount > 0) {
          await contributeToV23Goal(alloc.goalId, alloc.amount, 'cycle_surplus');
        }
      }
    }
    setFeedbackMsg(
      `Rota "${option.title}" (${formatCurrency(option.windfallAmount)}) executada nos potes!`
    );
  };

  const handleSaveWealthCompass = async (params: {
    wealthGoalId: string;
    custodyByPartner: Record<string, number>;
    wealthCpfSplitTarget: { partnerAPct: number; partnerBPct: number };
    wealthAssetClasses: InvestmentAllocationPolicy['wealthAssetClasses'];
  }) => {
    setFeedbackError(null);
    setFeedbackMsg(null);
    await updateV23Goal(params.wealthGoalId, {
      custodyByPartner: params.custodyByPartner,
    });
    if (updateInvestmentPolicy) {
      await updateInvestmentPolicy({
        wealthCpfSplitTarget: params.wealthCpfSplitTarget,
        wealthAssetClasses: params.wealthAssetClasses,
      });
    }
    setFeedbackMsg('Bússola de CPF e classes do Pote 3 atualizada sem necessidade de venda.');
  };

  const handleClearFocus = async () => {
    if (!clearTemporaryFocus) return;
    setFeedbackError(null);
    setBusyAction(true);
    try {
      await clearTemporaryFocus();
      setFeedbackMsg('Modo Foco Temporário desativado. Piloto automático trifásico retomado.');
    } catch (err: unknown) {
      setFeedbackError(err instanceof Error ? err.message : 'Erro ao desativar Modo Foco.');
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

  const handleConfirmMarkToMarket = async (potType: GoalPillar, newBalance: number) => {
    if (!updatePotMarketBalance) {
      throw new Error('Atualização de saldo real por pote indisponível.');
    }
    const res = await updatePotMarketBalance(potType, newBalance);
    const label = PILLAR_SHORT_LABEL[potType];
    setFeedbackMsg(
      res.didAccelerateDream && res.yieldRoutedToDreamLabel
        ? `Saldo real de ${label} atualizado (${formatCurrency(
            newBalance,
            true
          )}) · Rendimento acelerou ${res.yieldRoutedToDreamLabel}!`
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
            onClick={() => setWindfallModalOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#26292E] border border-[#383D47] hover:border-[#56F09A] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[#56F09A]" />
            <span>Roteador de Boladas</span>
          </button>

          <button
            type="button"
            onClick={() => openDreamModal(null)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#26292E] border border-[#383D47] hover:border-[#7182E3] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Target className="w-4 h-4 text-[#7182E3]" />
            <span>Novo Sonho</span>
          </button>

          <button
            type="button"
            onClick={() => openDepositModal(shieldGoal)}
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
        onOpenRedeemFat={() => openRedemptionModal('shield_fat', shieldGoal)}
        onClearTemporaryFocus={() => void handleClearFocus()}
      />

      {/* 2. TANQUE VISUAL DO ESCUDO (0m -> 4m -> 10m -> >10m) */}
      <ShieldTankVisualizer
        shieldPot={effectiveThreePots.shieldPot}
        shieldHealth={effectiveShieldHealth}
        rollingEssentialCost={effectiveRollingEssentialCost}
        cancelableFixedTotal={cancelableFixedTotal}
        estimatedMonthlyYield={estimatedMonthlyYield}
        onOpenMarkToMarket={() => setMtmPotType('shield')}
        onOpenRedeemModal={(mode) => openRedemptionModal(mode, shieldGoal)}
        onOpenTransfer={() => openTransferModal('shield')}
        onOpenSimulator={() => openSimulator(null)}
      />

      {/* 3. CONSOLIDADO DO PORTFÓLIO + GRID DOS 3 POTES REAIS */}
      <ThreePotsOverviewGrid
        threePotsSummary={effectiveThreePots}
        shieldHealth={effectiveShieldHealth}
        smartRouting={effectiveSmartRouting}
        goals={effectiveGoals}
        wealthCompass={effectiveWealthCompass}
        policy={effectivePolicy}
        mandatoryMonthlyAmount={effectiveMandatoryAmount}
        onOpenDepositModal={(g) => openDepositModal(g ?? shieldGoal)}
        onOpenMarkToMarket={(pot) => setMtmPotType(pot)}
        onOpenNewDreamModal={() => openDreamModal(null)}
        onOpenCompleteDreamPurchase={(dream) => openRedemptionModal('dream_purchase', dream)}
        onOpenSimulateDream={(dream) => openSimulator(dream)}
        onOpenEditGoal={(dream) => openDreamModal(dream)}
        onDeleteGoal={(dream) => void handleSafeDeleteDream(dream)}
        onMoveDreamPriority={(dream, dir) => void handleMoveDreamPriority(dream, dir)}
        onClearTemporaryFocus={() => void handleClearFocus()}
        onOpenPillarTransfer={(fromPot) => openTransferModal(fromPot)}
        onOpenWealthCompass={() => setCompassModalOpen(true)}
        onOpenRedeemWealth={() => openRedemptionModal('wealth_extraordinary', wealthGoal)}
        onQuickRouteDeposit={(id, amt) => void handleQuickRouteDeposit(id, amt)}
        busyAction={busyAction}
      />

      {/* 3B. ENVELOPES DE COMPRA PROGRAMADA (POTE 2A BLINDADO) */}
      <ProgrammedPurchasesCard
        programmedPurchases={programmedPurchases}
        programmedPurchaseLockedBalance={
          programmedPurchaseLockedBalance ||
          effectiveThreePots.dreamsPot.programmedPurchaseLockedBalance ||
          0
        }
        dreamsFreeForQueueBalance={
          effectiveThreePots.dreamsPot.dreamsFreeForQueueBalance ??
          effectiveThreePots.dreamsPot.marketBalance
        }
        freeCashInAccountNow={waterfallResult?.freeCashInAccountNow ?? 0}
        viewLens={viewLens}
        goals={effectiveGoals}
        onCreateEnvelope={async (input) => {
          if (!createProgrammedPurchase) {
            throw new Error('Criação de Compra Programada indisponível.');
          }
          return createProgrammedPurchase(input);
        }}
        onFundEnvelope={async (envelopeId, amount, source) => {
          if (!fundProgrammedPurchase) {
            throw new Error('Aporte em Compra Programada indisponível.');
          }
          await fundProgrammedPurchase(envelopeId, amount, source);
        }}
        onCompletePixPurchase={async (envelopeId) => {
          if (!completeProgrammedPurchasePix) {
            throw new Error('Conclusão no Pix indisponível.');
          }
          await completeProgrammedPurchasePix(envelopeId);
        }}
        onCancelEnvelope={async (envelopeId) => {
          if (cancelProgrammedPurchase) {
            await cancelProgrammedPurchase(envelopeId);
          }
        }}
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

      {/* MODAIS MODULARES DO PROTOCOLO X */}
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

      <DreamManagerModal
        isOpen={dreamModalOpen}
        editingGoal={editingDream}
        existingDreamsCount={dreamGoals.length}
        shieldHealth={effectiveShieldHealth}
        policy={effectivePolicy}
        onClose={() => setDreamModalOpen(false)}
        onSaveDream={handleSaveDream}
      />

      <PillarRedemptionModal
        isOpen={redemptionModalOpen}
        mode={redemptionMode}
        initialGoal={redemptionInitialGoal}
        goals={effectiveGoals}
        contributions={v23GoalContributions}
        shieldHealth={effectiveShieldHealth}
        previewIOF={previewWithdrawalIOF}
        onClose={() => setRedemptionModalOpen(false)}
        onConfirmRedemption={handleConfirmRedemption}
      />

      <InternalPillarTransferModal
        isOpen={transferModalOpen}
        initialFromPot={transferInitialFromPot}
        goals={effectiveGoals}
        shieldHealth={effectiveShieldHealth}
        onClose={() => setTransferModalOpen(false)}
        onConfirmTransfer={handleConfirmTransfer}
      />

      <WindfallRouterModal
        isOpen={windfallModalOpen}
        cycleClosingSurplus={closingSurplus}
        getOptions={handleGetWindfallOptions}
        onClose={() => setWindfallModalOpen(false)}
        onExecute={handleExecuteWindfall}
      />

      <WealthCompassModal
        isOpen={compassModalOpen}
        wealthGoal={wealthGoal}
        policy={effectivePolicy}
        partnerAUid={partnerIdentity.p1Uid}
        partnerBUid={partnerIdentity.p2Uid}
        partnerAName={partnerIdentity.partnerAName}
        partnerBName={partnerIdentity.partnerBName}
        onClose={() => setCompassModalOpen(false)}
        onSaveCompass={handleSaveWealthCompass}
      />

      {/* CLEAN DEPOSIT MODAL */}
      {depositModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            ref={depositDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="deposit-modal-title"
            className="w-full max-w-md rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="deposit-modal-title" className="text-base font-extrabold font-display">
                Registrar Aporte nos 3 Potes
              </h2>
              <button
                type="button"
                onClick={() => setDepositModalOpen(false)}
                aria-label="Fechar modal de aporte"
                className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitDeposit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="deposit-goal-select" className="text-xs font-bold text-[#9CA3AF] block">
                  Cofre / Meta de Destino
                </label>
                <select
                  id="deposit-goal-select"
                  value={depositGoalId}
                  onChange={(e) => setDepositGoalId(e.target.value)}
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
                <label htmlFor="deposit-amount-input" className="text-xs font-bold text-[#9CA3AF] block">
                  Valor (R$)
                </label>
                <input
                  id="deposit-amount-input"
                  type="number"
                  min="0.01"
                  step="0.01"
                  autoFocus
                  value={depositAmountStr}
                  onChange={(e) => setDepositAmountStr(e.target.value)}
                  placeholder="500,00"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-base font-bold tabular-nums text-[#F4F5F7]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="deposit-source-select" className="text-xs font-bold text-[#9CA3AF] block">
                  Origem do Aporte
                </label>
                <select
                  id="deposit-source-select"
                  value={depositSource}
                  onChange={(e) =>
                    setDepositSource(e.target.value as GoalContribution['source'])
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-medium text-[#F4F5F7]"
                >
                  <option value="mandatory_10_percent">10% da Renda</option>
                  <option value="cycle_surplus">Sobra do Mês</option>
                  <option value="partner_allowance_sweep">Aporte Extra</option>
                </select>
              </div>

              {depositError && (
                <p role="alert" className="text-xs font-semibold text-rose-300">
                  {depositError}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDepositModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyAction ? 'Salvando...' : 'Confirmar Aporte'}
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
            ref={editContribDialogRef}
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
                  disabled={editingContrib.source === 'programmed_purchase_free_cash'}
                  onChange={(e) =>
                    setEditContribSource(e.target.value as GoalContribution['source'])
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-medium text-[#F4F5F7] disabled:opacity-60"
                >
                  <option value="mandatory_10_percent">10% da Renda</option>
                  <option value="cycle_surplus">Sobra do Mês</option>
                  <option value="partner_allowance_sweep">Aporte Extra</option>
                  {editContribSource === 'programmed_purchase_free_cash' && (
                    <option value="programmed_purchase_free_cash">Compra Programada (Pote 2A)</option>
                  )}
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
