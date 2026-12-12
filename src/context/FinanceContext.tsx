import {
  installmentInMonth,
  buildInstallmentSchedule,
  payOccurrence,
  advanceOccurrences,
  reverseOccurrencePayment,
  previewAdvanceImpact,
} from '../utils/installmentMoney';
import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef, ReactNode } from 'react';
import confetti from 'canvas-confetti';
import { applyShiftAllocation, undoShiftAllocations, migrateLegacyShiftAllocations } from '../utils/shiftReconciliation';
import {
  ensureUserAndCoupleClientSide,
  generateCoupleInvite,
  getActivePendingInviteForHousehold,
  previewCoupleInvite,
  acceptCoupleInviteAndMerge,
  leaveCoupleClientSide,
  getDocWithRetry,
  isPermissionError,
  isTransientOfflineError,
  type CoupleInviteRecord,
  type ProvisionCoupleNames,
} from '../lib/clientCouples';
import { JuntoLogo } from '../components/JuntoLogo';
import {
  createPreferenceSync,
  DEFAULT_PREFERENCES,
  THEME_PRESETS,
  applyThemeTokensToDocument,
  type AccountPreferences,
  type PreferencePatch,
  type AppearanceSyncStatus,
  type ThemePresetId,
  type MotionPreference,
} from '../lib/accountPreferences';
import {
  clearV23LocalStorageCache,
  confirmStagedTransactionRoute,
  normalizeInvestmentPolicy,
  normalizeV23VisualPreferences,
  resolveContributionGoalTarget,
  type ConfirmStagedTransactionResult,
} from '../lib/v23Persistence';
import { firebasePreferenceStore } from '../lib/firebasePreferences';
import {
  clearLegacyCoupleLocalCache,
  equalValue,
  validateCoupleProfilePatch,
  extractCoupleHeaderSnapshot,
  computeCoupleHeaderPatch,
  rebaseCoupleHeaderSnapshot,
  commitCoupleHeaderPatchTransaction,
  formatHeaderFieldList,
  type CoupleHeaderSnapshot,
  type CoupleHeaderSyncKey,
  type RebaseCoupleHeaderResult,
  type ProfilePatchValidationResult,
} from '../lib/coupleSnapshot';
import { ENTITY_FIELDS, migrateEntities, subscribeEntities, saveEntities, rebaseEntities, conflictAwareBaseline, commitFinancialCommandTransaction, type EntityState } from '../lib/entitySync';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  User,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  updateDoc,
  onSnapshot,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  AppState,
  BankImportedTransaction,
  CategoryKey,
  CategoryInfo,
  DestinationKey,
  BudgetPlanContract,
  FinanceSyncStatus,
  ExpenseItem,
  IncomeItem,
  InstallmentPurchase,
  InstallmentOccurrenceRecord,
  SavingsPiggyBank,
  PiggyBankUpdatePayload,
  CoupleProfile,
  PaidBy,
  SpendingAlertRule,
  AppNotification,
  MonthTrendRecord,
  AccentTheme,
  UserAuthProfile,
  CoupleAccountData,
  PluggyBankConnection,
  CategoryKeywordRule,
  DetectedSubscription,
  FiscalProfile,
  IncomeSourceClassification,
  IncomeSourceRule,
  PendingIncomeConfirmation,
  LifeTierInfo,
  LifeTierKey,
  SurplusTransferRecord,
  MonthlyDepositItem,
  MonthlyDepositGuide,
  MonthDepositCompletionRecord,
  AdvanceInstallmentPayload,
  FoodPacingMetrics,
  AIPredictiveInsight,
  FundingSourceType,
  StrategicSpendingIntent,
  PushNotificationSettings,
  MedicalShift,
  MedicalShiftPreset,
  HospitalIncomeMappingRule,
  FixedBillAlert,
  CoupleWishlistItem,
  DreamSimulation,
  ReconciledBudgetMatrixResult,
  FinancialCommandResult,
  FinancialOperationRecord,
  CashBalanceAnchor,
  VerifiableCashSummary,
  WithdrawalPurposePartition,
  ReinforcementProvenanceRef,
  CategoryReinforcementSummary,
  HouseholdConfig,
  HouseholdTransaction,
  MedicalShiftRecord,
  TransactionBucket,
  BudgetCycle,
  SharedAllowanceExpense,
  InstallmentPlan,
  Goal,
  GoalContribution,
  GoalPillar,
  GoalRedemption,
  AllowanceWallet,
  AllowanceExpense,
  InternalPillarTransfer,
  InvestmentAllocationPolicy,
  SurplusRouting,
  V23CascadeDestination,
  V23WorkspacePreferences,
  V23DualLedgerHistoryPoint,
  ViewLens,
  IndividualCycleSummary,
  PartnerCareerProfile,
  ShiftTaxBreakdown,
  MemberTaxProfile,
  TaxGuidePaymentRecord,
  TaxGuideType,
  TaxReserveSummary,
  UnifiedInvestmentPotSummary,
  ThreePotsSummary,
  InvestmentTimelineETA,
  IOFWithdrawalGuardResult,
  WindfallRoutingOption,
  WealthCpfRebalanceCompass,
  BillReserveVaultEntry,
  CreditDebitSummary,
  EconomyVaultBreakdown,
  ExpenseArchetype,
  GovernedRuleKey,
  MedicalCareerCostItem,
  MedicalCareerCostSummary,
  PartnerSplitRatio,
  ProgrammedPurchaseEnvelope,
  ProposeSharedRuleResult,
  SharedRuleProposal,
} from '../types/finance';
import {
  addCyclesToCycleId,
  resolveHouseholdConfig,
  simulateInstallmentPurchase,
  type InstallmentSimulationResult,
  type WaterfallEvaluationResult,
} from '../domain/waterfallEngine';
import {
  DEFAULT_NET_MONTHLY_CDI,
  buildInvoiceTripartiteBreakdown,
  computeCardBillingCycleAndDueDate,
  computeConservativeBaseIncome,
  computeSmartSpendingScore,
  createBillReserveEntry,
  evaluateInstallmentCommitment,
  settleBillReserveEntry as applySettleBillReserveEntry,
  summarizeBillReserveVault,
} from '../domain/creditDebitEngine';
import {
  filterCareerCostsByScope,
  normalizeCareerCostInput,
  summarizeMedicalCareerCosts,
} from '../domain/careerCostEngine';
import {
  canCancelRuleProposal,
  canResolveRuleProposal,
  evaluateBilateralRequirement,
  extractHouseholdConfigPatchFromProposal,
  extractInvestmentPolicyPatchFromProposal,
} from '../domain/bilateralGovernanceEngine';
import {
  DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT,
  DEFAULT_PHASE_RATIOS,
  SYSTEM_SHIELD_VAULT_ID,
  SYSTEM_WEALTH_VAULT_ID,
  calculateInvestmentTimelineETA,
  calculateRollingEssentialCost,
  calculateShieldHealth,
  calculateShieldMetrics,
  calculateSmartMonthlyRouting,
  calculateThreePotsSummary,
  calculateUnifiedPotSummary,
  calculateWealthCpfAndRebalanceCompass,
  calculateWindfallRoutingOptions,
  ensureSystemPillarVaults,
  evaluateIOFWithdrawalGuard,
  executeGoalRedemption,
  executeInternalPillarTransfer,
  recordInvestmentMarkToMarket,
  recordPotMarkToMarket,
  recordUnifiedPotMarkToMarket,
  routeMonthlyInvestments,
  type ExecuteGoalRedemptionResult,
  type ExecuteInternalPillarTransferResult,
  type MarkToMarketResult,
  type PotMarkToMarketResult,
  type RouteInvestmentsResult,
  type ShieldHealthResult,
  type ShieldMetricsResult,
  type SmartMonthlyRoutingResult,
  type UnifiedPotMarkToMarketResult,
} from '../domain/shieldEngine';
import { calculateShiftNetBreakdown } from '../domain/taxShiftEngine';
import { evaluateLayer4SafeToSpend } from '../domain/safeToSpendEngine';
import type { Layer4SafeToSpendResult, WaterfallAutoReallocationSummary } from '../types/finance';
import {
  testFirestoreConnection,
  ensureHouseholdForCouple,
  subscribeHouseholdWorkspace,
  saveHouseholdConfigRemote,
  saveInvestmentAllocationPolicyRemote,
  recordMarkToMarketBalanceRemote,
  recordSinglePotMarkToMarketRemote,
  recordUnifiedPotMarkToMarketRemote,
  recordGoalRedemptionRemote,
  recordInternalPillarTransferRemote,
  executeSmartMonthlyRoutingRemote,
  upsertBudgetCycleRemote,
  persistHouseholdTransactionRemote,
  updateHouseholdTransactionBucketRemote,
  deleteHouseholdTransactionRemote,
  persistSharedAllowanceExpenseRemote,
  persistInstallmentPlanRemote,
  deleteInstallmentPlanRemote,
  persistGoalRemote,
  deleteGoalRemote,
  persistGoalContributionRemote,
  updateGoalContributionRemote,
  deleteGoalContributionRemote,
  clearHouseholdFinancialDataRemote,
  persistPrivateAllowanceExpense,
  sendAllowanceBoostRemote,
  sweepAllowanceToGoalsRemote,
  closeCycleAndRouteSurplusRemote,
  upsertMedicalShiftRemote,
  deleteMedicalShiftRemote,
  persistTaxGuidePaymentRemote,
  persistBillReserveVaultEntryRemote,
  settleBillReserveVaultEntryRemote,
  deleteBillReserveVaultEntryRemote,
  persistProgrammedPurchaseEnvelopeRemote,
  persistCareerCostRemote,
  deleteCareerCostRemote,
  createRuleProposalRemote,
  resolveRuleProposalRemote,
  deleteRuleProposalRemote,
} from '../lib/v23Firestore';
import {
  DEFAULT_V23_PREFERENCES,
  buildDualLedgerHistory6M,
  computeCycleInputsFromWorkspace,
  cycleIdToMonthKey,
  mapBucketToCategory,
  mergeV23Goals,
  mergeV23InstallmentPlans,
  monthKeyToCycleId,
  resolveActiveWaveForCycle,
} from '../utils/v23Helpers';
import type {
  StagedCsvTransaction,
  TriageDestination,
} from '../utils/statementImport';
import {
  anticipateShiftPayment,
  buildTaxReserveSummary,
  calculateHospitalReliabilityMetrics,
  calculateProportionalGlosaBreakdown,
  evaluateShiftLifecycleStatuses,
  getCycleIdFromDate,
  mapLegacyShiftToRecord,
  markShiftDefaulted,
  markShiftDisputed,
  shiftCivilToday,
  type HospitalReliabilityMetrics,
} from '../utils/shiftsEngine';
import {
  DEFAULT_PUSH_SETTINGS,
  checkAndTriggerScheduledPushNotifications,
} from '../utils/pushNotificationEngine';
import {
  DEFAULT_SHIFT_PRESETS,
  DEFAULT_HOSPITAL_MAPPING_RULES,
} from '../utils/shiftsEngine';
import {
  LIFE_TIERS,
  getLifeTier,
  calculateTierProgress,
  calculateNetLiquidFromGross,
  calculateBonusShift50_50,
  calculateDynamicCombinedNetIncome,
  isEligibleReceivedIncomeEntry,
  computeEligibleReceivedIncomeAmount,
} from '../utils/incomeTiersEngine';
import { getNextMonth, formatCurrency, formatMonthYear } from '../utils/formatters';
import {
  DEFAULT_KEYWORD_RULES,
  categorizeTransaction,
} from '../utils/categorizationEngine';
import {
  detectDuplicateExpenses,
  calculatePredictiveBurnRates,
  DuplicateGroup,
  PredictiveBurnAlert,
} from '../utils/coupleReconciliation';
import { calculateFoodPacingMetrics } from '../utils/foodPacingEngine';
import { generateAIPredictiveInsights } from '../utils/aiPredictiveInsightsEngine';
import {
  upgradeBudgetPlanContract,
  roundMoney,
  selectReconciledBudgetMatrix,
  executeExpenseCreateCommand,
  executeExpenseEditCommand,
  executeExpenseDeleteCommand,
  executeReconcileIntentCommand,
  executeExpenseTriageCommand,
  executeGoalAdjustmentCommand,
  executeIntentConversionCommand,
  runFinancialCommand,
  reverseFinancialCommand,
  executeBlockTransferCommand,
  executeInitialPositionCommand,
  executeValuationAdjustmentCommand,
  executeMonthlyDepositItemCommand,
  executeMonthlyDepositCommand,
  reverseMonthlyDepositCommand,
  selectVerifiableCashSummary,
  previewGoalWithdrawal,
  executeWithdrawalCommand,
  reconcileWithdrawalWithStatementCommand,
  confirmInternalTransferPairCommand,
  selectCategoryReinforcementSummary,
  listEligibleReinforcementSources,
  previewCategoryReinforcement,
  executeCategoryReinforcementCommand,
  executeCategoryReallocationCommand,
  type BlockTransferCommandParams,
  type InitialPositionCommandParams,
  type ValuationAdjustmentCommandParams,
  type ExecuteMonthlyDepositItemParams,
  type ExecuteMonthlyDepositParams,
  type GoalWithdrawalCommandParams,
  type GoalWithdrawalPreviewResult,
  type ReconcileWithdrawalStatementParams,
  type EligibleReinforcementSource,
  type PreviewCategoryReinforcementParams,
  type PreviewCategoryReinforcementResult,
  type ExecuteCategoryReinforcementParams,
} from '../utils/domainSelectors';
import {
  apportionCentsByScope,
  clampDayToMonth,
  doesExpenseMatchBillCompetence,
  mapToCanonicalCategoryKey,
  projectCanonicalExpenseSlices,
  projectInstallmentOccurrencesForCompetence,
  resolveExpenseCompetenceMonth,
  selectCanonicalFixedBillsRegistry,
  toSafeCents,
} from '../utils/occurrenceProjection';
import {
  buildBudgetApplicationCommand,
  computeCompetenceBudgetSnapshot,
  rebalanceBudget,
  selectEffectiveBudgetPlanForCompetence,
  type BuildBudgetApplicationCommandResult,
  type RebalanceResult,
} from '../utils/rebalanceBudgetEngine';

export const CATEGORIES_BASE: Record<CategoryKey, { name: string; emoji: string; description: string; colorHex: string; bgLight: string; borderHex: string }> = {
  moradia: {
    name: 'Moradia',
    emoji: '🏠',
    description: 'Aluguel, condomínio, luz, água, internet e casa',
    colorHex: '#0D9488', // Teal
    bgLight: '#F0FDFA',
    borderHex: '#99F6E4',
  },
  comida: {
    name: 'Comida & Conveniência',
    emoji: '🍽️',
    description: 'Compras estruturais de mercado, alimentação de rotina/plantão e delivery',
    colorHex: '#0284C7', // Sky blue
    bgLight: '#F0F9FF',
    borderHex: '#BAE6FD',
  },
  lazer: {
    name: 'Lazer',
    emoji: '🎮',
    description: 'Cinema, viagens, saídas, videogame e passeios',
    colorHex: '#8B5CF6', // Purple/Violet
    bgLight: '#F5F3FF',
    borderHex: '#DDD6FE',
  },
  protecao: {
    name: 'Proteção',
    emoji: '🛡️',
    description: 'Seguros, saúde, farmácia e imprevistos',
    colorHex: '#E11D48', // Rose
    bgLight: '#FFF1F2',
    borderHex: '#FECDD3',
  },
  profissional: {
    name: 'Profissional',
    emoji: '📚',
    description: 'Cursos, congressos, CRM, plantões e equipamentos',
    colorHex: '#D97706', // Amber
    bgLight: '#FFFBEB',
    borderHex: '#FDE68A',
  },
  transporte: {
    name: 'Transporte & Mobilidade',
    emoji: '🚗',
    description: 'Combustível, IPVA, licenciamento, seguro auto, manutenção, Uber/99, pedágios e estacionamentos',
    colorHex: '#0284C7', // Sky Blue / Ciano
    bgLight: '#F0F9FF',
    borderHex: '#BAE6FD',
  },
};

export const getCategoryInfo = (catKey: string | undefined): CategoryInfo => {
  if (catKey && (catKey in CATEGORIES_BASE)) {
    return {
      key: catKey as CategoryKey,
      ...CATEGORIES_BASE[catKey as CategoryKey],
      isLegacy: false,
    };
  }
  return {
    key: catKey || 'outros',
    name: catKey ? `${catKey.charAt(0).toUpperCase() + catKey.slice(1)} (Revisar)` : 'Outros / A Categorizar',
    emoji: '🏷️',
    description: 'Categoria não mapeada no padrão canônico — recomendada revisão ou reclassificação.',
    colorHex: '#64748B',
    bgLight: '#F8FAFC',
    borderHex: '#CBD5E1',
    isLegacy: true,
  };
};

export const ACCENT_THEMES: Record<
  AccentTheme,
  {
    label: string;
    hex: string;
    hoverHex: string;
    lightHex: string;
    textHex: string;
    borderHex: string;
    darkSurface: string;
    darkText: string;
    darkBorder: string;
    gradientFrom: string;
    gradientTo: string;
  }
> = {
  emerald: {
    label: 'Esmeralda Médico',
    hex: '#059669',
    hoverHex: '#047857',
    lightHex: '#ecfdf5',
    textHex: '#047857',
    borderHex: '#a7f3d0',
    darkSurface: 'rgba(5, 150, 105, 0.16)',
    darkText: '#34d399',
    darkBorder: 'rgba(52, 211, 153, 0.35)',
    gradientFrom: '#065f46',
    gradientTo: '#115e59',
  },
  sapphire: {
    label: 'Azul Safira',
    hex: '#0284c7',
    hoverHex: '#0369a1',
    lightHex: '#f0f9ff',
    textHex: '#0369a1',
    borderHex: '#bae6fd',
    darkSurface: 'rgba(2, 132, 199, 0.16)',
    darkText: '#38bdf8',
    darkBorder: 'rgba(56, 189, 248, 0.35)',
    gradientFrom: '#075985',
    gradientTo: '#1e40af',
  },
  violet: {
    label: 'Roxo Ametista',
    hex: '#9333ea',
    hoverHex: '#7e22ce',
    lightHex: '#faf5ff',
    textHex: '#7e22ce',
    borderHex: '#e9d5ff',
    darkSurface: 'rgba(147, 51, 234, 0.16)',
    darkText: '#c084fc',
    darkBorder: 'rgba(192, 132, 252, 0.35)',
    gradientFrom: '#6b21a8',
    gradientTo: '#4c1d95',
  },
  rose: {
    label: 'Rosa Rubi',
    hex: '#e11d48',
    hoverHex: '#be123c',
    lightHex: '#fff1f2',
    textHex: '#be123c',
    borderHex: '#fecdd3',
    darkSurface: 'rgba(225, 29, 72, 0.16)',
    darkText: '#fb7185',
    darkBorder: 'rgba(251, 113, 133, 0.35)',
    gradientFrom: '#9f1239',
    gradientTo: '#881337',
  },
  amber: {
    label: 'Âmbar Ouro',
    hex: '#d97706',
    hoverHex: '#b45309',
    lightHex: '#fffbeb',
    textHex: '#b45309',
    borderHex: '#fde68a',
    darkSurface: 'rgba(217, 119, 6, 0.16)',
    darkText: '#fbbf24',
    darkBorder: 'rgba(251, 191, 36, 0.35)',
    gradientFrom: '#92400e',
    gradientTo: '#78350f',
  },
  slate: {
    label: 'Grafite Elegante',
    hex: '#475569',
    hoverHex: '#334155',
    lightHex: '#f1f5f9',
    textHex: '#1e293b',
    borderHex: '#cbd5e1',
    darkSurface: 'rgba(71, 85, 105, 0.22)',
    darkText: '#94a3b8',
    darkBorder: 'rgba(148, 163, 184, 0.35)',
    gradientFrom: '#334155',
    gradientTo: '#0f172a',
  },
};

const STORAGE_KEY = 'junto_app_financeiro_state_v5';
const cacheKey = (uid?: string) => STORAGE_KEY + ':' + (uid || 'local');
type CoupleSession = { couple: CoupleAccountData; profile: UserAuthProfile };

const INITIAL_STATE: AppState = {
  profile: {
    partner1Name: 'Você',
    partner1Specialty: '',
    partner2Name: 'Aguardando Par...',
    partner2Specialty: '',
    city: 'Brasil',
    partner1Income: 0,
    partner2Income: 0,
    emergencyReserveMonthsTarget: 6,
    expectedYieldAnnual: 6.5,
    streakMonths: 0,
    themeMode: 'light',
    accentTheme: 'emerald',
    coupleTheme: 'emerald',
    partner1Theme: 'sapphire',
    partner2Theme: 'rose',
    investmentsPercentage: 20,
  },
  categoryPercentages: {
    moradia: 30,
    transporte: 10,
    comida: 15,
    lazer: 15,
    protecao: 10,
    profissional: 10,
  },
  isCustomizedPercentages: false,
  lastAcknowledgedTierKey: 'tracao',
  categoryFloors: {
    moradia: 0,
    transporte: 0,
    comida: 0,
    lazer: 0,
    protecao: 0,
    profissional: 0,
    investimentos: 0,
  },
  categoryLocks: {
    moradia: false,
    transporte: false,
    comida: false,
    lazer: false,
    protecao: false,
    profissional: false,
    investimentos: false,
  },
  monthlyBudgetPlans: {},
  currentMonth: new Date().toISOString().slice(0, 7),
  expenses: [],
  incomes: [],
  installments: [],
  piggyBanks: [],
  linkedAccounts: [],
  pluggyAccounts: [],
  keywordRules: DEFAULT_KEYWORD_RULES,
  detectedSubscriptions: [],
  incomeSourceRules: [],
  pendingConfirmations: [],
  alertRules: [
    { id: 'rule-1', title: 'Avisar quando categoria atingir 80% do teto', type: 'category_limit', enabled: true },
    { id: 'rule-2', title: 'Avisar compras individuais acima de R$ 1.000', type: 'amount_threshold', thresholdAmount: 1000, enabled: true },
    { id: 'rule-3', title: 'Avisar se parcelas de consumo passarem de 20% da renda', type: 'parcel_limit', enabled: true },
  ],
  notifications: [],
  protectionCurrentAmount: 0,
  protectionTotalInvested: 0,
  protectionYieldAccumulated: 0,
  isProtectionComplete: false,
  freedomTotalInvested: 0,
  freedomYieldAccumulated: 0,
  surplusTransfers: [],
  dismissedSurplusMonths: [],
  monthlyDepositGuides: {},
  completedMonthDeposits: {},
  pushSettings: DEFAULT_PUSH_SETTINGS,
  medicalShifts: [],
  medicalShiftPresets: DEFAULT_SHIFT_PRESETS,
  hospitalMappingRules: [],
  appMode: 'casal',
  collegeModeData: {
    active: false,
    courseName: 'Medicina',
    currentSemester: 1,
    totalSemesters: 12,
    monthlyStipend: 0,
    totalInvestedInCollege: 0,
    studentName: 'Estudante',
  },
  strategicIntents: [],
  financialOperations: [],
  cashBalanceAnchors: [],
};

export interface FinanceContextType {
  state: AppState;
  categories: Record<CategoryKey, CategoryInfo>;
  categoriesSpending: Record<
    CategoryKey,
    {
      spent: number;
      budget: number;
      baseBudget: number;
      basePct: number;
      reinforcementAmount: number;
      reallocationNetAmount: number;
      hasTemporaryReinforcement: boolean;
      reinforcementSources: ReinforcementProvenanceRef[];
      remaining: number;
      percentageUsed: number;
      isOver: boolean;
    }
  >;
  totalIncome: number;
  totalSpent: number;
  totalSpentThisMonth: number;
  remainingToSpendThisMonth: number;
  isOverBudget: boolean;
  totalBudget: number;
  freeFlowingAmount: number;
  totalSavedInPiggyBanks: number;
  totalMonthlyPiggyDeposits: number;
  blownCategories: CategoryKey[];
  highestBlownCategory: { key: CategoryKey; name: string; overAmount: number } | null;
  unreadNotificationsCount: number;
  activeInstallments: InstallmentPurchase[];
  totalActiveInstallmentsAmountMonth: number;
  nextMonthCommittedInstallmentsAmount: number;
  installmentCommitmentPercentage: number;
  installmentLimitPercentage: number;
  isInstallmentCommitmentHigh: boolean;
  toggleInitialHomePhase: () => void;
  justFinishedInstallment: InstallmentPurchase | null;
  historicalTrends: MonthTrendRecord[];
  reconciledBudgetMatrix: ReconciledBudgetMatrixResult;
  
  // Actions
  addExpense: (expense: Omit<ExpenseItem, 'id'>) => void;
  updateExpense: (id: string, expense: Partial<ExpenseItem>) => void;
  editExpense: (expenseOrId: string | ExpenseItem, expense?: Partial<ExpenseItem>) => void;
  deleteExpense: (id: string) => void;
  addIncome: (income: (Omit<IncomeItem, 'id'> & { id?: string }) | IncomeItem) => IncomeItem;
  registerIncomeWithReconciliation: (
    incomeData: (Omit<IncomeItem, 'id'> & { id?: string }) | IncomeItem,
    shiftId?: string,
    reconcileAmount?: number,
    rememberHospitalRule?: boolean
  ) => { income: IncomeItem; shiftReconciled?: boolean };
  deleteIncome: (id: string, forceUnlink?: boolean) => void;
  addInstallment: (
    installment: Omit<InstallmentPurchase, 'id' | 'paidInstallmentsCount' | 'active'> & {
      paidInstallmentsCount?: number;
    }
  ) => InstallmentPurchase;
  recordInstallmentPayment: (id: string, targetNumberOrId?: string | number) => void;
  markInstallmentPaidStep: (id: string, targetNumberOrId?: string | number) => void;
  reverseInstallmentPayment: (installmentId: string, occurrenceNumberOrId: string | number) => void;
  previewAdvanceInstallment: (installmentId: string, count: number, discountR$?: number) => ReturnType<typeof previewAdvanceImpact> | null;
  deleteInstallment: (id: string) => void;
  dismissCompletedInstallmentNotification: (id: string) => void;
  addPiggyBank: (piggy: (Omit<SavingsPiggyBank, 'id'> & { id?: string }) | SavingsPiggyBank) => SavingsPiggyBank;
  updatePiggyBank: (id: string, updates: PiggyBankUpdatePayload) => void;
  archivePiggyBank: (id: string, archive?: boolean) => void;
  deletePiggyBank: (id: string, force?: boolean) => void;
  removePiggyBank: (id: string, force?: boolean) => void;
  depositPiggyBank: (
    id: string,
    amount: number,
    contributor?: 'partner1' | 'partner2' | 'both',
    note?: string,
    options?: { operationId?: string; completedGoalContributionConfirmed?: boolean; date?: string }
  ) => FinancialCommandResult;
  depositToPiggyBank: (
    id: string,
    amount: number,
    contributor?: 'partner1' | 'partner2' | 'both',
    note?: string,
    options?: { operationId?: string; completedGoalContributionConfirmed?: boolean; date?: string }
  ) => FinancialCommandResult;
  withdrawPiggyBank: (
    id: string,
    amount: number,
    options?: {
      operationId?: string;
      date?: string;
      note?: string;
      withdrawalChannel?: 'virtual_reallocation' | 'asset_redemption';
      executionMode?: 'planned' | 'pending_settlement' | 'occurred_manual' | 'reconciled';
      grossAmountR$?: number;
      netAmountR$?: number;
      destinationAccountId?: string;
      settlementDate?: string;
      partitions?: WithdrawalPurposePartition[];
      overrideInsufficientPlanning?: boolean;
    }
  ) => FinancialCommandResult;
  withdrawFromPiggyBank: (
    id: string,
    amount: number,
    options?: {
      operationId?: string;
      date?: string;
      note?: string;
      withdrawalChannel?: 'virtual_reallocation' | 'asset_redemption';
      executionMode?: 'planned' | 'pending_settlement' | 'occurred_manual' | 'reconciled';
      grossAmountR$?: number;
      netAmountR$?: number;
      destinationAccountId?: string;
      settlementDate?: string;
      partitions?: WithdrawalPurposePartition[];
      overrideInsufficientPlanning?: boolean;
    }
  ) => FinancialCommandResult;
  setCurrentMonth: (month: string) => void;
  syncBankAccounts: () => Promise<void>;
  triggerBankSync: () => Promise<void>;
  isSyncingBanks: boolean;
  markNotificationAsRead: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  addNotification: (notif: Omit<AppNotification, 'id' | 'timestamp' | 'isRead'>) => void;
  updateAlertRule: (ruleOrId: string | SpendingAlertRule, updates?: Partial<SpendingAlertRule>) => void;
  clearAllNotifications: () => void;

  // Meus Investimentos 3-Block System
  autoCalculatedProtectionTarget: number;
  monthlyFixedExpensesAvg: number;
  toggleProtectionComplete: () => void;
  setProtectionComplete: (complete: boolean) => void;
  depositToProtection: (amount: number, options?: { operationId?: string; note?: string; date?: string }) => FinancialCommandResult;
  withdrawFromProtection: (amount: number, options?: { operationId?: string; note?: string; date?: string }) => FinancialCommandResult;
  toggleGoalComplete: (id: string) => void;
  depositToGoal: (
    id: string,
    amount: number,
    options?: { operationId?: string; completedGoalContributionConfirmed?: boolean; date?: string; note?: string }
  ) => FinancialCommandResult;
  withdrawFromGoal: (
    id: string,
    amount: number,
    options?: {
      operationId?: string;
      date?: string;
      note?: string;
      withdrawalChannel?: 'virtual_reallocation' | 'asset_redemption';
      executionMode?: 'planned' | 'pending_settlement' | 'occurred_manual' | 'reconciled';
      grossAmountR$?: number;
      netAmountR$?: number;
      destinationAccountId?: string;
      settlementDate?: string;
      partitions?: WithdrawalPurposePartition[];
      overrideInsufficientPlanning?: boolean;
    }
  ) => FinancialCommandResult;
  depositToFreedom: (amount: number, options?: { operationId?: string; note?: string; date?: string }) => FinancialCommandResult;
  withdrawFromFreedom: (amount: number, options?: { operationId?: string; note?: string; date?: string }) => FinancialCommandResult;
  updateProtectionBankBalance: (totalInvested: number, currentBankAmount: number) => void;
  updateFreedomBankBalance: (totalInvested: number, currentBankAmount: number) => void;
  updateGoalBankBalance: (id: string, totalInvested: number, currentBankAmount: number) => void;
  transferBetweenBlocks: (
    params: Omit<BlockTransferCommandParams, 'authoredByUid' | 'scope' | 'reserveFloorR$'>
  ) => FinancialCommandResult;
  recordInitialPosition: (
    params: Omit<InitialPositionCommandParams, 'authoredByUid' | 'scope' | 'reserveFloorR$'>
  ) => FinancialCommandResult;
  adjustPatrimonialValuation: (
    params: Omit<ValuationAdjustmentCommandParams, 'authoredByUid' | 'scope' | 'reserveFloorR$'>
  ) => FinancialCommandResult;
  reverseFinancialOperation: (operationId: string, reason?: string) => FinancialCommandResult;
  verifiableCashSummary: VerifiableCashSummary;
  setCashBalanceAnchor: (input: {
    accountId: string;
    status: 'known' | 'unknown';
    confirmedBalanceR$?: number;
    cutoffDate?: string;
    reason?: string;
  }) => void;
  linkCanonicalAccount: (accountId: string, canonicalAccountId: string) => void;
  previewWithdrawal: (params: GoalWithdrawalCommandParams) => GoalWithdrawalPreviewResult;
  executeWithdrawal: (
    params: Omit<GoalWithdrawalCommandParams, 'authoredByUid' | 'scope' | 'reserveFloorR$'>
  ) => FinancialCommandResult;
  reconcileBankTransactionWithOperation: (
    bankTransactionId: string,
    operationId: string,
    options?: Omit<ReconcileWithdrawalStatementParams, 'bankTransactionId' | 'operationId' | 'reconciledByUid'>
  ) => FinancialCommandResult;
  confirmInternalTransferPair: (debitTxId: string, creditTxId: string, note?: string) => FinancialCommandResult;
  eligibleReinforcementSources: EligibleReinforcementSource[];
  reinforcementSummary: CategoryReinforcementSummary;
  previewCategoryReinforcementAction: (
    params: PreviewCategoryReinforcementParams
  ) => PreviewCategoryReinforcementResult;
  reinforceCategoryFromSource: (
    params: Omit<ExecuteCategoryReinforcementParams, 'authorizedBy' | 'authoredByUid'>
  ) => FinancialCommandResult;

  // Modo Faculdade Actions
  setAppMode: (mode: 'casal' | 'faculdade') => void;
  updateCollegeData: (data: Partial<import('../types/finance').CollegeModeData>) => void;
  advanceCollegeSemester: () => void;
  depositCollegeInvestment: (amount: number) => void;
  migrateCollegeToProfessional: (newMonthlyIncome: number) => void;
  
  updateProfile: (profile: Partial<CoupleProfile>) => void;
  patchCoupleProfile: (
    patch: Partial<CoupleProfile>
  ) => ProfilePatchValidationResult & { changedKeys: (keyof CoupleProfile)[]; authoredByUid?: string };
  headerSaveError: string | null;
  updateCategoryPercentages: (percentages: Record<CategoryKey, number>) => void;
  updateCategoryFloors: (floors: Record<string, number>) => void;
  categoryLocks: Record<DestinationKey, boolean>;
  monthlyBudgetPlans: Record<string, BudgetPlanContract>;
  activeCompetenceBudgetPlan?: BudgetPlanContract;
  updateCategoryLocks: (locks: Partial<Record<DestinationKey, boolean>>) => void;
  applyBudgetPlanContract: (plan: BudgetPlanContract) => BuildBudgetApplicationCommandResult;
  applyBudgetRebalanceProposal: (
    proposal: RebalanceResult,
    options?: {
      expectedSignature?: string;
      expectedPlanRevision?: number;
      overwriteExistingFutureApprovedPlans?: boolean;
      futureMonthsHorizon?: number;
    }
  ) => BuildBudgetApplicationCommandResult;
  appearanceSyncStatus: AppearanceSyncStatus;
  retryAppearanceSync: () => void;
  saveCurrentAppearance: () => void;
  changeAppearance: (change: PreferencePatch | ((preferences: AccountPreferences) => PreferencePatch)) => void;
  activeThemePreset: ThemePresetId;
  partnerAColor: string;
  partnerBColor: string;
  motionPreference: MotionPreference;
  setThemePreset: (preset: ThemePresetId) => void;
  setPartnerColors: (partnerAColor: string, partnerBColor: string) => void;
  swapPartnerColors: () => void;
  setMotionPreference: (motion: MotionPreference) => void;
  toggleThemeMode: () => void;
  setAccentTheme: (theme: AccentTheme) => void;
  setModeTheme: (mode: 'couple' | 'partner1' | 'partner2', theme: AccentTheme) => void;
  resetToSampleData: () => void;
  clearAllData: () => Promise<void> | void;
  purgeAllHouseholdAndUserData: () => Promise<void>;
  clearExpenses: () => void;
  clearInstallments: () => void;
  clearPiggyBanks: () => void;
  clearIncomes: () => void;
  triggerCelebration: () => void;
  
  // Partner Split & Individual/Joint Spending
  partner1ShareSpent: number;
  partner2ShareSpent: number;
  jointExpensesTotal: number;
  partner1SoleExpensesTotal: number;
  partner2SoleExpensesTotal: number;
  monthlySpendingTotals: {
    totalEconomicSpent: number;
    budgetConsumedSpent: number;
    cashOutflowSpent: number;
  };
  getExpenseSplit: (
    amount: number,
    paidBy: PaidBy
  ) => {
    partner1Amount: number;
    partner2Amount: number;
    partner1Pct: number;
    partner2Pct: number;
    label: string;
    isSplit: boolean;
  };

  currentAccent: (typeof ACCENT_THEMES)[AccentTheme];
  activeModeThemeKey: AccentTheme;
  isDarkMode: boolean;

  // View Mode & Executive Lens: Nós (Casal) vs Meu Espaço (Individual)
  viewLens: ViewLens;
  setViewLens: (lens: ViewLens) => void;
  individualCycleSummary: IndividualCycleSummary;
  viewMode: 'couple' | 'partner1' | 'partner2';
  setViewMode: (mode: 'couple' | 'partner1' | 'partner2') => void;
  displayedIncome: number;
  displayedExpenses: ExpenseItem[];
  displayedTotalSpent: number;
  displayedRemaining: number;

  updateCoupleHub: (updates: Pick<Partial<AppState>, 'coupleGoals' | 'coupleWishlist' | 'coupleFixedBills' | 'dreamSimulations' | 'strategicIntents' | 'expenses' | 'piggyBanks'>) => void;
  payFixedBill: (billId: string, monthKey?: string, options?: { actualAmount?: number; actualDate?: string; paymentMethod?: string; paidBy?: PaidBy }) => void;
  unpayFixedBill: (billId: string, monthKey?: string) => void;
  addFixedBill: (bill: Omit<FixedBillAlert, 'id'>) => FixedBillAlert;
  updateFixedBill: (id: string, updates: Partial<FixedBillAlert>) => void;
  deleteFixedBill: (id: string) => void;
  addWishlistItem: (item: Omit<CoupleWishlistItem, 'id' | 'status' | 'createdAt'>) => CoupleWishlistItem;
  updateWishlistItem: (id: string, updates: Partial<CoupleWishlistItem>) => void;
  deleteWishlistItem: (id: string) => void;
  convertWishlistToGoal: (wishlistId: string) => void;
  addDreamSimulation: (dream: Omit<DreamSimulation, 'id' | 'createdAt'>) => DreamSimulation;
  updateDreamSimulation: (id: string, updates: Partial<DreamSimulation>) => void;
  deleteDreamSimulation: (id: string) => void;
  convertDreamToGoal: (dreamId: string) => { goalId: string; piggy: SavingsPiggyBank };
  // TODO(Etapa 4): Migrar UI para v2.3 (setGoalCoupleAgreement removido)
  recordWeeklyCheckIn: (date?: string) => void;

  // Meu Pluggy & Open Finance
  pluggyAccounts: PluggyBankConnection[];
  keywordRules: CategoryKeywordRule[];
  detectedSubscriptions: DetectedSubscription[];
  incomeSourceRules: IncomeSourceRule[];
  pendingConfirmations: PendingIncomeConfirmation[];
  activeLifeTier: LifeTierInfo;
  tierProgress: ReturnType<typeof calculateTierProgress>;
  bonusShiftCalculation: ReturnType<typeof calculateBonusShift50_50>;
  dynamicIncomeAnalysis: ReturnType<typeof calculateDynamicCombinedNetIncome>;
  declaredProfileIncome: number;
  confirmPendingIncome: (confirmationId: string, classification: IncomeSourceClassification, customTaxRate?: number, rememberRule?: boolean) => void;
  dismissPendingIncome: (confirmationId: string) => void;
  addIncomeSourceRule: (rule: Omit<IncomeSourceRule, 'id' | 'createdAt'>) => void;
  removeIncomeSourceRule: (id: string) => void;
  updateFiscalProfile: (partner: 'partner1' | 'partner2', fiscal: Partial<FiscalProfile>) => void;
  simulateNewDepositConfirmation: (amount?: number, sourceName?: string) => void;
  updatePluggyAccount: (id: string, updates: Partial<PluggyBankConnection>) => void;
  addPluggyAccount: (account: Omit<PluggyBankConnection, 'id'>) => void;
  removePluggyAccount: (id: string) => void;
  syncPluggyData: () => Promise<void>;
  importStatement: (items: BankImportedTransaction[]) => void;
  reviewBankTransaction: (id: string, classification: 'expense' | 'income' | 'internal_transfer', category?: CategoryKey) => void;
  updateKeywordRules: (rules: CategoryKeywordRule[]) => void;
  addKeywordRule: (rule: Omit<CategoryKeywordRule, 'id'>) => void;
  removeKeywordRule: (id: string) => void;
  autoCategorizeDescription: (description: string) => { category: CategoryKey; subcategory?: string; matchedKeyword?: string };
  dismissSubscription: (id: string) => void;
  confirmSubscriptionAsExpense: (id: string) => void;
  addSubscription: (sub: Omit<DetectedSubscription, 'id'>) => void;
  removeSubscription: (id: string) => void;

  // Faixas de Renda & Personalização Manual de Porcentagens
  isCustomizedPercentages: boolean;
  customizedCategoriesMap: Record<string, { recommendedPct: number; currentPct: number; isCustom: boolean }>;
  restoreTierDefaultPercentages: (tierKey?: LifeTierKey) => void;
  applyNewTierDefaults: () => void;
  keepCustomPercentagesOnTierChange: () => void;
  pendingTierChangePrompt: { oldTierKey: LifeTierKey; oldTier: LifeTierInfo; newTier: LifeTierInfo } | null;
  dismissTierChangePrompt: () => void;

  // Direcionamento Seletivo de Sobras Orçamentárias
  surplusTransfers: SurplusTransferRecord[];
  allocateCategorySurplus: (
    sourceCategory: CategoryKey,
    amount: number,
    targetType: 'protection' | 'goal' | 'freedom',
    targetGoalId?: string,
    targetGoalName?: string,
    note?: string
  ) => void;
  reallocateCategoryBudget: (fromCategory: CategoryKey, toCategory: CategoryKey, amount: number, note?: string) => void;
  coverExpenseDeficitWithShift: (shiftId: string, categoryKey: CategoryKey, amount: number) => void;
  distributeSurplusPercentages: (
    allocations: {
      targetType: 'goal' | 'protection' | 'freedom' | 'leisure';
      targetGoalId?: string;
      targetGoalName?: string;
      percentage: number;
      amount: number;
    }[],
    sourceCategory?: CategoryKey
  ) => void;
  dismissMonthSurplusNotification: (monthKey: string) => void;
  triggerMonthSurplusNotificationManually: () => void;

  // Guia Didático de Aportes Manuais & Confirmação Visual
  monthlyDepositGuides: Record<string, MonthlyDepositGuide>;
  completedMonthDeposits: Record<string, MonthDepositCompletionRecord>;
  investmentCeiling: {
    programmedBase: number;
    eligibleSurplus: number;
    suggestedCeiling: number;
    shieldedFixedEssential: number;
    investmentsPercentage: number;
  };
  getMonthlyDepositGuide: (monthKey?: string, customStrategy?: '100_percent_reserve' | 'split_freedom') => MonthlyDepositGuide;
  updateDepositGuideStrategy: (monthKey: string, strategy: '100_percent_reserve' | 'split_freedom') => void;
  approveMonthlyDepositGuide: (monthKey: string, customItems?: MonthlyDepositItem[]) => void;
  adjustMonthlyDepositItem: (monthKey: string, itemId: string, newAmount: number) => void;
  executeMonthlyDeposit: (
    monthKey: string,
    options?: Omit<ExecuteMonthlyDepositParams, 'monthKey'>
  ) => FinancialCommandResult;
  executeMonthlyDepositItem: (
    monthKey: string,
    itemId: string,
    extraAmountR$?: number,
    options?: Omit<ExecuteMonthlyDepositItemParams, 'monthKey' | 'itemId' | 'extraAmountR$'>
  ) => FinancialCommandResult;
  resetMonthlyDeposit: (monthKey: string) => FinancialCommandResult;

  // Notificações Push & Alertas Estratégicos
  pushSettings: PushNotificationSettings;
  updatePushSettings: (updates: Partial<PushNotificationSettings>) => void;

  // Gestão de Plantões Médicos & Escalas
  medicalShifts: MedicalShift[];
  medicalShiftPresets: MedicalShiftPreset[];
  hospitalMappingRules: HospitalIncomeMappingRule[];
  addMedicalShift: (shift: (Omit<MedicalShift, 'id'> & { id?: string }) | MedicalShift) => MedicalShift;
  updateMedicalShift: (id: string, updates: Partial<MedicalShift>) => void;
  deleteMedicalShift: (id: string) => void;
  reconcileShiftWithIncome: (shiftId: string, incomeId: string, rememberHospitalRule?: boolean, amount?: number) => void;
  undoShiftReconciliation: (shiftId: string) => void;
  markShiftAsReceivedDirectly: (shiftId: string, actualDate?: string, createIncomeRecord?: boolean) => void;
  addShiftPreset: (preset: Omit<MedicalShiftPreset, 'id'>) => void;
  deleteShiftPreset: (id: string) => void;
  addHospitalMappingRule: (rule: Omit<HospitalIncomeMappingRule, 'id' | 'createdAt'>) => void;
  removeHospitalMappingRule: (id: string) => void;
  householdConfig: HouseholdConfig;
  v23MedicalShifts: MedicalShiftRecord[];
  v23ExistingHashes: string[];
  confirmCsvTriage: (params: {
    staged: StagedCsvTransaction;
    destination: TriageDestination;
    bucket?: TransactionBucket;
    sharedCategory?: string;
    reconcileShiftId?: string;
  }) => Promise<ConfirmStagedTransactionResult>;

  // v2.3 Protocolos B.0-B.4 + C.1 (Cascata 60/30/10, Mesada Híbrida, Escudo & Duplo Ledger)
  activeCycleId: string;
  activeWave: 1 | 2;
  v23Preferences: V23WorkspacePreferences;
  budgetCyclesMap: Record<string, BudgetCycle>;
  activeBudgetCycle: BudgetCycle;
  v23Transactions: HouseholdTransaction[];
  v23SharedAllowanceExpenses: SharedAllowanceExpense[];
  myAllowanceExpenses: AllowanceExpense[];
  myAllowanceWallet: AllowanceWallet;
  v23InstallmentPlans: InstallmentPlan[];
  v23Goals: Goal[];
  v23GoalContributions: GoalContribution[];
  waterfallResult: WaterfallEvaluationResult;
  shieldMetrics: ShieldMetricsResult;
  investmentRouting: RouteInvestmentsResult;
  bucketBreakdown: Record<TransactionBucket, number>;
  dualLedgerHistory6M: V23DualLedgerHistoryPoint[];
  // v2.4 (D.1 / D.5) — Tributação Médica 2026, Cofre da Receita & Confiabilidade Hospitalar
  partnerCareerProfiles: Record<string, PartnerCareerProfile>;
  taxVaultLockedTotal: number;
  taxGuidePayments: TaxGuidePaymentRecord[];
  taxReserveSummary: TaxReserveSummary;
  hospitalReliabilityMap: Record<string, HospitalReliabilityMetrics>;
  overdueShiftsCount: number;
  resolvePartnerDefaultTaxProfile: (
    doctorUid: string,
    partnerRoleHint?: 'partner1' | 'partner2'
  ) => MemberTaxProfile | undefined;
  previewShiftNetCalculation: (params: {
    grossAmount: number;
    doctorUid?: string;
    partnerRole?: 'partner1' | 'partner2';
    hospitalId?: string;
    institution?: string;
    shiftDate?: string;
    taxProfileOverride?: MemberTaxProfile;
  }) => ShiftTaxBreakdown;
  anticipateOrReconcileShift: (params: {
    shiftId: string;
    paidDate?: string;
    actualPaidGross?: number;
    actualNetReceived?: number;
    disputeReason?: string;
  }) => Promise<void>;
  markShiftGlosa: (params: {
    shiftId: string;
    actualPaidGross: number;
    paidDate?: string;
    disputeReason: string;
  }) => Promise<void>;
  markShiftDefaultedAction: (params: {
    shiftId: string;
    reason?: string;
    defaultedAt?: string;
  }) => Promise<void>;
  settleTaxGuide: (params: {
    guideType: TaxGuideType;
    amount: number;
    competenceCycleId?: string;
    paidAt?: string;
    notes?: string;
  }) => Promise<TaxGuidePaymentRecord>;
  saveHouseholdConfig: (
    patch: Partial<HouseholdConfig>,
    prefPatch?: Partial<V23WorkspacePreferences>
  ) => Promise<void>;
  updateV23Preferences: (patch: Partial<V23WorkspacePreferences>) => void;
  simulateInstallment: (params: {
    purchaseAmount: number;
    installmentsCount: number;
    scope?: 'house' | 'solo_allowance';
  }) => InstallmentSimulationResult;
  addCascadeTransaction: (params: {
    destination: V23CascadeDestination;
    title: string;
    amount: number;
    date: string;
    bucket?: TransactionBucket;
    sharedCategory?: string;
    installmentsCount?: number;
    paymentMethod?: 'pix' | 'debit' | 'credit' | 'cash';
    cardId?: string;
    archetype?: ExpenseArchetype;
    eventDate?: string | null;
    isInternationalEvent?: boolean;
    cashPriceForArbitrage?: number | null;
    isRecurringSubscription?: boolean;
    splitRatio?: PartnerSplitRatio | null;
  }) => Promise<void>;
  deleteV23Transaction: (txId: string) => Promise<void>;
  reclassifyTransactionBucket: (txId: string, newBucket: TransactionBucket) => Promise<void>;
  sendAllowanceBoost: (amount: number) => Promise<void>;
  sweepAllowanceToGoals: (goalId: string, amount: number) => Promise<void>;
  toggleAllowanceWave: (targetWave?: 1 | 2) => Promise<1 | 2>;
  closeCycleAndRouteSurplus: (routing: SurplusRouting) => Promise<void>;
  createV23Goal: (goal: Omit<Goal, 'id'> & { id?: string }) => Promise<Goal>;
  updateV23Goal: (goalId: string, patch: Partial<Omit<Goal, 'id'>>) => Promise<void>;
  deleteV23Goal: (goalId: string) => Promise<void>;
  contributeToV23Goal: (
    goalId: string,
    amount: number,
    source?: GoalContribution['source']
  ) => Promise<void>;
  updateV23GoalContribution: (
    contribId: string,
    patch: Partial<Pick<GoalContribution, 'goalId' | 'amount' | 'source' | 'date' | 'note'>>
  ) => Promise<void>;
  deleteV23GoalContribution: (contribId: string) => Promise<void>;
  updateGoalContribution: (
    contribId: string,
    patch: Partial<Pick<GoalContribution, 'goalId' | 'amount' | 'source' | 'date' | 'note'>>
  ) => Promise<void>;
  deleteGoalContribution: (contribId: string) => Promise<void>;
  withdrawFromV23Goal: (
    goalId: string,
    amount: number,
    options?: { allowBelowShieldFloor?: boolean }
  ) => Promise<void>;
  // v2.4 (Etapa 7 & Etapa 8) — Motor Trifásico de Investimentos nos 3 Pilares & Pote Único
  v23PillarGoals: Goal[];
  investmentPolicy: InvestmentAllocationPolicy;
  shieldRecoveryMode: boolean;
  shieldHealth: ShieldHealthResult;
  smartMonthlyRouting: SmartMonthlyRoutingResult;
  unifiedPotSummary: UnifiedInvestmentPotSummary;
  goalRedemptions: GoalRedemption[];
  pillarTransfers: InternalPillarTransfer[];
  updateInvestmentPolicy: (
    patch: Partial<InvestmentAllocationPolicy>,
    options?: { shieldRecoveryMode?: boolean }
  ) => Promise<void>;
  activateTemporaryFocus: (goalId: string, ratio?: number, reason?: string) => Promise<void>;
  clearTemporaryFocus: () => Promise<void>;
  executeSmartMonthlyRouting: (
    amount?: number,
    source?: GoalContribution['source']
  ) => Promise<SmartMonthlyRoutingResult>;
  updateGoalMarketBalance: (
    goalId: string,
    newMarketBalance: number,
    date?: string
  ) => Promise<MarkToMarketResult>;
  updateUnifiedPotMarketBalance: (
    newTotalMarketBalance: number,
    date?: string
  ) => Promise<UnifiedPotMarkToMarketResult>;
  redeemFromGoal: (params: {
    goalId: string;
    amount: number;
    reason: string;
    destination?: GoalRedemption['destination'];
    confirmedEmergency?: boolean;
  }) => Promise<ExecuteGoalRedemptionResult>;
  transferBetweenPillars: (params: {
    fromGoalId: string;
    toGoalId: string;
    amount: number;
    reason?: string;
    confirmedBelowFloor?: boolean;
  }) => Promise<ExecuteInternalPillarTransferResult>;
  // v2.4 (Etapa 9 — Protocolo X: 3 Potes Reais, ETA Multifásico, IOF, Windfall & Bússola Riqueza)
  threePotsSummary: ThreePotsSummary;
  investmentTimelineETA: InvestmentTimelineETA;
  wealthCompass: WealthCpfRebalanceCompass;
  rollingEssentialCost: number;
  updatePotMarketBalance: (
    potType: GoalPillar,
    newMarketBalance: number,
    date?: string
  ) => Promise<PotMarkToMarketResult>;
  previewWithdrawalIOF: (potType: GoalPillar, amount: number) => IOFWithdrawalGuardResult;
  getWindfallOptions: (amount: number) => WindfallRoutingOption[];
  executeWindfallRouting: (option: WindfallRoutingOption) => Promise<void>;
  // v2.5 (Etapa 15 — Protocolo Y v4: Cofre de Fatura 1x & Compras Programadas Pote 2A)
  billReserveVault: BillReserveVaultEntry[];
  billReserveVaultBalance: number;
  programmedPurchases: ProgrammedPurchaseEnvelope[];
  programmedPurchaseLockedBalance: number;
  creditDebitSummary: CreditDebitSummary;
  settleBillReserveEntry: (entryId: string, settledAt?: string) => Promise<void>;
  settleBillReserveGroup: (cardId: string, dueDate: string, settledAt?: string) => Promise<void>;
  createProgrammedPurchase: (
    input: Omit<
      ProgrammedPurchaseEnvelope,
      'id' | 'createdAt' | 'currentAmount' | 'monthlyRequiredContribution' | 'status'
    > & {
      currentAmount?: number;
      monthlyRequiredContribution?: number;
    }
  ) => Promise<ProgrammedPurchaseEnvelope>;
  fundProgrammedPurchase: (
    envelopeId: string,
    amount: number,
    source: 'free_cash' | 'pot2_free'
  ) => Promise<void>;
  completeProgrammedPurchasePix: (envelopeId: string) => Promise<void>;
  cancelProgrammedPurchase: (envelopeId: string) => Promise<void>;
  // v2.5 (Etapa 18 — Protocolo D.2 Custos da Carreira 1/12 & D.5 Co-Assinatura Bilateral)
  careerCosts: MedicalCareerCostItem[];
  allCareerCosts: MedicalCareerCostItem[];
  careerCostSummary: MedicalCareerCostSummary;
  addCareerCost: (
    cost: Omit<MedicalCareerCostItem, 'id' | 'monthlyEquivalent'> & {
      id?: string;
      monthlyEquivalent?: number;
    }
  ) => Promise<MedicalCareerCostItem>;
  updateCareerCost: (
    costId: string,
    patch: Partial<Omit<MedicalCareerCostItem, 'id'>>
  ) => Promise<void>;
  deleteCareerCost: (costId: string) => Promise<void>;
  toggleCareerCostActive: (costId: string) => Promise<void>;
  requiresBilateralCoSign: boolean;
  ruleProposals: SharedRuleProposal[];
  pendingRuleProposals: SharedRuleProposal[];
  incomingProposalsForMe: SharedRuleProposal[];
  outgoingProposalsByMe: SharedRuleProposal[];
  resolvedRuleProposals: SharedRuleProposal[];
  proposeSharedRuleChange: (params: {
    targetRuleKey: GovernedRuleKey | string;
    summary: string;
    proposedValue: Record<string, unknown>;
    previousValue?: Record<string, unknown> | null;
  }) => Promise<ProposeSharedRuleResult>;
  approveRuleProposal: (proposalId: string) => Promise<void>;
  rejectRuleProposal: (proposalId: string) => Promise<void>;
  cancelRuleProposal: (proposalId: string) => Promise<void>;

  // Etapa 19 (D.3): Ritmo Safe-to-Spend & Auto-Balanceamento da Camada 4
  layer4SafeToSpend: Layer4SafeToSpendResult;
  applyLayer4AutoRebalance: () => Promise<WaterfallAutoReallocationSummary | null>;

  // Auth & Cloud Sync & Couple Fusion
  currentUser: User | null;
  userProfile: UserAuthProfile | null;
  coupleAccount: CoupleAccountData | null;
  activeInvite: CoupleInviteRecord | null;
  isCloudSynced: boolean;
  financeSyncStatus: FinanceSyncStatus;
  syncConflict: string | null;
  headerConflicts: RebaseCoupleHeaderResult['conflicts'];
  resolveHeaderConflict: (key: CoupleHeaderSyncKey, choice: 'local' | 'remote') => Promise<boolean>;
  signUpWithEmail: (email: string, password: string, displayName: string, partner1Name: string, partner2Name: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInAsGuest: () => Promise<void>;
  previewCoupleInviteCode: (inviteCode: string) => Promise<CoupleInviteRecord>;
  joinCoupleWithInviteCode: (
    inviteCode: string,
    options?: { taxId?: string }
  ) => Promise<{ migratedCount: number }>;
  generateNewInviteCode: () => Promise<string>;
  unlinkCouple: () => Promise<void>;
  signOutUser: () => Promise<void>;

  // Intelligent Couple Audit & Reconciliation
  detectedDuplicates: DuplicateGroup[];
  resolveDuplicateMerge: (primaryId: string, duplicateIdsToDelete: string[]) => void;
  // TODO(Etapa 4): Migrar UI para v2.3 (Caixa Único — coupleSettlement e acertos removidos)
  predictiveBurnAlerts: PredictiveBurnAlert[];

  // Gestão da Reserva de Emergência & Adiantamento de Parcelas
  emergencyReserveFloorAmount: number;
  emergencyReserveExcessAmount: number;
  reallocateReserveExcess: (
    amount: number,
    targetType: 'goal' | 'freedom',
    targetGoalId?: string,
    targetGoalName?: string,
    options?: { completedGoalContributionConfirmed?: boolean; operationId?: string }
  ) => FinancialCommandResult;
  advanceInstallmentPayment: (payload: import('../types/finance').AdvanceInstallmentPayload) => void;

  // Intenções de Gasto Estratégico & Triagem Omnipresente (Alocação Proativa de Fonte)
  strategicIntents: StrategicSpendingIntent[];
  addStrategicIntent: (intent: Omit<StrategicSpendingIntent, 'id' | 'createdAt' | 'status'>) => void;
  updateStrategicIntent: (id: string, updates: Partial<StrategicSpendingIntent>) => void;
  deleteStrategicIntent: (id: string) => void;
  reconcileExpenseWithIntent: (expenseId: string, intentId: string) => void;
  updateExpenseTriage: (
    expenseId: string,
    triageData: {
      assignedTo?: 'couple' | 'partner1' | 'partner2';
      paymentMethod?: 'pix' | 'debit' | 'credit' | 'cash';
      fundingSource?: FundingSourceType;
      fundingGoalId?: string;
      fundingGoalName?: string;
      isExcludedFromMonthlyBudget?: boolean;
    }
  ) => void;

  // Motor de Insights Preditivos & Inteligência de Abastecimento (Comida)
  foodPacingMetrics: FoodPacingMetrics;
  aiPredictiveInsights: AIPredictiveInsight[];
  applyAISuggestionAction: (
    insightId: string,
    actionType: 'use_reward' | 'send_to_goal' | 'keep_buffer',
    targetGoalId?: string
  ) => void;
  dismissAISuggestion: (insightId: string) => void;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

export const FinanceProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    return auth.currentUser || ({
      uid: 'guest-default-user',
      displayName: 'Você',
      email: 'voce@junto.app',
      isAnonymous: true,
    } as any);
  });
  const [userProfile, setUserProfile] = useState<UserAuthProfile | null>(null);
  const [coupleAccount, setCoupleAccount] = useState<CoupleAccountData | null>(null);
  const [activeInvite, setActiveInvite] = useState<CoupleInviteRecord | null>(null);
  const [isHeaderSaving, setIsHeaderSaving] = useState(false);
  const [isHeaderConfirmed, setIsHeaderConfirmed] = useState(false);
  const [isEntitySaving, setIsEntitySaving] = useState(false);
  const [isEntityConfirmed, setIsEntityConfirmed] = useState(false);
  const [syncConflict, setSyncConflict] = useState<string | null>(null);
  const [headerConflicts, setHeaderConflicts] = useState<RebaseCoupleHeaderResult['conflicts']>({});
  const headerConflictsRef = useRef(headerConflicts);
  headerConflictsRef.current = headerConflicts;
  const [headerSaveError, setHeaderSaveError] = useState<string | null>(null);
  const [saveProgress, setSaveProgress] = useState<{ saved: number; total: number } | null>(null);
  const [isHydratingCloud, setIsHydratingCloud] = useState(Boolean(auth.currentUser));
  const [cloudLoadError, setCloudLoadError] = useState<string | null>(null);
  const [viewMode, setViewModeState] = useState<'couple' | 'partner1' | 'partner2'>('couple');
  const [viewLens, setViewLensState] = useState<ViewLens>(() => {
    try {
      const uid = auth.currentUser?.uid || 'guest';
      const saved = localStorage.getItem(`junto_view_lens:${uid}`);
      return saved === 'individual' ? 'individual' : 'couple';
    } catch {
      return 'couple';
    }
  });

  const financeSyncStatus: FinanceSyncStatus = useMemo(() => {
    if (!currentUser || !coupleAccount?.id || currentUser.isAnonymous) return 'local';
    if (isHydratingCloud) return 'loading';
    if (cloudLoadError || headerSaveError) return 'error';
    if (syncConflict) return 'conflict';
    if (isHeaderSaving || isEntitySaving) {
      if (saveProgress && saveProgress.saved > 0 && saveProgress.saved < saveProgress.total) {
        return 'partial';
      }
      return 'saving';
    }
    if (isHeaderConfirmed && isEntityConfirmed) return 'saved';
    return 'local';
  }, [
    currentUser,
    coupleAccount?.id,
    isHydratingCloud,
    cloudLoadError,
    headerSaveError,
    syncConflict,
    isHeaderSaving,
    isEntitySaving,
    saveProgress,
    isHeaderConfirmed,
    isEntityConfirmed,
  ]);

  const isCloudSynced = financeSyncStatus === 'saved';

  const sessionUid = useRef<string | null>(null);
  const [cacheOwner, setCacheOwner] = useState<string | null>(null);
  const [cacheCoupleId, setCacheCoupleId] = useState<string | null>(null);
  const sessionGeneration = useRef(0);
  const entityBaseline = useRef<EntityState>({});
  const headerBaseline = useRef<CoupleHeaderSnapshot | null>(null);
  const entityReady = useRef(false);
  const inFlightTxCountRef = useRef(0);
  const entityListener = useRef<(() => void) | null>(null);
  const pendingProvisionRef = useRef<Record<string, Promise<CoupleSession>>>({});
  const pendingSignupMetaRef = useRef<ProvisionCoupleNames | null>(null);
  const coupleListener = useRef<(() => void) | null>(null);

  const loadCache = (uid?: string, coupleId?: string): AppState => {
    try {
      const saved = localStorage.getItem(cacheKey(uid));
      if (saved) {
        const envelope = JSON.parse(saved);
        if (envelope.version !== 1 || envelope.coupleId !== (coupleId || null)) return { ...INITIAL_STATE };
        entityBaseline.current = envelope.baseline || {};
        headerBaseline.current = envelope.headerBaseline || null;
        const parsed = envelope.state;
        if (!parsed || typeof parsed !== 'object') return { ...INITIAL_STATE };
        delete parsed.pluggyCredentials;
        if (parsed.monthlyBudgetPlans && typeof parsed.monthlyBudgetPlans === 'object') {
          const upgradedPlans: Record<string, BudgetPlanContract> = {};
          for (const [comp, rawPlan] of Object.entries(parsed.monthlyBudgetPlans)) {
            if (rawPlan && typeof rawPlan === 'object') {
              upgradedPlans[comp] = upgradeBudgetPlanContract({
                ...(rawPlan as Partial<BudgetPlanContract>),
                competence: comp,
              });
            }
          }
          parsed.monthlyBudgetPlans = upgradedPlans;
        }
        return {
          ...INITIAL_STATE,
          ...parsed,
          cashBalanceAnchors: Array.isArray(parsed.cashBalanceAnchors) ? parsed.cashBalanceAnchors : [],
          profile: { ...INITIAL_STATE.profile, ...parsed.profile },
        };
      }
    } catch { console.warn('Não foi possível recuperar o cache desta conta.'); }
    return { ...INITIAL_STATE };
  };

  const [state, setState] = useState<AppState>(() =>
    auth.currentUser ? { ...INITIAL_STATE } : loadCache()
  );
  const stateRef = useRef(state);
  stateRef.current = state;
  const [appearanceSyncStatus, setAppearanceSyncStatus] = useState<AppearanceSyncStatus>('local');
  const appearanceSession = useRef<{ uid: string; sync: ReturnType<typeof createPreferenceSync> } | null>(null);
  const appearanceUid = currentUser && !currentUser.isAnonymous ? currentUser.uid : null;
  // Appearance belongs to the authenticated account, independently of couple membership.
  // Wait for financial cache hydration so it cannot replace the authoritative account preferences.
  useEffect(() => {
    const uid = appearanceUid;
    if (!uid) { setAppearanceSyncStatus('local'); return; }
    if (isHydratingCloud) { setAppearanceSyncStatus('loading'); return; }
    const profile = stateRef.current.profile;
    const scopedAppearance: AccountPreferences = {
      themeMode: profile.themeMode, accentTheme: profile.accentTheme,
      coupleTheme: profile.coupleTheme || DEFAULT_PREFERENCES.coupleTheme,
      partner1Theme: profile.partner1Theme || DEFAULT_PREFERENCES.partner1Theme,
      partner2Theme: profile.partner2Theme || DEFAULT_PREFERENCES.partner2Theme,
      ...(profile.themePreset !== undefined ? { themePreset: profile.themePreset } : {}),
      ...(profile.partnerAColor !== undefined ? { partnerAColor: profile.partnerAColor } : {}),
      ...(profile.partnerBColor !== undefined ? { partnerBColor: profile.partnerBColor } : {}),
      ...(profile.motionPreference !== undefined ? { motionPreference: profile.motionPreference } : {}),
    };
    const sync = createPreferenceSync(uid, firebasePreferenceStore, preferences => {
      if (auth.currentUser?.uid !== uid || auth.currentUser.isAnonymous) return;
      setState(previous => ({ ...previous, profile: { ...previous.profile, ...preferences } }));
    }, setAppearanceSyncStatus, scopedAppearance);
    const session = { uid, sync }; appearanceSession.current = session;
    return () => {
      sync.dispose();
      if (appearanceSession.current === session) appearanceSession.current = null;
    };
  }, [appearanceUid, isHydratingCloud]);
  const changeAppearance = (change: PreferencePatch | ((preferences: AccountPreferences) => PreferencePatch)) => {
    if (currentUser && !currentUser.isAnonymous) {
      if (appearanceSession.current?.uid === currentUser.uid && auth.currentUser?.uid === currentUser.uid)
        appearanceSession.current.sync.change(change);
      return;
    }
    setState(previous => {
      const preferences: AccountPreferences = {
        themeMode: previous.profile.themeMode,
        accentTheme: previous.profile.accentTheme,
        coupleTheme: previous.profile.coupleTheme || DEFAULT_PREFERENCES.coupleTheme,
        partner1Theme: previous.profile.partner1Theme || DEFAULT_PREFERENCES.partner1Theme,
        partner2Theme: previous.profile.partner2Theme || DEFAULT_PREFERENCES.partner2Theme,
        ...(previous.profile.themePreset !== undefined ? { themePreset: previous.profile.themePreset } : {}),
        ...(previous.profile.partnerAColor !== undefined ? { partnerAColor: previous.profile.partnerAColor } : {}),
        ...(previous.profile.partnerBColor !== undefined ? { partnerBColor: previous.profile.partnerBColor } : {}),
        ...(previous.profile.motionPreference !== undefined ? { motionPreference: previous.profile.motionPreference } : {}),
      };
      const patch = typeof change === 'function' ? change(preferences) : change;
      return { ...previous, profile: { ...previous.profile, ...patch } };
    });
  };
  const retryAppearanceSync = () => appearanceSession.current?.sync.retry();
  const saveCurrentAppearance = () => appearanceSession.current?.sync.saveCurrent();

  useEffect(() => {
    // Remove exposed credentials while preserving the old financial backup.
    // That unscoped backup is never automatically assigned to a signed-in UID.
    try {
      const oldKey = 'junto_app_financeiro_state_v4';
      const saved = localStorage.getItem(oldKey);
      if (saved) {
        const legacy = JSON.parse(saved);
        if (Object.prototype.hasOwnProperty.call(legacy, 'pluggyCredentials')) {
          delete legacy.pluggyCredentials;
          localStorage.setItem(oldKey, JSON.stringify(legacy));
        }
      }
    } catch { console.warn('Não foi possível remover as credenciais do cache legado.'); }
  }, []);

  const [isSyncingBanks, setIsSyncingBanks] = useState(false);

  useEffect(() => {
    try {
      if (cacheOwner !== sessionUid.current) return;
      localStorage.setItem(
        cacheKey(cacheOwner || undefined),
        JSON.stringify({
          version: 1,
          coupleId: cacheCoupleId,
          state,
          baseline: entityBaseline.current,
          headerBaseline: headerBaseline.current,
        })
      );
    } catch (e) {
      console.warn('Failed to save to localStorage', e);
    }
  }, [state, cacheOwner, cacheCoupleId]);

  const isRemoteSync = useRef(false);


  // Auth Listener & Realtime Cloud Synchronization
  useEffect(() => {
    let disposed = false;

    const ensureSessionForUser = async (
      user: User,
      names?: ProvisionCoupleNames
    ): Promise<CoupleSession & { created?: boolean }> => {
      const existing = pendingProvisionRef.current[user.uid];
      if (existing) return existing;
      const task = ensureUserAndCoupleClientSide(
        db,
        user,
        names || pendingSignupMetaRef.current || {}
      ).finally(() => {
        delete pendingProvisionRef.current[user.uid];
      });
      pendingProvisionRef.current[user.uid] = task;
      return task;
    };

    const handleAuth = async (user: User | null) => {
      const generation = ++sessionGeneration.current;
      coupleListener.current?.();
      coupleListener.current = null;
      entityListener.current?.();
      entityListener.current = null;
      entityReady.current = false;
      entityBaseline.current = {};
      headerBaseline.current = null;
      sessionUid.current = user?.uid || null;
      setCacheOwner(null);
      setUserProfile(null);
      setCoupleAccount(null);
      setIsHeaderSaving(false);
      setIsHeaderConfirmed(false);
      setIsEntitySaving(false);
      setIsEntityConfirmed(false);
      setSyncConflict(null);
      headerConflictsRef.current = {};
      setHeaderConflicts({});
      setHeaderSaveError(null);
      setSaveProgress(null);
      setCloudLoadError(null);
      setIsHydratingCloud(Boolean(user && !user.isAnonymous));
      setCacheCoupleId(null);
      setState(user ? { ...INITIAL_STATE } : loadCache());
      setCurrentUser(user);
      if (user && !user.isAnonymous) {
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userSnap = await getDocWithRetry(userDocRef);
          if (disposed || generation !== sessionGeneration.current) return;

          let profileData: (UserAuthProfile & { householdId?: string }) | null = userSnap.exists()
            ? (userSnap.data() as UserAuthProfile & { householdId?: string })
            : null;

          let activeSpaceId = profileData?.householdId || profileData?.coupleId || '';
          if (!profileData || !activeSpaceId) {
            const provisioned = await ensureSessionForUser(user);
            if (disposed || generation !== sessionGeneration.current) return;
            profileData = provisioned.profile;
            activeSpaceId = profileData?.householdId || profileData?.coupleId || '';
          }

          if (profileData) {
            setUserProfile(profileData);
            setState(loadCache(user.uid, activeSpaceId || undefined));
            setCacheCoupleId(activeSpaceId || null);
            setCacheOwner(user.uid);

            if (activeSpaceId) {
              const coupleRef = doc(db, 'couples', activeSpaceId);
              coupleListener.current = onSnapshot(coupleRef, { includeMetadataChanges: true }, (cSnap) => {
                if (disposed || generation !== sessionGeneration.current) return;
                if (cSnap.exists()) {
                  const cData = cSnap.data();

                  // Membership is verified against couple doc (or departed flag).
                  if (cData.departedMembers?.[user.uid]) {
                    setCloudLoadError('O vínculo desta conta precisa ser validado pelo responsável do sistema.');
                    return;
                  }
                  if (cData.partner1Uid !== user.uid && cData.partner2Uid !== user.uid) {
                    void getDocWithRetry(doc(db, 'households', activeSpaceId))
                      .then((hhSnap) => {
                        if (disposed || generation !== sessionGeneration.current) return;
                        const hhMembers = hhSnap.exists()
                          ? ((hhSnap.data()?.memberUids as string[] | undefined) || [])
                          : [];
                        if (!hhMembers.includes(user.uid)) {
                          setCloudLoadError('O vínculo desta conta precisa ser validado pelo responsável do sistema.');
                        }
                      })
                      .catch(() => {
                        if (!disposed && generation === sessionGeneration.current) {
                          setCloudLoadError('O vínculo desta conta precisa ser validado pelo responsável do sistema.');
                        }
                      });
                    return;
                  }
                  if (!entityListener.current) {
                    const legacy = Object.fromEntries(ENTITY_FIELDS.map(field => {
                      if (field === 'monthlyBudgetPlans') {
                        if (cData.monthlyBudgetPlans && typeof cData.monthlyBudgetPlans === 'object' && !Array.isArray(cData.monthlyBudgetPlans)) {
                          return [field, Object.entries(cData.monthlyBudgetPlans).map(([comp, plan]: [string, any]) => ({ ...plan, id: comp, competence: comp }))];
                        }
                      }
                      return [field, Array.isArray(cData[field]) ? cData[field] : []];
                    })) as EntityState;
                    // Mark listener creation immediately to avoid duplicate migrations.
                    entityListener.current = () => {};
                    void migrateEntities(db, activeSpaceId, legacy, () => !disposed && generation === sessionGeneration.current && auth.currentUser?.uid === user.uid).then(() => {
                      if (disposed || generation !== sessionGeneration.current) return;
                      entityListener.current = subscribeEntities(db, activeSpaceId, (remote, confirmed) => {
                        if (generation !== sessionGeneration.current) return;
                        const previous = entityBaseline.current;
                        const nextBaseline: EntityState = {};
                        for (const field of ENTITY_FIELDS) {
                          if (field === 'monthlyBudgetPlans') {
                            const localPlansArray = Object.values(stateRef.current.monthlyBudgetPlans || {}).map(p => ({ ...p, id: p.competence || (p as any).id }));
                            nextBaseline[field] = conflictAwareBaseline(previous[field] || [], localPlansArray as any, remote[field] || []);
                          } else {
                            nextBaseline[field] = conflictAwareBaseline(previous[field] || [], (stateRef.current[field] || []) as any, remote[field] || []);
                          }
                        }
                        entityBaseline.current = nextBaseline;
                        entityReady.current = true;

                        setState(prev => {
                          const nextState: Partial<AppState> = {};
                          for (const field of ENTITY_FIELDS) {
                            if (field === 'monthlyBudgetPlans') {
                              const localPlansArray = Object.values(prev.monthlyBudgetPlans || {}).map(p => ({ ...p, id: p.competence || (p as any).id }));
                              const rebased = rebaseEntities(previous[field] || [], localPlansArray as any, remote[field] || []);
                              const plansMap: Record<string, BudgetPlanContract> = {};
                              for (const item of rebased) {
                                const comp = ((item as any).competence || item.id) as string;
                                if (comp) plansMap[comp] = upgradeBudgetPlanContract(item as unknown as BudgetPlanContract);
                              }
                              nextState.monthlyBudgetPlans = plansMap;

                            } else {
                              const localList = (prev[field] as any) || [];
                              nextState[field] = rebaseEntities(previous[field] || [], localList, remote[field] || []) as any;
                            }
                          }
                          return { ...prev, ...nextState };
                        });
                        setIsHydratingCloud(false);
                        setIsEntityConfirmed(confirmed);
                      }, () => {
                        setIsEntityConfirmed(false);
                        setCloudLoadError('Não foi possível acessar os registros. Verifique sua conexão e as permissões da conta.');
                      });
                    }).catch(() => {
                      entityListener.current = null;
                      setIsEntityConfirmed(false);
                      setCloudLoadError('Não foi possível carregar os registros. Seu cache foi preservado. Verifique a conexão e tente novamente.');
                    });
                  }

                  setCoupleAccount({
                    id: cData.id || activeSpaceId,
                    inviteCode: cData.inviteCode,
                    partner1Name: cData.partner1Name,
                    partner2Name: cData.partner2Name,
                    partner1Uid: typeof cData.partner1Uid === 'string' ? cData.partner1Uid : undefined,
                    partner2Uid: typeof cData.partner2Uid === 'string' ? cData.partner2Uid : undefined,
                    partner1Income: cData.partner1Income !== undefined ? cData.partner1Income : 0,
                    partner2Income: cData.partner2Income !== undefined ? cData.partner2Income : 0,
                    createdAt: cData.createdAt || new Date().toISOString(),
                  });

                  // Rebase local unsent partial header edits over incoming couple snapshot
                  const localHeader = extractCoupleHeaderSnapshot(stateRef.current);
                  const rebasedHeader = rebaseCoupleHeaderSnapshot(
                    headerBaseline.current,
                    localHeader,
                    cData as Record<string, unknown>
                  );
                  headerBaseline.current = rebasedHeader.nextBaseline;
                  const nextConflicts = { ...headerConflictsRef.current, ...rebasedHeader.conflicts };
                  for (const key of Object.keys(nextConflicts) as CoupleHeaderSyncKey[]) {
                    const conflict = nextConflicts[key];
                    if (conflict && key in rebasedHeader.nextBaseline) nextConflicts[key] = { ...conflict, remote: rebasedHeader.nextBaseline[key] };
                  }
                  headerConflictsRef.current = nextConflicts;
                  setHeaderConflicts(nextConflicts);

                  const mergedH = rebasedHeader.merged;
                  const nextHydratedState = (prev: AppState): AppState => ({
                    ...prev,
                    profile: {
                      ...prev.profile,
                      partner1Career:
                        mergedH.partner1Career !== undefined
                          ? ((mergedH.partner1Career as any) || undefined)
                          : prev.profile.partner1Career,
                      partner2Career:
                        mergedH.partner2Career !== undefined
                          ? ((mergedH.partner2Career as any) || undefined)
                          : prev.profile.partner2Career,
                      partner1Name:
                        mergedH.partner1Name !== undefined
                          ? (mergedH.partner1Name as string)
                          : prev.profile.partner1Name,
                      partner2Name:
                        mergedH.partner2Name !== undefined
                          ? (mergedH.partner2Name as string)
                          : prev.profile.partner2Name,
                      partner1Specialty:
                        mergedH.partner1Specialty !== undefined
                          ? (mergedH.partner1Specialty as string)
                          : prev.profile.partner1Specialty,
                      partner2Specialty:
                        mergedH.partner2Specialty !== undefined
                          ? (mergedH.partner2Specialty as string)
                          : prev.profile.partner2Specialty,
                      city:
                        mergedH.city !== undefined ? (mergedH.city as string) : prev.profile.city,
                      partner1Income:
                        mergedH.partner1Income !== undefined
                          ? (mergedH.partner1Income as number)
                          : (prev.profile.partner1Income ?? 0),
                      partner2Income:
                        mergedH.partner2Income !== undefined
                          ? (mergedH.partner2Income as number)
                          : (prev.profile.partner2Income ?? 0),
                      investmentsPercentage:
                        mergedH.investmentsPercentage !== undefined
                          ? (mergedH.investmentsPercentage as number)
                          : (prev.profile.investmentsPercentage ?? 20),
                      emergencyReserveMonthsTarget:
                        mergedH.emergencyReserveMonthsTarget !== undefined
                          ? (mergedH.emergencyReserveMonthsTarget as number)
                          : (prev.profile.emergencyReserveMonthsTarget ?? 6),
                      expectedYieldAnnual:
                        mergedH.expectedYieldAnnual !== undefined
                          ? (mergedH.expectedYieldAnnual as number)
                          : (prev.profile.expectedYieldAnnual ?? 6.5),
                      streakMonths:
                        mergedH.streakMonths !== undefined
                          ? (mergedH.streakMonths as number)
                          : (prev.profile.streakMonths ?? 0),
                      isInitialHomePhase:
                        mergedH.isInitialHomePhase !== undefined
                          ? (mergedH.isInitialHomePhase as boolean)
                          : prev.profile.isInitialHomePhase,
                    },
                    categoryPercentages:
                      (mergedH.categoryPercentages as Record<CategoryKey, number>) ||
                      prev.categoryPercentages,
                    categoryFloors:
                      (mergedH.categoryFloors as Record<string, number>) || prev.categoryFloors,
                    categoryLocks:
                      (mergedH.categoryLocks as Record<string, boolean>) || prev.categoryLocks,
                    protectionCurrentAmount:
                      mergedH.protectionCurrentAmount !== undefined
                        ? (mergedH.protectionCurrentAmount as number)
                        : prev.protectionCurrentAmount,
                    protectionTotalInvested:
                      mergedH.protectionTotalInvested !== undefined
                        ? (mergedH.protectionTotalInvested as number)
                        : prev.protectionTotalInvested,
                    protectionYieldAccumulated:
                      mergedH.protectionYieldAccumulated !== undefined
                        ? (mergedH.protectionYieldAccumulated as number)
                        : prev.protectionYieldAccumulated,
                    isProtectionComplete:
                      mergedH.isProtectionComplete !== undefined
                        ? (mergedH.isProtectionComplete as boolean)
                        : prev.isProtectionComplete,
                    freedomTotalInvested:
                      mergedH.freedomTotalInvested !== undefined
                        ? (mergedH.freedomTotalInvested as number)
                        : prev.freedomTotalInvested,
                    freedomYieldAccumulated:
                      mergedH.freedomYieldAccumulated !== undefined
                        ? (mergedH.freedomYieldAccumulated as number)
                        : prev.freedomYieldAccumulated,
                    monthlyDepositGuides:
                      (mergedH.monthlyDepositGuides as Record<string, MonthlyDepositGuide>) ||
                      prev.monthlyDepositGuides,
                    completedMonthDeposits:
                      (mergedH.completedMonthDeposits as Record<string, MonthDepositCompletionRecord>) ||
                      prev.completedMonthDeposits,
                    surplusTransfers: Array.isArray(mergedH.surplusTransfers)
                      ? (mergedH.surplusTransfers as SurplusTransferRecord[])
                      : prev.surplusTransfers,
                    dismissedSurplusMonths: Array.isArray(mergedH.dismissedSurplusMonths)
                      ? (mergedH.dismissedSurplusMonths as string[])
                      : prev.dismissedSurplusMonths,
                  });

                  const computedNext = nextHydratedState(stateRef.current);
                  const pendingLocalDiffAfterRebase = computeCoupleHeaderPatch(
                    headerBaseline.current,
                    extractCoupleHeaderSnapshot(computedNext)
                  );
                  isRemoteSync.current = Object.keys(pendingLocalDiffAfterRebase).length === 0;

                  stateRef.current = computedNext;
                  setState(computedNext);

                  if (rebasedHeader.conflictingFields.length > 0) {
                    setSyncConflict(
                      `Conflito de edição concorrente em: ${formatHeaderFieldList(rebasedHeader.conflictingFields)}. Revise o valor atual antes de salvar.`
                    );
                    setIsHeaderConfirmed(false);
                  } else {
                    const headerConfirmed =
                      !cSnap.metadata.hasPendingWrites && !cSnap.metadata.fromCache;
                    setIsHeaderConfirmed(
                      headerConfirmed && Object.keys(pendingLocalDiffAfterRebase).length === 0 && Object.keys(headerConflictsRef.current).length === 0
                    );
                  }
                } else {
                  void getDocWithRetry(doc(db, 'households', activeSpaceId))
                    .then((hhSnap) => {
                      if (disposed || generation !== sessionGeneration.current) return;
                      if (hhSnap.exists()) {
                        const hhData = hhSnap.data() as HouseholdConfig;
                        const members = Array.isArray(hhData.memberUids) ? hhData.memberUids : [];
                        if (members.includes(user.uid)) {
                          setCoupleAccount({
                            id: activeSpaceId,
                            inviteCode: hhData.activeInviteCode || '',
                            partner1Name: stateRef.current.profile.partner1Name || user.displayName || 'Você',
                            partner2Name: members.length >= 2 ? (stateRef.current.profile.partner2Name || 'Parceiro(a)') : 'Aguardando Par...',
                            partner1Uid: members[0],
                            partner2Uid: members[1],
                            partner1Income: 0,
                            partner2Income: 0,
                            createdAt: new Date().toISOString(),
                          });
                          setIsHydratingCloud(false);
                          return;
                        }
                      }
                      setCloudLoadError('O espaço financeiro desta conta não foi encontrado.');
                    })
                    .catch(() => {
                      if (!disposed && generation === sessionGeneration.current) {
                        setCloudLoadError('O espaço financeiro desta conta não foi encontrado.');
                      }
                    });
                }
              }, (snapErr) => {
                setIsHeaderConfirmed(false);
                setCloudLoadError(
                  isPermissionError(snapErr)
                    ? 'Sem permissão para abrir os dados deste casal. Verifique o vínculo da sua conta.'
                    : 'Não foi possível abrir este casal. Verifique a conexão e o vínculo da sua conta.'
                );
              });
            } else { setIsHydratingCloud(false); }
          } else { setIsHydratingCloud(false); }
        } catch (err) {
          setCloudLoadError(
            isPermissionError(err)
              ? 'Não foi possível autorizar o acesso à conta no Firestore. Tente sair e entrar novamente.'
              : isTransientOfflineError(err)
                ? 'Sem conexão com o servidor. Verifique sua internet e tente novamente.'
                : 'Não foi possível carregar sua conta. Verifique a conexão.'
          );
          console.warn('Firestore initial sync note:', err);
        }
      } else if (user?.isAnonymous) {
        setUserProfile(null);
        setCoupleAccount(null);
        setIsHeaderConfirmed(false);
        setIsEntityConfirmed(false);
        setIsHydratingCloud(false);
      } else {
        setUserProfile(null);
        setCoupleAccount(null);
        setIsHeaderConfirmed(false);
        setIsEntityConfirmed(false);
        setCurrentUser(prev => prev || ({
          uid: 'guest-default-user',
          displayName: 'Você',
          email: 'voce@junto.app',
          isAnonymous: true,
        } as any));
      }
    };
    const unsubAuth = onAuthStateChanged(auth, handleAuth);
    const membershipChanged = () => { void handleAuth(auth.currentUser); };
    window.addEventListener('junto-membership-changed', membershipChanged);

    const genRef = sessionGeneration;
    return () => {
      unsubAuth();
      window.removeEventListener('junto-membership-changed', membershipChanged);
      disposed = true;
      ++genRef.current;
      coupleListener.current?.();
      coupleListener.current = null;
      entityListener.current?.();
      entityListener.current = null;
    };
  }, []);

  // Independent entity writes must never be skipped by a metadata snapshot.
  useEffect(() => {
    if (!coupleAccount?.id || !currentUser || !entityReady.current) return;
    const generation = sessionGeneration.current;
    const baseline = entityBaseline.current;
    const current: EntityState = {};
    for (const field of ENTITY_FIELDS) {
      if (field === 'monthlyBudgetPlans') {
        current[field] = Object.values(state.monthlyBudgetPlans || {}).map(p => ({ ...p, id: p.competence || (p as any).id }));
      } else {
        current[field] = (state[field] as any) || [];
      }
    }

    const timer = setTimeout(async () => {
      if (generation !== sessionGeneration.current || auth.currentUser?.uid !== currentUser.uid) return;
      if (inFlightTxCountRef.current > 0) return;
      try {
        setIsEntitySaving(true);
        if (!Object.keys(headerConflictsRef.current).length) setSyncConflict(null);
        const result = await saveEntities(
          db,
          coupleAccount.id,
          baseline,
          current,
          {
            isActive: () => generation === sessionGeneration.current && auth.currentUser?.uid === currentUser.uid,
            onChunkSaved: (progress) => {
              if (generation !== sessionGeneration.current) return;
              setSaveProgress({ saved: progress.savedCount, total: progress.totalCount });
              // Update baseline progressively so completed chunks are never duplicated on retry
              const nextBaseline = { ...entityBaseline.current };
              for (const item of progress.confirmedChanges) {
                const list = nextBaseline[item.field] ? [...nextBaseline[item.field]!] : [];
                const idx = list.findIndex(r => r.id === item.id);
                if (item.after) {
                  if (idx >= 0) list[idx] = item.after; else list.push(item.after);
                } else if (idx >= 0) {
                  list.splice(idx, 1);
                }
                nextBaseline[item.field] = list;
              }
              entityBaseline.current = nextBaseline;
            },
          }
        );
        if (generation === sessionGeneration.current) {
          setIsEntitySaving(false);
          setIsEntityConfirmed(result.completed);
          setSaveProgress(null);
        }
      } catch (error: any) {
        if (generation === sessionGeneration.current) {
          setIsEntitySaving(false);
          setIsEntityConfirmed(false);
          setSaveProgress(null);
          if (error?.message?.includes('alterado pelo seu par')) {
            setSyncConflict(error.message);
          }
        }
        console.warn('Não foi possível salvar os registros. Alterações locais preservadas.', error);
      }
    }, 400);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    coupleAccount?.id,
    currentUser?.uid,
    state.expenses,
    state.incomes,
    state.installments,
    state.piggyBanks,
    state.strategicIntents,
    state.medicalShifts,
    state.shiftIncomeAllocations,
    state.bankImportedTransactions,
    state.medicalShiftPresets,
    state.hospitalMappingRules,
    state.incomeSourceRules,
    state.pendingConfirmations,
    state.linkedAccounts,
    state.detectedSubscriptions,
    state.keywordRules,
    state.coupleGoals,
    state.coupleWishlist,
    state.coupleFixedBills,
    state.dreamSimulations,
    state.pluggyAccounts,
    state.monthlyBudgetPlans,
    state.financialOperations,
    state.cashBalanceAnchors,
  ]);

  // Realtime Cloud Persistence: Save ONLY changed shared couple header fields (partial patch transaction)
  useEffect(() => {
    if (!coupleAccount?.id || !currentUser || currentUser.uid !== sessionUid.current || !entityReady.current) return;
    if (isRemoteSync.current) {
      isRemoteSync.current = false;
      return;
    }

    const generation = sessionGeneration.current;
    const timer = setTimeout(async () => {
      if (generation !== sessionGeneration.current || auth.currentUser?.uid !== currentUser.uid) return;
      const targetHeader = extractCoupleHeaderSnapshot(stateRef.current);
      const deltaPatch = computeCoupleHeaderPatch(headerBaseline.current, targetHeader);
      for (const key of Object.keys(headerConflictsRef.current) as CoupleHeaderSyncKey[]) delete deltaPatch[key];
      if (Object.keys(deltaPatch).length === 0) {
        return;
      }

      try {
        setIsHeaderSaving(true);
        setHeaderSaveError(null);
        const outcome = await commitCoupleHeaderPatchTransaction(
          db,
          coupleAccount.id,
          headerBaseline.current,
          deltaPatch,
          {
            authoredByUid: currentUser.uid,
            isActive: () =>
              generation === sessionGeneration.current && auth.currentUser?.uid === currentUser.uid,
          }
        );

        if (generation !== sessionGeneration.current) return;
        setIsHeaderSaving(false);

        if (outcome.status === 'success') {
          headerBaseline.current = {
            ...(headerBaseline.current || {}),
            ...deltaPatch,
          };
          setHeaderSaveError(null);
          setIsHeaderConfirmed(true);
        } else if (outcome.status === 'conflict') {
          setIsHeaderConfirmed(false);
          const conflicts = { ...headerConflictsRef.current };
          for (const key of outcome.conflictingFields || []) {
            conflicts[key] = { baseline: headerBaseline.current?.[key], local: targetHeader[key], remote: outcome.remoteSnapshot?.[key] };
          }
          headerConflictsRef.current = conflicts;
          setHeaderConflicts(conflicts);
          setSyncConflict(outcome.message);
        } else {
          setIsHeaderConfirmed(false);
          setHeaderSaveError(outcome.message);
        }
      } catch (err: any) {
        if (generation === sessionGeneration.current) {
          setIsHeaderSaving(false);
          setIsHeaderConfirmed(false);
          setHeaderSaveError(
            err?.message ||
              'Não foi possível confirmar na nuvem. Suas alterações permanecem salvas neste dispositivo.'
          );
        }
        console.warn('Failed to sync couple state to Firestore', err);
      }
    }, 800);

    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    coupleAccount?.id,
    state.categoryPercentages,
    state.categoryFloors,
    state.categoryLocks,
    state.profile.partner1Career,
    state.profile.partner2Career,
    state.profile.partner1Income,
    state.profile.partner2Income,
    state.profile.partner1Name,
    state.profile.partner2Name,
    state.profile.partner1Specialty,
    state.profile.partner2Specialty,
    state.profile.city,
    state.profile.emergencyReserveMonthsTarget,
    state.profile.expectedYieldAnnual,
    state.profile.streakMonths,
    state.profile.isInitialHomePhase,
    state.profile.investmentsPercentage,
    state.protectionCurrentAmount,
    state.protectionTotalInvested,
    state.protectionYieldAccumulated,
    state.isProtectionComplete,
    state.freedomTotalInvested,
    state.freedomYieldAccumulated,
    state.monthlyDepositGuides,
    state.completedMonthDeposits,
    state.surplusTransfers,
    state.dismissedSurplusMonths,
    currentUser?.uid,
  ]);

  const installCoupleSession = (result: CoupleSession) => {
    coupleListener.current?.();
    setCacheOwner(null);
    setState({ ...INITIAL_STATE, profile: { ...INITIAL_STATE.profile, partner1Name: result.couple.partner1Name, partner2Name: result.couple.partner2Name } });
    setUserProfile(result.profile);
    setCoupleAccount(result.couple);
    // Reattach the listener without logging out or sharing another account's cache.
    window.dispatchEvent(new Event('junto-membership-changed'));
  };

  const ensureDirectSession = async (
    user: User,
    names?: ProvisionCoupleNames
  ): Promise<CoupleSession & { created?: boolean }> => {
    const existing = pendingProvisionRef.current[user.uid];
    if (existing) return existing;
    const task = ensureUserAndCoupleClientSide(db, user, names).finally(() => {
      delete pendingProvisionRef.current[user.uid];
    });
    pendingProvisionRef.current[user.uid] = task;
    return task;
  };

  const generateNewInviteCode = async (): Promise<string> => {
    const user = auth.currentUser;
    if (!user?.uid) {
      throw new Error('Faça login para gerar um código de convite.');
    }
    const currentHid =
      coupleAccount?.id ||
      (userProfile as (UserAuthProfile & { householdId?: string }) | null)?.householdId ||
      userProfile?.coupleId ||
      null;

    const invite = await generateCoupleInvite(db, {
      uid: user.uid,
      inviterName: stateRef.current.profile.partner1Name || user.displayName || 'Você',
      inviterEmail: user.email || '',
      currentHouseholdId: currentHid,
      fallbackConfig: householdConfigRef.current || undefined,
    });

    setActiveInvite(invite);
    setV23LocalStore((prev) => ({
      ...prev,
      householdConfigPatch: {
        ...(prev.householdConfigPatch || {}),
        id: invite.householdId,
        activeInviteCode: invite.code,
      },
    }));

    setCoupleAccount((prev) =>
      prev
        ? { ...prev, id: invite.householdId, inviteCode: invite.code }
        : {
            id: invite.householdId,
            inviteCode: invite.code,
            partner1Name: invite.inviterName,
            partner2Name: 'Aguardando Par...',
            partner1Uid: user.uid,
            partner1Income: 0,
            partner2Income: 0,
            createdAt: invite.createdAt,
          }
    );

    if (!currentHid || currentHid !== invite.householdId) {
      setUserProfile((prev) =>
        prev
          ? { ...prev, coupleId: invite.householdId, householdId: invite.householdId }
          : {
              uid: user.uid,
              email: user.email || '',
              displayName: invite.inviterName,
              coupleId: invite.householdId,
              partnerRole: 'partner1',
            }
      );
      window.dispatchEvent(new Event('junto-membership-changed'));
    }

    return invite.code;
  };

  const previewCoupleInviteCode = async (rawCode: string): Promise<CoupleInviteRecord> => {
    return previewCoupleInvite(db, rawCode, auth.currentUser?.uid || null);
  };

  const signUpWithEmail = async (emailVal: string, passVal: string, displayNameVal: string, partner1NameVal: string, partner2NameVal: string) => {
    const meta: ProvisionCoupleNames = {
      displayName: displayNameVal || partner1NameVal,
      partner1Name: partner1NameVal,
      partner2Name: partner2NameVal,
    };
    pendingSignupMetaRef.current = meta;
    try {
      const cred = await createUserWithEmailAndPassword(auth, emailVal, passVal);
      const session = await ensureDirectSession(cred.user, meta);
      installCoupleSession(session);
    } finally {
      pendingSignupMetaRef.current = null;
    }
  };

  const signInWithEmail = async (emailVal: string, passVal: string) => {
    const cred = await signInWithEmailAndPassword(auth, emailVal, passVal);
    const session = await ensureDirectSession(cred.user, {
      displayName: cred.user.displayName || 'Você',
    });
    if (session.created && !coupleListener.current) {
      installCoupleSession(session);
    }
  };

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const session = await ensureDirectSession(cred.user, {
      displayName: cred.user.displayName || 'Você',
    });
    if (session.created && !coupleListener.current) {
      installCoupleSession(session);
    }
  };

  const joinCoupleWithInviteCode = async (
    codeVal: string,
    options?: { taxId?: string }
  ): Promise<{ migratedCount: number }> => {
    const user = auth.currentUser;
    if (!user) throw new Error('Faça login para aceitar o convite.');

    const currentHid =
      coupleAccount?.id ||
      (userProfile as (UserAuthProfile & { householdId?: string }) | null)?.householdId ||
      userProfile?.coupleId ||
      null;

    const result = await acceptCoupleInviteAndMerge(db, {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || stateRef.current.profile.partner1Name,
      taxId: options?.taxId,
      currentHouseholdId: currentHid,
      inviteCode: codeVal.trim(),
    });

    setActiveInvite(null);
    setV23LocalStore((prev) => ({
      preferences: prev.preferences,
      myAllowanceWallets: prev.myAllowanceWallets,
      myAllowanceExpenses: prev.myAllowanceExpenses,
      householdConfigPatch: result.householdConfig,
    }));

    installCoupleSession({
      couple: result.couple,
      profile: result.profile,
    });

    return { migratedCount: result.migratedCount };
  };

  const signInAsGuest = async () => {
    try {
      await signInAnonymously(auth);
      triggerCelebration();
    } catch (e) {
      console.warn('Anonymous sign-in fallback', e);
      setCurrentUser({
        uid: `guest-${Date.now()}`,
        email: 'visitante@junto.app',
        displayName: 'Você',
      } as any);
      triggerCelebration();
    }
  };

  const unlinkCouple = async () => {
    const user = auth.currentUser;
    const uid = user?.uid;
    if (!uid || !coupleAccount?.id) throw new Error('Vínculo não encontrado.');
    await leaveCoupleClientSide(db, uid, coupleAccount.id);
    ++sessionGeneration.current;
    coupleListener.current?.();
    coupleListener.current = null;
    entityListener.current?.();
    entityListener.current = null;
    entityReady.current = false;
    entityBaseline.current = {};
    setIsHeaderSaving(false);
    setIsHeaderConfirmed(false);
    setIsEntitySaving(false);
    setIsEntityConfirmed(false);
    setSyncConflict(null);
    setSaveProgress(null);
    setActiveInvite(null);
    setV23RemoteHousehold(null);
    setV23RemoteCycles({});
    setV23RemoteTransactions([]);
    setV23RemoteSharedAllowance([]);
    setV23RemoteInstallments([]);
    setV23RemoteShifts([]);
    setV23RemoteGoals([]);
    setV23RemoteGoalContributions([]);
    setV23LocalStore((prev) => ({
      preferences: prev.preferences,
      myAllowanceWallets: prev.myAllowanceWallets,
      myAllowanceExpenses: prev.myAllowanceExpenses,
    }));

    // Provision a clean solo household so the user immediately lands in Estado 1 (Aguardando Parceiro)
    if (user && !user.isAnonymous) {
      try {
        const soloSession = await ensureDirectSession(user, {
          displayName: user.displayName || stateRef.current.profile.partner1Name || 'Você',
          partner1Name: stateRef.current.profile.partner1Name || user.displayName || 'Você',
          partner2Name: 'Aguardando Par...',
        });
        installCoupleSession(soloSession);
        return;
      } catch {
        // Fallback if offline
      }
    }

    setUserProfile((prev) => (prev ? { ...prev, coupleId: '' } : null));
    setCoupleAccount(null);
    setState({ ...INITIAL_STATE });
  };

  const signOutUser = async () => {
    ++sessionGeneration.current;
    sessionUid.current = null;
    coupleListener.current?.();
    coupleListener.current = null;
    entityListener.current?.();
    entityListener.current = null;
    entityReady.current = false;
    entityBaseline.current = {};
    setIsHeaderSaving(false);
    setIsHeaderConfirmed(false);
    setIsEntitySaving(false);
    setIsEntityConfirmed(false);
    setSyncConflict(null);
    setSaveProgress(null);
    setCacheOwner(null);
    setCloudLoadError(null);
    setIsHydratingCloud(false);
    setState({ ...INITIAL_STATE });
    setCurrentUser(null);
    setUserProfile(null);
    setCoupleAccount(null);
    await signOut(auth);
  };

  // Apply dark mode class to document without overwriting Dark Fintech canvas
  useEffect(() => {
    if (state.profile.themeMode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [state.profile.themeMode]);

  // ==========================================
  // DYNAMIC 3-MODE PRIMARY COLOR RESOLUTION
  // ==========================================
  const activeModeThemeKey: AccentTheme = useMemo(() => {
    if (viewMode === 'partner1') {
      return state.profile.partner1Theme || 'sapphire';
    }
    if (viewMode === 'partner2') {
      return state.profile.partner2Theme || 'rose';
    }
    return state.profile.coupleTheme || state.profile.accentTheme || 'emerald';
  }, [
    viewMode,
    state.profile.partner1Theme,
    state.profile.partner2Theme,
    state.profile.coupleTheme,
    state.profile.accentTheme,
  ]);

  const currentAccent = ACCENT_THEMES[activeModeThemeKey] || ACCENT_THEMES.emerald;

  const declaredProfileIncome = useMemo(() => {
    return (state.profile.partner1Income || 0) + (state.profile.partner2Income || 0);
  }, [state.profile.partner1Income, state.profile.partner2Income]);

  const dynamicIncomeAnalysis = useMemo(() => {
    return calculateDynamicCombinedNetIncome(declaredProfileIncome, state.incomes, state.currentMonth);
  }, [declaredProfileIncome, state.incomes, state.currentMonth]);

  const totalIncome = useMemo(() => {
    return dynamicIncomeAnalysis.effectiveMonthlyIncome;
  }, [dynamicIncomeAnalysis]);

  const activeLifeTier = useMemo(() => {
    return getLifeTier(totalIncome);
  }, [totalIncome]);

  const tierProgress = useMemo(() => {
    return calculateTierProgress(totalIncome, activeLifeTier);
  }, [totalIncome, activeLifeTier]);

  const bonusShiftCalculation = useMemo(() => {
    const curMonthIncomes = state.incomes.filter(
      i => i.date && i.date.startsWith(state.currentMonth) && isEligibleReceivedIncomeEntry(i)
    );
    const curMonthTotal = curMonthIncomes.reduce(
      (sum, inc) => sum + computeEligibleReceivedIncomeAmount(inc),
      0
    );
    const baseline = declaredProfileIncome > 0 ? declaredProfileIncome : (dynamicIncomeAnalysis.threeMonthsAverage > 0 ? dynamicIncomeAnalysis.threeMonthsAverage : 0);
    return calculateBonusShift50_50(curMonthTotal > 0 ? curMonthTotal : totalIncome, baseline);
  }, [state.incomes, state.currentMonth, declaredProfileIncome, dynamicIncomeAnalysis.threeMonthsAverage, totalIncome]);

  // Apply Accent Theme & Mode CSS Variables to document root dynamically
  useEffect(() => {
    const isDark = state.profile.themeMode === 'dark';
    const theme = currentAccent;
    const tier = activeLifeTier;

    // User customized profile themes
    document.documentElement.style.setProperty('--app-accent-primary', theme.hex);
    document.documentElement.style.setProperty('--app-accent-hover', theme.hoverHex);
    document.documentElement.style.setProperty('--app-accent-light', theme.lightHex);
    document.documentElement.style.setProperty('--app-accent-text', isDark ? theme.darkText : theme.textHex);
    document.documentElement.style.setProperty('--app-accent-border', isDark ? theme.darkBorder : theme.borderHex);
    document.documentElement.style.setProperty('--app-accent-surface', isDark ? theme.darkSurface : theme.lightHex);
    document.documentElement.style.setProperty('--app-accent-gradient-from', theme.gradientFrom);
    document.documentElement.style.setProperty('--app-accent-gradient-to', theme.gradientTo);
    document.documentElement.style.setProperty('--app-accent-glow', `${theme.hex}40`);
    document.documentElement.style.setProperty('--app-accent-subtle', `${theme.hex}14`);

    // Dynamic Life Tier Aura variables
    document.documentElement.style.setProperty('--app-tier-primary', tier.colors.primary);
    document.documentElement.style.setProperty('--app-tier-secondary', tier.colors.secondary);
    document.documentElement.style.setProperty('--app-tier-glow', tier.colors.glow);
    document.documentElement.style.setProperty('--app-tier-border', tier.colors.border);
    document.documentElement.style.setProperty('--app-tier-surface', isDark ? tier.colors.darkBg : tier.colors.lightBg);
    document.documentElement.style.setProperty('--app-tier-text', tier.colors.text);
    document.documentElement.style.setProperty('--app-tier-gradient-from', tier.colors.gradientFrom);
    document.documentElement.style.setProperty('--app-tier-gradient-to', tier.colors.gradientTo);
  }, [activeModeThemeKey, currentAccent, activeLifeTier, state.profile.themeMode]);

  const triggerCelebration = useCallback(() => {
    try {
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#10B981', '#3B82F6', '#F59E0B', '#EC4899'],
      });
    } catch {
      // safe fallback
    }
  }, []);

  const resolveHeaderConflict = async (key: CoupleHeaderSyncKey, choice: 'local' | 'remote'): Promise<boolean> => {
    const conflict = headerConflictsRef.current[key];
    const uid = currentUser?.uid;
    const coupleId = coupleAccount?.id;
    const generation = sessionGeneration.current;
    if (!conflict || !uid || !coupleId || auth.currentUser?.uid !== uid || sessionUid.current !== uid) return false;
    if (choice === 'local') {
      setIsHeaderSaving(true);
      const outcome = await commitCoupleHeaderPatchTransaction(db, coupleId,
        { ...(headerBaseline.current || {}), [key]: conflict.remote }, { [key]: conflict.local },
        { authoredByUid: uid, isActive: () => generation === sessionGeneration.current && auth.currentUser?.uid === uid });
      if (generation !== sessionGeneration.current || auth.currentUser?.uid !== uid) return false;
      setIsHeaderSaving(false);
      if (outcome.status !== 'success') {
        if (outcome.status === 'conflict' && outcome.remoteSnapshot) {
          const refreshed = { ...headerConflictsRef.current, [key]: { ...conflict, remote: outcome.remoteSnapshot[key] } };
          headerConflictsRef.current = refreshed;
          setHeaderConflicts(refreshed);
        }
        setHeaderSaveError(outcome.message);
        return false;
      }
    }
    const acceptedValue = choice === 'local' ? conflict.local : conflict.remote;
    const profileKeys: readonly string[] = ['partner1Career', 'partner2Career', 'partner1Income', 'partner2Income', 'partner1Name', 'partner2Name', 'partner1Specialty', 'partner2Specialty', 'city', 'emergencyReserveMonthsTarget', 'expectedYieldAnnual', 'streakMonths', 'isInitialHomePhase', 'investmentsPercentage'];
    const prev = stateRef.current;
    const next = profileKeys.includes(key)
      ? { ...prev, profile: { ...prev.profile, [key]: acceptedValue } }
      : { ...prev, [key]: acceptedValue };
    headerBaseline.current = { ...(headerBaseline.current || {}), [key]: acceptedValue };
    stateRef.current = next;
    setState(next);
    const remaining = { ...headerConflictsRef.current };
    delete remaining[key];
    headerConflictsRef.current = remaining;
    setHeaderConflicts(remaining);
    if (!Object.keys(remaining).length) setSyncConflict(null);
    setHeaderSaveError(null);
    return true;
  };

  const setCurrentMonth = (month: string) => {
    setState(prev => ({ ...prev, currentMonth: month }));
  };

  const displayedIncome = useMemo(() => {
    if (viewMode === 'partner1') return state.profile.partner1Income;
    if (viewMode === 'partner2') return state.profile.partner2Income;
    return totalIncome;
  }, [viewMode, state.profile.partner1Income, state.profile.partner2Income, totalIncome]);

  const displayedExpenses = useMemo(() => {
    if (viewMode === 'couple') return state.expenses;
    if (viewMode === 'partner1') {
      return state.expenses.filter(e => e.paidBy === 'partner1' || e.paidBy === 'both');
    }
    return state.expenses.filter(e => e.paidBy === 'partner2' || e.paidBy === 'both');
  }, [viewMode, state.expenses]);

  const activeInstallments = useMemo(() => {
    return state.installments.filter(inst => inst.active);
  }, [state.installments]);

  // Financiamentos Estruturais (PF) vs Parcelas de Consumo (Cartão)
  const cardConsumptionInstallments = useMemo(() => {
    return activeInstallments.filter(inst => inst.type !== 'financing');
  }, [activeInstallments]);

  const totalActiveInstallmentsAmountMonth = useMemo(() => {
    return cardConsumptionInstallments.reduce((sum, item) => sum + installmentInMonth(item, state.currentMonth), 0);
  }, [cardConsumptionInstallments, state.currentMonth]);

  const nextMonthCommittedInstallmentsAmount = useMemo(() => {
    return state.installments
      .filter(inst => {
        if (!inst.active) return false;
        return inst.paidInstallmentsCount < inst.installmentsCount;
      })
      .reduce((sum, item) => sum + installmentInMonth(item, getNextMonth(state.currentMonth)), 0);
  }, [state.installments, state.currentMonth]);

  // Teto de comprometimento oficial de até 20% da renda líquida do casal
  const installmentLimitPercentage = 20;
  const installmentCommitmentPercentage = useMemo(() => {
    if (totalIncome <= 0) return 0;
    return Math.round((totalActiveInstallmentsAmountMonth / totalIncome) * 100);
  }, [totalIncome, totalActiveInstallmentsAmountMonth]);

  const isInstallmentCommitmentHigh = installmentCommitmentPercentage > installmentLimitPercentage;

  const toggleInitialHomePhase = () => {
    setState(prev => ({
      ...prev,
      profile: {
        ...prev.profile,
        isInitialHomePhase: !prev.profile.isInitialHomePhase,
      },
    }));
  };

  const justFinishedInstallment = useMemo(() => {
    return state.installments.find(i => !i.active && !i.completedNotified) || null;
  }, [state.installments]);

  const currentMonthExpenses = useMemo(() => {
    const parentIdsWithSplits = new Set(
      state.expenses.filter(e => e.splits && e.splits.length > 0).map(e => e.id)
    );
    return state.expenses.filter(
      exp =>
        !(exp.splitParentId && parentIdsWithSplits.has(exp.splitParentId)) &&
        resolveExpenseCompetenceMonth(exp) === state.currentMonth
    );
  }, [state.expenses, state.currentMonth]);

  const activeCompetenceBudgetPlan = useMemo(() => {
    return selectEffectiveBudgetPlanForCompetence(
      { monthlyBudgetPlans: state.monthlyBudgetPlans },
      state.currentMonth
    ).plan;
  }, [state.monthlyBudgetPlans, state.currentMonth]);

  const displayedState = useMemo(() => {
    if (!activeCompetenceBudgetPlan) return state;
    const plan = activeCompetenceBudgetPlan;
    const { investimentos, ...percentages } = plan.categoryPercentages;
    return {
      ...state,
      categoryPercentages: { ...state.categoryPercentages, ...percentages },
      categoryLocks: { ...state.categoryLocks, ...plan.categoryLocks },
      categoryFloors: { ...state.categoryFloors, ...plan.categoryFloorsR$ },
      profile: { ...state.profile, investmentsPercentage: investimentos ?? state.profile.investmentsPercentage },
    };
  }, [state, activeCompetenceBudgetPlan]);

  const reinforcementSummary = useMemo(() => {
    return selectCategoryReinforcementSummary(state, 'casal', state.currentMonth);
  }, [state]);

  const eligibleReinforcementSources = useMemo(() => {
    return listEligibleReinforcementSources(state);
  }, [state]);

  const categoriesSpending = useMemo(() => {
    const emptyRow = () => ({
      spent: 0,
      budget: 0,
      baseBudget: 0,
      basePct: 0,
      reinforcementAmount: 0,
      reallocationNetAmount: 0,
      hasTemporaryReinforcement: false,
      reinforcementSources: [] as ReinforcementProvenanceRef[],
      remaining: 0,
      percentageUsed: 0,
      isOver: false,
    });
    const res: Record<
      CategoryKey,
      {
        spent: number;
        budget: number;
        baseBudget: number;
        basePct: number;
        reinforcementAmount: number;
        reallocationNetAmount: number;
        hasTemporaryReinforcement: boolean;
        reinforcementSources: ReinforcementProvenanceRef[];
        remaining: number;
        percentageUsed: number;
        isOver: boolean;
      }
    > = {
      moradia: emptyRow(),
      transporte: emptyRow(),
      comida: emptyRow(),
      lazer: emptyRow(),
      protecao: emptyRow(),
      profissional: emptyRow(),
    };
    const spentCentsByCat: Record<CategoryKey, number> = {
      moradia: 0,
      transporte: 0,
      comida: 0,
      lazer: 0,
      protecao: 0,
      profissional: 0,
    };

    const planIncomeBase =
      activeCompetenceBudgetPlan && activeCompetenceBudgetPlan.plannedNetIncome > 0
        ? activeCompetenceBudgetPlan.plannedNetIncome
        : totalIncome;

    (Object.keys(CATEGORIES_BASE) as CategoryKey[]).forEach(catKey => {
      const pct =
        activeCompetenceBudgetPlan?.categoryPercentages?.[catKey] !== undefined
          ? activeCompetenceBudgetPlan.categoryPercentages[catKey]
          : state.categoryPercentages && state.categoryPercentages[catKey] !== undefined
          ? state.categoryPercentages[catKey]
          : activeLifeTier.percentages[catKey] || 0;

      let baseBudget: number;
      if (activeCompetenceBudgetPlan?.categoryAmountsR$?.[catKey] !== undefined && activeCompetenceBudgetPlan.plannedNetIncome > 0) {
        baseBudget = activeCompetenceBudgetPlan.categoryAmountsR$[catKey];
      } else {
        baseBudget = (planIncomeBase * pct) / 100;
      }
      // REGRA 50 POR 50: 50% do excedente de plantão extra é liberado para Lazer no próprio mês sem culpa
      if (catKey === 'lazer' && bonusShiftCalculation.hasBonus) {
        baseBudget += bonusShiftCalculation.toLeisure;
      }

      const reinfCents = reinforcementSummary.reinforcementCents[catKey] || 0;
      const netReallocCents = reinforcementSummary.netReallocCents[catKey] || 0;
      const baseCents = Math.round(roundMoney(baseBudget) * 100);
      const effectiveCents = baseCents + reinfCents + netReallocCents;

      res[catKey].basePct = pct;
      res[catKey].baseBudget = roundMoney(baseCents / 100);
      res[catKey].reinforcementAmount = roundMoney(reinfCents / 100);
      res[catKey].reallocationNetAmount = roundMoney(netReallocCents / 100);
      res[catKey].hasTemporaryReinforcement = reinfCents > 0;
      res[catKey].reinforcementSources = reinforcementSummary.sourcesByCategory[catKey] || [];
      res[catKey].budget = roundMoney(effectiveCents / 100);
    });

    const parentIdsWithSplits = new Set(
      state.expenses.filter(e => e.splits && e.splits.length > 0).map(e => e.id)
    );

    state.expenses.forEach(exp => {
      if (!exp || (exp.splitParentId && parentIdsWithSplits.has(exp.splitParentId))) return;
      const slices = projectCanonicalExpenseSlices(exp, {
        keywordRules: state.keywordRules,
        installments: state.installments,
      });
      slices.forEach(slice => {
        if (slice.competenceMonth !== state.currentMonth) return;
        if (slice.isExcludedFromMonthlyBudget || slice.fundingSource !== 'month_budget') return;
        const catKey = mapToCanonicalCategoryKey(slice.category);
        spentCentsByCat[catKey] += slice.amountCents;
      });
    });

    const instOccurrences = projectInstallmentOccurrencesForCompetence(
      { installments: activeInstallments, expenses: state.expenses },
      state.currentMonth,
      'couple'
    );
    instOccurrences.forEach(instOcc => {
      if (instOcc.alreadyInExpenses) return;
      if (instOcc.isExcludedFromMonthlyBudget) return;
      const catKey = mapToCanonicalCategoryKey(instOcc.category);
      spentCentsByCat[catKey] += instOcc.effectiveCents;
    });

    (Object.keys(CATEGORIES_BASE) as CategoryKey[]).forEach(catKey => {
      const cat = res[catKey];
      cat.spent = roundMoney(spentCentsByCat[catKey] / 100);
      cat.remaining = roundMoney(cat.budget - cat.spent);
      cat.percentageUsed = cat.budget > 0 ? Math.round((cat.spent / cat.budget) * 100) : 0;
      cat.isOver = cat.spent > cat.budget;
    });

    return res;
  }, [activeCompetenceBudgetPlan, state.categoryPercentages, reinforcementSummary, totalIncome, state.expenses, state.keywordRules, state.installments, activeInstallments, activeLifeTier, bonusShiftCalculation, state.currentMonth]);

  const blownCategories = useMemo(() => {
    return (Object.keys(categoriesSpending) as CategoryKey[]).filter(k => categoriesSpending[k].isOver);
  }, [categoriesSpending]);

  const highestBlownCategory = useMemo(() => {
    if (blownCategories.length === 0) return null;
    const key = blownCategories[0];
    return {
      key,
      name: CATEGORIES_BASE[key].name,
      overAmount: categoriesSpending[key].spent - categoriesSpending[key].budget,
    };
  }, [blownCategories, categoriesSpending]);

  // Motor de Inteligência de Abastecimento e Pacing Semanal de Comida
  const foodPacingMetrics = useMemo(() => {
    const foodBudget = categoriesSpending.comida?.budget || 0;
    return calculateFoodPacingMetrics(state.expenses, state.currentMonth, foodBudget);
  }, [state.expenses, state.currentMonth, categoriesSpending.comida?.budget]);

  // Motor de Insights Preditivos e Proposição de Recompensas / Eficiência
  const aiPredictiveInsights = useMemo(() => {
    return generateAIPredictiveInsights({
      categoriesSpending,
      foodPacing: foodPacingMetrics,
      expenses: state.expenses,
      currentMonthKey: state.currentMonth,
      piggyBanks: state.piggyBanks,
      partner1Name: state.profile.partner1Name,
      partner2Name: state.profile.partner2Name,
      appliedInsights: state.appliedAIInsights || {},
    });
  }, [
    categoriesSpending,
    foodPacingMetrics,
    state.expenses,
    state.currentMonth,
    state.piggyBanks,
    state.profile.partner1Name,
    state.profile.partner2Name,
    state.appliedAIInsights,
  ]);

  // ==========================================
  // REFINAMENTO DO TETO MÁXIMO DE APORTE PARA INVESTIMENTOS:
  // Porcentagem de investimentos da faixa + sobras elegíveis de outros blocos (blindando contas fixas essenciais)
  // ==========================================
  const investmentCeiling = useMemo(() => {
    const invPct = displayedState.profile.investmentsPercentage ?? (activeLifeTier.percentages as any)['investimentos'] ?? 10;
    // PARTE FIXA: Se renda total for 0, base programada é 0. Caso contrário, aplica a % combinada.
    const programmedBase = activeCompetenceBudgetPlan?.categoryAmountsR$.investimentos ?? (totalIncome > 0 ? Math.round(totalIncome * (invPct / 100)) : 0);

    // Categorias variáveis elegíveis para sobras (Lazer, Alimentação fora/delivery, Profissional, Proteção)
    // MORADIA é categorizada como contas fixas essenciais já comprometidas e fica 100% BLINDADA.
    const eligibleSurplus = (['lazer', 'comida', 'profissional', 'protecao'] as CategoryKey[])
      .reduce((sum, key) => sum + Math.max(0, categoriesSpending[key]?.remaining || 0), 0);

    const shieldedFixedEssential = Math.max(0, categoriesSpending['moradia']?.remaining || 0);
    const suggestedCeiling = programmedBase + eligibleSurplus;

    return {
      programmedBase,
      eligibleSurplus,
      suggestedCeiling,
      shieldedFixedEssential,
      investmentsPercentage: invPct,
    };
  }, [displayedState.profile.investmentsPercentage, activeLifeTier, activeCompetenceBudgetPlan, totalIncome, categoriesSpending]);

  // TODO(Etapa 4): Migrar UI para v2.3 (Caixa Único — sem divisão customizada por despesa)
  const getExpenseSplit = useCallback((
    amount: number,
    paidBy: PaidBy
  ): {
    partner1Amount: number;
    partner2Amount: number;
    partner1Pct: number;
    partner2Pct: number;
    label: string;
    isSplit: boolean;
  } => {
    const totalCents = Math.round(amount * 100);

    if (paidBy === 'partner1') {
      return {
        partner1Amount: totalCents / 100,
        partner2Amount: 0,
        partner1Pct: 100,
        partner2Pct: 0,
        label: `${state.profile.partner1Name} (100%)`,
        isSplit: false,
      };
    }
    if (paidBy === 'partner2') {
      return {
        partner1Amount: 0,
        partner2Amount: totalCents / 100,
        partner1Pct: 0,
        partner2Pct: 100,
        label: `${state.profile.partner2Name} (100%)`,
        isSplit: false,
      };
    }
    // Caixa Único / Casal (50/50 apenas para leitura transitória até Etapa 4)
    const p1Cents = Math.round(totalCents / 2);
    const p2Cents = totalCents - p1Cents;
    return {
      partner1Amount: p1Cents / 100,
      partner2Amount: p2Cents / 100,
      partner1Pct: 50,
      partner2Pct: 50,
      label: 'Caixa Único (Casal)',
      isSplit: true,
    };
  }, [state.profile.partner1Name, state.profile.partner2Name]);

  const partner1ShareSpent = useMemo(() => {
    const cents = currentMonthExpenses.reduce((sum, exp) => {
      const split = apportionCentsByScope(
        toSafeCents(exp.amount, exp.amountCents),
        'partner1',
        exp.paidBy,
        exp.assignedTo
      );
      return sum + split.partner1Cents;
    }, 0);
    return roundMoney(cents / 100);
  }, [currentMonthExpenses]);

  const partner2ShareSpent = useMemo(() => {
    const cents = currentMonthExpenses.reduce((sum, exp) => {
      const split = apportionCentsByScope(
        toSafeCents(exp.amount, exp.amountCents),
        'partner2',
        exp.paidBy,
        exp.assignedTo
      );
      return sum + split.partner2Cents;
    }, 0);
    return roundMoney(cents / 100);
  }, [currentMonthExpenses]);

  const jointExpensesTotal = useMemo(() => {
    const cents = currentMonthExpenses
      .filter(exp => exp.paidBy === 'both' || exp.paidBy === 'casal' || exp.paidBy === 'couple')
      .reduce((sum, exp) => sum + toSafeCents(exp.amount, exp.amountCents), 0);
    return roundMoney(cents / 100);
  }, [currentMonthExpenses]);

  const partner1SoleExpensesTotal = useMemo(() => {
    const cents = currentMonthExpenses
      .filter(exp => exp.paidBy === 'partner1')
      .reduce((sum, exp) => sum + toSafeCents(exp.amount, exp.amountCents), 0);
    return roundMoney(cents / 100);
  }, [currentMonthExpenses]);

  const partner2SoleExpensesTotal = useMemo(() => {
    const cents = currentMonthExpenses
      .filter(exp => exp.paidBy === 'partner2')
      .reduce((sum, exp) => sum + toSafeCents(exp.amount, exp.amountCents), 0);
    return roundMoney(cents / 100);
  }, [currentMonthExpenses]);

  // Três Totais Canônicos: Econômico Total (competência), Consumo do Orçamento Rotineiro (competência) e Saída de Caixa (data civil)
  const monthlySpendingTotals = useMemo(() => {
    const parentIdsWithSplits = new Set(
      state.expenses.filter(e => e.splits && e.splits.length > 0).map(e => e.id)
    );
    let totalManualCents = 0;
    let routineManualCents = 0;
    let cashOutflowCents = 0;

    state.expenses.forEach(exp => {
      if (!exp || (exp.splitParentId && parentIdsWithSplits.has(exp.splitParentId))) return;
      const slices = projectCanonicalExpenseSlices(exp, {
        keywordRules: state.keywordRules,
        installments: state.installments,
      });
      slices.forEach(slice => {
        if (slice.competenceMonth === state.currentMonth) {
          totalManualCents += slice.amountCents;
          if (!slice.isExcludedFromMonthlyBudget && slice.fundingSource === 'month_budget') {
            routineManualCents += slice.amountCents;
          }
        }
        if (
          slice.cashMonth === state.currentMonth &&
          (slice.paymentMethod === 'pix' || slice.paymentMethod === 'debit' || slice.paymentMethod === 'cash')
        ) {
          cashOutflowCents += slice.amountCents;
        }
      });
    });

    const instOccurrences = projectInstallmentOccurrencesForCompetence(
      { installments: activeInstallments, expenses: state.expenses },
      state.currentMonth,
      'couple'
    );
    const totalInstallmentsUncountedCents = instOccurrences.reduce(
      (sum, instOcc) => (instOcc.alreadyInExpenses ? sum : sum + instOcc.effectiveCents),
      0
    );

    return {
      totalEconomicSpent: roundMoney((totalManualCents + totalInstallmentsUncountedCents) / 100),
      budgetConsumedSpent: roundMoney((routineManualCents + totalInstallmentsUncountedCents) / 100),
      cashOutflowSpent: roundMoney(cashOutflowCents / 100),
    };
  }, [state.expenses, state.keywordRules, state.installments, activeInstallments, state.currentMonth]);

  // Intelligent Couple Audit & Duplication Detection
  const detectedDuplicates = useMemo(() => {
    return detectDuplicateExpenses(state.expenses);
  }, [state.expenses]);

  const predictiveBurnAlerts = useMemo(() => {
    return calculatePredictiveBurnRates({
      categoriesSpending,
      currentMonth: state.currentMonth,
    });
  }, [categoriesSpending, state.currentMonth]);

  const resolveDuplicateMerge = useCallback((primaryId: string, duplicateIdsToDelete: string[]) => {
    setState(prev => {
      const toDelete = new Set(duplicateIdsToDelete.filter(id => id !== primaryId));
      const filtered = prev.expenses.filter(e => e.id === primaryId || !toDelete.has(e.id));
      return {
        ...prev,
        expenses: filtered,
      };
    });
    triggerCelebration();
  }, [triggerCelebration]);

  const totalSpent = useMemo(() => {
    return Object.values(categoriesSpending).reduce((sum, c) => sum + c.spent, 0);
  }, [categoriesSpending]);

  const totalBudget = useMemo(() => {
    const invPct = displayedState.profile.investmentsPercentage !== undefined
      ? displayedState.profile.investmentsPercentage
      : (activeLifeTier.percentages.investimentos ?? 20);
    return activeCompetenceBudgetPlan
      ? (['moradia', 'transporte', 'comida', 'lazer', 'protecao', 'profissional'] as CategoryKey[]).reduce((sum, key) => sum + activeCompetenceBudgetPlan.categoryAmountsR$[key], 0)
      : (totalIncome * (100 - invPct)) / 100;
  }, [totalIncome, activeLifeTier, displayedState.profile.investmentsPercentage, activeCompetenceBudgetPlan]);

  const freeFlowingAmount = useMemo(() => {
    return Math.max(0, totalBudget - totalSpent);
  }, [totalBudget, totalSpent]);

  const displayedTotalSpent = useMemo(() => {
    if (viewMode === 'partner1') return partner1ShareSpent;
    if (viewMode === 'partner2') return partner2ShareSpent;
    return totalSpent;
  }, [viewMode, partner1ShareSpent, partner2ShareSpent, totalSpent]);

  const displayedRemaining = useMemo(() => {
    return Math.max(0, displayedIncome - displayedTotalSpent);
  }, [displayedIncome, displayedTotalSpent]);

  const totalSavedInPiggyBanks = useMemo(() => {
    return state.piggyBanks.reduce((sum, p) => sum + p.currentAmount, 0);
  }, [state.piggyBanks]);

  const totalMonthlyPiggyDeposits = useMemo(() => {
    return state.piggyBanks.reduce((sum, p) => sum + p.monthlyDeposit, 0);
  }, [state.piggyBanks]);

  const isOverBudget = totalSpent > totalBudget;

  const isCustomizedPercentages = useMemo(() => {
    if (state.isCustomizedPercentages) return true;
    const tierPcts = activeLifeTier.percentages;
    const pcts = displayedState.categoryPercentages || {};
    const invPct = displayedState.profile.investmentsPercentage !== undefined ? displayedState.profile.investmentsPercentage : tierPcts.investimentos;
    if (invPct !== tierPcts.investimentos) return true;
    for (const key of ['moradia', 'comida', 'lazer', 'protecao', 'profissional'] as CategoryKey[]) {
      if (pcts[key] !== undefined && pcts[key] !== tierPcts[key]) {
        return true;
      }
    }
    return false;
  }, [state.isCustomizedPercentages, displayedState.categoryPercentages, displayedState.profile.investmentsPercentage, activeLifeTier]);

  const customizedCategoriesMap = useMemo(() => {
    const tierPcts = activeLifeTier.percentages;
    const pcts = displayedState.categoryPercentages || {};
    const map: Record<string, { recommendedPct: number; currentPct: number; isCustom: boolean }> = {};

    (['moradia', 'comida', 'lazer', 'protecao', 'profissional'] as CategoryKey[]).forEach(key => {
      const rec = tierPcts[key];
      const cur = pcts[key] !== undefined ? pcts[key] : rec;
      map[key] = {
        recommendedPct: rec,
        currentPct: cur,
        isCustom: cur !== rec,
      };
    });

    const invRec = tierPcts.investimentos;
    const invCur = displayedState.profile.investmentsPercentage !== undefined ? displayedState.profile.investmentsPercentage : invRec;
    map['investimentos'] = {
      recommendedPct: invRec,
      currentPct: invCur,
      isCustom: invCur !== invRec,
    };

    return map;
  }, [activeLifeTier, displayedState.categoryPercentages, displayedState.profile.investmentsPercentage]);

  const pendingTierChangePrompt = useMemo(() => {
    if (!state.lastAcknowledgedTierKey) return null;
    if (state.lastAcknowledgedTierKey !== activeLifeTier.key && isCustomizedPercentages) {
      return {
        oldTierKey: state.lastAcknowledgedTierKey,
        oldTier: LIFE_TIERS[state.lastAcknowledgedTierKey],
        newTier: activeLifeTier,
      };
    }
    return null;
  }, [state.lastAcknowledgedTierKey, activeLifeTier, isCustomizedPercentages]);

  const categories: Record<CategoryKey, CategoryInfo> = useMemo(() => {
    const res = {} as Record<CategoryKey, CategoryInfo>;
    (Object.keys(CATEGORIES_BASE) as CategoryKey[]).forEach(key => {
      const base = CATEGORIES_BASE[key];
      const pct = (displayedState.categoryPercentages && displayedState.categoryPercentages[key] !== undefined)
        ? displayedState.categoryPercentages[key]
        : (activeLifeTier.percentages[key] || 0);
      const budget = activeCompetenceBudgetPlan?.categoryAmountsR$[key] ?? (totalIncome * pct) / 100;
      res[key] = {
        key,
        ...base,
        percentage: pct,
        budget,
      };
    });
    return res;
  }, [activeLifeTier, displayedState.categoryPercentages, activeCompetenceBudgetPlan, totalIncome]);

  const monthlyFixedExpensesAvg = useMemo(() => {
    const moradiaPct = (displayedState.categoryPercentages && displayedState.categoryPercentages.moradia !== undefined)
      ? displayedState.categoryPercentages.moradia
      : (activeLifeTier.percentages.moradia || 30);
    const transportePct = (displayedState.categoryPercentages && displayedState.categoryPercentages.transporte !== undefined)
      ? displayedState.categoryPercentages.transporte
      : (activeLifeTier.percentages.transporte || 10);
    const comidaPct = (displayedState.categoryPercentages && displayedState.categoryPercentages.comida !== undefined)
      ? displayedState.categoryPercentages.comida
      : (activeLifeTier.percentages.comida || 15);
    const protecaoPct = (displayedState.categoryPercentages && displayedState.categoryPercentages.protecao !== undefined)
      ? displayedState.categoryPercentages.protecao
      : (activeLifeTier.percentages.protecao || 10);

    const moradiaBudget = (totalIncome * moradiaPct) / 100;
    const transporteBudget = (totalIncome * transportePct) / 100;
    const comidaBudget = (totalIncome * comidaPct) / 100;
    const protecaoBudget = (totalIncome * protecaoPct) / 100;
    return moradiaBudget + transporteBudget + comidaBudget + protecaoBudget;
  }, [totalIncome, activeLifeTier, displayedState.categoryPercentages]);

  // TODO(Etapa 4-5): Migrar UI para consumir shieldEngine diretamente (piso 4 meses / teto 10 meses)
  const shieldMetricsV23 = useMemo(() => {
    const targetMonths = state.profile.emergencyReserveMonthsTarget ?? 10;
    return calculateShieldMetrics({
      cycles: [
        {
          housingTotal: monthlyFixedExpensesAvg,
          essentialFixedTotal: 0,
          installmentsTotal: 0,
        },
      ],
      currentShieldBalance: state.protectionCurrentAmount || 0,
      shieldFloorMonths: 4,
      shieldTargetMonths: targetMonths,
    });
  }, [monthlyFixedExpensesAvg, state.protectionCurrentAmount, state.profile.emergencyReserveMonthsTarget]);

  const autoCalculatedProtectionTarget = shieldMetricsV23.shieldTargetAmount;

  // Piso Intocável de Segurança (4 meses de custos essenciais reais via shieldEngine)
  const emergencyReserveFloorAmount = shieldMetricsV23.shieldFloorAmount;

  // Excesso Alavancável para Objetivos ou Compras Estratégicas à Vista (saldo acima do piso)
  const emergencyReserveExcessAmount = shieldMetricsV23.usableFatAmount;

  // Historical 6 Months Trends
  const historicalTrends: MonthTrendRecord[] = useMemo(() => {
    const months = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
    const labels = ['Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out'];
    return months.map((mKey, idx) => {
      const isCur = mKey === state.currentMonth;
      if (isCur) {
        return {
          monthKey: mKey,
          label: labels[idx],
          spending: {
            moradia: categoriesSpending.moradia.spent,
            transporte: categoriesSpending.transporte.spent,
            comida: categoriesSpending.comida.spent,
            lazer: categoriesSpending.lazer.spent,
            protecao: categoriesSpending.protecao.spent,
            profissional: categoriesSpending.profissional.spent,
          },
          total: totalSpent,
          budget: totalBudget,
        };
      }
      // Sample trend points
      const mult = 0.85 + idx * 0.03;
      return {
        monthKey: mKey,
        label: labels[idx],
        spending: {
          moradia: 5500 * mult,
          transporte: 1600 * mult,
          comida: 3200 * mult,
          lazer: 2400 * mult,
          protecao: 1900 * mult,
          profissional: 1800 * mult,
        },
        total: Math.round(16400 * mult),
        budget: totalBudget,
      };
    });
  }, [state.currentMonth, categoriesSpending, totalSpent, totalBudget]);

  // ==========================================
  // ACTIONS: MEU PLUGGY & KEYWORD CATEGORIZATION
  // ==========================================
  const autoCategorizeDescription = (description: string) => {
    return categorizeTransaction(description, state.keywordRules || DEFAULT_KEYWORD_RULES);
  };

  const updatePluggyAccount = (id: string, updates: Partial<PluggyBankConnection>) => {
    setState(prev => ({
      ...prev,
      pluggyAccounts: (prev.pluggyAccounts || []).map(acc => (acc.id === id ? { ...acc, ...updates } : acc)),
    }));
  };

  const addPluggyAccount = (account: Omit<PluggyBankConnection, 'id'>) => {
    const newAcc: PluggyBankConnection = {
      ...account,
      id: 'pluggy-account:' + account.accountId,
    };
    setState(prev => ({
      ...prev,
      pluggyAccounts: [...(prev.pluggyAccounts || []).filter(a => a.accountId !== account.accountId), newAcc],
    }));
  };

  const removePluggyAccount = (id: string) => {
    setState(prev => ({
      ...prev,
      pluggyAccounts: (prev.pluggyAccounts || []).filter(acc => acc.id !== id),
    }));
  };

  const syncPluggyData = async () => {
    // Etapa 3 (Protocolo A.0): Sincronizacao bancaria 100% offline via importacao CSV client-side.
    setIsSyncingBanks(true);
    try {
      setState(prev => ({
        ...prev,
        notifications: [
          {
            id: `csv-import-hint:${Date.now()}`,
            title: 'Importação CSV offline ativa',
            message: 'Use o importador de extrato CSV no botão Importar Extrato para processar lançamentos localmente no navegador.',
            timestamp: 'Agora',
            type: 'info' as const,
            isRead: false,
          },
          ...prev.notifications.filter(n => !n.id.startsWith('csv-import-hint:')),
        ],
      }));
    } finally {
      setIsSyncingBanks(false);
    }
  };

  const importStatement = (items: BankImportedTransaction[]) => setState(prev => {
    const existing = new Set((prev.bankImportedTransactions || []).map(item => item.id));
    return { ...prev, bankImportedTransactions: [...(prev.bankImportedTransactions || []), ...items.filter(item => !existing.has(item.id) && !prev.expenses.some(e => e.id === item.id) && !prev.incomes.some(i => i.id === item.id))] };
  });
  const reviewBankTransaction = (id: string, classification: 'expense' | 'income' | 'internal_transfer', category: CategoryKey = 'lazer') => {
    setState(prev => {
      const transaction = prev.bankImportedTransactions?.find(t => t.id === id);
      if (!transaction || transaction.status !== 'pending') return prev;
      const expenses = [...prev.expenses];
      const incomes = [...prev.incomes];
      if (classification === 'income' && transaction.direction !== 'credit') throw new Error('Um débito não pode ser classificado como receita.');
      if (classification === 'expense' && transaction.direction !== 'debit') throw new Error('Um crédito não pode ser classificado como despesa.');
      if (classification === 'income' && !incomes.some(i => i.id === id)) incomes.push({ id, amount: transaction.amount, date: transaction.date, description: transaction.description, recipient: transaction.owner, type: 'outro' });
      if (classification === 'expense' && !expenses.some(e => e.id === id)) expenses.push({ id, amount: transaction.amount, date: transaction.date, description: transaction.description, paidBy: transaction.owner, category, triageDone: true });
      return { ...prev, expenses, incomes, bankImportedTransactions: prev.bankImportedTransactions!.map(t => t.id === id ? { ...t, status: classification } : t) };
    });
  };

  const updateFiscalProfile = (partner: 'partner1' | 'partner2', fiscal: Partial<FiscalProfile>) => {
    setState(prev => ({
      ...prev,
      profile: {
        ...prev.profile,
        [partner === 'partner1' ? 'partner1Fiscal' : 'partner2Fiscal']: {
          ...(prev.profile[partner === 'partner1' ? 'partner1Fiscal' : 'partner2Fiscal'] || {}),
          ...fiscal,
        },
      },
    }));
  };

  const confirmPendingIncome = (
    confirmationId: string,
    classification: IncomeSourceClassification,
    customTaxRate?: number,
    rememberRule: boolean = true
  ) => {
    const confirmation = (state.pendingConfirmations || []).find(c => c.id === confirmationId);
    if (!confirmation) return;

    let netAmount = confirmation.amount;
    let descriptionNote = '';

    if (classification === 'pj_gross') {
      const taxRate =
        customTaxRate ??
        (confirmation.recipient === 'partner2'
          ? state.profile.partner2Fiscal?.cnpjTaxRate
          : state.profile.partner1Fiscal?.cnpjTaxRate) ??
        6;
      const calc = calculateNetLiquidFromGross(confirmation.amount, taxRate, 0);
      netAmount = calc.netLiquid;
      descriptionNote = `(Bruto: ${formatCurrency(confirmation.amount)} - ${taxRate}% Simples)`;
    }

    // Se for transferência interna ou reembolso, NÃO entra como renda
    if (classification !== 'internal_transfer' && classification !== 'reimbursement') {
      const newIncome: IncomeItem = {
        id: `inc-${Date.now()}`,
        description: `${confirmation.sourceName} ${descriptionNote}`.trim(),
        amount: netAmount,
        date: confirmation.date || new Date().toISOString().split('T')[0],
        recipient: confirmation.recipient,
        type: classification === 'pj_gross' ? 'outro' : 'salario',
      };

      setState(prev => ({
        ...prev,
        incomes: [newIncome, ...prev.incomes],
      }));
    }

    // Memoriza a regra para automatizar fontes futuras
    if (rememberRule) {
      const newRule: IncomeSourceRule = {
        id: `rule-src-${Date.now()}`,
        sourceName: confirmation.sourceName,
        sourceTaxNumber: confirmation.sourceTaxNumber,
        classification,
        customTaxRate,
        partner: confirmation.recipient,
        createdAt: new Date().toISOString(),
      };

      setState(prev => ({
        ...prev,
        incomeSourceRules: [
          newRule,
          ...(prev.incomeSourceRules || []).filter(
            r => r.sourceName.toLowerCase() !== confirmation.sourceName.toLowerCase()
          ),
        ],
      }));
    }

    // Remove a pendência e adiciona notificação
    setState(prev => ({
      ...prev,
      pendingConfirmations: (prev.pendingConfirmations || []).filter(c => c.id !== confirmationId),
      notifications: [
        {
          id: `notif-inc-conf-${Date.now()}`,
          title: classification === 'internal_transfer' ? 'Movimentação Interna Registrada' : 'Renda Líquida Confirmada! 💼',
          message:
            classification === 'internal_transfer'
              ? `O recebimento de ${formatCurrency(confirmation.amount)} foi classificado como movimentação interna entre contas do casal e não alterou a faixa de renda.`
              : `O recebimento de ${formatCurrency(confirmation.amount)} foi classificado e ${formatCurrency(netAmount)} líquidos foram computados na ${activeLifeTier.name}.`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        },
        ...prev.notifications,
      ],
    }));

    triggerCelebration();
  };

  const dismissPendingIncome = (confirmationId: string) => {
    setState(prev => ({
      ...prev,
      pendingConfirmations: (prev.pendingConfirmations || []).filter(c => c.id !== confirmationId),
    }));
  };

  const addIncomeSourceRule = (rule: Omit<IncomeSourceRule, 'id' | 'createdAt'>) => {
    const newRule: IncomeSourceRule = {
      ...rule,
      id: `rule-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState(prev => ({
      ...prev,
      incomeSourceRules: [newRule, ...(prev.incomeSourceRules || [])],
    }));
  };

  const removeIncomeSourceRule = (id: string) => {
    setState(prev => ({
      ...prev,
      incomeSourceRules: (prev.incomeSourceRules || []).filter(r => r.id !== id),
    }));
  };

  const simulateNewDepositConfirmation = (amount: number = 8500, sourceName: string = 'Hospital Sírio-Libanês') => {
    const newConf: PendingIncomeConfirmation = {
      id: `conf-${Date.now()}`,
      amount,
      sourceName,
      date: new Date().toISOString().split('T')[0],
      recipient: 'partner1',
      suggestedClassification: 'pj_gross',
    };
    setState(prev => ({
      ...prev,
      pendingConfirmations: [newConf, ...(prev.pendingConfirmations || [])],
    }));
  };

  const updateKeywordRules = (rules: CategoryKeywordRule[]) => {
    setState(prev => ({ ...prev, keywordRules: rules }));
  };

  const addKeywordRule = (rule: Omit<CategoryKeywordRule, 'id'>) => {
    const newRule: CategoryKeywordRule = {
      ...rule,
      id: `kw-${Date.now()}`,
    };
    setState(prev => ({
      ...prev,
      keywordRules: [...(prev.keywordRules || DEFAULT_KEYWORD_RULES), newRule],
    }));
  };

  const removeKeywordRule = (id: string) => {
    setState(prev => ({
      ...prev,
      keywordRules: (prev.keywordRules || DEFAULT_KEYWORD_RULES).filter(r => r.id !== id),
    }));
  };

  const dismissSubscription = (id: string) => {
    setState(prev => ({
      ...prev,
      detectedSubscriptions: (prev.detectedSubscriptions || []).map(sub =>
        sub.id === id ? { ...sub, status: 'dismissed' } : sub
      ),
    }));
  };

  const confirmSubscriptionAsExpense = (id: string) => {
    const sub = (state.detectedSubscriptions || []).find(s => s.id === id);
    if (!sub) return;

    const newExp: ExpenseItem = {
      id: `exp-sub-${Date.now()}`,
      description: `${sub.merchant} (Assinatura)`,
      amount: sub.amount,
      category: sub.category,
      date: new Date().toISOString().slice(0, 10),
      paidBy: 'both',
      bankName: 'Meu Pluggy Auto',
    };

    setState(prev => ({
      ...prev,
      expenses: [newExp, ...prev.expenses],
      detectedSubscriptions: (prev.detectedSubscriptions || []).map(s =>
        s.id === id ? { ...s, status: 'active' } : s
      ),
      notifications: [
        {
          id: `notif-sub-conf-${Date.now()}`,
          title: 'Assinatura Confirmada!',
          message: `A assinatura ${sub.merchant} de R$ ${sub.amount.toFixed(2)} foi inserida nos gastos do mês.`,
          timestamp: 'Agora',
          type: 'success',
          isRead: false,
        },
        ...prev.notifications,
      ],
    }));
    triggerCelebration();
  };

  const addSubscription = (sub: Omit<DetectedSubscription, 'id'>) => {
    const newSub: DetectedSubscription = {
      ...sub,
      id: `sub-${Date.now()}`,
      status: sub.status || 'active',
    };
    setState(prev => ({
      ...prev,
      detectedSubscriptions: [newSub, ...(prev.detectedSubscriptions || [])],
    }));
    triggerCelebration();
  };

  const removeSubscription = (id: string) => {
    setState(prev => ({
      ...prev,
      detectedSubscriptions: (prev.detectedSubscriptions || []).filter(s => s.id !== id),
    }));
  };

  // ==========================================
  // UNIFIED TRANSACTIONAL COMMAND DISPATCHER
  // ==========================================
  const getCommandAuthorUid = () => currentUser?.uid || 'local-user';
  const getCommandScope = (): 'couple' | 'partner1' | 'partner2' =>
    viewMode === 'partner1' ? 'partner1' : viewMode === 'partner2' ? 'partner2' : 'couple';

  const commitCommandTransition = (
    builder: (snapshot: AppState) => FinancialCommandResult,
    onCommitted?: (res: FinancialCommandResult, preSnapshot: AppState) => AppState | void
  ): FinancialCommandResult => {
    const preSnapshot = stateRef.current;
    const res = builder(preSnapshot);
    if (res.status !== 'success') {
      const err = new Error(res.message);
      (err as Error & { code?: string }).code = res.reasonCode;
      throw err;
    }

    let nextLocalState = res.state;
    if (res.touchedEntities?.protectionUpdated) {
      nextLocalState = {
        ...nextLocalState,
        isProtectionComplete: nextLocalState.protectionCurrentAmount >= autoCalculatedProtectionTarget,
      };
    }

    const decoratedState = onCommitted?.(res, preSnapshot) || nextLocalState;
    const mergedResult: FinancialCommandResult = { ...res, state: decoratedState };

    stateRef.current = decoratedState;
    setState(decoratedState);

    const isCloudSession =
      Boolean(coupleAccount?.id && currentUser && !currentUser.isAnonymous && entityReady.current);

    if (isCloudSession && coupleAccount?.id && mergedResult.touchedEntities) {
      const generation = sessionGeneration.current;
      const coupleId = coupleAccount.id;
      const uid = currentUser!.uid;
      setIsEntitySaving(true);
      setIsEntityConfirmed(false);
      inFlightTxCountRef.current += 1;

      void commitFinancialCommandTransaction(db, coupleId, mergedResult, preSnapshot, {
        reserveFloorR$: emergencyReserveFloorAmount,
        isActive: () => generation === sessionGeneration.current && auth.currentUser?.uid === uid,
      })
        .then((outcome) => {
          inFlightTxCountRef.current = Math.max(0, inFlightTxCountRef.current - 1);
          if (generation !== sessionGeneration.current) return;
          setIsEntitySaving(false);

          if (outcome.status !== 'success') {
            // Falha/conflito na transação: reverte estado local e preserva histórico/saldos íntegros
            const failNotif: AppNotification = {
              id: `notif-tx-fail-${Date.now()}`,
              title: 'Operação não confirmada na nuvem',
              message: outcome.message,
              timestamp: 'Agora mesmo',
              type: 'alert',
              isRead: false,
            };
            const revertedState: AppState = {
              ...preSnapshot,
              notifications: [failNotif, ...preSnapshot.notifications],
            };
            stateRef.current = revertedState;
            setState(revertedState);
            setIsEntityConfirmed(false);
            setSyncConflict(outcome.message);
            return;
          }

          // Atualiza baseline com os documentos confirmados pela transação para impedir reenvio/duplo débito no autosave
          const nextBaseline = { ...entityBaseline.current };
          for (const item of outcome.writtenEntities) {
            const list = nextBaseline[item.field] ? [...nextBaseline[item.field]!] : [];
            const idx = list.findIndex((r) => r.id === item.id);
            if (item.after) {
              if (idx >= 0) list[idx] = item.after;
              else list.push(item.after);
            } else if (idx >= 0) {
              list.splice(idx, 1);
            }
            nextBaseline[item.field] = list;
          }
          entityBaseline.current = nextBaseline;

          if (outcome.committedState.financialOperations !== decoratedState.financialOperations) {
            setState((curr) => ({
              ...curr,
              financialOperations: outcome.committedState.financialOperations,
            }));
          }
          setIsEntityConfirmed(true);
        })
        .catch((err) => {
          inFlightTxCountRef.current = Math.max(0, inFlightTxCountRef.current - 1);
          if (generation !== sessionGeneration.current) return;
          stateRef.current = preSnapshot;
          setState(preSnapshot);
          setIsEntitySaving(false);
          setIsEntityConfirmed(false);
          setSyncConflict(err?.message || 'Falha ao confirmar operação financeira na nuvem.');
        });
    }

    return mergedResult;
  };

  // ==========================================
  // EXPENSES, INCOMES, INSTALLMENTS & PIGGYBANKS
  // ==========================================
  // ACTIONS: EXPENSES (CRIAR E EDITAR)
  // ==========================================
  const syncBillReserveRef = useRef<(expense: ExpenseItem | null, deletedId?: string) => void>(
    () => {}
  );
  const syncInstallmentV23Ref = useRef<{
    syncFromLegacy: (inst: InstallmentPurchase) => void;
    deleteById: (id: string) => void;
  }>({
    syncFromLegacy: () => {},
    deleteById: () => {},
  });

  const addExpense = (expense: Omit<ExpenseItem, 'id'>) => {
    const desc = (expense.description || '').trim();
    let finalCat = expense.category;
    let finalSub = expense.subcategory;
    if (desc) {
      const match = autoCategorizeDescription(desc);
      if (match.matchedKeyword) {
        if (!finalCat) {
          finalCat = match.category;
          if (!finalSub) finalSub = match.subcategory;
        } else if (!finalSub && match.category === finalCat) {
          finalSub = match.subcategory;
        }
      }
    }

    const res = commitCommandTransition(
      (snap) =>
        executeExpenseCreateCommand(
          snap,
          {
            ...expense,
            description: desc,
            category: finalCat,
            subcategory: finalSub,
          },
          {
            authoredByUid: getCommandAuthorUid(),
            scope: getCommandScope(),
            reserveFloorR$: emergencyReserveFloorAmount,
          }
        ),
      (cmdRes) => {
        const created = cmdRes.expense;
        if (!created || cmdRes.idempotentReplay) return cmdRes.state;
        const nextNotifications = [...cmdRes.state.notifications];
        const catInfo = getCategoryInfo(created.category);
        const fundingSource = created.fundingSource || 'month_budget';

        if (created.isExcludedFromMonthlyBudget) {
          const sourceLabel =
            fundingSource === 'reserve_excess'
              ? 'Excesso da Reserva de Proteção'
              : fundingSource === 'piggy_bank'
              ? (created.fundingGoalName || 'Caixinha de Objetivo')
              : 'Mesada Individual';

          nextNotifications.unshift({
            id: `notif-exp-strat-${Date.now()}`,
            title: 'Gasto Estratégico Registrado 🎯',
            message: `"${created.description}" (R$ ${created.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) saiu de ${sourceLabel}. A margem da categoria ${catInfo.name} continua 100% protegida para o dia a dia!`,
            timestamp: 'Agora mesmo',
            type: 'success',
            isRead: false,
          });
        } else if (created.amount >= 1000) {
          nextNotifications.unshift({
            id: `notif-exp-${Date.now()}`,
            title: 'Gasto Relevante Registrado 💳',
            message: `"${created.description}" no valor de R$ ${created.amount.toLocaleString('pt-BR')} foi adicionado em ${catInfo.name}.`,
            timestamp: 'Agora mesmo',
            type: 'info',
            isRead: false,
            category: created.category,
            amount: created.amount,
          });
        }

        return {
          ...cmdRes.state,
          notifications: nextNotifications,
        };
      }
    );

    if (!res.idempotentReplay) {
      if (res.expense) {
        syncBillReserveRef.current(res.expense, res.expense.id);
      }
      triggerCelebration();
    }
  };

  const updateExpense = (id: string, updatedFields: Partial<ExpenseItem>) => {
    editExpense(id, updatedFields);
  };

  const deleteExpense = (id: string) => {
    if (!stateRef.current.expenses.some((e) => e.id === id)) return;
    commitCommandTransition((snap) =>
      executeExpenseDeleteCommand(snap, id, {
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
        reserveFloorR$: emergencyReserveFloorAmount,
      })
    );
    syncBillReserveRef.current(null, id);
  };

  // ==========================================
  // TRIAGEM OMNIPRESENTE & INTENÇÕES ESTRATÉGICAS
  // ==========================================
  const addStrategicIntent = (intent: Omit<StrategicSpendingIntent, 'id' | 'createdAt' | 'status'>) => {
    const newIntent: StrategicSpendingIntent = {
      ...intent,
      id: `intent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    setState(prev => {
      const sourceLabel =
        newIntent.targetSource === 'reserve_excess'
          ? 'Excesso da Reserva de Proteção'
          : newIntent.targetSource === 'piggy_bank'
          ? (newIntent.targetGoalName || 'Caixinha de Objetivo')
          : 'Orçamento do Mês';

      const notif: AppNotification = {
        id: `notif-intent-add-${Date.now()}`,
        title: 'Intenção Estratégica Cadastrada! 🎯✨',
        message: `O gasto planejado "${newIntent.title}" (R$ ${newIntent.estimatedAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) foi registrado para sair de ${sourceLabel}. Quando a compra passar no extrato, ela será reconciliada automaticamente sem afetar o teto do mês!`,
        timestamp: 'Agora mesmo',
        type: 'success',
        isRead: false,
      };

      return {
        ...prev,
        strategicIntents: [newIntent, ...(prev.strategicIntents || [])],
        notifications: [notif, ...prev.notifications],
      };
    });

    triggerCelebration();
  };

  const updateStrategicIntent = (id: string, updates: Partial<StrategicSpendingIntent>) => {
    setState(prev => ({
      ...prev,
      strategicIntents: (prev.strategicIntents || []).map(i => (i.id === id ? { ...i, ...updates } : i)),
    }));
  };

  const deleteStrategicIntent = (id: string) => {
    setState(prev => ({
      ...prev,
      strategicIntents: (prev.strategicIntents || []).filter(i => i.id !== id),
    }));
  };

  const reconcileExpenseWithIntent = (expenseId: string, intentId: string) => {
    const res = commitCommandTransition(
      (snap) =>
        executeReconcileIntentCommand(snap, expenseId, intentId, {
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
          reserveFloorR$: emergencyReserveFloorAmount,
        }),
      (cmdRes, preSnap) => {
        if (cmdRes.idempotentReplay || !cmdRes.expense) return cmdRes.state;
        const targetIntent = (preSnap.strategicIntents || []).find((i) => i.id === intentId);
        if (!targetIntent) return cmdRes.state;
        const notif: AppNotification = {
          id: `notif-reconciled-${Date.now()}`,
          title: 'Reconciliação Automática Concluída! 🎯✨',
          message: `A compra "${cmdRes.expense.description}" (R$ ${cmdRes.expense.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}) foi vinculada à intenção "${targetIntent.title}". A margem da categoria ${CATEGORIES_BASE[targetIntent.category]?.name} permanece 100% protegida.`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        };
        return {
          ...cmdRes.state,
          notifications: [notif, ...cmdRes.state.notifications],
        };
      }
    );

    if (!res.idempotentReplay) {
      triggerCelebration();
    }
  };

  const updateExpenseTriage = (
    expenseId: string,
    triageData: {
      assignedTo?: 'couple' | 'partner1' | 'partner2';
      paymentMethod?: 'pix' | 'debit' | 'credit' | 'cash';
      fundingSource?: FundingSourceType;
      fundingGoalId?: string;
      fundingGoalName?: string;
      isExcludedFromMonthlyBudget?: boolean;
    }
  ) => {
    const res = commitCommandTransition(
      (snap) =>
        executeExpenseTriageCommand(snap, expenseId, triageData, {
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
          reserveFloorR$: emergencyReserveFloorAmount,
        }),
      (cmdRes) => {
        const updatedExp = cmdRes.expense;
        if (!updatedExp) return cmdRes.state;
        const newSource = updatedExp.fundingSource || 'month_budget';
        const sourceLabel =
          newSource === 'reserve_excess'
            ? 'Excesso da Reserva'
            : newSource === 'piggy_bank'
            ? (triageData.fundingGoalName || updatedExp.fundingGoalName || 'Caixinha de Objetivo')
            : newSource === 'personal_allowance'
            ? 'Mesada Individual'
            : 'Orçamento do Mês';

        const notif: AppNotification = {
          id: `notif-triage-${Date.now()}`,
          title: 'Triagem Concluída! 🏷️⚡',
          message: `A despesa "${updatedExp.description}" foi alocada em "${sourceLabel}". O orçamento da categoria foi ajustado automaticamente.`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        };

        return {
          ...cmdRes.state,
          notifications: [notif, ...cmdRes.state.notifications],
        };
      }
    );

    const updatedTriageExpense =
      res.expense || stateRef.current.expenses.find((e) => e.id === expenseId) || null;
    syncBillReserveRef.current(updatedTriageExpense, expenseId);

    triggerCelebration();
  };

  const addIncome = (income: (Omit<IncomeItem, 'id'> & { id?: string }) | IncomeItem): IncomeItem => {
    const canonicalId = income.id || `inc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newIncome: IncomeItem = {
      ...income,
      id: canonicalId,
    };
    setState(prev => ({
      ...prev,
      incomes: [newIncome, ...prev.incomes.filter(i => i.id !== canonicalId)],
    }));
    return newIncome;
  };

  const registerIncomeWithReconciliation = (
    incomeData: (Omit<IncomeItem, 'id'> & { id?: string }) | IncomeItem,
    shiftId?: string,
    reconcileAmount?: number,
    rememberHospitalRule?: boolean
  ): { income: IncomeItem; shiftReconciled?: boolean } => {
    const canonicalId = incomeData.id || `inc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newIncome: IncomeItem = {
      ...incomeData,
      id: canonicalId,
    };

    setState(prev => {
      const nextIncomes = [newIncome, ...prev.incomes.filter(i => i.id !== canonicalId)];
      let updatedShifts = prev.medicalShifts || [];
      let updatedLedgers = prev.shiftIncomeAllocations || [];
      let updatedRules = prev.hospitalMappingRules || DEFAULT_HOSPITAL_MAPPING_RULES;

      if (shiftId) {
        const targetShift = updatedShifts.find(s => s.id === shiftId);
        if (targetShift) {
          try {
            const ledgers = migrateLegacyShiftAllocations(updatedShifts, nextIncomes, updatedLedgers);
            const allocation = applyShiftAllocation(
              updatedShifts,
              nextIncomes,
              ledgers,
              shiftId,
              canonicalId,
              reconcileAmount
            );
            updatedShifts = allocation.shifts;
            updatedLedgers = allocation.ledgers;

            if (rememberHospitalRule) {
              const cleanDesc = newIncome.description.replace(/^(TED|DOC|PIX|TRANSF|CRED)\s+/i, '').trim();
              const keyword = cleanDesc.split(' ').slice(0, 3).join(' ') || targetShift.hospitalName;
              const newRule: HospitalIncomeMappingRule = {
                id: `rule-hosp-${Date.now()}`,
                hospitalName: targetShift.hospitalName,
                keywordPattern: keyword.toUpperCase(),
                partner: targetShift.partner,
                createdAt: new Date().toISOString(),
              };
              updatedRules = [newRule, ...updatedRules];
            }
          } catch (err) {
            console.warn('Erro ao conciliar plantão com receita atômica:', err);
          }
        }
      }

      return {
        ...prev,
        incomes: nextIncomes,
        medicalShifts: updatedShifts,
        shiftIncomeAllocations: updatedLedgers,
        hospitalMappingRules: updatedRules,
      };
    });

    triggerCelebration();
    return { income: newIncome, shiftReconciled: Boolean(shiftId) };
  };

  const deleteIncome = (id: string, forceUnlink = false) => {
    setState(prev => {
      const allocated = (prev.shiftIncomeAllocations || []).find(ledger => ledger.id === id);
      const linkedShifts = (prev.medicalShifts || []).filter(shift => shift.linkedIncomeId === id);

      if (!forceUnlink && ((allocated && Object.keys(allocated.allocations).length > 0) || linkedShifts.length > 0)) {
        return {
          ...prev,
          incomes: prev.incomes,
          notifications: [
            {
              id: 'linked-income:' + id,
              title: 'Recebimento vinculado a plantões',
              message: 'Este recebimento está vinculado a plantões médicos. Clique em Estornar no Extrato para desvincular e reabrir os plantões.',
              timestamp: 'Agora',
              type: 'alert' as const,
              isRead: false,
            },
            ...prev.notifications.filter(n => n.id !== 'linked-income:' + id),
          ],
        };
      }

      const updatedAllocations = (prev.shiftIncomeAllocations || []).filter(l => l.id !== id);

      // Revert or recalculate linked medical shifts based on remaining allocations
      const updatedShifts = (prev.medicalShifts || []).map(shift => {
        const hadAllocationInDeleted = Boolean(allocated && allocated.allocations[shift.id] !== undefined);
        if (shift.linkedIncomeId === id || hadAllocationInDeleted) {
          const remainingReceivedCents = updatedAllocations.reduce(
            (sum, l) => sum + (l.allocations[shift.id] || 0),
            0
          );
          const totalCents = Math.round((shift.netAmount ?? shift.grossAmount) * 100);
          const isFullyPaid = remainingReceivedCents >= totalCents && totalCents > 0;
          const remainingLinkedIncome = updatedAllocations.find(l => l.allocations[shift.id] !== undefined)?.id;

          return {
            ...shift,
            status: isFullyPaid ? ('received' as const) : ('pending' as const),
            linkedIncomeId: isFullyPaid ? shift.linkedIncomeId : remainingLinkedIncome,
          };
        }
        return shift;
      });

      return {
        ...prev,
        incomes: prev.incomes.filter(i => i.id !== id),
        medicalShifts: updatedShifts,
        shiftIncomeAllocations: updatedAllocations,
        notifications: linkedShifts.length > 0
          ? [
              {
                id: `notif-shift-unlinked-${Date.now()}`,
                title: 'Estorno de Depósito Médico 🩺',
                message: 'O recebimento de plantão foi removido e os plantões vinculados voltaram ao status pendente de recebimento.',
                timestamp: 'Agora mesmo',
                type: 'info' as const,
                isRead: false,
              },
              ...prev.notifications,
            ]
          : prev.notifications,
      };
    });
  };

  const addInstallment = (
    installment: Omit<InstallmentPurchase, 'id' | 'paidInstallmentsCount' | 'active'> & {
      paidInstallmentsCount?: number;
    }
  ): InstallmentPurchase => {
    // 1. Validate title
    const title = (installment.title || '').trim();
    if (!title) {
      throw new Error('Informe o nome/descrição do parcelamento.');
    }

    // 2. Validate totalAmount
    const totalAmount = Math.round(Number(installment.totalAmount) * 100) / 100;
    if (!Number.isFinite(totalAmount) || totalAmount <= 0 || totalAmount > 10000000) {
      throw new Error('Informe um valor total válido e maior que zero (até R$ 10.000.000).');
    }

    // 3. Validate installmentsCount
    const count = Number(installment.installmentsCount);
    if (!Number.isInteger(count) || count < 1 || count > 600) {
      throw new Error('A quantidade de parcelas deve ser um número inteiro entre 1 e 600.');
    }

    // 4. Validate dates & civil calendar
    const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const purchaseDate = installment.purchaseDate && /^\d{4}-\d{2}-\d{2}$/.test(installment.purchaseDate)
      ? installment.purchaseDate
      : todayStr;

    const dateObj = new Date(purchaseDate + 'T12:00:00Z');
    if (!Number.isFinite(dateObj.getTime()) || dateObj.toISOString().slice(0, 10) !== purchaseDate) {
      throw new Error(`Data civil inválida: "${purchaseDate}".`);
    }

    const startMonth = installment.startMonth && /^\d{4}-\d{2}$/.test(installment.startMonth)
      ? installment.startMonth
      : purchaseDate.slice(0, 7);

    const dueDay = installment.dueDay && Number.isInteger(installment.dueDay) && installment.dueDay >= 1 && installment.dueDay <= 31
      ? installment.dueDay
      : parseInt(purchaseDate.slice(8, 10), 10) || 10;

    // 5. Clean bankName (DO NOT auto-fill fake Itaú Personalité if empty/unspecified)
    const bankName = installment.bankName && installment.bankName.trim()
      ? installment.bankName.trim()
      : undefined;

    // 6. Infer categorization & nature if missing
    const catResult = autoCategorizeDescription(title);
    const nature = installment.nature || catResult.nature;
    const priority = installment.priority || catResult.priority;
    const policyMacroGroup = installment.policyMacroGroup || catResult.policyMacroGroup;

    // 7. Calculate exact calculatedInstallmentAmount for BRL display
    const calculatedInstallmentAmount = +(totalAmount / count).toFixed(2);

    // 8. Handle ongoing/legacy purchase paidInstallmentsCount
    const paidCount = Math.min(Math.max(0, installment.paidInstallmentsCount || 0), count);

    // 9. Idempotency Check by requestId
    const requestId = installment.requestId || `req-inst-${title}-${totalAmount}-${count}-${startMonth}`;
    const existingReq = state.installments.find(i => i.requestId === requestId);
    if (existingReq) {
      return existingReq;
    }

    const newId = `inst-${Date.now()}`;
    const draftPurchase: InstallmentPurchase = {
      id: newId,
      title,
      category: installment.category,
      type: installment.type || 'card_consumption',
      totalAmount,
      installmentsCount: count,
      installmentAmount: installment.installmentAmount || calculatedInstallmentAmount,
      startMonth,
      purchaseDate,
      dueDay,
      paidInstallmentsCount: paidCount,
      active: paidCount < count,
      paidBy: installment.paidBy || 'both',
      bankName,
      store: installment.store?.trim() || undefined,
      notes: installment.notes?.trim() || undefined,
      nature,
      priority,
      policyMacroGroup,
      totalCashAmount: installment.totalCashAmount,
      requestId,
    };

    // Initialize exact cent schedule occurrences
    const initialSchedule = buildInstallmentSchedule(draftPurchase, state.currentMonth);
    const initialOccurrenceRecords: Record<string, InstallmentOccurrenceRecord> = {};
    initialSchedule.forEach(occ => {
      initialOccurrenceRecords[occ.occurrenceId] = occ;
    });

    const newInstallment: InstallmentPurchase = {
      ...draftPurchase,
      occurrenceRecords: initialOccurrenceRecords,
    };

    const currentInstallmentsList = stateRef.current.installments;
    const recentDup = currentInstallmentsList.find(
      i =>
        i.title === newInstallment.title &&
        i.totalAmount === newInstallment.totalAmount &&
        i.installmentsCount === newInstallment.installmentsCount &&
        i.startMonth === newInstallment.startMonth &&
        Math.abs(parseInt(i.id.replace('inst-', ''), 10) - Date.now()) < 3000
    );
    if (recentDup) {
      return recentDup;
    }

    stateRef.current = {
      ...stateRef.current,
      installments: [newInstallment, ...currentInstallmentsList],
    };

    setState(prev => {
      const prevRecentDup = prev.installments.find(
        i =>
          i.title === newInstallment.title &&
          i.totalAmount === newInstallment.totalAmount &&
          i.installmentsCount === newInstallment.installmentsCount &&
          i.startMonth === newInstallment.startMonth &&
          Math.abs(parseInt(i.id.replace('inst-', ''), 10) - Date.now()) < 3000
      );
      if (prevRecentDup) return prev;

      const nextState = {
        ...prev,
        installments: [newInstallment, ...prev.installments],
      };
      stateRef.current = nextState;
      return nextState;
    });

    // Sincronizar imediatamente com v23InstallmentPlans (local + Firestore) com o mesmo id
    const startCycleId = monthKeyToCycleId(startMonth);
    const endCycleId = addCyclesToCycleId(startCycleId, count - 1);
    const mirroredPlan: InstallmentPlan = {
      id: newId,
      title,
      installmentAmount: newInstallment.installmentAmount,
      currentInstallment: Math.min(count, paidCount + 1),
      totalInstallments: count,
      startCycleId,
      endCycleId,
      importHash: requestId,
      ...(bankName ? { cardId: bankName } : {}),
      purchaseDate,
      ...(installment.archetype ? { archetype: installment.archetype } : {}),
      ...(installment.splitRatio ? { splitRatio: installment.splitRatio } : {}),
    };
    setV23LocalStore((prev) => ({
      ...prev,
      installmentPlans: [
        mirroredPlan,
        ...(prev.installmentPlans || []).filter((p) => p.id !== newId),
      ],
    }));
    if (isV23CloudActive && coupleAccount?.id) {
      setV23RemoteInstallments((prev) => [
        mirroredPlan,
        ...prev.filter((p) => p.id !== newId),
      ]);
      const { id: _docId, ...payloadWithoutId } = mirroredPlan;
      void persistInstallmentPlanRemote(db, coupleAccount.id, payloadWithoutId, newId).catch(
        () => {}
      );
    }

    return newInstallment;
  };

  const recordInstallmentPayment = (id: string, targetNumberOrId?: string | number) => {
    const currentInst = stateRef.current.installments.find((i) => i.id === id);
    const preResult = currentInst ? payOccurrence(currentInst, targetNumberOrId) : null;

    if (preResult && !preResult.alreadyPaid) {
      stateRef.current = {
        ...stateRef.current,
        installments: stateRef.current.installments.map((i) =>
          i.id === id ? preResult.updatedItem : i
        ),
      };
    }

    setState(prev => {
      const inst = prev.installments.find(i => i.id === id);
      if (!inst) return prev;

      const result = payOccurrence(inst, targetNumberOrId);
      if (result.alreadyPaid) {
        return prev;
      }

      const occurrence = result.paidOccurrence;
      const expenseDate = occurrence.paidAt || new Date().toISOString().slice(0, 10);
      const expenseId = `exp-inst-${inst.id}-${occurrence.installmentNumber}`;

      const hasExpense = prev.expenses.some(
        e =>
          e.id === expenseId ||
          (e.installmentId === inst.id && e.installmentIndex === occurrence.installmentNumber)
      );

      const nextExpenses = hasExpense
        ? prev.expenses
        : [
            {
              id: expenseId,
              description: `${inst.title} (${occurrence.installmentNumber}/${inst.installmentsCount})`,
              amount: occurrence.amountR$,
              date: expenseDate,
              paidBy: inst.paidBy,
              category: inst.category,
              nature: inst.nature || 'fixa',
              priority: inst.priority || 'essencial',
              policyMacroGroup: inst.policyMacroGroup || 'fixos',
              installmentId: inst.id,
              installmentIndex: occurrence.installmentNumber,
              triageDone: true,
            },
            ...prev.expenses,
          ];

      const updated = prev.installments.map(i => (i.id === id ? result.updatedItem : i));
      const finishedOne = updated.find(i => i.id === id && !i.active);
      const newNotifications = [...prev.notifications];

      if (finishedOne && !inst.completedNotified) {
        newNotifications.unshift({
          id: `notif-done-${Date.now()}`,
          title: 'Parcela 100% Quitada! 🎉',
          message: `A compra "${finishedOne.title}" foi totalmente paga. Vocês liberaram +R$ ${finishedOne.installmentAmount.toLocaleString('pt-BR')}/mês!`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        });
        triggerCelebration();
      }

      const nextState = {
        ...prev,
        installments: updated,
        expenses: nextExpenses,
        notifications: newNotifications,
      };
      stateRef.current = nextState;
      return nextState;
    });

    if (preResult && !preResult.alreadyPaid) {
      syncInstallmentV23Ref.current.syncFromLegacy(preResult.updatedItem);
    }
  };

  const markInstallmentPaidStep = recordInstallmentPayment;

  const reverseInstallmentPayment = (installmentId: string, occurrenceNumberOrId: string | number) => {
    const currentInst = stateRef.current.installments.find((i) => i.id === installmentId);
    const preReverse = currentInst
      ? reverseOccurrencePayment(currentInst, occurrenceNumberOrId)
      : null;

    if (preReverse && !preReverse.alreadyReversed) {
      stateRef.current = {
        ...stateRef.current,
        installments: stateRef.current.installments.map((i) =>
          i.id === installmentId ? preReverse.updatedItem : i
        ),
      };
    }

    setState(prev => {
      const targetInst = prev.installments.find(i => i.id === installmentId);
      if (!targetInst) return prev;

      const reverseResult = reverseOccurrencePayment(targetInst, occurrenceNumberOrId);
      const restoredFunding = reverseResult.restoredFunding;
      const occNum = reverseResult.reversedOccurrence.installmentNumber;

      let nextProtAmount = prev.protectionCurrentAmount;
      let nextProtInvested = prev.protectionTotalInvested;
      let nextPiggyBanks = [...prev.piggyBanks];
      let nextExpenses = [...prev.expenses];

      if (restoredFunding?.fromProtectionExcess && restoredFunding.fromProtectionExcess > 0) {
        nextProtAmount += restoredFunding.fromProtectionExcess;
        nextProtInvested += restoredFunding.fromProtectionExcess;
      }
      if (restoredFunding?.fromGoalId && restoredFunding.fromGoalAmount && restoredFunding.fromGoalAmount > 0) {
        nextPiggyBanks = nextPiggyBanks.map(g => {
          if (g.id === restoredFunding.fromGoalId) {
            const nextCur = g.currentAmount + (restoredFunding.fromGoalAmount || 0);
            return { ...g, currentAmount: nextCur, completed: nextCur >= g.targetAmount };
          }
          return g;
        });
      }

      if (reverseResult.restoredExpenseId) {
        nextExpenses = nextExpenses.filter(e => e.id !== reverseResult.restoredExpenseId);
      }
      nextExpenses = nextExpenses.filter(
        e => !(e.installmentId === installmentId && e.installmentIndex === occNum)
      );

      const updatedInstallments = prev.installments.map(i =>
        i.id === installmentId ? reverseResult.updatedItem : i
      );

      const notif: AppNotification = {
        id: `notif-rev-${Date.now()}`,
        title: 'Estorno de Parcela Efetuado',
        message: `A parcela ${occNum}/${targetInst.installmentsCount} de "${targetInst.title}" foi estornada e suas fontes foram recompostas.`,
        timestamp: 'Agora mesmo',
        type: 'info',
        isRead: false,
      };

      const nextState = {
        ...prev,
        installments: updatedInstallments,
        protectionCurrentAmount: nextProtAmount,
        protectionTotalInvested: nextProtInvested,
        piggyBanks: nextPiggyBanks,
        expenses: nextExpenses,
        notifications: [notif, ...prev.notifications],
      };
      stateRef.current = nextState;
      return nextState;
    });

    if (preReverse && !preReverse.alreadyReversed) {
      syncInstallmentV23Ref.current.syncFromLegacy(preReverse.updatedItem);
    }
  };

  const previewAdvanceInstallment = useCallback(
    (installmentId: string, count: number, discountR$: number = 0) => {
      const targetInst = state.installments.find(i => i.id === installmentId);
      if (!targetInst) return null;
      return previewAdvanceImpact(targetInst, count, discountR$);
    },
    [state.installments]
  );

  const deleteInstallment = (id: string) => {
    syncInstallmentV23Ref.current.deleteById(id);
    setState(prev => ({
      ...prev,
      installments: prev.installments.filter(i => i.id !== id),
    }));
  };

  const dismissCompletedInstallmentNotification = (id: string) => {
    setState(prev => ({
      ...prev,
      installments: prev.installments.map(i =>
        i.id === id ? { ...i, completedNotified: true } : i
      ),
    }));
  };

  const addPiggyBank = (piggy: (Omit<SavingsPiggyBank, 'id'> & { id?: string }) | SavingsPiggyBank): SavingsPiggyBank => {
    const id = piggy.id || `piggy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const initialCur = piggy.currentAmount ?? 0;
    const initialCents = Math.round(initialCur * 100);

    const newPiggy: SavingsPiggyBank = {
      ...piggy,
      id,
      currentAmount: initialCur,
      totalInvested: piggy.totalInvested ?? initialCur,
      yieldAccumulated: piggy.yieldAccumulated ?? roundMoney(initialCur - (piggy.totalInvested ?? initialCur)),
      accumulatedCents: piggy.accumulatedCents ?? initialCents,
      committedCents: piggy.committedCents ?? 0,
      utilizedCents: piggy.utilizedCents ?? 0,
      availableCents: piggy.availableCents ?? initialCents,
      monthlyDeposit: piggy.monthlyDeposit ?? 0,
      isFireEligible: Boolean(piggy.isFireEligible),
      archived: piggy.archived ?? false,
    };
    const newCoupleGoal: import('../types/finance').CoupleGoal = {
      id,
      title: piggy.name,
      category: 'reserva',
      emoji: piggy.emoji || '🎯',
      targetAmount: piggy.targetAmount,
      currentAmount: initialCur,
      totalInvested: newPiggy.totalInvested,
      yieldAccumulated: newPiggy.yieldAccumulated,
      accumulatedCents: newPiggy.accumulatedCents,
      committedCents: newPiggy.committedCents,
      utilizedCents: newPiggy.utilizedCents,
      availableCents: newPiggy.availableCents,
      partner1Contribution: 0,
      partner2Contribution: 0,
      monthlyPlannedDeposit: piggy.monthlyDeposit ?? 0,
      isCompleted: initialCur >= piggy.targetAmount && piggy.targetAmount > 0,
      isFireEligible: Boolean(piggy.isFireEligible),
      history: [],
      createdAt: new Date().toISOString().split('T')[0],
      archived: piggy.archived ?? false,
    };
    const prevSnap = stateRef.current;
    const nextSnap: AppState = {
      ...prevSnap,
      piggyBanks: [...prevSnap.piggyBanks.filter(p => p.id !== id), newPiggy],
      coupleGoals: [...(prevSnap.coupleGoals || []).filter(cg => cg.id !== id), newCoupleGoal],
    };
    stateRef.current = nextSnap;
    setState(nextSnap);
    triggerCelebration();
    return newPiggy;
  };

  const updatePiggyBank = (id: string, updates: PiggyBankUpdatePayload) => {
    const prev = stateRef.current;
    const updatedPiggy: SavingsPiggyBank[] = prev.piggyBanks.map(p => {
      if (p.id === id) {
        const updatedName = updates.name !== undefined ? updates.name : (updates.title !== undefined ? updates.title : p.name);
        const updatedEmoji = updates.emoji !== undefined ? updates.emoji : p.emoji;
        const updatedTarget = updates.targetAmount !== undefined ? updates.targetAmount : p.targetAmount;
        const updatedMonthly = updates.monthlyDeposit !== undefined ? updates.monthlyDeposit : (updates.monthlyPlannedDeposit !== undefined ? updates.monthlyPlannedDeposit : p.monthlyDeposit);
        const updatedCur = updates.currentAmount !== undefined ? updates.currentAmount : p.currentAmount;
        const updatedArchived = updates.archived !== undefined ? updates.archived : p.archived;
        const updatedFireEligible = updates.isFireEligible !== undefined ? updates.isFireEligible : p.isFireEligible;
        const updatedInvested = updates.totalInvested !== undefined ? updates.totalInvested : p.totalInvested;
        const updatedYield = updates.yieldAccumulated !== undefined ? updates.yieldAccumulated : p.yieldAccumulated;

        const isCategoryKey = updates.category && ['moradia', 'comida', 'lazer', 'protecao', 'profissional', 'transporte'].includes(updates.category as string);
        const piggyCategory = isCategoryKey ? (updates.category as CategoryKey) : p.category;

        const updatedItem: SavingsPiggyBank = {
          ...p,
          name: updatedName,
          emoji: updatedEmoji,
          targetAmount: updatedTarget,
          monthlyDeposit: updatedMonthly,
          currentAmount: updatedCur,
          totalInvested: updatedInvested,
          yieldAccumulated: updatedYield,
          archived: updatedArchived,
          isFireEligible: updatedFireEligible,
          category: piggyCategory,
          completed: updatedCur >= updatedTarget && updatedTarget > 0,
        };
        return updatedItem;
      }
      return p;
    });

    const updatedCoupleGoals: import('../types/finance').CoupleGoal[] = (prev.coupleGoals || []).map(cg => {
      if (cg.id === id) {
        const updatedTitle = updates.title !== undefined ? updates.title : (updates.name !== undefined ? updates.name : cg.title);
        const updatedEmoji = updates.emoji !== undefined ? updates.emoji : cg.emoji;
        const updatedTarget = updates.targetAmount !== undefined ? updates.targetAmount : cg.targetAmount;
        const updatedCur = updates.currentAmount !== undefined ? updates.currentAmount : cg.currentAmount;
        const updatedMonthly = updates.monthlyPlannedDeposit !== undefined ? updates.monthlyPlannedDeposit : (updates.monthlyDeposit !== undefined ? updates.monthlyDeposit : cg.monthlyPlannedDeposit);
        const updatedDeadline = updates.deadlineDate !== undefined ? updates.deadlineDate : cg.deadlineDate;
        const updatedArchived = updates.archived !== undefined ? updates.archived : cg.archived;
        const updatedFireEligible = updates.isFireEligible !== undefined ? updates.isFireEligible : cg.isFireEligible;
        const updatedInvested = updates.totalInvested !== undefined ? updates.totalInvested : cg.totalInvested;
        const updatedYield = updates.yieldAccumulated !== undefined ? updates.yieldAccumulated : cg.yieldAccumulated;

        const isCoupleGoalCategory = updates.category && ['viagem', 'imovel', 'veiculo', 'reforma', 'reserva', 'liberdade', 'outro'].includes(updates.category as string);
        const goalCategory = isCoupleGoalCategory ? (updates.category as import('../types/finance').CoupleGoal['category']) : cg.category;

        const updatedGoal: import('../types/finance').CoupleGoal = {
          ...cg,
          title: updatedTitle,
          emoji: updatedEmoji,
          targetAmount: updatedTarget,
          currentAmount: updatedCur,
          totalInvested: updatedInvested,
          yieldAccumulated: updatedYield,
          monthlyPlannedDeposit: updatedMonthly,
          deadlineDate: updatedDeadline,
          isFireEligible: updatedFireEligible,
          archived: updatedArchived,
          category: goalCategory,
          isCompleted: updatedCur >= updatedTarget && updatedTarget > 0,
        };
        return updatedGoal;
      }
      return cg;
    });

    const nextSnap: AppState = {
      ...prev,
      piggyBanks: updatedPiggy,
      coupleGoals: updatedCoupleGoals,
    };
    stateRef.current = nextSnap;
    setState(nextSnap);
  };

  const archivePiggyBank = (id: string, archive: boolean = true) => {
    updatePiggyBank(id, { archived: archive });
  };

  const deletePiggyBank = (id: string, force = false) => {
    const prev = stateRef.current;
    const targetPiggy = prev.piggyBanks.find(p => p.id === id);
    const targetGoal = (prev.coupleGoals || []).find(cg => cg.id === id);
    const curAmount = targetPiggy?.currentAmount || targetGoal?.currentAmount || 0;

    const nextSnap: AppState =
      curAmount > 0 && !force
        ? {
            ...prev,
            piggyBanks: prev.piggyBanks.map(p => p.id === id ? { ...p, archived: true } : p),
            coupleGoals: (prev.coupleGoals || []).map(cg => cg.id === id ? { ...cg, archived: true } : cg),
          }
        : {
            ...prev,
            piggyBanks: prev.piggyBanks.filter(p => p.id !== id),
            coupleGoals: (prev.coupleGoals || []).filter(cg => cg.id !== id),
          };
    stateRef.current = nextSnap;
    setState(nextSnap);
  };

  const removePiggyBank = deletePiggyBank;

  const depositPiggyBank = (
    id: string,
    amount: number,
    contributor?: 'partner1' | 'partner2' | 'both',
    note?: string,
    options?: { operationId?: string; completedGoalContributionConfirmed?: boolean; date?: string }
  ): FinancialCommandResult => {
    if (!Number.isFinite(amount) || amount === 0) {
      throw new Error('Informe um valor monetário válido e diferente de zero.');
    }
    const direction = amount > 0 ? 'deposit' : 'withdrawal';
    const absAmount = Math.abs(amount);
    let achievedNow = false;

    const result = commitCommandTransition(
      (snap) =>
        executeGoalAdjustmentCommand(snap, {
          goalId: id,
          targetType: 'piggy_bank',
          direction,
          amount: absAmount,
          contributor: contributor || 'both',
          note,
          operationId: options?.operationId,
          completedGoalContributionConfirmed: options?.completedGoalContributionConfirmed,
          date: options?.date,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
        }),
      (cmdRes, preSnap) => {
        const preGoal = preSnap.piggyBanks.find((p) => p.id === id);
        const postGoal = cmdRes.state.piggyBanks.find((p) => p.id === id);
        if (direction === 'deposit' && postGoal?.completed && !preGoal?.completed) {
          achievedNow = true;
          const notif: AppNotification = {
            id: `notif-goal-${Date.now()}`,
            title: 'Meta Alcançada com Sucesso! 🏆',
            message: `Parabéns ao casal! O objetivo "${postGoal.name}" atingiu 100% do valor estipulado!`,
            timestamp: 'Agora mesmo',
            type: 'success',
            isRead: false,
          };
          return {
            ...cmdRes.state,
            notifications: [notif, ...cmdRes.state.notifications],
          };
        }
        return cmdRes.state;
      }
    );

    if (direction === 'deposit' && absAmount > 0) {
      const contribDate = options?.date || new Date().toISOString().slice(0, 10);
      const contribCycleId = monthKeyToCycleId(
        (options?.date || stateRef.current.currentMonth).slice(0, 7)
      );
      const contribId = options?.operationId
        ? `contrib_${options.operationId}`
        : `contrib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const contribPayload: Omit<GoalContribution, 'id'> = {
        goalId: id,
        amount: roundMoney(absAmount),
        source: 'mandatory_10_percent',
        contributorUid: currentUser?.uid || 'local-user',
        date: contribDate,
        cycleId: contribCycleId,
      };
      setV23LocalStore((prev) => ({
        ...prev,
        goals: (prev.goals || []).some((g) => g.id === id)
          ? (prev.goals || []).map((g) =>
              g.id === id
                ? { ...g, currentAmount: roundMoney((g.currentAmount || 0) + absAmount) }
                : g
            )
          : prev.goals,
        goalContributions: [{ id: contribId, ...contribPayload }, ...(prev.goalContributions || [])],
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        void persistGoalContributionRemote(db, coupleAccount.id, contribPayload, contribId);
      }
    }

    if (achievedNow) {
      triggerCelebration();
    }
    return result;
  };

  const depositToPiggyBank = depositPiggyBank;

  const withdrawPiggyBank = (
    id: string,
    amount: number,
    options?: {
      operationId?: string;
      date?: string;
      note?: string;
      withdrawalChannel?: 'virtual_reallocation' | 'asset_redemption';
      executionMode?: 'planned' | 'pending_settlement' | 'occurred_manual' | 'reconciled';
      grossAmountR$?: number;
      netAmountR$?: number;
      destinationAccountId?: string;
      settlementDate?: string;
      partitions?: WithdrawalPurposePartition[];
      overrideInsufficientPlanning?: boolean;
    }
  ): FinancialCommandResult => {
    const grossR$ = options?.grossAmountR$ ?? amount;
    if (!Number.isFinite(grossR$) || grossR$ <= 0) {
      throw new Error('Informe um valor positivo e válido para resgate.');
    }
    const uses26B =
      options?.withdrawalChannel !== undefined ||
      options?.executionMode !== undefined ||
      options?.netAmountR$ !== undefined ||
      options?.destinationAccountId !== undefined ||
      options?.partitions !== undefined ||
      options?.overrideInsufficientPlanning !== undefined;

    if (uses26B) {
      return commitCommandTransition((snap) =>
        executeWithdrawalCommand(snap, {
          goalId: id,
          sourceType: 'piggy_bank',
          grossAmountR$: grossR$,
          netAmountR$: options?.netAmountR$ ?? amount,
          withdrawalChannel: options?.withdrawalChannel || 'asset_redemption',
          executionMode: options?.executionMode || 'occurred_manual',
          destinationAccountId: options?.destinationAccountId,
          settlementDate: options?.settlementDate,
          partitions: options?.partitions,
          overrideInsufficientPlanning: options?.overrideInsufficientPlanning,
          operationId: options?.operationId,
          date: options?.date,
          note: options?.note,
          contributor: 'both',
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
          reserveFloorR$: autoCalculatedProtectionTarget,
        })
      );
    }

    return commitCommandTransition((snap) =>
      executeGoalAdjustmentCommand(snap, {
        goalId: id,
        targetType: 'piggy_bank',
        direction: 'withdrawal',
        amount,
        contributor: 'both',
        operationId: options?.operationId,
        date: options?.date,
        note: options?.note,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    );
  };

  const withdrawFromPiggyBank = withdrawPiggyBank;

  const payFixedBill = (
    billId: string,
    monthKey?: string,
    options?: { actualAmount?: number; actualDate?: string; paymentMethod?: string; paidBy?: PaidBy }
  ) => {
    setState(prev => {
      const mKey = monthKey || prev.currentMonth;
      const { bills: canonicalBills } = selectCanonicalFixedBillsRegistry(prev);
      const targetBill = canonicalBills.find(b => b.id === billId);
      if (!targetBill) return prev;

      const [yNum, mNum] = mKey.split('-').map(Number);
      const safeDueDay = clampDayToMonth(yNum || 2026, mNum || 1, targetBill.dueDay || 10);
      const payDate = options?.actualDate || `${mKey}-${String(safeDueDay).padStart(2, '0')}`;
      const payAmountCents =
        options?.actualAmount !== undefined
          ? toSafeCents(options.actualAmount)
          : toSafeCents(targetBill.amount, targetBill.amountCents);
      const payAmount = roundMoney(payAmountCents / 100);
      const payer =
        options?.paidBy ||
        (targetBill.assignedPayer === 'both' ? 'both' : targetBill.assignedPayer || 'both');
      const method = options?.paymentMethod || (targetBill.autoPay ? 'debit' : 'pix');

      const autoExpense: ExpenseItem = {
        id: `exp-fb-${billId}-${mKey}`,
        linkedBillId: billId,
        billCompetenceMonth: mKey,
        description: `[Conta Fixa] ${targetBill.title}`,
        amount: payAmount,
        amountCents: payAmountCents,
        category: mapToCanonicalCategoryKey(targetBill.category),
        nature: targetBill.nature || 'fixa',
        priority: targetBill.priority,
        classificationOrigin: 'origin_link',
        policyMacroGroup: 'fixos',
        date: payDate,
        paidBy: payer,
        notes: `Pagamento de conta fixa do mês de ${mKey} (Vencimento dia ${targetBill.dueDay})`,
        fundingSource: 'month_budget',
        assignedTo: 'couple',
        paymentMethod: method as any,
      };

      const existingExpIndex = prev.expenses.findIndex(e =>
        doesExpenseMatchBillCompetence(e, billId, mKey)
      );
      let nextExpenses = [...prev.expenses];
      if (existingExpIndex >= 0) {
        nextExpenses[existingExpIndex] = autoExpense;
      } else {
        nextExpenses = [autoExpense, ...nextExpenses];
      }

      const billHistory = targetBill.history || {};
      const updatedHistory = {
        ...billHistory,
        [mKey]: {
          status: 'paid' as const,
          paidAt: payDate,
          paidAmount: payAmount,
          paidBy: payer,
          paymentMethod: method,
          linkedExpenseId: autoExpense.id,
        },
      };

      const patchedBill: FixedBillAlert = {
        ...targetBill,
        status: 'paid',
        lastPaidMonth: mKey,
        history: updatedHistory,
      };

      const existingInPrimary = (prev.coupleFixedBills || []).some(b => b.id === billId);
      const updatedBills = existingInPrimary
        ? (prev.coupleFixedBills || []).map(b => (b.id === billId ? patchedBill : b))
        : [...(prev.coupleFixedBills || []), patchedBill];

      const updatedLegacyAlerts = Array.isArray(prev.fixedBillAlerts)
        ? prev.fixedBillAlerts.map(b => (b.id === billId ? patchedBill : b))
        : prev.fixedBillAlerts;

      return {
        ...prev,
        coupleFixedBills: updatedBills,
        ...(updatedLegacyAlerts !== undefined ? { fixedBillAlerts: updatedLegacyAlerts } : {}),
        expenses: nextExpenses,
      };
    });
  };

  const unpayFixedBill = (billId: string, monthKey?: string) => {
    setState(prev => {
      const mKey = monthKey || prev.currentMonth;
      const { bills: canonicalBills } = selectCanonicalFixedBillsRegistry(prev);
      const targetBill = canonicalBills.find(b => b.id === billId);
      if (!targetBill) return prev;

      const billHistory = { ...(targetBill.history || {}) };
      delete billHistory[mKey];

      const remainingPaidMonths = Object.entries(billHistory)
        .filter(([, h]) => h?.status === 'paid')
        .map(([k]) => k)
        .sort();
      const nextLastPaidMonth =
        remainingPaidMonths.length > 0
          ? remainingPaidMonths[remainingPaidMonths.length - 1]
          : targetBill.lastPaidMonth === mKey
          ? undefined
          : targetBill.lastPaidMonth;
      const nextStatus: 'paid' | 'pending' = remainingPaidMonths.length > 0 ? 'paid' : 'pending';

      const reopenBill = (b: FixedBillAlert): FixedBillAlert =>
        b.id === billId
          ? {
              ...b,
              status: nextStatus,
              lastPaidMonth: nextLastPaidMonth,
              history: billHistory,
            }
          : b;

      const updatedBills = (prev.coupleFixedBills || []).map(reopenBill);
      const updatedLegacyAlerts = Array.isArray(prev.fixedBillAlerts)
        ? prev.fixedBillAlerts.map(reopenBill)
        : prev.fixedBillAlerts;

      const updatedExpenses = prev.expenses.filter(
        e => !doesExpenseMatchBillCompetence(e, billId, mKey)
      );

      return {
        ...prev,
        coupleFixedBills: updatedBills,
        ...(updatedLegacyAlerts !== undefined ? { fixedBillAlerts: updatedLegacyAlerts } : {}),
        expenses: updatedExpenses,
      };
    });
  };

  const addFixedBill = (bill: Omit<FixedBillAlert, 'id'>): FixedBillAlert => {
    const id = `bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const amountCents = toSafeCents(bill.amount, bill.amountCents);
    const newBill: FixedBillAlert = {
      ...bill,
      id,
      amount: roundMoney(amountCents / 100),
      amountCents,
      active: bill.active ?? true,
      status: bill.status || 'pending',
      history: bill.history || {},
    };
    setState(prev => ({
      ...prev,
      coupleFixedBills: [...(prev.coupleFixedBills || []), newBill],
    }));
    return newBill;
  };

  const updateFixedBill = (id: string, updates: Partial<FixedBillAlert>) => {
    setState(prev => {
      const normalizedUpdates =
        updates.amount !== undefined || updates.amountCents !== undefined
          ? {
              ...updates,
              amountCents: toSafeCents(updates.amount, updates.amountCents),
              amount: roundMoney(toSafeCents(updates.amount, updates.amountCents) / 100),
            }
          : updates;
      const existingInPrimary = (prev.coupleFixedBills || []).some(b => b.id === id);
      const { bills: canonicalBills } = selectCanonicalFixedBillsRegistry(prev);
      const fallbackTarget = !existingInPrimary ? canonicalBills.find(b => b.id === id) : undefined;
      const nextPrimary = existingInPrimary
        ? (prev.coupleFixedBills || []).map(b => (b.id === id ? { ...b, ...normalizedUpdates } : b))
        : fallbackTarget
        ? [...(prev.coupleFixedBills || []), { ...fallbackTarget, ...normalizedUpdates }]
        : prev.coupleFixedBills || [];
      const nextLegacy = Array.isArray(prev.fixedBillAlerts)
        ? prev.fixedBillAlerts.map(b => (b.id === id ? { ...b, ...normalizedUpdates } : b))
        : prev.fixedBillAlerts;

      return {
        ...prev,
        coupleFixedBills: nextPrimary,
        ...(nextLegacy !== undefined ? { fixedBillAlerts: nextLegacy } : {}),
      };
    });
  };

  const deleteFixedBill = (id: string) => {
    setState(prev => ({
      ...prev,
      coupleFixedBills: (prev.coupleFixedBills || []).filter(b => b.id !== id),
      ...(Array.isArray(prev.fixedBillAlerts)
        ? { fixedBillAlerts: prev.fixedBillAlerts.filter(b => b.id !== id) }
        : {}),
    }));
  };

  const addWishlistItem = (item: Omit<CoupleWishlistItem, 'id' | 'status' | 'createdAt'>): CoupleWishlistItem => {
    const id = `wish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: CoupleWishlistItem = {
      ...item,
      id,
      status: 'desejo',
      createdAt: new Date().toISOString().split('T')[0],
    };
    setState(prev => ({
      ...prev,
      coupleWishlist: [newItem, ...(prev.coupleWishlist || [])],
    }));
    return newItem;
  };

  const updateWishlistItem = (id: string, updates: Partial<CoupleWishlistItem>) => {
    setState(prev => ({
      ...prev,
      coupleWishlist: (prev.coupleWishlist || []).map(w => w.id === id ? { ...w, ...updates } : w),
    }));
  };

  const deleteWishlistItem = (id: string) => {
    setState(prev => ({
      ...prev,
      coupleWishlist: (prev.coupleWishlist || []).filter(w => w.id !== id),
    }));
  };

  const convertWishlistToGoal = (wishlistId: string) => {
    const res = commitCommandTransition((snap) =>
      executeIntentConversionCommand(snap, {
        kind: 'wishlist',
        sourceId: wishlistId,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    );
    if (!res.idempotentReplay) {
      triggerCelebration();
    }
  };

  const addDreamSimulation = (dream: Omit<DreamSimulation, 'id' | 'createdAt'>): DreamSimulation => {
    const id = `dream-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newDream: DreamSimulation = {
      ...dream,
      id,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setState(prev => ({
      ...prev,
      dreamSimulations: [newDream, ...(prev.dreamSimulations || [])],
    }));
    return newDream;
  };

  const updateDreamSimulation = (id: string, updates: Partial<DreamSimulation>) => {
    setState(prev => ({
      ...prev,
      dreamSimulations: (prev.dreamSimulations || []).map(d => d.id === id ? { ...d, ...updates } : d),
    }));
  };

  const deleteDreamSimulation = (id: string) => {
    setState(prev => ({
      ...prev,
      dreamSimulations: (prev.dreamSimulations || []).filter(d => d.id !== id),
    }));
  };

  const convertDreamToGoal = (dreamId: string): { goalId: string; piggy: SavingsPiggyBank } => {
    const res = commitCommandTransition((snap) =>
      executeIntentConversionCommand(snap, {
        kind: 'dream',
        sourceId: dreamId,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    ) as FinancialCommandResult & { goalId?: string; piggy?: SavingsPiggyBank };

    if (!res.goalId || !res.piggy) {
      throw new Error('Falha ao converter sonho em objetivo.');
    }
    return { goalId: res.goalId, piggy: res.piggy };
  };

  // TODO(Etapa 4): Migrar UI para v2.3 (setGoalCoupleAgreement removido)

  const recordWeeklyCheckIn = (date?: string) => {
    const checkInDate = date || new Date().toISOString().slice(0, 10);
    setState(prev => ({
      ...prev,
      lastWeeklyCheckInAt: checkInDate,
    }));
  };

  const syncBankAccounts = async () => {
    await syncPluggyData();
  };

  const triggerBankSync = syncPluggyData;

  const markNotificationAsRead = (id: string) => {
    setState(prev => ({
      ...prev,
      notifications: prev.notifications.map(n =>
        n.id === id ? { ...n, isRead: true } : n
      ),
    }));
  };

  const markNotificationRead = markNotificationAsRead;

  const markAllNotificationsRead = () => {
    setState(prev => ({
      ...prev,
      notifications: prev.notifications.map(n => ({ ...n, isRead: true })),
    }));
  };

  const deleteNotification = (id: string) => {
    setState(prev => ({
      ...prev,
      notifications: prev.notifications.filter(n => n.id !== id),
    }));
  };

  const addNotification = (notif: Omit<AppNotification, 'id' | 'timestamp' | 'isRead'>) => {
    setState(prev => ({
      ...prev,
      notifications: [
        {
          ...notif,
          id: `notif-${Date.now()}`,
          timestamp: 'Agora',
          isRead: false,
        },
        ...prev.notifications,
      ],
    }));
  };

  const updatePushSettings = useCallback((updates: Partial<PushNotificationSettings>) => {
    setState(prev => ({
      ...prev,
      pushSettings: {
        ...(prev.pushSettings || DEFAULT_PUSH_SETTINGS),
        ...updates,
      },
    }));
  }, []);

  useEffect(() => {
    checkAndTriggerScheduledPushNotifications(
      state,
      (updates) => updatePushSettings(updates),
      (notif) => addNotification(notif)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.expenses, state.pendingConfirmations, state.currentMonth]);

  // ==========================================
  // GESTÃO DE PLANTÕES MÉDICOS & ESCALAS
  // ==========================================
  const addMedicalShift = (shift: (Omit<MedicalShift, 'id'> & { id?: string }) | MedicalShift): MedicalShift => {
    const canonicalId = shift.id || `shift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newShift: MedicalShift = {
      ...shift,
      id: canonicalId,
    };
    setState(prev => ({
      ...prev,
      medicalShifts: [newShift, ...(prev.medicalShifts || [])],
    }));
    if (isV23CloudActive && coupleAccount?.id) {
      const targetUid =
        newShift.partner === 'partner2'
          ? coupleAccount.partner2Uid || householdConfig.memberUids[1] || 'partner2'
          : coupleAccount.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
      const rec = mapLegacyShiftToRecord(newShift, targetUid, householdConfig.defaultShiftTaxRate);
      void upsertMedicalShiftRemote(db, coupleAccount.id, canonicalId, rec).catch((err) => {
        console.warn('Falha ao persistir plantão no Firestore:', err);
      });
    }
    triggerCelebration();
    return newShift;
  };

  const updateMedicalShift = (id: string, updates: Partial<MedicalShift>) => {
    let remoteSyncedRecord: MedicalShiftRecord | null = null;
    setState(prev => {
      const shift = prev.medicalShifts?.find(s => s.id === id);
      if (!shift) return prev;
      const allocatedCents = (prev.shiftIncomeAllocations || []).reduce(
        (sum, ledger) => sum + (ledger.allocations[id] || 0),
        0
      );
      const isLinked = allocatedCents > 0 || Boolean(shift.linkedIncomeId);

      if (isLinked && updates.partner && updates.partner !== shift.partner) {
        return {
          ...prev,
          notifications: [
            {
              id: 'shift-edit:' + id,
              title: 'Plantão com recebimento conciliado',
              message: 'Desfaça a conciliação antes de alterar o parceiro deste plantão.',
              timestamp: 'Agora',
              type: 'alert' as const,
              isRead: false,
            },
            ...prev.notifications.filter(n => n.id !== 'shift-edit:' + id),
          ],
        };
      }

      const updatedShift: MedicalShift = {
        ...shift,
        ...updates,
        id: shift.id,
      };

      const expected = updatedShift.netAmount !== undefined ? updatedShift.netAmount : (updatedShift.grossAmount ?? 0);
      const expectedCents = Math.round(expected * 100);
      const pendingCents = Math.max(0, expectedCents - allocatedCents);
      const overallocatedCents = Math.max(0, allocatedCents - expectedCents);

      updatedShift.reconciledAmount = allocatedCents / 100;
      updatedShift.pendingAmount = pendingCents / 100;
      updatedShift.overallocatedAmount = overallocatedCents / 100;

      if (allocatedCents > 0 && !updates.v2Status) {
        updatedShift.status = allocatedCents >= expectedCents ? 'received' : 'pending';
      }

      const targetUid =
        updatedShift.partner === 'partner2'
          ? coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2'
          : coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
      remoteSyncedRecord = mapLegacyShiftToRecord(
        updatedShift,
        targetUid,
        householdConfig.defaultShiftTaxRate
      );

      let nextNotifications = prev.notifications;
      if (overallocatedCents > 0) {
        const diffR$ = (overallocatedCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        nextNotifications = [
          {
            id: 'shift-overallocated:' + id,
            title: 'Sobrealocação Detectada no Plantão',
            message: `O valor esperado foi alterado para menos do que já foi alocado. Diferença de ${diffR$} recebida a mais.`,
            timestamp: 'Agora',
            type: 'info' as const,
            isRead: false,
          },
          ...prev.notifications.filter(n => n.id !== 'shift-overallocated:' + id),
        ];
      }

      return {
        ...prev,
        medicalShifts: (prev.medicalShifts || []).map(s => (s.id === id ? updatedShift : s)),
        notifications: nextNotifications,
      };
    });
    if (remoteSyncedRecord && isV23CloudActive && coupleAccount?.id) {
      void upsertMedicalShiftRemote(db, coupleAccount.id, id, remoteSyncedRecord).catch((err) => {
        console.warn('Falha ao atualizar plantão no Firestore:', err);
      });
    }
  };

  const deleteMedicalShift = (id: string) => {
    let deleted = false;
    setState(prev => {
      const shift = prev.medicalShifts?.find(s => s.id === id);
      const linked = prev.shiftIncomeAllocations?.some(ledger => (ledger.allocations[id] || 0) > 0) || Boolean(shift?.linkedIncomeId);
      if (linked) return { ...prev, notifications: [{ id: 'shift-delete:' + id, title: 'Plantão com recebimento conciliado', message: 'Desfaça a conciliação antes de excluir este plantão. O depósito bancário será preservado.', timestamp: 'Agora', type: 'alert' as const, isRead: false }, ...prev.notifications.filter(n => n.id !== 'shift-delete:' + id)] };
      deleted = true;
      return { ...prev, medicalShifts: (prev.medicalShifts || []).filter(s => s.id !== id) };
    });
    if (deleted && isV23CloudActive && coupleAccount?.id) {
      void deleteMedicalShiftRemote(db, coupleAccount.id, id).catch((err) => {
        console.warn('Falha ao remover plantão do Firestore:', err);
      });
    }
  };

  const reconcileShiftWithIncome = (shiftId: string, incomeId: string, rememberHospitalRule?: boolean, amount?: number) => {
    let updatedShiftForRemote: MedicalShift | null = null;
    setState(prev => {
      const targetIncome = prev.incomes.find(i => i.id === incomeId);
      const targetShift = (prev.medicalShifts || []).find(s => s.id === shiftId);
      if (!targetShift) return prev;

      if (!targetIncome) return prev;
      const allocation = applyShiftAllocation(prev.medicalShifts || [], prev.incomes, migrateLegacyShiftAllocations(prev.medicalShifts || [], prev.incomes, prev.shiftIncomeAllocations || []), shiftId, incomeId, amount);
      const updatedShifts = allocation.shifts.map((s) => {
        if (s.id !== shiftId) return s;
        const enriched: MedicalShift = {
          ...s,
          ...(s.status === 'received' ? { v2Status: 'paid' as const, paidAmount: s.reconciledAmount ?? s.netAmount ?? s.grossAmount } : {}),
        };
        updatedShiftForRemote = enriched;
        return enriched;
      });
      let updatedRules = prev.hospitalMappingRules || DEFAULT_HOSPITAL_MAPPING_RULES;
      if (rememberHospitalRule && targetIncome) {
        const cleanDesc = targetIncome.description.replace(/^(TED|DOC|PIX|TRANSF|CRED)\s+/i, '').trim();
        const keyword = cleanDesc.split(' ').slice(0, 3).join(' ') || targetShift.hospitalName;
        const newRule: HospitalIncomeMappingRule = {
          id: `rule-hosp-${Date.now()}`,
          hospitalName: targetShift.hospitalName,
          keywordPattern: keyword.toUpperCase(),
          partner: targetShift.partner,
          createdAt: new Date().toISOString(),
        };
        updatedRules = [newRule, ...updatedRules];
      }

      const notif: AppNotification = {
        id: `notif-shift-reconciled-${Date.now()}`,
        title: 'Plantão Conciliado com Sucesso! 🩺✓',
        message: `O plantão de R$ ${targetShift.grossAmount.toLocaleString('pt-BR')} no ${targetShift.hospitalName} foi vinculado ao recebimento bancário!`,
        timestamp: 'Agora mesmo',
        type: 'success',
        isRead: false,
      };

      return {
        ...prev,
        medicalShifts: updatedShifts,
        shiftIncomeAllocations: allocation.ledgers,
        hospitalMappingRules: updatedRules,
        notifications: [notif, ...prev.notifications],
      };
    });
    if (updatedShiftForRemote && isV23CloudActive && coupleAccount?.id) {
      const s = updatedShiftForRemote as MedicalShift;
      const targetUid =
        s.partner === 'partner2'
          ? coupleAccount.partner2Uid || householdConfig.memberUids[1] || 'partner2'
          : coupleAccount.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
      const rec = mapLegacyShiftToRecord(s, targetUid, householdConfig.defaultShiftTaxRate);
      void upsertMedicalShiftRemote(db, coupleAccount.id, s.id, rec).catch((err) => {
        console.warn('Falha ao atualizar conciliação de plantão no Firestore:', err);
      });
    }
    triggerCelebration();
  };

  const undoShiftReconciliation = (shiftId: string) => {
    let revertedShiftForRemote: MedicalShift | null = null;
    setState(prev => {
      const result = undoShiftAllocations(prev.medicalShifts || [], migrateLegacyShiftAllocations(prev.medicalShifts || [], prev.incomes, prev.shiftIncomeAllocations || []), shiftId);
      const cleanedShifts = result.shifts.map((s) => {
        if (s.id !== shiftId) return s;
        const next: MedicalShift = {
          ...s,
          v2Status: s.executionStatus === 'scheduled' ? 'scheduled' : 'pending_payment',
          paidAmount: undefined,
          disputedAmount: undefined,
          disputeReason: undefined,
          anticipatedAt: undefined,
        };
        revertedShiftForRemote = next;
        return next;
      });
      return { ...prev, medicalShifts: cleanedShifts, shiftIncomeAllocations: result.ledgers };
    });
    if (revertedShiftForRemote && isV23CloudActive && coupleAccount?.id) {
      const s = revertedShiftForRemote as MedicalShift;
      const targetUid =
        s.partner === 'partner2'
          ? coupleAccount.partner2Uid || householdConfig.memberUids[1] || 'partner2'
          : coupleAccount.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
      const rec = mapLegacyShiftToRecord(s, targetUid, householdConfig.defaultShiftTaxRate);
      void upsertMedicalShiftRemote(db, coupleAccount.id, s.id, rec).catch((err) => {
        console.warn('Falha ao estornar conciliação de plantão no Firestore:', err);
      });
    }
  };

  const markShiftAsReceivedDirectly = (shiftId: string, actualDate?: string, createIncomeRecord?: boolean) => {
    let updatedShiftForRemote: MedicalShift | null = null;
    setState(prev => {
      const shift = prev.medicalShifts?.find(s => s.id === shiftId);
      if (!shift || !createIncomeRecord) return prev;
      const date = actualDate || shiftCivilToday();
      const ledgers = migrateLegacyShiftAllocations(prev.medicalShifts || [], prev.incomes, prev.shiftIncomeAllocations || []);
      const receivedCents = ledgers.reduce((sum, entry) => sum + (entry.allocations[shift.id] || 0), 0);
      const expectedNet = shift.netAmount ?? shift.grossAmount;
      const remaining = Math.max(0, Math.round(expectedNet * 100) - receivedCents) / 100;
      if (remaining <= 0) return prev;
      const incomeId = 'income-shift:' + shift.id;
      const income: IncomeItem = {
        id: incomeId,
        description: 'Plantão ' + shift.hospitalName,
        amount: remaining,
        date,
        recipient: shift.partner,
        type: 'extra',
        linkedShiftId: shift.id,
      };
      const incomes = prev.incomes.some(i => i.id === income.id)
        ? prev.incomes.map(i => (i.id === income.id ? { ...i, ...income } : i))
        : [...prev.incomes, income];
      const result = applyShiftAllocation(prev.medicalShifts || [], incomes, ledgers, shiftId, income.id);
      const isAnticipated = Boolean(shift.estimatedPayDate && date < shift.estimatedPayDate);
      const enrichedShifts = result.shifts.map((s) => {
        if (s.id !== shiftId) return s;
        const next: MedicalShift = {
          ...s,
          status: 'received',
          v2Status: 'paid',
          actualPayDate: date,
          paidAmount: expectedNet,
          disputedAmount: 0,
          overdueDays: 0,
          originalExpectedPayDate: s.originalExpectedPayDate ?? s.estimatedPayDate,
          ...(isAnticipated ? { anticipatedAt: date } : {}),
        };
        updatedShiftForRemote = next;
        return next;
      });
      return { ...prev, incomes, medicalShifts: enrichedShifts, shiftIncomeAllocations: result.ledgers };
    });
    if (updatedShiftForRemote && isV23CloudActive && coupleAccount?.id) {
      const s = updatedShiftForRemote as MedicalShift;
      const targetUid =
        s.partner === 'partner2'
          ? coupleAccount.partner2Uid || householdConfig.memberUids[1] || 'partner2'
          : coupleAccount.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
      const rec = mapLegacyShiftToRecord(s, targetUid, householdConfig.defaultShiftTaxRate);
      void upsertMedicalShiftRemote(db, coupleAccount.id, s.id, rec).catch((err) => {
        console.warn('Falha ao baixar recebimento de plantão no Firestore:', err);
      });
    }
  };

  const addShiftPreset = (preset: Omit<MedicalShiftPreset, 'id'>) => {
    const newPreset: MedicalShiftPreset = {
      ...preset,
      id: `preset-${Date.now()}`,
    };
    setState(prev => ({
      ...prev,
      medicalShiftPresets: [newPreset, ...(prev.medicalShiftPresets || DEFAULT_SHIFT_PRESETS)],
    }));
  };

  const deleteShiftPreset = (id: string) => {
    setState(prev => ({
      ...prev,
      medicalShiftPresets: (prev.medicalShiftPresets || DEFAULT_SHIFT_PRESETS).filter(p => p.id !== id),
    }));
  };

  const addHospitalMappingRule = (rule: Omit<HospitalIncomeMappingRule, 'id' | 'createdAt'>) => {
    const newRule: HospitalIncomeMappingRule = {
      ...rule,
      id: `rule-hosp-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setState(prev => ({
      ...prev,
      hospitalMappingRules: [newRule, ...(prev.hospitalMappingRules || DEFAULT_HOSPITAL_MAPPING_RULES)],
    }));
  };

  const removeHospitalMappingRule = (id: string) => {
    setState(prev => ({
      ...prev,
      hospitalMappingRules: (prev.hospitalMappingRules || DEFAULT_HOSPITAL_MAPPING_RULES).filter(r => r.id !== id),
    }));
  };

  const [v23ConfirmedHashes, setV23ConfirmedHashes] = useState<string[]>([]);

  // =========================================================================
  // WORKSPACE v2.3 (REAL-TIME FIRESTORE + LOCAL FALLBACK + ZERO-SURVEILLANCE)
  // =========================================================================
  interface V23LocalWorkspaceStore {
    householdConfigPatch?: Partial<HouseholdConfig>;
    preferences?: V23WorkspacePreferences;
    budgetCycles?: Record<string, BudgetCycle>;
    transactions?: HouseholdTransaction[];
    sharedAllowanceExpenses?: SharedAllowanceExpense[];
    installmentPlans?: InstallmentPlan[];
    goals?: Goal[];
    goalContributions?: GoalContribution[];
    goalRedemptions?: GoalRedemption[];
    pillarTransfers?: InternalPillarTransfer[];
    taxGuidePayments?: TaxGuidePaymentRecord[];
    billReserveVault?: BillReserveVaultEntry[];
    programmedPurchases?: ProgrammedPurchaseEnvelope[];
    careerCosts?: MedicalCareerCostItem[];
    ruleProposals?: SharedRuleProposal[];
    myAllowanceWallets?: Record<string, AllowanceWallet>;
    myAllowanceExpenses?: AllowanceExpense[];
  }

  const v23StorageKey = useMemo(
    () => `junto_v23_workspace_v1:${currentUser?.uid || 'local'}`,
    [currentUser?.uid]
  );

  const [v23LocalStore, setV23LocalStore] = useState<V23LocalWorkspaceStore>(() => {
    try {
      const raw = localStorage.getItem(`junto_v23_workspace_v1:${auth.currentUser?.uid || 'guest-default-user'}`);
      if (raw) return JSON.parse(raw) as V23LocalWorkspaceStore;
    } catch {
      // ignore storage errors
    }
    return {};
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(v23StorageKey);
      if (raw) {
        setV23LocalStore(JSON.parse(raw) as V23LocalWorkspaceStore);
      } else {
        setV23LocalStore({});
      }
    } catch {
      setV23LocalStore({});
    }
  }, [v23StorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(v23StorageKey, JSON.stringify(v23LocalStore));
    } catch {
      // ignore storage quota errors
    }
  }, [v23StorageKey, v23LocalStore]);

  const [v23RemoteHousehold, setV23RemoteHousehold] = useState<HouseholdConfig | null>(null);
  const [v23RemoteCycles, setV23RemoteCycles] = useState<Record<string, BudgetCycle>>({});
  const [v23RemoteTransactions, setV23RemoteTransactions] = useState<HouseholdTransaction[]>([]);
  const [v23RemoteSharedAllowance, setV23RemoteSharedAllowance] = useState<SharedAllowanceExpense[]>([]);
  const [v23RemoteInstallments, setV23RemoteInstallments] = useState<InstallmentPlan[]>([]);
  const [v23RemoteShifts, setV23RemoteShifts] = useState<MedicalShiftRecord[]>([]);
  const [v23RemoteGoals, setV23RemoteGoals] = useState<Goal[]>([]);
  const [v23RemoteGoalContributions, setV23RemoteGoalContributions] = useState<GoalContribution[]>([]);
  const [v23RemoteGoalRedemptions, setV23RemoteGoalRedemptions] = useState<GoalRedemption[]>([]);
  const [v23RemotePillarTransfers, setV23RemotePillarTransfers] = useState<InternalPillarTransfer[]>([]);
  const [v23RemoteTaxGuidePayments, setV23RemoteTaxGuidePayments] = useState<TaxGuidePaymentRecord[]>([]);
  const [v23RemoteBillReserveVault, setV23RemoteBillReserveVault] = useState<BillReserveVaultEntry[]>([]);
  const [v23RemoteProgrammedPurchases, setV23RemoteProgrammedPurchases] = useState<ProgrammedPurchaseEnvelope[]>([]);
  const [v23RemoteCareerCosts, setV23RemoteCareerCosts] = useState<MedicalCareerCostItem[]>([]);
  const [v23RemoteRuleProposals, setV23RemoteRuleProposals] = useState<SharedRuleProposal[]>([]);
  const [v23RemoteWallets, setV23RemoteWallets] = useState<Record<string, AllowanceWallet>>({});
  const [v23RemoteMyExpenses, setV23RemoteMyExpenses] = useState<AllowanceExpense[]>([]);

  const isV23CloudActive = Boolean(
    currentUser && !currentUser.isAnonymous && coupleAccount?.id && !import.meta.env.VITEST
  );

  const householdConfigRef = useRef<HouseholdConfig | null>(null);

  useEffect(() => {
    if (!isV23CloudActive || !currentUser?.uid || !coupleAccount?.id) {
      setV23RemoteHousehold(null);
      setV23RemoteCycles({});
      setV23RemoteTransactions([]);
      setV23RemoteSharedAllowance([]);
      setV23RemoteInstallments([]);
      setV23RemoteShifts([]);
      setV23RemoteGoals([]);
      setV23RemoteGoalContributions([]);
      setV23RemoteGoalRedemptions([]);
      setV23RemotePillarTransfers([]);
      setV23RemoteTaxGuidePayments([]);
      setV23RemoteBillReserveVault([]);
      setV23RemoteProgrammedPurchases([]);
      setV23RemoteCareerCosts([]);
      setV23RemoteRuleProposals([]);
      setV23RemoteWallets({});
      setV23RemoteMyExpenses([]);
      return;
    }

    let cancelled = false;
    let unsub: (() => void) | null = null;
    const coupleId = coupleAccount.id;
    const uid = currentUser.uid;
    const memberUids = [coupleAccount.partner1Uid, coupleAccount.partner2Uid, uid].filter(
      (v): v is string => Boolean(v && v.trim())
    );

    const bootstrapAndSubscribe = async () => {
      void testFirestoreConnection(db);
      try {
        const ensuredHousehold = await ensureHouseholdForCouple(db, {
          householdId: coupleId,
          currentUid: uid,
          memberUids,
          fallbackConfig:
            householdConfigRef.current || resolveHouseholdConfig({ id: coupleId, memberUids }),
        });
        if (cancelled) return;
        setV23RemoteHousehold(ensuredHousehold);
      } catch (err) {
        if (!cancelled) {
          console.warn('Falha ao provisionar workspace do household:', err);
        }
        return;
      }

      if (cancelled) return;
      unsub = subscribeHouseholdWorkspace(db, coupleId, uid, {
        onHousehold: setV23RemoteHousehold,
        onBudgetCycles: setV23RemoteCycles,
        onTransactions: setV23RemoteTransactions,
        onSharedAllowanceExpenses: setV23RemoteSharedAllowance,
        onInstallmentPlans: setV23RemoteInstallments,
        onMedicalShifts: setV23RemoteShifts,
        onGoals: setV23RemoteGoals,
        onGoalContributions: setV23RemoteGoalContributions,
        onGoalRedemptions: setV23RemoteGoalRedemptions,
        onPillarTransfers: setV23RemotePillarTransfers,
        onTaxGuidePayments: setV23RemoteTaxGuidePayments,
        onBillReserveVault: setV23RemoteBillReserveVault,
        onProgrammedPurchases: setV23RemoteProgrammedPurchases,
        onCareerCosts: setV23RemoteCareerCosts,
        onRuleProposals: setV23RemoteRuleProposals,
        onMyAllowanceWallets: setV23RemoteWallets,
        onMyAllowanceExpenses: setV23RemoteMyExpenses,
        onError: (err) => {
          console.warn('Erro no listener do workspace:', err.message);
        },
      });
    };

    void bootstrapAndSubscribe();

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [
    isV23CloudActive,
    currentUser?.uid,
    coupleAccount?.id,
    coupleAccount?.partner1Uid,
    coupleAccount?.partner2Uid,
  ]);

  const v23Preferences = useMemo<V23WorkspacePreferences>(
    () => ({
      ...DEFAULT_V23_PREFERENCES,
      ...(v23LocalStore.preferences || {}),
      allowanceWaveOverrideByCycle: {
        ...(v23LocalStore.preferences?.allowanceWaveOverrideByCycle || {}),
      },
    }),
    [v23LocalStore.preferences]
  );

  const householdConfig = useMemo<HouseholdConfig>(() => {
    const p1TaxRate = (state.profile.partner1Fiscal?.cnpjTaxRate ?? 0) / 100;
    const p2TaxRate = (state.profile.partner2Fiscal?.cnpjTaxRate ?? 0) / 100;
    const inferredShiftTaxRate = p1TaxRate > 0 ? p1TaxRate : p2TaxRate > 0 ? p2TaxRate : 0;
    const memberTaxIds = [
      state.profile.partner1Fiscal?.cpfTaxNumber,
      state.profile.partner2Fiscal?.cpfTaxNumber,
      state.profile.partner1Name,
      state.profile.partner2Name,
    ]
      .map(v => (v || '').trim())
      .filter(v => v.length >= 4 && v !== 'Aguardando Par...');

    const memberUids = Array.from(
      new Set(
        [
          coupleAccount?.partner1Uid,
          coupleAccount?.partner2Uid,
          currentUser?.uid || 'local-user',
        ].filter((v): v is string => Boolean(v && v.trim()))
      )
    ).slice(0, 2);

    const localPatch: Partial<HouseholdConfig> = v23LocalStore.householdConfigPatch || {};
    const remotePatch: Partial<HouseholdConfig> = (v23RemoteHousehold as Partial<HouseholdConfig> | null) || {};

    return resolveHouseholdConfig({
      id: coupleAccount?.id || localPatch.id || 'local-household',
      memberUids:
        remotePatch.memberUids && remotePatch.memberUids.length > 0
          ? remotePatch.memberUids
          : localPatch.memberUids && localPatch.memberUids.length > 0
          ? localPatch.memberUids
          : memberUids,
      memberTaxIds:
        remotePatch.memberTaxIds && remotePatch.memberTaxIds.length > 0
          ? remotePatch.memberTaxIds
          : localPatch.memberTaxIds && localPatch.memberTaxIds.length > 0
          ? localPatch.memberTaxIds
          : memberTaxIds,
      cycleStartDay: remotePatch.cycleStartDay ?? localPatch.cycleStartDay,
      mandatoryGoalRate: remotePatch.mandatoryGoalRate ?? localPatch.mandatoryGoalRate,
      housingCapRate: remotePatch.housingCapRate ?? localPatch.housingCapRate,
      structureCapRate: remotePatch.structureCapRate ?? localPatch.structureCapRate,
      installmentCapMin: remotePatch.installmentCapMin ?? localPatch.installmentCapMin,
      installmentCapMax: remotePatch.installmentCapMax ?? localPatch.installmentCapMax,
      installmentCapTarget: remotePatch.installmentCapTarget ?? localPatch.installmentCapTarget,
      allowanceFloor: remotePatch.allowanceFloor ?? localPatch.allowanceFloor,
      allowanceCap: remotePatch.allowanceCap ?? localPatch.allowanceCap,
      shieldFloorMonths:
        remotePatch.shieldFloorMonths ??
        localPatch.shieldFloorMonths ??
        (state.profile.emergencyReserveMonthsTarget || 4),
      shieldTargetMonths: remotePatch.shieldTargetMonths ?? localPatch.shieldTargetMonths,
      monthlyNetYieldRate: remotePatch.monthlyNetYieldRate ?? localPatch.monthlyNetYieldRate,
      defaultShiftTaxRate:
        remotePatch.defaultShiftTaxRate ?? localPatch.defaultShiftTaxRate ?? inferredShiftTaxRate,
      goalAllocationRules:
        remotePatch.goalAllocationRules ?? localPatch.goalAllocationRules ?? [],
      ...(remotePatch.creditCards ?? localPatch.creditCards
        ? { creditCards: remotePatch.creditCards ?? localPatch.creditCards }
        : {}),
      ...(remotePatch.hospitals ?? localPatch.hospitals
        ? { hospitals: remotePatch.hospitals ?? localPatch.hospitals }
        : {}),
      ...(remotePatch.partnerCareerProfiles ?? localPatch.partnerCareerProfiles
        ? {
            partnerCareerProfiles:
              remotePatch.partnerCareerProfiles ?? localPatch.partnerCareerProfiles,
          }
        : {}),
      ...(remotePatch.equalizationTransfers ?? localPatch.equalizationTransfers
        ? {
            equalizationTransfers:
              remotePatch.equalizationTransfers ?? localPatch.equalizationTransfers,
          }
        : {}),
      ...(remotePatch.investmentPolicy ?? localPatch.investmentPolicy
        ? {
            investmentPolicy:
              normalizeInvestmentPolicy(
                remotePatch.investmentPolicy ?? localPatch.investmentPolicy
              ),
          }
        : {}),
      ...(typeof (remotePatch.shieldRecoveryMode ?? localPatch.shieldRecoveryMode) === 'boolean'
        ? {
            shieldRecoveryMode: Boolean(
              remotePatch.shieldRecoveryMode ?? localPatch.shieldRecoveryMode
            ),
          }
        : {}),
    });
  }, [
    coupleAccount?.id,
    coupleAccount?.partner1Uid,
    coupleAccount?.partner2Uid,
    currentUser?.uid,
    state.profile.partner1Fiscal?.cnpjTaxRate,
    state.profile.partner1Fiscal?.cpfTaxNumber,
    state.profile.partner2Fiscal?.cnpjTaxRate,
    state.profile.partner2Fiscal?.cpfTaxNumber,
    state.profile.partner1Name,
    state.profile.partner2Name,
    state.profile.emergencyReserveMonthsTarget,
    v23LocalStore.householdConfigPatch,
    v23RemoteHousehold,
  ]);

  householdConfigRef.current = householdConfig;

  useEffect(() => {
    if (!isV23CloudActive || !currentUser?.uid || !coupleAccount?.id) {
      setActiveInvite(null);
      return;
    }
    if (householdConfig.memberUids.length >= 2) {
      setActiveInvite(null);
      return;
    }
    let cancelled = false;
    void getActivePendingInviteForHousehold(
      db,
      currentUser.uid,
      coupleAccount.id,
      householdConfig.activeInviteCode || coupleAccount.inviteCode || null
    ).then((inv) => {
      if (!cancelled) setActiveInvite(inv);
    });
    return () => {
      cancelled = true;
    };
  }, [
    isV23CloudActive,
    currentUser?.uid,
    coupleAccount?.id,
    coupleAccount?.inviteCode,
    householdConfig.activeInviteCode,
    householdConfig.memberUids.length,
  ]);

  const v23MedicalShifts = useMemo<MedicalShiftRecord[]>(() => {
    const p1Uid = coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
    const p2Uid = coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2';

    const byId = new Map<string, MedicalShiftRecord>();
    for (const s of state.medicalShifts || []) {
      const doctorUid = s.partner === 'partner2' ? p2Uid : p1Uid;
      const mapped = mapLegacyShiftToRecord(s, doctorUid, householdConfig.defaultShiftTaxRate);
      if (mapped.id) {
        byId.set(mapped.id, mapped);
      }
    }
    if (isV23CloudActive) {
      for (const remoteShift of v23RemoteShifts) {
        if (!remoteShift.id) continue;
        // Apenas mescla remotos já existentes no state ou originados por outro parceiro/CSV
        byId.set(remoteShift.id, remoteShift);
      }
    }

    return evaluateShiftLifecycleStatuses(
      Array.from(byId.values()),
      shiftCivilToday(),
      householdConfig.hospitals
    ).sort((a, b) => (b.shiftDate || '').localeCompare(a.shiftDate || ''));
  }, [
    isV23CloudActive,
    v23RemoteShifts,
    state.medicalShifts,
    coupleAccount?.partner1Uid,
    coupleAccount?.partner2Uid,
    householdConfig.memberUids,
    householdConfig.defaultShiftTaxRate,
    householdConfig.hospitals,
    currentUser?.uid,
  ]);

  const v23Transactions = useMemo<HouseholdTransaction[]>(() => {
    const byId = new Map<string, HouseholdTransaction>();
    for (const tx of v23LocalStore.transactions || []) {
      if (tx.id) byId.set(tx.id, tx);
    }
    if (isV23CloudActive) {
      for (const tx of v23RemoteTransactions) {
        if (tx.id) byId.set(tx.id, tx);
      }
    }
    return Array.from(byId.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [isV23CloudActive, v23RemoteTransactions, v23LocalStore.transactions]);

  const v23SharedAllowanceExpenses = useMemo<SharedAllowanceExpense[]>(() => {
    const byId = new Map<string, SharedAllowanceExpense>();
    for (const item of v23LocalStore.sharedAllowanceExpenses || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemoteSharedAllowance) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [isV23CloudActive, v23RemoteSharedAllowance, v23LocalStore.sharedAllowanceExpenses]);

  const myAllowanceExpenses = useMemo<AllowanceExpense[]>(() => {
    const byId = new Map<string, AllowanceExpense>();
    for (const item of v23LocalStore.myAllowanceExpenses || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemoteMyExpenses) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [isV23CloudActive, v23RemoteMyExpenses, v23LocalStore.myAllowanceExpenses]);

  const myAllowanceWallets = useMemo<Record<string, AllowanceWallet>>(
    () => ({
      ...(v23LocalStore.myAllowanceWallets || {}),
      ...(isV23CloudActive ? v23RemoteWallets : {}),
    }),
    [isV23CloudActive, v23RemoteWallets, v23LocalStore.myAllowanceWallets]
  );

  const budgetCyclesMap = useMemo<Record<string, BudgetCycle>>(
    () => ({
      ...(v23LocalStore.budgetCycles || {}),
      ...(isV23CloudActive ? v23RemoteCycles : {}),
    }),
    [isV23CloudActive, v23RemoteCycles, v23LocalStore.budgetCycles]
  );

  const v23InstallmentPlans = useMemo<InstallmentPlan[]>(() => {
    const combinedRemote = [
      ...(v23LocalStore.installmentPlans || []),
      ...(isV23CloudActive ? v23RemoteInstallments : []),
    ];
    return mergeV23InstallmentPlans(combinedRemote, state.installments || []);
  }, [isV23CloudActive, v23RemoteInstallments, v23LocalStore.installmentPlans, state.installments]);

  const syncV23PlanFromLegacy = useCallback(
    (updatedInst: InstallmentPurchase) => {
      const matchesInst = (plan: InstallmentPlan) =>
        plan.id === updatedInst.id ||
        Boolean(
          plan.importHash &&
            updatedInst.requestId &&
            (updatedInst.requestId === plan.importHash ||
              updatedInst.requestId.endsWith(plan.importHash))
        );

      if (!updatedInst.active) {
        const targetIds = new Set<string>([updatedInst.id]);
        for (const p of [...(v23LocalStore.installmentPlans || []), ...v23RemoteInstallments]) {
          if (p.id && matchesInst(p)) targetIds.add(p.id);
        }

        setV23LocalStore((prev) => ({
          ...prev,
          installmentPlans: (prev.installmentPlans || []).filter(
            (p) => !matchesInst(p) && !(p.id && targetIds.has(p.id))
          ),
        }));
        if (isV23CloudActive && coupleAccount?.id) {
          setV23RemoteInstallments((prev) =>
            prev.filter((p) => !matchesInst(p) && !(p.id && targetIds.has(p.id)))
          );
          targetIds.forEach((planId) => {
            void deleteInstallmentPlanRemote(db, coupleAccount.id, planId).catch(() => {});
          });
        }
        return;
      }

      const totalCount = Math.max(
        1,
        updatedInst.installmentsCount ?? updatedInst.totalInstallments ?? 1
      );
      const paidCount = Math.min(totalCount, Math.max(0, updatedInst.paidInstallmentsCount || 0));
      const nextCurrent = Math.min(totalCount, paidCount + 1);
      const startCycleId = monthKeyToCycleId(
        updatedInst.startMonth ||
          (updatedInst.firstPaymentDate ? updatedInst.firstPaymentDate.slice(0, 7) : '2026-01')
      );
      const endCycleId = addCyclesToCycleId(startCycleId, totalCount - 1);
      const installmentAmount = roundMoney(
        updatedInst.installmentAmount ??
          updatedInst.installmentValue ??
          (updatedInst.totalAmount || 0) / totalCount
      );

      const existingRemote = v23RemoteInstallments.find(matchesInst);
      const existingLocal = (v23LocalStore.installmentPlans || []).find(matchesInst);
      const existing = existingRemote || existingLocal;
      if (
        !existing &&
        !updatedInst.id.startsWith('plan_') &&
        !updatedInst.id.startsWith('inst-')
      ) {
        return;
      }

      const updatedPlan: InstallmentPlan = {
        ...(existing || {}),
        id: existing?.id || updatedInst.id,
        title: updatedInst.title || updatedInst.description || existing?.title || 'Parcelamento',
        installmentAmount,
        currentInstallment: nextCurrent,
        totalInstallments: totalCount,
        startCycleId: existing?.startCycleId || startCycleId,
        endCycleId: existing?.endCycleId || endCycleId,
        importHash: existing?.importHash ?? updatedInst.requestId ?? null,
        ...(updatedInst.bankName
          ? { cardId: updatedInst.bankName }
          : existing?.cardId
          ? { cardId: existing.cardId }
          : {}),
        ...(updatedInst.purchaseDate
          ? { purchaseDate: updatedInst.purchaseDate }
          : existing?.purchaseDate
          ? { purchaseDate: existing.purchaseDate }
          : {}),
        ...(updatedInst.archetype
          ? { archetype: updatedInst.archetype }
          : existing?.archetype
          ? { archetype: existing.archetype }
          : {}),
        ...(updatedInst.eventDate
          ? { eventDate: updatedInst.eventDate }
          : existing?.eventDate
          ? { eventDate: existing.eventDate }
          : {}),
        ...(typeof updatedInst.isInternationalEvent === 'boolean'
          ? { isInternationalEvent: updatedInst.isInternationalEvent }
          : {}),
        ...(updatedInst.cashPriceForArbitrage !== undefined
          ? { cashPriceForArbitrage: updatedInst.cashPriceForArbitrage }
          : {}),
        ...(typeof updatedInst.isRecurringSubscription === 'boolean'
          ? { isRecurringSubscription: updatedInst.isRecurringSubscription }
          : {}),
        ...(updatedInst.splitRatio ? { splitRatio: updatedInst.splitRatio } : {}),
      };

      setV23LocalStore((prev) => {
        const list = prev.installmentPlans || [];
        const hasMatch = list.some(matchesInst);
        return {
          ...prev,
          installmentPlans: hasMatch
            ? list.map((p) => (matchesInst(p) ? updatedPlan : p))
            : [updatedPlan, ...list],
        };
      });

      if (isV23CloudActive && coupleAccount?.id && updatedPlan.id) {
        setV23RemoteInstallments((prev) => {
          const hasMatch = prev.some(matchesInst);
          return hasMatch
            ? prev.map((p) => (matchesInst(p) ? updatedPlan : p))
            : [updatedPlan, ...prev];
        });
        const { id: docId, ...payloadWithoutId } = updatedPlan;
        void persistInstallmentPlanRemote(db, coupleAccount.id, payloadWithoutId, docId).catch(
          () => {}
        );
      }
    },
    [v23LocalStore.installmentPlans, v23RemoteInstallments, isV23CloudActive, coupleAccount?.id]
  );

  const deleteV23PlanById = useCallback(
    (id: string) => {
      const legacyTarget = stateRef.current.installments.find((i) => i.id === id);
      const matchesTarget = (plan: InstallmentPlan) =>
        plan.id === id ||
        Boolean(
          plan.importHash &&
            legacyTarget?.requestId &&
            (legacyTarget.requestId === plan.importHash ||
              legacyTarget.requestId.endsWith(plan.importHash))
        );

      const idsToDelete = new Set<string>([id]);
      for (const p of [...(v23LocalStore.installmentPlans || []), ...v23RemoteInstallments]) {
        if (p.id && matchesTarget(p)) idsToDelete.add(p.id);
      }

      setV23LocalStore((prev) => ({
        ...prev,
        installmentPlans: (prev.installmentPlans || []).filter(
          (p) => !matchesTarget(p) && !(p.id && idsToDelete.has(p.id))
        ),
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteInstallments((prev) =>
          prev.filter((p) => !matchesTarget(p) && !(p.id && idsToDelete.has(p.id)))
        );
        idsToDelete.forEach((planId) => {
          void deleteInstallmentPlanRemote(db, coupleAccount.id, planId).catch(() => {});
        });
      }
    },
    [v23LocalStore.installmentPlans, v23RemoteInstallments, isV23CloudActive, coupleAccount?.id]
  );

  syncInstallmentV23Ref.current = {
    syncFromLegacy: syncV23PlanFromLegacy,
    deleteById: deleteV23PlanById,
  };

  const v23Goals = useMemo<Goal[]>(() => {
    const combinedRemote = [
      ...(v23LocalStore.goals || []),
      ...(isV23CloudActive ? v23RemoteGoals : []),
    ];
    return mergeV23Goals(
      combinedRemote,
      state.piggyBanks || [],
      state.protectionCurrentAmount || 0,
      autoCalculatedProtectionTarget || 20000
    );
  }, [
    isV23CloudActive,
    v23RemoteGoals,
    v23LocalStore.goals,
    state.piggyBanks,
    state.protectionCurrentAmount,
    autoCalculatedProtectionTarget,
  ]);

  const v23GoalContributions = useMemo<GoalContribution[]>(() => {
    const byId = new Map<string, GoalContribution>();
    for (const c of v23LocalStore.goalContributions || []) {
      if (c.id) byId.set(c.id, c);
    }
    if (isV23CloudActive) {
      for (const c of v23RemoteGoalContributions) {
        if (c.id) byId.set(c.id, c);
      }
    }
    return Array.from(byId.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [isV23CloudActive, v23RemoteGoalContributions, v23LocalStore.goalContributions]);

  const goalRedemptions = useMemo<GoalRedemption[]>(() => {
    const byId = new Map<string, GoalRedemption>();
    for (const item of v23LocalStore.goalRedemptions || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemoteGoalRedemptions) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || '')
    );
  }, [isV23CloudActive, v23RemoteGoalRedemptions, v23LocalStore.goalRedemptions]);

  const pillarTransfers = useMemo<InternalPillarTransfer[]>(() => {
    const byId = new Map<string, InternalPillarTransfer>();
    for (const item of v23LocalStore.pillarTransfers || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemotePillarTransfers) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || '')
    );
  }, [isV23CloudActive, v23RemotePillarTransfers, v23LocalStore.pillarTransfers]);

  const billReserveVault = useMemo<BillReserveVaultEntry[]>(() => {
    const byId = new Map<string, BillReserveVaultEntry>();
    for (const item of v23LocalStore.billReserveVault || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemoteBillReserveVault) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.purchaseDate || b.createdAt || '').localeCompare(a.purchaseDate || a.createdAt || '')
    );
  }, [isV23CloudActive, v23RemoteBillReserveVault, v23LocalStore.billReserveVault]);

  const programmedPurchases = useMemo<ProgrammedPurchaseEnvelope[]>(() => {
    const byId = new Map<string, ProgrammedPurchaseEnvelope>();
    for (const item of v23LocalStore.programmedPurchases || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemoteProgrammedPurchases) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  }, [isV23CloudActive, v23RemoteProgrammedPurchases, v23LocalStore.programmedPurchases]);

  const v23CareerCosts = useMemo<MedicalCareerCostItem[]>(() => {
    const byId = new Map<string, MedicalCareerCostItem>();
    for (const item of v23LocalStore.careerCosts || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemoteCareerCosts) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) => a.title.localeCompare(b.title));
  }, [isV23CloudActive, v23RemoteCareerCosts, v23LocalStore.careerCosts]);

  const v23CareerCostsRef = useRef<MedicalCareerCostItem[]>(v23CareerCosts);
  v23CareerCostsRef.current = v23CareerCosts;

  const allRuleProposals = useMemo<SharedRuleProposal[]>(() => {
    const byId = new Map<string, SharedRuleProposal>();
    for (const item of v23LocalStore.ruleProposals || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemoteRuleProposals) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
  }, [isV23CloudActive, v23RemoteRuleProposals, v23LocalStore.ruleProposals]);

  const ruleProposalsRef = useRef<SharedRuleProposal[]>(allRuleProposals);
  ruleProposalsRef.current = allRuleProposals;

  const billReserveVaultRef = useRef<BillReserveVaultEntry[]>(billReserveVault);
  billReserveVaultRef.current = billReserveVault;

  const programmedPurchasesRef = useRef<ProgrammedPurchaseEnvelope[]>(programmedPurchases);
  programmedPurchasesRef.current = programmedPurchases;

  const investmentPolicy = useMemo<InvestmentAllocationPolicy>(
    () =>
      householdConfig.investmentPolicy
        ? {
            ...householdConfig.investmentPolicy,
            yieldRoutingStrategy:
              householdConfig.investmentPolicy.yieldRoutingStrategy ?? 'accelerate_dreams',
            potMode:
              householdConfig.investmentPolicy.potMode ?? 'three_real_pots',
            phaseRatios:
              householdConfig.investmentPolicy.phaseRatios ?? DEFAULT_PHASE_RATIOS,
            expectedAnnualNetYieldPct:
              householdConfig.investmentPolicy.expectedAnnualNetYieldPct ?? {
                ...DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT,
              },
            autoDisableFocusOnCompletion:
              householdConfig.investmentPolicy.autoDisableFocusOnCompletion ?? true,
          }
        : {
            mode: 'auto_shield_phases',
            dreamDistributionMode: 'sequential_priority',
            yieldRoutingStrategy: 'accelerate_dreams',
            potMode: 'three_real_pots',
            potInstitutionLabel: null,
            temporaryFocusGoalId: null,
            temporaryFocusRatio: null,
            temporaryFocusReason: null,
            autoDisableFocusOnCompletion: true,
            phaseRatios: DEFAULT_PHASE_RATIOS,
            expectedAnnualNetYieldPct: { ...DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT },
            updatedAt: new Date(0).toISOString(),
          },
    [householdConfig.investmentPolicy]
  );

  const shieldRecoveryMode = useMemo<boolean>(
    () => Boolean(householdConfig.shieldRecoveryMode),
    [householdConfig.shieldRecoveryMode]
  );

  const activeCycleId = useMemo(
    () => monthKeyToCycleId(state.currentMonth),
    [state.currentMonth]
  );

  const activeWave = useMemo<1 | 2>(
    () =>
      resolveActiveWaveForCycle({
        cycleId: activeCycleId,
        currentMonthKey: state.currentMonth,
        wave2Day: v23Preferences.wave2Day,
        overrideByCycle: v23Preferences.allowanceWaveOverrideByCycle,
      }),
    [activeCycleId, state.currentMonth, v23Preferences]
  );

  const declaredMonthlyIncomeFallback = useMemo(
    () =>
      Math.max(
        0,
        (state.profile.partner1Income || 0) + (state.profile.partner2Income || 0)
      ),
    [state.profile.partner1Income, state.profile.partner2Income]
  );

  const partnerUidForLedger = useMemo(() => {
    const myUid = currentUser?.uid || 'local-user';
    const other = householdConfig.memberUids.find((id) => id !== myUid);
    return other || 'partner-b';
  }, [currentUser?.uid, householdConfig.memberUids]);

  const dualLedgerHistory6M = useMemo(
    () =>
      buildDualLedgerHistory6M({
        activeCycleId,
        householdConfig,
        preferences: v23Preferences,
        budgetCyclesMap,
        transactions: v23Transactions,
        legacyExpenses: state.expenses || [],
        fixedBills: state.coupleFixedBills || state.fixedBillAlerts || [],
        installmentPlans: v23InstallmentPlans,
        incomes: state.incomes || [],
        declaredMonthlyIncomeFallback,
        shifts: v23MedicalShifts,
        sharedAllowanceExpenses: v23SharedAllowanceExpenses,
        myAllowanceExpenses,
        myAllowanceWallets,
        goals: v23Goals,
        goalContributions: v23GoalContributions,
        billReserveVault,
        programmedPurchases,
        careerCosts: v23CareerCosts,
        uid: currentUser?.uid || 'local-user',
        partnerUid: partnerUidForLedger,
      }),
    [
      activeCycleId,
      householdConfig,
      v23Preferences,
      budgetCyclesMap,
      v23Transactions,
      state.expenses,
      state.coupleFixedBills,
      state.fixedBillAlerts,
      v23InstallmentPlans,
      state.incomes,
      declaredMonthlyIncomeFallback,
      v23MedicalShifts,
      v23SharedAllowanceExpenses,
      myAllowanceExpenses,
      myAllowanceWallets,
      v23Goals,
      v23GoalContributions,
      billReserveVault,
      programmedPurchases,
      v23CareerCosts,
      currentUser?.uid,
      partnerUidForLedger,
    ]
  );

  const activeWorkspaceEval = useMemo(() => {
    const historicalCycles = dualLedgerHistory6M
      .filter((pt) => pt.cycleId < activeCycleId)
      .map((pt) => ({
        cycleId: pt.cycleId,
        newNetIncome: pt.newNetIncome,
        cycle: budgetCyclesMap[pt.cycleId],
      }));

    return computeCycleInputsFromWorkspace({
      cycleId: activeCycleId,
      householdConfig,
      preferences: v23Preferences,
      storedCycle: budgetCyclesMap[activeCycleId],
      transactions: v23Transactions,
      legacyExpenses: state.expenses || [],
      fixedBills: state.coupleFixedBills || state.fixedBillAlerts || [],
      installmentPlans: v23InstallmentPlans,
      incomes: state.incomes || [],
      declaredMonthlyIncomeFallback,
      shifts: v23MedicalShifts,
      sharedAllowanceExpenses: v23SharedAllowanceExpenses,
      myAllowanceExpenses,
      myAllowanceWallet: myAllowanceWallets[activeCycleId],
      goals: v23Goals,
      goalContributions: v23GoalContributions,
      billReserveVault,
      programmedPurchases,
      careerCosts: v23CareerCosts,
      uid: currentUser?.uid || 'local-user',
      partnerUid: partnerUidForLedger,
      historicalCycles,
    });
  }, [
    dualLedgerHistory6M,
    activeCycleId,
    householdConfig,
    v23Preferences,
    budgetCyclesMap,
    v23Transactions,
    state.expenses,
    state.coupleFixedBills,
    state.fixedBillAlerts,
    v23InstallmentPlans,
    state.incomes,
    declaredMonthlyIncomeFallback,
    v23MedicalShifts,
    v23SharedAllowanceExpenses,
    myAllowanceExpenses,
    myAllowanceWallets,
    v23Goals,
    v23GoalContributions,
    billReserveVault,
    programmedPurchases,
    v23CareerCosts,
    currentUser?.uid,
    partnerUidForLedger,
  ]);

  const v23PillarGoals = useMemo<Goal[]>(
    () =>
      ensureSystemPillarVaults(v23Goals, {
        defaultShieldTarget: activeWorkspaceEval.shield.shieldTargetAmount,
      }),
    [v23Goals, activeWorkspaceEval.shield.shieldTargetAmount]
  );

  const v23GoalsRef = useRef<Goal[]>(v23Goals);
  v23GoalsRef.current = v23Goals;

  const v23PillarGoalsRef = useRef<Goal[]>(v23PillarGoals);
  v23PillarGoalsRef.current = v23PillarGoals;

  const v23GoalContributionsRef = useRef<GoalContribution[]>(v23GoalContributions);
  v23GoalContributionsRef.current = v23GoalContributions;

  const rollingEssentialCost = useMemo<number>(
    () =>
      calculateRollingEssentialCost(
        activeWorkspaceEval.shield.essentialMonthlyCosts,
        activeWorkspaceEval.shield.essentialMonthlyBase
      ),
    [
      activeWorkspaceEval.shield.essentialMonthlyCosts,
      activeWorkspaceEval.shield.essentialMonthlyBase,
    ]
  );

  const previousRollingEssentialCost = useMemo<number | null>(() => {
    const history = activeWorkspaceEval.shield.essentialMonthlyCosts.filter(
      (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
    );
    if (history.length < 2) return null;
    return calculateRollingEssentialCost(history.slice(0, -1), history[0]);
  }, [activeWorkspaceEval.shield.essentialMonthlyCosts]);

  const hasUnresolvedFloorBreach = useMemo<boolean>(
    () =>
      Boolean(
        shieldRecoveryMode ||
          goalRedemptions.some(
            (r) => r.isEmergencyFloorBreach && r.pillar === 'shield' && r.cycleId === activeCycleId
          )
      ),
    [shieldRecoveryMode, goalRedemptions, activeCycleId]
  );

  const shieldHealth = useMemo<ShieldHealthResult>(
    () =>
      calculateShieldHealth(
        activeWorkspaceEval.shield.currentShieldBalance,
        rollingEssentialCost,
        householdConfig.shieldFloorMonths,
        householdConfig.shieldTargetMonths,
        shieldRecoveryMode,
        {
          hasUnresolvedFloorBreach,
          previousEssentialMonthlyCost: previousRollingEssentialCost,
          costExpansionSplit: investmentPolicy.costExpansionSplit,
          phaseRatios: investmentPolicy.phaseRatios,
        }
      ),
    [
      activeWorkspaceEval.shield.currentShieldBalance,
      rollingEssentialCost,
      householdConfig.shieldFloorMonths,
      householdConfig.shieldTargetMonths,
      shieldRecoveryMode,
      hasUnresolvedFloorBreach,
      previousRollingEssentialCost,
      investmentPolicy.costExpansionSplit,
      investmentPolicy.phaseRatios,
    ]
  );

  const smartMonthlyRouting = useMemo<SmartMonthlyRoutingResult>(
    () =>
      calculateSmartMonthlyRouting({
        investableAmount: activeWorkspaceEval.waterfall.mandatoryGoal.mandatoryGoalAmount,
        goals: v23PillarGoals,
        shieldHealth,
        policy: investmentPolicy,
        shieldRecoveryMode,
      }),
    [
      activeWorkspaceEval.waterfall.mandatoryGoal.mandatoryGoalAmount,
      v23PillarGoals,
      shieldHealth,
      investmentPolicy,
      shieldRecoveryMode,
    ]
  );

  const unifiedPotSummary = useMemo<UnifiedInvestmentPotSummary>(
    () => calculateUnifiedPotSummary(v23PillarGoals, shieldHealth, investmentPolicy),
    [v23PillarGoals, shieldHealth, investmentPolicy]
  );

  const threePotsSummary = useMemo<ThreePotsSummary>(
    () =>
      calculateThreePotsSummary(
        v23PillarGoals,
        shieldHealth,
        investmentPolicy,
        programmedPurchases
      ),
    [v23PillarGoals, shieldHealth, investmentPolicy, programmedPurchases]
  );

  const investmentTimelineETA = useMemo<InvestmentTimelineETA>(
    () =>
      calculateInvestmentTimelineETA({
        goals: v23PillarGoals,
        shieldHealth,
        monthlyInvestableAmount: activeWorkspaceEval.waterfall.mandatoryGoal.mandatoryGoalAmount,
        policy: investmentPolicy,
      }),
    [
      v23PillarGoals,
      shieldHealth,
      activeWorkspaceEval.waterfall.mandatoryGoal.mandatoryGoalAmount,
      investmentPolicy,
    ]
  );

  const wealthCompass = useMemo<WealthCpfRebalanceCompass>(() => {
    const partnerAUid = householdConfig.memberUids[0] || currentUser?.uid || 'partnerA';
    const partnerBUid = householdConfig.memberUids[1] || partnerUidForLedger || 'partnerB';
    return calculateWealthCpfAndRebalanceCompass(
      v23PillarGoals.filter((g) => g.pillar === 'wealth'),
      investmentPolicy,
      {
        partnerAUid,
        partnerBUid,
        partnerAName: state.profile.partner1Name || 'Parceiro A',
        partnerBName: state.profile.partner2Name || 'Parceiro B',
      }
    );
  }, [
    v23PillarGoals,
    investmentPolicy,
    householdConfig.memberUids,
    currentUser?.uid,
    partnerUidForLedger,
    state.profile.partner1Name,
    state.profile.partner2Name,
  ]);

  const myUidForLens = currentUser?.uid || 'local-user';
  const myPartnerRoleForLens: 'partner1' | 'partner2' = useMemo(() => {
    if (coupleAccount?.partner2Uid && coupleAccount.partner2Uid === myUidForLens) {
      return 'partner2';
    }
    if (
      householdConfig.memberUids.length >= 2 &&
      householdConfig.memberUids[1] === myUidForLens
    ) {
      return 'partner2';
    }
    return 'partner1';
  }, [coupleAccount?.partner2Uid, householdConfig.memberUids, myUidForLens]);

  useEffect(() => {
    const storageUid = currentUser?.uid || 'guest';
    let restored: ViewLens = 'couple';
    try {
      const saved = localStorage.getItem(`junto_view_lens:${storageUid}`);
      restored = saved === 'individual' ? 'individual' : 'couple';
    } catch {
      restored = 'couple';
    }
    setViewLensState(restored);
    setViewModeState(restored === 'individual' ? myPartnerRoleForLens : 'couple');
  }, [currentUser?.uid, myPartnerRoleForLens]);

  const setViewLens = useCallback(
    (lens: ViewLens) => {
      setViewLensState(lens);
      setViewModeState(lens === 'individual' ? myPartnerRoleForLens : 'couple');
      try {
        const storageUid = currentUser?.uid || 'guest';
        localStorage.setItem(`junto_view_lens:${storageUid}`, lens);
      } catch {
        // Ignore storage write restrictions
      }
    },
    [currentUser?.uid, myPartnerRoleForLens]
  );

  const setViewMode = useCallback(
    (mode: 'couple' | 'partner1' | 'partner2') => {
      setViewModeState(mode);
      const nextLens: ViewLens = mode === 'couple' ? 'couple' : 'individual';
      setViewLensState(nextLens);
      try {
        const storageUid = currentUser?.uid || 'guest';
        localStorage.setItem(`junto_view_lens:${storageUid}`, nextLens);
      } catch {
        // Ignore storage write restrictions
      }
    },
    [currentUser?.uid]
  );

  const individualCycleSummary = useMemo<IndividualCycleSummary>(() => {
    const legacyRoleById = new Map<string, 'partner1' | 'partner2'>();
    for (const s of state.medicalShifts || []) {
      if (s.id) legacyRoleById.set(s.id, s.partner);
    }

    const myShiftsInCycle = v23MedicalShifts.filter((s) => {
      const paidCycle = s.paidAt ? monthKeyToCycleId(s.paidAt.slice(0, 7)) : null;
      const shiftCycle = monthKeyToCycleId(
        (s.shiftDate || s.expectedPayDate || '').slice(0, 7)
      );
      const inCycle =
        s.status === 'paid' || s.status === 'disputed'
          ? (paidCycle || shiftCycle) === activeCycleId
          : shiftCycle === activeCycleId;
      if (!inCycle) return false;

      if (s.id && legacyRoleById.has(s.id) && !isV23CloudActive) {
        return legacyRoleById.get(s.id) === myPartnerRoleForLens;
      }
      return s.doctorUid === myUidForLens;
    });

    const myPaidShiftsTotal = roundMoney(
      myShiftsInCycle
        .filter((s) => s.status === 'paid')
        .reduce((sum, s) => sum + (s.netAmount || s.grossAmount || 0), 0)
    );

    const receivableShifts = myShiftsInCycle.filter(
      (s) => s.status === 'scheduled' || s.status === 'pending_payment'
    );
    const myReceivableShiftsTotal = roundMoney(
      receivableShifts.reduce((sum, s) => sum + (s.netAmount || s.grossAmount || 0), 0)
    );

    const myShiftHoursTotal = roundMoney(
      myShiftsInCycle.reduce((sum, s) => sum + Math.max(0, s.hours || 0), 0)
    );

    const settledIncomesInMonth = (state.incomes || []).filter((inc) => {
      if (!inc) return false;
      if ((inc.date || '').slice(0, 7) !== state.currentMonth) return false;
      if (inc.status === 'internal_transfer' || inc.status === 'pending' || inc.status === 'projected') {
        return false;
      }
      if (inc.classification === 'internal_transfer' || inc.classification === 'forecast') {
        return false;
      }
      if (inc.linkedShiftId) return false;
      return true;
    });

    let myBaseIncomeTotal = 0;
    for (const inc of settledIncomesInMonth) {
      const amt = Math.max(0, inc.amount || 0);
      if (inc.recipient === myPartnerRoleForLens) {
        myBaseIncomeTotal += amt;
      } else if (!inc.recipient || inc.recipient === 'both') {
        myBaseIncomeTotal += amt * 0.5;
      }
    }

    if (
      settledIncomesInMonth.length === 0 &&
      myPaidShiftsTotal === 0 &&
      activeWorkspaceEval.waterfall.liquidity.settledBaseIncomesTotal > 0
    ) {
      const declaredOwn =
        myPartnerRoleForLens === 'partner2'
          ? state.profile.partner2Income || 0
          : state.profile.partner1Income || 0;
      const declaredTotal = (state.profile.partner1Income || 0) + (state.profile.partner2Income || 0);
      if (declaredOwn > 0) {
        myBaseIncomeTotal = declaredOwn;
      } else if (declaredTotal === 0) {
        myBaseIncomeTotal = activeWorkspaceEval.waterfall.liquidity.settledBaseIncomesTotal * 0.5;
      }
    }

    const myPaidIncomeTotal = roundMoney(myBaseIncomeTotal + myPaidShiftsTotal);
    const myAllowanceWalletRecord = activeWorkspaceEval.waterfall.closingLedgers.walletA;
    const myAllowanceBalance = myAllowanceWalletRecord.walletRecord.closingBalance;
    const myAllowanceAllocation = myAllowanceWalletRecord.monthlyAllocation;
    const myCommonContributionShare = roundMoney(Math.max(0, myPaidIncomeTotal - myAllowanceAllocation));

    return {
      myPaidIncomeTotal,
      myReceivableShiftsTotal,
      myShiftHoursTotal,
      myShiftCount: myShiftsInCycle.length,
      myReceivableShiftCount: receivableShifts.length,
      myAllowanceBalance,
      myAllowanceAllocation,
      myCommonContributionShare,
    };
  }, [
    state.medicalShifts,
    state.incomes,
    state.currentMonth,
    state.profile.partner1Income,
    state.profile.partner2Income,
    v23MedicalShifts,
    activeCycleId,
    isV23CloudActive,
    myPartnerRoleForLens,
    myUidForLens,
    activeWorkspaceEval.waterfall.liquidity.settledBaseIncomesTotal,
    activeWorkspaceEval.waterfall.closingLedgers.walletA,
  ]);

  const partnerCareerProfiles = useMemo<Record<string, PartnerCareerProfile>>(
    () => householdConfig.partnerCareerProfiles || {},
    [householdConfig.partnerCareerProfiles]
  );

  const taxGuidePayments = useMemo<TaxGuidePaymentRecord[]>(() => {
    const byId = new Map<string, TaxGuidePaymentRecord>();
    for (const item of v23LocalStore.taxGuidePayments || []) {
      if (item.id) byId.set(item.id, item);
    }
    if (isV23CloudActive) {
      for (const item of v23RemoteTaxGuidePayments) {
        if (item.id) byId.set(item.id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      (b.paidAt || b.createdAt || '').localeCompare(a.paidAt || a.createdAt || '')
    );
  }, [isV23CloudActive, v23RemoteTaxGuidePayments, v23LocalStore.taxGuidePayments]);

  const taxReserveSummary = useMemo<TaxReserveSummary>(
    () => buildTaxReserveSummary(v23MedicalShifts, taxGuidePayments),
    [v23MedicalShifts, taxGuidePayments]
  );

  const hospitalReliabilityMap = useMemo<Record<string, HospitalReliabilityMetrics>>(
    () => calculateHospitalReliabilityMetrics(v23MedicalShifts, householdConfig.hospitals),
    [v23MedicalShifts, householdConfig.hospitals]
  );

  const overdueShiftsCount = useMemo(
    () => v23MedicalShifts.filter((s) => s.status === 'overdue').length,
    [v23MedicalShifts]
  );

  const taxVaultLockedTotal = activeWorkspaceEval.waterfall.liquidity.taxVaultLockedTotal;

  const resolvePartnerDefaultTaxProfile = useCallback(
    (doctorUid: string, partnerRoleHint?: 'partner1' | 'partner2'): MemberTaxProfile | undefined => {
      const direct = partnerCareerProfiles[doctorUid]?.taxProfile;
      if (direct) return direct;

      const p1Uid = coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
      const p2Uid = coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2';
      const role: 'partner1' | 'partner2' =
        partnerRoleHint || (doctorUid === p2Uid ? 'partner2' : 'partner1');

      const roleAlias = partnerCareerProfiles[role]?.taxProfile;
      if (roleAlias) return roleAlias;

      const fiscal = role === 'partner2' ? state.profile.partner2Fiscal : state.profile.partner1Fiscal;
      const career = role === 'partner2' ? state.profile.partner2Career : state.profile.partner1Career;

      if (career?.stage === 'residencia' && !fiscal?.regime) {
        return { regime: 'scholarship_exempt' };
      }

      if (fiscal?.regime) {
        const mappedRegime: MemberTaxProfile['regime'] =
          fiscal.regime === 'pj_simples'
            ? (fiscal.cnpjTaxRate ?? 6) >= 15
              ? 'pj_simples_anexo5'
              : 'pj_simples_anexo3'
            : fiscal.regime === 'pf_autonomo'
              ? 'pf_rpa'
              : fiscal.regime === 'clt'
                ? 'pf_clt'
                : fiscal.regime === 'cooperativa'
                  ? 'cooperative'
                  : 'pj_lucro_presumido';
        return {
          regime: mappedRegime,
          dependentsCount: fiscal.dependents ?? 0,
          otherMonthlyCltGross: fiscal.cltGrossSalary ?? 0,
        };
      }

      return undefined;
    },
    [
      partnerCareerProfiles,
      coupleAccount?.partner1Uid,
      coupleAccount?.partner2Uid,
      householdConfig.memberUids,
      currentUser?.uid,
      state.profile.partner1Fiscal,
      state.profile.partner2Fiscal,
      state.profile.partner1Career,
      state.profile.partner2Career,
    ]
  );

  const previewShiftNetCalculation = useCallback(
    (params: {
      grossAmount: number;
      doctorUid?: string;
      partnerRole?: 'partner1' | 'partner2';
      hospitalId?: string;
      institution?: string;
      shiftDate?: string;
      taxProfileOverride?: MemberTaxProfile;
    }): ShiftTaxBreakdown => {
      const p1Uid = coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
      const p2Uid = coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2';
      const doctorUid =
        params.doctorUid ||
        (params.partnerRole === 'partner2' ? p2Uid : params.partnerRole === 'partner1' ? p1Uid : myUidForLens);
      const monthKey = (params.shiftDate || state.currentMonth || '').slice(0, 7);
      const hospitals = householdConfig.hospitals || [];
      const matchedHospital =
        (params.hospitalId ? hospitals.find((h) => h.id === params.hospitalId) : undefined) ||
        (params.institution
          ? hospitals.find(
              (h) => h.name.trim().toLowerCase() === params.institution!.trim().toLowerCase()
            )
          : undefined);

      const resolvedProfile: MemberTaxProfile =
        params.taxProfileOverride ||
        resolvePartnerDefaultTaxProfile(doctorUid, params.partnerRole) || {
          regime: matchedHospital?.defaultTaxRegime || 'pf_rpa',
        };

      const sameMonthShifts = v23MedicalShifts.filter(
        (s) =>
          s.status !== 'defaulted' &&
          s.doctorUid === doctorUid &&
          (s.shiftDate || s.expectedPayDate || '').slice(0, 7) === monthKey
      );

      let priorGrossInMonth = 0;
      let priorInssRetainedInMonth = 0;
      let priorTaxableBaseInMonth = 0;
      let priorIrrfRetainedInMonth = 0;

      for (const s of sameMonthShifts) {
        const inss = s.taxBreakdown?.inssAmount ?? 0;
        const irrf = s.taxBreakdown?.irrfAmount ?? 0;
        const admin = s.taxBreakdown?.adminFeeAmount ?? 0;
        priorGrossInMonth += Math.max(0, s.grossAmount - admin);
        priorInssRetainedInMonth += inss;
        priorTaxableBaseInMonth += Math.max(0, s.grossAmount - admin - inss);
        priorIrrfRetainedInMonth += irrf;
      }

      if (priorTaxableBaseInMonth > 0 && (resolvedProfile.dependentsCount ?? 0) > 0) {
        priorTaxableBaseInMonth = Math.max(
          0,
          priorTaxableBaseInMonth - (resolvedProfile.dependentsCount ?? 0) * 189.59
        );
      }

      return calculateShiftNetBreakdown({
        grossAmount: params.grossAmount,
        taxProfile: resolvedProfile,
        hospitalConfig: matchedHospital,
        monthlyContext: {
          priorGrossInMonth,
          priorInssRetainedInMonth,
          priorTaxableBaseInMonth,
          priorIrrfRetainedInMonth,
        },
      });
    },
    [
      coupleAccount?.partner1Uid,
      coupleAccount?.partner2Uid,
      householdConfig.memberUids,
      currentUser?.uid,
      myUidForLens,
      state.currentMonth,
      householdConfig.hospitals,
      resolvePartnerDefaultTaxProfile,
      v23MedicalShifts,
    ]
  );

  const anticipateOrReconcileShift = useCallback(
    async (params: {
      shiftId: string;
      paidDate?: string;
      actualPaidGross?: number;
      actualNetReceived?: number;
      disputeReason?: string;
    }): Promise<void> => {
      const paidDate = (params.paidDate || shiftCivilToday()).trim().slice(0, 10);
      const legacyShift = (stateRef.current.medicalShifts || []).find((s) => s.id === params.shiftId);
      const v23Shift = v23MedicalShifts.find((s) => s.id === params.shiftId);
      const baseRecord: MedicalShiftRecord | undefined =
        v23Shift ||
        (legacyShift
          ? mapLegacyShiftToRecord(
              legacyShift,
              legacyShift.partner === 'partner2'
                ? coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2'
                : coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user',
              householdConfig.defaultShiftTaxRate
            )
          : undefined);
      if (!baseRecord) return;

      // Se houve glosa bruta menor que o valor bruto combinado, delega ao fluxo proporcional de glosa
      if (
        params.actualPaidGross !== undefined &&
        Number.isFinite(params.actualPaidGross) &&
        params.actualPaidGross < baseRecord.grossAmount - 0.01
      ) {
        const taxProfile =
          legacyShift?.taxProfileOverride ||
          resolvePartnerDefaultTaxProfile(baseRecord.doctorUid, legacyShift?.partner) || {
            regime:
              baseRecord.taxBreakdown?.regimeApplied ||
              baseRecord.taxBreakdown?.regime ||
              'pf_rpa',
          };
        const hosp = (householdConfig.hospitals || []).find(
          (h) =>
            (baseRecord.hospitalId && h.id === baseRecord.hospitalId) ||
            h.name.trim().toLowerCase() === baseRecord.institution.trim().toLowerCase()
        );
        const glosa = calculateProportionalGlosaBreakdown({
          shift: baseRecord,
          actualPaidGross: params.actualPaidGross,
          taxProfile,
          hospitalConfig: hosp,
        });
        const disputedRecord = markShiftDisputed(
          {
            ...baseRecord,
            netAmount: glosa.actualNetPaid > 0 ? glosa.actualNetPaid : baseRecord.netAmount,
            paidAt: paidDate,
            anticipatedAt: paidDate < baseRecord.expectedPayDate ? paidDate : undefined,
            originalExpectedPayDate: baseRecord.originalExpectedPayDate ?? baseRecord.expectedPayDate,
            taxBreakdown: glosa.actualBreakdown,
          },
          glosa.actualNetPaid,
          glosa.disputedNetAmount,
          params.disputeReason || `Glosa: recebido bruto R$ ${params.actualPaidGross.toFixed(2)}`
        );

        setState((prev) => {
          const incomeId = `income-shift:${params.shiftId}`;
          const recipient = legacyShift?.partner || 'partner1';
          const nextIncomes =
            glosa.actualNetPaid > 0
              ? [
                  ...prev.incomes.filter((i) => i.id !== incomeId),
                  {
                    id: incomeId,
                    description: `Plantão ${baseRecord.institution} (Parcial/Glosa)`,
                    amount: glosa.actualNetPaid,
                    date: paidDate,
                    recipient,
                    type: 'extra' as const,
                    linkedShiftId: params.shiftId,
                  },
                ]
              : prev.incomes;
          const nextShifts = (prev.medicalShifts || []).map((s) =>
            s.id === params.shiftId
              ? {
                  ...s,
                  status: 'pending' as const,
                  v2Status: 'disputed' as const,
                  actualPayDate: paidDate,
                  paidAmount: glosa.actualNetPaid,
                  disputedAmount: glosa.disputedNetAmount,
                  disputeReason: disputedRecord.disputeReason ?? undefined,
                  taxBreakdown: glosa.actualBreakdown,
                  netAmount: glosa.actualNetPaid > 0 ? glosa.actualNetPaid : s.netAmount,
                  originalExpectedPayDate:
                    disputedRecord.originalExpectedPayDate ?? s.estimatedPayDate,
                  ...(disputedRecord.anticipatedAt
                    ? { anticipatedAt: disputedRecord.anticipatedAt }
                    : {}),
                }
              : s
          );
          return { ...prev, incomes: nextIncomes, medicalShifts: nextShifts };
        });
        if (isV23CloudActive && coupleAccount?.id) {
          await upsertMedicalShiftRemote(db, coupleAccount.id, params.shiftId, disputedRecord);
        }
        return;
      }

      // Garante taxBreakdown atualizado se não existir
      const ensuredBreakdown =
        baseRecord.taxBreakdown ||
        previewShiftNetCalculation({
          grossAmount: baseRecord.grossAmount,
          doctorUid: baseRecord.doctorUid,
          partnerRole: legacyShift?.partner,
          hospitalId: baseRecord.hospitalId ?? undefined,
          institution: baseRecord.institution,
          shiftDate: baseRecord.shiftDate,
          taxProfileOverride: legacyShift?.taxProfileOverride,
        });

      const anticipated = anticipateShiftPayment(
        {
          ...baseRecord,
          netAmount: Math.min(baseRecord.grossAmount, Math.max(0.01, ensuredBreakdown.netAmount || baseRecord.netAmount)),
          taxBreakdown: ensuredBreakdown,
        },
        paidDate,
        params.actualNetReceived
      );

      setState((prev) => {
        const target = prev.medicalShifts?.find((s) => s.id === params.shiftId);
        const netRealized = roundMoney(anticipated.paidAmount ?? anticipated.netAmount);
        const incomeId = `income-shift:${params.shiftId}`;
        const incomeItem: IncomeItem = {
          id: incomeId,
          description: `Plantão ${anticipated.institution}`,
          amount: netRealized,
          date: paidDate,
          recipient: target?.partner || 'partner1',
          type: 'extra',
          linkedShiftId: params.shiftId,
        };
        const nextIncomes =
          anticipated.status === 'paid' && netRealized > 0
            ? [...prev.incomes.filter((i) => i.id !== incomeId), incomeItem]
            : prev.incomes;

        const nextShifts = (prev.medicalShifts || []).map((s) =>
          s.id === params.shiftId
            ? {
                ...s,
                status: (anticipated.status === 'paid' ? 'received' : 'pending') as MedicalShift['status'],
                v2Status: anticipated.status,
                actualPayDate: paidDate,
                linkedIncomeId: anticipated.status === 'paid' ? incomeId : s.linkedIncomeId,
                reconciledAmount: netRealized,
                pendingAmount: anticipated.disputedAmount ?? 0,
                paidAmount: anticipated.paidAmount ?? netRealized,
                disputedAmount: anticipated.disputedAmount ?? 0,
                disputeReason: anticipated.disputeReason ?? undefined,
                overdueDays: 0,
                anticipatedAt: anticipated.anticipatedAt ?? undefined,
                originalExpectedPayDate:
                  anticipated.originalExpectedPayDate ?? s.estimatedPayDate,
                taxBreakdown: ensuredBreakdown,
                netAmount: anticipated.netAmount,
              }
            : s
        );

        return {
          ...prev,
          incomes: nextIncomes,
          medicalShifts: nextShifts,
        };
      });

      if (isV23CloudActive && coupleAccount?.id) {
        await upsertMedicalShiftRemote(db, coupleAccount.id, params.shiftId, anticipated);
      }
      triggerCelebration();
    },
    [
      v23MedicalShifts,
      coupleAccount?.id,
      coupleAccount?.partner1Uid,
      coupleAccount?.partner2Uid,
      householdConfig.memberUids,
      householdConfig.defaultShiftTaxRate,
      householdConfig.hospitals,
      currentUser?.uid,
      resolvePartnerDefaultTaxProfile,
      previewShiftNetCalculation,
      isV23CloudActive,
    ]
  );

  const markShiftGlosa = useCallback(
    async (params: {
      shiftId: string;
      actualPaidGross: number;
      paidDate?: string;
      disputeReason: string;
    }): Promise<void> => {
      await anticipateOrReconcileShift({
        shiftId: params.shiftId,
        paidDate: params.paidDate,
        actualPaidGross: params.actualPaidGross,
        disputeReason: params.disputeReason,
      });
    },
    [anticipateOrReconcileShift]
  );

  const markShiftDefaultedAction = useCallback(
    async (params: {
      shiftId: string;
      reason?: string;
      defaultedAt?: string;
    }): Promise<void> => {
      const defaultedAt = (params.defaultedAt || shiftCivilToday()).trim().slice(0, 10);
      const legacyShift = (stateRef.current.medicalShifts || []).find((s) => s.id === params.shiftId);
      const v23Shift = v23MedicalShifts.find((s) => s.id === params.shiftId);
      const baseRecord: MedicalShiftRecord | undefined =
        v23Shift ||
        (legacyShift
          ? mapLegacyShiftToRecord(
              legacyShift,
              legacyShift.partner === 'partner2'
                ? coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2'
                : coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user',
              householdConfig.defaultShiftTaxRate
            )
          : undefined);
      if (!baseRecord) return;

      const defaultedRecord = markShiftDefaulted(
        baseRecord,
        params.reason || 'Calote confirmado pelo médico',
        defaultedAt
      );

      setState((prev) => {
        const incomeId = `income-shift:${params.shiftId}`;
        return {
          ...prev,
          incomes: prev.incomes.filter((i) => i.id !== incomeId && i.linkedShiftId !== params.shiftId),
          medicalShifts: (prev.medicalShifts || []).map((s) =>
            s.id === params.shiftId
              ? {
                  ...s,
                  status: 'overdue',
                  v2Status: 'defaulted',
                  paidAmount: 0,
                  disputedAmount: 0,
                  disputeReason: defaultedRecord.disputeReason ?? undefined,
                  defaultedAt,
                  actualPayDate: undefined,
                }
              : s
          ),
        };
      });

      if (isV23CloudActive && coupleAccount?.id) {
        await upsertMedicalShiftRemote(db, coupleAccount.id, params.shiftId, defaultedRecord);
      }
    },
    [
      v23MedicalShifts,
      coupleAccount?.id,
      coupleAccount?.partner1Uid,
      coupleAccount?.partner2Uid,
      householdConfig.memberUids,
      householdConfig.defaultShiftTaxRate,
      currentUser?.uid,
      isV23CloudActive,
    ]
  );

  const settleTaxGuide = useCallback(
    async (params: {
      guideType: TaxGuideType;
      amount: number;
      competenceCycleId?: string;
      paidAt?: string;
      notes?: string;
    }): Promise<TaxGuidePaymentRecord> => {
      const amount = roundMoney(Math.max(0, params.amount));
      if (amount <= 0) {
        throw new Error('Informe um valor válido maior que zero para quitar a guia.');
      }
      const paidAt = (params.paidAt || shiftCivilToday()).trim().slice(0, 10);
      const competenceCycleId =
        params.competenceCycleId || getCycleIdFromDate(paidAt, householdConfig.cycleStartDay);
      const id = `taxguide_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const record: TaxGuidePaymentRecord = {
        id,
        guideType: params.guideType,
        competenceCycleId,
        amount,
        paidAt,
        paidByUid: currentUser?.uid || 'local-user',
        ...(params.notes?.trim() ? { notes: params.notes.trim().slice(0, 300) } : {}),
        createdAt: new Date().toISOString(),
      };

      setV23LocalStore((prev) => ({
        ...prev,
        taxGuidePayments: [record, ...(prev.taxGuidePayments || [])],
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        await persistTaxGuidePaymentRemote(db, coupleAccount.id, record, id);
      }

      triggerCelebration();
      return record;
    },
    [
      householdConfig.cycleStartDay,
      currentUser?.uid,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  // =========================================================================
  // PROTOCOLO Y v4 — COFRE DE FATURA (CRÉDITO 1x) & COMPRAS PROGRAMADAS (POTE 2A)
  // =========================================================================

  const billReserveVaultBalance = activeWorkspaceEval.waterfall.billReserveVaultBalance;
  const programmedPurchaseLockedBalance =
    activeWorkspaceEval.waterfall.programmedPurchaseLockedBalance;

  const creditDebitSummary = useMemo<CreditDebitSummary>(() => {
    const scope = viewLens === 'individual' ? 'individual' : 'couple';
    const partnerUidMap = {
      partner1Uid: coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid,
      partner2Uid: coupleAccount?.partner2Uid || householdConfig.memberUids[1] || partnerUidForLedger,
    };

    const conservativeBase = computeConservativeBaseIncome({
      incomes: state.incomes || [],
      shifts: v23MedicalShifts,
      scope,
      partnerId: scope === 'individual' ? myPartnerRoleForLens : undefined,
      partnerUidMap,
      defaultShiftTaxRate: householdConfig.defaultShiftTaxRate,
      referenceMonthKey: state.currentMonth,
      fallbackFixedMonthlyIncome: declaredMonthlyIncomeFallback,
    });

    const installmentCommitment = evaluateInstallmentCommitment({
      conservativeBaseMonthly: conservativeBase.conservativeBaseMonthly,
      activePlans: v23InstallmentPlans,
      scope,
      partnerId: scope === 'individual' ? myPartnerRoleForLens : undefined,
      partnerUidMap,
      currentCycleId: activeCycleId,
      shifts: v23MedicalShifts,
      hospitals: householdConfig.hospitals,
      creditCards: householdConfig.creditCards,
      billReserveVault,
      freeCashInAccountNow: activeWorkspaceEval.waterfall.freeCashInAccountNow,
    });

    const scopedBillReserveVault =
      scope === 'individual'
        ? billReserveVault
            .map((entry) => {
              const linked = (state.expenses || []).find(
                (e) =>
                  (entry.expenseId && e.id === entry.expenseId) ||
                  (entry.id && e.billReserveId === entry.id)
              );
              let share = 0.5;
              if (linked) {
                if (linked.splitRatio) {
                  const p1 = Number(linked.splitRatio.partner1Pct) || 0;
                  const p2 = Number(linked.splitRatio.partner2Pct) || 0;
                  const total = p1 + p2;
                  if (total > 0) {
                    share = myPartnerRoleForLens === 'partner1' ? p1 / total : p2 / total;
                  }
                } else if (linked.paidBy === 'both') {
                  share = 0.5;
                } else if (linked.paidBy === myPartnerRoleForLens) {
                  share = 1;
                } else if (linked.paidBy === 'partner1' || linked.paidBy === 'partner2') {
                  share = 0;
                }
              } else if (entry.paidByUid) {
                share = currentUser?.uid && entry.paidByUid === currentUser.uid ? 1 : 0;
              }
              return { ...entry, amount: roundMoney(entry.amount * share) };
            })
            .filter((entry) => entry.amount > 0)
        : billReserveVault;

    const resolveWeightFromSplitOrRole = (
      split?: PartnerSplitRatio | null,
      paidBy?: string,
      paidByUid?: string | null
    ): number => {
      if (scope !== 'individual') return 1;
      if (split) {
        const p1 = Number(split.partner1Pct) || 0;
        const p2 = Number(split.partner2Pct) || 0;
        const total = p1 + p2;
        if (total > 0) {
          return myPartnerRoleForLens === 'partner1' ? p1 / total : p2 / total;
        }
      }
      if (paidBy === myPartnerRoleForLens) return 1;
      if (paidBy === 'partner1' || paidBy === 'partner2') return 0;
      if (paidBy === 'both') return 0.5;
      if (paidByUid) {
        if (currentUser?.uid && paidByUid === currentUser.uid) return 1;
        const myRoleUid =
          myPartnerRoleForLens === 'partner1' ? partnerUidMap.partner1Uid : partnerUidMap.partner2Uid;
        const otherRoleUid =
          myPartnerRoleForLens === 'partner1' ? partnerUidMap.partner2Uid : partnerUidMap.partner1Uid;
        if (myRoleUid && paidByUid === myRoleUid) return 1;
        if (otherRoleUid && paidByUid === otherRoleUid) return 0;
        if (paidByUid !== 'couple' && paidByUid !== 'both') return 0;
      }
      return 0.5;
    };

    const scopedTransactionsForInvoice =
      scope === 'individual'
        ? v23Transactions
            .map((tx) => {
              const weight = resolveWeightFromSplitOrRole(null, undefined, tx.paidByUid);
              return weight > 0 ? { ...tx, amount: roundMoney(tx.amount * weight) } : null;
            })
            .filter((tx): tx is HouseholdTransaction => tx !== null && tx.amount > 0)
        : v23Transactions;

    const scopedLegacyExpensesForInvoice =
      scope === 'individual'
        ? (state.expenses || [])
            .map((exp) => {
              const weight = resolveWeightFromSplitOrRole(exp.splitRatio, exp.paidBy, undefined);
              return weight > 0 ? { ...exp, amount: roundMoney(exp.amount * weight) } : null;
            })
            .filter((exp): exp is ExpenseItem => exp !== null && exp.amount > 0)
        : state.expenses || [];

    const legacyPaidByById = new Map(
      (state.installments || []).map((inst) => [inst.id, { paidBy: inst.paidBy, splitRatio: inst.splitRatio }])
    );

    const scopedInstallmentPlansForInvoice =
      scope === 'individual'
        ? v23InstallmentPlans
            .map((plan) => {
              const linkedLegacy = plan.id ? legacyPaidByById.get(plan.id) : undefined;
              const weight = resolveWeightFromSplitOrRole(
                plan.splitRatio ?? linkedLegacy?.splitRatio,
                linkedLegacy?.paidBy,
                undefined
              );
              return weight > 0
                ? { ...plan, installmentAmount: roundMoney(plan.installmentAmount * weight) }
                : null;
            })
            .filter((plan): plan is InstallmentPlan => plan !== null && plan.installmentAmount > 0)
        : v23InstallmentPlans;

    const scopedLegacyInstallmentsForInvoice =
      scope === 'individual'
        ? (state.installments || [])
            .map((inst) => {
              const weight = resolveWeightFromSplitOrRole(inst.splitRatio, inst.paidBy, undefined);
              if (weight <= 0) return null;
              const monthly = inst.installmentAmount ?? inst.installmentValue;
              return {
                ...inst,
                totalAmount: roundMoney((inst.totalAmount || 0) * weight),
                ...(monthly !== undefined ? { installmentAmount: roundMoney(monthly * weight) } : {}),
                ...(inst.installmentValue !== undefined
                  ? { installmentValue: roundMoney(inst.installmentValue * weight) }
                  : {}),
              };
            })
            .filter((inst): inst is InstallmentPurchase => inst !== null)
        : state.installments || [];

    const invoiceTripartite = buildInvoiceTripartiteBreakdown({
      cycleId: activeCycleId,
      creditCards: householdConfig.creditCards,
      transactions: scopedTransactionsForInvoice,
      legacyExpenses: scopedLegacyExpensesForInvoice,
      installmentPlans: scopedInstallmentPlansForInvoice,
      legacyInstallments: scopedLegacyInstallmentsForInvoice,
      billReserveVault: scopedBillReserveVault,
    });

    const billReserveSummary = summarizeBillReserveVault(scopedBillReserveVault);

    const rawYieldSetting = investmentPolicy?.expectedAnnualNetYieldPct;
    const annualNetYieldPct =
      typeof rawYieldSetting === 'number' ? rawYieldSetting : rawYieldSetting?.shield ?? 10.69;
    const netMonthlyCdi =
      annualNetYieldPct > 0
        ? Math.pow(1 + annualNetYieldPct / 100, 1 / 12) - 1
        : DEFAULT_NET_MONTHLY_CDI;

    // Fonte 1: Descontos à vista via Pote 2A (Compras Programadas concluídas no Pix) + compras 1x com cashPriceForArbitrage
    const activeMonthKey = cycleIdToMonthKey(activeCycleId);
    let pote2aCashDiscounts = 0;
    let avoidedInterestTotal = 0;
    let cyclePote2aCashDiscounts = 0;
    let cycleAvoidedInterestTotal = 0;
    for (const env of programmedPurchases) {
      if (!env || env.status !== 'purchased' || env.targetAmount <= 0) continue;
      const envShare = resolveWeightFromSplitOrRole(env.splitRatio, undefined, env.ownerUid);
      if (envShare <= 0) continue;
      const isCurrentCycleEnv =
        monthKeyToCycleId((env.targetDate || env.createdAt || '').slice(0, 7)) === activeCycleId;

      const pct = Math.min(90, Math.max(0, env.cashDiscountPct ?? 0)) / 100;
      if (pct > 0) {
        const fullNominal = env.targetAmount / (1 - pct);
        const discountValue = Math.max(0, fullNominal - env.targetAmount) * envShare;
        pote2aCashDiscounts = roundMoney(pote2aCashDiscounts + discountValue);
        if (isCurrentCycleEnv) {
          cyclePote2aCashDiscounts = roundMoney(cyclePote2aCashDiscounts + discountValue);
        }
      }
      const savedMonths = Math.max(1, env.targetMonths || 3);
      const compoundYieldAvoided =
        Math.max(0, env.targetAmount * 0.5 * (Math.pow(1 + netMonthlyCdi, savedMonths) - 1)) *
        envShare;
      avoidedInterestTotal = roundMoney(avoidedInterestTotal + compoundYieldAvoided);
      if (isCurrentCycleEnv) {
        cycleAvoidedInterestTotal = roundMoney(cycleAvoidedInterestTotal + compoundYieldAvoided);
      }
    }

    let oneTimeCashDiscounts = 0;
    let cycleOneTimeCashDiscounts = 0;
    for (const tx of v23Transactions) {
      if (
        !tx ||
        !tx.cashPriceForArbitrage ||
        tx.cashPriceForArbitrage <= 0 ||
        tx.amount <= tx.cashPriceForArbitrage
      ) {
        continue;
      }
      const weight = resolveWeightFromSplitOrRole(tx.splitRatio, undefined, tx.paidByUid);
      if (weight <= 0) continue;
      const gain = (tx.amount - tx.cashPriceForArbitrage) * weight;
      oneTimeCashDiscounts = roundMoney(oneTimeCashDiscounts + gain);
      if (tx.cycleId === activeCycleId) {
        cycleOneTimeCashDiscounts = roundMoney(cycleOneTimeCashDiscounts + gain);
      }
    }

    // Fonte 2: Descontos reais obtidos em antecipações de parcelas ('antecipado')
    let prepaymentSavingsTotal = 0;
    let cyclePrepaymentSavingsTotal = 0;
    for (const inst of state.installments || []) {
      if (!inst || !inst.occurrenceRecords) continue;
      const weight = resolveWeightFromSplitOrRole(inst.splitRatio, inst.paidBy, undefined);
      if (weight <= 0) continue;
      for (const occ of Object.values(inst.occurrenceRecords)) {
        if (occ && occ.status === 'antecipado' && (occ.discountCents ?? 0) > 0) {
          const disc = ((occ.discountCents ?? 0) / 100) * weight;
          prepaymentSavingsTotal = roundMoney(prepaymentSavingsTotal + disc);
          const occMonth = (occ.paidAt || occ.competenceMonth || '').slice(0, 7);
          if (occMonth === activeMonthKey) {
            cyclePrepaymentSavingsTotal = roundMoney(cyclePrepaymentSavingsTotal + disc);
          }
        }
      }
    }

    const cashArbitrageSavingsTotal = roundMoney(pote2aCashDiscounts + oneTimeCashDiscounts);
    const cycleTotal = roundMoney(
      cyclePote2aCashDiscounts +
        cycleOneTimeCashDiscounts +
        cyclePrepaymentSavingsTotal +
        cycleAvoidedInterestTotal
    );
    const economyVaultBreakdown: EconomyVaultBreakdown = {
      cashDiscounts: cashArbitrageSavingsTotal,
      prepaymentDiscounts: prepaymentSavingsTotal,
      avoidedInterest: avoidedInterestTotal,
      total: roundMoney(cashArbitrageSavingsTotal + prepaymentSavingsTotal + avoidedInterestTotal),
      cycleTotal,
    };

    const smartSpendingScore = computeSmartSpendingScore({
      commitment: installmentCommitment,
      credit1xTotalInMonth: invoiceTripartite.layer4OneTimeCashVaultTotal,
      credit1xReservedInVaultTotal: roundMoney(
        billReserveSummary.activeReservedTotal + billReserveSummary.settledTotal
      ),
      cashArbitrageSavingsTotal: economyVaultBreakdown.cashDiscounts,
      prepaymentSavingsTotal: economyVaultBreakdown.prepaymentDiscounts,
      avoidedInterestTotal: economyVaultBreakdown.avoidedInterest,
    });

    return {
      scope,
      conservativeBase,
      sixLayerCascade: activeWorkspaceEval.waterfall.cascadeLayers,
      installmentCommitment,
      invoiceTripartite,
      smartSpendingScore,
      economyVaultBreakdown,
      billReserveSummary,
      programmedPurchaseLockedBalance,
    };
  }, [
    viewLens,
    coupleAccount?.partner1Uid,
    coupleAccount?.partner2Uid,
    householdConfig.memberUids,
    householdConfig.defaultShiftTaxRate,
    householdConfig.hospitals,
    householdConfig.creditCards,
    currentUser?.uid,
    partnerUidForLedger,
    state.incomes,
    state.currentMonth,
    state.expenses,
    state.installments,
    v23MedicalShifts,
    myPartnerRoleForLens,
    declaredMonthlyIncomeFallback,
    v23InstallmentPlans,
    activeCycleId,
    billReserveVault,
    activeWorkspaceEval.waterfall.freeCashInAccountNow,
    activeWorkspaceEval.waterfall.cascadeLayers,
    v23Transactions,
    programmedPurchases,
    programmedPurchaseLockedBalance,
    investmentPolicy?.expectedAnnualNetYieldPct,
  ]);

  const resolveCardForExpense = useCallback(
    (exp: Partial<ExpenseItem>) => {
      const cards = householdConfig.creditCards || [];
      const matched =
        cards.find((c) => c.id === exp.cardId) ||
        cards.find(
          (c) =>
            exp.bankName &&
            (c.id === exp.bankName || c.name.toLowerCase() === exp.bankName.toLowerCase())
        ) ||
        (cards.length === 1 ? cards[0] : undefined);
      return {
        cardId: matched?.id || exp.cardId || exp.bankName || 'default_card',
        cardConfig: matched ?? null,
      };
    },
    [householdConfig.creditCards]
  );

  const syncBillReserveForExpense = useCallback(
    (expense: ExpenseItem | null, deletedId?: string) => {
      const targetExpenseId = expense?.id || deletedId;
      if (!targetExpenseId) return;

      const isEligibleCredit1x = Boolean(
        expense &&
          expense.paymentMethod === 'credit' &&
          !expense.installmentId &&
          !expense.isRecurringSubscription &&
          !expense.isSplitParent &&
          !expense.isExcludedFromMonthlyBudget &&
          expense.fundingSource !== 'personal_allowance' &&
          Number.isFinite(expense.amount) &&
          expense.amount > 0
      );

      const deterministicId = `billres_${targetExpenseId}`;
      const existingReserved = billReserveVaultRef.current.filter(
        (e) =>
          e &&
          e.status === 'reserved' &&
          (e.expenseId === targetExpenseId ||
            e.id === deterministicId ||
            (expense?.billReserveId && e.id === expense.billReserveId))
      );

      if (!isEligibleCredit1x || !expense) {
        const removeIds = new Set<string>([
          deterministicId,
          ...existingReserved.map((e) => e.id).filter((id): id is string => Boolean(id)),
        ]);
        const filterOut = (list: BillReserveVaultEntry[]) =>
          list.filter(
            (e) =>
              !(
                e.status === 'reserved' &&
                (e.expenseId === targetExpenseId || (e.id && removeIds.has(e.id)))
              )
          );
        billReserveVaultRef.current = filterOut(billReserveVaultRef.current);
        setV23LocalStore((prev) => ({
          ...prev,
          billReserveVault: filterOut(prev.billReserveVault || []),
        }));
        if (isV23CloudActive && coupleAccount?.id) {
          setV23RemoteBillReserveVault((prev) => filterOut(prev));
          for (const entry of existingReserved) {
            if (entry.id) {
              void deleteBillReserveVaultEntryRemote(db, coupleAccount.id, entry.id);
            }
          }
        }
        return;
      }

      const { cardId, cardConfig } = resolveCardForExpense(expense);
      const entryId =
        existingReserved[0]?.id || expense.billReserveId || deterministicId;
      const purchaseDate = (
        expense.purchaseDate ||
        expense.date ||
        new Date().toISOString().slice(0, 10)
      ).slice(0, 10);

      const paidByUid =
        expense.authoredByUid ||
        (expense.paidBy === 'partner2'
          ? coupleAccount?.partner2Uid ||
            householdConfig.memberUids[1] ||
            currentUser?.uid ||
            'partner2'
          : expense.paidBy === 'partner1'
          ? coupleAccount?.partner1Uid ||
            householdConfig.memberUids[0] ||
            currentUser?.uid ||
            'local-user'
          : null);

      const entry = createBillReserveEntry({
        id: entryId,
        cardId,
        expenseId: expense.id,
        title: expense.description || 'Compra Crédito 1x',
        amount: expense.amount,
        purchaseDate,
        card: cardConfig,
        paidByUid,
        createdAt: existingReserved[0]?.createdAt || new Date().toISOString(),
      });

      const upsertEntry = (list: BillReserveVaultEntry[]) => {
        const matchIdx = list.findIndex(
          (item) =>
            item.id === entryId ||
            (item.status === 'reserved' && item.expenseId === expense.id)
        );
        return matchIdx >= 0
          ? list.map((item, idx) => (idx === matchIdx ? entry : item))
          : [entry, ...list];
      };
      billReserveVaultRef.current = upsertEntry(billReserveVaultRef.current);

      setV23LocalStore((prev) => ({
        ...prev,
        billReserveVault: upsertEntry(prev.billReserveVault || []),
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteBillReserveVault((prev) => upsertEntry(prev));
        void persistBillReserveVaultEntryRemote(db, coupleAccount.id, entry, entryId);
      }
    },
    [
      coupleAccount?.id,
      coupleAccount?.partner1Uid,
      coupleAccount?.partner2Uid,
      currentUser?.uid,
      householdConfig.memberUids,
      isV23CloudActive,
      resolveCardForExpense,
    ]
  );

  syncBillReserveRef.current = syncBillReserveForExpense;

  const settleBillReserveEntry = useCallback(
    async (entryId: string, settledAt: string = new Date().toISOString()): Promise<void> => {
      const target = billReserveVaultRef.current.find((e) => e.id === entryId);
      if (!target || target.status === 'settled') return;
      const updated = applySettleBillReserveEntry(target, settledAt);

      billReserveVaultRef.current = billReserveVaultRef.current.map((item) =>
        item.id === entryId ? updated : item
      );
      setV23LocalStore((prev) => ({
        ...prev,
        billReserveVault: (prev.billReserveVault || []).map((item) =>
          item.id === entryId ? updated : item
        ),
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteBillReserveVault((prev) =>
          prev.map((item) => (item.id === entryId ? updated : item))
        );
        await settleBillReserveVaultEntryRemote(db, coupleAccount.id, entryId, settledAt);
      }
      triggerCelebration();
    },
    [isV23CloudActive, coupleAccount?.id]
  );

  const settleBillReserveGroup = useCallback(
    async (
      cardId: string,
      dueDate: string,
      settledAt: string = new Date().toISOString()
    ): Promise<void> => {
      const normalizeGroupCard = (raw?: string | null) => {
        const t = (raw || '').trim();
        return !t || t === 'sem_cartao' || t === 'default_card' ? 'default_card' : t;
      };
      const targetCardKey = normalizeGroupCard(cardId);
      const targets = billReserveVaultRef.current.filter(
        (e) =>
          e.status === 'reserved' &&
          normalizeGroupCard(e.cardId) === targetCardKey &&
          (e.dueDate || '').slice(0, 10) === dueDate.slice(0, 10) &&
          Boolean(e.id)
      );
      if (targets.length === 0) return;

      const targetIds = new Set(targets.map((t) => t.id!));
      const updatedMap = new Map(
        targets.map((t) => [t.id!, applySettleBillReserveEntry(t, settledAt)])
      );

      billReserveVaultRef.current = billReserveVaultRef.current.map((item) =>
        item.id && updatedMap.has(item.id) ? updatedMap.get(item.id)! : item
      );
      setV23LocalStore((prev) => ({
        ...prev,
        billReserveVault: (prev.billReserveVault || []).map((item) =>
          item.id && updatedMap.has(item.id) ? updatedMap.get(item.id)! : item
        ),
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteBillReserveVault((prev) =>
          prev.map((item) =>
            item.id && updatedMap.has(item.id) ? updatedMap.get(item.id)! : item
          )
        );
        await Promise.all(
          Array.from(targetIds).map((id) =>
            settleBillReserveVaultEntryRemote(db, coupleAccount.id, id, settledAt)
          )
        );
      }
      triggerCelebration();
    },
    [isV23CloudActive, coupleAccount?.id]
  );

  const createProgrammedPurchase = useCallback(
    async (
      input: Omit<
        ProgrammedPurchaseEnvelope,
        'id' | 'createdAt' | 'currentAmount' | 'monthlyRequiredContribution' | 'status'
      > & {
        currentAmount?: number;
        monthlyRequiredContribution?: number;
      }
    ): Promise<ProgrammedPurchaseEnvelope> => {
      const targetAmount = roundMoney(Math.max(0.01, input.targetAmount || 0));
      const currentAmount = roundMoney(Math.max(0, input.currentAmount ?? 0));
      const targetMonths = Math.max(1, Math.trunc(input.targetMonths ?? 3));
      const monthlyRequiredContribution =
        input.monthlyRequiredContribution !== undefined
          ? roundMoney(Math.max(0, input.monthlyRequiredContribution))
          : roundMoney(Math.max(0, targetAmount - currentAmount) / targetMonths);

      const id = `progenv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const created: ProgrammedPurchaseEnvelope = {
        id,
        title: (input.title || 'Compra Programada').trim().slice(0, 200),
        targetAmount,
        currentAmount,
        ...(input.targetDate !== undefined ? { targetDate: input.targetDate } : {}),
        targetMonths,
        monthlyRequiredContribution,
        ...(input.cashDiscountPct !== undefined
          ? { cashDiscountPct: Math.max(0, Math.min(100, Number(input.cashDiscountPct))) }
          : {}),
        category: (input.category || 'outro').trim() || 'outro',
        status: currentAmount >= targetAmount - 0.005 ? 'ready' : 'saving',
        ...(input.goalId !== undefined ? { goalId: input.goalId } : {}),
        ownerUid: input.ownerUid ?? (currentUser?.uid || undefined),
        ...(input.splitRatio ? { splitRatio: input.splitRatio } : {}),
        createdAt: new Date().toISOString(),
      };

      programmedPurchasesRef.current = [created, ...programmedPurchasesRef.current];
      setV23LocalStore((prev) => ({
        ...prev,
        programmedPurchases: [created, ...(prev.programmedPurchases || [])],
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteProgrammedPurchases((prev) => [created, ...prev]);
        await persistProgrammedPurchaseEnvelopeRemote(db, coupleAccount.id, created, id);
      }
      return created;
    },
    [isV23CloudActive, coupleAccount?.id]
  );

  const fundProgrammedPurchase = useCallback(
    async (
      envelopeId: string,
      amount: number,
      source: 'free_cash' | 'pot2_free'
    ): Promise<void> => {
      const safeAmount = roundMoney(Math.max(0, amount));
      if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
        throw new Error('Informe um valor positivo para aportar na Compra Programada.');
      }

      const target = programmedPurchasesRef.current.find((env) => env.id === envelopeId);
      if (!target || (target.status !== 'saving' && target.status !== 'ready')) {
        throw new Error('Envelope de Compra Programada não encontrado ou inativo.');
      }

      if (source === 'pot2_free') {
        const currentPillarGoals = v23PillarGoalsRef.current;
        const freeDreamGoals = currentPillarGoals
          .filter((g) => g.pillar === 'dreams' && (g.currentAmount || 0) > 0)
          .slice()
          .sort((a, b) => (b.priorityOrder ?? 999) - (a.priorityOrder ?? 999));

        const freeTotal = roundMoney(
          freeDreamGoals.reduce((sum, g) => sum + Math.max(0, g.currentAmount || 0), 0)
        );
        if (freeTotal + 0.005 < safeAmount) {
          throw new Error(
            'Saldo livre no Pote 2 (Sonhos) insuficiente para transferir para esta Compra Programada.'
          );
        }

        let remainingToDeduct = safeAmount;
        const modifiedGoals = new Map<string, Goal>();
        for (const g of freeDreamGoals) {
          if (remainingToDeduct <= 0.004 || !g.id) break;
          const avail = Math.max(0, g.currentAmount || 0);
          const take = roundMoney(Math.min(remainingToDeduct, avail));
          if (take <= 0) continue;
          const nextCurrent = roundMoney(Math.max(0, avail - take));
          const basePrincipal = g.totalPrincipalContributed ?? avail;
          const principalRatio = avail > 0 ? Math.min(1, basePrincipal / avail) : 1;
          const nextPrincipal = roundMoney(Math.max(0, nextCurrent * principalRatio));
          modifiedGoals.set(g.id, {
            ...g,
            currentAmount: nextCurrent,
            totalPrincipalContributed: nextPrincipal,
            totalYieldEarned: roundMoney(nextCurrent - nextPrincipal),
          });
          remainingToDeduct = roundMoney(remainingToDeduct - take);
        }

        const updatedGoalsList = currentPillarGoals.map((g) =>
          g.id && modifiedGoals.has(g.id) ? modifiedGoals.get(g.id)! : g
        );
        v23PillarGoalsRef.current = updatedGoalsList;
        v23GoalsRef.current = updatedGoalsList;

        setV23LocalStore((prev) => ({
          ...prev,
          goals: updatedGoalsList,
        }));
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.map((pb) => {
            const mod = modifiedGoals.get(pb.id);
            return mod ? { ...pb, currentAmount: mod.currentAmount } : pb;
          }),
        }));

        if (isV23CloudActive && coupleAccount?.id) {
          setV23RemoteGoals(updatedGoalsList);
          await Promise.all(
            Array.from(modifiedGoals.values()).map((g) =>
              persistGoalRemote(db, coupleAccount.id, g, g.id!)
            )
          );
        }
      } else {
        const contribId = `contrib_prog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const fallbackDreamsGoal = v23PillarGoalsRef.current.find((g) => g.pillar === 'dreams');
        const contribPayload: Omit<GoalContribution, 'id'> = {
          goalId: target.goalId || fallbackDreamsGoal?.id || 'goal_dreams_reserve',
          amount: safeAmount,
          source: 'programmed_purchase_free_cash',
          programmedPurchaseId: envelopeId,
          contributorUid: currentUser?.uid || 'local-user',
          date: new Date().toISOString().slice(0, 10),
          cycleId: activeCycleId,
          note: `Aporte Pote 2A — ${target.title}`,
        };
        const createdContrib: GoalContribution = { id: contribId, ...contribPayload };
        v23GoalContributionsRef.current = [createdContrib, ...v23GoalContributionsRef.current];

        setV23LocalStore((prev) => ({
          ...prev,
          goalContributions: [createdContrib, ...(prev.goalContributions || [])],
        }));

        if (isV23CloudActive && coupleAccount?.id) {
          setV23RemoteGoalContributions((prev) => [createdContrib, ...prev]);
          await persistGoalContributionRemote(db, coupleAccount.id, contribPayload, contribId);
        }
      }

      const nextAmount = roundMoney(target.currentAmount + safeAmount);
      const updatedEnvelope: ProgrammedPurchaseEnvelope = {
        ...target,
        currentAmount: nextAmount,
        status: nextAmount >= target.targetAmount - 0.005 ? 'ready' : 'saving',
      };

      programmedPurchasesRef.current = programmedPurchasesRef.current.map((item) =>
        item.id === envelopeId ? updatedEnvelope : item
      );
      setV23LocalStore((prev) => ({
        ...prev,
        programmedPurchases: (prev.programmedPurchases || []).map((item) =>
          item.id === envelopeId ? updatedEnvelope : item
        ),
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteProgrammedPurchases((prev) =>
          prev.map((item) => (item.id === envelopeId ? updatedEnvelope : item))
        );
        await persistProgrammedPurchaseEnvelopeRemote(
          db,
          coupleAccount.id,
          updatedEnvelope,
          envelopeId
        );
      }

      triggerCelebration();
    },
    [activeCycleId, currentUser?.uid, isV23CloudActive, coupleAccount?.id]
  );

  const completeProgrammedPurchasePix = useCallback(
    async (envelopeId: string): Promise<void> => {
      const target = programmedPurchasesRef.current.find((env) => env.id === envelopeId);
      if (!target || (target.status !== 'saving' && target.status !== 'ready')) {
        throw new Error('Envelope de Compra Programada não disponível para conclusão.');
      }
      if (target.currentAmount + 0.005 < target.targetAmount && target.status !== 'ready') {
        throw new Error('Meta ainda não atingida: aporte o restante antes de concluir no Pix.');
      }

      const updatedEnvelope: ProgrammedPurchaseEnvelope = {
        ...target,
        status: 'purchased',
      };

      programmedPurchasesRef.current = programmedPurchasesRef.current.map((item) =>
        item.id === envelopeId ? updatedEnvelope : item
      );
      setV23LocalStore((prev) => ({
        ...prev,
        programmedPurchases: (prev.programmedPurchases || []).map((item) =>
          item.id === envelopeId ? updatedEnvelope : item
        ),
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteProgrammedPurchases((prev) =>
          prev.map((item) => (item.id === envelopeId ? updatedEnvelope : item))
        );
        await persistProgrammedPurchaseEnvelopeRemote(
          db,
          coupleAccount.id,
          updatedEnvelope,
          envelopeId
        );
      }

      const pct = Math.max(0, Math.min(90, target.cashDiscountPct ?? 0)) / 100;
      const estimatedSavings =
        pct > 0
          ? roundMoney(target.targetAmount / (1 - pct) - target.targetAmount)
          : 0;
      setState((prev) => ({
        ...prev,
        notifications: [
          {
            id: `notif-progenv-pix-${Date.now()}`,
            title: 'Compra Programada Concluída no Pix!',
            message:
              estimatedSavings > 0
                ? `"${target.title}" quitada à vista no Pote 2A com economia estimada de R$ ${estimatedSavings.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} sem tocar no orçamento mensal.`
                : `"${target.title}" quitada à vista com saldo do Pote 2A sem comprometer o orçamento mensal.`,
            timestamp: 'Agora mesmo',
            type: 'success',
            isRead: false,
          },
          ...prev.notifications,
        ],
      }));

      triggerCelebration();
    },
    [isV23CloudActive, coupleAccount?.id]
  );

  const cancelProgrammedPurchase = useCallback(
    async (envelopeId: string): Promise<void> => {
      const target = programmedPurchasesRef.current.find((env) => env.id === envelopeId);
      if (!target || (target.status !== 'saving' && target.status !== 'ready')) return;

      const refundAmount = roundMoney(Math.max(0, target.currentAmount || 0));
      let refundedGoal: Goal | null = null;
      let nextGoalsList: Goal[] | null = null;

      if (refundAmount > 0) {
        const currentGoals = v23PillarGoalsRef.current;
        const targetDreamGoal =
          (target.goalId
            ? currentGoals.find((g) => g.id === target.goalId && g.pillar === 'dreams')
            : undefined) || currentGoals.find((g) => g.pillar === 'dreams');

        if (targetDreamGoal?.id) {
          const nextCurrent = roundMoney((targetDreamGoal.currentAmount || 0) + refundAmount);
          const basePrincipal =
            targetDreamGoal.totalPrincipalContributed ?? targetDreamGoal.currentAmount ?? 0;
          const nextPrincipal = roundMoney(basePrincipal + refundAmount);
          refundedGoal = {
            ...targetDreamGoal,
            currentAmount: nextCurrent,
            totalPrincipalContributed: nextPrincipal,
            totalYieldEarned: roundMoney(nextCurrent - nextPrincipal),
          };
          nextGoalsList = currentGoals.map((g) =>
            g.id === refundedGoal!.id ? refundedGoal! : g
          );
        } else {
          refundedGoal = {
            id: 'goal_dreams_reserve',
            title: 'Fundo de Sonhos & Bens',
            pillar: 'dreams',
            targetAmount: Math.max(5000, refundAmount),
            currentAmount: refundAmount,
            autoAllocateWeight: 25,
            totalPrincipalContributed: refundAmount,
            totalYieldEarned: 0,
            priorityOrder: 1,
          };
          nextGoalsList = [...currentGoals, refundedGoal];
        }

        v23PillarGoalsRef.current = nextGoalsList;
        v23GoalsRef.current = nextGoalsList;

        setV23LocalStore((prev) => ({
          ...prev,
          goals: nextGoalsList!,
        }));
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.map((pb) =>
            refundedGoal && pb.id === refundedGoal.id
              ? { ...pb, currentAmount: refundedGoal.currentAmount }
              : pb
          ),
        }));

        if (isV23CloudActive && coupleAccount?.id && refundedGoal.id) {
          setV23RemoteGoals(nextGoalsList);
          await persistGoalRemote(db, coupleAccount.id, refundedGoal, refundedGoal.id);
        }
      }

      const updatedEnvelope: ProgrammedPurchaseEnvelope = {
        ...target,
        currentAmount: 0,
        status: 'cancelled',
      };

      programmedPurchasesRef.current = programmedPurchasesRef.current.map((item) =>
        item.id === envelopeId ? updatedEnvelope : item
      );
      setV23LocalStore((prev) => ({
        ...prev,
        programmedPurchases: (prev.programmedPurchases || []).map((item) =>
          item.id === envelopeId ? updatedEnvelope : item
        ),
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteProgrammedPurchases((prev) =>
          prev.map((item) => (item.id === envelopeId ? updatedEnvelope : item))
        );
        await persistProgrammedPurchaseEnvelopeRemote(
          db,
          coupleAccount.id,
          updatedEnvelope,
          envelopeId
        );
      }

      if (refundAmount > 0 && refundedGoal) {
        setState((prev) => ({
          ...prev,
          notifications: [
            {
              id: `notif-progenv-cancel-${Date.now()}`,
              title: 'Envelope 2A Cancelado e Devolvido ao Pote 2',
              message: `R$ ${refundAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} de "${target.title}" retornou para "${refundedGoal!.title}" no Pote 2 (Sonhos).`,
              timestamp: 'Agora mesmo',
              type: 'info',
              isRead: false,
            },
            ...prev.notifications,
          ],
        }));
      }
    },
    [isV23CloudActive, coupleAccount?.id]
  );

  const v23ExistingHashes = useMemo<string[]>(() => {
    const hashes = new Set<string>(v23ConfirmedHashes);
    for (const tx of v23Transactions) {
      if (tx.importHash) hashes.add(tx.importHash);
    }
    for (const exp of state.expenses) {
      if (exp.operationId?.startsWith('csv-hash:')) {
        hashes.add(exp.operationId.slice('csv-hash:'.length));
      }
    }
    for (const inst of state.installments) {
      if (inst.requestId?.startsWith('csv-hash:')) {
        hashes.add(inst.requestId.slice('csv-hash:'.length));
      }
    }
    return Array.from(hashes);
  }, [v23ConfirmedHashes, v23Transactions, state.expenses, state.installments]);

  const confirmCsvTriage = async (params: {
    staged: StagedCsvTransaction;
    destination: TriageDestination;
    bucket?: TransactionBucket;
    sharedCategory?: string;
    reconcileShiftId?: string;
  }): Promise<ConfirmStagedTransactionResult> => {
    const uid = currentUser?.uid || 'local-user';
    const householdId = coupleAccount?.id;
    const bucketToCategory: Record<TransactionBucket, CategoryKey> = {
      housing: 'moradia',
      fixed_essential: 'protecao',
      fixed_cancelable: 'lazer',
      groceries: 'comida',
      routine: 'lazer',
      buffer: 'protecao',
    };

    let result: ConfirmStagedTransactionResult;

    if (currentUser?.uid && (params.destination === 'solo_allowance' || householdId)) {
      result = await confirmStagedTransactionRoute({
        staged: params.staged,
        destination: params.destination,
        uid,
        householdId,
        bucket: params.bucket,
        sharedCategory: params.sharedCategory,
        householdConfig,
        reconcileShiftId: params.reconcileShiftId,
        existingShifts: v23MedicalShifts,
      });
    } else {
      // Modo offline/local-only: aplica validacoes de teto e garante blindagem (zero-escrita em colecao do casal para solo_allowance)
      result = await confirmStagedTransactionRoute({
        staged: params.staged,
        destination: params.destination,
        uid,
        householdId: householdId || 'local-household',
        bucket: params.bucket,
        sharedCategory: params.sharedCategory,
        householdConfig,
        reconcileShiftId: params.reconcileShiftId,
        existingShifts: v23MedicalShifts,
        writer: {
          getDocData: async () => null,
          setDocData: async () => {},
        },
      });
    }

    setV23ConfirmedHashes(prev =>
      prev.includes(params.staged.importHash) ? prev : [...prev, params.staged.importHash]
    );

    if (params.destination === 'solo_allowance' && result.allowanceExpense) {
      const expenseId = `priv_${params.staged.importHash.slice(0, 24)}`;
      setV23LocalStore((prev) => ({
        ...prev,
        myAllowanceExpenses: [
          { id: expenseId, ...result.allowanceExpense! },
          ...(prev.myAllowanceExpenses || []).filter((e) => e.importHash !== params.staged.importHash),
        ],
        myAllowanceWallets: result.updatedWallet
          ? {
              ...(prev.myAllowanceWallets || {}),
              [params.staged.cycleId]: result.updatedWallet,
            }
          : prev.myAllowanceWallets,
      }));
    } else if (params.destination === 'house_routine') {
      const chosenBucket = params.bucket || params.staged.suggestedBucket || 'routine';
      const mappedCat = bucketToCategory[chosenBucket] || 'lazer';
      const txId = `csv-tx-${params.staged.importHash.slice(0, 16)}`;
      if (result.householdTransaction || result.installmentPlan) {
        setV23LocalStore((prev) => ({
          ...prev,
          transactions: result.householdTransaction
            ? [
                { id: txId, ...result.householdTransaction },
                ...(prev.transactions || []).filter((t) => t.importHash !== params.staged.importHash),
              ]
            : prev.transactions,
          installmentPlans: result.installmentPlan
            ? [
                { id: `plan_${params.staged.importHash.slice(0, 16)}`, ...result.installmentPlan },
                ...(prev.installmentPlans || []).filter(
                  (p) => p.importHash !== params.staged.importHash
                ),
              ]
            : prev.installmentPlans,
        }));
      }
      setState(prev => {
        const nextExpenses = prev.expenses.some(e => e.id === txId)
          ? prev.expenses
          : [
              {
                id: txId,
                description: params.staged.installment?.cleanTitle || params.staged.description,
                amount: roundMoney(params.staged.amount),
                category: mappedCat,
                date: params.staged.date,
                paidBy: 'both' as const,
                assignedTo: 'couple' as const,
                triageDone: true,
                operationId: `csv-hash:${params.staged.importHash}`,
                bankName: params.staged.accountLabel,
              },
              ...prev.expenses,
            ];

        const nextInstallments = [...prev.installments];
        if (params.staged.installment) {
          const planId = `csv-plan-${params.staged.importHash.slice(0, 16)}`;
          if (!nextInstallments.some(i => i.id === planId)) {
            nextInstallments.unshift({
              id: planId,
              title: params.staged.installment.cleanTitle,
              category: mappedCat,
              type: 'card_consumption',
              totalAmount: roundMoney(
                params.staged.amount * params.staged.installment.totalInstallments
              ),
              installmentsCount: params.staged.installment.totalInstallments,
              installmentAmount: roundMoney(params.staged.amount),
              startMonth: params.staged.installment.draft.startCycleId.replace('_', '-'),
              paidInstallmentsCount: params.staged.installment.currentInstallment,
              active: true,
              paidBy: 'both',
              requestId: `csv-hash:${params.staged.importHash}`,
            });
          }
        }

        return {
          ...prev,
          expenses: nextExpenses,
          installments: nextInstallments,
        };
      });
    } else if (params.destination === 'shared_allowance') {
      const txId = `csv-shared-${params.staged.importHash.slice(0, 16)}`;
      if (result.sharedAllowanceExpense) {
        setV23LocalStore((prev) => ({
          ...prev,
          sharedAllowanceExpenses: [
            { id: txId, ...result.sharedAllowanceExpense! },
            ...(prev.sharedAllowanceExpenses || []).filter(
              (s) => s.importHash !== params.staged.importHash
            ),
          ],
        }));
      }
      setState(prev => {
        if (prev.expenses.some(e => e.id === txId)) return prev;
        return {
          ...prev,
          expenses: [
            {
              id: txId,
              description: `${params.staged.description} (Mesada 50/50)`,
              amount: roundMoney(params.staged.amount),
              category: 'lazer',
              date: params.staged.date,
              paidBy: 'both',
              assignedTo: 'couple',
              fundingSource: 'personal_allowance',
              isExcludedFromMonthlyBudget: true,
              triageDone: true,
              operationId: `csv-hash:${params.staged.importHash}`,
            },
            ...prev.expenses,
          ],
        };
      });
    } else if (params.destination === 'internal' && params.reconcileShiftId) {
      markShiftAsReceivedDirectly(params.reconcileShiftId, params.staged.date, true);
    }

    return result;
  };

  // =========================================================================
  // AÇÕES SOBERANAS v2.3 (Protocolos B.0-B.4 + C.1)
  // =========================================================================
  const updateV23Preferences = useCallback((patch: Partial<V23WorkspacePreferences>) => {
    setV23LocalStore((prev) => ({
      ...prev,
      preferences: {
        ...DEFAULT_V23_PREFERENCES,
        ...(prev.preferences || {}),
        ...patch,
        allowanceWaveOverrideByCycle: {
          ...(prev.preferences?.allowanceWaveOverrideByCycle || {}),
          ...(patch.allowanceWaveOverrideByCycle || {}),
        },
      },
    }));
  }, []);

  const saveHouseholdConfig = useCallback(
    async (
      patch: Partial<HouseholdConfig>,
      prefPatch?: Partial<V23WorkspacePreferences>
    ): Promise<void> => {
      const nextConfig = resolveHouseholdConfig({
        ...householdConfig,
        ...patch,
      });

      // Recalcular closingMonth e dueDate das entradas pendentes ('reserved') quando cartões forem editados
      const updatedReserveEntries: BillReserveVaultEntry[] = [];
      if (patch.creditCards !== undefined && billReserveVaultRef.current.length > 0) {
        const cards = nextConfig.creditCards || [];
        const recalculatedVault = billReserveVaultRef.current.map((entry) => {
          if (!entry || entry.status !== 'reserved') return entry;
          const matchedCard =
            cards.find((c) => c.id === entry.cardId) ||
            cards.find((c) => c.name.toLowerCase() === (entry.cardId || '').toLowerCase()) ||
            (entry.cardId === 'default_card' && cards.length === 1 ? cards[0] : undefined);
          if (!matchedCard) return entry;
          const schedule = computeCardBillingCycleAndDueDate({
            purchaseDate: entry.purchaseDate,
            card: matchedCard,
          });
          if (
            schedule.closingMonth !== entry.closingMonth ||
            schedule.dueDate !== entry.dueDate
          ) {
            const nextEntry: BillReserveVaultEntry = {
              ...entry,
              closingMonth: schedule.closingMonth,
              dueDate: schedule.dueDate,
            };
            updatedReserveEntries.push(nextEntry);
            return nextEntry;
          }
          return entry;
        });

        if (updatedReserveEntries.length > 0) {
          billReserveVaultRef.current = recalculatedVault;
        }
      }

      setV23LocalStore((prev) => ({
        ...prev,
        householdConfigPatch: {
          ...(prev.householdConfigPatch || {}),
          ...patch,
        },
        ...(updatedReserveEntries.length > 0
          ? { billReserveVault: billReserveVaultRef.current }
          : {}),
        preferences: prefPatch
          ? {
              ...DEFAULT_V23_PREFERENCES,
              ...(prev.preferences || {}),
              ...prefPatch,
            }
          : prev.preferences,
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        if (updatedReserveEntries.length > 0) {
          setV23RemoteBillReserveVault(billReserveVaultRef.current);
          await Promise.all(
            updatedReserveEntries.map((entry) =>
              entry.id
                ? persistBillReserveVaultEntryRemote(db, coupleAccount.id, entry, entry.id)
                : Promise.resolve('')
            )
          );
        }
        await saveHouseholdConfigRemote(db, coupleAccount.id, nextConfig);
      }
    },
    [householdConfig, isV23CloudActive, coupleAccount?.id]
  );

  const simulateInstallment = useCallback(
    (params: {
      purchaseAmount: number;
      installmentsCount: number;
      scope?: 'house' | 'solo_allowance';
    }): InstallmentSimulationResult => {
      const count = Math.max(1, Math.trunc(params.installmentsCount || 1));
      const monthly = roundMoney(Math.max(0, params.purchaseAmount) / count);
      if (params.scope === 'solo_allowance') {
        const floorHalf = roundMoney(householdConfig.allowanceFloor * 0.5);
        const ratio =
          householdConfig.allowanceFloor > 0
            ? monthly / householdConfig.allowanceFloor
            : monthly > 0
            ? Infinity
            : 0;
        const blocked = monthly > floorHalf + 0.005;
        return {
          monthlyInstallment: monthly,
          currentInstallmentRatio: 0,
          projectedInstallmentsTotal: monthly,
          projectedInstallmentRatio: ratio,
          targetRate: 0.35,
          maxRate: 0.5,
          allowanceReductionPerPartner: monthly,
          payoffCycleId: addCyclesToCycleId(activeCycleId, count - 1),
          verdict: blocked ? 'blocked' : ratio > 0.35 ? 'caution' : 'approved',
          reason: blocked
            ? `Parcela pessoal (R$ ${monthly.toFixed(2)}) excede 50% do piso da mesada (R$ ${floorHalf.toFixed(2)}).`
            : `Parcela cabe dentro do limite de 50% do piso da sua mesada (até R$ ${floorHalf.toFixed(2)}/mês).`,
        };
      }

      return simulateInstallmentPurchase({
        purchaseAmount: params.purchaseAmount,
        installmentsCount: count,
        currentInstallmentsTotal: activeWorkspaceEval.waterfall.guards.installments.total,
        referenceIncome3M: activeWorkspaceEval.waterfall.liquidity.referenceIncome3M,
        startCycleId: activeCycleId,
        householdConfig,
        currentNewNetIncome: activeWorkspaceEval.waterfall.liquidity.newNetIncome,
        currentActualStructureTotal:
          activeWorkspaceEval.waterfall.guards.structure.actualStructureTotal,
        currentMandatoryGoalAmount:
          activeWorkspaceEval.waterfall.mandatoryGoal.mandatoryGoalAmount,
      });
    },
    [
      householdConfig,
      activeCycleId,
      activeWorkspaceEval.waterfall,
    ]
  );

  const addCascadeTransaction = useCallback(
    async (params: {
      destination: V23CascadeDestination;
      title: string;
      amount: number;
      date: string;
      bucket?: TransactionBucket;
      sharedCategory?: string;
      installmentsCount?: number;
      paymentMethod?: 'pix' | 'debit' | 'credit' | 'cash';
      cardId?: string;
      archetype?: ExpenseArchetype;
      eventDate?: string | null;
      isInternationalEvent?: boolean;
      cashPriceForArbitrage?: number | null;
      isRecurringSubscription?: boolean;
      splitRatio?: PartnerSplitRatio | null;
    }): Promise<void> => {
      const uid = currentUser?.uid || 'local-user';
      const safeTitle = params.title.trim().slice(0, 200) || 'Lançamento';
      const amount = roundMoney(Math.abs(params.amount));
      if (amount <= 0) throw new Error('Informe um valor maior que zero.');

      const cycleId = monthKeyToCycleId((params.date || state.currentMonth).slice(0, 7));
      const importHash = `v23-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const installmentsCount = Math.max(1, Math.trunc(params.installmentsCount || 1));

      // DESTINO 4: INTERNO (zero impacto na cascata)
      if (params.destination === 'internal') {
        return;
      }

      // DESTINO 2: MESADA — SÓ MINHA (ISOLAMENTO ESTRITO EM /users/{uid}/)
      if (params.destination === 'solo_allowance') {
        const monthlyAmount =
          installmentsCount > 1 ? roundMoney(amount / installmentsCount) : amount;
        const maxPersonalInstallment = roundMoney(householdConfig.allowanceFloor * 0.5);
        if (installmentsCount > 1 && monthlyAmount > maxPersonalInstallment + 0.005) {
          throw new Error(
            `Parcela pessoal (R$ ${monthlyAmount.toFixed(2)}) excede 50% do piso da mesada (R$ ${maxPersonalInstallment.toFixed(2)}).`
          );
        }

        const installmentInfo =
          installmentsCount > 1
            ? {
                currentInstallment: 1,
                totalInstallments: installmentsCount,
                installmentAmount: monthlyAmount,
                planId: `solo-plan-${importHash}`,
              }
            : null;

        const expensePayload: Omit<AllowanceExpense, 'id'> = {
          title: safeTitle,
          amount: monthlyAmount,
          installmentInfo,
          date: params.date,
          cycleId,
          importHash,
        };

        let createdId = `priv_${importHash}`;
        if (isV23CloudActive && currentUser?.uid) {
          const persisted = await persistPrivateAllowanceExpense(
            db,
            currentUser.uid,
            expensePayload,
            householdConfig.allowanceFloor
          );
          createdId = persisted.expenseId;
        }

        setV23LocalStore((prev) => {
          const prevWallet = prev.myAllowanceWallets?.[cycleId] ||
            activeWorkspaceEval.waterfall.closingLedgers.walletA.walletRecord;
          const nextSoloSpent = roundMoney((prevWallet.soloSpent || 0) + monthlyAmount);
          const nextWallet: AllowanceWallet = {
            ...prevWallet,
            soloSpent: nextSoloSpent,
            closingBalance: roundMoney(
              (prevWallet.rolloverFromPrevious || 0) +
                (prevWallet.monthlyAllocation || 0) +
                (prevWallet.boostsNet || 0) -
                nextSoloSpent -
                (prevWallet.jointAllowanceShareSpent || 0) -
                (prevWallet.sweptToSharedGoals || 0)
            ),
          };
          return {
            ...prev,
            myAllowanceExpenses: [
              { id: createdId, ...expensePayload },
              ...(prev.myAllowanceExpenses || []),
            ],
            myAllowanceWallets: {
              ...(prev.myAllowanceWallets || {}),
              [cycleId]: nextWallet,
            },
          };
        });
        triggerCelebration();
        return;
      }

      // DESTINO 3: MESADA — DOS DOIS (50/50)
      if (params.destination === 'shared_allowance') {
        const sharedPayload: Omit<SharedAllowanceExpense, 'id'> = {
          title: safeTitle,
          category: (params.sharedCategory || 'dos_dois').slice(0, 80),
          totalAmount: amount,
          splitPerPartner: roundMoney(amount / 2),
          paidByUid: uid,
          date: params.date,
          cycleId,
          importHash,
        };

        let createdId = `shared_${importHash}`;
        if (isV23CloudActive && coupleAccount?.id) {
          createdId = await persistSharedAllowanceExpenseRemote(
            db,
            coupleAccount.id,
            sharedPayload
          );
        }

        setV23LocalStore((prev) => ({
          ...prev,
          sharedAllowanceExpenses: [
            { id: createdId, ...sharedPayload },
            ...(prev.sharedAllowanceExpenses || []),
          ],
        }));
        triggerCelebration();
        return;
      }

      // DESTINO 1: CASA & ROTINA
      const bucket = params.bucket || 'routine';
      const cards = householdConfig.creditCards || [];
      const matchedCard =
        (params.cardId ? cards.find((c) => c.id === params.cardId) : undefined) ||
        (cards.length === 1 ? cards[0] : undefined);
      const resolvedCardId = matchedCard?.id || params.cardId || undefined;

      if (installmentsCount > 1) {
        const monthlyInstallment = roundMoney(amount / installmentsCount);
        const sim = simulateInstallment({
          purchaseAmount: amount,
          installmentsCount,
          scope: 'house',
        });
        if (sim.verdict === 'blocked') {
          throw new Error(sim.reason);
        }
        const planPayload: Omit<InstallmentPlan, 'id'> = {
          title: safeTitle,
          installmentAmount: monthlyInstallment,
          currentInstallment: 1,
          totalInstallments: installmentsCount,
          startCycleId: cycleId,
          endCycleId: addCyclesToCycleId(cycleId, installmentsCount - 1),
          importHash,
          ...(resolvedCardId ? { cardId: resolvedCardId, purchaseDate: params.date } : {}),
          ...(params.archetype ? { archetype: params.archetype } : {}),
          ...(params.eventDate ? { eventDate: params.eventDate } : {}),
          ...(typeof params.isInternationalEvent === 'boolean'
            ? { isInternationalEvent: params.isInternationalEvent }
            : {}),
          ...(params.cashPriceForArbitrage !== undefined && params.cashPriceForArbitrage !== null
            ? { cashPriceForArbitrage: roundMoney(params.cashPriceForArbitrage) }
            : {}),
          ...(typeof params.isRecurringSubscription === 'boolean'
            ? { isRecurringSubscription: params.isRecurringSubscription }
            : {}),
          ...(params.splitRatio ? { splitRatio: params.splitRatio } : {}),
        };
        let createdPlanId = `plan_${importHash}`;
        if (isV23CloudActive && coupleAccount?.id) {
          createdPlanId = await persistInstallmentPlanRemote(
            db,
            coupleAccount.id,
            planPayload
          );
        }
        const createdPlan: InstallmentPlan = { id: createdPlanId, ...planPayload };
        setV23LocalStore((prev) => ({
          ...prev,
          installmentPlans: [createdPlan, ...(prev.installmentPlans || [])],
        }));
        if (isV23CloudActive) {
          setV23RemoteInstallments((prev) => [
            createdPlan,
            ...prev.filter((p) => p.id !== createdPlanId),
          ]);
        }

        // Sincronia bidirecional imediata com state.installments para Excluir / Cronograma / Adiantar / Quitar +1
        const startMonthKey = cycleIdToMonthKey(cycleId);
        const mirroredPaidBy: PaidBy = params.splitRatio
          ? params.splitRatio.partner1Pct === 100
            ? 'partner1'
            : params.splitRatio.partner2Pct === 100
            ? 'partner2'
            : 'both'
          : viewLens === 'individual'
          ? myPartnerRoleForLens
          : 'both';
        const mirroredDraft: InstallmentPurchase = {
          id: createdPlanId,
          title: safeTitle,
          category: 'compras',
          type: 'card_consumption',
          totalAmount: amount,
          installmentsCount,
          installmentAmount: monthlyInstallment,
          startMonth: startMonthKey,
          purchaseDate: params.date,
          dueDay: matchedCard?.dueDay ?? 10,
          paidInstallmentsCount: 0,
          active: true,
          paidBy: mirroredPaidBy,
          bankName: resolvedCardId || 'default_card',
          requestId: importHash,
          ...(params.archetype ? { archetype: params.archetype } : {}),
          ...(params.eventDate ? { eventDate: params.eventDate } : {}),
          ...(typeof params.isInternationalEvent === 'boolean'
            ? { isInternationalEvent: params.isInternationalEvent }
            : {}),
          ...(params.cashPriceForArbitrage !== undefined && params.cashPriceForArbitrage !== null
            ? {
                cashPriceForArbitrage: roundMoney(params.cashPriceForArbitrage),
                totalCashAmount: roundMoney(params.cashPriceForArbitrage),
              }
            : {}),
          ...(typeof params.isRecurringSubscription === 'boolean'
            ? { isRecurringSubscription: params.isRecurringSubscription }
            : {}),
          ...(params.splitRatio ? { splitRatio: params.splitRatio } : {}),
        };
        const mirroredSchedule = buildInstallmentSchedule(mirroredDraft, state.currentMonth);
        const mirroredOccurrences: Record<string, InstallmentOccurrenceRecord> = {};
        for (const occ of mirroredSchedule) {
          mirroredOccurrences[occ.occurrenceId] = occ;
        }
        const mirroredInstallment: InstallmentPurchase = {
          ...mirroredDraft,
          occurrenceRecords: mirroredOccurrences,
        };
        setState((prev) => ({
          ...prev,
          installments: [
            mirroredInstallment,
            ...prev.installments.filter((i) => i.id !== createdPlanId),
          ],
        }));

        triggerCelebration();
        return;
      }

      const createdTxId = `tx_${importHash}`;
      const isCredit1x = params.paymentMethod === 'credit';
      const schedule = isCredit1x
        ? computeCardBillingCycleAndDueDate({
            purchaseDate: params.date,
            card: matchedCard ?? null,
          })
        : null;
      const reserveEntryId = isCredit1x ? `billres_${createdTxId}` : undefined;

      const txPayload: Omit<HouseholdTransaction, 'id'> = {
        title: safeTitle,
        bucket,
        amount,
        date: params.date,
        paidByUid: uid,
        cycleId,
        importHash,
        ...(params.archetype ? { archetype: params.archetype } : {}),
        ...(typeof params.isRecurringSubscription === 'boolean'
          ? { isRecurringSubscription: params.isRecurringSubscription }
          : {}),
        ...(isCredit1x && schedule
          ? {
              cardId: resolvedCardId || 'default_card',
              purchaseDate: params.date,
              billingCycleId: monthKeyToCycleId(schedule.closingMonth),
              dueDate: schedule.dueDate,
              billReserveId: reserveEntryId,
            }
          : {}),
      };

      if (isV23CloudActive && coupleAccount?.id) {
        await persistHouseholdTransactionRemote(db, coupleAccount.id, txPayload, createdTxId);
      }

      const localTxRecord: HouseholdTransaction = {
        id: createdTxId,
        ...txPayload,
        ...(params.cashPriceForArbitrage !== undefined && params.cashPriceForArbitrage !== null
          ? { cashPriceForArbitrage: roundMoney(params.cashPriceForArbitrage) }
          : {}),
      };

      setV23LocalStore((prev) => ({
        ...prev,
        transactions: [localTxRecord, ...(prev.transactions || [])],
      }));

      if (isCredit1x && reserveEntryId) {
        const reserveEntry = createBillReserveEntry({
          id: reserveEntryId,
          cardId: resolvedCardId || 'default_card',
          expenseId: createdTxId,
          title: safeTitle,
          amount,
          purchaseDate: params.date,
          card: matchedCard ?? null,
          paidByUid: uid,
        });
        billReserveVaultRef.current = [reserveEntry, ...billReserveVaultRef.current];
        setV23LocalStore((prev) => ({
          ...prev,
          billReserveVault: [reserveEntry, ...(prev.billReserveVault || [])],
        }));
        if (isV23CloudActive && coupleAccount?.id) {
          setV23RemoteBillReserveVault((prev) => [reserveEntry, ...prev]);
          await persistBillReserveVaultEntryRemote(
            db,
            coupleAccount.id,
            reserveEntry,
            reserveEntryId
          );
        }
      }

      triggerCelebration();
    },
    [
      currentUser?.uid,
      state.currentMonth,
      viewLens,
      myPartnerRoleForLens,
      householdConfig.allowanceFloor,
      householdConfig.creditCards,
      isV23CloudActive,
      coupleAccount?.id,
      activeWorkspaceEval.waterfall.closingLedgers.walletA.walletRecord,
      simulateInstallment,
    ]
  );

  const deleteV23Transaction = useCallback(
    async (txId: string): Promise<void> => {
      if (!txId) return;
      if (isV23CloudActive && coupleAccount?.id) {
        await deleteHouseholdTransactionRemote(db, coupleAccount.id, txId);
        setV23RemoteTransactions((prev) => prev.filter((tx) => tx.id !== txId));
      }
      setV23LocalStore((prev) => ({
        ...prev,
        transactions: (prev.transactions || []).filter((tx) => tx.id !== txId),
      }));
      syncBillReserveRef.current(null, txId);
    },
    [isV23CloudActive, coupleAccount?.id]
  );

  const reclassifyTransactionBucket = useCallback(
    async (txId: string, newBucket: TransactionBucket): Promise<void> => {
      const existsInV23 = v23Transactions.some((tx) => tx.id === txId);
      if (existsInV23) {
        setV23LocalStore((prev) => ({
          ...prev,
          transactions: (prev.transactions || []).map((tx) =>
            tx.id === txId ? { ...tx, bucket: newBucket } : tx
          ),
        }));
        if (isV23CloudActive && coupleAccount?.id) {
          await updateHouseholdTransactionBucketRemote(db, coupleAccount.id, txId, newBucket);
        }
        return;
      }

      // Fallback for legacy ExpenseItem rows shown in TransactionHistoryScreen
      const mappedCategory = mapBucketToCategory(newBucket);
      const mappedNature =
        newBucket === 'fixed_essential' || newBucket === 'fixed_cancelable' ? 'fixa' : 'variavel';
      const mappedPriority = newBucket === 'fixed_cancelable' ? 'dispensavel' : 'essencial';
      setState((prev) => ({
        ...prev,
        expenses: prev.expenses.map((exp) =>
          exp.id === txId
            ? {
                ...exp,
                category: mappedCategory,
                nature: mappedNature,
                priority: mappedPriority,
              }
            : exp
        ),
      }));
    },
    [v23Transactions, isV23CloudActive, coupleAccount?.id]
  );

  const sendAllowanceBoost = useCallback(
    async (amount: number): Promise<void> => {
      const amt = roundMoney(Math.abs(amount));
      if (amt <= 0) throw new Error('Informe um valor positivo para o Turbo.');
      const myUid = currentUser?.uid || 'local-user';
      const transfer = {
        fromUid: myUid,
        toUid: partnerUidForLedger,
        amount: amt,
        createdAt: new Date().toISOString(),
      };
      const baseCycle = budgetCyclesMap[activeCycleId] || activeWorkspaceEval.cycleRecord;
      const nextCycle: BudgetCycle = {
        ...baseCycle,
        boostTransfers: [...(baseCycle.boostTransfers || []), transfer],
      };

      setV23LocalStore((prev) => ({
        ...prev,
        budgetCycles: {
          ...(prev.budgetCycles || {}),
          [activeCycleId]: nextCycle,
        },
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        await sendAllowanceBoostRemote(db, {
          householdId: coupleAccount.id,
          cycleId: activeCycleId,
          currentCycle: baseCycle,
          transfer,
        });
      }
      triggerCelebration();
    },
    [
      currentUser?.uid,
      partnerUidForLedger,
      budgetCyclesMap,
      activeCycleId,
      activeWorkspaceEval.cycleRecord,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const sweepAllowanceToGoals = useCallback(
    async (goalId: string, amount: number): Promise<void> => {
      const amt = roundMoney(Math.abs(amount));
      if (amt <= 0) throw new Error('Informe um valor maior que zero para ajudar nas metas.');
      const targetGoal = v23Goals.find((g) => g.id === goalId);
      if (!targetGoal) throw new Error('Meta selecionada não encontrada.');

      const uid = currentUser?.uid || 'local-user';
      const todayIso = new Date().toISOString().slice(0, 10);
      const currentWallet = activeWorkspaceEval.waterfall.closingLedgers.walletA.walletRecord;
      if (amt > Math.max(0, currentWallet.closingBalance) + 0.01) {
        throw new Error('Valor excede o saldo disponível na sua carteira de mesada.');
      }

      let contribId = `sweep_${Date.now()}`;
      if (isV23CloudActive && coupleAccount?.id && currentUser?.uid) {
        contribId = await sweepAllowanceToGoalsRemote(db, {
          householdId: coupleAccount.id,
          uid: currentUser.uid,
          cycleId: activeCycleId,
          goal: targetGoal,
          amount: amt,
          date: todayIso,
          currentWallet,
        });
      }

      setV23LocalStore((prev) => {
        const nextWallet: AllowanceWallet = {
          ...currentWallet,
          sweptToSharedGoals: roundMoney((currentWallet.sweptToSharedGoals || 0) + amt),
          closingBalance: roundMoney(currentWallet.closingBalance - amt),
        };
        const existingGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23Goals;
        const nextGoals = existingGoals.map((g) =>
          g.id === goalId
            ? { ...g, currentAmount: roundMoney((g.currentAmount || 0) + amt) }
            : g
        );
        return {
          ...prev,
          goals: nextGoals,
          goalContributions: [
            {
              id: contribId,
              goalId,
              amount: amt,
              source: 'partner_allowance_sweep',
              contributorUid: uid,
              date: todayIso,
              cycleId: activeCycleId,
            },
            ...(prev.goalContributions || []),
          ],
          myAllowanceWallets: {
            ...(prev.myAllowanceWallets || {}),
            [activeCycleId]: nextWallet,
          },
        };
      });

      // Keep legacy piggyBanks / protectionCurrentAmount in sync when targeting mirrored goals
      if (goalId === 'goal_escudo_principal') {
        setState((prev) => ({
          ...prev,
          protectionCurrentAmount: roundMoney((prev.protectionCurrentAmount || 0) + amt),
        }));
      } else {
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.map((pb) =>
            pb.id === goalId
              ? { ...pb, currentAmount: roundMoney((pb.currentAmount || 0) + amt) }
              : pb
          ),
        }));
      }
      triggerCelebration();
    },
    [
      v23Goals,
      currentUser?.uid,
      activeWorkspaceEval.waterfall.closingLedgers.walletA.walletRecord,
      isV23CloudActive,
      coupleAccount?.id,
      activeCycleId,
    ]
  );

  const toggleAllowanceWave = useCallback(
    async (targetWave?: 1 | 2): Promise<1 | 2> => {
      const nextWave: 1 | 2 = targetWave ?? (activeWave === 1 ? 2 : 1);
      updateV23Preferences({
        allowanceWaveOverrideByCycle: {
          [activeCycleId]: nextWave,
        },
      });

      const unlockedPerPartner =
        nextWave === 1
          ? activeWorkspaceEval.waterfall.allowance.allowanceFloor
          : activeWorkspaceEval.waterfall.allowance.fullMonthlyAllocationPerPartner;

      const updatedCycle: BudgetCycle = {
        ...activeWorkspaceEval.cycleRecord,
        unlockedAllowanceA: unlockedPerPartner,
        unlockedAllowanceB: unlockedPerPartner,
      };

      setV23LocalStore((prev) => ({
        ...prev,
        budgetCycles: {
          ...(prev.budgetCycles || {}),
          [activeCycleId]: updatedCycle,
        },
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        await upsertBudgetCycleRemote(db, coupleAccount.id, activeCycleId, updatedCycle);
      }

      if (nextWave === 2) triggerCelebration();
      return nextWave;
    },
    [
      activeWave,
      updateV23Preferences,
      activeCycleId,
      activeWorkspaceEval.waterfall.allowance.allowanceFloor,
      activeWorkspaceEval.waterfall.allowance.fullMonthlyAllocationPerPartner,
      activeWorkspaceEval.cycleRecord,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const closeCycleAndRouteSurplus = useCallback(
    async (routing: SurplusRouting): Promise<void> => {
      const nextCycleId = addCyclesToCycleId(activeCycleId, 1);
      const closingSurplus = activeWorkspaceEval.waterfall.closingLedgers.closingSurplus;
      const carryAmount = routing === 'carry_over' ? Math.max(0, closingSurplus) : 0;

      const currentCycle: BudgetCycle = {
        ...activeWorkspaceEval.cycleRecord,
        surplusRouting: routing,
      };

      const prevNextCycle = budgetCyclesMap[nextCycleId];
      const nextCycleBase: BudgetCycle = {
        newNetIncome: prevNextCycle?.newNetIncome ?? 0,
        previousMonthCarryOver: roundMoney(carryAmount),
        totalAvailableCash: roundMoney((prevNextCycle?.newNetIncome ?? 0) + carryAmount),
        mandatoryGoalAmount: prevNextCycle?.mandatoryGoalAmount ?? 0,
        housingTotal: prevNextCycle?.housingTotal ?? 0,
        essentialFixedTotal: prevNextCycle?.essentialFixedTotal ?? 0,
        cancelableFixedTotal: prevNextCycle?.cancelableFixedTotal ?? 0,
        installmentsTotal: prevNextCycle?.installmentsTotal ?? 0,
        groceriesBudget: prevNextCycle?.groceriesBudget ?? v23Preferences.defaultGroceriesBudget,
        routineBudget: prevNextCycle?.routineBudget ?? v23Preferences.defaultRoutineBudget,
        unexpectedBufferLimit:
          prevNextCycle?.unexpectedBufferLimit ?? v23Preferences.defaultBufferLimit,
        unexpectedBufferSpent: prevNextCycle?.unexpectedBufferSpent ?? 0,
        unlockedAllowanceA: prevNextCycle?.unlockedAllowanceA ?? householdConfig.allowanceFloor,
        unlockedAllowanceB: prevNextCycle?.unlockedAllowanceB ?? householdConfig.allowanceFloor,
        boostTransfers: prevNextCycle?.boostTransfers ?? [],
        closingSurplus: prevNextCycle?.closingSurplus ?? 0,
        surplusRouting: prevNextCycle?.surplusRouting ?? 'carry_over',
      };

      const uid = currentUser?.uid || 'local-user';
      const todayIso = new Date().toISOString().slice(0, 10);
      const createdContribs: GoalContribution[] = [];
      let updatedGoals = v23Goals;

      if (routing === 'goals' && closingSurplus > 0 && v23Goals.length > 0) {
        const routed = routeMonthlyInvestments({
          mandatoryGoalAmount: 0,
          optionalSurplusToInvest: closingSurplus,
          goals: v23Goals,
          shieldMetrics: activeWorkspaceEval.shield,
          goalAllocationRules: householdConfig.goalAllocationRules,
        });
        const deltaMap = new Map<string, number>();
        for (const item of routed.goalAllocations) {
          if (item.amount > 0) {
            deltaMap.set(item.goalId, item.amount);
            createdContribs.push({
              id: `surplus_${Date.now()}_${item.goalId}`,
              goalId: item.goalId,
              amount: item.amount,
              source: 'cycle_surplus',
              contributorUid: uid,
              date: todayIso,
              cycleId: activeCycleId,
            });
          }
        }
        updatedGoals = v23Goals.map((g) => {
          const added = deltaMap.get(g.id || '') || 0;
          return added > 0
            ? { ...g, currentAmount: roundMoney((g.currentAmount || 0) + added) }
            : g;
        });

        const shieldAdded = deltaMap.get('goal_escudo_principal') || 0;
        if (shieldAdded > 0 || deltaMap.size > 0) {
          setState((prev) => ({
            ...prev,
            protectionCurrentAmount: roundMoney((prev.protectionCurrentAmount || 0) + shieldAdded),
            piggyBanks: prev.piggyBanks.map((pb) => {
              const added = deltaMap.get(pb.id) || 0;
              return added > 0
                ? { ...pb, currentAmount: roundMoney((pb.currentAmount || 0) + added) }
                : pb;
            }),
          }));
        }
      }

      setV23LocalStore((prev) => ({
        ...prev,
        budgetCycles: {
          ...(prev.budgetCycles || {}),
          [activeCycleId]: currentCycle,
          [nextCycleId]: nextCycleBase,
        },
        goals: updatedGoals,
        goalContributions: [...createdContribs, ...(prev.goalContributions || [])],
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        await closeCycleAndRouteSurplusRemote(db, {
          householdId: coupleAccount.id,
          cycleId: activeCycleId,
          nextCycleId,
          currentCycle,
          nextCycleBase,
          routing,
          goals: updatedGoals,
          goalContributions: createdContribs.map(({ id: _id, ...rest }) => rest),
        });
      }
      triggerCelebration();
    },
    [
      activeCycleId,
      activeWorkspaceEval.waterfall.closingLedgers.closingSurplus,
      activeWorkspaceEval.cycleRecord,
      activeWorkspaceEval.shield,
      budgetCyclesMap,
      v23Preferences.defaultGroceriesBudget,
      v23Preferences.defaultRoutineBudget,
      v23Preferences.defaultBufferLimit,
      householdConfig.allowanceFloor,
      householdConfig.goalAllocationRules,
      currentUser?.uid,
      v23Goals,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const createV23Goal = useCallback(
    async (goalInput: Omit<Goal, 'id'> & { id?: string }): Promise<Goal> => {
      const cleanTitle = goalInput.title.trim().slice(0, 160);
      if (!cleanTitle) {
        throw new Error('Informe um título válido para o objetivo.');
      }
      const targetAmount = roundMoney(Math.max(1, Number(goalInput.targetAmount) || 0));
      const currentAmount = roundMoney(Math.max(0, Number(goalInput.currentAmount) || 0));
      const weight = Number.isFinite(goalInput.autoAllocateWeight)
        ? Math.max(0, Math.min(1000, goalInput.autoAllocateWeight))
        : 25;
      const goalId = goalInput.id || `goal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const existingDreamsMaxPriority = v23Goals
        .filter((g) => g.pillar === 'dreams')
        .reduce((maxP, g) => Math.max(maxP, g.priorityOrder ?? 0), 0);
      const principal = roundMoney(
        Math.max(0, goalInput.totalPrincipalContributed ?? currentAmount)
      );
      const created: Goal = {
        id: goalId,
        title: cleanTitle,
        pillar: goalInput.pillar,
        targetAmount,
        currentAmount,
        deadline: goalInput.deadline ?? null,
        autoAllocateWeight: weight,
        totalPrincipalContributed: principal,
        totalYieldEarned: roundMoney(
          goalInput.totalYieldEarned ?? currentAmount - principal
        ),
        ...(goalInput.isSystemVault !== undefined
          ? { isSystemVault: goalInput.isSystemVault }
          : {}),
        ...(goalInput.pillar === 'dreams'
          ? {
              priorityOrder:
                goalInput.priorityOrder !== undefined
                  ? Math.max(1, Math.trunc(goalInput.priorityOrder))
                  : existingDreamsMaxPriority + 1,
            }
          : goalInput.priorityOrder !== undefined
          ? { priorityOrder: goalInput.priorityOrder }
          : {}),
        ...(goalInput.dreamLiquidityLayer !== undefined
          ? { dreamLiquidityLayer: goalInput.dreamLiquidityLayer }
          : goalInput.pillar === 'dreams'
          ? { dreamLiquidityLayer: 'short_term_d0' as const }
          : {}),
        ...(goalInput.adjustForIpca !== undefined
          ? { adjustForIpca: Boolean(goalInput.adjustForIpca) }
          : {}),
        ...(goalInput.annualIpcaRatePct !== undefined
          ? { annualIpcaRatePct: goalInput.annualIpcaRatePct }
          : {}),
        ...(goalInput.custodyByPartner !== undefined
          ? { custodyByPartner: goalInput.custodyByPartner }
          : {}),
        ...(goalInput.lastMarkToMarketAt !== undefined
          ? { lastMarkToMarketAt: goalInput.lastMarkToMarketAt }
          : {}),
      };

      if (isV23CloudActive && coupleAccount?.id) {
        await persistGoalRemote(db, coupleAccount.id, created, goalId);
      }

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23Goals;
        const exists = baseGoals.some((g) => g.id === goalId);
        const nextGoals = exists
          ? baseGoals.map((g) => (g.id === goalId ? created : g))
          : [...baseGoals, created];
        return {
          ...prev,
          goals: nextGoals,
        };
      });

      if (isV23CloudActive) {
        setV23RemoteGoals((prev) => {
          const exists = prev.some((g) => g.id === goalId);
          return exists ? prev.map((g) => (g.id === goalId ? created : g)) : [...prev, created];
        });
      }

      if (created.pillar === 'shield') {
        setState((prev) => ({
          ...prev,
          protectionCurrentAmount: roundMoney(
            Math.max(0, prev.protectionCurrentAmount + currentAmount)
          ),
        }));
      }

      triggerCelebration();
      return created;
    },
    [isV23CloudActive, coupleAccount?.id, v23Goals]
  );

  const updateV23Goal = useCallback(
    async (goalId: string, patch: Partial<Omit<Goal, 'id'>>): Promise<void> => {
      const existing =
        v23Goals.find((g) => g.id === goalId) ||
        v23PillarGoals.find((g) => g.id === goalId);
      if (!existing) throw new Error('Objetivo não encontrado.');

      const nextCurrent = roundMoney(Math.max(0, patch.currentAmount ?? existing.currentAmount));
      const nextPrincipal = roundMoney(
        Math.max(
          0,
          patch.totalPrincipalContributed ??
            existing.totalPrincipalContributed ??
            nextCurrent
        )
      );
      const updated: Goal = {
        ...existing,
        ...patch,
        id: goalId,
        title: (patch.title ?? existing.title).trim().slice(0, 160) || existing.title,
        targetAmount: roundMoney(Math.max(1, patch.targetAmount ?? existing.targetAmount)),
        currentAmount: nextCurrent,
        deadline: patch.deadline !== undefined ? patch.deadline : (existing.deadline ?? null),
        autoAllocateWeight: Number.isFinite(patch.autoAllocateWeight ?? existing.autoAllocateWeight)
          ? Math.max(0, Math.min(1000, patch.autoAllocateWeight ?? existing.autoAllocateWeight))
          : existing.autoAllocateWeight,
        totalPrincipalContributed: nextPrincipal,
        totalYieldEarned: roundMoney(
          patch.totalYieldEarned ?? nextCurrent - nextPrincipal
        ),
      };

      if (isV23CloudActive && coupleAccount?.id) {
        await persistGoalRemote(db, coupleAccount.id, updated, goalId);
      }

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23PillarGoals;
        const exists = baseGoals.some((g) => g.id === goalId);
        return {
          ...prev,
          goals: exists
            ? baseGoals.map((g) => (g.id === goalId ? updated : g))
            : [...baseGoals, updated],
        };
      });

      if (isV23CloudActive) {
        setV23RemoteGoals((prev) => {
          const exists = prev.some((g) => g.id === goalId);
          return exists ? prev.map((g) => (g.id === goalId ? updated : g)) : [...prev, updated];
        });
      }

      if (
        (goalId === 'goal_escudo_principal' || goalId === SYSTEM_SHIELD_VAULT_ID) &&
        patch.currentAmount !== undefined
      ) {
        setState((prev) => ({
          ...prev,
          protectionCurrentAmount: updated.currentAmount,
        }));
      } else if (stateRef.current.piggyBanks.some((pb) => pb.id === goalId)) {
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.map((pb) =>
            pb.id === goalId
              ? {
                  ...pb,
                  name: updated.title,
                  targetAmount: updated.targetAmount,
                  currentAmount: updated.currentAmount,
                  deadlineDate: updated.deadline ?? undefined,
                  isFireEligible: updated.pillar === 'wealth',
                }
              : pb
          ),
        }));
      }
    },
    [v23Goals, v23PillarGoals, isV23CloudActive, coupleAccount?.id]
  );

  const deleteV23Goal = useCallback(
    async (goalId: string): Promise<void> => {
      if (
        goalId === 'goal_escudo_principal' ||
        goalId === SYSTEM_SHIELD_VAULT_ID ||
        goalId === SYSTEM_WEALTH_VAULT_ID
      ) {
        throw new Error('Os cofres principais do sistema não podem ser removidos.');
      }

      if (isV23CloudActive && coupleAccount?.id) {
        await deleteGoalRemote(db, coupleAccount.id, goalId);
      }

      const shouldClearFocus =
        investmentPolicy.mode === 'temporary_focus' &&
        investmentPolicy.temporaryFocusGoalId === goalId;

      const clearedPolicy: InvestmentAllocationPolicy | undefined = shouldClearFocus
        ? {
            ...investmentPolicy,
            mode: 'auto_shield_phases',
            temporaryFocusGoalId: null,
            temporaryFocusRatio: null,
            temporaryFocusReason: null,
            updatedAt: new Date().toISOString(),
          }
        : undefined;

      if (shouldClearFocus && clearedPolicy && isV23CloudActive && coupleAccount?.id) {
        const updatedCfg = await saveInvestmentAllocationPolicyRemote(
          db,
          coupleAccount.id,
          householdConfig,
          clearedPolicy,
          shieldRecoveryMode
        );
        setV23RemoteHousehold(updatedCfg);
      }

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23Goals;
        return {
          ...prev,
          goals: baseGoals.filter((g) => g.id !== goalId),
          ...(clearedPolicy
            ? {
                householdConfigPatch: {
                  ...(prev.householdConfigPatch || {}),
                  investmentPolicy: clearedPolicy,
                },
              }
            : {}),
        };
      });

      if (isV23CloudActive) {
        setV23RemoteGoals((prev) => prev.filter((g) => g.id !== goalId));
      }

      if (stateRef.current.piggyBanks.some((pb) => pb.id === goalId)) {
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.filter((pb) => pb.id !== goalId),
        }));
      }
    },
    [
      v23Goals,
      isV23CloudActive,
      coupleAccount?.id,
      investmentPolicy,
      householdConfig,
      shieldRecoveryMode,
    ]
  );

  const contributeToV23Goal = useCallback(
    async (
      goalId: string,
      amount: number,
      source: GoalContribution['source'] = 'mandatory_10_percent'
    ): Promise<void> => {
      const amt = roundMoney(Math.abs(amount));
      if (amt <= 0) throw new Error('Informe um valor positivo para o aporte.');
      const goalsPool = (() => {
        const byId = new Map<string, Goal>();
        for (const g of v23PillarGoals) {
          if (g.id) byId.set(g.id, g);
        }
        for (const g of v23Goals) {
          if (g.id) byId.set(g.id, g);
        }
        return Array.from(byId.values());
      })();
      const targetGoal =
        v23Goals.find((g) => g.id === goalId) ||
        v23PillarGoals.find((g) => g.id === goalId) ||
        resolveContributionGoalTarget(goalId, goalsPool);
      if (!targetGoal) throw new Error('Objetivo de destino não encontrado.');

      const resolvedGoalId = targetGoal.id || goalId;
      const uid = currentUser?.uid || 'local-user';
      const todayIso = new Date().toISOString().slice(0, 10);
      const safeSource: GoalContribution['source'] =
        source === 'cycle_surplus' || source === 'partner_allowance_sweep'
          ? source
          : 'mandatory_10_percent';

      const updatedGoal: Goal = {
        ...targetGoal,
        id: resolvedGoalId,
        currentAmount: roundMoney((targetGoal.currentAmount || 0) + amt),
        totalPrincipalContributed: roundMoney(
          (targetGoal.totalPrincipalContributed ?? targetGoal.currentAmount ?? 0) + amt
        ),
        totalYieldEarned: roundMoney(
          (targetGoal.currentAmount || 0) +
            amt -
            ((targetGoal.totalPrincipalContributed ?? targetGoal.currentAmount ?? 0) + amt)
        ),
      };
      const contribPayload: Omit<GoalContribution, 'id'> = {
        goalId: resolvedGoalId,
        amount: amt,
        source: safeSource,
        contributorUid: uid,
        date: todayIso,
        cycleId: activeCycleId,
      };

      let contribId = `contrib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (isV23CloudActive && coupleAccount?.id) {
        await persistGoalRemote(db, coupleAccount.id, updatedGoal, resolvedGoalId);
        contribId = await persistGoalContributionRemote(
          db,
          coupleAccount.id,
          contribPayload,
          contribId
        );
      }

      const createdContrib: GoalContribution = { id: contribId, ...contribPayload };

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23Goals;
        const exists = baseGoals.some((g) => g.id === resolvedGoalId);
        const nextGoals = exists
          ? baseGoals.map((g) => (g.id === resolvedGoalId ? updatedGoal : g))
          : [...baseGoals, updatedGoal];
        return {
          ...prev,
          goals: nextGoals,
          goalContributions: [createdContrib, ...(prev.goalContributions || [])],
        };
      });

      if (isV23CloudActive) {
        setV23RemoteGoals((prev) => {
          const exists = prev.some((g) => g.id === resolvedGoalId);
          return exists
            ? prev.map((g) => (g.id === resolvedGoalId ? updatedGoal : g))
            : [...prev, updatedGoal];
        });
        setV23RemoteGoalContributions((prev) => [
          createdContrib,
          ...prev.filter((c) => c.id !== contribId),
        ]);
      }

      if (
        targetGoal.pillar === 'shield' ||
        resolvedGoalId === 'goal_escudo_principal' ||
        resolvedGoalId === SYSTEM_SHIELD_VAULT_ID
      ) {
        setState((prev) => ({
          ...prev,
          protectionCurrentAmount: roundMoney((prev.protectionCurrentAmount || 0) + amt),
        }));
      } else if (stateRef.current.piggyBanks.some((pb) => pb.id === resolvedGoalId)) {
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.map((pb) =>
            pb.id === resolvedGoalId
              ? { ...pb, currentAmount: roundMoney((pb.currentAmount || 0) + amt) }
              : pb
          ),
        }));
      }

      triggerCelebration();
    },
    [v23Goals, v23PillarGoals, currentUser?.uid, activeCycleId, isV23CloudActive, coupleAccount?.id]
  );

  const updateV23GoalContribution = useCallback(
    async (
      contribId: string,
      patch: Partial<Pick<GoalContribution, 'goalId' | 'amount' | 'source' | 'date' | 'note'>>
    ): Promise<void> => {
      const existing =
        v23GoalContributions.find((c) => c.id === contribId) ||
        (v23LocalStore.goalContributions || []).find((c) => c.id === contribId);
      if (!existing) throw new Error('Aporte não encontrado.');

      const goalsPool = (() => {
        const byId = new Map<string, Goal>();
        for (const g of v23PillarGoals) {
          if (g.id) byId.set(g.id, g);
        }
        for (const g of v23Goals) {
          if (g.id) byId.set(g.id, g);
        }
        return Array.from(byId.values());
      })();

      const requestedGoalId = patch.goalId?.trim() || existing.goalId;
      const oldGoal = resolveContributionGoalTarget(existing.goalId, goalsPool);
      const newGoal = resolveContributionGoalTarget(requestedGoalId, goalsPool);
      if (patch.goalId && patch.goalId !== existing.goalId && !newGoal) {
        throw new Error('Objetivo de destino não encontrado.');
      }

      const nextGoalId = newGoal?.id || requestedGoalId;
      const nextAmount =
        patch.amount !== undefined
          ? roundMoney(patch.amount)
          : roundMoney(existing.amount);
      if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
        throw new Error('Informe um valor positivo para o aporte.');
      }

      const isProgrammedContrib =
        existing.source === 'programmed_purchase_free_cash' ||
        Boolean(existing.programmedPurchaseId);

      const rawSource = patch.source ?? existing.source;
      const nextSource: GoalContribution['source'] =
        rawSource === 'cycle_surplus' ||
        rawSource === 'partner_allowance_sweep' ||
        rawSource === 'programmed_purchase_free_cash'
          ? rawSource
          : 'mandatory_10_percent';

      const nextDate = (patch.date || existing.date || new Date().toISOString().slice(0, 10)).trim();
      const dateChanged =
        patch.date !== undefined && patch.date.trim() !== '' && patch.date.trim() !== existing.date;
      const nextCycleId =
        dateChanged && /^\d{4}-\d{2}/.test(nextDate)
          ? monthKeyToCycleId(nextDate.slice(0, 7))
          : existing.cycleId;

      const uid = currentUser?.uid || 'local-user';
      const nextContributorUid =
        nextSource === 'partner_allowance_sweep'
          ? currentUser?.uid || existing.contributorUid || uid
          : existing.contributorUid ?? uid;

      const nextNote =
        patch.note !== undefined
          ? typeof patch.note === 'string' && patch.note.trim()
            ? patch.note.trim().slice(0, 300)
            : null
          : existing.note;

      const nextContribPayload: Omit<GoalContribution, 'id'> = {
        goalId: nextGoalId,
        amount: nextAmount,
        source: nextSource,
        contributorUid: nextContributorUid,
        ...(existing.programmedPurchaseId !== undefined
          ? { programmedPurchaseId: existing.programmedPurchaseId }
          : {}),
        date: nextDate,
        cycleId: nextCycleId,
        ...(nextNote !== undefined ? { note: nextNote } : {}),
      };

      const walletUpdates: Array<{ uid: string; cycleId: string; wallet: AllowanceWallet }> = [];
      const walletUpdatesByCycle: Record<string, AllowanceWallet> = {};
      const isMyContrib =
        !existing.contributorUid || existing.contributorUid === uid || existing.contributorUid === 'local-user';

      if (isMyContrib && (existing.source === 'partner_allowance_sweep' || nextSource === 'partner_allowance_sweep')) {
        const oldSweepAmt = existing.source === 'partner_allowance_sweep' ? existing.amount : 0;
        const newSweepAmt = nextSource === 'partner_allowance_sweep' ? nextAmount : 0;

        if (existing.cycleId === nextCycleId) {
          const deltaSweep = roundMoney(newSweepAmt - oldSweepAmt);
          if (Math.abs(deltaSweep) > 0.001) {
            const baseWallet = myAllowanceWallets[nextCycleId];
            if (baseWallet) {
              const nextSwept = roundMoney(Math.max(0, (baseWallet.sweptToSharedGoals || 0) + deltaSweep));
              const nextWallet: AllowanceWallet = {
                ...baseWallet,
                sweptToSharedGoals: nextSwept,
                closingBalance: roundMoney(
                  (baseWallet.rolloverFromPrevious || 0) +
                    (baseWallet.monthlyAllocation || 0) +
                    (baseWallet.boostsNet || 0) -
                    (baseWallet.soloSpent || 0) -
                    (baseWallet.jointAllowanceShareSpent || 0) -
                    nextSwept
                ),
              };
              walletUpdatesByCycle[nextCycleId] = nextWallet;
              if (currentUser?.uid) {
                walletUpdates.push({ uid: currentUser.uid, cycleId: nextCycleId, wallet: nextWallet });
              }
            }
          }
        } else {
          if (oldSweepAmt > 0 && myAllowanceWallets[existing.cycleId]) {
            const wOld = myAllowanceWallets[existing.cycleId];
            const nextSweptOld = roundMoney(Math.max(0, (wOld.sweptToSharedGoals || 0) - oldSweepAmt));
            const nextWalletOld: AllowanceWallet = {
              ...wOld,
              sweptToSharedGoals: nextSweptOld,
              closingBalance: roundMoney(
                (wOld.rolloverFromPrevious || 0) +
                  (wOld.monthlyAllocation || 0) +
                  (wOld.boostsNet || 0) -
                  (wOld.soloSpent || 0) -
                  (wOld.jointAllowanceShareSpent || 0) -
                  nextSweptOld
              ),
            };
            walletUpdatesByCycle[existing.cycleId] = nextWalletOld;
            if (currentUser?.uid) {
              walletUpdates.push({ uid: currentUser.uid, cycleId: existing.cycleId, wallet: nextWalletOld });
            }
          }
          if (newSweepAmt > 0 && myAllowanceWallets[nextCycleId]) {
            const wNew = myAllowanceWallets[nextCycleId];
            const nextSweptNew = roundMoney(Math.max(0, (wNew.sweptToSharedGoals || 0) + newSweepAmt));
            const nextWalletNew: AllowanceWallet = {
              ...wNew,
              sweptToSharedGoals: nextSweptNew,
              closingBalance: roundMoney(
                (wNew.rolloverFromPrevious || 0) +
                  (wNew.monthlyAllocation || 0) +
                  (wNew.boostsNet || 0) -
                  (wNew.soloSpent || 0) -
                  (wNew.jointAllowanceShareSpent || 0) -
                  nextSweptNew
              ),
            };
            walletUpdatesByCycle[nextCycleId] = nextWalletNew;
            if (currentUser?.uid) {
              walletUpdates.push({ uid: currentUser.uid, cycleId: nextCycleId, wallet: nextWalletNew });
            }
          }
        }
      }

      if (isV23CloudActive && coupleAccount?.id) {
        await updateGoalContributionRemote(db, coupleAccount.id, {
          contribId,
          previousContrib: existing,
          nextContrib: nextContribPayload,
          oldGoal: isProgrammedContrib ? null : oldGoal,
          newGoal: isProgrammedContrib ? null : newGoal,
          walletUpdates,
        });
      }

      const oldMatchId = oldGoal?.id || existing.goalId;
      const newMatchId = newGoal?.id || nextGoalId;
      const applyGoalDeltas = (goalsList: Goal[]): Goal[] => {
        if (isProgrammedContrib) return goalsList;
        return goalsList.map((g) => {
          const isOld = g.id === oldMatchId || (oldGoal === null && g.id === existing.goalId);
          const isNew = g.id === newMatchId || (newGoal === null && g.id === nextGoalId);
          if (!isOld && !isNew) return g;

          let nextCurrent = g.currentAmount || 0;
          let nextPrincipal = g.totalPrincipalContributed ?? g.currentAmount ?? 0;
          if (isOld) {
            nextCurrent -= existing.amount;
            nextPrincipal -= existing.amount;
          }
          if (isNew) {
            nextCurrent += nextAmount;
            nextPrincipal += nextAmount;
          }
          const safeCurrent = roundMoney(Math.max(0, nextCurrent));
          const safePrincipal = roundMoney(Math.max(0, nextPrincipal));
          return {
            ...g,
            currentAmount: safeCurrent,
            totalPrincipalContributed: safePrincipal,
            totalYieldEarned: roundMoney(safeCurrent - safePrincipal),
          };
        });
      };

      const updatedContribution: GoalContribution = {
        id: contribId,
        ...nextContribPayload,
      };

      let updatedProgEnv: ProgrammedPurchaseEnvelope | null = null;
      if (isProgrammedContrib && existing.programmedPurchaseId) {
        const deltaProg = roundMoney(nextAmount - existing.amount);
        const linkedEnv = programmedPurchasesRef.current.find(
          (env) => env.id === existing.programmedPurchaseId
        );
        if (linkedEnv && deltaProg !== 0 && (linkedEnv.status === 'saving' || linkedEnv.status === 'ready')) {
          const nextEnvAmount = roundMoney(Math.max(0, linkedEnv.currentAmount + deltaProg));
          updatedProgEnv = {
            ...linkedEnv,
            currentAmount: nextEnvAmount,
            status: nextEnvAmount >= linkedEnv.targetAmount - 0.005 ? 'ready' : 'saving',
          };
          programmedPurchasesRef.current = programmedPurchasesRef.current.map((env) =>
            env.id === updatedProgEnv!.id ? updatedProgEnv! : env
          );
          if (isV23CloudActive && coupleAccount?.id && updatedProgEnv.id) {
            await persistProgrammedPurchaseEnvelopeRemote(
              db,
              coupleAccount.id,
              updatedProgEnv,
              updatedProgEnv.id
            );
          }
        }
      }

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23Goals;
        const baseContribs = prev.goalContributions || [];
        const hasLocalContrib = baseContribs.some((c) => c.id === contribId);
        return {
          ...prev,
          goals: applyGoalDeltas(baseGoals),
          ...(updatedProgEnv
            ? {
                programmedPurchases: (prev.programmedPurchases || []).map((env) =>
                  env.id === updatedProgEnv!.id ? updatedProgEnv! : env
                ),
              }
            : {}),
          goalContributions: hasLocalContrib
            ? baseContribs.map((c) => (c.id === contribId ? updatedContribution : c))
            : [updatedContribution, ...baseContribs],
          myAllowanceWallets: {
            ...(prev.myAllowanceWallets || {}),
            ...walletUpdatesByCycle,
          },
        };
      });

      if (isV23CloudActive) {
        if (!isProgrammedContrib) {
          setV23RemoteGoals((prev) => applyGoalDeltas(prev));
        }
        if (updatedProgEnv) {
          setV23RemoteProgrammedPurchases((prev) =>
            prev.map((env) => (env.id === updatedProgEnv!.id ? updatedProgEnv! : env))
          );
        }
        setV23RemoteGoalContributions((prev) =>
          prev.some((c) => c.id === contribId)
            ? prev.map((c) => (c.id === contribId ? updatedContribution : c))
            : [updatedContribution, ...prev]
        );
        if (Object.keys(walletUpdatesByCycle).length > 0) {
          setV23RemoteWallets((prev) => ({ ...prev, ...walletUpdatesByCycle }));
        }
      }

      if (!isProgrammedContrib) {
        const oldIsShield =
          oldGoal?.pillar === 'shield' ||
          existing.goalId === 'goal_escudo_principal' ||
          existing.goalId === SYSTEM_SHIELD_VAULT_ID;
        const newIsShield =
          newGoal?.pillar === 'shield' ||
          nextGoalId === 'goal_escudo_principal' ||
          nextGoalId === SYSTEM_SHIELD_VAULT_ID;
        const shieldDelta = roundMoney(
          (newIsShield ? nextAmount : 0) - (oldIsShield ? existing.amount : 0)
        );

        setState((prev) => ({
          ...prev,
          protectionCurrentAmount:
            shieldDelta !== 0
              ? roundMoney(Math.max(0, (prev.protectionCurrentAmount || 0) + shieldDelta))
              : prev.protectionCurrentAmount,
          piggyBanks: prev.piggyBanks.map((pb) => {
            let nextBal = pb.currentAmount || 0;
            if (!oldIsShield && pb.id === oldMatchId) nextBal -= existing.amount;
            if (!newIsShield && pb.id === newMatchId) nextBal += nextAmount;
            if ((!oldIsShield && pb.id === oldMatchId) || (!newIsShield && pb.id === newMatchId)) {
              return { ...pb, currentAmount: roundMoney(Math.max(0, nextBal)) };
            }
            return pb;
          }),
        }));
      }
    },
    [
      v23GoalContributions,
      v23LocalStore.goalContributions,
      v23Goals,
      v23PillarGoals,
      currentUser?.uid,
      myAllowanceWallets,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const deleteV23GoalContribution = useCallback(
    async (contribId: string): Promise<void> => {
      const existing =
        v23GoalContributions.find((c) => c.id === contribId) ||
        (v23LocalStore.goalContributions || []).find((c) => c.id === contribId);
      if (!existing) throw new Error('Aporte não encontrado.');

      const goalsPool = (() => {
        const byId = new Map<string, Goal>();
        for (const g of v23PillarGoals) {
          if (g.id) byId.set(g.id, g);
        }
        for (const g of v23Goals) {
          if (g.id) byId.set(g.id, g);
        }
        return Array.from(byId.values());
      })();
      const targetGoal = resolveContributionGoalTarget(existing.goalId, goalsPool);

      const uid = currentUser?.uid || 'local-user';
      const isMyContrib =
        !existing.contributorUid || existing.contributorUid === uid || existing.contributorUid === 'local-user';

      let walletUpdate: { uid: string; cycleId: string; wallet: AllowanceWallet } | null = null;
      if (
        isMyContrib &&
        existing.source === 'partner_allowance_sweep' &&
        myAllowanceWallets[existing.cycleId]
      ) {
        const prevWallet = myAllowanceWallets[existing.cycleId];
        const nextSwept = roundMoney(
          Math.max(0, (prevWallet.sweptToSharedGoals || 0) - existing.amount)
        );
        const nextWallet: AllowanceWallet = {
          ...prevWallet,
          sweptToSharedGoals: nextSwept,
          closingBalance: roundMoney(
            (prevWallet.rolloverFromPrevious || 0) +
              (prevWallet.monthlyAllocation || 0) +
              (prevWallet.boostsNet || 0) -
              (prevWallet.soloSpent || 0) -
              (prevWallet.jointAllowanceShareSpent || 0) -
              nextSwept
          ),
        };
        if (currentUser?.uid) {
          walletUpdate = { uid: currentUser.uid, cycleId: existing.cycleId, wallet: nextWallet };
        }
      }

      const isProgrammedContrib =
        existing.source === 'programmed_purchase_free_cash' ||
        Boolean(existing.programmedPurchaseId);

      if (isV23CloudActive && coupleAccount?.id) {
        await deleteGoalContributionRemote(db, coupleAccount.id, {
          contribId,
          contrib: existing,
          goal: isProgrammedContrib ? null : targetGoal,
          walletUpdate,
        });
      }

      let updatedProgEnv: ProgrammedPurchaseEnvelope | null = null;
      if (isProgrammedContrib && existing.programmedPurchaseId) {
        const linkedEnv = programmedPurchasesRef.current.find(
          (env) => env.id === existing.programmedPurchaseId
        );
        if (linkedEnv && (linkedEnv.status === 'saving' || linkedEnv.status === 'ready')) {
          const nextEnvAmount = roundMoney(Math.max(0, linkedEnv.currentAmount - existing.amount));
          updatedProgEnv = {
            ...linkedEnv,
            currentAmount: nextEnvAmount,
            status: nextEnvAmount >= linkedEnv.targetAmount - 0.005 ? 'ready' : 'saving',
          };
          programmedPurchasesRef.current = programmedPurchasesRef.current.map((env) =>
            env.id === updatedProgEnv!.id ? updatedProgEnv! : env
          );
          if (isV23CloudActive && coupleAccount?.id && updatedProgEnv.id) {
            await persistProgrammedPurchaseEnvelopeRemote(
              db,
              coupleAccount.id,
              updatedProgEnv,
              updatedProgEnv.id
            );
          }
        }
      }

      const matchGoalId = targetGoal?.id || existing.goalId;
      const revertGoalAmount = (goalsList: Goal[]): Goal[] => {
        if (isProgrammedContrib) return goalsList;
        return goalsList.map((g) => {
          if (g.id !== matchGoalId && g.id !== existing.goalId) return g;
          const safeCurrent = roundMoney(Math.max(0, (g.currentAmount || 0) - existing.amount));
          const safePrincipal = roundMoney(
            Math.max(0, (g.totalPrincipalContributed ?? g.currentAmount ?? 0) - existing.amount)
          );
          return {
            ...g,
            currentAmount: safeCurrent,
            totalPrincipalContributed: safePrincipal,
            totalYieldEarned: roundMoney(safeCurrent - safePrincipal),
          };
        });
      };

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23Goals;
        return {
          ...prev,
          goals: revertGoalAmount(baseGoals),
          ...(updatedProgEnv
            ? {
                programmedPurchases: (prev.programmedPurchases || []).map((env) =>
                  env.id === updatedProgEnv!.id ? updatedProgEnv! : env
                ),
              }
            : {}),
          goalContributions: (prev.goalContributions || []).filter((c) => c.id !== contribId),
          ...(walletUpdate
            ? {
                myAllowanceWallets: {
                  ...(prev.myAllowanceWallets || {}),
                  [walletUpdate.cycleId]: walletUpdate.wallet,
                },
              }
            : {}),
        };
      });

      if (isV23CloudActive) {
        if (!isProgrammedContrib) {
          setV23RemoteGoals((prev) => revertGoalAmount(prev));
        }
        if (updatedProgEnv) {
          setV23RemoteProgrammedPurchases((prev) =>
            prev.map((env) => (env.id === updatedProgEnv!.id ? updatedProgEnv! : env))
          );
        }
        setV23RemoteGoalContributions((prev) => prev.filter((c) => c.id !== contribId));
        if (walletUpdate) {
          setV23RemoteWallets((prev) => ({
            ...prev,
            [walletUpdate!.cycleId]: walletUpdate!.wallet,
          }));
        }
      }

      if (!isProgrammedContrib) {
        const isShieldGoal =
          targetGoal?.pillar === 'shield' ||
          existing.goalId === 'goal_escudo_principal' ||
          existing.goalId === SYSTEM_SHIELD_VAULT_ID;
        setState((prev) => ({
          ...prev,
          protectionCurrentAmount: isShieldGoal
            ? roundMoney(Math.max(0, (prev.protectionCurrentAmount || 0) - existing.amount))
            : prev.protectionCurrentAmount,
          piggyBanks:
            !isShieldGoal && prev.piggyBanks.some((pb) => pb.id === matchGoalId)
              ? prev.piggyBanks.map((pb) =>
                  pb.id === matchGoalId
                    ? {
                        ...pb,
                        currentAmount: roundMoney(
                          Math.max(0, (pb.currentAmount || 0) - existing.amount)
                        ),
                      }
                    : pb
                )
              : prev.piggyBanks,
        }));
      }
    },
    [
      v23GoalContributions,
      v23LocalStore.goalContributions,
      v23Goals,
      v23PillarGoals,
      currentUser?.uid,
      myAllowanceWallets,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const withdrawFromV23Goal = useCallback(
    async (
      goalId: string,
      amount: number,
      options?: { allowBelowShieldFloor?: boolean }
    ): Promise<void> => {
      const amt = roundMoney(Math.abs(amount));
      if (amt <= 0) throw new Error('Informe um valor positivo para o resgate.');
      const targetGoal = v23Goals.find((g) => g.id === goalId);
      if (!targetGoal) throw new Error('Objetivo não encontrado.');
      if (amt > (targetGoal.currentAmount || 0) + 0.005) {
        throw new Error('Saldo insuficiente no objetivo selecionado.');
      }

      if (targetGoal.pillar === 'shield' && !options?.allowBelowShieldFloor) {
        const projectedShieldAfter = roundMoney(
          activeWorkspaceEval.shield.currentShieldBalance - amt
        );
        if (projectedShieldAfter < activeWorkspaceEval.shield.shieldFloorAmount - 0.005) {
          throw new Error(
            `Este resgate perfura o Chão Intocável de ${activeWorkspaceEval.shield.shieldFloorMonths} meses. Confirme explicitamente que se trata de uma emergência.`
          );
        }
      }

      const updatedGoal: Goal = {
        ...targetGoal,
        currentAmount: roundMoney(Math.max(0, (targetGoal.currentAmount || 0) - amt)),
        totalPrincipalContributed: roundMoney(
          Math.max(
            0,
            (targetGoal.totalPrincipalContributed ?? targetGoal.currentAmount ?? 0) - amt
          )
        ),
        totalYieldEarned: roundMoney(
          Math.max(0, (targetGoal.currentAmount || 0) - amt) -
            Math.max(
              0,
              (targetGoal.totalPrincipalContributed ?? targetGoal.currentAmount ?? 0) - amt
            )
        ),
      };

      if (isV23CloudActive && coupleAccount?.id) {
        await persistGoalRemote(db, coupleAccount.id, updatedGoal, goalId);
      }

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23Goals;
        const exists = baseGoals.some((g) => g.id === goalId);
        return {
          ...prev,
          goals: exists
            ? baseGoals.map((g) => (g.id === goalId ? updatedGoal : g))
            : [...baseGoals, updatedGoal],
        };
      });

      if (targetGoal.pillar === 'shield' || goalId === 'goal_escudo_principal') {
        setState((prev) => ({
          ...prev,
          protectionCurrentAmount: roundMoney(Math.max(0, (prev.protectionCurrentAmount || 0) - amt)),
        }));
      } else if (stateRef.current.piggyBanks.some((pb) => pb.id === goalId)) {
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.map((pb) =>
            pb.id === goalId
              ? { ...pb, currentAmount: roundMoney(Math.max(0, (pb.currentAmount || 0) - amt)) }
              : pb
          ),
        }));
      }
    },
    [
      v23Goals,
      activeWorkspaceEval.shield.currentShieldBalance,
      activeWorkspaceEval.shield.shieldFloorAmount,
      activeWorkspaceEval.shield.shieldFloorMonths,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  // =========================================================================
  // AÇÕES v2.4 (ETAPA 7): POLÍTICA 3 PILARES, MTM, RESGATES E REMANEJAMENTO
  // =========================================================================
  const updateInvestmentPolicy = useCallback(
    async (
      patch: Partial<InvestmentAllocationPolicy>,
      options?: { shieldRecoveryMode?: boolean }
    ): Promise<void> => {
      const mergedRaw: InvestmentAllocationPolicy = {
        ...investmentPolicy,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const nextPolicy: InvestmentAllocationPolicy =
        normalizeInvestmentPolicy(mergedRaw) ?? mergedRaw;
      const nextRecovery =
        options?.shieldRecoveryMode !== undefined
          ? options.shieldRecoveryMode
          : shieldRecoveryMode;

      setV23LocalStore((prev) => ({
        ...prev,
        householdConfigPatch: {
          ...(prev.householdConfigPatch || {}),
          investmentPolicy: nextPolicy,
          shieldRecoveryMode: nextRecovery,
        },
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        const optimisticConfig: HouseholdConfig = {
          ...householdConfig,
          investmentPolicy: nextPolicy,
          shieldRecoveryMode: nextRecovery,
        };
        setV23RemoteHousehold(optimisticConfig);
        const updatedConfig = await saveInvestmentAllocationPolicyRemote(
          db,
          coupleAccount.id,
          householdConfig,
          nextPolicy,
          nextRecovery
        );
        setV23RemoteHousehold(updatedConfig);
      }
    },
    [
      investmentPolicy,
      shieldRecoveryMode,
      isV23CloudActive,
      coupleAccount?.id,
      householdConfig,
    ]
  );

  const activateTemporaryFocus = useCallback(
    async (goalId: string, ratio = 0.75, reason?: string): Promise<void> => {
      const cleanId = goalId.trim();
      if (!cleanId) throw new Error('Selecione um objetivo para ativar o Modo Foco.');
      if (shieldHealth.isBelowEmergencyFloor || shieldRecoveryMode) {
        throw new Error(
          'O Escudo está abaixo do Chão Intocável de 4 meses. O Modo Foco não pode substituir a recuperação de emergência.'
        );
      }
      await updateInvestmentPolicy({
        mode: 'temporary_focus',
        temporaryFocusGoalId: cleanId,
        temporaryFocusRatio: Math.max(0.1, Math.min(1, ratio)),
        temporaryFocusReason: reason?.trim().slice(0, 300) || null,
      });
    },
    [shieldHealth.isBelowEmergencyFloor, shieldRecoveryMode, updateInvestmentPolicy]
  );

  const clearTemporaryFocus = useCallback(async (): Promise<void> => {
    await updateInvestmentPolicy({
      mode: 'auto_shield_phases',
      temporaryFocusGoalId: null,
      temporaryFocusRatio: null,
      temporaryFocusReason: null,
    });
  }, [updateInvestmentPolicy]);

  const executeSmartMonthlyRouting = useCallback(
    async (
      amount?: number,
      source: GoalContribution['source'] = 'mandatory_10_percent'
    ): Promise<SmartMonthlyRoutingResult> => {
      const investAmount = roundMoney(
        amount !== undefined
          ? Math.max(0, amount)
          : activeWorkspaceEval.waterfall.mandatoryGoal.mandatoryGoalAmount
      );
      if (investAmount <= 0) {
        throw new Error('Nenhum valor disponível para rotear nos 3 Pilares.');
      }

      const routing = calculateSmartMonthlyRouting({
        investableAmount: investAmount,
        goals: v23PillarGoals,
        shieldHealth,
        policy: investmentPolicy,
        shieldRecoveryMode,
      });

      const uid = currentUser?.uid || 'local-user';
      const todayIso = new Date().toISOString().slice(0, 10);
      const deltaByGoalId = new Map<string, number>();
      const pendingContribs: Array<{ id: string; contrib: Omit<GoalContribution, 'id'> }> = [];

      routing.goalAllocations.forEach((alloc, idx) => {
        if (alloc.amount <= 0) return;
        deltaByGoalId.set(alloc.goalId, roundMoney((deltaByGoalId.get(alloc.goalId) ?? 0) + alloc.amount));
        pendingContribs.push({
          id: `smart_${Date.now()}_${idx}_${alloc.goalId.slice(0, 12)}`,
          contrib: {
            goalId: alloc.goalId,
            amount: alloc.amount,
            source,
            contributorUid: uid,
            date: todayIso,
            cycleId: activeCycleId,
          },
        });
      });

      const updatedPillarGoals = v23PillarGoals.map((g) => {
        const added = deltaByGoalId.get(g.id || '') || 0;
        if (added <= 0) return g;
        const nextCurrent = roundMoney((g.currentAmount || 0) + added);
        const nextPrincipal = roundMoney(
          (g.totalPrincipalContributed ?? g.currentAmount ?? 0) + added
        );
        return {
          ...g,
          currentAmount: nextCurrent,
          totalPrincipalContributed: nextPrincipal,
          totalYieldEarned: roundMoney(nextCurrent - nextPrincipal),
        };
      });

      const shouldDeactivateRecovery =
        shieldRecoveryMode &&
        routing.projectedShieldBalanceAfter >= shieldHealth.shieldFloorAmount - 0.005;

      const nextPolicy = routing.temporaryFocusAutoCompleted && routing.suggestedNextPolicy
        ? routing.suggestedNextPolicy
        : shouldDeactivateRecovery
        ? {
            ...investmentPolicy,
            mode: 'auto_shield_phases' as const,
            updatedAt: new Date().toISOString(),
          }
        : undefined;

      const nextRecoveryFlag = shouldDeactivateRecovery ? false : shieldRecoveryMode;
      const updatedHouseholdConfig: HouseholdConfig | undefined =
        nextPolicy || shouldDeactivateRecovery
          ? {
              ...householdConfig,
              ...(nextPolicy ? { investmentPolicy: nextPolicy } : {}),
              shieldRecoveryMode: nextRecoveryFlag,
            }
          : undefined;

      if (isV23CloudActive && coupleAccount?.id) {
        await executeSmartMonthlyRoutingRemote(db, coupleAccount.id, {
          updatedGoals: updatedPillarGoals.filter(
            (g) => (deltaByGoalId.get(g.id || '') || 0) > 0 || g.isSystemVault
          ),
          contributions: pendingContribs,
          updatedHouseholdConfig,
        });
      }

      const createdContribs: GoalContribution[] = pendingContribs.map((p) => ({
        id: p.id,
        ...p.contrib,
      }));

      setV23LocalStore((prev) => ({
        ...prev,
        goals: updatedPillarGoals,
        goalContributions: [...createdContribs, ...(prev.goalContributions || [])],
        ...(updatedHouseholdConfig
          ? {
              householdConfigPatch: {
                ...(prev.householdConfigPatch || {}),
                ...(nextPolicy ? { investmentPolicy: nextPolicy } : {}),
                shieldRecoveryMode: nextRecoveryFlag,
              },
            }
          : {}),
      }));

      if (isV23CloudActive) {
        setV23RemoteGoals(updatedPillarGoals);
        setV23RemoteGoalContributions((prev) => [...createdContribs, ...prev]);
        if (updatedHouseholdConfig) {
          setV23RemoteHousehold(updatedHouseholdConfig);
        }
      }

      const shieldDelta = routing.byPillar.shield;
      setState((prev) => ({
        ...prev,
        protectionCurrentAmount:
          shieldDelta > 0
            ? roundMoney((prev.protectionCurrentAmount || 0) + shieldDelta)
            : prev.protectionCurrentAmount,
        piggyBanks: prev.piggyBanks.map((pb) => {
          const added = deltaByGoalId.get(pb.id) || 0;
          return added > 0
            ? { ...pb, currentAmount: roundMoney((pb.currentAmount || 0) + added) }
            : pb;
        }),
      }));

      triggerCelebration();
      return routing;
    },
    [
      activeWorkspaceEval.waterfall.mandatoryGoal.mandatoryGoalAmount,
      v23PillarGoals,
      shieldHealth,
      investmentPolicy,
      shieldRecoveryMode,
      currentUser?.uid,
      activeCycleId,
      householdConfig,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const updateGoalMarketBalance = useCallback(
    async (
      goalId: string,
      newMarketBalance: number,
      date: string = new Date().toISOString()
    ): Promise<MarkToMarketResult> => {
      const targetGoal =
        v23Goals.find((g) => g.id === goalId) ||
        v23PillarGoals.find((g) => g.id === goalId);
      if (!targetGoal) throw new Error('Cofre ou meta não encontrado.');

      const result = recordInvestmentMarkToMarket(targetGoal, newMarketBalance, date);

      if (isV23CloudActive && coupleAccount?.id) {
        await recordMarkToMarketBalanceRemote(db, coupleAccount.id, result.updatedGoal);
      }

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23PillarGoals;
        const exists = baseGoals.some((g) => g.id === goalId);
        return {
          ...prev,
          goals: exists
            ? baseGoals.map((g) => (g.id === goalId ? result.updatedGoal : g))
            : [...baseGoals, result.updatedGoal],
        };
      });

      if (isV23CloudActive) {
        setV23RemoteGoals((prev) => {
          const exists = prev.some((g) => g.id === goalId);
          return exists
            ? prev.map((g) => (g.id === goalId ? result.updatedGoal : g))
            : [...prev, result.updatedGoal];
        });
      }

      if (targetGoal.pillar === 'shield' || goalId === 'goal_escudo_principal' || goalId === 'vault_shield') {
        setState((prev) => ({
          ...prev,
          protectionCurrentAmount: result.updatedGoal.currentAmount,
          protectionTotalInvested: result.principal,
          protectionYieldAccumulated: result.yieldEarned,
        }));
      } else if (stateRef.current.piggyBanks.some((pb) => pb.id === goalId)) {
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.map((pb) =>
            pb.id === goalId
              ? {
                  ...pb,
                  currentAmount: result.updatedGoal.currentAmount,
                  totalInvested: result.principal,
                  yieldAccumulated: result.yieldEarned,
                }
              : pb
          ),
        }));
      }

      return result;
    },
    [v23Goals, v23PillarGoals, isV23CloudActive, coupleAccount?.id]
  );

  const updateUnifiedPotMarketBalance = useCallback(
    async (
      newTotalMarketBalance: number,
      date: string = new Date().toISOString()
    ): Promise<UnifiedPotMarkToMarketResult> => {
      const result = recordUnifiedPotMarkToMarket(
        v23PillarGoals,
        newTotalMarketBalance,
        shieldHealth,
        investmentPolicy,
        date
      );

      if (isV23CloudActive && coupleAccount?.id) {
        await recordUnifiedPotMarkToMarketRemote(db, coupleAccount.id, result.updatedGoals);
      }

      setV23LocalStore((prev) => ({
        ...prev,
        goals: result.updatedGoals,
      }));

      if (isV23CloudActive) {
        setV23RemoteGoals(result.updatedGoals);
      }

      const nextShieldGoal = result.updatedGoals.find(
        (g) => g.id === SYSTEM_SHIELD_VAULT_ID || g.pillar === 'shield'
      );
      const updatedById = new Map(
        result.updatedGoals.filter((g) => g.id).map((g) => [g.id!, g])
      );

      setState((prev) => ({
        ...prev,
        ...(nextShieldGoal
          ? {
              protectionCurrentAmount: nextShieldGoal.currentAmount,
              protectionTotalInvested:
                nextShieldGoal.totalPrincipalContributed ?? nextShieldGoal.currentAmount,
              protectionYieldAccumulated: nextShieldGoal.totalYieldEarned ?? 0,
            }
          : {}),
        piggyBanks: prev.piggyBanks.map((pb) => {
          const match = updatedById.get(pb.id);
          return match
            ? {
                ...pb,
                currentAmount: match.currentAmount,
                totalInvested: match.totalPrincipalContributed ?? match.currentAmount,
                yieldAccumulated: match.totalYieldEarned ?? 0,
              }
            : pb;
        }),
      }));

      return result;
    },
    [v23PillarGoals, shieldHealth, investmentPolicy, isV23CloudActive, coupleAccount?.id]
  );

  const updatePotMarketBalance = useCallback(
    async (
      potType: GoalPillar,
      newMarketBalance: number,
      date: string = new Date().toISOString()
    ): Promise<PotMarkToMarketResult> => {
      const result = recordPotMarkToMarket(
        v23PillarGoals,
        potType,
        newMarketBalance,
        shieldHealth,
        investmentPolicy,
        date
      );

      if (isV23CloudActive && coupleAccount?.id) {
        await recordSinglePotMarkToMarketRemote(db, coupleAccount.id, result.updatedGoals);
      }

      setV23LocalStore((prev) => ({
        ...prev,
        goals: result.updatedGoals,
      }));

      if (isV23CloudActive) {
        setV23RemoteGoals(result.updatedGoals);
      }

      const nextShieldGoal = result.updatedGoals.find(
        (g) => g.id === SYSTEM_SHIELD_VAULT_ID || g.pillar === 'shield'
      );
      const updatedById = new Map(
        result.updatedGoals.filter((g) => g.id).map((g) => [g.id!, g])
      );

      setState((prev) => ({
        ...prev,
        ...(nextShieldGoal
          ? {
              protectionCurrentAmount: nextShieldGoal.currentAmount,
              protectionTotalInvested:
                nextShieldGoal.totalPrincipalContributed ?? nextShieldGoal.currentAmount,
              protectionYieldAccumulated: nextShieldGoal.totalYieldEarned ?? 0,
            }
          : {}),
        piggyBanks: prev.piggyBanks.map((pb) => {
          const match = updatedById.get(pb.id);
          return match
            ? {
                ...pb,
                currentAmount: match.currentAmount,
                totalInvested: match.totalPrincipalContributed ?? match.currentAmount,
                yieldAccumulated: match.totalYieldEarned ?? 0,
              }
            : pb;
        }),
      }));

      return result;
    },
    [v23PillarGoals, shieldHealth, investmentPolicy, isV23CloudActive, coupleAccount?.id]
  );

  const previewWithdrawalIOF = useCallback(
    (potType: GoalPillar, amount: number): IOFWithdrawalGuardResult => {
      const matchingGoalIds = v23PillarGoals
        .filter((g) => g.pillar === potType && g.id)
        .map((g) => g.id!);
      if (potType === 'shield') {
        matchingGoalIds.push('goal_escudo_principal');
      } else if (potType === 'wealth') {
        matchingGoalIds.push('goal_liberdade', 'freedom_block', 'goal-wealth');
      }
      const potBalance =
        potType === 'shield'
          ? threePotsSummary.shieldPot.marketBalance
          : potType === 'dreams'
          ? threePotsSummary.dreamsPot.marketBalance
          : threePotsSummary.wealthPot.marketBalance;

      return evaluateIOFWithdrawalGuard(
        v23GoalContributions,
        Array.from(new Set(matchingGoalIds)),
        amount,
        new Date().toISOString().slice(0, 10),
        potBalance
      );
    },
    [v23PillarGoals, v23GoalContributions, threePotsSummary]
  );

  const getWindfallOptions = useCallback(
    (amount: number): WindfallRoutingOption[] =>
      calculateWindfallRoutingOptions(amount, v23PillarGoals, shieldHealth, investmentPolicy),
    [v23PillarGoals, shieldHealth, investmentPolicy]
  );

  const executeWindfallRouting = useCallback(
    async (option: WindfallRoutingOption): Promise<void> => {
      const validAllocs = (option.allocations ?? []).filter((a) => a.amount > 0);
      if (validAllocs.length === 0) {
        throw new Error('Nenhuma alocação válida informada para o aporte extra.');
      }

      const uid = currentUser?.uid || 'local-user';
      const todayIso = new Date().toISOString().slice(0, 10);
      const deltaByGoalId = new Map<string, number>();
      const pendingContribs: Array<{ id: string; contrib: Omit<GoalContribution, 'id'> }> = [];

      validAllocs.forEach((alloc, idx) => {
        deltaByGoalId.set(
          alloc.goalId,
          roundMoney((deltaByGoalId.get(alloc.goalId) ?? 0) + alloc.amount)
        );
        pendingContribs.push({
          id: `windfall_${Date.now()}_${idx}_${alloc.goalId.slice(0, 12)}`,
          contrib: {
            goalId: alloc.goalId,
            amount: roundMoney(alloc.amount),
            source: 'cycle_surplus',
            contributorUid: uid,
            date: todayIso,
            cycleId: activeCycleId,
            note: `Aporte Extra: ${option.title}`.slice(0, 300),
          },
        });
      });

      const updatedPillarGoals = v23PillarGoals.map((g) => {
        const added = deltaByGoalId.get(g.id || '') || 0;
        if (added <= 0) return g;
        const nextCurrent = roundMoney((g.currentAmount || 0) + added);
        const nextPrincipal = roundMoney(
          (g.totalPrincipalContributed ?? g.currentAmount ?? 0) + added
        );
        return {
          ...g,
          currentAmount: nextCurrent,
          totalPrincipalContributed: nextPrincipal,
          totalYieldEarned: roundMoney(nextCurrent - nextPrincipal),
        };
      });

      const shieldAdded = validAllocs
        .filter((a) => a.pillar === 'shield')
        .reduce((s, a) => s + a.amount, 0);
      const projectedShield = roundMoney(shieldHealth.shieldBalance + shieldAdded);
      const shouldDeactivateRecovery =
        shieldRecoveryMode && projectedShield >= shieldHealth.shieldFloorAmount - 0.005;

      const nextPolicy = shouldDeactivateRecovery
        ? {
            ...investmentPolicy,
            mode: 'auto_shield_phases' as const,
            updatedAt: new Date().toISOString(),
          }
        : undefined;
      const updatedHouseholdConfig: HouseholdConfig | undefined = shouldDeactivateRecovery
        ? {
            ...householdConfig,
            ...(nextPolicy ? { investmentPolicy: nextPolicy } : {}),
            shieldRecoveryMode: false,
          }
        : undefined;

      if (isV23CloudActive && coupleAccount?.id) {
        await executeSmartMonthlyRoutingRemote(db, coupleAccount.id, {
          updatedGoals: updatedPillarGoals.filter(
            (g) => (deltaByGoalId.get(g.id || '') || 0) > 0 || g.isSystemVault
          ),
          contributions: pendingContribs,
          updatedHouseholdConfig,
        });
      }

      const createdContribs: GoalContribution[] = pendingContribs.map((p) => ({
        id: p.id,
        ...p.contrib,
      }));

      setV23LocalStore((prev) => ({
        ...prev,
        goals: updatedPillarGoals,
        goalContributions: [...createdContribs, ...(prev.goalContributions || [])],
        ...(updatedHouseholdConfig
          ? {
              householdConfigPatch: {
                ...(prev.householdConfigPatch || {}),
                ...(nextPolicy ? { investmentPolicy: nextPolicy } : {}),
                shieldRecoveryMode: false,
              },
            }
          : {}),
      }));

      if (isV23CloudActive) {
        setV23RemoteGoals(updatedPillarGoals);
        setV23RemoteGoalContributions((prev) => [...createdContribs, ...prev]);
        if (updatedHouseholdConfig) {
          setV23RemoteHousehold(updatedHouseholdConfig);
        }
      }

      setState((prev) => ({
        ...prev,
        ...(shieldAdded > 0
          ? {
              protectionCurrentAmount: roundMoney(
                (prev.protectionCurrentAmount || 0) + shieldAdded
              ),
            }
          : {}),
        piggyBanks: prev.piggyBanks.map((pb) => {
          const added = deltaByGoalId.get(pb.id) || 0;
          return added > 0
            ? { ...pb, currentAmount: roundMoney((pb.currentAmount || 0) + added) }
            : pb;
        }),
      }));

      triggerCelebration();
    },
    [
      currentUser?.uid,
      activeCycleId,
      v23PillarGoals,
      shieldHealth.shieldBalance,
      shieldHealth.shieldFloorAmount,
      shieldRecoveryMode,
      investmentPolicy,
      householdConfig,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const redeemFromGoal = useCallback(
    async (params: {
      goalId: string;
      amount: number;
      reason: string;
      destination?: GoalRedemption['destination'];
      confirmedEmergency?: boolean;
    }): Promise<ExecuteGoalRedemptionResult> => {
      const targetGoal =
        v23Goals.find((g) => g.id === params.goalId) ||
        v23PillarGoals.find((g) => g.id === params.goalId);
      if (!targetGoal) throw new Error('Cofre ou meta não encontrado para resgate.');

      const uid = currentUser?.uid || 'local-user';
      const todayIso = new Date().toISOString().slice(0, 10);
      const result = executeGoalRedemption({
        goal: targetGoal,
        amount: params.amount,
        reason: params.reason,
        destination: params.destination,
        shieldMetrics: shieldHealth,
        confirmedEmergency: params.confirmedEmergency,
        redeemedByUid: uid,
        date: todayIso,
        cycleId: activeCycleId,
      });

      const shouldClearFocusAfterPurchase =
        !result.triggerShieldRecoveryMode &&
        investmentPolicy.mode === 'temporary_focus' &&
        investmentPolicy.temporaryFocusGoalId === params.goalId &&
        result.updatedGoal.currentAmount <= 0.005;

      const recoveryPolicy: InvestmentAllocationPolicy | undefined = result.triggerShieldRecoveryMode
        ? {
            ...investmentPolicy,
            mode: 'emergency_recovery',
            dreamDistributionMode: investmentPolicy.dreamDistributionMode,
            temporaryFocusGoalId: null,
            temporaryFocusRatio: null,
            temporaryFocusReason: null,
            updatedAt: new Date().toISOString(),
          }
        : shouldClearFocusAfterPurchase
        ? {
            ...investmentPolicy,
            mode: 'auto_shield_phases',
            temporaryFocusGoalId: null,
            temporaryFocusRatio: null,
            temporaryFocusReason: null,
            updatedAt: new Date().toISOString(),
          }
        : undefined;

      const updatedHouseholdConfig: HouseholdConfig | undefined =
        result.triggerShieldRecoveryMode || shouldClearFocusAfterPurchase
          ? {
              ...householdConfig,
              ...(result.triggerShieldRecoveryMode ? { shieldRecoveryMode: true } : {}),
              investmentPolicy: recoveryPolicy,
            }
          : undefined;

      let redemptionId = `redeem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (isV23CloudActive && coupleAccount?.id) {
        redemptionId = await recordGoalRedemptionRemote(db, coupleAccount.id, {
          redemptionId,
          updatedGoal: result.updatedGoal,
          redemptionRecord: result.redemptionRecord,
          triggerShieldRecoveryMode: result.triggerShieldRecoveryMode,
          updatedHouseholdConfig,
        });
      }

      const storedRedemption: GoalRedemption = {
        id: redemptionId,
        ...result.redemptionRecord,
      };

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23PillarGoals;
        const exists = baseGoals.some((g) => g.id === params.goalId);
        return {
          ...prev,
          goals: exists
            ? baseGoals.map((g) => (g.id === params.goalId ? result.updatedGoal : g))
            : [...baseGoals, result.updatedGoal],
          goalRedemptions: [storedRedemption, ...(prev.goalRedemptions || [])],
          ...(updatedHouseholdConfig
            ? {
                householdConfigPatch: {
                  ...(prev.householdConfigPatch || {}),
                  ...(result.triggerShieldRecoveryMode ? { shieldRecoveryMode: true } : {}),
                  investmentPolicy: recoveryPolicy,
                },
              }
            : {}),
        };
      });

      if (isV23CloudActive) {
        setV23RemoteGoals((prev) => {
          const exists = prev.some((g) => g.id === params.goalId);
          return exists
            ? prev.map((g) => (g.id === params.goalId ? result.updatedGoal : g))
            : [...prev, result.updatedGoal];
        });
        setV23RemoteGoalRedemptions((prev) => [storedRedemption, ...prev]);
        if (updatedHouseholdConfig) {
          setV23RemoteHousehold(updatedHouseholdConfig);
        }
      }

      if (
        targetGoal.pillar === 'shield' ||
        params.goalId === 'goal_escudo_principal' ||
        params.goalId === 'vault_shield'
      ) {
        setState((prev) => ({
          ...prev,
          protectionCurrentAmount: result.updatedGoal.currentAmount,
        }));
      } else if (stateRef.current.piggyBanks.some((pb) => pb.id === params.goalId)) {
        setState((prev) => ({
          ...prev,
          piggyBanks: prev.piggyBanks.map((pb) =>
            pb.id === params.goalId
              ? { ...pb, currentAmount: result.updatedGoal.currentAmount }
              : pb
          ),
        }));
      }

      return result;
    },
    [
      v23Goals,
      v23PillarGoals,
      currentUser?.uid,
      shieldHealth,
      activeCycleId,
      investmentPolicy,
      householdConfig,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const transferBetweenPillars = useCallback(
    async (params: {
      fromGoalId: string;
      toGoalId: string;
      amount: number;
      reason?: string;
      confirmedBelowFloor?: boolean;
    }): Promise<ExecuteInternalPillarTransferResult> => {
      const fromGoal =
        v23Goals.find((g) => g.id === params.fromGoalId) ||
        v23PillarGoals.find((g) => g.id === params.fromGoalId);
      const toGoal =
        v23Goals.find((g) => g.id === params.toGoalId) ||
        v23PillarGoals.find((g) => g.id === params.toGoalId);
      if (!fromGoal || !toGoal) {
        throw new Error('Cofres de origem ou destino não encontrados para remanejamento.');
      }

      const uid = currentUser?.uid || 'local-user';
      const todayIso = new Date().toISOString().slice(0, 10);
      const result = executeInternalPillarTransfer({
        fromGoal,
        toGoal,
        amount: params.amount,
        reason: params.reason,
        transferredByUid: uid,
        date: todayIso,
        cycleId: activeCycleId,
        shieldMetrics: shieldHealth,
        confirmedBelowFloor: params.confirmedBelowFloor,
      });

      let transferId = `ptrans_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      if (isV23CloudActive && coupleAccount?.id) {
        transferId = await recordInternalPillarTransferRemote(db, coupleAccount.id, {
          transferId,
          updatedFromGoal: result.updatedFromGoal,
          updatedToGoal: result.updatedToGoal,
          transferRecord: result.transferRecord,
        });
      }

      const storedTransfer: InternalPillarTransfer = {
        id: transferId,
        ...result.transferRecord,
      };

      setV23LocalStore((prev) => {
        const baseGoals = prev.goals && prev.goals.length > 0 ? prev.goals : v23PillarGoals;
        const mapById = new Map(baseGoals.map((g) => [g.id, g]));
        if (result.updatedFromGoal.id) mapById.set(result.updatedFromGoal.id, result.updatedFromGoal);
        if (result.updatedToGoal.id) mapById.set(result.updatedToGoal.id, result.updatedToGoal);
        return {
          ...prev,
          goals: Array.from(mapById.values()),
          pillarTransfers: [storedTransfer, ...(prev.pillarTransfers || [])],
        };
      });

      if (isV23CloudActive) {
        setV23RemoteGoals((prev) => {
          const mapById = new Map(prev.map((g) => [g.id, g]));
          if (result.updatedFromGoal.id) mapById.set(result.updatedFromGoal.id, result.updatedFromGoal);
          if (result.updatedToGoal.id) mapById.set(result.updatedToGoal.id, result.updatedToGoal);
          return Array.from(mapById.values());
        });
        setV23RemotePillarTransfers((prev) => [storedTransfer, ...prev]);
      }

      setState((prev) => {
        let nextProt = prev.protectionCurrentAmount || 0;
        if (fromGoal.pillar === 'shield') nextProt = result.updatedFromGoal.currentAmount;
        if (toGoal.pillar === 'shield') nextProt = result.updatedToGoal.currentAmount;
        return {
          ...prev,
          protectionCurrentAmount: nextProt,
          piggyBanks: prev.piggyBanks.map((pb) => {
            if (pb.id === params.fromGoalId) {
              return { ...pb, currentAmount: result.updatedFromGoal.currentAmount };
            }
            if (pb.id === params.toGoalId) {
              return { ...pb, currentAmount: result.updatedToGoal.currentAmount };
            }
            return pb;
          }),
        };
      });

      return result;
    },
    [
      v23Goals,
      v23PillarGoals,
      currentUser?.uid,
      activeCycleId,
      shieldHealth,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const updateAlertRule = (ruleOrId: string | SpendingAlertRule, updates?: Partial<SpendingAlertRule>) => {
    if (typeof ruleOrId === 'object') {
      setState(prev => ({
        ...prev,
        alertRules: prev.alertRules.map(r => (r.id === ruleOrId.id ? { ...r, ...ruleOrId } : r)),
      }));
    } else {
      setState(prev => ({
        ...prev,
        alertRules: prev.alertRules.map(r => (r.id === ruleOrId ? { ...r, ...(updates || {}) } : r)),
      }));
    }
  };

  const editExpense = (expenseOrId: string | ExpenseItem, updates?: Partial<ExpenseItem>) => {
    const targetId = typeof expenseOrId === 'object' ? expenseOrId.id : expenseOrId;
    const incomingFields = typeof expenseOrId === 'object' ? expenseOrId : (updates || {});

    if (!stateRef.current.expenses.some((e) => e.id === targetId)) return;

    const res = commitCommandTransition((snap) =>
      executeExpenseEditCommand(snap, targetId, incomingFields, {
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
        reserveFloorR$: emergencyReserveFloorAmount,
      })
    );
    const updatedExp =
      res.expense || stateRef.current.expenses.find((e) => e.id === targetId) || null;
    syncBillReserveRef.current(updatedExp, targetId);
  };

  const clearAllNotifications = () => {
    setState(prev => ({
      ...prev,
      notifications: [],
    }));
  };

  // 3-Block System Handlers
  const toggleProtectionComplete = () => {
    setState(prev => {
      const next = !prev.isProtectionComplete;
      if (next) triggerCelebration();
      return {
        ...prev,
        isProtectionComplete: next,
      };
    });
  };

  const setProtectionComplete = (complete: boolean) => {
    setState(prev => {
      if (complete && !prev.isProtectionComplete) triggerCelebration();
      return {
        ...prev,
        isProtectionComplete: complete,
      };
    });
  };

  const depositToProtection = (
    amount: number,
    options?: { operationId?: string; note?: string; date?: string }
  ): FinancialCommandResult => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Informe um valor positivo válido para aporte na Proteção.');
    }
    let completedNow = false;
    const res = commitCommandTransition(
      (snap) =>
        executeGoalAdjustmentCommand(snap, {
          goalId: 'protection_reserve',
          targetType: 'protection',
          direction: 'deposit',
          amount,
          contributor: 'both',
          note: options?.note || 'Aporte no Bloco 1 — Proteção',
          operationId: options?.operationId,
          date: options?.date,
          reserveFloorR$: autoCalculatedProtectionTarget,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
        }),
      (cmdRes, preSnap) => {
        if (!preSnap.isProtectionComplete && cmdRes.state.protectionCurrentAmount >= autoCalculatedProtectionTarget) {
          completedNow = true;
        }
        return undefined;
      }
    );
    const contribDate = options?.date || new Date().toISOString().slice(0, 10);
    const contribCycleId = monthKeyToCycleId(
      (options?.date || stateRef.current.currentMonth).slice(0, 7)
    );
    const contribId = options?.operationId
      ? `contrib_${options.operationId}`
      : `contrib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const contribPayload: Omit<GoalContribution, 'id'> = {
      goalId: 'goal_escudo_principal',
      amount: roundMoney(amount),
      source: 'mandatory_10_percent',
      contributorUid: currentUser?.uid || 'local-user',
      date: contribDate,
      cycleId: contribCycleId,
    };
    setV23LocalStore((prev) => ({
      ...prev,
      goals: (prev.goals || []).some((g) => g.id === 'goal_escudo_principal')
        ? (prev.goals || []).map((g) =>
            g.id === 'goal_escudo_principal'
              ? { ...g, currentAmount: roundMoney((g.currentAmount || 0) + amount) }
              : g
          )
        : prev.goals,
      goalContributions: [{ id: contribId, ...contribPayload }, ...(prev.goalContributions || [])],
    }));
    if (isV23CloudActive && coupleAccount?.id) {
      void persistGoalContributionRemote(db, coupleAccount.id, contribPayload, contribId);
    }

    if (completedNow) {
      triggerCelebration();
    }
    return res;
  };

  const withdrawFromProtection = (
    amount: number,
    options?: { operationId?: string; note?: string; date?: string }
  ): FinancialCommandResult => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Informe um valor positivo válido para resgate da Proteção.');
    }
    return commitCommandTransition((snap) =>
      executeGoalAdjustmentCommand(snap, {
        goalId: 'protection_reserve',
        targetType: 'protection',
        direction: 'withdrawal',
        amount,
        contributor: 'both',
        note: options?.note || 'Resgate do Bloco 1 — Proteção',
        operationId: options?.operationId,
        date: options?.date,
        reserveFloorR$: autoCalculatedProtectionTarget,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    );
  };

  const toggleGoalComplete = (id: string) => {
    setState(prev => ({
      ...prev,
      piggyBanks: prev.piggyBanks.map(p => {
        if (p.id === id) {
          const nextVal = !p.completed;
          if (nextVal) triggerCelebration();
          return { ...p, completed: nextVal };
        }
        return p;
      }),
      coupleGoals: (prev.coupleGoals || []).map(cg =>
        cg.id === id ? { ...cg, isCompleted: !cg.isCompleted } : cg
      ),
    }));
  };

  const depositToGoal = (
    id: string,
    amount: number,
    options?: { operationId?: string; completedGoalContributionConfirmed?: boolean; date?: string; note?: string }
  ): FinancialCommandResult => {
    return depositPiggyBank(id, amount, 'both', options?.note, options);
  };

  const withdrawFromGoal = (
    id: string,
    amount: number,
    options?: {
      operationId?: string;
      date?: string;
      note?: string;
      withdrawalChannel?: 'virtual_reallocation' | 'asset_redemption';
      executionMode?: 'planned' | 'pending_settlement' | 'occurred_manual' | 'reconciled';
      grossAmountR$?: number;
      netAmountR$?: number;
      destinationAccountId?: string;
      settlementDate?: string;
      partitions?: WithdrawalPurposePartition[];
      overrideInsufficientPlanning?: boolean;
    }
  ): FinancialCommandResult => {
    return withdrawPiggyBank(id, amount, options);
  };

  const depositToFreedom = (
    amount: number,
    options?: { operationId?: string; note?: string; date?: string }
  ): FinancialCommandResult => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Informe um valor positivo válido para aporte no Bloco Liberdade.');
    }
    return commitCommandTransition((snap) =>
      executeGoalAdjustmentCommand(snap, {
        goalId: 'freedom_block',
        targetType: 'freedom',
        direction: 'deposit',
        amount,
        contributor: 'both',
        note: options?.note || 'Aporte no Bloco 3 — Liberdade Financeira',
        operationId: options?.operationId,
        date: options?.date,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    );
  };

  const withdrawFromFreedom = (
    amount: number,
    options?: { operationId?: string; note?: string; date?: string }
  ): FinancialCommandResult => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Informe um valor positivo válido para resgate do Bloco Liberdade.');
    }
    return commitCommandTransition((snap) =>
      executeGoalAdjustmentCommand(snap, {
        goalId: 'freedom_block',
        targetType: 'freedom',
        direction: 'withdrawal',
        amount,
        contributor: 'both',
        note: options?.note || 'Resgate do Bloco 3 — Liberdade Financeira',
        operationId: options?.operationId,
        date: options?.date,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    );
  };

  const updateProtectionBankBalance = (totalInvested: number, currentBankAmount: number) => {
    if (!Number.isFinite(totalInvested) || totalInvested < 0 || !Number.isFinite(currentBankAmount) || currentBankAmount < 0) {
      throw new Error('Os valores do banco na Proteção não podem ser negativos.');
    }
    const costCents = Math.round(totalInvested * 100);
    const valCents = Math.round(currentBankAmount * 100);

    commitCommandTransition((snap) => {
      const preCostCents = Math.round((snap.protectionTotalInvested ?? snap.protectionCurrentAmount ?? 0) * 100);
      const preValCents = Math.round((snap.protectionCurrentAmount || 0) * 100);

      if (preCostCents === 0 && preValCents === 0 && valCents > 0) {
        return executeInitialPositionCommand(snap, {
          targetType: 'protection',
          targetId: 'protection_reserve',
          targetName: 'Bloco 1 · Reserva de Emergência',
          costBasisCents: costCents,
          currentValuationCents: valCents,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
          reserveFloorR$: autoCalculatedProtectionTarget,
        });
      }

      if (costCents === preCostCents && valCents !== preValCents) {
        return executeValuationAdjustmentCommand(snap, {
          targetType: 'protection',
          targetId: 'protection_reserve',
          targetName: 'Bloco 1 · Reserva de Emergência',
          signedDeltaCents: valCents - preValCents,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
          reserveFloorR$: autoCalculatedProtectionTarget,
        });
      }

      const deltaCents = valCents - preValCents;
      const baseRes =
        deltaCents !== 0
          ? executeValuationAdjustmentCommand(snap, {
              targetType: 'protection',
              targetId: 'protection_reserve',
              targetName: 'Bloco 1 · Reserva de Emergência',
              signedDeltaCents: deltaCents,
              authoredByUid: getCommandAuthorUid(),
              scope: getCommandScope(),
              reserveFloorR$: autoCalculatedProtectionTarget,
            })
          : {
              status: 'success' as const,
              reasonCode: 'EXECUTED' as const,
              message: 'Custo base da Proteção atualizado.',
              state: snap,
              touchedEntities: { protectionUpdated: true },
            };
      if (baseRes.status !== 'success') return baseRes;

      return {
        ...baseRes,
        state: {
          ...baseRes.state,
          protectionTotalInvested: costCents / 100,
          protectionCurrentAmount: valCents / 100,
          protectionYieldAccumulated: (valCents - costCents) / 100,
          isProtectionComplete: currentBankAmount >= autoCalculatedProtectionTarget,
        },
        touchedEntities: {
          ...baseRes.touchedEntities,
          protectionUpdated: true,
        },
      };
    });
  };

  const updateFreedomBankBalance = (totalInvested: number, currentBankAmount: number) => {
    if (!Number.isFinite(totalInvested) || totalInvested < 0 || !Number.isFinite(currentBankAmount) || currentBankAmount < 0) {
      throw new Error('Os valores da corretora/banco na Liberdade não podem ser negativos.');
    }
    const costCents = Math.round(totalInvested * 100);
    const valCents = Math.round(currentBankAmount * 100);

    commitCommandTransition((snap) => {
      const preCostCents = Math.round((snap.freedomTotalInvested || 0) * 100);
      const preValCents = preCostCents + Math.round((snap.freedomYieldAccumulated || 0) * 100);

      if (preCostCents === 0 && preValCents === 0 && valCents > 0) {
        return executeInitialPositionCommand(snap, {
          targetType: 'freedom',
          targetId: 'freedom_block',
          targetName: 'Bloco 3 · Liberdade Financeira',
          costBasisCents: costCents,
          currentValuationCents: valCents,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
        });
      }

      if (costCents === preCostCents && valCents !== preValCents) {
        return executeValuationAdjustmentCommand(snap, {
          targetType: 'freedom',
          targetId: 'freedom_block',
          targetName: 'Bloco 3 · Liberdade Financeira',
          signedDeltaCents: valCents - preValCents,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
        });
      }

      const deltaCents = valCents - preValCents;
      const baseRes =
        deltaCents !== 0
          ? executeValuationAdjustmentCommand(snap, {
              targetType: 'freedom',
              targetId: 'freedom_block',
              targetName: 'Bloco 3 · Liberdade Financeira',
              signedDeltaCents: deltaCents,
              authoredByUid: getCommandAuthorUid(),
              scope: getCommandScope(),
            })
          : {
              status: 'success' as const,
              reasonCode: 'EXECUTED' as const,
              message: 'Custo base da Liberdade atualizado.',
              state: snap,
              touchedEntities: { freedomUpdated: true },
            };
      if (baseRes.status !== 'success') return baseRes;

      return {
        ...baseRes,
        state: {
          ...baseRes.state,
          freedomTotalInvested: costCents / 100,
          freedomYieldAccumulated: (valCents - costCents) / 100,
        },
        touchedEntities: {
          ...baseRes.touchedEntities,
          freedomUpdated: true,
        },
      };
    });
  };

  const updateGoalBankBalance = (id: string, totalInvested: number, currentBankAmount: number) => {
    if (!Number.isFinite(totalInvested) || totalInvested < 0 || !Number.isFinite(currentBankAmount) || currentBankAmount < 0) {
      throw new Error('Os valores de saldo e aporte do objetivo não podem ser negativos.');
    }
    const costCents = Math.round(totalInvested * 100);
    const valCents = Math.round(currentBankAmount * 100);

    commitCommandTransition((snap) => {
      const targetPiggy = snap.piggyBanks.find((p) => p.id === id);
      const targetGoal = (snap.coupleGoals || []).find((g) => g.id === id);
      if (!targetPiggy && !targetGoal) {
        throw new Error('Objetivo não encontrado para atualização bancária.');
      }

      const preCostCents = Math.round(((targetPiggy?.totalInvested ?? targetGoal?.totalInvested) ?? (targetPiggy?.currentAmount ?? targetGoal?.currentAmount ?? 0)) * 100);
      const preValCents = Math.round(((targetPiggy?.currentAmount ?? targetGoal?.currentAmount ?? 0)) * 100);
      const goalName = targetPiggy?.name || targetGoal?.title || id;

      if (preCostCents === 0 && preValCents === 0 && valCents > 0) {
        return executeInitialPositionCommand(snap, {
          targetType: 'piggy_bank',
          targetId: id,
          targetName: goalName,
          costBasisCents: costCents,
          currentValuationCents: valCents,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
        });
      }

      if (costCents === preCostCents && valCents !== preValCents) {
        return executeValuationAdjustmentCommand(snap, {
          targetType: 'piggy_bank',
          targetId: id,
          targetName: goalName,
          signedDeltaCents: valCents - preValCents,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
        });
      }

      const deltaCents = valCents - preValCents;
      const baseRes =
        deltaCents !== 0
          ? executeValuationAdjustmentCommand(snap, {
              targetType: 'piggy_bank',
              targetId: id,
              targetName: goalName,
              signedDeltaCents: deltaCents,
              authoredByUid: getCommandAuthorUid(),
              scope: getCommandScope(),
            })
          : {
              status: 'success' as const,
              reasonCode: 'EXECUTED' as const,
              message: 'Saldo bancário do objetivo atualizado.',
              state: snap,
              touchedEntities: { piggyBanks: [id], coupleGoals: [id] },
            };
      if (baseRes.status !== 'success') return baseRes;

      const yieldR$ = (valCents - costCents) / 100;
      return {
        ...baseRes,
        state: {
          ...baseRes.state,
          piggyBanks: baseRes.state.piggyBanks.map((p) => {
            if (p.id !== id) return p;
            const committed = p.committedCents ?? 0;
            const utilized = p.utilizedCents ?? 0;
            return {
              ...p,
              totalInvested: costCents / 100,
              currentAmount: valCents / 100,
              availableCents: valCents,
              accumulatedCents: valCents + committed + utilized,
              yieldAccumulated: yieldR$,
              completed: p.targetAmount > 0 ? currentBankAmount >= p.targetAmount : p.completed,
              revision: (p.revision ?? 0) + 1,
            };
          }),
          coupleGoals: (baseRes.state.coupleGoals || []).map((g) => {
            if (g.id !== id) return g;
            const committed = g.committedCents ?? 0;
            const utilized = g.utilizedCents ?? 0;
            return {
              ...g,
              totalInvested: costCents / 100,
              currentAmount: valCents / 100,
              availableCents: valCents,
              accumulatedCents: valCents + committed + utilized,
              yieldAccumulated: yieldR$,
              isCompleted: g.targetAmount > 0 ? currentBankAmount >= g.targetAmount : g.isCompleted,
              revision: (g.revision ?? 0) + 1,
            };
          }),
        },
        touchedEntities: {
          ...baseRes.touchedEntities,
          piggyBanks: [id],
          coupleGoals: [id],
        },
      };
    });
  };

  const transferBetweenBlocks = (
    params: Omit<BlockTransferCommandParams, 'authoredByUid' | 'scope' | 'reserveFloorR$'>
  ): FinancialCommandResult => {
    return commitCommandTransition((snap) =>
      executeBlockTransferCommand(snap, {
        ...params,
        reserveFloorR$: emergencyReserveFloorAmount,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    );
  };

  const recordInitialPosition = (
    params: Omit<InitialPositionCommandParams, 'authoredByUid' | 'scope' | 'reserveFloorR$'>
  ): FinancialCommandResult => {
    return commitCommandTransition((snap) =>
      executeInitialPositionCommand(snap, {
        ...params,
        reserveFloorR$: autoCalculatedProtectionTarget,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    );
  };

  const adjustPatrimonialValuation = (
    params: Omit<ValuationAdjustmentCommandParams, 'authoredByUid' | 'scope' | 'reserveFloorR$'>
  ): FinancialCommandResult => {
    return commitCommandTransition((snap) =>
      executeValuationAdjustmentCommand(snap, {
        ...params,
        reserveFloorR$: autoCalculatedProtectionTarget,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      })
    );
  };

  const reverseFinancialOperation = (operationId: string, reason?: string): FinancialCommandResult => {
    return commitCommandTransition((snap) =>
      reverseFinancialCommand(snap, operationId, {
        authoredByUid: getCommandAuthorUid(),
        reserveFloorR$: emergencyReserveFloorAmount,
        reason,
      })
    );
  };

  const restoreTierDefaultPercentages = (tierKey?: LifeTierKey) => {
    const targetTier = LIFE_TIERS[tierKey || activeLifeTier.key];
    setState(prev => {
      const snap = computeCompetenceBudgetSnapshot(prev, prev.currentMonth);
      const effectiveLocks: Record<DestinationKey, boolean> = {
        moradia: Boolean(prev.categoryLocks?.moradia || snap.locks.moradia),
        transporte: Boolean(prev.categoryLocks?.transporte || snap.locks.transporte),
        comida: Boolean(prev.categoryLocks?.comida || snap.locks.comida),
        lazer: Boolean(prev.categoryLocks?.lazer || snap.locks.lazer),
        protecao: Boolean(prev.categoryLocks?.protecao || snap.locks.protecao),
        profissional: Boolean(prev.categoryLocks?.profissional || snap.locks.profissional),
        investimentos: Boolean(prev.categoryLocks?.investimentos || snap.locks.investimentos),
      };
      const hasAnyLock = Object.values(effectiveLocks).some(Boolean);

      if (hasAnyLock) {
        const incomeForRebalance =
          snap.plannedNetIncome > 0
            ? snap.plannedNetIncome
            : (prev.profile.partner1Income || 0) + (prev.profile.partner2Income || 0) || 10000;
        const currentWithLocks: Record<DestinationKey, number> = {
          moradia: effectiveLocks.moradia ? snap.currentPercentages.moradia : targetTier.percentages.moradia,
          transporte: effectiveLocks.transporte ? snap.currentPercentages.transporte : targetTier.percentages.transporte,
          comida: effectiveLocks.comida ? snap.currentPercentages.comida : targetTier.percentages.comida,
          lazer: effectiveLocks.lazer ? snap.currentPercentages.lazer : targetTier.percentages.lazer,
          protecao: effectiveLocks.protecao ? snap.currentPercentages.protecao : targetTier.percentages.protecao,
          profissional: effectiveLocks.profissional ? snap.currentPercentages.profissional : targetTier.percentages.profissional,
          investimentos: effectiveLocks.investimentos
            ? snap.currentPercentages.investimentos
            : targetTier.percentages.investimentos,
        };
        const reb = rebalanceBudget({
          plannedNetIncome: incomeForRebalance,
          currentPercentages: currentWithLocks,
          locks: effectiveLocks,
          floorsR$: snap.floorsR$,
          commitmentsR$: snap.pendingCommitmentsR$,
          actualSpentR$: snap.actualSpentR$,
          referencePreset: targetTier.percentages,
          competence: prev.currentMonth,
        });
        const finalPcts =
          reb.status === 'feasible' ? reb.proposedPercentages : snap.currentPercentages;

        const nextPlans = { ...(prev.monthlyBudgetPlans || {}) };
        if (nextPlans[prev.currentMonth] && reb.status === 'feasible') {
          nextPlans[prev.currentMonth] = upgradeBudgetPlanContract({
            ...nextPlans[prev.currentMonth],
            categoryPercentages: finalPcts,
            categoryAmountsR$: reb.proposedAmountsR$,
            categoryLocks: effectiveLocks,
          });
        }

        return {
          ...prev,
          categoryPercentages: {
            moradia: finalPcts.moradia,
            transporte: finalPcts.transporte,
            comida: finalPcts.comida,
            lazer: finalPcts.lazer,
            protecao: finalPcts.protecao,
            profissional: finalPcts.profissional,
          },
          categoryLocks: effectiveLocks,
          monthlyBudgetPlans: nextPlans,
          profile: {
            ...prev.profile,
            investmentsPercentage: finalPcts.investimentos,
          },
          isCustomizedPercentages: true,
          lastAcknowledgedTierKey: targetTier.key,
          notifications: [
            {
              id: `notif-restore-defaults-${Date.now()}`,
              title: 'Pesos Aplicados Respeitando Travas 🔒',
              message: `Os pesos sugeridos da ${targetTier.name} foram aplicados nas destinações destravadas, preservando suas travas ativas.`,
              timestamp: 'Agora mesmo',
              type: 'success',
              isRead: false,
            },
            ...prev.notifications,
          ],
        };
      }

      return {
        ...prev,
        categoryPercentages: {
          moradia: targetTier.percentages.moradia,
          transporte: targetTier.percentages.transporte,
          comida: targetTier.percentages.comida,
          lazer: targetTier.percentages.lazer,
          protecao: targetTier.percentages.protecao,
          profissional: targetTier.percentages.profissional,
        },
        profile: {
          ...prev.profile,
          investmentsPercentage: targetTier.percentages.investimentos,
        },
        isCustomizedPercentages: false,
        lastAcknowledgedTierKey: targetTier.key,
        notifications: [
          {
            id: `notif-restore-defaults-${Date.now()}`,
            title: 'Padrões do Junto Restaurados! 🔄',
            message: `As porcentagens foram restauradas para as recomendações originais da ${targetTier.name}.`,
            timestamp: 'Agora mesmo',
            type: 'success',
            isRead: false,
          },
          ...prev.notifications,
        ],
      };
    });
    triggerCelebration();
  };

  const applyNewTierDefaults = () => {
    restoreTierDefaultPercentages(activeLifeTier.key);
  };

  const keepCustomPercentagesOnTierChange = () => {
    setState(prev => ({
      ...prev,
      lastAcknowledgedTierKey: activeLifeTier.key,
      isCustomizedPercentages: true,
      notifications: [
        {
          id: `notif-keep-custom-${Date.now()}`,
          title: 'Porcentagens Personalizadas Mantidas 🔒',
          message: `Vocês optaram por manter suas porcentagens personalizadas na ${activeLifeTier.name}.`,
          timestamp: 'Agora mesmo',
          type: 'info',
          isRead: false,
        },
        ...prev.notifications,
      ],
    }));
  };

  const dismissTierChangePrompt = keepCustomPercentagesOnTierChange;

  // Direcionamento Seletivo de Sobras Orçamentárias
  const allocateCategorySurplus = (
    sourceCategory: CategoryKey,
    amount: number,
    targetType: 'protection' | 'goal' | 'freedom',
    targetGoalId?: string,
    targetGoalName?: string,
    note?: string
  ) => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Informe um valor positivo para destinar a sobra.');
    }

    const sourceCatInfo = CATEGORIES_BASE[sourceCategory];
    const catName = sourceCatInfo?.name || sourceCategory;
    const destName =
      targetType === 'protection'
        ? 'Reserva de Proteção'
        : targetType === 'freedom'
        ? 'Bloco Liberdade'
        : targetGoalName || 'Cofrinho de Objetivo';

    const todayStr = new Date().toISOString().split('T')[0];
    const transferId = `surplus-tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const expenseId = `exp-surplus-tr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    commitCommandTransition(
      (snap) => {
        const catBudget = categoriesSpending[sourceCategory]?.budget ?? 0;
        const alreadyAllocatedInSnap = (snap.surplusTransfers || [])
          .filter((t) => t.monthKey === snap.currentMonth && t.sourceCategory === sourceCategory)
          .reduce((sum, t) => sum + (t.amount || 0), 0);
        const alreadyAllocatedInView = (state.surplusTransfers || [])
          .filter((t) => t.monthKey === state.currentMonth && t.sourceCategory === sourceCategory)
          .reduce((sum, t) => sum + (t.amount || 0), 0);
        const viewRemaining = categoriesSpending[sourceCategory]?.remaining ?? 0;
        const dynamicRemaining = Math.max(0, viewRemaining - Math.max(0, alreadyAllocatedInSnap - alreadyAllocatedInView));
        if (catBudget > 0 && amount > dynamicRemaining + 0.01) {
          throw new Error(
            `Sobra disponível em ${catName} (R$ ${dynamicRemaining.toFixed(2)}) insuficiente para destinar R$ ${amount.toFixed(2)}. A mesma sobra não pode financiar dois destinos.`
          );
        }

        const amountCents = Math.round(amount * 100);
        const cmdRes = runFinancialCommand(snap, {
          id: `op-surplus-${transferId}`,
          type: 'GOAL_DEPOSIT',
          amountCents,
          amountR$: amountCents / 100,
          authorizedBy: 'both',
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
          sourceRef: { type: 'category', id: sourceCategory, name: catName },
          targetRef:
            targetType === 'protection'
              ? { type: 'protection', id: 'protection_reserve', name: destName }
              : targetType === 'freedom'
              ? { type: 'freedom', id: 'freedom_block', name: destName }
              : { type: 'piggy_bank', id: targetGoalId || '', name: destName },
          competence: snap.currentMonth,
          date: todayStr,
          occurredAt: todayStr,
          state: 'occurred_manual',
          surplusTransferId: transferId,
          notes: note || `Sobra de ${catName} direcionada para ${destName}`,
        }, { reserveFloorR$: autoCalculatedProtectionTarget });

        if (cmdRes.status !== 'success') {
          return cmdRes;
        }

        const newTransfer: SurplusTransferRecord = {
          id: transferId,
          sourceCategory,
          targetType,
          targetGoalId,
          targetGoalName: destName,
          amount: amountCents / 100,
          date: todayStr,
          monthKey: snap.currentMonth,
          note: note || `Sobra de ${catName} direcionada para ${destName}`,
        };

        const transferExpense: ExpenseItem = {
          id: expenseId,
          description: `Alocação de Sobra: → ${destName}`,
          amount: amountCents / 100,
          amountCents,
          category: sourceCategory,
          date: todayStr,
          paidBy: 'both',
          operationId: cmdRes.operation?.id,
          authoredByUid: getCommandAuthorUid(),
          notes: `Transferência seletiva de sobra da categoria ${catName} para ${destName}.`,
        };

        const newNotif: AppNotification = {
          id: `notif-surplus-${Date.now()}`,
          title: 'Sobra Alocada com Sucesso! 🎯',
          message: `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} de sobra da categoria ${catName} foram transferidos para "${destName}".`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        };

        return {
          ...cmdRes,
          state: {
            ...cmdRes.state,
            expenses: [transferExpense, ...cmdRes.state.expenses],
            surplusTransfers: [newTransfer, ...(cmdRes.state.surplusTransfers || [])],
            notifications: [newNotif, ...cmdRes.state.notifications],
          },
          touchedEntities: {
            ...cmdRes.touchedEntities,
            expenses: [expenseId],
            surplusTransfersUpdated: true,
          },
        };
      }
    );

    triggerCelebration();
  };

  const previewCategoryReinforcementAction = useCallback(
    (params: PreviewCategoryReinforcementParams): PreviewCategoryReinforcementResult => {
      return previewCategoryReinforcement(stateRef.current, params);
    },
    []
  );

  const reinforceCategoryFromSource = (
    params: Omit<ExecuteCategoryReinforcementParams, 'authorizedBy' | 'authoredByUid'>
  ): FinancialCommandResult => {
    const actorUid = currentUser?.uid || (viewMode === 'partner1' || viewMode === 'partner2' ? viewMode : 'both');
    const result = commitCommandTransition(
      (prev) =>
        executeCategoryReinforcementCommand(prev, {
          ...params,
          authorizedBy: actorUid,
          authoredByUid: actorUid,
        }),
      (cmdRes, prev) => {
        const count = cmdRes.operations?.length || 1;
        const cats = (cmdRes.operations || [cmdRes.operation])
          .filter(Boolean)
          .map((o) => o!.targetRef?.name || o!.targetRef?.id)
          .join(', ');
        const totalReinforced = (cmdRes.operations || [cmdRes.operation])
          .filter(Boolean)
          .reduce((s, o) => s + (o!.amountR$ ?? o!.amountCents / 100), 0);
        const newNotif: AppNotification = {
          id: `notif-reinf-${Date.now()}`,
          title: 'Reforço Temporário Aplicado',
          message: `${formatCurrency(totalReinforced)} adicionados ao teto de ${cats} em ${params.competence || prev.currentMonth} (${count} ${count === 1 ? 'registro' : 'registros'}) sem alterar renda nem metas base.`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        };
        return {
          ...cmdRes.state,
          notifications: [newNotif, ...(cmdRes.state.notifications || [])],
        };
      }
    );
    triggerCelebration();
    return result;
  };

  const reallocateCategoryBudget = (fromCategory: CategoryKey, toCategory: CategoryKey, amount: number, note?: string) => {
    if (amount <= 0 || fromCategory === toCategory) return;
    const fromName = CATEGORIES_BASE[fromCategory]?.name || fromCategory;
    const toName = CATEGORIES_BASE[toCategory]?.name || toCategory;
    const todayStr = new Date().toISOString().split('T')[0];
    const actorUid = currentUser?.uid || (viewMode === 'partner1' || viewMode === 'partner2' ? viewMode : 'both');

    commitCommandTransition(
      (prev) =>
        executeCategoryReallocationCommand(prev, {
          fromCategory,
          toCategory,
          amountR$: amount,
          competence: prev.currentMonth,
          date: todayStr,
          authorizedBy: actorUid,
          authoredByUid: actorUid,
          scope: viewMode === 'couple' ? 'casal' : viewMode,
          note: note || `Vaso comunicante: ${fromName} nivelou ${toName} (+R$ ${amount.toFixed(2)})`,
        }),
      (cmdRes, prev) => {
        const newTransfer: SurplusTransferRecord = {
          id: `surplus-vc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sourceCategory: fromCategory,
          targetType: 'category',
          targetGoalName: toName,
          amount,
          date: todayStr,
          monthKey: prev.currentMonth,
          note: note || `Vaso comunicante: ${fromName} nivelou ${toName} (+R$ ${amount.toFixed(2)})`,
        };
        const newNotif: AppNotification = {
          id: `notif-vc-${Date.now()}`,
          title: 'Vasos Comunicantes Nivelados! ⚖️',
          message: `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} de sobra em ${fromName} foram transferidos para equilibrar ${toName}. Sem culpa e sem gerar despesa negativa!`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        };
        return {
          ...cmdRes.state,
          surplusTransfers: [newTransfer, ...(cmdRes.state.surplusTransfers || [])],
          notifications: [newNotif, ...(cmdRes.state.notifications || [])],
        };
      }
    );

    triggerCelebration();
  };

  const coverExpenseDeficitWithShift = (shiftId: string, categoryKey: CategoryKey, amount: number) => {
    if (amount <= 0) return;
    const shift = (state.medicalShifts || []).find(s => s.id === shiftId);
    if (!shift) return;
    const catName = CATEGORIES_BASE[categoryKey]?.name || categoryKey;
    const todayStr = new Date().toISOString().split('T')[0];

    const offsetExpense: ExpenseItem = {
      id: `exp-shift-offset-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      description: `Amortização com Plantão: ${shift.hospitalName}`,
      amount: -amount,
      category: categoryKey,
      date: todayStr,
      paidBy: shift.partner,
      notes: `Amortização de excesso na categoria ${catName} utilizando rendimentos do plantão em ${shift.hospitalName} (${shift.dateWorked}).`,
    };

    const newTransfer: SurplusTransferRecord = {
      id: `surplus-shift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sourceCategory: 'all_surplus',
      targetType: 'shift_offset',
      targetGoalName: `${shift.hospitalName} (${catName})`,
      amount,
      date: todayStr,
      monthKey: state.currentMonth,
      note: `Compensação direta com plantão médico: ${shift.hospitalName}`,
    };

    const newNotif: AppNotification = {
      id: `notif-shift-cover-${Date.now()}`,
      title: 'Excesso Amortizado com Plantão! 🩺✨',
      message: `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} do excesso em ${catName} foram cobertos pelo plantão de ${shift.hospitalName}!`,
      timestamp: 'Agora mesmo',
      type: 'success',
      isRead: false,
    };

    setState(prev => ({
      ...prev,
      expenses: [offsetExpense, ...prev.expenses],
      medicalShifts: (prev.medicalShifts || []).map(s => {
        if (s.id === shiftId) {
          const currentNotes = s.notes ? `${s.notes} | ` : '';
          return {
            ...s,
            notes: `${currentNotes}Amortizou R$ ${amount.toFixed(2)} em ${catName}`,
          };
        }
        return s;
      }),
      surplusTransfers: [newTransfer, ...(prev.surplusTransfers || [])],
      notifications: [newNotif, ...prev.notifications],
    }));

    triggerCelebration();
  };

  const distributeSurplusPercentages = (
    allocations: {
      targetType: 'goal' | 'protection' | 'freedom' | 'leisure';
      targetGoalId?: string;
      targetGoalName?: string;
      percentage: number;
      amount: number;
    }[],
    sourceCategory?: CategoryKey
  ) => {
    const validAllocations = allocations.filter(a => a.amount > 0);
    if (validAllocations.length === 0) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const totalAllocated = validAllocations.reduce((sum, a) => sum + a.amount, 0);

    commitCommandTransition((snap) => {
      if (sourceCategory) {
        const catBudget = categoriesSpending[sourceCategory]?.budget ?? 0;
        const alreadyAllocatedInSnap = (snap.surplusTransfers || [])
          .filter((t) => t.monthKey === snap.currentMonth && t.sourceCategory === sourceCategory)
          .reduce((sum, t) => sum + (t.amount || 0), 0);
        const alreadyAllocatedInView = (state.surplusTransfers || [])
          .filter((t) => t.monthKey === state.currentMonth && t.sourceCategory === sourceCategory)
          .reduce((sum, t) => sum + (t.amount || 0), 0);
        const viewRemaining = categoriesSpending[sourceCategory]?.remaining ?? 0;
        const dynamicRemaining = Math.max(0, viewRemaining - Math.max(0, alreadyAllocatedInSnap - alreadyAllocatedInView));
        if (catBudget > 0 && totalAllocated > dynamicRemaining + 0.01) {
          throw new Error(
            `Sobras insuficientes em ${CATEGORIES_BASE[sourceCategory]?.name || sourceCategory} para distribuir R$ ${totalAllocated.toFixed(2)}.`
          );
        }
      }

      let workingSnap = snap;
      const mergedTouched: NonNullable<FinancialCommandResult['touchedEntities']> = {
        expenses: [],
        surplusTransfersUpdated: true,
      };
      const newExpenses: ExpenseItem[] = [];
      const newTransfers: SurplusTransferRecord[] = [];
      let lastOp: FinancialOperationRecord | undefined;

      for (let idx = 0; idx < validAllocations.length; idx++) {
        const alloc = validAllocations[idx];
        const destLabel = alloc.targetGoalName || (
          alloc.targetType === 'protection' ? 'Reserva de Emergência' :
          alloc.targetType === 'freedom' ? 'Bloco Liberdade' :
          alloc.targetType === 'leisure' ? 'Recompensa Livre do Casal' : 'Cofrinho de Metas'
        );
        const transferId = `surplus-dist-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        const amountCents = Math.round(alloc.amount * 100);
        let linkedOpId: string | undefined;

        if (alloc.targetType !== 'leisure') {
          const cmdRes = runFinancialCommand(workingSnap, {
            id: `op-${transferId}`,
            type: 'GOAL_DEPOSIT',
            amountCents,
            amountR$: amountCents / 100,
            authorizedBy: 'both',
            authoredByUid: getCommandAuthorUid(),
            scope: getCommandScope(),
            sourceRef: { type: 'category', id: sourceCategory || 'all_surplus', name: sourceCategory || 'Sobras do Mês' },
            targetRef:
              alloc.targetType === 'protection'
                ? { type: 'protection', id: 'protection_reserve', name: destLabel }
                : alloc.targetType === 'freedom'
                ? { type: 'freedom', id: 'freedom_block', name: destLabel }
                : { type: 'piggy_bank', id: alloc.targetGoalId || '', name: destLabel },
            competence: workingSnap.currentMonth,
            date: todayStr,
            occurredAt: todayStr,
            state: 'occurred_manual',
            surplusTransferId: transferId,
            notes: `Distribuição percentual (${alloc.percentage}%): ${destLabel}`,
          }, { reserveFloorR$: autoCalculatedProtectionTarget });

          if (cmdRes.status !== 'success') {
            return cmdRes;
          }
          workingSnap = cmdRes.state;
          lastOp = cmdRes.operation;
          linkedOpId = cmdRes.operation?.id;
          if (cmdRes.touchedEntities?.financialOperations) {
            mergedTouched.financialOperations = Array.from(new Set([...(mergedTouched.financialOperations || []), ...cmdRes.touchedEntities.financialOperations]));
          }
          if (cmdRes.touchedEntities?.piggyBanks) {
            mergedTouched.piggyBanks = Array.from(new Set([...(mergedTouched.piggyBanks || []), ...cmdRes.touchedEntities.piggyBanks]));
          }
          if (cmdRes.touchedEntities?.coupleGoals) {
            mergedTouched.coupleGoals = Array.from(new Set([...(mergedTouched.coupleGoals || []), ...cmdRes.touchedEntities.coupleGoals]));
          }
          if (cmdRes.touchedEntities?.protectionUpdated) mergedTouched.protectionUpdated = true;
          if (cmdRes.touchedEntities?.freedomUpdated) mergedTouched.freedomUpdated = true;
        }

        const expId = `exp-dist-surplus-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        mergedTouched.expenses!.push(expId);
        newExpenses.unshift({
          id: expId,
          description: `Distribuição de Sobra: → ${destLabel} (${alloc.percentage}%)`,
          amount: amountCents / 100,
          amountCents,
          category: sourceCategory || 'lazer',
          date: todayStr,
          paidBy: 'both',
          operationId: linkedOpId,
          authoredByUid: getCommandAuthorUid(),
          notes: `Alocação percentual de sobra (${alloc.percentage}%) para ${destLabel}.`,
        });

        newTransfers.unshift({
          id: transferId,
          sourceCategory: sourceCategory || 'all_surplus',
          targetType: alloc.targetType,
          targetGoalId: alloc.targetGoalId,
          targetGoalName: destLabel,
          amount: amountCents / 100,
          date: todayStr,
          monthKey: snap.currentMonth,
          note: `Distribuição percentual (${alloc.percentage}%): ${destLabel}`,
        });
      }

      const newNotif: AppNotification = {
        id: `notif-dist-surplus-${Date.now()}`,
        title: 'Distribuição de Sobras Consolidada! 🎉💎',
        message: `R$ ${totalAllocated.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} foram distribuídos com sucesso conforme os percentuais escolhidos pelo casal!`,
        timestamp: 'Agora mesmo',
        type: 'success',
        isRead: false,
      };

      return {
        status: 'success',
        reasonCode: 'EXECUTED',
        message: 'Distribuição de sobras consolidada com integridade.',
        operation: lastOp,
        state: {
          ...workingSnap,
          expenses: [...newExpenses, ...workingSnap.expenses],
          surplusTransfers: [...newTransfers, ...(workingSnap.surplusTransfers || [])],
          notifications: [newNotif, ...workingSnap.notifications],
        },
        touchedEntities: mergedTouched,
      };
    });

    triggerCelebration();
  };

  const dismissMonthSurplusNotification = (monthKey: string) => {
    setState(prev => ({
      ...prev,
      dismissedSurplusMonths: Array.from(new Set([...(prev.dismissedSurplusMonths || []), monthKey])),
    }));
  };

  const triggerMonthSurplusNotificationManually = () => {
    setState(prev => ({
      ...prev,
      dismissedSurplusMonths: (prev.dismissedSurplusMonths || []).filter(m => m !== prev.currentMonth),
    }));
  };

  // ==========================================
  // GUIA DIDÁTICO DE APORTES MANUAIS & CONFIRMAÇÃO VISUAL
  // ==========================================
  const getMonthlyDepositGuide = useCallback((targetMonth?: string, customStrategy?: '100_percent_reserve' | 'split_freedom'): MonthlyDepositGuide => {
    const mKey = targetMonth || state.currentMonth;

    const isPhase2 = state.isProtectionComplete;
    const invPct = state.profile.investmentsPercentage ?? 10;
    const totalProgrammedSavings = totalIncome > 0 ? Math.round(totalIncome * (invPct / 100)) : 0;

    const eligibleVarSurplus = (['lazer', 'comida', 'profissional', 'protecao'] as CategoryKey[])
      .reduce((sum, key) => sum + Math.max(0, categoriesSpending[key]?.remaining || 0), 0);
    const shieldedEssential = Math.max(0, categoriesSpending['moradia']?.remaining || 0);
    const suggestedCeiling = totalProgrammedSavings + eligibleVarSurplus;

    const existingGuide = state.monthlyDepositGuides && state.monthlyDepositGuides[mKey];
    const activeGoals = state.piggyBanks.filter(g => !g.completed);

    const focusStrategy: '100_percent_reserve' | 'split_freedom' =
      customStrategy ||
      existingGuide?.focusStrategy ||
      '100_percent_reserve';

    if (existingGuide && !customStrategy) {
      return {
        ...existingGuide,
        suggestedCeiling: existingGuide.suggestedCeiling ?? suggestedCeiling,
        programmedBase: existingGuide.programmedBase ?? totalProgrammedSavings,
        eligibleSurplus: existingGuide.eligibleSurplus ?? eligibleVarSurplus,
        shieldedEssential: existingGuide.shieldedEssential ?? shieldedEssential,
        focusStrategy: existingGuide.focusStrategy ?? focusStrategy,
      };
    }

    const monthSurplus = (state.surplusTransfers || []).filter(t => t.monthKey === mKey);
    const protSurplus = monthSurplus.filter(t => t.targetType === 'protection').reduce((s, t) => s + t.amount, 0);
    const freeSurplus = monthSurplus.filter(t => t.targetType === 'freedom').reduce((s, t) => s + t.amount, 0);

    const items: MonthlyDepositItem[] = [];

    let baseProt = 0;
    let baseFreedom = 0;
    let allocatedGoalsFixed = 0;
    let redirectedBlock2Surplus = 0;

    if (!isPhase2) {
      // FASE 1: Construindo Reserva de Emergência
      if (activeGoals.length === 0) {
        // Sem cofrinhos ativos em Fase 1
        if (focusStrategy === '100_percent_reserve') {
          // 100% da verba programada para a Reserva de Emergência para fechar mais rápido
          baseProt = totalProgrammedSavings;
          baseFreedom = 0;
          redirectedBlock2Surplus = Math.round(totalProgrammedSavings * 0.50); // 30% de cofrinhos + 20% de liberdade redirecionados
        } else {
          // Casal optou por dividir 50% Reserva / 50% Liberdade
          baseProt = Math.round(totalProgrammedSavings * 0.50);
          baseFreedom = Math.round(totalProgrammedSavings * 0.50);
          redirectedBlock2Surplus = 0;
        }
      } else {
        // Existem cofrinhos ativos em Fase 1 (Pool de 30%)
        const targetGoalsFixedPool = Math.round(totalProgrammedSavings * 0.30);
        const perGoalFixed = Math.round(targetGoalsFixedPool / activeGoals.length);
        allocatedGoalsFixed = perGoalFixed * activeGoals.length;

        // Sobra/sobra não consumida do Bloco 2 vai 100% para a Reserva
        const unusedBlock2Pool = Math.max(0, targetGoalsFixedPool - allocatedGoalsFixed);
        redirectedBlock2Surplus = unusedBlock2Pool;

        const standardProtBase = Math.round(totalProgrammedSavings * 0.50);
        baseProt = standardProtBase + redirectedBlock2Surplus;
        baseFreedom = Math.max(0, totalProgrammedSavings - baseProt - allocatedGoalsFixed);
      }
    } else {
      // FASE 2: Reserva Completa (100%)
      baseProt = 0;
      if (activeGoals.length > 0) {
        const targetGoalsFixedPool = Math.round(totalProgrammedSavings * 0.50);
        const perGoalFixed = Math.round(targetGoalsFixedPool / activeGoals.length);
        allocatedGoalsFixed = perGoalFixed * activeGoals.length;
        baseFreedom = Math.max(0, totalProgrammedSavings - allocatedGoalsFixed);
      } else {
        allocatedGoalsFixed = 0;
        baseFreedom = totalProgrammedSavings;
      }
    }

    // 1. Item Bloco 1 — Proteção
    const totalProt = baseProt + protSurplus;
    if (!isPhase2 || protSurplus > 0) {
      let instructionStr = `Guardar R$ ${totalProt.toLocaleString('pt-BR')} na Caixinha da Reserva de Emergência`;
      if (!isPhase2 && activeGoals.length === 0 && focusStrategy === '100_percent_reserve') {
        instructionStr += ` (100% focado no Acelerador de Reserva — Fase 1)`;
      } else if (!isPhase2 && redirectedBlock2Surplus > 0) {
        instructionStr += ` (inclui +R$ ${redirectedBlock2Surplus.toLocaleString('pt-BR')} do Acelerador de Cofrinhos)`;
      }

      items.push({
        id: `dep-item-prot-${mKey}`,
        block: 'protection',
        title: 'Bloco 1 — Proteção',
        instruction: instructionStr,
        destinationLabel: 'Caixinha Reserva de Emergência (Liquidez Diária / 100% CDI)',
        baseAmount: baseProt,
        surplusAmount: protSurplus,
        totalAmount: totalProt,
      });
    }

    // 2. Itens Bloco 2 — Objetivos
    if (activeGoals.length > 0) {
      const targetGoalsFixedPool = !isPhase2
        ? Math.round(totalProgrammedSavings * 0.30)
        : Math.round(totalProgrammedSavings * 0.50);
      const perGoalFixed = Math.round(targetGoalsFixedPool / activeGoals.length);

      activeGoals.forEach((goal) => {
        const goalSurplus = monthSurplus
          .filter(t => t.targetType === 'goal' && t.targetGoalId === goal.id)
          .reduce((s, t) => s + t.amount, 0);

        const baseGoal = perGoalFixed;
        const totalGoal = baseGoal + goalSurplus;

        items.push({
          id: `dep-item-goal-${goal.id}-${mKey}`,
          block: 'goals',
          title: `Bloco 2 — ${goal.name}`,
          instruction: `Guardar R$ ${totalGoal.toLocaleString('pt-BR')} no Cofrinho ${goal.name}`,
          destinationLabel: `Cofrinho ${goal.name} (${goal.purpose || 'Objetivo Planejado'})`,
          baseAmount: baseGoal,
          surplusAmount: goalSurplus,
          totalAmount: totalGoal,
          targetGoalId: goal.id,
          targetGoalEmoji: goal.emoji,
        });
      });
    }

    // 3. Item Bloco 3 — Liberdade
    const totalFreedom = baseFreedom + freeSurplus;
    if (baseFreedom > 0 || freeSurplus > 0 || isPhase2 || focusStrategy === 'split_freedom') {
      items.push({
        id: `dep-item-free-${mKey}`,
        block: 'freedom',
        title: 'Bloco 3 — Liberdade Financeira',
        instruction: `Enviar R$ ${totalFreedom.toLocaleString('pt-BR')} para os investimentos de longo prazo`,
        destinationLabel: 'Investimentos de Longo Prazo (Corretora / Renda Perpétua)',
        baseAmount: baseFreedom,
        surplusAmount: freeSurplus,
        totalAmount: totalFreedom,
      });
    }

    const totalPlanned = items.reduce((s, it) => s + it.totalAmount, 0);

    return {
      monthKey: mKey,
      items,
      totalPlanned,
      status: 'pending_approval',
      suggestedCeiling,
      programmedBase: totalProgrammedSavings,
      eligibleSurplus: eligibleVarSurplus,
      shieldedEssential,
      focusStrategy,
      redirectedBlock2Surplus,
    };
  }, [state.currentMonth, state.isProtectionComplete, state.profile.investmentsPercentage, totalIncome, categoriesSpending, state.monthlyDepositGuides, state.surplusTransfers, state.piggyBanks]);

  const updateDepositGuideStrategy = (mKey: string, strategy: '100_percent_reserve' | 'split_freedom') => {
    const updatedGuide = getMonthlyDepositGuide(mKey, strategy);
    setState(prev => ({
      ...prev,
      monthlyDepositGuides: {
        ...(prev.monthlyDepositGuides || {}),
        [mKey]: updatedGuide,
      },
    }));
  };

  const approveMonthlyDepositGuide = (mKey: string, customItems?: MonthlyDepositItem[]) => {
    setState(prev => {
      const currentGuide = prev.monthlyDepositGuides?.[mKey] || getMonthlyDepositGuide(mKey);
      const items = customItems || currentGuide.items;
      const totalPlanned = items.reduce((s, it) => s + it.totalAmount, 0);

      const invPct = prev.profile.investmentsPercentage ?? (activeLifeTier.percentages as any)['investimentos'] ?? 10;
      const totalProgrammedSavings = totalIncome > 0 ? Math.round(totalIncome * (invPct / 100)) : 0;
      const eligibleVarSurplus = (['lazer', 'comida', 'profissional', 'protecao'] as CategoryKey[])
        .reduce((sum, key) => sum + Math.max(0, categoriesSpending[key]?.remaining || 0), 0);
      const shieldedEssential = Math.max(0, categoriesSpending['moradia']?.remaining || 0);

      const updatedGuide: MonthlyDepositGuide = {
        ...currentGuide,
        monthKey: mKey,
        items,
        totalPlanned,
        status: 'approved',
        approvedAt: new Date().toISOString(),
        suggestedCeiling: currentGuide.suggestedCeiling ?? (totalProgrammedSavings + eligibleVarSurplus),
        programmedBase: currentGuide.programmedBase ?? totalProgrammedSavings,
        eligibleSurplus: currentGuide.eligibleSurplus ?? eligibleVarSurplus,
        shieldedEssential: currentGuide.shieldedEssential ?? shieldedEssential,
      };

      return {
        ...prev,
        monthlyDepositGuides: {
          ...(prev.monthlyDepositGuides || {}),
          [mKey]: updatedGuide,
        },
      };
    });
  };

  const adjustMonthlyDepositItem = (mKey: string, itemId: string, newAmount: number) => {
    setState(prev => {
      const currentGuide = prev.monthlyDepositGuides?.[mKey] || getMonthlyDepositGuide(mKey);
      const updatedItems = currentGuide.items.map(it => {
        if (it.id === itemId) {
          const clamped = Math.max(0, newAmount);
          return {
            ...it,
            totalAmount: clamped,
            instruction: it.instruction.replace(/R\$\s*[\d.,]+/, `R$ ${clamped.toLocaleString('pt-BR')}`),
          };
        }
        return it;
      });
      const totalPlanned = updatedItems.reduce((s, it) => s + it.totalAmount, 0);

      return {
        ...prev,
        monthlyDepositGuides: {
          ...(prev.monthlyDepositGuides || {}),
          [mKey]: {
            ...currentGuide,
            items: updatedItems,
            totalPlanned,
          },
        },
      };
    });
  };

  const executeMonthlyDepositItem = (
    mKey: string,
    itemId: string,
    extraAmountR$?: number,
    options?: Omit<ExecuteMonthlyDepositItemParams, 'monthKey' | 'itemId' | 'extraAmountR$'>
  ): FinancialCommandResult => {
    const res = commitCommandTransition((snap) => {
      const preparedSnap: AppState = snap.monthlyDepositGuides?.[mKey]
        ? snap
        : {
            ...snap,
            monthlyDepositGuides: {
              ...(snap.monthlyDepositGuides || {}),
              [mKey]: getMonthlyDepositGuide(mKey),
            },
          };
      return executeMonthlyDepositItemCommand(preparedSnap, {
        monthKey: mKey,
        itemId,
        extraAmountR$,
        operationId: options?.operationId,
        completedGoalContributionConfirmed: options?.completedGoalContributionConfirmed,
        date: options?.date,
        reserveFloorR$: autoCalculatedProtectionTarget,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
      });
    });

    triggerCelebration();
    return res;
  };

  const executeMonthlyDeposit = (
    mKey: string,
    options?: Omit<ExecuteMonthlyDepositParams, 'monthKey'>
  ): FinancialCommandResult => {
    const res = commitCommandTransition(
      (snap) => {
        const preparedSnap: AppState = snap.monthlyDepositGuides?.[mKey]
          ? snap
          : {
              ...snap,
              monthlyDepositGuides: {
                ...(snap.monthlyDepositGuides || {}),
                [mKey]: getMonthlyDepositGuide(mKey),
              },
            };
        return executeMonthlyDepositCommand(preparedSnap, {
          ...options,
          monthKey: mKey,
          reserveFloorR$: autoCalculatedProtectionTarget,
          authoredByUid: options?.authoredByUid || getCommandAuthorUid(),
          scope: options?.scope || getCommandScope(),
        });
      },
      (cmdRes) => {
        if (cmdRes.idempotentReplay) return cmdRes.state;
        const totalDeposited = cmdRes.state.completedMonthDeposits?.[mKey]?.totalDeposited ?? 0;
        const monthName = formatMonthYear(mKey);
        const successNotif: AppNotification = {
          id: `notif-monthly-dep-${Date.now()}`,
          title: 'Aportes do Mês Confirmados! 🏆✨',
          message: `Os investimentos do mês de ${monthName} já foram feitos com sucesso! R$ ${totalDeposited.toLocaleString('pt-BR')} foram guardados. O futuro de vocês agradece.`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        };
        return {
          ...cmdRes.state,
          notifications: [successNotif, ...cmdRes.state.notifications],
        };
      }
    );

    if (!res.idempotentReplay) {
      triggerCelebration();
    }
    return res;
  };

  const resetMonthlyDeposit = (mKey: string): FinancialCommandResult => {
    return commitCommandTransition((snap) =>
      reverseMonthlyDepositCommand(snap, mKey, {
        authoredByUid: getCommandAuthorUid(),
        reserveFloorR$: autoCalculatedProtectionTarget,
      })
    );
  };

  const commitStateSync = (updater: (prev: AppState) => AppState): AppState => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
    return next;
  };

  const resolveAuthenticatedPlanAuthor = () => {
    const uid =
      currentUser && !currentUser.isAnonymous && auth.currentUser?.uid === currentUser.uid
        ? currentUser.uid
        : undefined;
    const role = userProfile?.partnerRole;
    const displayName =
      role === 'partner2'
        ? stateRef.current.profile.partner2Name
        : role === 'partner1'
        ? stateRef.current.profile.partner1Name
        : currentUser?.displayName || stateRef.current.profile.partner1Name || 'Casal';
    return { uid, displayName };
  };

  const patchCoupleProfile = (
    rawPatch: Partial<CoupleProfile>
  ): ProfilePatchValidationResult & { changedKeys: (keyof CoupleProfile)[]; authoredByUid?: string } => {
    const validation = validateCoupleProfilePatch(
      rawPatch as Partial<CoupleProfile> & Record<string, unknown>
    );
    const author = resolveAuthenticatedPlanAuthor();
    if (!validation.valid) {
      return {
        ...validation,
        changedKeys: [],
        authoredByUid: author.uid,
      };
    }

    const currentProf = stateRef.current.profile;
    const changedKeys = (Object.keys(validation.sanitizedPatch) as (keyof CoupleProfile)[]).filter(
      key => !equalValue(currentProf[key], validation.sanitizedPatch[key])
    );

    if (changedKeys.length === 0) {
      return {
        ...validation,
        changedKeys: [],
        authoredByUid: author.uid,
      };
    }

    const minimalPatch: Partial<CoupleProfile> = {};
    for (const key of changedKeys) {
      (minimalPatch as Record<string, unknown>)[key] = validation.sanitizedPatch[key];
    }

    commitStateSync(prev => {
      const newProfile = { ...prev.profile, ...minimalPatch };
      const tierPcts = activeLifeTier.percentages;
      let isCustom = prev.isCustomizedPercentages ?? false;
      if (
        minimalPatch.investmentsPercentage !== undefined &&
        minimalPatch.investmentsPercentage !== tierPcts.investimentos
      ) {
        isCustom = true;
      }

      const incomeOrBudgetTouched =
        minimalPatch.partner1Income !== undefined ||
        minimalPatch.partner2Income !== undefined ||
        minimalPatch.investmentsPercentage !== undefined;

      return {
        ...prev,
        profile: newProfile,
        isCustomizedPercentages: isCustom,
        lastAcknowledgedTierKey: incomeOrBudgetTouched
          ? activeLifeTier.key
          : prev.lastAcknowledgedTierKey,
      };
    });

    return {
      ...validation,
      sanitizedPatch: minimalPatch,
      changedKeys,
      authoredByUid: author.uid,
    };
  };

  const updateProfile = (profile: Partial<CoupleProfile>) => {
    patchCoupleProfile(profile);
  };

  const updateCategoryPercentages = (percentages: Record<CategoryKey, number>) => {
    commitStateSync(prev => {
      const mergedPcts = { ...prev.categoryPercentages, ...percentages };
      const tierPcts = activeLifeTier.percentages;
      let isCustom = false;
      for (const key of ['moradia', 'transporte', 'comida', 'lazer', 'protecao', 'profissional'] as CategoryKey[]) {
        if (mergedPcts[key] !== undefined && mergedPcts[key] !== tierPcts[key]) {
          isCustom = true;
        }
      }
      const invPct = prev.profile.investmentsPercentage ?? tierPcts.investimentos;
      if (invPct !== tierPcts.investimentos) {
        isCustom = true;
      }

      return {
        ...prev,
        categoryPercentages: mergedPcts,
        isCustomizedPercentages: isCustom,
        lastAcknowledgedTierKey: activeLifeTier.key,
      };
    });
  };

  const updateCategoryFloors = (floors: Record<string, number>) => {
    commitStateSync(prev => ({
      ...prev,
      categoryFloors: { ...(prev.categoryFloors || {}), ...floors },
    }));
  };

  const updateCategoryLocks = (locks: Partial<Record<DestinationKey, boolean>>) => {
    commitStateSync(prev => ({
      ...prev,
      categoryLocks: {
        ...(prev.categoryLocks || {
          moradia: false,
          transporte: false,
          comida: false,
          lazer: false,
          protecao: false,
          profissional: false,
          investimentos: false,
        }),
        ...locks,
      },
    }));
  };

  const applyBudgetRebalanceProposal = (
    proposal: RebalanceResult,
    options?: {
      expectedSignature?: string;
      expectedPlanRevision?: number;
      overwriteExistingFutureApprovedPlans?: boolean;
      futureMonthsHorizon?: number;
    }
  ): BuildBudgetApplicationCommandResult => {
    const preSnap = stateRef.current;
    const author = resolveAuthenticatedPlanAuthor();
    if (!options?.expectedSignature || options.expectedPlanRevision === undefined) {
      return { status: 'stale_base', reason: 'Recalcule a prévia e informe a revisão antes de aplicar.', currentSnapshot: computeCompetenceBudgetSnapshot(preSnap, proposal.competence) };
    }
    const res = buildBudgetApplicationCommand({
      state: preSnap,
      proposal,
      expectedSignature: options?.expectedSignature,
      expectedPlanRevision: options?.expectedPlanRevision,
      approvedByUid: author.uid,
      approvedByDisplayName: author.displayName,
      overwriteExistingFutureApprovedPlans: options?.overwriteExistingFutureApprovedPlans,
      futureMonthsHorizon: options?.futureMonthsHorizon,
    });

    if (res.status === 'ready' && !res.idempotentNoOp) {
      const nextState = { ...res.nextState, categoryPercentages: preSnap.categoryPercentages,
        categoryLocks: preSnap.categoryLocks, isCustomizedPercentages: preSnap.isCustomizedPercentages,
        profile: { ...res.nextState.profile, investmentsPercentage: preSnap.profile.investmentsPercentage } };
      stateRef.current = nextState;
      setState(nextState);
      triggerCelebration();
      return { ...res, nextState };
    }
    return res;
  };

  const applyBudgetPlanContract = (plan: BudgetPlanContract): BuildBudgetApplicationCommandResult => {
    const prev = stateRef.current;
    const snap = computeCompetenceBudgetSnapshot(prev, plan.competence);
    const author = resolveAuthenticatedPlanAuthor();
    if (!plan.baseSnapshotSignature || plan.planRevision === undefined || !plan.status) {
      return { status: 'stale_base', reason: 'Recalcule a prévia e informe a revisão do plano antes de aplicar.', currentSnapshot: snap };
    }
    const upgradedPlan = upgradeBudgetPlanContract(plan);
    const destinations: DestinationKey[] = ['moradia', 'transporte', 'comida', 'lazer', 'protecao', 'profissional', 'investimentos'];
    const percentages = destinations.map(key => upgradedPlan.categoryPercentages[key]);
    const amounts = destinations.map(key => upgradedPlan.categoryAmountsR$[key]);
    const validAmounts = Number.isFinite(upgradedPlan.plannedNetIncome) && upgradedPlan.plannedNetIncome >= 0 &&
      percentages.every(value => Number.isFinite(value) && value >= 0 && value <= 100) &&
      amounts.every(value => Number.isFinite(value) && value >= 0) &&
      Math.round(percentages.reduce((a, b) => a + b, 0) * 100) === 10000 &&
      amounts.reduce((sum, value) => sum + Math.round(value * 100), 0) === Math.round(upgradedPlan.plannedNetIncome * 100) &&
      destinations.every((key, index) => Math.round(amounts[index] * 100) >= Math.round(Math.max(snap.floorsR$[key], snap.totalCommittedAndSpentR$[key]) * 100));
    if (!validAmounts) return { status: 'infeasible_proposal', reason: 'A distribuição não fecha ou não cobre os compromissos e pisos da competência.', currentSnapshot: snap };
    const result = buildBudgetApplicationCommand({
      state: prev,
      proposal: {
        status: upgradedPlan.status || 'feasible', competence: upgradedPlan.competence,
        plannedNetIncome: upgradedPlan.plannedNetIncome, version: upgradedPlan.version,
        proposedPercentages: upgradedPlan.categoryPercentages, proposedAmountsR$: upgradedPlan.categoryAmountsR$,
        oldPercentages: snap.currentPercentages, oldAmountsR$: upgradedPlan.categoryAmountsR$,
        locks: upgradedPlan.categoryLocks, floorsR$: upgradedPlan.categoryFloorsR$,
        commitmentsR$: upgradedPlan.commitmentsR$, actualSpentR$: upgradedPlan.actualSpentR$,
        requiredMarginR$: upgradedPlan.requiredMarginR$, macroGroups: upgradedPlan.macroGroups!,
        categoryMatrixCents: upgradedPlan.categoryMatrixCents!, totalPercentagesSum: 100,
        totalProposedR$: upgradedPlan.plannedNetIncome, totalRequiredR$: upgradedPlan.plannedNetIncome,
        deficitR$: 0, conflicts: [], explanation: upgradedPlan.explanation, recoveryOptions: [],
        referencePreset: upgradedPlan.referencePreset, applyToFutureMonths: upgradedPlan.applyToFutureMonths,
        baseSnapshotSignature: plan.baseSnapshotSignature,
      },
      expectedSignature: plan.baseSnapshotSignature, expectedPlanRevision: plan.planRevision,
      approvedByUid: author.uid, approvedByDisplayName: author.displayName,
    });
    if (result.status === 'ready' && !result.idempotentNoOp) {
      const nextState = { ...result.nextState, categoryPercentages: prev.categoryPercentages,
        categoryLocks: prev.categoryLocks, isCustomizedPercentages: prev.isCustomizedPercentages,
        profile: { ...result.nextState.profile, investmentsPercentage: prev.profile.investmentsPercentage } };
      stateRef.current = nextState;
      setState(nextState);
      triggerCelebration();
      return { ...result, nextState };
    }
    return result;
  };

  // =========================================================================
  // ETAPA 18 — PROTOCOLO D.2 (CARREIRA 1/12) & D.5 (CO-ASSINATURA BILATERAL)
  // =========================================================================

  const partnerUidMapForD2 = useMemo(
    () => ({
      partner1Uid: coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid,
      partner2Uid: coupleAccount?.partner2Uid || householdConfig.memberUids[1] || partnerUidForLedger,
    }),
    [
      coupleAccount?.partner1Uid,
      coupleAccount?.partner2Uid,
      householdConfig.memberUids,
      currentUser?.uid,
      partnerUidForLedger,
    ]
  );

  const careerCosts = useMemo<MedicalCareerCostItem[]>(
    () =>
      filterCareerCostsByScope({
        costs: v23CareerCosts,
        scope: viewLens === 'individual' ? 'me' : 'all',
        currentUid: currentUser?.uid,
        activePartnerRole: myPartnerRoleForLens,
        partnerUidMap: partnerUidMapForD2,
      }),
    [v23CareerCosts, viewLens, currentUser?.uid, myPartnerRoleForLens, partnerUidMapForD2]
  );

  const careerCostSummary = useMemo<MedicalCareerCostSummary>(() => {
    const activeMonthKey = cycleIdToMonthKey(activeCycleId);
    const v23TxInCycle = v23Transactions.filter((tx) => tx.cycleId === activeCycleId);
    const legacyInCycle = (state.expenses || []).filter(
      (exp) =>
        exp &&
        !exp.isSplitParent &&
        !exp.isExcludedFromMonthlyBudget &&
        exp.fundingSource !== 'personal_allowance' &&
        (exp.date || '').slice(0, 7) === activeMonthKey
    );
    const layer2 = activeWorkspaceEval.waterfall.cascadeLayers.layers.other_fixed;
    const layer2OtherExpensesTotal = roundMoney(
      Math.max(0, layer2.actualAmount - activeWorkspaceEval.waterfall.careerCostsMonthlyProvision)
    );
    return summarizeMedicalCareerCosts({
      costs: careerCosts,
      currentCycleId: activeCycleId,
      layer2CapAmount: layer2.capAmount,
      layer2OtherExpensesTotal,
      transactionsInCycle: v23TxInCycle,
      legacyExpensesInCycle: legacyInCycle,
      partnerUidMap: partnerUidMapForD2,
    });
  }, [
    careerCosts,
    activeCycleId,
    v23Transactions,
    state.expenses,
    activeWorkspaceEval.waterfall.cascadeLayers.layers.other_fixed,
    activeWorkspaceEval.waterfall.careerCostsMonthlyProvision,
    partnerUidMapForD2,
  ]);

  const resolveValidCareerOwnerUid = useCallback(
    (rawOwner?: string): string => {
      const trimmed = (rawOwner || '').trim();
      const validMembers = (householdConfig.memberUids || []).filter(Boolean);
      if (trimmed && validMembers.includes(trimmed)) {
        return trimmed;
      }
      if (trimmed === 'partner1') {
        return partnerUidMapForD2.partner1Uid || validMembers[0] || currentUser?.uid || 'local-user';
      }
      if (trimmed === 'partner2') {
        return (
          partnerUidMapForD2.partner2Uid ||
          validMembers[1] ||
          validMembers[0] ||
          currentUser?.uid ||
          'local-user'
        );
      }
      if (currentUser?.uid && (validMembers.length === 0 || validMembers.includes(currentUser.uid))) {
        return currentUser.uid;
      }
      return validMembers[0] || currentUser?.uid || 'local-user';
    },
    [householdConfig.memberUids, partnerUidMapForD2, currentUser?.uid]
  );

  const addCareerCost = useCallback(
    async (
      input: Omit<MedicalCareerCostItem, 'id' | 'monthlyEquivalent'> & {
        id?: string;
        monthlyEquivalent?: number;
      }
    ): Promise<MedicalCareerCostItem> => {
      const id =
        input.id || `career_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const normalized = normalizeCareerCostInput({
        ...input,
        id,
        ownerUid: resolveValidCareerOwnerUid(input.ownerUid),
      });

      const nextList = [
        normalized,
        ...v23CareerCostsRef.current.filter((item) => item.id !== id),
      ];
      v23CareerCostsRef.current = nextList;
      setV23LocalStore((prev) => ({
        ...prev,
        careerCosts: [
          normalized,
          ...(prev.careerCosts || []).filter((item) => item.id !== id),
        ],
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteCareerCosts((prev) => [
          normalized,
          ...prev.filter((item) => item.id !== id),
        ]);
        const { id: _docId, ...payload } = normalized;
        await persistCareerCostRemote(db, coupleAccount.id, payload, id);
      }
      return normalized;
    },
    [resolveValidCareerOwnerUid, isV23CloudActive, coupleAccount?.id]
  );

  const updateCareerCost = useCallback(
    async (
      costId: string,
      patch: Partial<Omit<MedicalCareerCostItem, 'id'>>
    ): Promise<void> => {
      const target = v23CareerCostsRef.current.find((item) => item.id === costId);
      if (!target) {
        throw new Error('Custo da carreira médica não encontrado.');
      }
      const normalized = normalizeCareerCostInput({
        ...target,
        ...patch,
        id: costId,
        ownerUid: resolveValidCareerOwnerUid(patch.ownerUid ?? target.ownerUid),
      });

      v23CareerCostsRef.current = v23CareerCostsRef.current.map((item) =>
        item.id === costId ? normalized : item
      );
      setV23LocalStore((prev) => ({
        ...prev,
        careerCosts: (prev.careerCosts || []).map((item) =>
          item.id === costId ? normalized : item
        ),
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteCareerCosts((prev) =>
          prev.map((item) => (item.id === costId ? normalized : item))
        );
        const { id: _docId, ...payload } = normalized;
        await persistCareerCostRemote(db, coupleAccount.id, payload, costId);
      }
    },
    [resolveValidCareerOwnerUid, isV23CloudActive, coupleAccount?.id]
  );

  const deleteCareerCost = useCallback(
    async (costId: string): Promise<void> => {
      v23CareerCostsRef.current = v23CareerCostsRef.current.filter(
        (item) => item.id !== costId
      );
      setV23LocalStore((prev) => ({
        ...prev,
        careerCosts: (prev.careerCosts || []).filter((item) => item.id !== costId),
      }));
      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteCareerCosts((prev) => prev.filter((item) => item.id !== costId));
        await deleteCareerCostRemote(db, coupleAccount.id, costId);
      }
    },
    [isV23CloudActive, coupleAccount?.id]
  );

  const toggleCareerCostActive = useCallback(
    async (costId: string): Promise<void> => {
      const target = v23CareerCostsRef.current.find((item) => item.id === costId);
      if (!target) return;
      await updateCareerCost(costId, { active: !target.active });
    },
    [updateCareerCost]
  );

  const bilateralRequirement = useMemo(
    () =>
      evaluateBilateralRequirement({
        householdConfig,
        coupleAccount,
        currentUid: currentUser?.uid,
      }),
    [householdConfig, coupleAccount, currentUser?.uid]
  );
  const requiresBilateralCoSign = bilateralRequirement.requiresCoSign;

  const pendingRuleProposals = useMemo(
    () => allRuleProposals.filter((p) => p.status === 'pending'),
    [allRuleProposals]
  );
  const incomingProposalsForMe = useMemo(
    () => pendingRuleProposals.filter((p) => canResolveRuleProposal(p, currentUser?.uid)),
    [pendingRuleProposals, currentUser?.uid]
  );
  const unreadNotificationsCount = useMemo(() => {
    return state.notifications.filter((n) => !n.isRead).length + incomingProposalsForMe.length;
  }, [state.notifications, incomingProposalsForMe.length]);
  const outgoingProposalsByMe = useMemo(
    () => pendingRuleProposals.filter((p) => canCancelRuleProposal(p, currentUser?.uid)),
    [pendingRuleProposals, currentUser?.uid]
  );
  const resolvedRuleProposals = useMemo(
    () => allRuleProposals.filter((p) => p.status !== 'pending'),
    [allRuleProposals]
  );

  const applySharedRulePatchDirectly = useCallback(
    async (
      targetRuleKey: string,
      proposedValue: Record<string, unknown>
    ): Promise<void> => {
      const cfgPatch = extractHouseholdConfigPatchFromProposal({
        proposedByUid: currentUser?.uid || 'local-user',
        targetRuleKey,
        summary: '',
        proposedValue,
        status: 'approved',
        createdAt: '',
      });
      if (cfgPatch) {
        if (
          proposedValue.coupleProfilePatch &&
          typeof proposedValue.coupleProfilePatch === 'object'
        ) {
          patchCoupleProfile(proposedValue.coupleProfilePatch as Record<string, unknown>);
        }
        const prefsPatch =
          proposedValue.v23PreferencesPatch && typeof proposedValue.v23PreferencesPatch === 'object'
            ? (proposedValue.v23PreferencesPatch as Partial<V23WorkspacePreferences>)
            : undefined;
        await saveHouseholdConfig(cfgPatch, prefsPatch);
        return;
      }

      const policyPatch = extractInvestmentPolicyPatchFromProposal({
        proposedByUid: currentUser?.uid || 'local-user',
        targetRuleKey,
        summary: '',
        proposedValue,
        status: 'approved',
        createdAt: '',
      });
      if (policyPatch) {
        await updateInvestmentPolicy(policyPatch);
        return;
      }

      if (targetRuleKey === 'budget_rebalance') {
        const rebalanceProposal = proposedValue.rebalanceProposal as RebalanceResult | undefined;
        const applyOptions = (proposedValue.applyOptions || {}) as {
          expectedSignature?: string;
          expectedPlanRevision?: number;
          overwriteExistingFutureApprovedPlans?: boolean;
          futureMonthsHorizon?: number;
        };
        if (rebalanceProposal) {
          const snap = computeCompetenceBudgetSnapshot(
            stateRef.current,
            rebalanceProposal.competence
          );
          applyBudgetRebalanceProposal(rebalanceProposal, {
            expectedSignature: snap.signature,
            expectedPlanRevision: snap.planRevision,
            overwriteExistingFutureApprovedPlans:
              applyOptions.overwriteExistingFutureApprovedPlans,
            futureMonthsHorizon: applyOptions.futureMonthsHorizon,
          });
        }
        return;
      }

      if (targetRuleKey === 'career_cost_rule') {
        const payload = proposedValue as Partial<MedicalCareerCostItem> & { id?: string };
        if (payload.id) {
          await updateCareerCost(payload.id, payload);
        } else if (payload.title && typeof payload.amount === 'number') {
          await addCareerCost({
            ownerUid: payload.ownerUid || currentUser?.uid || 'local-user',
            sharedWithCouple: Boolean(payload.sharedWithCouple),
            title: payload.title,
            category: payload.category || 'outro',
            cadence: payload.cadence || 'annual',
            amount: payload.amount,
            dueMonth: payload.dueMonth ?? null,
            renewalDate: payload.renewalDate ?? null,
            isDeductible: Boolean(payload.isDeductible),
            notes: payload.notes ?? null,
            active: payload.active !== false,
          });
        }
      }
    },
    [
      currentUser?.uid,
      patchCoupleProfile,
      saveHouseholdConfig,
      updateInvestmentPolicy,
      applyBudgetRebalanceProposal,
      updateCareerCost,
      addCareerCost,
    ]
  );

  const proposeSharedRuleChange = useCallback(
    async (params: {
      targetRuleKey: GovernedRuleKey | string;
      summary: string;
      proposedValue: Record<string, unknown>;
      previousValue?: Record<string, unknown> | null;
    }): Promise<ProposeSharedRuleResult> => {
      if (!requiresBilateralCoSign) {
        await applySharedRulePatchDirectly(params.targetRuleKey, params.proposedValue);
        return { mode: 'applied_directly' };
      }

      const actorUid = currentUser?.uid || 'local-user';
      const id = `prop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const createdAt = new Date().toISOString();
      const createdProposal: SharedRuleProposal = {
        id,
        proposedByUid: actorUid,
        targetRuleKey: params.targetRuleKey.slice(0, 128),
        summary: (params.summary || 'Ajuste de regra compartilhada').trim().slice(0, 300),
        proposedValue: params.proposedValue,
        ...(params.previousValue !== undefined ? { previousValue: params.previousValue } : {}),
        status: 'pending',
        resolvedByUid: null,
        resolvedAt: null,
        createdAt,
      };

      ruleProposalsRef.current = [
        createdProposal,
        ...ruleProposalsRef.current.filter((p) => p.id !== id),
      ];
      setV23LocalStore((prev) => ({
        ...prev,
        ruleProposals: [
          createdProposal,
          ...(prev.ruleProposals || []).filter((p) => p.id !== id),
        ],
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteRuleProposals((prev) => [
          createdProposal,
          ...prev.filter((p) => p.id !== id),
        ]);
        await createRuleProposalRemote(
          db,
          coupleAccount.id,
          {
            proposedByUid: createdProposal.proposedByUid,
            targetRuleKey: createdProposal.targetRuleKey,
            summary: createdProposal.summary,
            proposedValue: createdProposal.proposedValue,
            ...(createdProposal.previousValue !== undefined
              ? { previousValue: createdProposal.previousValue }
              : {}),
            createdAt,
          },
          id
        );
      }

      setState((prev) => ({
        ...prev,
        notifications: [
          {
            id: `notif-cosign-out-${Date.now()}`,
            title: 'Proposta enviada para co-assinatura',
            message: `${createdProposal.summary} — aguardando assinatura do outro cônjuge para entrar em vigor.`,
            timestamp: 'Agora mesmo',
            type: 'info',
            isRead: false,
          },
          ...prev.notifications,
        ],
      }));

      return { mode: 'queued_for_cosign', proposal: createdProposal };
    },
    [
      requiresBilateralCoSign,
      applySharedRulePatchDirectly,
      currentUser?.uid,
      isV23CloudActive,
      coupleAccount?.id,
    ]
  );

  const approveRuleProposal = useCallback(
    async (proposalId: string): Promise<void> => {
      const target = ruleProposalsRef.current.find((p) => p.id === proposalId);
      if (!target) {
        throw new Error('Proposta de regra não encontrada.');
      }
      const actorUid = currentUser?.uid;
      if (!canResolveRuleProposal(target, actorUid) || !actorUid) {
        throw new Error(
          'Governança bilateral: somente o outro cônjuge pode co-assinar esta proposta.'
        );
      }

      const resolvedAt = new Date().toISOString();
      const updatedProposal: SharedRuleProposal = {
        ...target,
        status: 'approved',
        resolvedByUid: actorUid,
        resolvedAt,
      };

      ruleProposalsRef.current = ruleProposalsRef.current.map((p) =>
        p.id === proposalId ? updatedProposal : p
      );
      setV23LocalStore((prev) => ({
        ...prev,
        ruleProposals: (prev.ruleProposals || []).map((p) =>
          p.id === proposalId ? updatedProposal : p
        ),
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteRuleProposals((prev) =>
          prev.map((p) => (p.id === proposalId ? updatedProposal : p))
        );
        await resolveRuleProposalRemote(db, coupleAccount.id, {
          proposalId,
          status: 'approved',
          resolvedByUid: actorUid,
          resolvedAt,
        });
      }

      await applySharedRulePatchDirectly(target.targetRuleKey, target.proposedValue);
      triggerCelebration();
    },
    [currentUser?.uid, isV23CloudActive, coupleAccount?.id, applySharedRulePatchDirectly]
  );

  const rejectRuleProposal = useCallback(
    async (proposalId: string): Promise<void> => {
      const target = ruleProposalsRef.current.find((p) => p.id === proposalId);
      if (!target) {
        throw new Error('Proposta de regra não encontrada.');
      }
      const actorUid = currentUser?.uid;
      if (!canResolveRuleProposal(target, actorUid) || !actorUid) {
        throw new Error(
          'Governança bilateral: somente o outro cônjuge pode recusar esta proposta.'
        );
      }

      const resolvedAt = new Date().toISOString();
      const updatedProposal: SharedRuleProposal = {
        ...target,
        status: 'rejected',
        resolvedByUid: actorUid,
        resolvedAt,
      };

      ruleProposalsRef.current = ruleProposalsRef.current.map((p) =>
        p.id === proposalId ? updatedProposal : p
      );
      setV23LocalStore((prev) => ({
        ...prev,
        ruleProposals: (prev.ruleProposals || []).map((p) =>
          p.id === proposalId ? updatedProposal : p
        ),
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteRuleProposals((prev) =>
          prev.map((p) => (p.id === proposalId ? updatedProposal : p))
        );
        await resolveRuleProposalRemote(db, coupleAccount.id, {
          proposalId,
          status: 'rejected',
          resolvedByUid: actorUid,
          resolvedAt,
        });
      }
    },
    [currentUser?.uid, isV23CloudActive, coupleAccount?.id]
  );

  const layer4SafeToSpend = useMemo<Layer4SafeToSpendResult>(() => {
    const activeMonthKey = cycleIdToMonthKey(activeCycleId);
    const storedCycle = budgetCyclesMap[activeCycleId];
    const hasStoredLayer4Budgets = Boolean(
      storedCycle &&
        ((storedCycle.groceriesBudget ?? 0) > 0 ||
          (storedCycle.routineBudget ?? 0) > 0 ||
          (storedCycle.unexpectedBufferLimit ?? 0) > 0)
    );
    const groceriesBudgetInput = hasStoredLayer4Budgets
      ? Math.max(0, storedCycle?.groceriesBudget ?? 0)
      : Math.max(0, v23Preferences.defaultGroceriesBudget ?? 0);
    const routineBudgetInput = hasStoredLayer4Budgets
      ? Math.max(0, storedCycle?.routineBudget ?? 0)
      : Math.max(0, v23Preferences.defaultRoutineBudget ?? 0);
    const bufferBudgetInput = hasStoredLayer4Budgets
      ? Math.max(0, storedCycle?.unexpectedBufferLimit ?? 0)
      : Math.max(0, v23Preferences.defaultBufferLimit ?? 0);

    const activeReservedVaultForCycle = (billReserveVault || []).filter((entry) => {
      if (!entry || entry.status !== 'reserved') return false;
      if (!Number.isFinite(entry.amount) || entry.amount <= 0) return false;
      const purchaseMonth = (entry.purchaseDate || '').slice(0, 7);
      if (!purchaseMonth) return true;
      return purchaseMonth <= activeMonthKey;
    });

    const v23TxInCycle = v23Transactions.filter((tx) => tx.cycleId === activeCycleId);
    const legacyExpensesInCycle = (state.expenses || []).filter(
      (exp) =>
        exp &&
        !exp.isSplitParent &&
        !exp.isExcludedFromMonthlyBudget &&
        exp.fundingSource !== 'personal_allowance' &&
        (exp.date || '').slice(0, 7) === activeMonthKey
    );

    const coupleConservativeBase = creditDebitSummary.conservativeBase.conservativeBaseMonthly;
    let individualShareRatio = 1;
    if (viewLens === 'individual') {
      const coupleFull = computeConservativeBaseIncome({
        scope: 'couple',
        incomes: state.incomes || [],
        shifts: v23MedicalShifts,
        referenceMonthKey: activeMonthKey,
        partnerUidMap: {
          partner1Uid: coupleAccount?.partner1Uid || householdConfig.memberUids[0],
          partner2Uid: coupleAccount?.partner2Uid || householdConfig.memberUids[1],
        },
        fallbackFixedMonthlyIncome: declaredMonthlyIncomeFallback,
        defaultShiftTaxRate: householdConfig.defaultShiftTaxRate,
      }).conservativeBaseMonthly;
      individualShareRatio =
        coupleFull > 0
          ? Math.max(0, Math.min(1, coupleConservativeBase / coupleFull))
          : 0.5;
    }

    return evaluateLayer4SafeToSpend({
      cycleId: activeCycleId,
      cycleStartDay: householdConfig.cycleStartDay,
      currentDateISO: new Date().toISOString().slice(0, 10),
      layer4CapAmount: activeWorkspaceEval.waterfall.cascadeLayers.layers.routine.capAmount,
      groceriesBudget: groceriesBudgetInput,
      routineBudget: routineBudgetInput,
      bufferBudget: bufferBudgetInput,
      groceriesSpent: activeWorkspaceEval.bucketBreakdown.groceries,
      routineSpent: activeWorkspaceEval.bucketBreakdown.routine,
      bufferSpent: activeWorkspaceEval.bucketBreakdown.buffer,
      activeReservedVaultEntries: activeReservedVaultForCycle,
      transactionsInCycle: v23TxInCycle,
      legacyExpensesInCycle,
      viewLens: viewLens === 'individual' ? 'individual' : 'couple',
      individualShareRatio,
    });
  }, [
    activeCycleId,
    budgetCyclesMap,
    v23Preferences.defaultGroceriesBudget,
    v23Preferences.defaultRoutineBudget,
    v23Preferences.defaultBufferLimit,
    billReserveVault,
    v23Transactions,
    state.expenses,
    state.incomes,
    v23MedicalShifts,
    coupleAccount?.partner1Uid,
    coupleAccount?.partner2Uid,
    householdConfig.memberUids,
    householdConfig.cycleStartDay,
    householdConfig.defaultShiftTaxRate,
    householdConfig.hospitals,
    declaredMonthlyIncomeFallback,
    creditDebitSummary.conservativeBase.conservativeBaseMonthly,
    viewLens,
    activeWorkspaceEval.waterfall.cascadeLayers.layers.routine.capAmount,
    activeWorkspaceEval.bucketBreakdown.groceries,
    activeWorkspaceEval.bucketBreakdown.routine,
    activeWorkspaceEval.bucketBreakdown.buffer,
  ]);

  const applyLayer4AutoRebalance = useCallback(async (): Promise<WaterfallAutoReallocationSummary | null> => {
    const plan = layer4SafeToSpend.reallocation;
    if (!plan.canApplyRebalance) {
      return null;
    }

    // Always apply budget adjustments in full couple scale if currently viewing individual lens
    const scaleBack =
      layer4SafeToSpend.scope === 'individual' &&
      layer4SafeToSpend.layer4CapAmount > 0 &&
      activeWorkspaceEval.waterfall.cascadeLayers.layers.routine.capAmount > 0
        ? activeWorkspaceEval.waterfall.cascadeLayers.layers.routine.capAmount /
          layer4SafeToSpend.layer4CapAmount
        : 1;

    const nextGroceriesBudget = roundMoney(plan.suggestedBudgets.groceriesBudget * scaleBack);
    const nextRoutineBudget = roundMoney(plan.suggestedBudgets.routineBudget * scaleBack);
    const nextBufferLimit = roundMoney(plan.suggestedBudgets.unexpectedBufferLimit * scaleBack);

    const nowISO = new Date().toISOString();
    const auditEntries = (plan.transfers ?? []).map((tr) => ({
      fromUid: `layer4:${tr.fromBucket}`,
      toUid: `layer4:${tr.toBucket}`,
      amount: roundMoney(tr.amount * scaleBack),
      createdAt: nowISO,
    }));

    const baseCycle = budgetCyclesMap[activeCycleId] || activeWorkspaceEval.cycleRecord;
    const nextCycle: BudgetCycle = {
      ...baseCycle,
      groceriesBudget: nextGroceriesBudget,
      routineBudget: nextRoutineBudget,
      unexpectedBufferLimit: nextBufferLimit,
      boostTransfers: [...(baseCycle.boostTransfers || []), ...auditEntries].slice(-100),
    };

    setV23LocalStore((prev) => ({
      ...prev,
      budgetCycles: {
        ...(prev.budgetCycles || {}),
        [activeCycleId]: nextCycle,
      },
    }));

    if (isV23CloudActive && coupleAccount?.id) {
      await upsertBudgetCycleRemote(db, coupleAccount.id, activeCycleId, nextCycle);
    }

    triggerCelebration();
    return plan;
  }, [
    layer4SafeToSpend,
    activeWorkspaceEval.waterfall.cascadeLayers.layers.routine.capAmount,
    activeWorkspaceEval.cycleRecord,
    budgetCyclesMap,
    activeCycleId,
    isV23CloudActive,
    coupleAccount?.id,
  ]);

  const cancelRuleProposal = useCallback(
    async (proposalId: string): Promise<void> => {
      const target = ruleProposalsRef.current.find((p) => p.id === proposalId);
      if (!target) return;
      if (!canCancelRuleProposal(target, currentUser?.uid)) {
        throw new Error('Somente quem enviou a proposta pendente pode cancelá-la.');
      }

      ruleProposalsRef.current = ruleProposalsRef.current.filter((p) => p.id !== proposalId);
      setV23LocalStore((prev) => ({
        ...prev,
        ruleProposals: (prev.ruleProposals || []).filter((p) => p.id !== proposalId),
      }));

      if (isV23CloudActive && coupleAccount?.id) {
        setV23RemoteRuleProposals((prev) => prev.filter((p) => p.id !== proposalId));
        await deleteRuleProposalRemote(db, coupleAccount.id, proposalId);
      }
    },
    [currentUser?.uid, isV23CloudActive, coupleAccount?.id]
  );

  const resolvedVisualPrefs = useMemo(
    () =>
      normalizeV23VisualPreferences({
        themePreset: state.profile.themePreset ?? v23Preferences.themePreset,
        partnerAColor: state.profile.partnerAColor ?? v23Preferences.partnerAColor,
        partnerBColor: state.profile.partnerBColor ?? v23Preferences.partnerBColor,
        motionPreference: state.profile.motionPreference ?? v23Preferences.motionPreference,
      }),
    [
      state.profile.themePreset,
      state.profile.partnerAColor,
      state.profile.partnerBColor,
      state.profile.motionPreference,
      v23Preferences.themePreset,
      v23Preferences.partnerAColor,
      v23Preferences.partnerBColor,
      v23Preferences.motionPreference,
    ]
  );

  useEffect(() => {
    applyThemeTokensToDocument(resolvedVisualPrefs);
  }, [resolvedVisualPrefs]);

  const setThemePreset = (preset: ThemePresetId) => {
    const def = THEME_PRESETS[preset];
    const patch = {
      themePreset: preset,
      partnerAColor: def.primary,
      partnerBColor: def.secondary,
    };
    changeAppearance(patch);
    updateV23Preferences(patch);
  };

  const setPartnerColors = (nextPartnerAColor: string, nextPartnerBColor: string) => {
    const normalized = normalizeV23VisualPreferences({
      themePreset: resolvedVisualPrefs.themePreset,
      partnerAColor: nextPartnerAColor,
      partnerBColor: nextPartnerBColor,
      motionPreference: resolvedVisualPrefs.motionPreference,
    });
    const patch = {
      partnerAColor: normalized.partnerAColor,
      partnerBColor: normalized.partnerBColor,
    };
    changeAppearance(patch);
    updateV23Preferences(patch);
  };

  const swapPartnerColors = () => {
    setPartnerColors(resolvedVisualPrefs.partnerBColor, resolvedVisualPrefs.partnerAColor);
  };

  const setMotionPreference = (motion: MotionPreference) => {
    changeAppearance({ motionPreference: motion });
    updateV23Preferences({ motionPreference: motion });
  };

  const toggleThemeMode = () => {
    changeAppearance(preferences => ({ themeMode: preferences.themeMode === 'light' ? 'dark' : 'light' }));
  };

  const setAccentTheme = (theme: AccentTheme) => {
    changeAppearance({ accentTheme: theme, [viewMode === 'couple' ? 'coupleTheme' : viewMode === 'partner1' ? 'partner1Theme' : 'partner2Theme']: theme });
  };

  const setModeTheme = (mode: 'couple' | 'partner1' | 'partner2', theme: AccentTheme) => {
    changeAppearance({ [mode === 'couple' ? 'coupleTheme' : mode === 'partner1' ? 'partner1Theme' : 'partner2Theme']: theme });
  };

  const resetToSampleData = () => {
    setState(INITIAL_STATE);
  };

  const purgeAllHouseholdAndUserData = async () => {
    const prev = stateRef.current;
    const clearedFloors = {
      moradia: 0,
      transporte: 0,
      comida: 0,
      lazer: 0,
      protecao: 0,
      profissional: 0,
      investimentos: 0,
    };

    const nextState: AppState = {
      ...prev,
      profile: {
        ...prev.profile,
        partner1Income: 0,
        partner2Income: 0,
        streakMonths: 0,
      },
      categoryPercentages: prev.categoryPercentages || INITIAL_STATE.categoryPercentages,
      categoryFloors: clearedFloors,
      categoryLocks: prev.categoryLocks || INITIAL_STATE.categoryLocks,
      keywordRules: prev.keywordRules || DEFAULT_KEYWORD_RULES,
      medicalShiftPresets: prev.medicalShiftPresets || DEFAULT_SHIFT_PRESETS,
      hospitalMappingRules: prev.hospitalMappingRules || [],
      incomeSourceRules: prev.incomeSourceRules || [],
      alertRules: prev.alertRules || INITIAL_STATE.alertRules,
      pushSettings: prev.pushSettings || DEFAULT_PUSH_SETTINGS,
      monthlyBudgetPlans: {},
      expenses: [],
      incomes: [],
      installments: [],
      piggyBanks: [],
      coupleGoals: [],
      financialOperations: [],
      linkedAccounts: [],
      pluggyAccounts: [],
      cashBalanceAnchors: [],
      detectedSubscriptions: [],
      pendingConfirmations: [],
      medicalShifts: [],
      shiftIncomeAllocations: [],
      bankImportedTransactions: [],
      surplusTransfers: [],
      dismissedSurplusMonths: [],
      monthlyDepositGuides: {},
      completedMonthDeposits: {},
      coupleWishlist: [],
      coupleFixedBills: [],
      fixedBillAlerts: [],
      dreamSimulations: [],
      lastWeeklyCheckInAt: undefined,
      equalizationTransfers: [],
      careerCosts: [],
      ruleProposals: [],
      billReserveVault: [],
      programmedPurchases: [],
      strategicIntents: [],
      appliedAIInsights: {},
      temporaryBudgetAdjustments: {},
      notifications: [
        {
          id: `notif-clean-${Date.now()}`,
          title: 'Conta Zerada com Sucesso',
          message:
            'Todos os lançamentos, plantões, metas, parcelas e saldos foram removidos. Suas porcentagens da cascata e regras de importação foram preservadas.',
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        },
      ],
      protectionCurrentAmount: 0,
      protectionTotalInvested: 0,
      protectionYieldAccumulated: 0,
      isProtectionComplete: false,
      freedomTotalInvested: 0,
      freedomYieldAccumulated: 0,
    };

    const nextEntityState: EntityState = {};
    for (const field of ENTITY_FIELDS) {
      if (field === 'monthlyBudgetPlans') {
        nextEntityState[field] = [];
      } else {
        nextEntityState[field] = ((nextState[field] as unknown) as any[]) || [];
      }
    }

    const nextV23Store: V23LocalWorkspaceStore = {
      ...(v23LocalStore.householdConfigPatch
        ? {
            householdConfigPatch: {
              ...v23LocalStore.householdConfigPatch,
              equalizationTransfers: [],
              shieldRecoveryMode: false,
              investmentPolicy: {
                mode: 'auto_shield_phases',
                dreamDistributionMode:
                  v23LocalStore.householdConfigPatch.investmentPolicy?.dreamDistributionMode ??
                  'sequential_priority',
                temporaryFocusGoalId: null,
                temporaryFocusRatio: null,
                temporaryFocusReason: null,
                updatedAt: new Date().toISOString(),
              },
            },
          }
        : {}),
      ...(v23LocalStore.preferences
        ? {
            preferences: {
              ...v23LocalStore.preferences,
              allowanceWaveOverrideByCycle: {},
            },
          }
        : {}),
      budgetCycles: {},
      transactions: [],
      sharedAllowanceExpenses: [],
      installmentPlans: [],
      goals: [],
      goalContributions: [],
      goalRedemptions: [],
      pillarTransfers: [],
      taxGuidePayments: [],
      billReserveVault: [],
      programmedPurchases: [],
      careerCosts: [],
      ruleProposals: [],
      myAllowanceWallets: {},
      myAllowanceExpenses: [],
    };

    const previousEntityBaseline = entityBaseline.current;
    const nextHeaderSnapshot = extractCoupleHeaderSnapshot(nextState);

    billReserveVaultRef.current = [];
    programmedPurchasesRef.current = [];
    v23CareerCostsRef.current = [];
    ruleProposalsRef.current = [];
    v23GoalsRef.current = [];
    v23PillarGoalsRef.current = [];
    v23GoalContributionsRef.current = [];

    stateRef.current = nextState;
    setState(nextState);
    setV23LocalStore(nextV23Store);
    setV23ConfirmedHashes([]);
    setV23RemoteCycles({});
    setV23RemoteTransactions([]);
    setV23RemoteSharedAllowance([]);
    setV23RemoteInstallments([]);
    setV23RemoteShifts([]);
    setV23RemoteGoals([]);
    setV23RemoteGoalContributions([]);
    setV23RemoteGoalRedemptions([]);
    setV23RemotePillarTransfers([]);
    setV23RemoteTaxGuidePayments([]);
    setV23RemoteBillReserveVault([]);
    setV23RemoteProgrammedPurchases([]);
    setV23RemoteCareerCosts([]);
    setV23RemoteRuleProposals([]);
    setV23RemoteWallets({});
    setV23RemoteMyExpenses([]);
    setV23RemoteHousehold((cur) =>
      cur ? { ...cur, equalizationTransfers: [], shieldRecoveryMode: false } : null
    );

    clearV23LocalStorageCache(currentUser?.uid);
    clearLegacyCoupleLocalCache(currentUser?.uid);

    try {
      localStorage.setItem(v23StorageKey, JSON.stringify(nextV23Store));
    } catch {
      // ignore storage errors
    }
    try {
      const ownerForStorage = cacheOwner || currentUser?.uid || undefined;
      localStorage.setItem(
        cacheKey(ownerForStorage),
        JSON.stringify({
          version: 1,
          coupleId: cacheCoupleId,
          state: nextState,
          baseline: nextEntityState,
          headerBaseline: nextHeaderSnapshot,
        })
      );
    } catch {
      // ignore storage errors
    }

    if (coupleAccount?.id && currentUser && !currentUser.isAnonymous && !import.meta.env.VITEST) {
      try {
        await clearHouseholdFinancialDataRemote(db, coupleAccount.id, currentUser.uid);
      } catch (e) {
        console.warn('Could not clear household v2.3 subcollections in Firestore', e);
      }

      try {
        await updateDoc(doc(db, 'couples', coupleAccount.id), {
          partner1Income: 0,
          partner2Income: 0,
          streakMonths: 0,
          categoryFloors: clearedFloors,
          protectionCurrentAmount: 0,
          protectionTotalInvested: 0,
          protectionYieldAccumulated: 0,
          isProtectionComplete: false,
          freedomTotalInvested: 0,
          freedomYieldAccumulated: 0,
          monthlyDepositGuides: {},
          completedMonthDeposits: {},
          surplusTransfers: [],
          dismissedSurplusMonths: [],
          equalizationTransfers: [],
          updatedAt: new Date().toISOString(),
          lastUpdatedBy: currentUser.uid,
        });
        headerBaseline.current = nextHeaderSnapshot;
      } catch (e) {
        console.warn('Could not reset couple header fields in Firestore', e);
      }

      try {
        await saveEntities(
          db,
          coupleAccount.id,
          previousEntityBaseline,
          nextEntityState,
          {
            isActive: () => auth.currentUser?.uid === currentUser.uid,
          }
        );
        entityBaseline.current = nextEntityState;
      } catch (e) {
        console.warn('Could not flush cleared entities to Firestore', e);
      }
    }
  };
  const clearAllData = purgeAllHouseholdAndUserData;

  const clearExpenses = () => {
    setState(prev => ({ ...prev, expenses: [] }));
  };

  const clearInstallments = () => {
    setState(prev => ({ ...prev, installments: [] }));
  };

  const clearPiggyBanks = () => {
    setState(prev => ({ ...prev, piggyBanks: [] }));
  };

  const setAppMode = (mode: 'casal' | 'faculdade') => {
    setState(prev => ({ ...prev, appMode: mode }));
  };

  const updateCollegeData = (data: Partial<import('../types/finance').CollegeModeData>) => {
    setState(prev => ({
      ...prev,
      collegeModeData: {
        active: true,
        courseName: prev.collegeModeData?.courseName || 'Medicina',
        currentSemester: prev.collegeModeData?.currentSemester || 5,
        totalSemesters: prev.collegeModeData?.totalSemesters || 12,
        monthlyStipend: prev.collegeModeData?.monthlyStipend ?? 0,
        totalInvestedInCollege: prev.collegeModeData?.totalInvestedInCollege ?? 0,
        ...prev.collegeModeData,
        ...data,
      },
    }));
  };

  const advanceCollegeSemester = () => {
    setState(prev => {
      const current = prev.collegeModeData?.currentSemester || 1;
      const total = prev.collegeModeData?.totalSemesters || 12;
      const nextSem = Math.min(total, current + 1);

      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
      });

      return {
        ...prev,
        collegeModeData: {
          active: true,
          courseName: prev.collegeModeData?.courseName || 'Medicina',
          currentSemester: nextSem,
          totalSemesters: total,
          monthlyStipend: prev.collegeModeData?.monthlyStipend ?? 0,
          totalInvestedInCollege: prev.collegeModeData?.totalInvestedInCollege ?? 0,
          ...prev.collegeModeData,
        },
      };
    });
  };

  const depositCollegeInvestment = (amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Informe um valor positivo para o aporte na faculdade.');
    }
    commitCommandTransition(
      (snap) =>
        executeGoalAdjustmentCommand(snap, {
          goalId: 'freedom_block',
          targetType: 'freedom',
          direction: 'deposit',
          amount,
          contributor: 'both',
          note: 'Aporte investido durante Modo Faculdade',
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
        }),
      (cmdRes) => ({
        ...cmdRes.state,
        collegeModeData: {
          active: true,
          courseName: cmdRes.state.collegeModeData?.courseName || 'Medicina',
          currentSemester: cmdRes.state.collegeModeData?.currentSemester || 5,
          totalSemesters: cmdRes.state.collegeModeData?.totalSemesters || 12,
          monthlyStipend: cmdRes.state.collegeModeData?.monthlyStipend ?? 0,
          ...cmdRes.state.collegeModeData,
          totalInvestedInCollege: (cmdRes.state.collegeModeData?.totalInvestedInCollege ?? 0) + amount,
        },
      })
    );

    confetti({
      particleCount: 60,
      spread: 70,
      origin: { y: 0.6 },
    });
  };

  const migrateCollegeToProfessional = (newMonthlyIncome: number) => {
    setState(prev => {
      confetti({
        particleCount: 150,
        spread: 100,
        origin: { y: 0.5 },
      });

      const updatedIncome = Number.isFinite(newMonthlyIncome) && newMonthlyIncome >= 0 ? newMonthlyIncome : prev.profile.partner1Income || 0;

      return {
        ...prev,
        appMode: 'casal',
        profile: {
          ...prev.profile,
          partner1Income: updatedIncome,
        },
        collegeModeData: {
          ...prev.collegeModeData,
          active: true,
          courseName: prev.collegeModeData?.courseName || 'Medicina',
          currentSemester: prev.collegeModeData?.totalSemesters || 12,
          totalSemesters: prev.collegeModeData?.totalSemesters || 12,
          monthlyStipend: prev.collegeModeData?.monthlyStipend ?? 0,
          totalInvestedInCollege: prev.collegeModeData?.totalInvestedInCollege ?? 0,
          migrationCompleted: true,
        },
      };
    });
  };

  const clearIncomes = () => {
    setState(prev => {
      const linkedIds = new Set((prev.shiftIncomeAllocations || []).filter(ledger => Object.keys(ledger.allocations).length > 0).map(ledger => ledger.id));
      for (const shift of prev.medicalShifts || []) if (shift.linkedIncomeId) linkedIds.add(shift.linkedIncomeId);
      return { ...prev, incomes: prev.incomes.filter(income => linkedIds.has(income.id)) };
    });
  };

  const reallocateReserveExcess = (
    amount: number,
    targetType: 'goal' | 'freedom',
    targetGoalId?: string,
    targetGoalName?: string,
    options?: { completedGoalContributionConfirmed?: boolean; operationId?: string }
  ): FinancialCommandResult => {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Informe um valor positivo para realocar o excesso da reserva.');
    }
    if (amount > emergencyReserveExcessAmount + 0.001) {
      throw new Error(
        `O valor R$ ${amount.toFixed(2)} excede o excesso disponível da reserva (R$ ${emergencyReserveExcessAmount.toFixed(2)}). O piso sagrado de 3 meses não pode ser violado.`
      );
    }

    const destLabel = targetType === 'freedom' ? 'Bloco 3 Liberdade' : targetGoalName || 'Objetivo';
    const transferId = `surplus-reserve-${Date.now()}`;

    const res = commitCommandTransition(
      (snap) =>
        executeBlockTransferCommand(snap, {
          sourceType: 'protection',
          sourceId: 'protection_reserve',
          sourceName: 'Bloco 1 · Reserva de Proteção',
          targetType: targetType === 'freedom' ? 'freedom' : 'piggy_bank',
          targetId: targetType === 'freedom' ? 'freedom_block' : targetGoalId || '',
          targetName: destLabel,
          amount,
          operationId: options?.operationId,
          reserveFloorR$: emergencyReserveFloorAmount,
          completedGoalContributionConfirmed: options?.completedGoalContributionConfirmed,
          note: `Realocação voluntária de excesso da reserva para ${destLabel}`,
          authoredByUid: getCommandAuthorUid(),
          scope: getCommandScope(),
        }),
      (cmdRes) => {
        const newTransfer: SurplusTransferRecord = {
          id: transferId,
          sourceCategory: 'protecao',
          targetType,
          targetGoalId,
          targetGoalName: destLabel,
          amount,
          date: new Date().toISOString().split('T')[0],
          monthKey: cmdRes.state.currentMonth,
          note: `Realocação voluntária de excesso da reserva para ${destLabel}`,
        };

        const notif: AppNotification = {
          id: `notif-reserve-realloc-${Date.now()}`,
          title: 'Excesso da Reserva Realocado! 🎯',
          message: `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} foram transferidos do excesso da reserva para "${destLabel}", mantendo o piso sagrado de 3 meses 100% blindado.`,
          timestamp: 'Agora mesmo',
          type: 'success',
          isRead: false,
        };

        return {
          ...cmdRes.state,
          surplusTransfers: [newTransfer, ...(cmdRes.state.surplusTransfers || [])],
          notifications: [notif, ...cmdRes.state.notifications],
        };
      }
    );

    triggerCelebration();
    return res;
  };

  const advanceInstallmentPayment = (payload: AdvanceInstallmentPayload) => {
    const preTarget = stateRef.current.installments.find((i) => i.id === payload.installmentId);
    const opId = `op-adv-${Date.now()}`;
    const preAdvanceResult = preTarget
      ? advanceOccurrences(preTarget, {
          count: payload.installmentsToAdvance,
          specificOccurrenceIds: payload.specificOccurrenceIds,
          discountR$: payload.discountAmount,
          funding: payload.funding,
          operationId: opId,
        })
      : null;

    if (preAdvanceResult && preAdvanceResult.advancedOccurrences.length > 0) {
      stateRef.current = {
        ...stateRef.current,
        installments: stateRef.current.installments.map((i) =>
          i.id === payload.installmentId ? preAdvanceResult.updatedItem : i
        ),
      };
    }

    setState(prev => {
      const targetInst = prev.installments.find(i => i.id === payload.installmentId);
      if (!targetInst) return prev;

      const advanceResult = advanceOccurrences(targetInst, {
        count: payload.installmentsToAdvance,
        specificOccurrenceIds: payload.specificOccurrenceIds,
        discountR$: payload.discountAmount,
        funding: payload.funding,
        operationId: opId,
      });

      const updatedInstallments = prev.installments.map(i =>
        i.id === payload.installmentId ? advanceResult.updatedItem : i
      );
      const isFinished = !advanceResult.updatedItem.active;

      let nextProtAmount = prev.protectionCurrentAmount;
      let nextProtInvested = prev.protectionTotalInvested;
      let nextProtComplete = prev.isProtectionComplete;
      let nextPiggyBanks = [...prev.piggyBanks];
      const newExpenses = [...prev.expenses];

      // 1. Debitar do excesso da reserva se selecionado
      if (payload.funding.fromProtectionExcess && payload.funding.fromProtectionExcess > 0) {
        nextProtAmount = Math.max(0, nextProtAmount - payload.funding.fromProtectionExcess);
        nextProtInvested = Math.max(0, nextProtInvested - payload.funding.fromProtectionExcess);
        nextProtComplete = nextProtAmount >= autoCalculatedProtectionTarget;
      }

      // 2. Debitar do cofrinho / objetivo se selecionado
      if (payload.funding.fromGoalId && payload.funding.fromGoalAmount && payload.funding.fromGoalAmount > 0) {
        nextPiggyBanks = nextPiggyBanks.map(g => {
          if (g.id === payload.funding.fromGoalId) {
            const nextCur = Math.max(0, g.currentAmount - (payload.funding.fromGoalAmount || 0));
            return {
              ...g,
              currentAmount: nextCur,
              completed: nextCur >= g.targetAmount,
            };
          }
          return g;
        });
      }

      // 3. Debitar de sobras do mês / categoria lazer se selecionado
      if (payload.funding.fromMonthSurplus && payload.funding.fromMonthSurplus > 0) {
        newExpenses.unshift({
          id: `exp-adv-${Date.now()}`,
          description: `Adiantamento de Parcela: ${targetInst.title}`,
          amount: payload.funding.fromMonthSurplus,
          category: 'lazer',
          date: new Date().toISOString().split('T')[0],
          paidBy: targetInst.paidBy || 'both',
          notes: `Adiantamento de ${payload.installmentsToAdvance}x parcela(s) usando sobra do mês.`,
        });
      }

      if (payload.funding.fromCategorySurplus && payload.funding.fromCategorySurplus.amount > 0) {
        newExpenses.unshift({
          id: `exp-adv-cat-${Date.now()}`,
          description: `Adiantamento de Parcela: ${targetInst.title}`,
          amount: payload.funding.fromCategorySurplus.amount,
          category: payload.funding.fromCategorySurplus.category,
          date: new Date().toISOString().split('T')[0],
          paidBy: targetInst.paidBy || 'both',
          notes: `Adiantamento de ${payload.installmentsToAdvance}x parcela(s) usando saldo de ${payload.funding.fromCategorySurplus.category}.`,
        });
      }

      const effectivePaidR$ = advanceResult.effectivePaidCents / 100;
      const discountR$ = advanceResult.discountCents / 100;
      const discountMsg =
        discountR$ > 0
          ? ` (Desconto: R$ ${discountR$.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`
          : '';

      const notif: AppNotification = {
        id: `notif-adv-${Date.now()}`,
        title: isFinished ? 'Compra 100% Quitada com Sucesso! 🚀' : 'Parcelas Adiantadas! ⚡',
        message: `${advanceResult.advancedOccurrences.length}x parcela(s) de "${targetInst.title}" foram adiantadas (R$ ${effectivePaidR$.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}${discountMsg}). Margem liberada no teto de 20%!`,
        timestamp: 'Agora mesmo',
        type: 'success',
        isRead: false,
      };

      const nextState = {
        ...prev,
        installments: updatedInstallments,
        protectionCurrentAmount: nextProtAmount,
        protectionTotalInvested: nextProtInvested,
        isProtectionComplete: nextProtComplete,
        piggyBanks: nextPiggyBanks,
        expenses: newExpenses,
        notifications: [notif, ...prev.notifications],
      };
      stateRef.current = nextState;
      return nextState;
    });

    if (preAdvanceResult && preAdvanceResult.advancedOccurrences.length > 0) {
      syncInstallmentV23Ref.current.syncFromLegacy(preAdvanceResult.updatedItem);
    }

    triggerCelebration();
  };

  const applyAISuggestionAction = (
    insightId: string,
    actionType: 'use_reward' | 'send_to_goal' | 'keep_buffer',
    targetGoalId?: string
  ) => {
    const targetInsight = aiPredictiveInsights.find(i => i.id === insightId);
    if (!targetInsight) return;

    if (actionType === 'use_reward') {
      const rewardConfig = targetInsight.options.useReward;
      const amount = rewardConfig?.appliedAmount || targetInsight.surplusAmount || 150;
      const targetCat = rewardConfig?.targetCategory || 'lazer';

      const celebrationNotif: AppNotification = {
        id: `notif-ai-reward-${Date.now()}`,
        title: '🎉 Momento a Dois Confirmado!',
        message: `Liberamos R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} extras em ${CATEGORIES_BASE[targetCat].name} para vocês curtirem juntos sem nenhuma culpa!`,
        timestamp: 'Agora mesmo',
        type: 'success',
        isRead: false,
        amount,
        category: targetCat,
      };

      setState(prev => ({
        ...prev,
        appliedAIInsights: {
          ...(prev.appliedAIInsights || {}),
          [insightId]: 'use_reward',
        },
        notifications: [celebrationNotif, ...prev.notifications],
      }));

      triggerCelebration();
    } else if (actionType === 'send_to_goal') {
      const goalConfig = targetInsight.options.sendToGoal;
      const goalId = targetGoalId || goalConfig?.defaultGoalId || state.piggyBanks[0]?.id;
      const amount = goalConfig?.amount || targetInsight.surplusAmount || 100;

      if (goalId) {
        depositToGoal(goalId, amount);
      }

      const notif: AppNotification = {
        id: `notif-ai-goal-${Date.now()}`,
        title: '🎯 Sobra Enviada para o Cofrinho!',
        message: `R$ ${amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} foram direcionados com sucesso para acelerar seu objetivo a dois!`,
        timestamp: 'Agora mesmo',
        type: 'success',
        isRead: false,
        amount,
      };

      setState(prev => ({
        ...prev,
        appliedAIInsights: {
          ...(prev.appliedAIInsights || {}),
          [insightId]: 'send_to_goal',
        },
        notifications: [notif, ...prev.notifications],
      }));

      triggerCelebration();
    } else if (actionType === 'keep_buffer') {
      const bufferNotif: AppNotification = {
        id: `notif-ai-buffer-${Date.now()}`,
        title: '🛡️ Amortecedor de Caixa Preservado',
        message: `O valor de R$ ${(targetInsight.surplusAmount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} permanece guardado na conta corrente como segurança para o mês.`,
        timestamp: 'Agora mesmo',
        type: 'info',
        isRead: false,
      };

      setState(prev => ({
        ...prev,
        appliedAIInsights: {
          ...(prev.appliedAIInsights || {}),
          [insightId]: 'keep_buffer',
        },
        notifications: [bufferNotif, ...prev.notifications],
      }));
    }
  };

  const dismissAISuggestion = (insightId: string) => {
    setState(prev => ({
      ...prev,
      appliedAIInsights: {
        ...(prev.appliedAIInsights || {}),
        [insightId]: 'keep_buffer',
      },
    }));
  };

  const reconciledBudgetMatrix = useMemo(() => {
    const matrixScope =
      viewMode === 'partner1' ? 'partner1' : viewMode === 'partner2' ? 'partner2' : 'casal';
    return selectReconciledBudgetMatrix(state, matrixScope, state.currentMonth);
  }, [state, viewMode]);

  const verifiableCashSummary = useMemo(() => {
    const cashScope =
      viewMode === 'partner1' ? 'partner1' : viewMode === 'partner2' ? 'partner2' : 'casal';
    return selectVerifiableCashSummary(state, cashScope);
  }, [state, viewMode]);

  const setCashBalanceAnchor = (input: {
    accountId: string;
    status: 'known' | 'unknown';
    confirmedBalanceR$?: number;
    cutoffDate?: string;
    reason?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const cutoffDate = input.cutoffDate || nowIso.slice(0, 10);
    const uid = getCommandAuthorUid();
    const scope = getCommandScope();
    const isKnown = input.status === 'known' && Number.isFinite(input.confirmedBalanceR$ ?? 0);
    const balanceCents = isKnown ? Math.round((input.confirmedBalanceR$ ?? 0) * 100) : 0;

    setState(prev => {
      const targetAcc =
        (prev.linkedAccounts || []).find(a => a.id === input.accountId || a.canonicalAccountId === input.accountId) ||
        (prev.pluggyAccounts || []).find(a => a.id === input.accountId || a.accountId === input.accountId || a.canonicalAccountId === input.accountId);
      const canonicalId = targetAcc?.canonicalAccountId || input.accountId;
      const existing = (prev.cashBalanceAnchors || []).filter(
        a => a.accountId !== input.accountId && a.canonicalAccountId !== canonicalId && a.id !== `anchor-${canonicalId}`
      );
      const prevAnchor = (prev.cashBalanceAnchors || []).find(
        a => a.accountId === input.accountId || a.canonicalAccountId === canonicalId || a.id === `anchor-${canonicalId}`
      );
      const nextAnchor: CashBalanceAnchor = {
        id: prevAnchor?.id || `anchor-${canonicalId}`,
        accountId: input.accountId,
        canonicalAccountId: canonicalId,
        accountType: targetAcc?.accountType,
        date: cutoffDate,
        balanceCents,
        balanceStatus: isKnown ? 'known' : 'unknown',
        scope,
        origin: 'manual_confirmed',
        coverageType: 'cutoff_inclusive',
        includedUntilDate: cutoffDate,
        confirmedAt: nowIso,
        confirmedByUid: uid,
        notes: input.reason,
        revision: (prevAnchor?.revision ?? 0) + 1,
      };
      const nextLinkedAccounts = (prev.linkedAccounts || []).map(acc =>
        acc.id === input.accountId || acc.canonicalAccountId === canonicalId
          ? {
              ...acc,
              balance: isKnown ? balanceCents / 100 : acc.balance,
              verificationStatus: (isKnown ? 'verified' : 'unverified') as 'verified' | 'unverified',
              lastSynced: cutoffDate,
            }
          : acc
      );
      const nextPluggyAccounts = (prev.pluggyAccounts || []).map(acc =>
        acc.id === input.accountId || acc.accountId === input.accountId || acc.canonicalAccountId === canonicalId
          ? {
              ...acc,
              balance: isKnown ? balanceCents / 100 : acc.balance,
              verificationStatus: (isKnown ? 'verified' : 'unverified') as 'verified' | 'unverified',
            }
          : acc
      );
      return {
        ...prev,
        cashBalanceAnchors: [...existing, nextAnchor],
        linkedAccounts: nextLinkedAccounts,
        pluggyAccounts: nextPluggyAccounts,
      };
    });
  };

  const linkCanonicalAccount = (accountId: string, canonicalAccountId: string) => {
    const trimmed = canonicalAccountId.trim();
    if (!trimmed) return;
    setState(prev => ({
      ...prev,
      linkedAccounts: (prev.linkedAccounts || []).map(acc =>
        acc.id === accountId
          ? {
              ...acc,
              canonicalAccountId: trimmed,
              verificationStatus: acc.verificationStatus === 'ambiguous_duplicate' ? 'verified' : acc.verificationStatus,
            }
          : acc
      ),
      pluggyAccounts: (prev.pluggyAccounts || []).map(acc =>
        acc.id === accountId || acc.accountId === accountId
          ? {
              ...acc,
              canonicalAccountId: trimmed,
              verificationStatus: acc.verificationStatus === 'ambiguous_duplicate' ? 'verified' : acc.verificationStatus,
            }
          : acc
      ),
    }));
  };

  const previewWithdrawal = (params: GoalWithdrawalCommandParams): GoalWithdrawalPreviewResult => {
    return previewGoalWithdrawal(stateRef.current, params);
  };

  const executeWithdrawal = (
    params: Omit<GoalWithdrawalCommandParams, 'authoredByUid' | 'scope' | 'reserveFloorR$'>
  ): FinancialCommandResult => {
    return commitCommandTransition((snap) =>
      executeWithdrawalCommand(snap, {
        ...params,
        authoredByUid: getCommandAuthorUid(),
        scope: getCommandScope(),
        reserveFloorR$: autoCalculatedProtectionTarget,
      })
    );
  };

  const reconcileBankTransactionWithOperation = (
    bankTransactionId: string,
    operationId: string,
    options?: Omit<ReconcileWithdrawalStatementParams, 'bankTransactionId' | 'operationId' | 'reconciledByUid'>
  ): FinancialCommandResult => {
    return commitCommandTransition((snap) =>
      reconcileWithdrawalWithStatementCommand(snap, {
        ...options,
        bankTransactionId,
        operationId,
        reconciledByUid: getCommandAuthorUid(),
      })
    );
  };

  const confirmInternalTransferPair = (
    debitTxId: string,
    creditTxId: string,
    note?: string
  ): FinancialCommandResult => {
    return commitCommandTransition((snap) =>
      confirmInternalTransferPairCommand(snap, {
        debitTxId,
        creditTxId,
        authorizedBy: getCommandAuthorUid(),
        note,
      })
    );
  };

  return (
    <FinanceContext.Provider
      value={{
        state: displayedState,
        categories,
        categoriesSpending,
        totalIncome,
        totalSpent,
        totalSpentThisMonth: totalSpent,
        remainingToSpendThisMonth: freeFlowingAmount,
        isOverBudget,
        totalBudget,
        freeFlowingAmount,
        totalSavedInPiggyBanks,
        totalMonthlyPiggyDeposits,
        blownCategories,
        highestBlownCategory,
        unreadNotificationsCount,
        activeInstallments,
        totalActiveInstallmentsAmountMonth,
        nextMonthCommittedInstallmentsAmount,
        installmentCommitmentPercentage,
        installmentLimitPercentage,
        isInstallmentCommitmentHigh,
        toggleInitialHomePhase,
        justFinishedInstallment,
        historicalTrends,
        reconciledBudgetMatrix,
        addExpense,
        updateExpense,
        editExpense,
        deleteExpense,
        addIncome,
        registerIncomeWithReconciliation,
        deleteIncome,
        addInstallment,
        recordInstallmentPayment,
        reverseInstallmentPayment,
        previewAdvanceInstallment,
        markInstallmentPaidStep,
        deleteInstallment,
        dismissCompletedInstallmentNotification,
        addPiggyBank,
        updatePiggyBank,
        archivePiggyBank,
        deletePiggyBank,
        removePiggyBank,
        depositPiggyBank,
        depositToPiggyBank,
        withdrawPiggyBank,
        withdrawFromPiggyBank,
        setCurrentMonth,
        syncBankAccounts,
        triggerBankSync,
        isSyncingBanks,
        markNotificationAsRead,
        markNotificationRead,
        markAllNotificationsRead,
        deleteNotification,
        addNotification,
        updateAlertRule,
        clearAllNotifications,
        autoCalculatedProtectionTarget,
        monthlyFixedExpensesAvg,
        toggleProtectionComplete,
        setProtectionComplete,
        depositToProtection,
        withdrawFromProtection,
        toggleGoalComplete,
        depositToGoal,
        withdrawFromGoal,
        depositToFreedom,
        withdrawFromFreedom,
        updateProtectionBankBalance,
        updateFreedomBankBalance,
        updateGoalBankBalance,
        transferBetweenBlocks,
        recordInitialPosition,
        adjustPatrimonialValuation,
        reverseFinancialOperation,
        verifiableCashSummary,
        setCashBalanceAnchor,
        linkCanonicalAccount,
        previewWithdrawal,
        executeWithdrawal,
        reconcileBankTransactionWithOperation,
        confirmInternalTransferPair,
        updateProfile,
        patchCoupleProfile,
        headerSaveError,
        updateCategoryPercentages,
        updateCategoryFloors,
        categoryLocks: displayedState.categoryLocks || INITIAL_STATE.categoryLocks!,
        monthlyBudgetPlans: state.monthlyBudgetPlans || {},
        activeCompetenceBudgetPlan,
        updateCategoryLocks,
        applyBudgetPlanContract,
        applyBudgetRebalanceProposal,
        appearanceSyncStatus,
        retryAppearanceSync,
        saveCurrentAppearance,
        changeAppearance,
        activeThemePreset: resolvedVisualPrefs.themePreset,
        partnerAColor: resolvedVisualPrefs.partnerAColor,
        partnerBColor: resolvedVisualPrefs.partnerBColor,
        motionPreference: resolvedVisualPrefs.motionPreference,
        setThemePreset,
        setPartnerColors,
        swapPartnerColors,
        setMotionPreference,
        toggleThemeMode,
        setAccentTheme,
        setModeTheme,
        resetToSampleData,
        clearAllData,
        purgeAllHouseholdAndUserData,
        clearExpenses,
        clearInstallments,
        clearPiggyBanks,
        clearIncomes,
        triggerCelebration,
        // Modo Faculdade
        setAppMode,
        updateCollegeData,
        advanceCollegeSemester,
        depositCollegeInvestment,
        migrateCollegeToProfessional,
        partner1ShareSpent,
        partner2ShareSpent,
        jointExpensesTotal,
        partner1SoleExpensesTotal,
        partner2SoleExpensesTotal,
        monthlySpendingTotals,
        getExpenseSplit,
        currentAccent,
        activeModeThemeKey,
        isDarkMode: state.profile.themeMode === 'dark',
        viewLens,
        setViewLens,
        individualCycleSummary,
        viewMode,
        setViewMode,
        displayedIncome,
        displayedExpenses,
        displayedTotalSpent,
        displayedRemaining,
        updateCoupleHub: (updates) => setState(prev => ({ ...prev, ...updates })),
        payFixedBill,
        unpayFixedBill,
        addFixedBill,
        updateFixedBill,
        deleteFixedBill,
        addWishlistItem,
        updateWishlistItem,
        deleteWishlistItem,
        convertWishlistToGoal,
        addDreamSimulation,
        updateDreamSimulation,
        deleteDreamSimulation,
        convertDreamToGoal,
        recordWeeklyCheckIn,
        // Pluggy & Open finance
        pluggyAccounts: state.pluggyAccounts || INITIAL_STATE.pluggyAccounts!,
        keywordRules: state.keywordRules || DEFAULT_KEYWORD_RULES,
        detectedSubscriptions: state.detectedSubscriptions || INITIAL_STATE.detectedSubscriptions!,
        incomeSourceRules: state.incomeSourceRules || INITIAL_STATE.incomeSourceRules!,
        pendingConfirmations: state.pendingConfirmations || [],
        activeLifeTier,
        tierProgress,
        bonusShiftCalculation,
        dynamicIncomeAnalysis,
        declaredProfileIncome,
        isCustomizedPercentages,
        customizedCategoriesMap,
        restoreTierDefaultPercentages,
        applyNewTierDefaults,
        keepCustomPercentagesOnTierChange,
        pendingTierChangePrompt,
        dismissTierChangePrompt,
        // Direcionamento Seletivo de Sobras Orçamentárias & Reforço Temporário 26C
        eligibleReinforcementSources,
        reinforcementSummary,
        previewCategoryReinforcementAction,
        reinforceCategoryFromSource,
        surplusTransfers: state.surplusTransfers || [],
        allocateCategorySurplus,
        reallocateCategoryBudget,
        coverExpenseDeficitWithShift,
        distributeSurplusPercentages,
        dismissMonthSurplusNotification,
        triggerMonthSurplusNotificationManually,
        // Guia Didático de Aportes Manuais & Confirmação Visual
        monthlyDepositGuides: state.monthlyDepositGuides || {},
        completedMonthDeposits: state.completedMonthDeposits || {},
        investmentCeiling,
        getMonthlyDepositGuide,
        updateDepositGuideStrategy,
        approveMonthlyDepositGuide,
        adjustMonthlyDepositItem,
        executeMonthlyDeposit,
        executeMonthlyDepositItem,
        resetMonthlyDeposit,
        pushSettings: state.pushSettings || DEFAULT_PUSH_SETTINGS,
        updatePushSettings,
        confirmPendingIncome,
        dismissPendingIncome,
        addIncomeSourceRule,
        removeIncomeSourceRule,
        updateFiscalProfile,
        simulateNewDepositConfirmation,
        updatePluggyAccount,
        addPluggyAccount,
        removePluggyAccount,
        syncPluggyData,
        importStatement,
        reviewBankTransaction,
        updateKeywordRules,
        addKeywordRule,
        removeKeywordRule,
        autoCategorizeDescription,
        dismissSubscription,
        confirmSubscriptionAsExpense,
        addSubscription,
        removeSubscription,
        // Auth & Couple Fusion
        currentUser,
        userProfile,
        coupleAccount,
        activeInvite,
        isCloudSynced,
        financeSyncStatus,
        syncConflict,
        headerConflicts,
        resolveHeaderConflict,
        signUpWithEmail,
        signInWithEmail,
        signInWithGoogle,
        signInAsGuest,
        previewCoupleInviteCode,
        joinCoupleWithInviteCode,
        generateNewInviteCode,
        unlinkCouple,
        signOutUser,
        // Intelligent Couple Audit & Reconciliation
        detectedDuplicates,
        resolveDuplicateMerge,
        predictiveBurnAlerts,
        // Gestão da Reserva de Emergência & Adiantamento de Parcelas
        emergencyReserveFloorAmount,
        emergencyReserveExcessAmount,
        reallocateReserveExcess,
        advanceInstallmentPayment,
        // Intenções de Gasto Estratégico & Triagem Omnipresente
        strategicIntents: state.strategicIntents || [],
        addStrategicIntent,
        updateStrategicIntent,
        deleteStrategicIntent,
        reconcileExpenseWithIntent,
        updateExpenseTriage,
        // Motor de Insights Preditivos & Inteligência de Abastecimento (Comida)
        foodPacingMetrics,
        aiPredictiveInsights,
        applyAISuggestionAction,
        dismissAISuggestion,
        // Gestão de Plantões Médicos & Previsão de Fluxo de Caixa
        medicalShifts: state.medicalShifts || [],
        medicalShiftPresets: state.medicalShiftPresets || DEFAULT_SHIFT_PRESETS,
        hospitalMappingRules: state.hospitalMappingRules || DEFAULT_HOSPITAL_MAPPING_RULES,
        addMedicalShift,
        updateMedicalShift,
        deleteMedicalShift,
        reconcileShiftWithIncome,
        undoShiftReconciliation,
        markShiftAsReceivedDirectly,
        addShiftPreset,
        deleteShiftPreset,
        addHospitalMappingRule,
        removeHospitalMappingRule,
        householdConfig,
        v23MedicalShifts,
        v23ExistingHashes,
        confirmCsvTriage,
        activeCycleId,
        activeWave,
        v23Preferences,
        budgetCyclesMap,
        activeBudgetCycle: activeWorkspaceEval.cycleRecord,
        v23Transactions,
        v23SharedAllowanceExpenses,
        myAllowanceExpenses,
        myAllowanceWallet: activeWorkspaceEval.waterfall.closingLedgers.walletA.walletRecord,
        v23InstallmentPlans,
        v23Goals,
        v23GoalContributions,
        waterfallResult: activeWorkspaceEval.waterfall,
        shieldMetrics: activeWorkspaceEval.shield,
        investmentRouting: activeWorkspaceEval.investmentRouting,
        bucketBreakdown: activeWorkspaceEval.bucketBreakdown,
        dualLedgerHistory6M,
        partnerCareerProfiles,
        taxVaultLockedTotal,
        taxGuidePayments,
        taxReserveSummary,
        hospitalReliabilityMap,
        overdueShiftsCount,
        resolvePartnerDefaultTaxProfile,
        previewShiftNetCalculation,
        anticipateOrReconcileShift,
        markShiftGlosa,
        markShiftDefaultedAction,
        settleTaxGuide,
        saveHouseholdConfig,
        updateV23Preferences,
        simulateInstallment,
        addCascadeTransaction,
        deleteV23Transaction,
        reclassifyTransactionBucket,
        sendAllowanceBoost,
        sweepAllowanceToGoals,
        toggleAllowanceWave,
        closeCycleAndRouteSurplus,
        createV23Goal,
        updateV23Goal,
        deleteV23Goal,
        contributeToV23Goal,
        updateV23GoalContribution,
        deleteV23GoalContribution,
        updateGoalContribution: updateV23GoalContribution,
        deleteGoalContribution: deleteV23GoalContribution,
        withdrawFromV23Goal,
        v23PillarGoals,
        investmentPolicy,
        shieldRecoveryMode,
        shieldHealth,
        smartMonthlyRouting,
        unifiedPotSummary,
        goalRedemptions,
        pillarTransfers,
        updateInvestmentPolicy,
        activateTemporaryFocus,
        clearTemporaryFocus,
        executeSmartMonthlyRouting,
        updateGoalMarketBalance,
        updateUnifiedPotMarketBalance,
        redeemFromGoal,
        transferBetweenPillars,
        threePotsSummary,
        investmentTimelineETA,
        wealthCompass,
        rollingEssentialCost,
        updatePotMarketBalance,
        previewWithdrawalIOF,
        getWindfallOptions,
        executeWindfallRouting,
        billReserveVault,
        billReserveVaultBalance,
        programmedPurchases,
        programmedPurchaseLockedBalance,
        creditDebitSummary,
        settleBillReserveEntry,
        settleBillReserveGroup,
        createProgrammedPurchase,
        fundProgrammedPurchase,
        completeProgrammedPurchasePix,
        cancelProgrammedPurchase,
        careerCosts,
        allCareerCosts: v23CareerCosts,
        careerCostSummary,
        addCareerCost,
        updateCareerCost,
        deleteCareerCost,
        toggleCareerCostActive,
        requiresBilateralCoSign,
        ruleProposals: allRuleProposals,
        pendingRuleProposals,
        incomingProposalsForMe,
        outgoingProposalsByMe,
        resolvedRuleProposals,
        proposeSharedRuleChange,
        approveRuleProposal,
        rejectRuleProposal,
        cancelRuleProposal,
        layer4SafeToSpend,
        applyLayer4AutoRebalance,
      }}
    >
      {isHydratingCloud ? (
        <main className="min-h-screen flex items-center justify-center p-6 bg-[#1E2024] text-[#F4F5F7]">
          <section className="max-w-md w-full bg-[#26292E] border border-[#383D47] rounded-3xl p-8 text-center space-y-4" role="status" aria-live="polite">
            <div className="flex justify-center">
              <JuntoLogo size="xl" variant="mono-mint" animation="spin-slow" />
            </div>
            <h1 className="text-xl font-bold text-[#F4F5F7]">
              {cloudLoadError ? 'Vamos recuperar sua conexão' : 'Sincronizando finanças do casal...'}
            </h1>
            <p className="text-sm text-[#9CA3AF]">
              {cloudLoadError || 'Carregando os registros desta conta com segurança.'}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              {cloudLoadError && (
                <button
                  type="button"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
                  className="rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer"
                  onClick={() => window.dispatchEvent(new Event('junto-membership-changed'))}
                >
                  Tentar novamente
                </button>
              )}
              <button
                type="button"
                className="rounded-xl border border-[#383D47] bg-[#2F333A] px-4 py-2.5 text-sm font-semibold text-[#F4F5F7] cursor-pointer"
                onClick={() => void signOutUser()}
              >
                Sair
              </button>
            </div>
          </section>
        </main>
      ) : children}
    </FinanceContext.Provider>
  );
};

export const useFinance = (): FinanceContextType => {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
};
