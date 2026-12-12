import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Users,
  AlertTriangle,
  RefreshCw,
  Save,
  Check,
  CheckCircle2,
  X,
  RotateCcw,
  Trash2,
  Palette,
  Tag,
  Bell,
  Copy,
  Share2,
  UserMinus,
  UploadCloud,
  Lock,
  Unlock,
  Calendar,
  Shield,
  Layers,
  Stethoscope,
  Sparkles,
  Plus,
  ArrowLeftRight,
  Sliders,
  CreditCard,
  Pencil,
} from 'lucide-react';
import { useFinance, CATEGORIES_BASE } from '../context/FinanceContext';
import { CategoryKey, CreditCardConfig, DestinationKey } from '../types/finance';
import { JuntoLogo } from '../components/JuntoLogo';
import { PartnerMonogram } from '../components/PartnerMonogram';
import type { CoupleInviteRecord } from '../lib/clientCouples';
import {
  THEME_PRESETS,
  COUPLE_COLOR_SWATCHES,
  DEFAULT_THEME_PRESET,
  DEFAULT_PARTNER_A_COLOR,
  DEFAULT_PARTNER_B_COLOR,
  DEFAULT_MOTION_PREFERENCE,
  type ThemePresetId,
  type MotionPreference,
} from '../lib/accountPreferences';
import { formatCurrency } from '../utils/formatters';
import { BankSyncModal } from '../components/BankSyncModal';
import { MedicalCareerSettings } from '../components/MedicalCareerSettings';
import { ProtocolXStrategySettings } from '../components/investments/ProtocolXStrategySettings';
import { BilateralRuleProposalsPanel } from '../components/governance/BilateralRuleProposalsPanel';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { BudgetRebalanceModal } from '../components/modals/BudgetRebalanceModal';
import {
  rebalanceBudget,
  computeCompetenceBudgetSnapshot,
  previewFutureMonthsScope,
  DESTINATION_NAMES,
  type RebalanceResult,
} from '../utils/rebalanceBudgetEngine';
import {
  requestPushPermission,
  sendTestNotification,
  getBrowserPermissionStatus,
} from '../utils/pushNotificationEngine';
import {
  parseExplicitYieldInput,
  parseReserveMonthsInput,
  parseDeclaredIncomeInput,
  serializeFinancialParametersBackup,
  parseFinancialParametersBackup,
  type CoupleHeaderSyncKey,
} from '../lib/coupleSnapshot';
import { routeMonthlyInvestments } from '../domain/shieldEngine';

type SettingsBlock = 'all' | 'casal' | 'cascata' | 'escudo' | 'medico';

export const SettingsScreen: React.FC = () => {
  const {
    state,
    totalIncome,
    patchCoupleProfile,
    headerSaveError,
    syncConflict,
    headerConflicts,
    resolveHeaderConflict,
    categoryLocks,
    applyBudgetRebalanceProposal,
    appearanceSyncStatus,
    retryAppearanceSync,
    saveCurrentAppearance,
    activeThemePreset,
    partnerAColor,
    partnerBColor,
    motionPreference,
    setThemePreset,
    setPartnerColors,
    swapPartnerColors,
    setMotionPreference,
    clearAllData,
    purgeAllHouseholdAndUserData,
    triggerCelebration,
    keywordRules,
    addKeywordRule,
    removeKeywordRule,
    autoCategorizeDescription,
    detectedSubscriptions,
    dismissSubscription,
    confirmSubscriptionAsExpense,
    coupleAccount,
    activeInvite,
    generateNewInviteCode,
    previewCoupleInviteCode,
    joinCoupleWithInviteCode,
    unlinkCouple,
    pushSettings,
    updatePushSettings,
    householdConfig,
    v23Preferences,
    v23Goals,
    shieldMetrics,
    waterfallResult,
    creditDebitSummary,
    billReserveVault,
    v23InstallmentPlans,
    currentUser,
    saveHouseholdConfig,
    updateV23Preferences,
    requiresBilateralCoSign = false,
    proposeSharedRuleChange,
    incomingProposalsForMe = [],
  } = useFinance();

  const [activeBlock, setActiveBlock] = useState<SettingsBlock>('all');
  const dirtyBudget = useRef(new Set<string>());
  const budgetBaseline = useRef<Record<string, number | boolean>>({});
  const dirtyProfile = useRef(new Set<string>());
  const [backupPreview, setBackupPreview] = useState<ReturnType<
    typeof parseFinancialParametersBackup
  > | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const backupBaseline = useRef<Record<string, unknown>>({});
  const draftBaseline = useRef<Record<string, unknown>>({});

  const markProfileDirty = (key: keyof typeof state.profile) => {
    if (!dirtyProfile.current.has(key)) draftBaseline.current[key] = state.profile[key];
    dirtyProfile.current.add(key);
  };
  const profileDraftConflicts = (keys: readonly string[]) =>
    keys.filter(
      (key) =>
        dirtyProfile.current.has(key) &&
        state.profile[key as keyof typeof state.profile] !== draftBaseline.current[key]
    );

  // ==========================================
  // BLOCO 1 — CASAL & PAREAMENTO STATE
  // ==========================================
  const [partner1Name, setPartner1Name] = useState(state.profile.partner1Name);
  const [partner2Name, setPartner2Name] = useState(state.profile.partner2Name);
  const [taxIdsInput, setTaxIdsInput] = useState(() =>
    (householdConfig.memberTaxIds || []).join(', ')
  );
  const [inputInviteCode, setInputInviteCode] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return (params.get('invite') || params.get('convite') || '').toUpperCase();
    }
    return '';
  });
  const [inviteFeedback, setInviteFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [inviteBusy, setInviteBusy] = useState<'generate' | 'preview' | 'merge' | 'unlink' | null>(null);
  const [invitePreview, setInvitePreview] = useState<CoupleInviteRecord | null>(null);
  const [confirmUnlinkOpen, setConfirmUnlinkOpen] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [sharedInvite, setSharedInvite] = useState(false);

  // ==========================================
  // BLOCO 2 — CASCATA DE 6 CAMADAS & CARTÕES
  // ==========================================
  const [cycleStartDay, setCycleStartDay] = useState(String(householdConfig.cycleStartDay));
  const [wave2Day, setWave2Day] = useState(String(v23Preferences.wave2Day));
  const [mandatoryGoalPct, setMandatoryGoalPct] = useState(
    String(Math.round(householdConfig.mandatoryGoalRate * 100))
  );
  const [housingCapPct, setHousingCapPct] = useState(
    String(Math.round(householdConfig.housingCapRate * 100))
  );
  const [otherFixedCapPct, setOtherFixedCapPct] = useState(
    String(Math.round((householdConfig.otherFixedCapRate ?? 0.1) * 100))
  );
  const [routineCapPct, setRoutineCapPct] = useState(
    String(Math.round((householdConfig.routineCapRate ?? 0.15) * 100))
  );
  const [allowancesCapPct, setAllowancesCapPct] = useState(
    String(Math.round((householdConfig.allowancesCapRate ?? 0.15) * 100))
  );
  const [allowanceFloor, setAllowanceFloor] = useState(String(householdConfig.allowanceFloor));
  const [allowanceCap, setAllowanceCap] = useState(String(householdConfig.allowanceCap));
  const [groceriesDefault, setGroceriesDefault] = useState(
    String(v23Preferences.defaultGroceriesBudget)
  );
  const [routineDefault, setRoutineDefault] = useState(
    String(v23Preferences.defaultRoutineBudget)
  );
  const [bufferDefault, setBufferDefault] = useState(
    String(v23Preferences.defaultBufferLimit)
  );
  const [cascadeSavedMsg, setCascadeSavedMsg] = useState<string | null>(null);
  const [cosignStatusMsg, setCosignStatusMsg] = useState<string | null>(null);

  // CRUD Cartões de Crédito (Fatura & Vencimento)
  const [cardFormOpen, setCardFormOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [cardNameInput, setCardNameInput] = useState('');
  const [cardIssuerInput, setCardIssuerInput] = useState('');
  const [cardLast4Input, setCardLast4Input] = useState('');
  const [cardClosingDayInput, setCardClosingDayInput] = useState('10');
  const [cardDueDayInput, setCardDueDayInput] = useState('17');
  const [cardLimitInput, setCardLimitInput] = useState('');
  const [cardOwnerUidInput, setCardOwnerUidInput] = useState('');
  const [cardBusy, setCardBusy] = useState(false);
  const [cardErrorMsg, setCardErrorMsg] = useState<string | null>(null);
  const [cardFeedbackMsg, setCardFeedbackMsg] = useState<string | null>(null);

  const [partner1Income, setPartner1Income] = useState(state.profile.partner1Income.toString());
  const [partner2Income, setPartner2Income] = useState(state.profile.partner2Income.toString());
  const numP1 = parseFloat(partner1Income.replace(',', '.')) || 0;
  const numP2 = parseFloat(partner2Income.replace(',', '.')) || 0;
  const currentIncome = numP1 + numP2 > 0 ? numP1 + numP2 : totalIncome;

  // Competence & Rebalance table (kept for granular envelope adjustments & test parity)
  const [selectedCompetence, setSelectedCompetence] = useState<string>(
    state.currentMonth || new Date().toISOString().slice(0, 7)
  );
  const [applyToFutureMonths, setApplyToFutureMonths] = useState<boolean>(false);
  const [overwriteApprovedFutureMonths, setOverwriteApprovedFutureMonths] =
    useState<boolean>(false);

  const liveCompetenceSnapshot = useMemo(
    () => computeCompetenceBudgetSnapshot(state, selectedCompetence),
    [state, selectedCompetence]
  );

  const [pctMoradia, setPctMoradia] = useState<number>(
    liveCompetenceSnapshot.currentPercentages.moradia ?? 30
  );
  const [pctTransporte, setPctTransporte] = useState<number>(
    liveCompetenceSnapshot.currentPercentages.transporte ?? 10
  );
  const [pctComida, setPctComida] = useState<number>(
    liveCompetenceSnapshot.currentPercentages.comida ?? 15
  );
  const [pctLazer, setPctLazer] = useState<number>(
    liveCompetenceSnapshot.currentPercentages.lazer ?? 15
  );
  const [pctProtecao, setPctProtecao] = useState<number>(
    liveCompetenceSnapshot.currentPercentages.protecao ?? 10
  );
  const [pctProfissional, setPctProfissional] = useState<number>(
    liveCompetenceSnapshot.currentPercentages.profissional ?? 10
  );
  const [pctInvestimentos, setPctInvestimentos] = useState<number>(
    liveCompetenceSnapshot.currentPercentages.investimentos ?? 10
  );

  const [localLocks, setLocalLocks] = useState<Record<DestinationKey, boolean>>(() => ({
    ...liveCompetenceSnapshot.locks,
  }));

  const defaultFloors: Record<DestinationKey, number> = {
    ...liveCompetenceSnapshot.floorsR$,
    investimentos:
      liveCompetenceSnapshot.plannedNetIncome > 0
        ? (liveCompetenceSnapshot.floorsR$.investimentos / liveCompetenceSnapshot.plannedNetIncome) *
          100
        : state.categoryFloors?.investimentos ?? 0,
  };

  const [pisoMoradia, setPisoMoradia] = useState<number>(defaultFloors.moradia ?? 0);
  const [pisoTransporte, setPisoTransporte] = useState<number>(defaultFloors.transporte ?? 0);
  const [pisoComida, setPisoComida] = useState<number>(defaultFloors.comida ?? 0);
  const [pisoLazer, setPisoLazer] = useState<number>(defaultFloors.lazer ?? 0);
  const [pisoProtecao, setPisoProtecao] = useState<number>(defaultFloors.protecao ?? 0);
  const [pisoProfissional, setPisoProfissional] = useState<number>(defaultFloors.profissional ?? 0);
  const [pisoInvestimentosPct] = useState<number>(defaultFloors.investimentos ?? 0);

  const [rebalanceProposal, setProposedRebalance] = useState<RebalanceResult | null>(null);
  const [previewSignature, setPreviewSignature] = useState<string | null>(null);
  const [previewRevision, setPreviewRevision] = useState<number>(0);
  const [rebalanceMessage, setRebalanceMessage] = useState<string | null>(null);
  const [isRebalanceModalOpen, setIsRebalanceModalOpen] = useState(false);

  // ==========================================
  // BLOCO 3 — PARÂMETROS DO ESCUDO & PATRIMÔNIO
  // ==========================================
  const [shieldFloorMonthsInput, setShieldFloorMonthsInput] = useState(
    String(householdConfig.shieldFloorMonths)
  );
  const [shieldTargetMonthsInput, setShieldTargetMonthsInput] = useState(
    String(householdConfig.shieldTargetMonths)
  );
  const [monthlyNetYieldPctInput, setMonthlyNetYieldPctInput] = useState(
    ((householdConfig.monthlyNetYieldRate ?? 0.0085) * 100).toFixed(2)
  );
  const [goalWeightsDraft, setGoalWeightsDraft] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const rule of householdConfig.goalAllocationRules || []) {
      if (rule?.goalId) map[rule.goalId] = rule.weight;
    }
    return map;
  });
  const [reserveMonths, setReserveMonths] = useState<string>(
    String(state.profile.emergencyReserveMonthsTarget ?? 6)
  );
  const [expectedYield, setExpectedYield] = useState<string>(
    state.profile.expectedYieldAnnual !== undefined && state.profile.expectedYieldAnnual !== null
      ? String(state.profile.expectedYieldAnnual)
      : '6.5'
  );
  const [profileSectionError, setProfileSectionError] = useState<string | null>(null);
  const [patrimonialSectionError, setPatrimonialSectionError] = useState<string | null>(null);

  // ==========================================
  // BLOCO 4 — PERFIL MÉDICO, CSV & REGRAS
  // ==========================================
  const [defaultShiftTaxPct, setDefaultShiftTaxPct] = useState(
    String(Math.round(householdConfig.defaultShiftTaxRate * 100))
  );
  const [newHospitalInput, setNewHospitalInput] = useState('');
  const [isAddingAccount, setIsAddingAccount] = useState(false);
  const [newKeyword, setNewKeyword] = useState('');
  const [newKeyCategory, setNewKeyCategory] = useState<CategoryKey>('comida');
  const [newKeySubcat, setNewKeySubcat] = useState('');
  const [testDescription, setTestDescription] = useState('');
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);

  // Clear / Reset Data
  const [showClearDataModal, setShowClearDataModal] = useState(false);
  const [isClearingData, setIsClearingData] = useState(false);
  const [clearSuccessMsg, setClearSuccessMsg] = useState<string | null>(null);
  const [clearErrorMsg, setClearErrorMsg] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(false);

  // Keep editable competence values synchronized
  useEffect(() => {
    if (!dirtyBudget.current.has('pct.moradia'))
      setPctMoradia(liveCompetenceSnapshot.currentPercentages.moradia ?? 30);
    if (!dirtyBudget.current.has('pct.transporte'))
      setPctTransporte(liveCompetenceSnapshot.currentPercentages.transporte ?? 10);
    if (!dirtyBudget.current.has('pct.comida'))
      setPctComida(liveCompetenceSnapshot.currentPercentages.comida ?? 15);
    if (!dirtyBudget.current.has('pct.lazer'))
      setPctLazer(liveCompetenceSnapshot.currentPercentages.lazer ?? 15);
    if (!dirtyBudget.current.has('pct.protecao'))
      setPctProtecao(liveCompetenceSnapshot.currentPercentages.protecao ?? 10);
    if (!dirtyBudget.current.has('pct.profissional'))
      setPctProfissional(liveCompetenceSnapshot.currentPercentages.profissional ?? 10);
    if (!dirtyBudget.current.has('pct.investimentos'))
      setPctInvestimentos(liveCompetenceSnapshot.currentPercentages.investimentos ?? 10);
    setLocalLocks(
      (previous) =>
        Object.fromEntries(
          Object.entries(liveCompetenceSnapshot.locks).map(([key, value]) => [
            key,
            dirtyBudget.current.has('lock.' + key) ? previous[key as DestinationKey] : value,
          ])
        ) as Record<DestinationKey, boolean>
    );
    if (!dirtyBudget.current.has('floor.moradia'))
      setPisoMoradia(liveCompetenceSnapshot.floorsR$.moradia);
    if (!dirtyBudget.current.has('floor.transporte'))
      setPisoTransporte(liveCompetenceSnapshot.floorsR$.transporte);
    if (!dirtyBudget.current.has('floor.comida'))
      setPisoComida(liveCompetenceSnapshot.floorsR$.comida);
    if (!dirtyBudget.current.has('floor.lazer')) setPisoLazer(liveCompetenceSnapshot.floorsR$.lazer);
    if (!dirtyBudget.current.has('floor.protecao'))
      setPisoProtecao(liveCompetenceSnapshot.floorsR$.protecao);
    if (!dirtyBudget.current.has('floor.profissional'))
      setPisoProfissional(liveCompetenceSnapshot.floorsR$.profissional);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedCompetence,
    state.categoryPercentages,
    state.categoryFloors,
    categoryLocks,
    state.profile.investmentsPercentage,
    state.monthlyBudgetPlans,
  ]);

  useEffect(() => {
    if (!dirtyProfile.current.has('partner1Income'))
      setPartner1Income(state.profile.partner1Income.toString());
    if (!dirtyProfile.current.has('partner2Income'))
      setPartner2Income(state.profile.partner2Income.toString());
    if (!dirtyProfile.current.has('partner1Name')) setPartner1Name(state.profile.partner1Name);
    if (!dirtyProfile.current.has('partner2Name')) setPartner2Name(state.profile.partner2Name);
    if (
      state.profile.emergencyReserveMonthsTarget !== undefined &&
      state.profile.emergencyReserveMonthsTarget !== null &&
      !dirtyProfile.current.has('emergencyReserveMonthsTarget')
    ) {
      setReserveMonths(String(state.profile.emergencyReserveMonthsTarget));
    }
    if (
      state.profile.expectedYieldAnnual !== undefined &&
      state.profile.expectedYieldAnnual !== null &&
      !dirtyProfile.current.has('expectedYieldAnnual')
    ) {
      setExpectedYield(String(state.profile.expectedYieldAnnual));
    }
  }, [
    state.profile.partner1Income,
    state.profile.partner2Income,
    state.profile.partner1Name,
    state.profile.partner2Name,
    state.profile.emergencyReserveMonthsTarget,
    state.profile.expectedYieldAnnual,
  ]);

  // Synchronize householdConfig & v23Preferences drafts across external/Firestore updates
  const taxIdsSerialized = (householdConfig.memberTaxIds || []).join(', ');
  useEffect(() => {
    setTaxIdsInput(taxIdsSerialized);
  }, [taxIdsSerialized]);

  useEffect(() => {
    setCycleStartDay(String(householdConfig.cycleStartDay));
    setMandatoryGoalPct(String(Math.round(householdConfig.mandatoryGoalRate * 100)));
    setHousingCapPct(String(Math.round(householdConfig.housingCapRate * 100)));
    setOtherFixedCapPct(String(Math.round((householdConfig.otherFixedCapRate ?? 0.1) * 100)));
    setRoutineCapPct(String(Math.round((householdConfig.routineCapRate ?? 0.15) * 100)));
    setAllowancesCapPct(String(Math.round((householdConfig.allowancesCapRate ?? 0.15) * 100)));
    setAllowanceFloor(String(householdConfig.allowanceFloor));
    setAllowanceCap(String(householdConfig.allowanceCap));
    setShieldFloorMonthsInput(String(householdConfig.shieldFloorMonths));
    setShieldTargetMonthsInput(String(householdConfig.shieldTargetMonths));
    setMonthlyNetYieldPctInput(((householdConfig.monthlyNetYieldRate ?? 0.0085) * 100).toFixed(2));
    setDefaultShiftTaxPct(String(Math.round(householdConfig.defaultShiftTaxRate * 100)));
  }, [
    householdConfig.cycleStartDay,
    householdConfig.mandatoryGoalRate,
    householdConfig.housingCapRate,
    householdConfig.otherFixedCapRate,
    householdConfig.routineCapRate,
    householdConfig.allowancesCapRate,
    householdConfig.allowanceFloor,
    householdConfig.allowanceCap,
    householdConfig.shieldFloorMonths,
    householdConfig.shieldTargetMonths,
    householdConfig.monthlyNetYieldRate,
    householdConfig.defaultShiftTaxRate,
  ]);

  useEffect(() => {
    setWave2Day(String(v23Preferences.wave2Day));
    setGroceriesDefault(String(v23Preferences.defaultGroceriesBudget));
    setRoutineDefault(String(v23Preferences.defaultRoutineBudget));
    setBufferDefault(String(v23Preferences.defaultBufferLimit));
  }, [
    v23Preferences.wave2Day,
    v23Preferences.defaultGroceriesBudget,
    v23Preferences.defaultRoutineBudget,
    v23Preferences.defaultBufferLimit,
  ]);

  const rulesSignature = JSON.stringify(householdConfig.goalAllocationRules || []);
  useEffect(() => {
    const map: Record<string, number> = {};
    for (const rule of householdConfig.goalAllocationRules || []) {
      if (rule?.goalId) map[rule.goalId] = rule.weight;
    }
    setGoalWeightsDraft(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesSignature]);

  const valMoradia = (pctMoradia / 100) * currentIncome;
  const valTransporte = (pctTransporte / 100) * currentIncome;
  const valComida = (pctComida / 100) * currentIncome;
  const valLazer = (pctLazer / 100) * currentIncome;
  const valProtecao = (pctProtecao / 100) * currentIncome;
  const valProfissional = (pctProfissional / 100) * currentIncome;
  const valInvestimentos = (pctInvestimentos / 100) * currentIncome;
  const totalPercentagesSum =
    pctMoradia +
    pctTransporte +
    pctComida +
    pctLazer +
    pctProtecao +
    pctProfissional +
    pctInvestimentos;

  const isInlinePreviewStale = Boolean(
    rebalanceProposal &&
      previewSignature &&
      previewSignature !== liveCompetenceSnapshot.signature
  );

  const currentEditablePercentages: Record<DestinationKey, number> = {
    moradia: pctMoradia,
    transporte: pctTransporte,
    comida: pctComida,
    lazer: pctLazer,
    protecao: pctProtecao,
    profissional: pctProfissional,
    investimentos: pctInvestimentos,
  };

  const futureScopePreview = useMemo(
    () =>
      applyToFutureMonths
        ? previewFutureMonthsScope(
            state,
            selectedCompetence,
            rebalanceProposal?.proposedPercentages || currentEditablePercentages,
            6,
            overwriteApprovedFutureMonths
          )
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      applyToFutureMonths,
      state.monthlyBudgetPlans,
      selectedCompetence,
      rebalanceProposal,
      pctMoradia,
      pctTransporte,
      pctComida,
      pctLazer,
      pctProtecao,
      pctProfissional,
      pctInvestimentos,
      overwriteApprovedFutureMonths,
    ]
  );

  const markBudgetDirty = (key: string, baseline: number | boolean) => {
    if (!dirtyBudget.current.has(key)) budgetBaseline.current[key] = baseline;
    dirtyBudget.current.add(key);
  };

  const budgetConflicts = () =>
    [...dirtyBudget.current].filter((key) => {
      const [kind, destination] = key.split('.');
      const dest = destination as DestinationKey;
      const current =
        kind === 'pct'
          ? liveCompetenceSnapshot.currentPercentages[dest]
          : kind === 'lock'
          ? liveCompetenceSnapshot.locks[dest]
          : liveCompetenceSnapshot.floorsR$[dest];
      return current !== budgetBaseline.current[key];
    });

  const resolveBudgetConflicts = (keepDraft: boolean) => {
    for (const key of budgetConflicts()) {
      const [kind, destination] = key.split('.');
      const dest = destination as DestinationKey;
      const current =
        kind === 'pct'
          ? liveCompetenceSnapshot.currentPercentages[dest]
          : kind === 'lock'
          ? liveCompetenceSnapshot.locks[dest]
          : liveCompetenceSnapshot.floorsR$[dest];
      if (keepDraft) {
        budgetBaseline.current[key] = current;
      } else {
        dirtyBudget.current.delete(key);
        if (kind === 'lock') {
          setLocalLocks((previous) => ({
            ...previous,
            [dest]: liveCompetenceSnapshot.locks[dest],
          }));
        }
        if (kind === 'pct') {
          const setters = {
            moradia: setPctMoradia,
            transporte: setPctTransporte,
            comida: setPctComida,
            lazer: setPctLazer,
            protecao: setPctProtecao,
            profissional: setPctProfissional,
            investimentos: setPctInvestimentos,
          };
          setters[dest](current as number);
        }
        if (kind === 'floor' && dest !== 'investimentos') {
          const setters = {
            moradia: setPisoMoradia,
            transporte: setPisoTransporte,
            comida: setPisoComida,
            lazer: setPisoLazer,
            protecao: setPisoProtecao,
            profissional: setPisoProfissional,
          };
          setters[dest](current as number);
        }
      }
    }
    setRebalanceMessage(
      keepDraft
        ? 'Rascunho mantido. Simule novamente com os valores atuais.'
        : 'Valores atuais adotados. Simule novamente.'
    );
  };

  const handleToggleDestinationLock = (dest: DestinationKey) => {
    markBudgetDirty('lock.' + dest, liveCompetenceSnapshot.locks[dest]);
    setLocalLocks((prev) => ({ ...prev, [dest]: !prev[dest] }));
    setProposedRebalance(null);
    setPreviewSignature(null);
    setRebalanceMessage(null);
  };

  const handleSaveIdentityProfile = () => {
    if (profileDraftConflicts(['partner1Name', 'partner2Name']).length) {
      setProfileSectionError(
        'Um campo em edição foi alterado por outra sessão. Revise antes de salvar.'
      );
      return;
    }
    setProfileSectionError(null);
    const patch: Record<string, unknown> = {};
    if (dirtyProfile.current.has('partner1Name')) patch.partner1Name = partner1Name;
    if (dirtyProfile.current.has('partner2Name')) patch.partner2Name = partner2Name;
    const res = patchCoupleProfile(patch);
    if (!res.valid) {
      setProfileSectionError(res.errors.join(' '));
      return;
    }
    dirtyProfile.current.delete('partner1Name');
    dirtyProfile.current.delete('partner2Name');
    setSaveSuccessMsg(true);
    if (res.changedKeys.length > 0) triggerCelebration();
    setTimeout(() => setSaveSuccessMsg(false), 4000);
  };

  const handleSaveTaxIds = async () => {
    const cleaned = taxIdsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await saveHouseholdConfig({ memberTaxIds: cleaned });
    setSaveSuccessMsg(true);
    setTimeout(() => setSaveSuccessMsg(false), 4000);
  };

  const handleSaveCascadeParams = async () => {
    const startDay = Math.min(28, Math.max(1, parseInt(cycleStartDay, 10) || 1));
    const w2Day = Math.min(28, Math.max(2, parseInt(wave2Day, 10) || 15));
    const mRate = Math.min(0.5, Math.max(0.05, (parseFloat(mandatoryGoalPct) || 10) / 100));
    const hRate = Math.min(0.45, Math.max(0.15, (parseFloat(housingCapPct) || 30) / 100));
    const oRate = Math.min(0.3, Math.max(0.02, (parseFloat(otherFixedCapPct) || 10) / 100));
    const rRate = Math.min(0.35, Math.max(0.05, (parseFloat(routineCapPct) || 15) / 100));
    const aRate = Math.min(0.35, Math.max(0.05, (parseFloat(allowancesCapPct) || 15) / 100));
    // Camada 3: Teto único fixo inegociável de 20% da Renda Base Conservadora
    const fixedInstallmentRate = 0.2;
    const computedStructureRate = Math.min(
      0.85,
      Math.max(0.4, Number((hRate + oRate + fixedInstallmentRate + rRate).toFixed(4)))
    );
    const floorVal = Math.max(0, parseFloat(allowanceFloor) || 0);
    const capVal = Math.max(floorVal, parseFloat(allowanceCap) || floorVal);

    const proposedConfigPatch = {
      cycleStartDay: startDay,
      mandatoryGoalRate: mRate,
      housingCapRate: hRate,
      otherFixedCapRate: oRate,
      installmentFixedCapRate: fixedInstallmentRate,
      routineCapRate: rRate,
      allowancesCapRate: aRate,
      structureCapRate: computedStructureRate,
      installmentCapMin: 0.12,
      installmentCapTarget: fixedInstallmentRate,
      installmentCapMax: fixedInstallmentRate,
      allowanceFloor: floorVal,
      allowanceCap: capVal,
    };
    const nextPrefsPatch = {
      wave2Day: w2Day,
      defaultGroceriesBudget: Math.max(0, parseFloat(groceriesDefault) || 0),
      defaultRoutineBudget: Math.max(0, parseFloat(routineDefault) || 0),
      defaultBufferLimit: Math.max(0, parseFloat(bufferDefault) || 0),
    };

    if (requiresBilateralCoSign && proposeSharedRuleChange) {
      const res = await proposeSharedRuleChange({
        targetRuleKey: 'cascade_caps',
        summary: 'Ajuste dos parâmetros da Cascata de 6 Camadas e Mesada',
        proposedValue: {
          ...proposedConfigPatch,
          v23PreferencesPatch: nextPrefsPatch,
        },
        previousValue: {
          cycleStartDay: householdConfig.cycleStartDay,
          mandatoryGoalRate: householdConfig.mandatoryGoalRate,
          housingCapRate: householdConfig.housingCapRate,
          otherFixedCapRate: householdConfig.otherFixedCapRate ?? 0.1,
          routineCapRate: householdConfig.routineCapRate ?? 0.15,
          allowancesCapRate: householdConfig.allowancesCapRate ?? 0.15,
          structureCapRate: householdConfig.structureCapRate,
          allowanceFloor: householdConfig.allowanceFloor,
          allowanceCap: householdConfig.allowanceCap,
        },
      });
      if (res.mode === 'queued_for_cosign') {
        setCascadeSavedMsg('Proposta enviada para co-assinatura do cônjuge.');
        setCosignStatusMsg('Proposta enviada para co-assinatura do cônjuge.');
        setTimeout(() => setCascadeSavedMsg(null), 5000);
        setTimeout(() => setCosignStatusMsg(null), 5000);
        return;
      }
    }

    await saveHouseholdConfig(proposedConfigPatch, nextPrefsPatch);
    setCascadeSavedMsg('Parâmetros da Cascata de 6 Camadas atualizados com sucesso.');
    triggerCelebration();
    setTimeout(() => setCascadeSavedMsg(null), 4000);
  };

  const resetCardForm = () => {
    setEditingCardId(null);
    setCardNameInput('');
    setCardIssuerInput('');
    setCardLast4Input('');
    setCardClosingDayInput('10');
    setCardDueDayInput('17');
    setCardLimitInput('');
    setCardOwnerUidInput('');
    setCardFormOpen(false);
    setCardErrorMsg(null);
  };

  const handleOpenCreateCard = () => {
    resetCardForm();
    setCardFormOpen(true);
    setCardFeedbackMsg(null);
  };

  const handleOpenEditCard = (card: CreditCardConfig) => {
    setEditingCardId(card.id);
    setCardNameInput(card.name);
    setCardIssuerInput(card.issuer || '');
    setCardLast4Input(card.last4 || '');
    setCardClosingDayInput(String(card.closingDay));
    setCardDueDayInput(String(card.dueDay));
    setCardLimitInput(card.limitAmount ? String(card.limitAmount) : '');
    setCardOwnerUidInput(card.ownerUid || '');
    setCardErrorMsg(null);
    setCardFeedbackMsg(null);
    setCardFormOpen(true);
  };

  const handleSaveCreditCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setCardErrorMsg(null);
    setCardFeedbackMsg(null);

    const trimmedName = cardNameInput.trim();
    if (!trimmedName) {
      setCardErrorMsg('Informe o nome do cartão (ex: Nubank Ultravioleta).');
      return;
    }

    const closingDay = Math.trunc(Number(cardClosingDayInput));
    const dueDay = Math.trunc(Number(cardDueDayInput));
    if (!Number.isFinite(closingDay) || closingDay < 1 || closingDay > 31) {
      setCardErrorMsg('O dia de fechamento deve estar entre 1 e 31.');
      return;
    }
    if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31) {
      setCardErrorMsg('O dia de vencimento deve estar entre 1 e 31.');
      return;
    }

    const cleanLast4 = cardLast4Input.replace(/\D/g, '').slice(0, 4);
    const parsedLimit = cardLimitInput.trim()
      ? Number(cardLimitInput.replace(',', '.'))
      : undefined;
    if (parsedLimit !== undefined && (!Number.isFinite(parsedLimit) || parsedLimit <= 0)) {
      setCardErrorMsg('Informe um limite físico positivo ou deixe em branco.');
      return;
    }

    const existingCards = householdConfig.creditCards || [];
    const nextCard: CreditCardConfig = {
      id:
        editingCardId ||
        `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      ...(cardIssuerInput.trim() ? { issuer: cardIssuerInput.trim() } : {}),
      ...(cleanLast4 ? { last4: cleanLast4 } : {}),
      closingDay,
      dueDay,
      ...(parsedLimit !== undefined ? { limitAmount: parsedLimit } : {}),
      ...(cardOwnerUidInput.trim() ? { ownerUid: cardOwnerUidInput.trim() } : {}),
    };

    const nextCards = editingCardId
      ? existingCards.map((c) => (c.id === editingCardId ? nextCard : c))
      : [...existingCards, nextCard];

    setCardBusy(true);
    try {
      await saveHouseholdConfig({ creditCards: nextCards });
      const isEdit = Boolean(editingCardId);
      resetCardForm();
      setCardFeedbackMsg(
        isEdit
          ? `Cartão "${nextCard.name}" atualizado. Reservas pendentes do Cofre de Fatura foram recalculadas.`
          : `Cartão "${nextCard.name}" adicionado ao casal.`
      );
      triggerCelebration();
      setTimeout(() => setCardFeedbackMsg(null), 5000);
    } catch (err) {
      setCardErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar o cartão.'
      );
    } finally {
      setCardBusy(false);
    }
  };

  const handleDeleteCreditCard = async (card: CreditCardConfig) => {
    setCardErrorMsg(null);
    setCardFeedbackMsg(null);

    const activeReserves = billReserveVault.filter(
      (entry) =>
        entry.status === 'reserved' &&
        (entry.cardId === card.id ||
          (entry.cardId || '').toLowerCase() === card.name.toLowerCase())
    );
    const activePlans = v23InstallmentPlans.filter(
      (plan) =>
        plan.cardId === card.id &&
        plan.currentInstallment <= plan.totalInstallments
    );

    if (activeReserves.length > 0 || activePlans.length > 0) {
      setCardErrorMsg(
        `Não é possível excluir "${card.name}": existem ${activeReserves.length} reserva(s) pendente(s) no Cofre de Fatura e ${activePlans.length} parcelamento(s) ativo(s) vinculados a este cartão.`
      );
      return;
    }

    setCardBusy(true);
    try {
      const nextCards = (householdConfig.creditCards || []).filter((c) => c.id !== card.id);
      await saveHouseholdConfig({ creditCards: nextCards });
      if (editingCardId === card.id) resetCardForm();
      setCardFeedbackMsg(`Cartão "${card.name}" removido.`);
      setTimeout(() => setCardFeedbackMsg(null), 4000);
    } catch (err) {
      setCardErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível excluir o cartão.'
      );
    } finally {
      setCardBusy(false);
    }
  };

  const handleSaveIncome = () => {
    setProfileSectionError(null);
    const parsedP1 = parseDeclaredIncomeInput(partner1Income);
    const parsedP2 = parseDeclaredIncomeInput(partner2Income);
    if (parsedP1.status === 'invalid' || parsedP2.status === 'invalid') {
      setProfileSectionError(
        (parsedP1.status === 'invalid' ? parsedP1.message : '') ||
          (parsedP2.status === 'invalid' ? parsedP2.message : '')
      );
      return;
    }
    const patch: Record<string, unknown> = {};
    if (parsedP1.status === 'valid') patch.partner1Income = parsedP1.value;
    if (parsedP2.status === 'valid') patch.partner2Income = parsedP2.value;
    const res = patchCoupleProfile(patch);
    if (!res.valid) {
      setProfileSectionError(res.errors.join(' '));
      return;
    }
    dirtyProfile.current.delete('partner1Income');
    dirtyProfile.current.delete('partner2Income');
    setSaveSuccessMsg(true);
    triggerCelebration();
    setTimeout(() => setSaveSuccessMsg(false), 4000);
  };

  const handleSavePatrimonialParams = async () => {
    if (profileDraftConflicts(['expectedYieldAnnual', 'emergencyReserveMonthsTarget']).length) {
      setProfileSectionError(
        'Um campo em edição foi alterado por outra sessão. Revise antes de salvar.'
      );
      return;
    }
    setPatrimonialSectionError(null);
    const parsedYield = parseExplicitYieldInput(expectedYield);
    if (parsedYield.status !== 'valid') {
      setPatrimonialSectionError(
        parsedYield.status === 'invalid'
          ? parsedYield.message
          : 'Informe a taxa real esperada (use 0 para rendimento zero).'
      );
      return;
    }
    const parsedMonths = parseReserveMonthsInput(reserveMonths);
    if (parsedMonths.status !== 'valid') {
      setPatrimonialSectionError(
        parsedMonths.status === 'invalid'
          ? parsedMonths.message
          : 'Informe a meta de meses da reserva de emergência (1 a 120).'
      );
      return;
    }

    const patch: Record<string, unknown> = {};
    if (dirtyProfile.current.has('emergencyReserveMonthsTarget')) {
      patch.emergencyReserveMonthsTarget = parsedMonths.value;
    }
    if (dirtyProfile.current.has('expectedYieldAnnual')) {
      patch.expectedYieldAnnual = parsedYield.value;
    }

    const floorM = Math.max(1, Math.min(24, parseInt(shieldFloorMonthsInput, 10) || 4));
    const targetM = Math.max(floorM, Math.min(36, parseInt(shieldTargetMonthsInput, 10) || 10));
    const netYieldRate = Math.max(
      0,
      Math.min(0.25, (parseFloat(monthlyNetYieldPctInput.replace(',', '.')) || 0) / 100)
    );
    const nextAllocationRules = v23Goals
      .filter((g) => Boolean(g.id))
      .map((g) => ({
        goalId: g.id!,
        weight: Math.max(
          0,
          Math.min(1000, goalWeightsDraft[g.id!] ?? g.autoAllocateWeight ?? 25)
        ),
      }));

    if (requiresBilateralCoSign && proposeSharedRuleChange) {
      const cosignRes = await proposeSharedRuleChange({
        targetRuleKey: 'shield_months',
        summary: 'Ajuste de Piso/Alvo do Escudo e Rendimento Esperado',
        proposedValue: {
          shieldFloorMonths: floorM,
          shieldTargetMonths: targetM,
          monthlyNetYieldRate: netYieldRate,
          goalAllocationRules: nextAllocationRules,
          ...(Object.keys(patch).length > 0 ? { coupleProfilePatch: patch } : {}),
        },
        previousValue: {
          shieldFloorMonths: householdConfig.shieldFloorMonths,
          shieldTargetMonths: householdConfig.shieldTargetMonths,
          monthlyNetYieldRate: householdConfig.monthlyNetYieldRate ?? 0.0085,
        },
      });
      if (cosignRes.mode === 'queued_for_cosign') {
        dirtyProfile.current.delete('emergencyReserveMonthsTarget');
        dirtyProfile.current.delete('expectedYieldAnnual');
        setCosignStatusMsg('Proposta enviada para co-assinatura do cônjuge.');
        setTimeout(() => setCosignStatusMsg(null), 5000);
        return;
      }
    }

    const res = patchCoupleProfile(patch);
    if (!res.valid) {
      setPatrimonialSectionError(res.errors.join(' '));
      return;
    }
    dirtyProfile.current.delete('emergencyReserveMonthsTarget');
    dirtyProfile.current.delete('expectedYieldAnnual');

    await saveHouseholdConfig({
      shieldFloorMonths: floorM,
      shieldTargetMonths: targetM,
      monthlyNetYieldRate: netYieldRate,
      goalAllocationRules: nextAllocationRules,
    });

    setSaveSuccessMsg(true);
    if (res.changedKeys.length > 0) triggerCelebration();
    setTimeout(() => setSaveSuccessMsg(false), 4000);
  };

  const handleTriggerRebalance = () => {
    setRebalanceMessage(null);
    const effectiveIncomeForSim =
      currentIncome > 0 ? currentIncome : liveCompetenceSnapshot.plannedNetIncome;
    const floorsR$: Record<DestinationKey, number> = {
      moradia: pisoMoradia,
      transporte: pisoTransporte,
      comida: pisoComida,
      lazer: pisoLazer,
      protecao: pisoProtecao,
      profissional: pisoProfissional,
      investimentos:
        effectiveIncomeForSim > 0 ? (effectiveIncomeForSim * pisoInvestimentosPct) / 100 : 0,
    };

    const res = rebalanceBudget({
      plannedNetIncome: effectiveIncomeForSim,
      currentPercentages: currentEditablePercentages,
      locks: localLocks,
      floorsR$,
      commitmentsR$: liveCompetenceSnapshot.pendingCommitmentsR$,
      actualSpentR$: liveCompetenceSnapshot.actualSpentR$,
      actualSpentByNatureR$: liveCompetenceSnapshot.actualSpentByNatureR$,
      pendingByNatureR$: liveCompetenceSnapshot.pendingByNatureR$,
      competence: selectedCompetence,
      applyToFutureMonths,
      baseSnapshotSignature: liveCompetenceSnapshot.signature,
    });

    setProposedRebalance(res);
    setPreviewSignature(liveCompetenceSnapshot.signature);
    setPreviewRevision(liveCompetenceSnapshot.planRevision);
    if (res.status === 'infeasible') setRebalanceMessage(res.explanation);
  };

  const handleApplyRebalance = () => {
    if (!rebalanceProposal || rebalanceProposal.status !== 'feasible') return;

    if (requiresBilateralCoSign && proposeSharedRuleChange) {
      void proposeSharedRuleChange({
        targetRuleKey: 'budget_rebalance',
        summary: `Reequilíbrio orçamentário (${rebalanceProposal.competence})`,
        proposedValue: {
          competence: rebalanceProposal.competence,
          plannedNetIncome: rebalanceProposal.plannedNetIncome,
          investmentsPercentage: rebalanceProposal.proposedPercentages.investimentos,
          rebalanceProposal,
          applyOptions: {
            expectedSignature: previewSignature ?? undefined,
            expectedPlanRevision: previewRevision,
            overwriteExistingFutureApprovedPlans: overwriteApprovedFutureMonths,
          },
        },
        previousValue: {
          competence: rebalanceProposal.competence,
          plannedNetIncome: liveCompetenceSnapshot.plannedNetIncome,
          investmentsPercentage: liveCompetenceSnapshot.currentPercentages.investimentos,
        },
      }).then((cosignRes) => {
        if (cosignRes.mode === 'queued_for_cosign') {
          setRebalanceMessage('Proposta enviada para co-assinatura do cônjuge.');
          setCosignStatusMsg('Proposta enviada para co-assinatura do cônjuge.');
          setProposedRebalance(null);
          setPreviewSignature(null);
          setTimeout(() => setCosignStatusMsg(null), 5000);
        }
      });
      return;
    }

    const cmdResult = applyBudgetRebalanceProposal(rebalanceProposal, {
      expectedSignature: previewSignature ?? undefined,
      expectedPlanRevision: previewRevision,
      overwriteExistingFutureApprovedPlans: overwriteApprovedFutureMonths,
    });
    if (cmdResult.status !== 'ready') {
      setRebalanceMessage(cmdResult.reason);
      setProposedRebalance(null);
      setPreviewSignature(null);
      return;
    }
    dirtyBudget.current.clear();
    setPctMoradia(rebalanceProposal.proposedPercentages.moradia ?? 0);
    setPctTransporte(rebalanceProposal.proposedPercentages.transporte ?? 0);
    setPctComida(rebalanceProposal.proposedPercentages.comida ?? 0);
    setPctLazer(rebalanceProposal.proposedPercentages.lazer ?? 0);
    setPctProtecao(rebalanceProposal.proposedPercentages.protecao ?? 0);
    setPctProfissional(rebalanceProposal.proposedPercentages.profissional ?? 0);
    setPctInvestimentos(rebalanceProposal.proposedPercentages.investimentos ?? 0);
    setProposedRebalance(null);
    setPreviewSignature(null);
    setSaveSuccessMsg(true);
    triggerCelebration();
    setTimeout(() => setSaveSuccessMsg(false), 4000);
  };

  const handleAddHospital = async () => {
    const trimmed = newHospitalInput.trim();
    if (!trimmed) return;
    const next = Array.from(new Set([...(v23Preferences.favoriteHospitals || []), trimmed]));
    await updateV23Preferences({ favoriteHospitals: next });
    setNewHospitalInput('');
  };

  const handleRemoveHospital = async (name: string) => {
    const next = (v23Preferences.favoriteHospitals || []).filter((h) => h !== name);
    await updateV23Preferences({ favoriteHospitals: next });
  };

  const handleSaveMedicalTax = async () => {
    const rate = Math.min(0.45, Math.max(0, (parseFloat(defaultShiftTaxPct) || 0) / 100));
    await saveHouseholdConfig({ defaultShiftTaxRate: rate });
    setSaveSuccessMsg(true);
    setTimeout(() => setSaveSuccessMsg(false), 4000);
  };

  const handleAddKeyword = () => {
    if (!newKeyword.trim()) return;
    addKeywordRule({
      keyword: newKeyword.trim().toUpperCase(),
      category: newKeyCategory,
      subcategory: newKeySubcat.trim() || undefined,
    });
    setNewKeyword('');
    setNewKeySubcat('');
    triggerCelebration();
  };

  const testMatch = useMemo(() => {
    if (!testDescription.trim()) return null;
    return autoCategorizeDescription(testDescription);
  }, [testDescription, autoCategorizeDescription]);

  const handleConfirmClearData = async () => {
    setIsClearingData(true);
    setClearErrorMsg(null);
    try {
      const executeReset = purgeAllHouseholdAndUserData || clearAllData;
      await executeReset();
      setShowClearDataModal(false);
      setClearSuccessMsg(
        'Todo o conteúdo atual da conta foi apagado com sucesso! Seus parâmetros e categorizações foram preservados.'
      );
      setTimeout(() => setClearSuccessMsg(null), 6000);
    } catch (e: unknown) {
      setClearErrorMsg(
        e instanceof Error ? e.message : 'Não conseguimos apagar o conteúdo agora. Tente novamente.'
      );
    } finally {
      setIsClearingData(false);
    }
  };

  const showBlock = (block: Exclude<SettingsBlock, 'all'>) =>
    activeBlock === 'all' || activeBlock === block;

  return (
    <div className="space-y-6 pb-20 max-w-5xl mx-auto text-[#F4F5F7]">
      {/* Header + 4-Block Navigation */}
      <div className="space-y-4 border-b border-[#383D47] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#F4F5F7] font-display tracking-tight">
              Configurações do Sistema
            </h2>
            <p className="text-xs sm:text-sm text-[#9CA3AF] mt-0.5">
              4 blocos de calibração: Casal, Cascata de 6 Camadas & Cartões, Escudo e Carreira Médica & CSV.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => setShowClearDataModal(true)}
              className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Zerar Conta</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 text-xs font-bold">
          {([
            { id: 'all', label: 'Todos os 4 Blocos', icon: Sparkles },
            { id: 'casal', label: '1. Casal & Pareamento', icon: Users },
            { id: 'cascata', label: '2. Cascata 6 Camadas', icon: Layers },
            { id: 'escudo', label: '3. Escudo', icon: Shield },
            { id: 'medico', label: '4. Médico & Regras CSV', icon: Stethoscope },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            const active = activeBlock === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveBlock(tab.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                    : 'bg-[#26292E] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] hover:border-[#4A515E]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Global Alerts */}
      {saveSuccessMsg && (
        <div className="p-4 rounded-2xl bg-[var(--accent-primary)] text-[#1E2024] text-xs sm:text-sm font-bold flex items-center gap-2">
          <Check className="w-5 h-5" />
          <span>Configurações atualizadas e sincronizadas.</span>
        </div>
      )}
      {cascadeSavedMsg && (
        <div className="p-4 rounded-2xl bg-[var(--accent-primary)] text-[#1E2024] text-xs sm:text-sm font-bold flex items-center gap-2">
          <Check className="w-5 h-5" />
          <span>{cascadeSavedMsg}</span>
        </div>
      )}
      {cosignStatusMsg && cosignStatusMsg !== cascadeSavedMsg && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-[#7182E3]/20 border border-[#7182E3]/40 text-[#F4F5F7] text-xs sm:text-sm font-bold flex items-center gap-2"
        >
          <CheckCircle2 className="w-5 h-5 text-[#7182E3]" />
          <span>{cosignStatusMsg}</span>
        </div>
      )}
      {clearSuccessMsg && (
        <div className="p-4 rounded-2xl bg-rose-500 text-[#1E2024] text-xs sm:text-sm font-bold flex items-center gap-2">
          <Check className="w-5 h-5" />
          <span>{clearSuccessMsg}</span>
        </div>
      )}
      {clearErrorMsg && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold"
        >
          {clearErrorMsg}
        </div>
      )}
      {(headerSaveError || syncConflict) && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold"
        >
          {syncConflict || headerSaveError}
        </div>
      )}
      {Object.entries(headerConflicts || {}).map(
        ([key, conflict]) =>
          conflict && (
            <div
              key={key}
              role="alert"
              className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 space-y-2 text-xs"
            >
              <p>Alterações concorrentes em {key}. Escolha qual valor manter:</p>
              <p>
                Seu valor: {JSON.stringify(conflict.local)} · Valor atual:{' '}
                {JSON.stringify(conflict.remote)}
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => void resolveHeaderConflict(key as CoupleHeaderSyncKey, 'local')}
                  className="underline font-bold cursor-pointer"
                >
                  Manter meu valor
                </button>
                <button
                  type="button"
                  onClick={() => void resolveHeaderConflict(key as CoupleHeaderSyncKey, 'remote')}
                  className="underline font-bold cursor-pointer"
                >
                  Usar valor atual
                </button>
              </div>
            </div>
          )
      )}
      {budgetConflicts().length > 0 && (
        <div role="alert" className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs">
          <p>O orçamento mudou nos campos em edição: {budgetConflicts().join(', ')}.</p>
          <button
            type="button"
            className="underline font-bold cursor-pointer"
            onClick={() => resolveBudgetConflicts(true)}
          >
            Manter rascunho
          </button>
          <button
            type="button"
            className="underline font-bold ml-4 cursor-pointer"
            onClick={() => resolveBudgetConflicts(false)}
          >
            Usar valores atuais
          </button>
        </div>
      )}
      {profileDraftConflicts([...dirtyProfile.current]).length > 0 && (
        <div role="alert" className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs">
          <p>
            Campos do perfil mudaram durante a edição:{' '}
            {profileDraftConflicts([...dirtyProfile.current]).join(', ')}.
          </p>
          <button
            type="button"
            className="underline font-bold cursor-pointer"
            onClick={() => {
              for (const key of profileDraftConflicts([...dirtyProfile.current])) {
                draftBaseline.current[key] = state.profile[key as keyof typeof state.profile];
              }
              setProfileSectionError('Rascunho mantido. Revise e salve novamente.');
            }}
          >
            Manter meu rascunho
          </button>
          <button
            type="button"
            className="underline font-bold ml-4 cursor-pointer"
            onClick={() => {
              const setters: Record<string, (value: string) => void> = {
                partner1Name: setPartner1Name,
                partner2Name: setPartner2Name,
                partner1Income: setPartner1Income,
                partner2Income: setPartner2Income,
                expectedYieldAnnual: setExpectedYield,
                emergencyReserveMonthsTarget: setReserveMonths,
              };
              for (const key of profileDraftConflicts([...dirtyProfile.current])) {
                dirtyProfile.current.delete(key);
                setters[key]?.(String(state.profile[key as keyof typeof state.profile] ?? ''));
              }
              setProfileSectionError(null);
            }}
          >
            Usar valores atuais do perfil
          </button>
        </div>
      )}

      {(showBlock('casal') || incomingProposalsForMe.length > 0) && (
        <BilateralRuleProposalsPanel />
      )}

      {/* ========================================================================= */}
      {/* BLOCO 1 — CASAL & PAREAMENTO                                              */}
      {/* ========================================================================= */}
      {showBlock('casal') && (
        <section className="space-y-5">
          <div className="flex items-center gap-2 text-[#F4F5F7]">
            <Users className="w-5 h-5 text-[var(--accent-primary)]" />
            <h3 className="text-lg font-bold font-display">
              Bloco 1 — Casal & Pareamento
            </h3>
          </div>

          {/* Nomes + TaxIds */}
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#F4F5F7]">
                  Identificação do Casal
                </h4>
                <p className="text-xs text-[#9CA3AF]">
                  Alterar nomes de exibição preserva planos, renda e parâmetros.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveIdentityProfile}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Perfil</span>
              </button>
            </div>

            {profileSectionError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold"
              >
                {profileSectionError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-partner1-name"
                  className="text-xs font-bold text-[#F4F5F7] block"
                >
                  Nome de Exibição (Pessoa 1)
                </label>
                <input
                  id="settings-partner1-name"
                  type="text"
                  maxLength={80}
                  value={partner1Name}
                  onChange={(e) => {
                    markProfileDirty('partner1Name');
                    setPartner1Name(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold text-[#F4F5F7]"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-partner2-name"
                  className="text-xs font-bold text-[#F4F5F7] block"
                >
                  Nome de Exibição (Pessoa 2)
                </label>
                <input
                  id="settings-partner2-name"
                  type="text"
                  maxLength={80}
                  value={partner2Name}
                  onChange={(e) => {
                    markProfileDirty('partner2Name');
                    setPartner2Name(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold text-[#F4F5F7]"
                />
              </div>
            </div>

            {/* CPFs/Nomes para blindagem CSV */}
            <div className="pt-2 border-t border-[#383D47] flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="settings-member-tax-ids"
                  className="text-xs font-bold text-[#9CA3AF] block"
                >
                  CPFs / Nomes do Casal (Blindagem no CSV Client-Side)
                </label>
                <input
                  id="settings-member-tax-ids"
                  type="text"
                  value={taxIdsInput}
                  onChange={(e) => setTaxIdsInput(e.target.value)}
                  placeholder="Ex: 123.456.789-00, 987.654.321-11"
                  className="w-full px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#F4F5F7] placeholder:text-[#6B7280]"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSaveTaxIds()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold cursor-pointer shrink-0"
              >
                Salvar CPFs
              </button>
            </div>
          </div>

          {/* Pareamento do Casal (Protocolo D.0) */}
          {(() => {
            const distinctUids = Array.from(
              new Set(
                [
                  ...(householdConfig.memberUids || []),
                  coupleAccount?.partner1Uid,
                  coupleAccount?.partner2Uid,
                ].filter((id): id is string => Boolean(id && id !== 'local-user'))
              )
            );
            const isCoupleConnected =
              distinctUids.length >= 2 ||
              Boolean(
                coupleAccount?.partner1Uid &&
                  coupleAccount?.partner2Uid &&
                  coupleAccount.partner1Uid !== coupleAccount.partner2Uid
              );

            const activeCode =
              activeInvite?.code ||
              (coupleAccount?.inviteCode && /^JNT-[A-Z0-9]{4,8}$/i.test(coupleAccount.inviteCode)
                ? coupleAccount.inviteCode.toUpperCase()
                : householdConfig.activeInviteCode || '');

            const hoursRemaining = activeInvite?.expiresAt
              ? Math.max(1, Math.ceil((activeInvite.expiresAt - Date.now()) / (60 * 60 * 1000)))
              : 48;

            const p1Display =
              partner1Name.trim() ||
              state.profile.partner1Name ||
              coupleAccount?.partner1Name ||
              'Você';
            const p2Display =
              partner2Name.trim() && partner2Name.trim() !== 'Aguardando Par...'
                ? partner2Name.trim()
                : coupleAccount?.partner2Name && coupleAccount.partner2Name !== 'Aguardando Par...'
                ? coupleAccount.partner2Name
                : 'Parceiro(a)';

            const handleGenerateInvite = async () => {
              setInviteBusy('generate');
              setInviteFeedback(null);
              try {
                const code = await generateNewInviteCode();
                setInviteFeedback({
                  type: 'success',
                  message: `Código ${code} gerado e pronto para compartilhar com seu par.`,
                });
              } catch (cause) {
                setInviteFeedback({
                  type: 'error',
                  message:
                    cause instanceof Error
                      ? cause.message
                      : 'Não foi possível gerar o código de convite.',
                });
              } finally {
                setInviteBusy(null);
              }
            };

            const handleCopyCode = async () => {
              if (!activeCode) return;
              try {
                await navigator.clipboard.writeText(activeCode);
                setCopiedInvite(true);
                setTimeout(() => setCopiedInvite(false), 2500);
              } catch {
                setInviteFeedback({
                  type: 'error',
                  message: 'Não foi possível copiar automaticamente. Copie o código manualmente.',
                });
              }
            };

            const handleShareInvite = async () => {
              if (!activeCode) return;
              const shareUrl =
                typeof window !== 'undefined'
                  ? `${window.location.origin}/?invite=${encodeURIComponent(activeCode)}`
                  : activeCode;
              const shareText = `Entre no nosso Caixa Único no Juntô com o código ${activeCode}: ${shareUrl}`;

              if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                try {
                  await navigator.share({
                    title: 'Convite Juntô — Caixa Único',
                    text: `Use o código ${activeCode} para conectar nossas finanças no Juntô.`,
                    url: shareUrl,
                  });
                  setSharedInvite(true);
                  setTimeout(() => setSharedInvite(false), 2500);
                  return;
                } catch {
                  // Fallback to clipboard copy if user cancels share sheet or share fails
                }
              }

              try {
                await navigator.clipboard.writeText(shareText);
                setSharedInvite(true);
                setInviteFeedback({
                  type: 'success',
                  message: 'Link de convite copiado para a área de transferência.',
                });
                setTimeout(() => setSharedInvite(false), 2500);
              } catch {
                setInviteFeedback({
                  type: 'error',
                  message: 'Não foi possível compartilhar o link automaticamente.',
                });
              }
            };

            const handlePreviewInvite = async () => {
              setInviteBusy('preview');
              setInviteFeedback(null);
              try {
                const preview = await previewCoupleInviteCode(inputInviteCode);
                setInvitePreview(preview);
              } catch (cause) {
                setInvitePreview(null);
                setInviteFeedback({
                  type: 'error',
                  message:
                    cause instanceof Error
                      ? cause.message
                      : 'Código inválido ou expirado.',
                });
              } finally {
                setInviteBusy(null);
              }
            };

            const handleConfirmMerge = async () => {
              if (!invitePreview) return;
              setInviteBusy('merge');
              setInviteFeedback(null);
              try {
                const res = await joinCoupleWithInviteCode(invitePreview.code, {
                  taxId: taxIdsInput.split(',')[0]?.trim() || undefined,
                });
                setInvitePreview(null);
                setInputInviteCode('');
                triggerCelebration();
                setInviteFeedback({
                  type: 'success',
                  message:
                    res.migratedCount > 0
                      ? `Casal unificado com ${invitePreview.inviterName}! ${res.migratedCount} registro(s) migrado(s) sem duplicatas.`
                      : `Casal sincronizado em tempo real com ${invitePreview.inviterName}!`,
                });
              } catch (cause) {
                setInviteFeedback({
                  type: 'error',
                  message:
                    cause instanceof Error
                      ? cause.message
                      : 'Não foi possível unificar o casal.',
                });
              } finally {
                setInviteBusy(null);
              }
            };

            const handleConfirmUnlink = async () => {
              setInviteBusy('unlink');
              setInviteFeedback(null);
              try {
                await unlinkCouple();
                setConfirmUnlinkOpen(false);
                setInviteFeedback({
                  type: 'success',
                  message: 'Você saiu do Caixa Único anterior e iniciou um novo espaço individual.',
                });
              } catch (cause) {
                setInviteFeedback({
                  type: 'error',
                  message:
                    cause instanceof Error
                      ? cause.message
                      : 'Não foi possível desvincular este casal.',
                });
              } finally {
                setInviteBusy(null);
              }
            };

            return (
              <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-5">
                {!isCoupleConnected ? (
                  <>
                    <div className="space-y-1.5">
                      <h4 className="text-base font-bold text-[#F4F5F7]">
                        Convidar Parceiro(a) para o Caixa Único
                      </h4>
                      <p className="text-xs text-[#9CA3AF]">
                        Vocês compartilham a Cascata de 6 Camadas e as metas, mantendo cada mesada individual 100% privada.
                      </p>
                    </div>

                    {!activeCode ? (
                      <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-[#F4F5F7]">
                            Nenhum convite ativo neste Caixa Único
                          </p>
                          <p className="text-[11px] text-[#9CA3AF]">
                            Gere um código curto válido por 48 horas para conectar seu par.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={inviteBusy !== null}
                          onClick={() => void handleGenerateInvite()}
                          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className={`w-4 h-4 ${inviteBusy === 'generate' ? 'animate-spin' : ''}`} />
                          <span>Gerar Código de Convite</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-4 sm:p-5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#9CA3AF]">
                            Código de Convite Ativo
                          </span>
                          <span className="text-xs font-semibold text-[var(--accent-primary)] tabular-nums">
                            Expira em {hoursRemaining}h
                          </span>
                        </div>

                        <div className="py-3.5 px-4 rounded-2xl bg-[#2F333A] border border-[var(--accent-primary)]/40 text-center">
                          <span
                            data-testid="active-invite-code"
                            className="font-mono font-bold text-xl sm:text-2xl tracking-[0.18em] text-[var(--accent-primary)] tabular-nums select-all"
                          >
                            {activeCode}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyCode()}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#F4F5F7] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {copiedInvite ? (
                              <Check className="w-4 h-4 text-[var(--accent-primary)]" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span>{copiedInvite ? 'Copiado!' : 'Copiar Código'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleShareInvite()}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {sharedInvite ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                            <span>{sharedInvite ? 'Link Copiado' : 'Compartilhar Link'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={inviteBusy !== null}
                            onClick={() => void handleGenerateInvite()}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#F4F5F7] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw className={`w-4 h-4 ${inviteBusy === 'generate' ? 'animate-spin' : ''}`} />
                            <span>Gerar Novo Código</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Aceitar código recebido */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
                      <div className="space-y-0.5">
                        <h5 className="text-sm font-bold text-[#F4F5F7]">
                          Já recebeu um código?
                        </h5>
                        <p className="text-[11px] text-[#9CA3AF]">
                          Cole o código JNT-XXXX enviado pelo seu par para unificar os lançamentos compartilhados sem perder suas mesadas privadas.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="text"
                          maxLength={24}
                          value={inputInviteCode}
                          onChange={(e) => {
                            setInputInviteCode(e.target.value.toUpperCase());
                            setInvitePreview(null);
                            setInviteFeedback(null);
                          }}
                          placeholder="Ex: JNT-8K4P"
                          aria-label="Código de convite do seu par"
                          autoCapitalize="characters"
                          autoCorrect="off"
                          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] font-mono font-bold text-sm tracking-wider text-center sm:text-left text-[#F4F5F7] placeholder:text-[#6B7280] tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={inviteBusy !== null || !inputInviteCode.trim()}
                          onClick={() => void handlePreviewInvite()}
                          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {inviteBusy === 'preview' ? 'Validando...' : 'Conectar e Unificar Casal'}
                        </button>
                      </div>

                      {invitePreview && (
                        <div className="p-4 rounded-2xl bg-[#26292E] border border-[var(--accent-primary)]/40 space-y-3">
                          <div className="flex items-center gap-3">
                            <PartnerMonogram
                              name={invitePreview.inviterName}
                              role="primary"
                              size="md"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#F4F5F7]">
                                Convite de {invitePreview.inviterName}
                              </p>
                              <p className="text-[11px] text-[#9CA3AF] truncate">
                                {invitePreview.inviterEmail || `Código ${invitePreview.code}`}
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-[#9CA3AF]">
                            Ao confirmar, suas transações, plantões, parcelas e metas compartilhadas serão unificados ao Caixa Único de <strong className="text-[#F4F5F7]">{invitePreview.inviterName}</strong>. Suas carteiras de mesada individual continuam 100% privadas.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={inviteBusy !== null}
                              onClick={() => void handleConfirmMerge()}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              {inviteBusy === 'merge' ? 'Unificando...' : 'Confirmar e Unificar Casal'}
                            </button>
                            <button
                              type="button"
                              disabled={inviteBusy !== null}
                              onClick={() => setInvitePreview(null)}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4 flex-wrap">
                        <div className="flex items-center gap-2.5">
                          <PartnerMonogram name={p1Display} role="primary" size="md" />
                          <span className="text-sm font-bold text-[#F4F5F7]">{p1Display}</span>
                        </div>
                        <span className="text-xs font-semibold text-[#9CA3AF]" aria-hidden="true">
                          +
                        </span>
                        <div className="flex items-center gap-2.5">
                          <PartnerMonogram name={p2Display} role="partner" size="md" />
                          <span className="text-sm font-bold text-[#F4F5F7]">{p2Display}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#56F09A]">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Casal Sincronizado em Tempo Real</span>
                      </div>
                    </div>

                    <p className="text-xs text-[#9CA3AF]">
                      Vocês compartilham o mesmo Caixa Único, Cascata de 6 Camadas, Escudo e Metas. Cada carteira de mesada individual permanece isolada por UID.
                    </p>

                    <div className="pt-3 border-t border-[#383D47] flex flex-wrap items-center justify-between gap-3">
                      {!confirmUnlinkOpen ? (
                        <button
                          type="button"
                          onClick={() => setConfirmUnlinkOpen(true)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1E2024] border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <UserMinus className="w-4 h-4" />
                          <span>Desvincular Parceiro</span>
                        </button>
                      ) : (
                        <div className="w-full p-4 rounded-2xl bg-[#1E2024] border border-rose-500/40 space-y-3">
                          <p className="text-xs font-bold text-[#F4F5F7]">
                            Tem certeza que deseja desvincular sua conta deste Caixa Único?
                          </p>
                          <p className="text-[11px] text-[#9CA3AF]">
                            Você iniciará um novo espaço individual preservando sua carteira privada de mesada.
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={inviteBusy !== null}
                              onClick={() => void handleConfirmUnlink()}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                            >
                              {inviteBusy === 'unlink' ? 'Desvinculando...' : 'Confirmar Desvinculação'}
                            </button>
                            <button
                              type="button"
                              disabled={inviteBusy !== null}
                              onClick={() => setConfirmUnlinkOpen(false)}
                              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {inviteFeedback && (
                  <div
                    role={inviteFeedback.type === 'error' ? 'alert' : 'status'}
                    className={`p-3 rounded-xl border text-xs font-semibold ${
                      inviteFeedback.type === 'error'
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        : 'bg-[#56F09A]/10 border-[#56F09A]/40 text-[#56F09A]'
                    }`}
                  >
                    {inviteFeedback.message}
                  </div>
                )}
              </div>
            );
          })()}

          {(() => {
            const currentPresetId: ThemePresetId =
              activeThemePreset || state.profile.themePreset || DEFAULT_THEME_PRESET;
            const currentPreset = THEME_PRESETS[currentPresetId] || THEME_PRESETS[DEFAULT_THEME_PRESET];
            const currentPartnerAColor =
              partnerAColor || state.profile.partnerAColor || DEFAULT_PARTNER_A_COLOR;
            const currentPartnerBColor =
              partnerBColor || state.profile.partnerBColor || DEFAULT_PARTNER_B_COLOR;
            const currentMotion: MotionPreference =
              motionPreference || state.profile.motionPreference || DEFAULT_MOTION_PREFERENCE;
            const p1Label = partner1Name.trim() || 'Parceiro 1';
            const p2Label = partner2Name.trim() || 'Parceiro 2';

            const handleSelectPreset = (presetId: ThemePresetId) => {
              setThemePreset?.(presetId);
            };

            const handleSelectPartnerAColor = (hex: string) => {
              setPartnerColors?.(hex, currentPartnerBColor);
            };

            const handleSelectPartnerBColor = (hex: string) => {
              setPartnerColors?.(currentPartnerAColor, hex);
            };

            const handleSwapPartnerColors = () => {
              if (swapPartnerColors) {
                swapPartnerColors();
              } else {
                setPartnerColors?.(currentPartnerBColor, currentPartnerAColor);
              }
            };

            const handleSelectMotion = (mode: MotionPreference) => {
              setMotionPreference?.(mode);
            };

            return (
              <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] text-[#F4F5F7] space-y-6">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[#1E2024] border border-[#383D47] flex items-center justify-center">
                        <Palette
                          className="w-4 h-4"
                          style={{ color: currentPreset.primary }}
                        />
                      </div>
                      <h4 className="text-base font-bold text-[#F4F5F7]">
                        Aparência &amp; Identidade Visual
                      </h4>
                    </div>
                    <p className="text-xs text-[#9CA3AF]">
                      Estúdio de paleta Neo-Gótico Dark Fintech, cores do casal e coreografia da marca.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs text-[#9CA3AF]" aria-live="polite">
                      {appearanceSyncStatus === 'saved'
                        ? 'Aparência sincronizada'
                        : appearanceSyncStatus === 'error'
                        ? 'Erro ao sincronizar aparência'
                        : 'Preferência local/conta'}
                    </p>
                    {appearanceSyncStatus === 'not-saved' && (
                      <button
                        type="button"
                        onClick={saveCurrentAppearance}
                        className="px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-xs font-semibold text-[#F4F5F7] cursor-pointer"
                      >
                        Salvar aparência atual nesta conta
                      </button>
                    )}
                    {appearanceSyncStatus === 'error' && (
                      <button
                        type="button"
                        onClick={retryAppearanceSync}
                        className="px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-xs font-semibold text-[#F4F5F7] cursor-pointer"
                      >
                        Tentar sincronizar aparência
                      </button>
                    )}
                  </div>
                </div>

                {/* 1. Live Theme Preview Card */}
                <div
                  data-testid="theme-live-preview"
                  className="bg-[#1E2024] border border-[#383D47] rounded-2xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <JuntoLogo size="md" animation="orbit" interactive />
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                          Prévia em Tempo Real
                        </span>
                        <h5 className="text-sm font-bold text-[#F4F5F7]">
                          {currentPreset.name}
                        </h5>
                        <p className="text-xs text-[#9CA3AF]">
                          {currentPreset.stealthLogo
                            ? 'Cabeçalhos em modo monocromático stealth'
                            : currentPreset.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold border"
                        style={{
                          backgroundColor: 'var(--accent-primary-soft)',
                          color: currentPreset.primary,
                          borderColor: '#383D47',
                        }}
                      >
                        Escudo Ativo
                      </span>
                      <span
                        className="px-3 py-1.5 rounded-xl text-xs font-bold"
                        style={{
                          backgroundColor: currentPreset.primary,
                          color: '#1E2024',
                        }}
                      >
                        Ação Principal
                      </span>
                    </div>
                  </div>

                  {/* Proportional Couple Comparison Bars */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F5F7] truncate">{p1Label}</span>
                        <span className="tabular-nums font-bold" style={{ color: currentPartnerAColor }}>
                          58%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#26292E] overflow-hidden border border-[#383D47]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: '58%', backgroundColor: currentPartnerAColor }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#F4F5F7] truncate">{p2Label}</span>
                        <span className="tabular-nums font-bold" style={{ color: currentPartnerBColor }}>
                          42%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#26292E] overflow-hidden border border-[#383D47]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: '42%', backgroundColor: currentPartnerBColor }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Seletor de 5 Temas Curados */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                      Temas Curados Dark Fintech
                    </span>
                    <span className="text-[11px] text-[#9CA3AF]">
                      Contraste AA garantido sobre #1E2024
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {(Object.values(THEME_PRESETS) as (typeof THEME_PRESETS)[ThemePresetId][]).map(
                      (preset) => {
                        const isActive = currentPresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => handleSelectPreset(preset.id)}
                            className={`text-left p-3.5 rounded-2xl border transition-colors cursor-pointer space-y-2 ${
                              isActive
                                ? 'bg-[#2F333A] border-[#F4F5F7]'
                                : 'bg-[#1E2024] border-[#383D47] hover:border-[#4A515E]'
                            }`}
                            style={isActive ? { borderColor: preset.primary } : undefined}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-[#383D47]"
                                  style={{ backgroundColor: preset.primary }}
                                />
                                <span
                                  className="w-3.5 h-3.5 rounded-full border border-[#383D47]"
                                  style={{ backgroundColor: preset.secondary }}
                                />
                              </div>
                              {preset.stealthLogo && (
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                                  Logo mono
                                </span>
                              )}
                              {isActive && (
                                <Check
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: preset.primary }}
                                />
                              )}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-[#F4F5F7]">{preset.name}</p>
                              <p className="text-[11px] text-[#9CA3AF] leading-snug mt-0.5">
                                {preset.description}
                              </p>
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* 3. Identidade Cromática do Casal (Parceiro 1 vs. Parceiro 2) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                      Identidade Cromática do Casal
                    </span>
                    <button
                      type="button"
                      onClick={handleSwapPartnerColors}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-xs font-semibold text-[#F4F5F7] cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" style={{ color: currentPreset.primary }} />
                      Inverter Cores do Casal
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      {
                        key: 'partnerA' as const,
                        member: 'partner1' as const,
                        label: p1Label,
                        selectedHex: currentPartnerAColor,
                        onSelect: handleSelectPartnerAColor,
                      },
                      {
                        key: 'partnerB' as const,
                        member: 'partner2' as const,
                        label: p2Label,
                        selectedHex: currentPartnerBColor,
                        onSelect: handleSelectPartnerBColor,
                      },
                    ].map((partner) => (
                      <div
                        key={partner.key}
                        className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <PartnerMonogram
                              name={partner.label}
                              role={partner.key === 'partnerA' ? 'primary' : 'partner'}
                              size="sm"
                            />
                            <span className="text-xs font-bold text-[#F4F5F7] truncate">
                              {partner.label}
                            </span>
                          </div>
                          <span
                            className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-[#26292E] border border-[#383D47]"
                            style={{ color: partner.selectedHex }}
                          >
                            {partner.selectedHex}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {COUPLE_COLOR_SWATCHES.map((swatch) => {
                            const selected =
                              partner.selectedHex.toUpperCase() === swatch.hex.toUpperCase();
                            return (
                              <button
                                key={`${partner.key}-${swatch.hex}`}
                                type="button"
                                aria-label={`Cor de ${partner.label}: ${swatch.label}`}
                                aria-pressed={selected}
                                title={swatch.label}
                                onClick={() => partner.onSelect(swatch.hex)}
                                className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-transform cursor-pointer ${
                                  selected
                                    ? 'scale-105 border-[#F4F5F7] ring-2 ring-[#F4F5F7]/30'
                                    : 'border-[#383D47] hover:scale-105'
                                }`}
                                style={{ backgroundColor: swatch.hex }}
                              >
                                {selected && <Check className="w-4 h-4 text-[#1E2024]" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Controle de Animações da Marca */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-[#9CA3AF]" />
                    <span className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                      Animações da Marca
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Intensidade das animações da marca"
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[#1E2024] border border-[#383D47]"
                  >
                    {(
                      [
                        { id: 'full', label: 'Completo', hint: 'Órbita e giro 3D ativos' },
                        { id: 'subtle', label: 'Sutil', hint: 'Flutuação e resposta ao toque' },
                        { id: 'static', label: 'Estático', hint: 'Zero movimento contínuo' },
                      ] as const
                    ).map((opt) => {
                      const active = currentMotion === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleSelectMotion(opt.id)}
                          className={`px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#2F333A] border border-[#383D47] text-[#F4F5F7]'
                              : 'border border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">{opt.label}</span>
                            {active && (
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: currentPreset.primary }}
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-[#9CA3AF] mt-0.5">{opt.hint}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* ========================================================================= */}
      {/* BLOCO 2 — CASCATA ESTRUTURAL DE 6 CAMADAS & CARTÕES                       */}
      {/* ========================================================================= */}
      {showBlock('cascata') && (
        <section className="space-y-5">
          <div className="flex items-center gap-2 text-[#F4F5F7]">
            <Layers className="w-5 h-5 text-[var(--accent-secondary)]" />
            <h3 className="text-lg font-bold font-display">
              Bloco 2 — Cascata de 6 Camadas & Cartões
            </h3>
          </div>

          {/* Core 6-Layer Cascade Rules */}
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#F4F5F7]">
                  Cascata Estrutural de 6 Camadas, Ondas & Mesada Híbrida
                </h4>
                <p className="text-xs text-[#9CA3AF]">
                  Calibra Moradia (30%), Demais Fixos & Carreira 1/12 (10%), Parcelas Dedicadas (teto fixo 20%), Rotina (15%), Mesadas (15%) e Protocolo X (10%).
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSaveCascadeParams()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent-secondary)] hover:brightness-110 text-[#1E2024] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Parâmetros da Cascata</span>
              </button>
            </div>

            {/* 6-Layer Visual Cascade Breakdown */}
            {(() => {
              const hPct = parseFloat(housingCapPct) || 30;
              const oPct = parseFloat(otherFixedCapPct) || 10;
              const iPct = 20;
              const rPct = parseFloat(routineCapPct) || 15;
              const aPct = parseFloat(allowancesCapPct) || 15;
              const mPct = parseFloat(mandatoryGoalPct) || 10;
              const totalLayerPct = Number((hPct + oPct + iPct + rPct + aPct + mPct).toFixed(1));
              const conservativeBaseIncome = creditDebitSummary.conservativeBase.conservativeBaseMonthly;
              const commitment = creditDebitSummary.installmentCommitment;
              const capUtilizationPct = commitment.capUtilizationPct;
              const semaphoreMeta =
                capUtilizationPct > 100
                  ? {
                      label: 'Vermelho (Estouro > 100%)',
                      textClass: 'text-rose-300',
                      borderClass: 'border-rose-500/40 bg-rose-500/10',
                    }
                  : capUtilizationPct > 85
                  ? {
                      label: 'Laranja (Alerta > 85%)',
                      textClass: 'text-orange-300',
                      borderClass: 'border-orange-500/40 bg-orange-500/10',
                    }
                  : capUtilizationPct > 60
                  ? {
                      label: 'Amarelo (Atenção 60%–85%)',
                      textClass: 'text-amber-300',
                      borderClass: 'border-amber-500/40 bg-amber-500/10',
                    }
                  : {
                      label: 'Verde (Saudável <= 60%)',
                      textClass: 'text-[#56F09A]',
                      borderClass: 'border-[#56F09A]/35 bg-[#56F09A]/10',
                    };

              const sixLayerRows = [
                { num: 1, name: 'Moradia Completa', pct: hPct, fixed: false },
                { num: 2, name: 'Demais Fixos & Carreira 1/12', pct: oPct, fixed: false },
                { num: 3, name: 'Parcelas Dedicadas (Teto Único Fixo)', pct: iPct, fixed: true },
                { num: 4, name: 'Compra do Mês, Rotina & Crédito 1x', pct: rPct, fixed: false },
                { num: 5, name: 'Mesadas Livres — 7,5% cada', pct: aPct, fixed: false },
                { num: 6, name: 'Protocolo X (Reserva & Patrimônio)', pct: mPct, fixed: false },
              ];

              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                    {sixLayerRows.map((layer) => {
                      const layerAmount = (conservativeBaseIncome * layer.pct) / 100;
                      return (
                        <div
                          key={layer.num}
                          className={`rounded-2xl p-3.5 border ${
                            layer.fixed
                              ? 'bg-[#1E2024] border-[#7182E3]/45'
                              : 'bg-[#1E2024] border-[#383D47]'
                          } space-y-1`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#9CA3AF]">
                              Camada {layer.num}
                            </span>
                            <span
                              className={`text-xs font-extrabold tabular-nums ${
                                layer.fixed ? 'text-[#7182E3]' : 'text-[#56F09A]'
                              }`}
                            >
                              {layer.pct}%{layer.fixed ? ' · Fixo' : ''}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-[#F4F5F7] truncate">{layer.name}</p>
                          <p className="text-xs font-semibold text-[#9CA3AF] tabular-nums">
                            {formatCurrency(layerAmount)}/mês
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Teto Único Fixo 20% + Semáforo Dinâmico */}
                  <div
                    className={`p-3.5 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums ${semaphoreMeta.borderClass}`}
                  >
                    <div className="space-y-0.5">
                      <span className="text-[#9CA3AF] block">
                        Renda Base Conservadora:{' '}
                        <strong className="text-[#F4F5F7]">{formatCurrency(conservativeBaseIncome)}</strong>
                        {' · '}Soma das 6 Camadas:{' '}
                        <strong
                          className={
                            Math.abs(totalLayerPct - 100) <= 0.1
                              ? 'text-[#56F09A]'
                              : 'text-amber-300'
                          }
                        >
                          {totalLayerPct}%
                        </strong>
                      </span>
                      <span className="text-[#9CA3AF] block">
                        Teto Único Fixo de Parcelas (20%):{' '}
                        <strong className="text-[#F4F5F7]">
                          {formatCurrency(commitment.capAmountMonthly)}
                        </strong>
                        {' · '}Comprometido atual:{' '}
                        <strong className="text-[#F4F5F7]">
                          {formatCurrency(commitment.currentCommittedMonthly)}
                        </strong>{' '}
                        ({capUtilizationPct.toFixed(0)}% do teto)
                      </span>
                    </div>
                    <span className={`font-extrabold text-xs ${semaphoreMeta.textClass}`}>
                      Semáforo: {semaphoreMeta.label}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="cascade-start-day" className="font-bold text-[#9CA3AF] block">
                  Início do Ciclo (Dia)
                </label>
                <input
                  id="cascade-start-day"
                  type="number"
                  min={1}
                  max={28}
                  value={cycleStartDay}
                  onChange={(e) => setCycleStartDay(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-wave2-day" className="font-bold text-[#9CA3AF] block">
                  Dia da Onda 2 (Mesada)
                </label>
                <input
                  id="cascade-wave2-day"
                  type="number"
                  min={2}
                  max={28}
                  value={wave2Day}
                  onChange={(e) => setWave2Day(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-housing-pct" className="font-bold text-[#9CA3AF] block">
                  Camada 1 — Moradia (%)
                </label>
                <input
                  id="cascade-housing-pct"
                  type="number"
                  min={15}
                  max={45}
                  value={housingCapPct}
                  onChange={(e) => setHousingCapPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-other-fixed-pct" className="font-bold text-[#9CA3AF] block">
                  Camada 2 — Fixos & Carreira (%)
                </label>
                <input
                  id="cascade-other-fixed-pct"
                  type="number"
                  min={2}
                  max={30}
                  value={otherFixedCapPct}
                  onChange={(e) => setOtherFixedCapPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-installment-fixed" className="font-bold text-[#9CA3AF] block">
                  Camada 3 — Parcelas (Fixo %)
                </label>
                <input
                  id="cascade-installment-fixed"
                  type="number"
                  value={20}
                  disabled
                  aria-label="Teto fixo de parcelas 20%"
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#1E2024] text-[#7182E3] font-extrabold tabular-nums opacity-90 cursor-not-allowed"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-routine-pct" className="font-bold text-[#9CA3AF] block">
                  Camada 4 — Rotina & 1x (%)
                </label>
                <input
                  id="cascade-routine-pct"
                  type="number"
                  min={5}
                  max={35}
                  value={routineCapPct}
                  onChange={(e) => setRoutineCapPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-allowances-pct" className="font-bold text-[#9CA3AF] block">
                  Camada 5 — Mesadas (%)
                </label>
                <input
                  id="cascade-allowances-pct"
                  type="number"
                  min={5}
                  max={35}
                  value={allowancesCapPct}
                  onChange={(e) => setAllowancesCapPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-protocolx-pct" className="font-bold text-[#9CA3AF] block">
                  Camada 6 — Protocolo X (%)
                </label>
                <input
                  id="cascade-protocolx-pct"
                  type="number"
                  min={5}
                  max={50}
                  value={mandatoryGoalPct}
                  onChange={(e) => setMandatoryGoalPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-allowance-floor" className="font-bold text-[#9CA3AF] block">
                  Piso Mesada / par (R$)
                </label>
                <input
                  id="cascade-allowance-floor"
                  type="number"
                  min={0}
                  step={50}
                  value={allowanceFloor}
                  onChange={(e) => setAllowanceFloor(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-allowance-cap" className="font-bold text-[#9CA3AF] block">
                  Teto Mesada / par (R$)
                </label>
                <input
                  id="cascade-allowance-cap"
                  type="number"
                  min={0}
                  step={50}
                  value={allowanceCap}
                  onChange={(e) => setAllowanceCap(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-groceries-default" className="font-bold text-[#9CA3AF] block">
                  Compra do Mês Padrão (R$)
                </label>
                <input
                  id="cascade-groceries-default"
                  type="number"
                  min={0}
                  step={50}
                  value={groceriesDefault}
                  onChange={(e) => setGroceriesDefault(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-routine-default" className="font-bold text-[#9CA3AF] block">
                  Rotina Padrão (R$)
                </label>
                <input
                  id="cascade-routine-default"
                  type="number"
                  min={0}
                  step={50}
                  value={routineDefault}
                  onChange={(e) => setRoutineDefault(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="cascade-buffer-default" className="font-bold text-[#9CA3AF] block">
                  Buffer de Imprevistos (R$)
                </label>
                <input
                  id="cascade-buffer-default"
                  type="number"
                  min={0}
                  step={50}
                  value={bufferDefault}
                  onChange={(e) => setBufferDefault(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Cartões de Crédito (Fatura & Vencimento) CRUD */}
          <div
            data-testid="settings-credit-cards-section"
            className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#F4F5F7] flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>Cartões de Crédito (Fatura & Vencimento)</span>
                </h4>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  Configure fechamento, vencimento e limite físico. Editar datas recalcula reservas pendentes no Cofre de Fatura e reflete nos modais de lançamento.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenCreateCard}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar Cartão</span>
              </button>
            </div>

            {cardFeedbackMsg && (
              <div
                role="status"
                className="p-3 rounded-2xl bg-[#56F09A]/10 border border-[#56F09A]/35 text-[#56F09A] text-xs font-semibold flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{cardFeedbackMsg}</span>
              </div>
            )}

            {cardErrorMsg && (
              <div
                role="alert"
                className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{cardErrorMsg}</span>
              </div>
            )}

            {cardFormOpen && (
              <form
                onSubmit={(e) => void handleSaveCreditCard(e)}
                className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h5 className="text-sm font-bold text-[#F4F5F7]">
                    {editingCardId ? 'Editar Cartão de Crédito' : 'Novo Cartão de Crédito'}
                  </h5>
                  <button
                    type="button"
                    onClick={resetCardForm}
                    aria-label="Fechar formulário de cartão"
                    className="w-8 h-8 rounded-lg hover:bg-[#2F333A] text-[#9CA3AF] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="card-name-input" className="block font-bold text-[#9CA3AF] mb-1">
                      Nome do Cartão
                    </label>
                    <input
                      id="card-name-input"
                      type="text"
                      required
                      placeholder="Ex: Nubank Ultravioleta"
                      value={cardNameInput}
                      onChange={(e) => setCardNameInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-semibold"
                    />
                  </div>

                  <div>
                    <label htmlFor="card-issuer-input" className="block font-bold text-[#9CA3AF] mb-1">
                      Emissor / Banco
                    </label>
                    <input
                      id="card-issuer-input"
                      type="text"
                      placeholder="Ex: Nubank, Itaú, BTG"
                      value={cardIssuerInput}
                      onChange={(e) => setCardIssuerInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-semibold"
                    />
                  </div>

                  <div>
                    <label htmlFor="card-last4-input" className="block font-bold text-[#9CA3AF] mb-1">
                      Últimos 4 dígitos
                    </label>
                    <input
                      id="card-last4-input"
                      type="text"
                      maxLength={4}
                      placeholder="1234"
                      value={cardLast4Input}
                      onChange={(e) => setCardLast4Input(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                    />
                  </div>

                  <div>
                    <label htmlFor="card-closing-day-input" className="block font-bold text-[#9CA3AF] mb-1">
                      Dia de Fechamento (1–31)
                    </label>
                    <input
                      id="card-closing-day-input"
                      type="number"
                      min={1}
                      max={31}
                      required
                      value={cardClosingDayInput}
                      onChange={(e) => setCardClosingDayInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                    />
                  </div>

                  <div>
                    <label htmlFor="card-due-day-input" className="block font-bold text-[#9CA3AF] mb-1">
                      Dia de Vencimento (1–31)
                    </label>
                    <input
                      id="card-due-day-input"
                      type="number"
                      min={1}
                      max={31}
                      required
                      value={cardDueDayInput}
                      onChange={(e) => setCardDueDayInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                    />
                  </div>

                  <div>
                    <label htmlFor="card-limit-input" className="block font-bold text-[#9CA3AF] mb-1">
                      Limite Físico (R$)
                    </label>
                    <input
                      id="card-limit-input"
                      type="number"
                      min={1}
                      step="100"
                      placeholder="Opcional"
                      value={cardLimitInput}
                      onChange={(e) => setCardLimitInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-2 md:col-span-3">
                    <label htmlFor="card-owner-select" className="block font-bold text-[#9CA3AF] mb-1">
                      Titularidade do Cartão
                    </label>
                    <select
                      id="card-owner-select"
                      value={cardOwnerUidInput}
                      onChange={(e) => setCardOwnerUidInput(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-semibold"
                    >
                      <option value="">Compartilhado do Casal</option>
                      <option value={coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'partner1'}>
                        {partner1Name || 'Pessoa 1'}
                      </option>
                      <option value={coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2'}>
                        {partner2Name && partner2Name !== 'Aguardando Par...' ? partner2Name : 'Pessoa 2'}
                      </option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={resetCardForm}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={cardBusy}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] font-bold cursor-pointer disabled:opacity-50"
                  >
                    {cardBusy ? 'Salvando...' : editingCardId ? 'Salvar Alterações do Cartão' : 'Salvar Cartão'}
                  </button>
                </div>
              </form>
            )}

            {(householdConfig.creditCards || []).length === 0 ? (
              <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 text-xs text-[#9CA3AF]">
                Nenhum cartão cadastrado ainda. Cadastre seus cartões para selecionar a fatura nos lançamentos e acompanhar fechamento/vencimento no Cofre de Fatura.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {(householdConfig.creditCards || []).map((card) => {
                  const p1Uid = coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid;
                  const p2Uid = coupleAccount?.partner2Uid || householdConfig.memberUids[1];
                  const ownerLabel = !card.ownerUid
                    ? 'Casal'
                    : card.ownerUid === p1Uid || card.ownerUid === 'partner1'
                    ? partner1Name || 'Pessoa 1'
                    : card.ownerUid === p2Uid || card.ownerUid === 'partner2'
                    ? partner2Name && partner2Name !== 'Aguardando Par...'
                      ? partner2Name
                      : 'Pessoa 2'
                    : 'Casal';
                  const reservesCount = billReserveVault.filter(
                    (e) => e.status === 'reserved' && e.cardId === card.id
                  ).length;
                  const plansCount = v23InstallmentPlans.filter(
                    (p) => p.cardId === card.id && p.currentInstallment <= p.totalInstallments
                  ).length;

                  return (
                    <div
                      key={card.id}
                      data-testid={`credit-card-item-${card.id}`}
                      className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h5 className="text-sm font-bold text-[#F4F5F7]">
                              {card.name}
                              {card.last4 ? ` •••• ${card.last4}` : ''}
                            </h5>
                            <p className="text-[11px] text-[#9CA3AF]">
                              {[card.issuer, ownerLabel].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <span className="text-[11px] font-bold text-[#7182E3] tabular-nums shrink-0">
                            Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9CA3AF] tabular-nums pt-1">
                          {card.limitAmount ? (
                            <span>
                              Limite físico: <strong className="text-[#F4F5F7]">{formatCurrency(card.limitAmount)}</strong>
                            </span>
                          ) : null}
                          <span>
                            Reservas ativas: <strong className="text-[#F4F5F7]">{reservesCount}</strong>
                          </span>
                          <span>
                            Parcelamentos: <strong className="text-[#F4F5F7]">{plansCount}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#383D47]">
                        <button
                          type="button"
                          onClick={() => handleOpenEditCard(card)}
                          aria-label={`Editar cartão ${card.name}`}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#7182E3] text-[#F4F5F7] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          disabled={cardBusy}
                          onClick={() => void handleDeleteCreditCard(card)}
                          aria-label={`Excluir cartão ${card.name}`}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-rose-400/50 text-[#9CA3AF] hover:text-rose-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Renda Declarada + Competência e Travas */}
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#F4F5F7]">
                  Renda Base & Ajuste por Competência
                </h4>
                <p className="text-xs text-[#9CA3AF]">
                  Soma no Caixa Único: <strong className="tabular-nums text-[#F4F5F7]">{formatCurrency(currentIncome)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveIncome}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold cursor-pointer"
                >
                  Salvar Renda
                </button>
                <button
                  type="button"
                  onClick={handleTriggerRebalance}
                  className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#F4F5F7] font-bold text-xs cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
                  <span>Simular Redistribuição na Competência</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsRebalanceModalOpen(true)}
                  className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:brightness-105 text-[#1E2024] font-semibold text-xs cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reequilibrar com Travas</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-[#9CA3AF] block">
                  Renda Base ({partner1Name})
                </label>
                <input
                  type="number"
                  step="100"
                  value={partner1Income}
                  onChange={(e) => {
                    markProfileDirty('partner1Income');
                    setPartner1Income(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-[#9CA3AF] block">
                  Renda Base ({partner2Name})
                </label>
                <input
                  type="number"
                  step="100"
                  value={partner2Income}
                  onChange={(e) => {
                    markProfileDirty('partner2Income');
                    setPartner2Income(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>
            </div>

            {/* Competência selector */}
            <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
                <label htmlFor="settings-budget-competence" className="font-bold text-[#F4F5F7]">
                  Competência:
                </label>
                <input
                  id="settings-budget-competence"
                  type="month"
                  value={selectedCompetence}
                  onChange={(e) => {
                    dirtyBudget.current.clear();
                    setSelectedCompetence(e.target.value);
                    setProposedRebalance(null);
                    setPreviewSignature(null);
                    setRebalanceMessage(null);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                />
              </div>
              <label className="flex items-center gap-2 font-bold cursor-pointer text-[#F4F5F7]">
                <input
                  type="checkbox"
                  checked={applyToFutureMonths}
                  onChange={(e) => {
                    setApplyToFutureMonths(e.target.checked);
                    setProposedRebalance(null);
                  }}
                />
                <span>Aplicar aos próximos meses</span>
              </label>
            </div>

            {applyToFutureMonths && futureScopePreview && (
              <div className="p-3 rounded-xl bg-[#1E2024] border border-[#383D47] text-[11px] flex flex-wrap items-center justify-between gap-2 text-[#9CA3AF]">
                <span>
                  {futureScopePreview.monthsToApply.length} mês(es) afetado(s).
                </span>
                {futureScopePreview.preservedApprovedMonths.length > 0 && (
                  <label className="flex items-center gap-1.5 font-bold cursor-pointer text-[#F4F5F7]">
                    <input
                      type="checkbox"
                      checked={overwriteApprovedFutureMonths}
                      onChange={(e) => setOverwriteApprovedFutureMonths(e.target.checked)}
                    />
                    <span>Substituir meses já aprovados</span>
                  </label>
                )}
              </div>
            )}

            {(rebalanceMessage || isInlinePreviewStale) && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>
                    {isInlinePreviewStale
                      ? 'Os dados desta competência mudaram. Recalcule a prévia antes de aprovar.'
                      : rebalanceMessage}
                  </span>
                </div>
                {isInlinePreviewStale && (
                  <button
                    type="button"
                    onClick={handleTriggerRebalance}
                    className="px-3 py-1 rounded-lg bg-amber-500 text-[#1E2024] text-[11px] font-bold cursor-pointer"
                  >
                    Recalcular
                  </button>
                )}
              </div>
            )}

            {rebalanceProposal && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 space-y-3 text-xs text-[#F4F5F7]">
                <div className="flex items-center justify-between font-bold">
                  <span>
                    Proposta ({rebalanceProposal.competence}) —{' '}
                    {rebalanceProposal.status === 'feasible' ? 'Viável' : 'Inviável'}
                  </span>
                  <button type="button" onClick={() => setProposedRebalance(null)} className="text-[#9CA3AF] hover:text-[#F4F5F7]">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[#9CA3AF]">{rebalanceProposal.explanation}</p>
                {rebalanceProposal.status === 'feasible' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                    {(
                      Object.entries(rebalanceProposal.proposedPercentages) as [
                        DestinationKey,
                        number,
                      ][]
                    ).map(([key, newPct]) => (
                      <div
                        key={key}
                        className="p-2 rounded-xl bg-[#26292E] border border-[#383D47] text-center"
                      >
                        <span className="text-[10px] font-bold block truncate text-[#9CA3AF]">
                          {DESTINATION_NAMES[key]}
                        </span>
                        <span className="font-black text-sm tabular-nums text-[#F4F5F7]">{newPct}%</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setProposedRebalance(null)}
                    className="px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold cursor-pointer"
                  >
                    Descartar
                  </button>
                  <button
                    type="button"
                    disabled={rebalanceProposal.status !== 'feasible' || isInlinePreviewStale}
                    onClick={handleApplyRebalance}
                    className="px-4 py-1.5 rounded-xl bg-amber-500 text-[#1E2024] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Confirmar e Aplicar
                  </button>
                </div>
              </div>
            )}

            {/* Table preserved for granular percentage/lock adjustments */}
            <div className="overflow-x-auto rounded-2xl border border-[#383D47]">
              <table className="w-full text-xs text-left min-w-[640px]">
                <thead className="bg-[#1E2024] text-[#9CA3AF] font-bold uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Envelope</th>
                    <th className="py-3 px-3 text-center">Trava & (%)</th>
                    <th className="py-3 px-3">Valor</th>
                    <th className="py-3 px-3">Piso (R$)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#383D47]">
                  {(
                    [
                      {
                        key: 'moradia' as DestinationKey,
                        label: 'Moradia',
                        pct: pctMoradia,
                        setPct: setPctMoradia,
                        val: valMoradia,
                        floor: pisoMoradia,
                        setFloor: setPisoMoradia,
                      },
                      {
                        key: 'transporte' as DestinationKey,
                        label: 'Transporte',
                        pct: pctTransporte,
                        setPct: setPctTransporte,
                        val: valTransporte,
                        floor: pisoTransporte,
                        setFloor: setPisoTransporte,
                      },
                      {
                        key: 'comida' as DestinationKey,
                        label: 'Comida',
                        pct: pctComida,
                        setPct: setPctComida,
                        val: valComida,
                        floor: pisoComida,
                        setFloor: setPisoComida,
                      },
                      {
                        key: 'lazer' as DestinationKey,
                        label: 'Lazer',
                        pct: pctLazer,
                        setPct: setPctLazer,
                        val: valLazer,
                        floor: pisoLazer,
                        setFloor: setPisoLazer,
                      },
                      {
                        key: 'protecao' as DestinationKey,
                        label: 'Proteção',
                        pct: pctProtecao,
                        setPct: setPctProtecao,
                        val: valProtecao,
                        floor: pisoProtecao,
                        setFloor: setPisoProtecao,
                      },
                      {
                        key: 'profissional' as DestinationKey,
                        label: 'Profissional',
                        pct: pctProfissional,
                        setPct: setPctProfissional,
                        val: valProfissional,
                        floor: pisoProfissional,
                        setFloor: setPisoProfissional,
                      },
                      {
                        key: 'investimentos' as DestinationKey,
                        label: 'Investimentos',
                        pct: pctInvestimentos,
                        setPct: setPctInvestimentos,
                        val: valInvestimentos,
                        floor: null,
                        setFloor: null,
                      },
                    ] as const
                  ).map((row) => (
                    <tr key={row.key}>
                      <td className="py-3 px-4 font-bold text-[#F4F5F7]">
                        {row.label}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Trava de ${row.label}`}
                            onClick={() => handleToggleDestinationLock(row.key)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 cursor-pointer ${
                              localLocks[row.key]
                                ? 'bg-amber-500 text-[#1E2024] border-amber-500'
                                : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                            }`}
                          >
                            {localLocks[row.key] ? (
                              <Lock className="w-3 h-3" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                            <span>{localLocks[row.key] ? 'Travado' : 'Livre'}</span>
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={row.pct}
                            onChange={(e) => {
                              markBudgetDirty(
                                `pct.${row.key}`,
                                liveCompetenceSnapshot.currentPercentages[row.key] ?? 0
                              );
                              row.setPct(e.target.value === '' ? 0 : Number(e.target.value));
                            }}
                            className="w-16 px-2 py-1 rounded-lg border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold text-center tabular-nums"
                          />
                          <span className="text-[#9CA3AF]">%</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-bold tabular-nums text-[#F4F5F7]">
                        {formatCurrency(row.val)}
                      </td>
                      <td className="py-3 px-3">
                        {row.floor !== null && row.setFloor ? (
                          <input
                            type="number"
                            step={100}
                            value={row.floor}
                            onChange={(e) => {
                              markBudgetDirty(
                                `floor.${row.key}`,
                                liveCompetenceSnapshot.floorsR$[row.key]
                              );
                              row.setFloor!(Number(e.target.value));
                            }}
                            className="w-24 px-2 py-1 rounded-lg border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] font-bold tabular-nums"
                          />
                        ) : (
                          <span className="text-[#9CA3AF] tabular-nums">
                            Piso {pisoInvestimentosPct}%
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="text-xs font-bold text-[#9CA3AF] flex items-center justify-between">
              <span>Soma da distribuição por competência:</span>
              <span
                className={`tabular-nums ${
                  totalPercentagesSum === 100 ? 'text-[var(--accent-primary)]' : 'text-rose-400'
                }`}
              >
                {totalPercentagesSum}%
              </span>
            </div>

            <BudgetRebalanceModal
              isOpen={isRebalanceModalOpen}
              onClose={() => setIsRebalanceModalOpen(false)}
              initialCompetence={selectedCompetence}
            />
          </div>
        </section>
      )}

      {/* ========================================================================= */}
      {/* BLOCO 3 — PARÂMETROS DO ESCUDO                                            */}
      {/* ========================================================================= */}
      {showBlock('escudo') && (
        <section className="space-y-5">
          <div className="flex items-center gap-2 text-[#F4F5F7]">
            <Shield className="w-5 h-5 text-[var(--accent-primary)]" />
            <h3 className="text-lg font-extrabold font-display">
              Bloco 3 — Parâmetros do Escudo & Patrimônio
            </h3>
          </div>

          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#F4F5F7]">
                  Parâmetros Patrimoniais & Calibração do Escudo
                </h4>
                <p className="text-xs text-[#9CA3AF]">
                  Base essencial calculada sem Fixos Canceláveis:{' '}
                  <strong className="tabular-nums text-[#F4F5F7]">
                    {formatCurrency(shieldMetrics.essentialMonthlyBase)}/mês
                  </strong>{' '}
                  · Piso 4m:{' '}
                  <strong className="tabular-nums text-[#F4F5F7]">
                    {formatCurrency(shieldMetrics.shieldFloorAmount)}
                  </strong>{' '}
                  · Teto 10m:{' '}
                  <strong className="tabular-nums text-[#F4F5F7]">
                    {formatCurrency(shieldMetrics.shieldTargetAmount)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSavePatrimonialParams()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:opacity-90 text-[#1E2024] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-opacity"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Parâmetros Patrimoniais</span>
              </button>
            </div>

            {patrimonialSectionError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold"
              >
                {patrimonialSectionError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-expected-yield"
                  className="text-xs font-bold text-[#9CA3AF] block"
                >
                  Taxa Real Esperada (% a.a.)
                </label>
                <input
                  id="settings-expected-yield"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={expectedYield}
                  onChange={(e) => {
                    markProfileDirty('expectedYieldAnnual');
                    setExpectedYield(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none text-sm font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-reserve-months"
                  className="text-xs font-bold text-[#9CA3AF] block"
                >
                  Meses de Reserva de Emergência
                </label>
                <input
                  id="settings-reserve-months"
                  type="number"
                  min="1"
                  max="120"
                  step="1"
                  value={reserveMonths}
                  onChange={(e) => {
                    markProfileDirty('emergencyReserveMonthsTarget');
                    setReserveMonths(e.target.value);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none text-sm font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-shield-floor"
                  className="text-xs font-bold text-[#9CA3AF] block"
                >
                  Piso do Escudo (meses)
                </label>
                <input
                  id="settings-shield-floor"
                  type="number"
                  min="1"
                  max="24"
                  value={shieldFloorMonthsInput}
                  onChange={(e) => setShieldFloorMonthsInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none text-sm font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-shield-target"
                  className="text-xs font-bold text-[#9CA3AF] block"
                >
                  Teto do Escudo (meses)
                </label>
                <input
                  id="settings-shield-target"
                  type="number"
                  min="1"
                  max="36"
                  value={shieldTargetMonthsInput}
                  onChange={(e) => setShieldTargetMonthsInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none text-sm font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="settings-monthly-net-yield"
                  className="text-xs font-bold text-[#9CA3AF] block"
                >
                  Rendimento Líquido do Escudo (% a.m.)
                </label>
                <input
                  id="settings-monthly-net-yield"
                  type="number"
                  min="0"
                  max="25"
                  step="0.05"
                  value={monthlyNetYieldPctInput}
                  onChange={(e) => setMonthlyNetYieldPctInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            {/* Distribuidor Visual dos 10% Obrigatórios */}
            {(() => {
              const previewRules = v23Goals
                .filter((g) => Boolean(g.id))
                .map((g) => ({
                  goalId: g.id!,
                  weight: Math.max(0, goalWeightsDraft[g.id!] ?? g.autoAllocateWeight ?? 25),
                }));
              const sampleAmount = Math.max(
                1000,
                waterfallResult.mandatoryGoal.mandatoryGoalAmount || 0
              );
              const beforeFull = routeMonthlyInvestments({
                mandatoryGoalAmount: sampleAmount,
                goals: v23Goals,
                shieldMetrics: { ...shieldMetrics, isTankFull: false, missingToTargetAmount: sampleAmount * 10 },
                goalAllocationRules: previewRules,
              });
              const afterFull = routeMonthlyInvestments({
                mandatoryGoalAmount: sampleAmount,
                goals: v23Goals,
                shieldMetrics: { ...shieldMetrics, isTankFull: true, missingToTargetAmount: 0 },
                goalAllocationRules: previewRules,
              });

              return (
                <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h5 className="font-bold text-[#F4F5F7]">
                        Distribuidor Visual dos 10% Obrigatórios
                      </h5>
                      <p className="text-[#9CA3AF] mt-0.5">
                        Ajuste os pesos entre Escudo, Sonhos e Patrimônio. Ao atingir {shieldTargetMonthsInput || 10}m, o sistema corta o Escudo automaticamente.
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[var(--accent-primary)] tabular-nums">
                      Base: {formatCurrency(sampleAmount)}/mês
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {v23Goals.map((g) => {
                      const gid = g.id || g.title;
                      const weight = goalWeightsDraft[gid] ?? g.autoAllocateWeight ?? 25;
                      const allocBefore = beforeFull.goalAllocations.find((a) => a.goalId === gid)?.amount ?? 0;
                      const allocAfter = afterFull.goalAllocations.find((a) => a.goalId === gid)?.amount ?? 0;
                      return (
                        <div key={gid} className="p-3 rounded-xl bg-[#26292E] border border-[#383D47] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#F4F5F7]">
                              {g.title}{' '}
                              <span className="text-[#9CA3AF] font-normal">
                                ({g.pillar === 'shield' ? 'Escudo' : g.pillar === 'dreams' ? 'Sonhos' : 'Patrimônio'})
                              </span>
                            </span>
                            <div className="flex items-center gap-3 tabular-nums text-[11px]">
                              <span className="text-[#9CA3AF]">
                                Enchendo Escudo: <strong className="text-[#F4F5F7]">{formatCurrency(allocBefore)}</strong>
                              </span>
                              <span className="text-[var(--accent-primary)]">
                                Tanque Cheio: <strong>{formatCurrency(allocAfter)}</strong>
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={Math.min(100, Math.max(0, weight))}
                              onChange={(e) =>
                                setGoalWeightsDraft((prev) => ({
                                  ...prev,
                                  [gid]: parseInt(e.target.value, 10) || 0,
                                }))
                              }
                              aria-label={`Peso de ${g.title}`}
                              className="flex-1 accent-[var(--accent-primary)]"
                            />
                            <span className="w-12 text-right font-bold tabular-nums text-[#F4F5F7]">
                              Peso {weight}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Backup dos parâmetros patrimoniais */}
            <div className="p-4 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-3 text-xs text-[#F4F5F7]">
              <h5 className="font-bold text-[#F4F5F7]">
                Backup dos parâmetros patrimoniais
              </h5>
              <p className="text-[#9CA3AF]">
                Exporte ou restaure apenas a taxa esperada e a meta de meses da reserva.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  className="underline font-bold text-[var(--accent-primary)] cursor-pointer"
                  onClick={() => {
                    const blob = new Blob([serializeFinancialParametersBackup(state.profile)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'junto-parametros.json';
                    link.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  Exportar parâmetros
                </button>
                <label className="font-bold text-[#F4F5F7] cursor-pointer">
                  Importar parâmetros
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="ml-2 text-[#9CA3AF]"
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      setBackupPreview(null);
                      setBackupError(null);
                      if (!file) return;
                      if (file.size > 4096) {
                        setBackupError('Arquivo excede o limite de 4096 bytes.');
                        return;
                      }
                      try {
                        const preview = parseFinancialParametersBackup(await file.text());
                        backupBaseline.current = {
                          expectedYieldAnnual: state.profile.expectedYieldAnnual,
                          emergencyReserveMonthsTarget: state.profile.emergencyReserveMonthsTarget,
                        };
                        setBackupPreview(preview);
                      } catch {
                        setBackupError('Arquivo de parâmetros inválido.');
                      }
                      event.target.value = '';
                    }}
                  />
                </label>
              </div>
              {backupError && <p role="alert" className="text-rose-300 font-semibold">{backupError}</p>}
              {backupPreview && (
                <div className="space-y-2 pt-2 border-t border-[#383D47]">
                  <p className="font-bold text-[#F4F5F7]">Revise antes de restaurar:</p>
                  {Object.entries(backupPreview).map(([key, value]) => (
                    <p key={key} className="text-[#F4F5F7] tabular-nums">
                      {key === 'expectedYieldAnnual' ? 'Taxa esperada' : 'Meses de reserva'}:{' '}
                      {String(state.profile[key as keyof typeof state.profile] ?? 'não informado')} →{' '}
                      {String(value)}
                    </p>
                  ))}
                  <button
                    type="button"
                    className="underline font-bold text-[var(--accent-primary)] cursor-pointer"
                    onClick={() => {
                      const changed = Object.keys(backupPreview).some(
                        (key) =>
                          state.profile[key as keyof typeof state.profile] !==
                          backupBaseline.current[key]
                      );
                      if (changed) {
                        setBackupError(
                          'Os parâmetros mudaram desde a prévia. Importe o arquivo novamente para revisar.'
                        );
                        return;
                      }
                      if (Object.keys(backupPreview).some((key) => key in (headerConflicts || {}))) {
                        setBackupError('Resolva o conflito do parâmetro antes de restaurar.');
                        return;
                      }
                      const result = patchCoupleProfile(backupPreview);
                      if (!result.valid) {
                        setBackupError(result.errors.join(' '));
                        return;
                      }
                      setBackupPreview(null);
                      setSaveSuccessMsg(true);
                    }}
                  >
                    Confirmar restauração
                  </button>
                  <button
                    type="button"
                    className="underline ml-4 text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
                    onClick={() => setBackupPreview(null)}
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          </div>

          <ProtocolXStrategySettings />
        </section>
      )}

      {/* ========================================================================= */}
      {/* BLOCO 4 — PERFIL MÉDICO & REGRAS CSV                                     */}
      {/* ========================================================================= */}
      {showBlock('medico') && (
        <section className="space-y-5">
          <div className="flex items-center gap-2 text-[#F4F5F7]">
            <Stethoscope className="w-5 h-5 text-[var(--accent-secondary)]" />
            <h3 className="text-lg font-extrabold font-display">
              Bloco 4 — Perfil Médico, Plantões & Regras CSV
            </h3>
          </div>

          <MedicalCareerSettings />

          {/* Imposto padrão & Hospitais Favoritos */}
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-[#F4F5F7]">
                  Alíquota Padrão de Plantões & Hospitais Favoritos
                </h4>
                <p className="text-xs text-[#9CA3AF]">
                  Desconto tributário padrão aplicado automaticamente na competência dos plantões.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSaveMedicalTax()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--accent-secondary)] hover:opacity-90 text-[#1E2024] text-xs font-semibold cursor-pointer transition-opacity"
              >
                Salvar Alíquota
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-[#9CA3AF] block">
                  Imposto Médio sobre Plantões (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={45}
                  step={0.5}
                  value={defaultShiftTaxPct}
                  onChange={(e) => setDefaultShiftTaxPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] focus:border-[var(--accent-secondary)] focus:outline-none font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-[#9CA3AF] block">
                  Adicionar Hospital / Instituição Favorita
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newHospitalInput}
                    onChange={(e) => setNewHospitalInput(e.target.value)}
                    placeholder="Ex: Hospital das Clínicas"
                    className="flex-1 px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] placeholder:text-[#6B7280] focus:border-[var(--accent-primary)] focus:outline-none font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddHospital()}
                    className="px-3.5 py-2 rounded-xl bg-[var(--accent-primary)] hover:opacity-90 text-[#1E2024] font-semibold flex items-center gap-1 cursor-pointer transition-opacity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(v23Preferences.favoriteHospitals || []).map((hosp) => (
                <span
                  key={hosp}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#F4F5F7]"
                >
                  <span>{hosp}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveHospital(hosp)}
                    aria-label={`Remover ${hosp}`}
                    className="text-[#9CA3AF] hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Importador CSV Client-Side */}
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h4 className="text-base font-bold text-[#F4F5F7] flex items-center gap-2">
                <UploadCloud className="w-4 h-4 text-[var(--accent-primary)]" />
                Central CSV / OFX 100% Client-Side
              </h4>
              <p className="text-xs text-[#9CA3AF]">
                Classifica nos 4 destinos do Protocolo B.4 sem sair do navegador e oculta automaticamente descrições com CPF/nomes do casal em lançamentos privados.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAddingAccount(true)}
              className="btn-accent min-h-[44px] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Importar CSV / Extrato</span>
            </button>
          </div>

          {/* Regras de Palavras-Chave CSV */}
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-4">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-amber-400" />
              <h4 className="text-base font-bold text-[#F4F5F7]">
                Regras de Palavras-Chave CSV
              </h4>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-2 text-xs">
              <span className="font-bold text-[#9CA3AF] block">
                Testador de Estabelecimento:
              </span>
              <input
                type="text"
                value={testDescription}
                onChange={(e) => setTestDescription(e.target.value)}
                placeholder="Ex: UBER *TRIP SP ou NETFLIX..."
                className="w-full px-3 py-2 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:border-[var(--accent-primary)] focus:outline-none font-semibold"
              />
              {testMatch && testDescription && (
                <div className="p-2 rounded-xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] font-bold">
                  Resultado: {testMatch.category} ({testMatch.subcategory || 'geral'})
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 items-end text-xs">
              <div className="flex-1 min-w-[140px]">
                <label className="text-[11px] font-bold text-[#9CA3AF] block mb-1">Palavra-chave</label>
                <input
                  type="text"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  placeholder="Ex: GYMPASS"
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] placeholder:text-[#6B7280] focus:border-[var(--accent-primary)] focus:outline-none uppercase font-bold"
                />
              </div>
              <div className="w-36">
                <label className="text-[11px] font-bold text-[#9CA3AF] block mb-1">Categoria</label>
                <select
                  value={newKeyCategory}
                  onChange={(e) => setNewKeyCategory(e.target.value as CategoryKey)}
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none font-bold"
                >
                  {(Object.keys(CATEGORIES_BASE) as CategoryKey[]).map((k) => (
                    <option key={k} value={k}>
                      {CATEGORIES_BASE[k].name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-36">
                <label className="text-[11px] font-bold text-[#9CA3AF] block mb-1">Subcategoria</label>
                <input
                  type="text"
                  value={newKeySubcat}
                  onChange={(e) => setNewKeySubcat(e.target.value)}
                  placeholder="Ex: academia"
                  className="w-full px-3 py-2 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] placeholder:text-[#6B7280] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleAddKeyword}
                className="btn-accent min-h-[38px] px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                + Adicionar Regra
              </button>
            </div>

            <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto pt-1">
              {keywordRules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#2F333A] text-xs border border-[#383D47]"
                >
                  <span className="font-bold text-[#F4F5F7]">{rule.keyword}</span>
                  <span className="text-[#6B7280]">→</span>
                  <span className="font-semibold text-[var(--accent-primary)] capitalize">
                    {rule.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeKeywordRule(rule.id)}
                    className="ml-1 text-[#9CA3AF] hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {detectedSubscriptions.length > 0 && (
              <div className="pt-3 border-t border-[#383D47] space-y-2">
                <span className="text-xs font-bold text-[#9CA3AF] block">
                  Assinaturas Detectadas ({detectedSubscriptions.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {detectedSubscriptions.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-3 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <strong className="block text-[#F4F5F7]">{sub.merchant}</strong>
                        <span className="text-[#9CA3AF] tabular-nums">
                          {formatCurrency(sub.amount)}/mês · Fora da Reserva
                        </span>
                      </div>
                      {sub.status !== 'active' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => confirmSubscriptionAsExpense(sub.id)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] text-[#1E2024] font-semibold cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => dismissSubscription(sub.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#26292E] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] font-bold cursor-pointer"
                          >
                            Ignorar
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Notificações & PWA */}
          <div className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[var(--accent-primary)]" />
                <h4 className="text-base font-bold text-[#F4F5F7]">
                  Notificações & App Instalável (PWA)
                </h4>
              </div>
              <div className="flex items-center gap-2">
                {getBrowserPermissionStatus() !== 'granted' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const status = await requestPushPermission();
                      updatePushSettings({ permissionStatus: status });
                      if (status === 'granted') triggerCelebration();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-semibold cursor-pointer"
                  >
                    Ativar Push
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const sent = await sendTestNotification();
                    setPushStatusMsg(
                      sent
                        ? 'Notificação de teste enviada!'
                        : 'Ative a permissão de notificações primeiro.'
                    );
                    setTimeout(() => setPushStatusMsg(null), 4000);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] hover:border-[#4A515E] text-xs font-bold cursor-pointer"
                >
                  Testar Notificação
                </button>
              </div>
            </div>
            {pushStatusMsg && (
              <p className="text-xs font-bold text-[var(--accent-primary)]">
                {pushStatusMsg}
              </p>
            )}
            <PWAInstallButton variant="banner" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="p-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] flex items-center justify-between cursor-pointer">
                <span className="font-bold">Fechamento do Dia & Plantões (18:00)</span>
                <input
                  type="checkbox"
                  className="accent-[var(--accent-primary)]"
                  checked={pushSettings.dailyTriageEnabled}
                  onChange={(e) => updatePushSettings({ dailyTriageEnabled: e.target.checked })}
                />
              </label>
              <label className="p-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] flex items-center justify-between cursor-pointer">
                <span className="font-bold">Alertas de Teto (Moradia / Parcelas)</span>
                <input
                  type="checkbox"
                  className="accent-[var(--accent-primary)]"
                  checked={pushSettings.categoryAlertsEnabled}
                  onChange={(e) => updatePushSettings({ categoryAlertsEnabled: e.target.checked })}
                />
              </label>
            </div>
          </div>
        </section>
      )}

      {/* Rodapé Sobre o Junto */}
      <footer
        aria-label="Sobre o Junto"
        className="bg-[#26292E] border border-[#383D47] rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-[#F4F5F7]"
      >
        <JuntoLogo variant="mono-white" size="sm" showWordmark />
        <div className="text-right space-y-0.5">
          <p className="text-xs font-semibold text-[#F4F5F7]">
            Sobre o Junto · Versão 2.3
          </p>
          <p className="text-[11px] text-[#9CA3AF]">
            Cascata soberana do casal e blindagem de privacidade
          </p>
        </div>
      </footer>

      {/* Confirmation Modal: Zerar Conta */}
      {showClearDataModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E2024]/80 backdrop-blur-sm">
          <div
            className="absolute inset-0"
            onClick={() => !isClearingData && setShowClearDataModal(false)}
          />
          <div className="relative z-10 w-full max-w-md bg-[#26292E] rounded-3xl shadow-2xl border border-rose-500/40 p-6 space-y-4">
            <h3 className="font-black text-lg text-[#F4F5F7]">
              Apagar Todo o Conteúdo Atual da Conta?
            </h3>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Todos os lançamentos, parcelas e extratos importados serão removidos, preservando seus parâmetros da cascata e regras CSV.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isClearingData}
                onClick={() => setShowClearDataModal(false)}
                className="px-4 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] hover:border-[#4A515E] text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isClearingData}
                onClick={() => void handleConfirmClearData()}
                className="px-5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-[#1E2024] text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isClearingData ? 'Apagando...' : 'Sim, Apagar Conteúdo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isAddingAccount && (
        <BankSyncModal isOpen={isAddingAccount} onClose={() => setIsAddingAccount(false)} />
      )}
    </div>
  );
};
