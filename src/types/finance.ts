// =============================================================================
// CONTRATOS CANÔNICOS v2.3 / v2.4 (ESPELHO 1:1 DE firebase-blueprint.json)
// =============================================================================

export interface GoalAllocationRule {
  goalId: string;
  weight: number;
  fixedAmount?: number;
}

// D.1 — Calculadora Líquida Médica 2026 & Recebíveis
export type MedicalTaxRegime =
  | 'scholarship_exempt'
  | 'bolsa_isenta'
  | 'pf_rpa'
  | 'pf_clt'
  | 'cooperative'
  | 'pj_simples_anexo3'
  | 'pj_simples_anexo_iii'
  | 'pj_simples_anexo5'
  | 'pj_simples_anexo_v'
  | 'pj_lucro_presumido';

export interface MemberTaxProfile {
  regime: MedicalTaxRegime;
  hasFixedIss?: boolean;
  issRate?: number;
  customIssRate?: number;
  coopAdminFeeRate?: number;
  customEffectiveRate?: number;
  annualSimplesRevenue12m?: number;
  externalInssPaidMonthly?: number;
  otherMonthlyCltGross?: number;
  dependentsCount?: number;
  monthlyExpectedDividend?: number;
  monthlyFixedAccountingCost?: number;
  dependsOnFatorR?: boolean;
}

export interface ShiftTaxBreakdown {
  grossAmount: number;
  inssAmount: number;
  irrfAmount: number;
  issAmount: number;
  simplesOrPresumidoAmount?: number;
  adminFeeAmount?: number;
  pjTaxesAmount?: number;
  intermediaryFeeAmount?: number;
  totalDeductions?: number;
  netAmount: number;
  retainedAtSource?: boolean;
  taxVaultProvision?: number;
  regimeApplied?: MedicalTaxRegime;
  regime?: MedicalTaxRegime;
  effectiveTaxRate?: number;
}

export interface HospitalConfig {
  id: string;
  name: string;
  defaultTaxRegime?: MedicalTaxRegime;
  intermediaryFeeRate?: number;
  paymentGraceDays?: number;
  defaultDelayDays?: number;
}

export type TaxGuideType = 'das_pj' | 'darf_irpf' | 'inss_iss' | 'outro';

export interface TaxGuidePaymentRecord {
  id?: string;
  guideType: TaxGuideType;
  competenceCycleId: string; // YYYY_MM
  amount: number;
  paidAt: string; // YYYY-MM-DD
  paidByUid: string;
  notes?: string | null;
  createdAt: string;
}

export interface TaxReserveSummary {
  taxReserveBalance: number;
  totalProvisioned: number;
  totalSettled: number;
  provisionedByType: Record<TaxGuideType, number>;
  settledByType: Record<TaxGuideType, number>;
  pendingByType: Record<TaxGuideType, number>;
  retainedAtSourceByType: {
    inss: number;
    irrf: number;
    iss: number;
    adminFee: number;
  };
  totalRetainedAtSource: number;
}

// D.2 — Cartões & Competência de Fatura
export interface CreditCardConfig {
  id: string;
  name: string;
  issuer?: string;
  closingDay: number;
  dueDay: number;
  ownerUid?: string;
  last4?: string;
  limitAmount?: number;
}

// D.3 — Engenharia de Custos da Carreira Médica
export type CareerCostCadence = 'monthly' | 'annual' | 'one_time';

export type CareerCostCategory =
  | 'conselho_crm'
  | 'seguro_rc'
  | 'contabilidade_pj'
  | 'sociedade_medica'
  | 'educacao_congresso'
  | 'residencia_prova'
  | 'equipamento'
  | 'outro';

export interface MedicalCareerCostItem {
  id?: string;
  ownerUid: string;
  title: string;
  category: CareerCostCategory;
  cadence: CareerCostCadence;
  amount: number;
  monthlyEquivalent: number;
  dueMonth?: string | null;
  renewalDate?: string | null;
  isDeductible?: boolean;
  notes?: string | null;
  sharedWithCouple?: boolean;
  active: boolean;
}

// D.3 / D.4 — Ritmo Diário "Safe-to-Spend" & Auto-Balanceamento da Camada 4
export interface CycleDayProgress {
  cycleId: string;
  cycleStartDay: number;
  cycleStartDate: string;
  cycleEndDateExclusive: string;
  currentDateISO: string;
  totalDaysInCycle: number;
  elapsedDays: number;
  daysRemaining: number;
  elapsedRatio: number;
  cycleState: 'future' | 'active' | 'past';
}

export interface EnvelopePaceStatus {
  bucket: TransactionBucket;
  label?: string;
  allocatedBudget: number;
  spentToDate: number;
  directSpent?: number;
  credit1xReserved?: number;
  remainingBudget: number;
  daysRemaining: number;
  dailySafeBudget: number;
  idealSpentToDate: number;
  paceDelta: number;
  utilizationPct?: number;
  status: 'on_track' | 'caution' | 'over_pace';
}

export interface Layer4RebalanceTransfer {
  fromBucket: 'buffer' | 'groceries' | 'routine';
  toBucket: 'groceries' | 'routine';
  amount: number;
}

export interface WaterfallAutoReallocationSummary {
  cycleId: string;
  fromBuckets: Array<{ bucket: TransactionBucket; amount: number }>;
  transfers?: Layer4RebalanceTransfer[];
  coveredOverspendBucket?: TransactionBucket;
  hasOverspend: boolean;
  totalOverspend: number;
  totalReallocated: number;
  coveredByBuffer: number;
  coveredBySibling: number;
  coveredBySurplus: number;
  remainingUncovered: number;
  impactOnClosingSurplus: number;
  canApplyRebalance: boolean;
  suggestedBudgets: {
    groceriesBudget: number;
    routineBudget: number;
    unexpectedBufferLimit: number;
  };
}

export interface Layer4SafeToSpendResult {
  cycleId: string;
  scope: 'couple' | 'individual';
  dayProgress: CycleDayProgress;
  layer4CapAmount: number;
  rawConfiguredTotal: number;
  isCappedByLayer4: boolean;
  totalAllocatedBudget: number;
  totalSpentToDate: number;
  credit1xReservedTotal: number;
  totalRemainingBudget: number;
  totalDailySafeSpend: number;
  totalIdealSpentToDate: number;
  totalPaceDelta: number;
  overallStatus: 'on_track' | 'caution' | 'over_pace';
  envelopes: {
    groceries: EnvelopePaceStatus;
    routine: EnvelopePaceStatus;
    buffer: EnvelopePaceStatus;
  };
  reallocation: WaterfallAutoReallocationSummary;
}

// D.5 — Perfis de Carreira & Co-Assinatura
export type CareerStage = MedicalCareerStage;

export type ScholarshipType =
  | 'fies'
  | 'prouni'
  | 'bolsa_parcial'
  | 'bolsa_integral'
  | 'auxilio_residencia'
  | 'nenhuma';

export interface ScholarshipGrant {
  type: ScholarshipType;
  coveragePercent?: number;
  monthlyStipend?: number;
  monthlyDebtService?: number;
  graceMonthsRemaining?: number;
}

export interface PartnerCareerProfile {
  uid: string;
  stage: CareerStage;
  institution?: string | null;
  specialty?: string | null;
  expectedMonthlyIncome?: number;
  taxProfile?: MemberTaxProfile;
  scholarship?: ScholarshipGrant | null;
  crmNumber?: string | null;
  crmState?: string | null;
  updatedAt?: string;
}

export type SharedRuleProposalStatus = 'pending' | 'approved' | 'rejected';

export interface SharedRuleProposal {
  id?: string;
  proposedByUid: string;
  targetRuleKey: string;
  summary: string;
  proposedValue: Record<string, unknown>;
  previousValue?: Record<string, unknown> | null;
  status: SharedRuleProposalStatus;
  resolvedByUid?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
}

// D.6 — Custódia Bancária Sem Rateio Proporcional
export interface PartnerCustodySnapshot {
  uid: string;
  bankLabel?: string;
  liquidCash: number;
  receivableShifts: number;
  expectedContributionShare: number;
  updatedAt: string;
}

export interface EqualizationTransfer {
  id: string;
  fromUid: string;
  toUid: string;
  amount: number;
  date: string;
  cycleId: string;
  note?: string | null;
  createdAt: string;
}

export interface HouseholdConfig {
  id?: string;
  ownerUid?: string;
  activeInviteCode?: string | null;
  memberUids: string[];
  memberTaxIds: string[];
  cycleStartDay: number;
  mandatoryGoalRate: number;
  housingCapRate: number;
  otherFixedCapRate?: number; // Camada 2 (10% — Demais Fixos Recorrentes + Carreira 1/12 + Assinaturas)
  installmentFixedCapRate?: number; // Camada 3 (20% FIXO — Parcelas Dedicadas do Cartão)
  routineCapRate?: number; // Camada 4 (15% — Compra do Mês, Rotina & Crédito 1x via Cofre de Fatura)
  allowancesCapRate?: number; // Camada 5 (15% — Mesadas Livres do Casal)
  structureCapRate: number; // Soma operacional das Camadas 1–4 (75% na Cascata de 6 Camadas; 60% legado)
  installmentCapMin: number;
  installmentCapMax: number;
  installmentCapTarget: number;
  allowanceFloor: number;
  allowanceCap: number;
  shieldFloorMonths: number;
  shieldTargetMonths: number;
  monthlyNetYieldRate?: number;
  defaultShiftTaxRate: number;
  goalAllocationRules: GoalAllocationRule[];
  creditCards?: CreditCardConfig[];
  hospitals?: HospitalConfig[];
  partnerCareerProfiles?: Record<string, PartnerCareerProfile>;
  equalizationTransfers?: EqualizationTransfer[];
  investmentPolicy?: InvestmentAllocationPolicy;
  shieldRecoveryMode?: boolean;
}

export interface BoostTransfer {
  fromUid: string;
  toUid: string;
  amount: number;
  createdAt: string;
}

export type SurplusRouting = 'carry_over' | 'goals';

export interface BudgetCycle {
  newNetIncome: number;
  previousMonthCarryOver: number;
  totalAvailableCash: number;
  mandatoryGoalAmount: number;
  housingTotal: number;
  essentialFixedTotal: number;
  cancelableFixedTotal: number;
  installmentsTotal: number;
  groceriesBudget: number;
  routineBudget: number;
  unexpectedBufferLimit: number;
  unexpectedBufferSpent: number;
  unlockedAllowanceA: number;
  unlockedAllowanceB: number;
  boostTransfers: BoostTransfer[];
  closingSurplus: number;
  surplusRouting: SurplusRouting;
}

export type TransactionBucket =
  | 'housing'
  | 'fixed_essential'
  | 'fixed_cancelable'
  | 'groceries'
  | 'routine'
  | 'buffer';

export interface PartnerSplitRatio {
  partner1Pct: number;
  partner2Pct: number;
}

export interface HouseholdTransaction {
  id?: string;
  title: string;
  bucket: TransactionBucket;
  amount: number;
  date: string;
  paidByUid: string;
  cycleId: string;
  importHash?: string | null;
  cardId?: string | null;
  purchaseDate?: string | null;
  billingCycleId?: string | null;
  dueDate?: string | null;
  archetype?: ExpenseArchetype;
  isRecurringSubscription?: boolean;
  billReserveId?: string | null;
  splitRatio?: PartnerSplitRatio | null;
  cashPriceForArbitrage?: number | null;
}

export interface SharedAllowanceExpense {
  id?: string;
  title: string;
  category: string;
  totalAmount: number;
  splitPerPartner: number;
  paidByUid: string;
  date: string;
  cycleId: string;
  importHash?: string | null;
}

export interface InstallmentPlan {
  id?: string;
  title: string;
  installmentAmount: number;
  currentInstallment: number;
  totalInstallments: number;
  startCycleId: string;
  endCycleId: string;
  importHash?: string | null;
  cardId?: string | null;
  purchaseDate?: string | null;
  billingCycleId?: string | null;
  dueDate?: string | null;
  archetype?: ExpenseArchetype;
  eventDate?: string | null;
  isInternationalEvent?: boolean;
  cashPriceForArbitrage?: number | null;
  isRecurringSubscription?: boolean;
  splitRatio?: PartnerSplitRatio | null;
}

export type MedicalShiftStatusV2 =
  | 'scheduled'
  | 'pending_payment'
  | 'overdue'
  | 'disputed'
  | 'defaulted'
  | 'paid';

export type ShiftStatus = MedicalShiftStatusV2;

export interface MedicalShiftRecord {
  id?: string;
  doctorUid: string;
  hospitalId?: string | null;
  institution: string;
  shiftDate: string;
  hours: number;
  grossAmount: number;
  netAmount: number;
  status: MedicalShiftStatusV2;
  expectedPayDate: string;
  paidAt?: string | null;
  taxBreakdown?: ShiftTaxBreakdown | null;
  paidAmount?: number | null;
  disputedAmount?: number | null;
  disputeReason?: string | null;
  overdueDays?: number | null;
  defaultedAt?: string | null;
  anticipatedAt?: string | null;
  originalExpectedPayDate?: string | null;
}

export type GoalPillar = 'shield' | 'dreams' | 'wealth';

export type ShieldPhase =
  | 'emergency_floor_building'
  | 'shield_building'
  | 'shield_complete_wealth_focus'
  | 'phase_a_building_floor'
  | 'phase_b_growing_to_tank'
  | 'phase_c_full_tank'
  | 'emergency_recovery'
  | 'cost_expansion_rebalance'
  | 'temporary_focus';

export type DreamDistributionMode = 'sequential_priority' | 'weighted';

export type YieldRoutingStrategy = 'accelerate_dreams' | 'shield_first' | 'proportional';

export type InvestmentPotMode =
  | 'three_real_pots'
  | 'unified_daily_liquidity'
  | 'multi_vehicle';

export type DreamLiquidityLayer = 'short_term_d0' | 'medium_term_fixed';

export interface WealthAssetClassTarget {
  assetClass: string;
  targetPct: number;
  currentPct: number;
}

export type InvestmentPolicyMode =
  | 'auto_shield_phases'
  | 'temporary_focus'
  | 'emergency_recovery';

export interface PillarRatioTriple {
  shield: number;
  dreams: number;
  wealth: number;
}

export interface PhaseRatiosConfig {
  phaseA: PillarRatioTriple;
  phaseB: PillarRatioTriple;
  phaseC: PillarRatioTriple;
}

export interface InvestmentAllocationPolicy {
  mode: InvestmentPolicyMode;
  temporaryFocusGoalId?: string | null;
  temporaryFocusRatio?: number | null;
  temporaryFocusReason?: string | null;
  autoDisableFocusOnCompletion?: boolean | null;
  dreamDistributionMode: DreamDistributionMode;
  yieldRoutingStrategy?: YieldRoutingStrategy;
  potMode?: InvestmentPotMode;
  potInstitutionLabel?: string | null;
  phaseRatios?: PhaseRatiosConfig | null;
  customRatios?: {
    shield: number;
    dreams: number;
    wealth: number;
  } | null;
  costExpansionSplit?: {
    shield: number;
    dreams: number;
    wealth: number;
  } | null;
  expectedAnnualNetYieldPct?: {
    shield: number;
    dreams: number;
    wealth: number;
  } | null;
  wealthCpfSplitTarget?: {
    partnerAPct: number;
    partnerBPct: number;
  } | null;
  wealthAssetClasses?: WealthAssetClassTarget[] | null;
  updatedAt: string;
}

export interface UnifiedInvestmentPotSummary {
  totalMarketBalance: number;
  totalPrincipalContributed: number;
  totalYieldEarned: number;
  shieldSliceBalance: number;
  dreamsSliceBalance: number;
  wealthSliceBalance: number;
  activeYieldBeneficiaryLabel: string;
  lastMarkToMarketAt?: string | null;
}

export interface PotMetricsSummary {
  potType: GoalPillar;
  title: string;
  recommendedInstrument: string;
  marketBalance: number;
  principalContributed: number;
  yieldEarned: number;
  yieldSharePct: number;
  lastMarkToMarketAt: string | null;
  goalIds: string[];
  dreamsFreeForQueueBalance?: number;
  programmedPurchaseLockedBalance?: number;
}

export interface ThreePotsSummary {
  shieldPot: PotMetricsSummary;
  dreamsPot: PotMetricsSummary;
  wealthPot: PotMetricsSummary;
  totalPortfolio: {
    marketBalance: number;
    principalContributed: number;
    yieldEarned: number;
    yieldSharePct: number;
    activeYieldAcceleratorTargetLabel: string;
  };
  postTankSurplusFatAvailable: number;
  postTankMonthlyYieldSurplus: number;
}

export interface TimelineEtaMilestone {
  targetAmount: number;
  monthsRemaining: number | null;
  estimatedDateISO: string | null;
  isAlreadyReached: boolean;
}

export interface DreamTimelineEtaItem {
  goalId: string;
  title: string;
  targetAmount: number;
  ipcaAdjustedTargetAmount: number;
  currentAmount: number;
  monthsRemaining: number | null;
  estimatedDateISO: string | null;
  monthsRemainingWithoutAccelerator: number | null;
  acceleratedMonthsSaved: number;
  isAlreadyReached: boolean;
  dreamLiquidityLayer: DreamLiquidityLayer;
}

export interface InvestmentTimelineETA {
  monthlyInvestableUsed: number;
  annualNetYieldPctUsed: {
    shield: number;
    dreams: number;
    wealth: number;
  };
  floor4mEta: TimelineEtaMilestone;
  fullTank10mEta: TimelineEtaMilestone;
  dreamsEta: DreamTimelineEtaItem[];
  wealthFreedomEta?: TimelineEtaMilestone | null;
}

export interface IOFWithdrawalGuardResult {
  requestedAmount: number;
  iofFreeAvailableNow: number;
  amountSubjectToIof: number;
  estimatedIofRatePct: number;
  estimatedIofFee: number;
  nextIofFreeDateISO: string | null;
  daysUntilNextIofFree: number;
  hasIofWarning: boolean;
}

export interface WindfallRoutingOption {
  optionId: 'triphasic_pilot' | 'boost_dream_1' | 'wealth_compounding';
  title: string;
  description: string;
  windfallAmount: number;
  allocations: Array<{
    goalId: string;
    title: string;
    pillar: GoalPillar;
    amount: number;
  }>;
  projected30yWealthValue: number;
  monthsSavedOnTopDream: number;
  newShieldCoverageMonths: number;
}

export interface WealthCpfRebalanceCompass {
  totalWealthBalance: number;
  partnerAUid: string;
  partnerBUid: string;
  partnerAName: string;
  partnerBName: string;
  partnerACurrentBalance: number;
  partnerBCurrentBalance: number;
  partnerACurrentPct: number;
  partnerBCurrentPct: number;
  targetPartnerAPct: number;
  targetPartnerBPct: number;
  recommendedNextDepositPartnerUid: string;
  recommendedNextDepositPartnerName: string;
  imbalanceAmount: number;
  assetClassDrift: Array<{
    assetClass: string;
    targetPct: number;
    currentPct: number;
    deltaPct: number;
    action: 'buy_next' | 'hold' | 'balanced';
  }>;
  recommendedNextAssetClass: string | null;
}

export interface Goal {
  id?: string;
  title: string;
  pillar: GoalPillar;
  targetAmount: number;
  currentAmount: number;
  deadline?: string | null;
  autoAllocateWeight: number;
  isSystemVault?: boolean;
  totalPrincipalContributed?: number;
  totalYieldEarned?: number;
  priorityOrder?: number;
  lastMarkToMarketAt?: string | null;
  dreamLiquidityLayer?: DreamLiquidityLayer | null;
  adjustForIpca?: boolean;
  annualIpcaRatePct?: number | null;
  custodyByPartner?: Record<string, number> | null;
}

export type GoalContributionSource =
  | 'mandatory_10_percent'
  | 'cycle_surplus'
  | 'partner_allowance_sweep'
  | 'programmed_purchase_free_cash';

export interface GoalContribution {
  id?: string;
  goalId: string;
  amount: number;
  source: GoalContributionSource;
  contributorUid?: string | null;
  programmedPurchaseId?: string | null;
  date: string;
  cycleId: string;
  note?: string | null;
}

export type GoalRedemptionDestination =
  | 'cash_emergency'
  | 'dream_purchase'
  | 'wealth_redemption';

export interface GoalRedemption {
  id?: string;
  goalId: string;
  pillar: GoalPillar;
  amount: number;
  reason: string;
  destination: GoalRedemptionDestination;
  isEmergencyFloorBreach: boolean;
  opportunityCost30y?: number | null;
  redeemedByUid: string;
  date: string;
  cycleId: string;
  createdAt: string;
}

export interface InternalPillarTransfer {
  id?: string;
  fromGoalId: string;
  toGoalId: string;
  fromPillar: GoalPillar;
  toPillar: GoalPillar;
  amount: number;
  reason?: string | null;
  transferredByUid: string;
  date: string;
  cycleId: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email?: string;
  displayName?: string;
  householdId?: string;
}

export interface AllowanceWallet {
  rolloverFromPrevious: number;
  monthlyAllocation: number;
  boostsNet: number;
  soloSpent: number;
  jointAllowanceShareSpent: number;
  sweptToSharedGoals: number;
  closingBalance: number;
}

export interface AllowanceInstallmentInfo {
  currentInstallment: number;
  totalInstallments: number;
  installmentAmount: number;
  planId?: string;
}

export interface AllowanceExpense {
  id?: string;
  title: string;
  amount: number;
  installmentInfo?: AllowanceInstallmentInfo | null;
  date: string;
  cycleId: string;
  importHash?: string | null;
}

export type ViewLens = 'couple' | 'individual';

export interface IndividualCycleSummary {
  myPaidIncomeTotal: number;
  myReceivableShiftsTotal: number;
  myShiftHoursTotal: number;
  myShiftCount: number;
  myReceivableShiftCount: number;
  myAllowanceBalance: number;
  myAllowanceAllocation: number;
  myCommonContributionShare: number;
}

// =============================================================================
// TIPOS DE TRANSIÇÃO LEGADOS (Etapa 2/4: migração progressiva de motores e UI)
// =============================================================================

// TODO(Etapa 2/4): Substituir CategoryKey legado por TransactionBucket / categorias v2.3
export type CategoryKey =
  | 'moradia'
  | 'comida'
  | 'lazer'
  | 'protecao'
  | 'profissional'
  | 'transporte'
  | string;

// TODO(Etapa 2/4): Substituir PaidBy legado por paidByUid sem efeito de dívida
export type PaidBy = 'partner1' | 'partner2' | 'both' | 'casal' | 'couple';

export type DomainScope = 'casal' | 'partner1' | 'partner2';

export type AccentTheme = 'emerald' | 'sapphire' | 'violet' | 'rose' | 'amber' | 'slate';

export type ScreenId =
  | 'home'
  | 'calendar'
  | 'categories'
  | 'transactions'
  | 'installments'
  | 'goals'
  | 'trends'
  | 'settings'
  | 'projections'
  | 'shifts'
  | 'couple_hub';

export interface CategoryInfo {
  key: CategoryKey | string;
  name: string;
  emoji: string;
  description: string;
  percentage?: number; // e.g. 40% of income
  budget?: number; // calculated in R$
  colorHex: string;
  bgLight: string;
  borderHex: string;
  isLegacy?: boolean;
}

export type ExpenseNature = 'fixa' | 'fixo' | 'variavel' | 'eventual';
export type ExpensePriority = 'essencial' | 'necessario' | 'importante' | 'dispensavel' | 'desejo';
export type PolicyMacroGroup = 'fixos' | 'variaveis' | 'investimentos' | 'pendente';
export type ClassificationOrigin = 'manual_confirmed' | 'authorized_rule' | 'origin_link' | 'auto_suggestion';
export type TemporalScope = 'this_occurrence' | 'future_occurrences' | 'selected_history';

export type SplitLineType = 'item' | 'freight' | 'discount' | 'fee';

export interface TransactionSplit {
  id: string; // unique split ID
  amount: number; // in R$
  amountCents: number; // integer cents (Math.round(amount * 100))
  category: CategoryKey;
  subcategory?: string;
  nature?: ExpenseNature;
  priority?: ExpensePriority;
  policyMacroGroup?: PolicyMacroGroup;
  classificationOrigin?: ClassificationOrigin;
  notes?: string;
  fundingSource?: FundingSourceType;
  fundingGoalId?: string;
  label?: string; // e.g. "Higiene", "Saúde", "Limpeza", "Frete", "Desconto"
  description?: string;
  lineType?: SplitLineType;
  percentage?: number; // e.g. 50
  targetDate?: string; // YYYY-MM-DD or YYYY-MM for planned/postponable
  isPostponable?: boolean;
  assignedTo?: 'couple' | 'partner1' | 'partner2' | 'casal' | string;
}

export interface ExpenseItem {
  foodPillar?: FoodPillarType;
  id: string;
  description: string;
  store?: string; // Nome do estabelecimento comercial (ex: "Supermercado Pão de Açúcar", "Drogaria São Paulo")
  amount: number;
  amountCents?: number;
  category: CategoryKey;
  subcategory?: string; // e.g. "delivery", "eletrodomesticos", "supermercado", "restaurante", "aluguel", etc.
  date: string; // YYYY-MM-DD
  paidBy: PaidBy;
  bankName?: string;
  installmentId?: string;
  installmentIndex?: number;
  installmentTotal?: number;
  notes?: string;
  // 25B: Classificação separada de natureza, prioridade e grupo da política
  nature?: ExpenseNature;
  priority?: ExpensePriority;
  policyMacroGroup?: PolicyMacroGroup;
  classificationOrigin?: ClassificationOrigin;
  classificationReason?: string;
  ruleVersion?: string;
  temporalScope?: TemporalScope;
  needsBasedOverride?: boolean;
  splits?: TransactionSplit[];
  splitParentId?: string;
  isSplitParent?: boolean;
  // Triagem Omnipresente & Alocação Proativa de Fonte
  fundingSource?: FundingSourceType;
  fundingGoalId?: string;
  fundingGoalName?: string;
  strategicIntentId?: string;
  isExcludedFromMonthlyBudget?: boolean;
  exclusionReason?: 'manual' | 'asset_funding' | 'goal_direct';
  triageDone?: boolean;
  reconciledWithIntent?: boolean;
  paymentMethod?: 'pix' | 'debit' | 'credit' | 'cash';
  assignedTo?: 'couple' | 'partner1' | 'partner2' | 'casal';
  linkedBillId?: string;
  billCompetenceMonth?: string; // YYYY-MM
  // 29A: Vínculo canônico com comando/operação e autoria por UID
  operationId?: string;
  authoredByUid?: string;
  // v2.4 (D.2): Competência de fatura de cartão
  cardId?: string;
  purchaseDate?: string;
  billingCycleId?: string;
  dueDate?: string;
  // v2.5 (Protocolo Y v4): Arquétipo, Cofre de Fatura e rateio
  archetype?: ExpenseArchetype;
  eventDate?: string;
  isInternationalEvent?: boolean;
  cashPriceForArbitrage?: number;
  isRecurringSubscription?: boolean;
  billReserveId?: string;
  splitRatio?: PartnerSplitRatio;
}

export type FundingSourceType =
  | 'month_budget'        // Orçamento do Mês (rotina diária da casa)
  | 'piggy_bank'          // Caixinha / Cofrinho de Objetivo
  | 'reserve_excess'      // Excesso da Reserva de Emergência (> piso de 3 meses)
  | 'personal_allowance'; // Mesada Individual

export interface StrategicSpendingIntent {
  id: string;
  title: string;
  estimatedAmount: number;
  category: CategoryKey;
  targetSource: FundingSourceType;
  targetGoalId?: string;
  targetGoalName?: string;
  targetPartner?: 'partner1' | 'partner2';
  assignedTo: 'couple' | 'partner1' | 'partner2';
  paymentMethod: 'pix' | 'debit' | 'credit' | 'cash';
  status: 'pending' | 'matched' | 'executed';
  matchedExpenseId?: string;
  notes?: string;
  createdAt: string;
}

export type IncomeSourceClassification =
  | 'pf_net'
  | 'pj_gross'
  | 'internal_transfer'
  | 'reimbursement'
  | 'refund'
  | 'reembolso'
  | 'loan'
  | 'emprestimo'
  | 'principal_redemption'
  | 'resgate_principal'
  | 'passive_reinvested'
  | 'renda_passiva_reinvestida'
  | 'forecast';

export interface IncomeItem {
  id: string;
  description: string;
  amount: number;
  date: string; // YYYY-MM-DD
  recipient: PaidBy;
  type: 'salario' | 'bonus' | 'extra' | 'restituicao' | 'outro' | 'fixed';
  status?: 'received' | 'pending' | 'projected' | 'internal_transfer';
  classification?: IncomeSourceClassification;
  taxRatePercent?: number;
  monthlyAccountingCost?: number;
  linkedShiftId?: string;
  // 15: Previsão de recebimento e controle de realização
  expectedDate?: string;
  expectedAmount?: number;
  realizedDifference?: number;
  isForecast?: boolean;
}

export type InstallmentOccurrenceStatus =
  | 'previsto'
  | 'pago'
  | 'antecipado'
  | 'vencido'
  | 'estornado';

export interface InstallmentOccurrenceRecord {
  occurrenceId: string; // purchaseId:installmentNumber:competenceMonth e.g. "inst-1:1:2026-12"
  purchaseId: string;
  installmentNumber: number; // 1 to count
  competenceMonth: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD
  amountCents: number; // Centavos inteiros exatos
  amountR$: number; // amountCents / 100
  status: InstallmentOccurrenceStatus;
  paidAt?: string; // ISO date/timestamp
  paymentOperationId?: string; // ID da transação/operação de baixa (idempotência)
  discountCents?: number; // Desconto em centavos concedido na antecipação
  effectivePaidCents?: number; // Valor efetivamente desembolsado
  fundingSource?: AdvanceInstallmentFundingSource;
  notes?: string;
}

export interface InstallmentPurchase {
  id: string;
  title?: string;
  category: CategoryKey;
  type?: 'card_consumption' | 'financing'; // Financiamento Estrutural (PF) vs Parcelas de Consumo (Cartão)
  totalAmount: number;
  installmentsCount?: number;
  installmentAmount?: number;
  startMonth?: string; // YYYY-MM
  paidInstallmentsCount: number;
  active: boolean;
  paidBy: PaidBy;
  completedNotified?: boolean;
  bankName?: string; // e.g. "Nubank Ultravioleta", "Itaú Personalité", "BTG Pactual"
  dueDay?: number; // Day of the month of the card invoice (e.g., 5, 10, 15, 20)
  store?: string; // e.g. "Tok&Stok", "Fast Shop", "Apple Store"
  notes?: string;
  // 25B & 26A: Natureza, prioridade e obrigações da parcela
  nature?: ExpenseNature;
  priority?: ExpensePriority;
  policyMacroGroup?: PolicyMacroGroup;
  originalPurpose?: string;
  // 08 & 17: Ciclo de vida, ocorrências e cadastro único de parcelamento
  purchaseDate?: string; // Data da compra (YYYY-MM-DD)
  totalCashAmount?: number; // Total à vista se houver juros informados
  requestId?: string; // Idempotência da intenção de criação
  occurrenceRecords?: Record<string, InstallmentOccurrenceRecord>;
  unattributedLegacyCredits?: number;
  description?: string;
  occurrences?: any[];
  installmentValue?: number;
  totalInstallments?: number;
  currentInstallment?: number;
  firstPaymentDate?: string;
  fundingSource?: FundingSourceType;
  fundingGoalId?: string;
  isExcludedFromMonthlyBudget?: boolean;
  // v2.5 (Protocolo Y v4): Arquétipo, evento datado, arbitragem e rateio
  archetype?: ExpenseArchetype;
  eventDate?: string;
  isInternationalEvent?: boolean;
  cashPriceForArbitrage?: number;
  isRecurringSubscription?: boolean;
  splitRatio?: PartnerSplitRatio;
}

export interface AdvanceInstallmentFundingSource {
  fromProtectionExcess?: number;
  fromGoalId?: string;
  fromGoalAmount?: number;
  fromMonthSurplus?: number;
  fromCategorySurplus?: {
    category: CategoryKey;
    amount: number;
  };
}

export interface AdvanceInstallmentPayload {
  installmentId: string;
  installmentsToAdvance: number;
  totalAdvanceAmount: number;
  discountAmount?: number; // Desconto institucional negociado/oferecido
  funding: AdvanceInstallmentFundingSource;
  specificOccurrenceIds?: string[]; // IDs de ocorrências concretas a antecipar
  note?: string;
}

export interface SavingsPiggyBank {
  id: string;
  name: string;
  emoji: string;
  imageUrl?: string; // Custom uploaded image / photo by user
  purpose: string;
  currentAmount: number;
  targetAmount: number;
  monthlyDeposit: number;
  targetMonths?: number;
  deadlineDate?: string;
  totalInvested?: number;
  yieldAccumulated?: number;
  completed?: boolean;
  isFireEligible?: boolean;
  category?: CategoryKey;
  // 27: Controle seguro de ciclo de vida e arquivamento
  archived?: boolean;
  isDeleted?: boolean;
  // 26A: Detalhamento explícito de destino, fatias e vínculo de ativo
  accumulatedCents?: number;
  committedCents?: number;
  utilizedCents?: number;
  availableCents?: number; // accumulated - committed - utilized
  liberatedReservedCents?: number; // 26B: Saldo liberado/resgatado ainda reservado ao propósito antes de gasto/reforço
  uncoveredDivergenceCents?: number; // 26B: Divergência registrada quando ocorrência bancária superou planejamento
  linkedBankAccountId?: string; // Vínculo de custódia real para evitar dupla contagem de patrimônio
  // 29A: Revisão monotônica e última operação confirmada
  revision?: number;
  lastOperationId?: string;
}

export interface FiscalProfile {
  crmNumber?: string;
  crmState?: string; // e.g. "SP", "RJ", "MG"
  workType?: 'cpf' | 'cnpj' | 'misto';
  regime?: 'pj_simples' | 'pj_presumido' | 'pf_autonomo' | 'clt' | 'cooperativa';
  dependents?: number;
  cltGrossSalary?: number;
  cpfTaxNumber?: string;
  cnpjNumber?: string;
  cnpjCompanyName?: string;
  cnpjTaxRate?: number; // e.g. 6 (for 6%)
  accountingMonthlyCost?: number; // e.g. 350
}

export interface IncomeSourceRule {
  id: string;
  sourceName: string; // e.g. "Hospital Israelita Albert Einstein", "Unimed"
  sourceTaxNumber?: string; // CNPJ / CPF
  classification: IncomeSourceClassification;
  customTaxRate?: number;
  partner?: 'partner1' | 'partner2' | 'both';
  createdAt: string;
}

export interface PendingIncomeConfirmation {
  id: string;
  amount: number;
  sourceName: string;
  sourceTaxNumber?: string;
  date: string;
  bankAccountId?: string;
  recipient: 'partner1' | 'partner2' | 'both';
  suggestedClassification?: IncomeSourceClassification;
}

export type LifeTierKey = 'decolagem' | 'tracao' | 'voo_alto' | 'orbita';

export interface LifeTierInfo {
  key: LifeTierKey;
  name: string;
  shortName: string;
  emblem: string;
  minIncome: number;
  maxIncome: number;
  message: string;
  tagline: string;
  colors: {
    primary: string;
    secondary: string;
    lightBg: string;
    darkBg: string;
    border: string;
    glow: string;
    text: string;
    gradientFrom: string;
    gradientTo: string;
  };
  percentages: Record<CategoryKey, number> & { investimentos: number };
  floors: {
    moradiaPct?: number;
    transportePct?: number;
    comidaPct?: number;
    protecaoR$?: number;
    investimentosMinPct?: number;
  };
  reserveDistributionPct?: number; // e.g. 77% in Tração
  inflectionNote: string;
}

export type MedicalCareerStage = 'graduacao' | 'internato' | 'preparacao_residencia' | 'residencia' | 'atuacao';
export interface MedicalCareerProfile {
  stage: MedicalCareerStage;
  graduationDate?: string;
  residencyStartDate?: string;
  expectedMonthlyIncome?: number;
  transitionMonthlyExpense?: number;
}

export interface CoupleProfile {
  partner1Career?: MedicalCareerProfile;
  partner2Career?: MedicalCareerProfile;
  partner1Name: string;
  partner1Specialty?: string; // e.g. "Dermatologia" or "Clínico Geral"
  partner2Name: string;
  partner2Specialty?: string; // e.g. "Cardiologia" or "Clínico Geral"
  city: string; // e.g. "São Paulo - SP"
  partner1Income: number;
  partner2Income: number;
  partner1Fiscal?: FiscalProfile;
  partner2Fiscal?: FiscalProfile;
  emergencyReserveMonthsTarget: number;
  expectedYieldAnnual: number; // percentage above inflation, e.g. 6.5
  streakMonths: number;
  themeMode: 'light' | 'dark';
  accentTheme: AccentTheme;
  coupleTheme?: AccentTheme; // Theme color for Couple View
  partner1Theme?: AccentTheme; // Theme color for Partner 1 View
  partner2Theme?: AccentTheme; // Theme color for Partner 2 View
  themePreset?: 'junto-default' | 'junto-inverted' | 'neo-gothic-stealth' | 'clinical-cyan' | 'midnight-amethyst';
  partnerAColor?: string;
  partnerBColor?: string;
  motionPreference?: 'full' | 'subtle' | 'static';
  isInitialHomePhase?: boolean; // If true, 20% limit for initial home setup instead of standard 10%
  investmentsPercentage?: number; // default 20%
}

export interface PluggyBankConnection {
  id: string;
  itemId: string;
  accountId: string;
  name: string; // e.g. "Nubank Ultravioleta", "Itaú Personalité"
  bankName: string; // "Nubank", "Itaú", "BTG Pactual", "Inter", "Bradesco", "Santander"
  accountType: 'corrente' | 'cartao' | 'poupanca' | 'investimento';
  type: 'individual' | 'conjunta';
  owner: 'partner1' | 'partner2' | 'both';
  taxNumber: string; // CPF (e.g. "123.456.789-00")
  balance: number;
  lastSynced: string;
  consentExpiresAt: string; // 12-month Open Finance regulatory expiration
  status: 'connected' | 'syncing' | 'needs_reauth' | 'error';
  appOwner: 'partner1' | 'partner2'; // which Pluggy application provided the data
  // 26B: Identidade canônica de conta/ativo, carência e status de verificação
  canonicalAccountId?: string;
  mirroredFromAccountId?: string;
  lockupUntil?: string; // YYYY-MM-DD (CDB/ativo em carência ou bloqueio)
  settlementDate?: string; // YYYY-MM-DD (liquidação D+N)
  verificationStatus?: 'verified' | 'unverified' | 'ambiguous_duplicate';
}


export interface CategoryKeywordRule {
  id: string;
  keyword: string; // uppercase keyword, e.g. "UBER", "NETFLIX", "IFOOD"
  category: CategoryKey;
  subcategory?: string;
  // 25B: Regras explícitas de natureza, prioridade e versão da regra
  nature?: ExpenseNature;
  priority?: ExpensePriority;
  policyMacroGroup?: PolicyMacroGroup;
  ruleVersion?: string;
  isAuthorizedRule?: boolean;
  temporalScope?: TemporalScope;
}

export interface DetectedSubscription {
  id: string;
  merchant: string;
  amount: number;
  category: CategoryKey;
  frequency: 'mensal';
  lastDate: string;
  dueDay?: number;
  payer?: PaidBy;
  status: 'active' | 'detected_pending' | 'dismissed';
  accountId?: string;
  notes?: string;
}

export interface LinkedBankAccount {
  id: string;
  bankName: string;
  accountType: 'corrente' | 'cartao' | 'investimento' | 'poupanca';
  accountNumber: string;
  holder: PaidBy;
  balance: number;
  lastSynced: string;
  status: 'connected' | 'syncing' | 'error';
  colorHex: string;
  logo: string;
  // 26B: Deduplicação canônica, carência e verificação explícita
  canonicalAccountId?: string;
  mirroredFromAccountId?: string;
  lockupUntil?: string; // YYYY-MM-DD
  settlementDate?: string; // YYYY-MM-DD
  verificationStatus?: 'verified' | 'unverified' | 'ambiguous_duplicate';
  revision?: number;
  lastOperationId?: string;
}

export interface CashBalanceAnchor {
  id: string;
  accountId: string;
  canonicalAccountId?: string;
  accountType?: 'corrente' | 'poupanca' | 'investimento' | 'cartao';
  date: string; // YYYY-MM-DD
  balanceCents: number;
  balanceStatus: 'known' | 'unknown';
  scope: DomainScope | string;
  origin: 'manual_confirmed' | 'statement_closing';
  coverageType: 'cutoff_inclusive' | 'operations_list';
  includedUntilDate?: string; // YYYY-MM-DD
  includedOperationIds?: string[];
  confirmedAt: string;
  confirmedByUid: string;
  notes?: string;
  revision?: number;
}

export interface CashAccountVerificationItem {
  canonicalAccountId: string;
  sourceAccountIds: string[];
  bankName: string;
  accountType: 'corrente' | 'poupanca' | 'investimento' | 'cartao';
  holder: PaidBy;
  status: 'known' | 'unknown' | 'excluded_credit' | 'excluded_locked' | 'ambiguous_duplicate';
  includedInLiquidCash: boolean;
  baseBalanceCents: number | null;
  postAnchorDeltaCents: number;
  effectiveLiquidCents: number | null;
  inTransitCents: number;
  lockedCents: number;
  anchorId?: string;
  anchorDate?: string;
  exclusionReason?: string;
}

export interface VerifiableCashSummary {
  scope: DomainScope;
  status: 'known' | 'partial' | 'unknown';
  isReliableGlobalCash: boolean;
  verifiedLiquidCashCents: number | null;
  verifiedLiquidCashR$: number | null;
  knownAccountsCashCents: number;
  inTransitRedemptionCents: number;
  lockedAssetCents: number;
  liberatedPurposeCents: number;
  unverifiedReasons: string[];
  duplicateAccountAlerts: Array<{
    accountIds: string[];
    bankName: string;
    owner: PaidBy;
    reason: string;
  }>;
  accounts: CashAccountVerificationItem[];
  referenceDate: string;
}

export interface SpendingAlertRule {
  id: string;
  title: string;
  type: 'amount_threshold' | 'category_limit' | 'parcel_limit';
  thresholdAmount?: number;
  categoryKey?: CategoryKey;
  enabled: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'alert' | 'success' | 'info';
  isRead: boolean;
  category?: CategoryKey;
  amount?: number;
}

export interface SurplusTransferRecord {
  id: string;
  sourceCategory: CategoryKey | 'all_surplus';
  targetType: 'protection' | 'goal' | 'freedom' | 'category' | 'shift_offset' | 'leisure';
  targetGoalId?: string;
  targetGoalName: string;
  amount: number;
  date: string;
  monthKey: string;
  note?: string;
}

export interface MonthlyDepositItem {
  id: string;
  block: 'protection' | 'goals' | 'freedom';
  title: string;
  instruction: string;
  destinationLabel: string;
  baseAmount: number;
  surplusAmount: number;
  totalAmount: number;
  targetGoalId?: string;
  targetGoalEmoji?: string;
  executedAt?: string;
  executedOperationId?: string;
  executedAmount?: number;
  executedByUid?: string;
}

export interface MonthlyDepositGuide {
  monthKey: string;
  items: MonthlyDepositItem[];
  totalPlanned: number;
  status: 'pending_approval' | 'approved' | 'completed';
  approvedAt?: string;
  completedAt?: string;
  suggestedCeiling?: number;
  programmedBase?: number;
  eligibleSurplus?: number;
  shieldedEssential?: number;
  focusStrategy?: '100_percent_reserve' | 'split_freedom';
  redirectedBlock2Surplus?: number;
  revision?: number;
  lastOperationId?: string;
}

export interface MonthDepositCompletionRecord {
  monthKey: string;
  completedAt: string;
  totalDeposited: number;
  items: MonthlyDepositItem[];
  operationId?: string;
  executedByUid?: string;
  plannedAmount?: number;
  extraAmount?: number;
}

export interface MonthTrendRecord {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Mai", "Jun"
  spending: Record<CategoryKey, number>;
  total: number;
  budget: number;
}

export type AppMode = 'casal' | 'faculdade';

export type CollegeCategoryKey =
  | 'casa_transporte'
  | 'alimentacao_rua'
  | 'lazer_social'
  | 'faculdade'
  | 'investimentos';

export interface CollegeCategoryInfo {
  key: CollegeCategoryKey;
  name: string;
  emoji: string;
  description: string;
  percentage: number; // e.g. 25%
  budget: number; // e.g. R$ 150
  floorR$: number; // Minimum floor in R$
  colorHex: string;
  bgLight: string;
  borderHex: string;
}

export interface CollegeModeData {
  active: boolean;
  courseName: string; // e.g. "Medicina", "Engenharia", "Direito"
  currentSemester: number; // e.g. 5
  totalSemesters: number; // e.g. 12
  monthlyStipend: number; // e.g. 600
  totalInvestedInCollege: number; // R$ invested so far
  studentName?: string;
  migrationCompleted?: boolean;
}

export interface BankImportedTransaction {
  id: string;
  itemId: string;
  accountId: string;
  bankName?: string;
  amount: number;
  date: string;
  description: string;
  direction: 'credit' | 'debit';
  owner: PaidBy;
  status: 'pending' | 'expense' | 'income' | 'internal_transfer' | 'reconciled';
  category?: CategoryKey;
  subcategory?: string;
  matchedRule?: string;
  fitid?: string;
  // 25B: Classificação e divisões (splits)
  nature?: ExpenseNature;
  priority?: ExpensePriority;
  policyMacroGroup?: PolicyMacroGroup;
  classificationOrigin?: ClassificationOrigin;
  classificationReason?: string;
  ruleVersion?: string;
  splits?: TransactionSplit[];
  // 26B: Conciliação explícita com operação patrimonial e pareamento interno
  canonicalAccountId?: string;
  reconciledOperationId?: string;
  pairedTransferTransactionId?: string;
  reconciliationCandidateIds?: string[];
  statementBalanceCents?: number;
  statementBalanceDate?: string;
}

export type DestinationKey = CategoryKey | 'investimentos';

export type FinanceSyncStatus =
  | 'local'
  | 'loading'
  | 'saving'
  | 'saved'
  | 'partial'
  | 'error'
  | 'conflict';

export type MacroGroupKey = 'fixos' | 'variaveis' | 'investimentos';

export interface MacroGroupAllocation {
  percentage: number;
  amountR$: number;
}

export interface BudgetPlanPolicyMeta {
  policyId: string; // e.g. 'policy-60-30-10' or 'custom-user-policy'
  policyName: string; // e.g. 'Política Flexível 60/30/10'
  policyVersion: string; // e.g. '1.0'
  validFrom: string; // YYYY-MM
  validTo?: string; // YYYY-MM
  authoredByUid?: string;
  incomeSourceMode: 'planned_net' | 'economic_realized' | 'hybrid';
  // 25B: Modo estrito (proporções) vs modo alternativo por necessidades
  policyMode?: 'strict_proportions' | 'needs_based';
  policyExplanation?: string;
}

export interface CategoryMatrixEntryCents {
  fixedCents: number;
  variableCents: number;
  unclassifiedCents?: number;
  totalCents: number;
}

export type CeilingState = 'explicit_positive' | 'explicit_zero' | 'absent';

export interface FixedBillRegistryConflict {
  billId: string;
  reason: string;
}

export interface PartnerScopedPlanCeiling {
  plannedNetIncome: number;
  fixedCeilingR$?: number;
  variableCeilingR$?: number;
  investTargetR$?: number;
  categoryAmountsR$?: Partial<Record<DestinationKey, number>>;
}

export interface BudgetPlanContract {
  id?: string;
  competence: string; // YYYY-MM
  plannedNetIncome: number;
  version: string;
  schemaVersion?: string; // '2.0'
  planRevision?: number; // Incremental revision counter per competence (1, 2, 3...)
  policyMeta?: BudgetPlanPolicyMeta;
  macroGroups?: Record<MacroGroupKey, MacroGroupAllocation>;
  categoryGroupMapping?: Record<CategoryKey, 'fixos' | 'variaveis'>;
  categoryPercentages: Record<DestinationKey, number>;
  categoryAmountsR$: Record<DestinationKey, number>;
  // 28C: Matriz Categoria x Fixos/Variáveis em centavos inteiros e margem não atribuída
  categoryMatrixCents?: Record<CategoryKey, CategoryMatrixEntryCents>;
  additionalDestinationsCents?: Record<string, { label: string; amountCents: number }>;
  unassignedVariableMarginCents?: number;
  unassignedVariableMarginR$?: number;
  categoryLocks: Record<DestinationKey, boolean>;
  categoryFloorsR$: Record<DestinationKey, number>;
  categoryPriorities: Record<DestinationKey, 'P1' | 'P2' | 'P3'>;
  commitmentsR$: Record<DestinationKey, number>;
  actualSpentR$: Record<DestinationKey, number>;
  requiredMarginR$: Record<DestinationKey, number>;
  referencePreset: Record<DestinationKey, number>;
  status: 'feasible' | 'infeasible';
  explanation: string;
  conflicts: string[];
  approvedAt?: string;
  approvedBy?: string;
  approvedByUid?: string;
  approvedByDisplayName?: string;
  baseSnapshotSignature?: string;
  applyToFutureMonths?: boolean;
  appliedFutureMonths?: string[];
  skippedApprovedMonths?: string[];
  partnerCeilings?: Partial<Record<'partner1' | 'partner2', PartnerScopedPlanCeiling>>;
}

// 28C & 29B: Tipos para as Duas Visões Reconciliadas do Orçamento (Categorias vs Estrutura)
export interface ReinforcementProvenanceRef {
  operationId: string;
  sourceType: NonNullable<FinancialOperationRecord['sourceRef']>['type'];
  sourceId: string;
  sourceName: string;
  sourceOperationId?: string;
  competence: string;
  category: CategoryKey;
  amountCents: number;
  amountR$: number;
  date: string;
  state: FinancialOperationState;
  isReconciled: boolean;
  evidenceType: 'bank_reconciled' | 'manual_declared' | 'virtual_earmark' | 'legacy_adjustment';
  notes?: string;
  reconciliationRef?: string;
  bankTransactionId?: string;
}

export interface CategoryReinforcementSummary {
  competence: string;
  scope: DomainScope;
  reinforcementCents: Record<CategoryKey, number>;
  reallocInCents: Record<CategoryKey, number>;
  reallocOutCents: Record<CategoryKey, number>;
  netReallocCents: Record<CategoryKey, number>;
  sourcesByCategory: Record<CategoryKey, ReinforcementProvenanceRef[]>;
  allSources: ReinforcementProvenanceRef[];
  totalReinforcementCents: number;
  totalNetReallocCents: number;
}

export interface ReconciledStructureBlock {
  key: 'fixos' | 'variaveis';
  title: string;
  plannedBudget: number; // R$ (base habitual aprovada pela política)
  basePlannedBudget?: number; // R$ (meta habitual explícita)
  reinforcementAmount?: number; // R$ (soma de reforços temporários ativos no bloco)
  reallocationNetAmount?: number; // R$ (realocações recebidas - enviadas no bloco)
  effectiveBudget?: number; // R$ (base + reforços + realocações líquidas)
  realizedLiquid: number; // R$ (fatias pagas)
  pendingCommitments: number; // R$ (obrigações/parcelas pendentes)
  projectedTotal: number; // realized + pending
  signedMargin: number; // effectiveBudget - projectedTotal
  unallocatedVariableMargin?: number; // R$ (apenas em variáveis)
  isOverCeiling: boolean;
  overAmount: number; // R$
  percentageUsed: number;
  hasExplicitCeiling?: boolean;
  ceilingState?: CeilingState;
  denominatorLabel?: string;
}

export interface ReconciledInvestmentBlock {
  targetAmount: number; // R$ (ex: 10% da renda elegível alocada)
  actualDeposited: number; // R$ (aportes realizados no mês)
  remainingTarget: number; // R$ (diferença pendente de aporte)
  isGoalMet: boolean;
  percentageMet: number;
}

export interface ReconciledCategoryRow {
  key: CategoryKey;
  name: string;
  emoji: string;
  plannedBudget: number; // R$ (envelope efetivo = base + reforços + realocações líquidas)
  basePlannedBudget?: number; // R$ (meta habitual intocada)
  basePercentage?: number; // % habitual da categoria
  reinforcementAmount?: number; // R$ (reforços temporários confirmados nesta competência)
  reallocationNetAmount?: number; // R$ (realocações recebidas - enviadas nesta competência)
  effectiveBudget?: number; // R$ (= plannedBudget quando há reforço/realocação)
  hasTemporaryReinforcement?: boolean;
  reinforcementSources?: ReinforcementProvenanceRef[];
  verifiableCashStatus?: 'known' | 'partial' | 'unknown';
  fixedSpent: number; // R$ (fatias de natureza fixa)
  variableSpent: number; // R$ (fatias de natureza variável)
  unclassifiedSpent?: number; // R$ (fatias sem natureza confiável — pendente de classificação)
  realizedLiquid: number; // R$ (fixedSpent + variableSpent + unclassifiedSpent)
  pendingCommitments: number; // R$ (obrigações pendentes da categoria)
  projectedTotal: number; // R$ (realized + pending)
  signedMargin: number; // R$ (effectiveBudget - projectedTotal)
  isOverCeiling: boolean;
  overAmount: number; // R$
  percentageUsed: number;
  hasExplicitCeiling?: boolean;
  ceilingState?: CeilingState;
}

export interface ReconciledBudgetMatrixResult {
  competence: string;
  scope: DomainScope;
  plannedNetIncome: number; // R$ (base alocada no plano)
  receivedEligibleNetIncome: number; // R$ (renda alocada recebida no caixa)
  policyRatios: { fixedPct: number; varPct: number; investPct: number };
  hasExplicitCeiling?: boolean;
  ceilingState?: CeilingState;
  verifiableCashStatus?: 'known' | 'partial' | 'unknown';
  
  // Visão por Estrutura (Fixos vs Variáveis vs Aportes)
  structureBlocks: {
    fixos: ReconciledStructureBlock;
    variaveis: ReconciledStructureBlock;
    investimentos: ReconciledInvestmentBlock;
  };

  // Visão por Categorias
  categories: ReconciledCategoryRow[];

  // Totais Reconciliados Globais
  totalBasePlannedBudget?: number; // R$ (meta habitual total de Fixos + Variáveis)
  totalReinforcementAmount?: number; // R$ (total de reforços temporários na competência)
  totalEffectiveBudget?: number; // R$ (orçamento efetivo unificado na competência)
  totalPlannedBudget: number; // R$
  totalRealizedLiquid: number; // R$
  totalPendingCommitments: number; // R$
  totalProjectedConsumption: number; // R$
  totalSignedMargin: number; // R$

  // 26C: Provas e origens de reforço na competência
  reinforcementsByCategory?: Record<CategoryKey, number>;
  allReinforcementSources?: ReinforcementProvenanceRef[];

  // 29B: Parcela sem natureza confiável (pendente de classificação, preservada no total sem inventar variável)
  unclassifiedSpent?: number; // R$
  unclassifiedCents?: number;
  pendingClassificationCount?: number;
  pendingClassificationSliceIds?: string[];
  registryConflicts?: FixedBillRegistryConflict[];
  
  // Consumo Extraordinário de Caixinha/Reserva (Path B - C43)
  goalDirectConsumption: number; // R$
  
  // Saída Efetiva de Caixa (Pix / Débito / Dinheiro à vista)
  cashOutflowSpent: number; // R$

  // Matriz em centavos para o contrato v2.0
  categoryMatrixCents: Record<CategoryKey, CategoryMatrixEntryCents>;
  unassignedVariableMarginCents: number;
}

export interface AppState {
  bankImportedTransactions?: BankImportedTransaction[];
  shiftIncomeAllocations?: ShiftIncomeAllocation[];
  profile: CoupleProfile;
  appMode?: AppMode;
  collegeModeData?: CollegeModeData;
  categoryPercentages: Record<CategoryKey, number>;
  categoryFloors?: Record<string, number>; // Minimum floor values in R$ (or % for investimentos)
  categoryLocks?: Record<string, boolean>; // Locks for categories + investimentos
  monthlyBudgetPlans?: Record<string, BudgetPlanContract>;
  isCustomizedPercentages?: boolean;
  lastAcknowledgedTierKey?: LifeTierKey;
  lastWeeklyCheckInAt?: string; // YYYY-MM-DD
  expenses: ExpenseItem[];
  incomes: IncomeItem[];
  installments: InstallmentPurchase[];
  piggyBanks: SavingsPiggyBank[];
  currentMonth: string; // YYYY-MM (e.g. "2026-10")
  linkedAccounts: LinkedBankAccount[];
  alertRules: SpendingAlertRule[];
  notifications: AppNotification[];
  // Open Finance & Meu Pluggy
  pluggyAccounts?: PluggyBankConnection[];
  keywordRules?: CategoryKeywordRule[];
  detectedSubscriptions?: DetectedSubscription[];
  incomeSourceRules?: IncomeSourceRule[];
  pendingConfirmations?: PendingIncomeConfirmation[];
  // Block 1 — Proteção
  protectionCurrentAmount: number;
  protectionTotalInvested: number;
  protectionYieldAccumulated: number;
  isProtectionComplete: boolean;
  // Block 3 — Liberdade
  freedomTotalInvested: number;
  freedomYieldAccumulated: number;
  surplusTransfers?: SurplusTransferRecord[];
  dismissedSurplusMonths?: string[];
  monthlyDepositGuides?: Record<string, MonthlyDepositGuide>;
  completedMonthDeposits?: Record<string, MonthDepositCompletionRecord>;
  appliedAIInsights?: Record<string, 'use_reward' | 'send_to_goal' | 'keep_buffer'>;
  temporaryBudgetAdjustments?: Record<string, { category: CategoryKey; amount: number; expiresAt: string }>;
  // Intenções de Gasto Estratégico (Alocação Proativa de Reserva/Caixinhas)
  strategicIntents?: StrategicSpendingIntent[];
  // Notificações Push & Alertas Estratégicos
  pushSettings?: PushNotificationSettings;
  // Gestão de Plantões Médicos & Escalas
  medicalShifts?: MedicalShift[];
  medicalShiftPresets?: MedicalShiftPreset[];
  hospitalMappingRules?: HospitalIncomeMappingRule[];
  // Hub do Casal
  coupleGoals?: CoupleGoal[];
  coupleWishlist?: CoupleWishlistItem[];
  coupleFixedBills?: FixedBillAlert[];
  fixedBillAlerts?: FixedBillAlert[];
  dreamSimulations?: DreamSimulation[];
  // 26A: Registro durável de operações financeiras (comandos atômicos com idempotência e conciliação)
  financialOperations?: FinancialOperationRecord[];
  // 26B: Âncoras manuais de saldo em conta para caixa verificável sem dupla contagem
  cashBalanceAnchors?: CashBalanceAnchor[];
  // v2.4: Custos de carreira médica, propostas de regra co-assinadas e configs D.1/D.2/D.5/D.6
  careerCosts?: MedicalCareerCostItem[];
  ruleProposals?: SharedRuleProposal[];
  creditCards?: CreditCardConfig[];
  hospitals?: HospitalConfig[];
  partnerCareerProfiles?: Record<string, PartnerCareerProfile>;
  equalizationTransfers?: EqualizationTransfer[];
  // v2.5 (Protocolo Y v4): Cofre de Fatura (Crédito 1x) e Envelopes de Compra Programada (Pote 2A)
  billReserveVault?: BillReserveVaultEntry[];
  programmedPurchases?: ProgrammedPurchaseEnvelope[];
}

export type FinancialOperationType =
  | 'CATEGORY_REINFORCEMENT' // Reforço temporário de envelope da categoria
  | 'CATEGORY_REALLOCATION'  // Realocação entre categorias na mesma competência (vasos comunicantes)
  | 'GOAL_DIRECT_PURCHASE'   // Compra direta financiada por caixinha/meta (fora do teto da categoria)
  | 'GOAL_DEPOSIT'           // Aporte na caixinha/meta ou bloco
  | 'GOAL_WITHDRAWAL'        // Resgate da caixinha/meta ou bloco
  | 'GOAL_TRANSFER'          // Transferência entre metas (Meta A -> Meta B)
  | 'BLOCK_TRANSFER'         // Transferência entre blocos/ativos (Proteção / Objetivos / Liberdade)
  | 'INITIAL_POSITION'       // Posição inicial / saldo de abertura sem inflar renda ou aporte do mês
  | 'VALUATION_ADJUSTMENT'   // Ajuste de avaliação / rendimento (inclusive negativo) sem fluxo de caixa
  | 'MONTHLY_GUIDE_ITEM'     // Execução individual de item da guia de aporte mensal
  | 'MONTHLY_GUIDE_EXECUTION'// Execução da guia de aporte mensal (itens pendentes)
  | 'EXPENSE_RECORD'         // Registro de despesa
  | 'INCOME_RECORD';         // Registro de receita

export type FinancialOperationState =
  | 'planned'
  | 'pending_settlement'
  | 'processing'
  | 'occurred_manual'
  | 'reconciled'
  | 'reverted'
  | 'effective'
  | 'efetivado'
  | 'pendente'
  | 'estornado'
  | 'realizado';

export type FinancialCommandStatus = 'success' | 'conflict' | 'failure';

export type FinancialCommandReasonCode =
  | 'EXECUTED'
  | 'IDEMPOTENT_REPLAY'
  | 'CONFLICT_PAYLOAD_MISMATCH'
  | 'CONFLICT_REVISION'
  | 'CONFLICT_ALREADY_REVERTED'
  | 'CONFLICT_ALREADY_MATCHED'
  | 'INVALID_AMOUNT'
  | 'DIVERGENT_AMOUNTS'
  | 'INVALID_REFS'
  | 'INVALID_SCOPE'
  | 'INVALID_AUTH'
  | 'INVALID_DATE'
  | 'INVALID_RECONCILIATION'
  | 'GOAL_NOT_FOUND'
  | 'GOAL_ARCHIVED'
  | 'INSUFFICIENT_FUNDS'
  | 'OPERATION_NOT_FOUND'
  | 'REVERSAL_DEPENDENCY_ERROR'
  | 'CONFIRMATION_REQUIRED'
  | 'EXPENSE_NOT_FOUND'
  | 'INTENT_NOT_FOUND';

export interface FinancialOperationRecord {
  id: string; // operationId estável
  type: FinancialOperationType;
  amountCents: number; // Centavos inteiros preservados (unidade autoritativa, > 0)
  amountR$?: number; // Valor equivalente derivado em Reais (apenas apresentação/compatibilidade)
  authorizedBy: string; // uid ou role 'partner1' | 'partner2' | 'both'
  authoredByUid?: string; // UID autenticado de autoria
  sourceRef?: {
    type: 'account' | 'piggy_bank' | 'income' | 'reserve' | 'external' | 'protection' | 'freedom' | 'guide' | 'category';
    id: string;
    name?: string;
  };
  targetRef?: {
    type: 'account' | 'category' | 'piggy_bank' | 'expense' | 'external' | 'protection' | 'reserve' | 'freedom' | 'guide';
    id: string;
    name?: string;
  };
  competence?: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  occurredAt?: string; // Data/hora real da ocorrência
  confirmedAt?: string; // Timestamp da confirmação do comando
  revision?: number;
  expectedRevision?: number;
  state: FinancialOperationState;
  reconciliationRef?: string;
  reversalOf?: string;
  revertedBy?: string;
  reversedAt?: string;
  expenseId?: string;
  intentId?: string;
  commandFingerprint?: string;
  fundingSlice?: {
    path: 'budget_reinforcement' | 'direct_goal_purchase';
    allocatedCents: number;
  };
  valuationDirection?: 'gain' | 'loss';
  signedDeltaCents?: number;
  costBasisCents?: number;
  realizedGainCents?: number;
  postCostBasisCents?: number;
  postValuationCents?: number;
  guideMonthKey?: string;
  guideItemId?: string;
  isExtraAporte?: boolean;
  surplusTransferId?: string;
  completedGoalContributionConfirmed?: boolean;
  // 26B: Canais de resgate/liberação, liquidação bruto x líquido, partições e divergência real
  withdrawalChannel?: 'virtual_reallocation' | 'asset_redemption';
  settlementStatus?: 'planned' | 'pending_settlement' | 'occurred_manual' | 'reconciled' | 'divergent';
  settlementDate?: string;
  destinationAccountId?: string;
  grossAmountCents?: number;
  netAmountCents?: number;
  differenceToReviewCents?: number;
  principalCents?: number;
  interestCents?: number;
  taxCents?: number;
  feeCents?: number;
  partitions?: Array<{
    id: string;
    targetType: 'category_reinforcement' | 'direct_purchase' | 'cash_free' | 'other_goal';
    targetId?: string;
    targetLabel?: string;
    amountCents: number;
    consumedCents?: number;
  }>;
  sourceOperationId?: string;
  bankTransactionId?: string;
  overrideInsufficientPlanning?: boolean;
  planningDivergenceCents?: number;
  reconciledAt?: string;
  reconciledByUid?: string;
  createdAt?: string;
  notes?: string;
  currency?: string;
  scope?: DomainScope | string;
}

export type WithdrawalPurposePartition = NonNullable<FinancialOperationRecord['partitions']>[number];

export interface FinancialCommandTouchedEntities {
  financialOperations?: string[];
  piggyBanks?: string[];
  coupleGoals?: string[];
  linkedAccounts?: string[];
  bankImportedTransactions?: string[];
  cashBalanceAnchors?: string[];
  expenses?: string[];
  strategicIntents?: string[];
  dreamSimulations?: string[];
  coupleWishlist?: string[];
  coupleFixedBills?: string[];
  protectionUpdated?: boolean;
  freedomUpdated?: boolean;
  guideUpdated?: boolean;
  surplusTransfersUpdated?: boolean;
  guideMonthKey?: string;
}

export interface FinancialCommandResult {
  status: FinancialCommandStatus;
  reasonCode: FinancialCommandReasonCode;
  message: string;
  state: AppState;
  operation?: FinancialOperationRecord;
  operations?: FinancialOperationRecord[];
  expense?: ExpenseItem;
  idempotentReplay?: boolean;
  touchedEntities?: FinancialCommandTouchedEntities;
}

export type ShiftSector =
  | 'porta'
  | 'vermelha'
  | 'uti'
  | 'enfermaria'
  | 'sobreaviso'
  | 'evento'
  | 'outro';

export type ShiftContractType =
  | 'clt'
  | 'pj_privado'
  | 'pj_oss'
  | 'evento'
  | 'outro';

export type ShiftPaymentStatus = 'pending' | 'overdue' | 'received';

export interface ShiftIncomeAllocation {
  id: string; // one ledger per real deposit, prevents concurrent over-allocation
  allocations: Record<string, number>; // shift ID -> amount, in integer cents
}

export interface MedicalShift {
  executionStatus?: 'scheduled' | 'performed' | 'cancelled' | 'replaced';
  id: string;
  partner: 'partner1' | 'partner2';
  title: string;
  hospitalName: string;
  sector: ShiftSector;
  contractType: ShiftContractType;
  dateWorked: string; // YYYY-MM-DD
  durationHours: number; // 6, 12, 24, etc.
  grossAmount: number;
  netAmount?: number;
  estimatedPayDate: string; // YYYY-MM-DD
  actualPayDate?: string;
  status: ShiftPaymentStatus;
  notes?: string;
  linkedIncomeId?: string; // Vínculo com a transação bancária real do Open Finance
  linkedIncomeDescription?: string;
  // Agenda planning (10)
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  commuteMinutes?: number; // Deslocamento estimado em minutos
  timePrecision?: 'exact' | 'date_only'; // Precisão temporal
  // Balanços e conciliação
  reconciledAmount?: number;
  pendingAmount?: number;
  overallocatedAmount?: number;
  // v2.4 (D.1): Detalhamento fiscal e ciclo de recebíveis
  v2Status?: MedicalShiftStatusV2;
  hospitalId?: string | null;
  taxRegime?: MedicalTaxRegime;
  taxProfileOverride?: MemberTaxProfile;
  taxBreakdown?: ShiftTaxBreakdown;
  paidAmount?: number;
  disputedAmount?: number;
  disputeReason?: string;
  overdueDays?: number;
  defaultedAt?: string;
  anticipatedAt?: string;
  originalExpectedPayDate?: string;
}

export interface MedicalShiftPreset {
  id: string;
  name: string;
  hospitalName: string;
  sector: ShiftSector;
  contractType: ShiftContractType;
  defaultDurationHours: number;
  defaultGrossAmount: number;
  typicalPayDelayDays: number;
}

export interface HospitalIncomeMappingRule {
  id: string;
  hospitalName: string;
  keywordPattern: string; // ex: "VIVA RIO", "D'OR", "RIOSAUDE"
  typicalAmount?: number;
  partner?: 'partner1' | 'partner2' | 'both';
  createdAt: string;
}

export interface ShiftPacingRecommendation {
  monthKey: string;
  monthLabel: string;
  projectedAmount: number;
  fixedExpensesAmount: number;
  averageIncomeTarget: number;
  averageShiftValue: number;
  isDryMonth: boolean; // se projectedAmount < fixedExpensesAmount
  shiftsToCoverFixed: number; // Nível 1: Pagar Contas
  shiftsToMaintainLifestyle: number; // Nível 2: Manter Estilo
  shiftsToAccelerateGains: number; // Nível 3: Acelerar +20%
}

export interface PushNotificationSettings {
  enabled: boolean;
  permissionStatus: 'default' | 'granted' | 'denied';
  statementReminderEnabled?: boolean;
  lastStatementReminderAt?: string;
  dailyTriageEnabled: boolean; // 18:00
  lunchReminderEnabled?: boolean; // 13:00 almoço
  lastLunchReminderAt?: string;
  weeklySummaryEnabled: boolean; // Domingos 18:00
  monthlySummaryEnabled: boolean; // Último dia do mês 19:00
  categoryAlertsEnabled: boolean; // Tetos de 80% e 100%
  goalCelebrationsEnabled: boolean; // Metas atingidas
  testNotificationSentAt?: string;
  lastDailyTriageNotifiedAt?: string;
  lastWeeklySummaryNotifiedAt?: string;
  lastMonthlySummaryNotifiedAt?: string;
  notifiedCategoryThresholds?: Record<string, '80' | '100'>;
}

export interface UserAuthProfile {
  uid: string;
  email: string;
  displayName: string;
  coupleId: string;
  householdId?: string;
  partnerRole: 'partner1' | 'partner2';
}

export interface CoupleAccountData {
  id: string;
  inviteCode: string;
  partner1Name: string;
  partner2Name: string;
  partner1Uid?: string;
  partner2Uid?: string;
  partner1Income: number;
  partner2Income: number;
  createdAt: string;
}

export type V23CascadeDestination =
  | 'house_routine'
  | 'solo_allowance'
  | 'shared_allowance'
  | 'internal';

export interface V23WorkspacePreferences {
  wave2Day: number;
  defaultGroceriesBudget: number;
  defaultRoutineBudget: number;
  defaultBufferLimit: number;
  favoriteHospitals: string[];
  allowanceWaveOverrideByCycle: Record<string, 1 | 2>;
  themePreset?: 'junto-default' | 'junto-inverted' | 'neo-gothic-stealth' | 'clinical-cyan' | 'midnight-amethyst';
  partnerAColor?: string;
  partnerBColor?: string;
  motionPreference?: 'full' | 'subtle' | 'static';
}

export interface V23DualLedgerHistoryPoint {
  cycleId: string;
  monthKey: string;
  label: string;
  newNetIncome: number;
  actualStructureTotal: number;
  structureCapAmount: number;
  savingsBelowCap: number;
  commonSurplus: number;
  personalAllowanceSurplus: number;
}

// ==========================================
// MOTOR DE INSIGHTS PREDITIVOS & INTELIGÊNCIA DE ABASTECIMENTO (COMIDA)
// ==========================================
export type FoodPillarType = 'estrutural' | 'rotina' | 'conveniencia';

export interface FoodPillarSummary {
  pillar: FoodPillarType;
  title: string;
  emoji: string;
  description: string;
  spent: number;
  percentageOfFoodSpent: number;
  itemCount: number;
}

export interface FoodWeeklyPacingBlock {
  weekNumber: 1 | 2 | 3 | 4;
  label: string; // e.g. "Semana 1 (Dias 1 a 7)"
  dayRange: string; // "1-7", "8-14", "15-21", "22-fim"
  allocatedBudget: number; // quota per week from saldo operacional líquido
  spent: number;
  remaining: number;
  status: 'safe' | 'warning' | 'over' | 'future';
  isCurrentWeek: boolean;
}

export interface FoodPacingMetrics {
  totalFoodBudget: number;
  totalFoodSpent: number;
  structuralSpent: number; // Abastecimento da casa (grandes compras de mercado/açougue/limpeza)
  routineSpent: number; // Alimentação de rotina e trabalho (almoços dia a dia, plantões, hospital)
  convenienceSpent: number; // Delivery e conveniência (iFood, Rappi, lanches)
  operationalBudgetRemaining: number; // Orçamento líquido após deduzir abastecimento estrutural
  weeklyQuota: number; // Quota operacional por semana (saldo operacional / 4)
  weeks: FoodWeeklyPacingBlock[];
  currentWeekNumber: 1 | 2 | 3 | 4;
  currentWeekRemaining: number;
  dailySafePacing: number;
  hasInitialStockup: boolean; // Reconheceu o abastecimento inicial
  pillars: Record<FoodPillarType, FoodPillarSummary>;
}

export type AISuggestionCategory = 'comida_delivery' | 'lazer' | 'moradia' | 'transporte' | 'profissional' | 'geral' | CategoryKey | string;

export interface AISuggestionOption {
  label: string;
  description: string;
  amount?: number;
}

export interface AIPredictiveInsight {
  id: string;
  type: 'fatigue_pattern' | 'reward_proposal' | 'efficiency_proposal';
  category: AISuggestionCategory;
  title: string;
  message: string;
  badgeText: string;
  emoji: string;
  surplusAmount?: number;
  sourceCategory?: CategoryKey;
  suggestedActionName?: string;
  targetGoalId?: string;
  targetGoalName?: string;
  options: {
    useReward?: {
      label: string;
      description: string;
      appliedAmount: number;
      targetCategory: CategoryKey;
    };
    sendToGoal?: {
      label: string;
      description: string;
      amount: number;
      defaultGoalId?: string;
      defaultGoalName?: string;
    };
    keepBuffer?: {
      label: string;
      description: string;
      amount: number;
    };
  };
  createdAt: string;
  status: 'active' | 'applied' | 'dismissed';
  appliedOption?: 'use_reward' | 'send_to_goal' | 'keep_buffer';
}

// ==========================================
// HUB DO CASAL - METAS, WISHLIST, SONHOS & INDEPENDÊNCIA
// ==========================================

export interface CoupleGoalContribution {
  id: string;
  contributor: 'partner1' | 'partner2' | 'both';
  contributorName: string;
  amount: number;
  date: string; // YYYY-MM-DD
  type: 'deposit' | 'withdrawal';
  note?: string;
}

export interface CoupleGoal {
  id: string;
  title: string;
  category: 'viagem' | 'imovel' | 'veiculo' | 'reforma' | 'reserva' | 'liberdade' | 'outro';
  emoji: string;
  imageUrl?: string;
  targetAmount: number;
  currentAmount: number;
  partner1Contribution: number;
  partner2Contribution: number;
  deadlineDate?: string; // YYYY-MM
  monthlyPlannedDeposit: number;
  isCompleted: boolean;
  history: CoupleGoalContribution[];
  createdAt: string;
  isFireEligible?: boolean;
  totalInvested?: number;
  yieldAccumulated?: number;
  // 27: Controle seguro de arquivamento e tombstones
  archived?: boolean;
  isDeleted?: boolean;
  // 26A: Detalhamento explícito de fatias e custódia patrimonial
  accumulatedCents?: number;
  committedCents?: number;
  utilizedCents?: number;
  availableCents?: number; // accumulated - committed - utilized
  liberatedReservedCents?: number; // 26B: Saldo liberado/resgatado ainda reservado ao propósito
  uncoveredDivergenceCents?: number;
  linkedBankAccountId?: string; // Vínculo de conta/CDB para evitar contagem duplicada
  revision?: number;
  lastOperationId?: string;
}

export type PiggyBankUpdatePayload = Partial<Omit<SavingsPiggyBank, 'category'>> &
  Partial<Omit<CoupleGoal, 'category'>> & {
    category?: CategoryKey | CoupleGoal['category'];
    title?: string;
    name?: string;
    monthlyPlannedDeposit?: number;
  };

export interface CoupleWishlistItem {
  id: string;
  title: string;
  category: CategoryKey;
  emoji: string;
  estimatedPrice: number;
  priority: 'alta' | 'media' | 'baixa';
  requestedBy: 'partner1' | 'partner2' | 'both';
  linkUrl?: string;
  imageUrl?: string;
  notes?: string;
  status: 'desejo' | 'convertido_meta' | 'comprado';
  convertedGoalId?: string;
  createdAt: string;
  isDeleted?: boolean;
}

export interface FixedBillAlertOccurrenceRecord {
  status: 'paid' | 'pending' | 'overdue';
  paidAt?: string;
  paidAmount?: number;
  paidBy?: PaidBy;
  paymentMethod?: string;
  linkedExpenseId?: string;
}

export interface FixedBillAlert {
  id: string;
  title: string;
  category: CategoryKey;
  amount: number;
  amountCents?: number;
  dueDay: number; // Day of month (1-31)
  assignedPayer: PaidBy;
  bankAccountOrCard?: string;
  autoPay: boolean;
  status: 'pending' | 'paid' | 'overdue';
  lastPaidMonth?: string; // YYYY-MM
  isRecurring: boolean;
  active?: boolean; // true = ativo; false = desativado/pausado
  history?: Record<string, FixedBillAlertOccurrenceRecord>; // Competência (YYYY-MM) -> registro
  isDeleted?: boolean;
  dueDate?: string;
  assignedTo?: PaidBy;
  nature?: ExpenseNature;
  priority?: ExpensePriority;
  validFrom?: string; // YYYY-MM ou YYYY-MM-DD
  validTo?: string; // YYYY-MM ou YYYY-MM-DD
}

export interface DreamSimulation {
  id: string;
  title: string;
  emoji: string;
  totalCost: number;
  downPayment: number;
  monthlySavings: number;
  expectedAnnualYieldPct: number; // e.g. 8.5%
  inflationAnnualPct: number; // e.g. 4.0%
  monthsToAchieve: number;
  estimatedCompletionDate: string; // YYYY-MM
  createdAt: string;
  convertedGoalId?: string;
  isDeleted?: boolean;
}

export interface CoupleFIREMetrics {
  currentNetWorth: number; // Total investido em Caixinhas + Liberdade + Reserva
  monthlyCoupleExpenses: number; // Média de gastos do casal
  emergencyReserveMonthsCurrent: number; // Quantos meses a reserva atual cobre
  emergencyReserveMonthsTarget: number; // Meta de meses (ex: 6 meses)
  fireTargetNetWorth: number; // Patrimônio necessário para Independência (Regra dos 25x gastos anuais ou 300x mensal)
  fireProgressPct: number;
  estimatedYearsToFIRE: number;
  monthlyInvestmentPace: number; // Aporte mensal atual do casal
}

// =============================================================================
// SCHEMA v2.5 — PROTOCOLO Y v4 (CRÉDITO, DÉBITO, COFRE DE FATURA & 6 CAMADAS)
// =============================================================================

export type ExpenseArchetype =
  | 'ephemeral_routine'
  | 'dated_event'
  | 'durable_turnover'
  | 'durable_structural'
  | 'furniture_permanent'
  | 'furniture_temporary'
  | 'medical_career_annual'
  | 'urgent_emergency';

export type CreditDebitScope = 'couple' | 'individual';

export type CascadeLayerKey =
  | 'housing'
  | 'other_fixed'
  | 'installments'
  | 'routine'
  | 'allowances'
  | 'protocol_x';

export interface CascadeLayerItem {
  layerNumber: 1 | 2 | 3 | 4 | 5 | 6;
  key: CascadeLayerKey;
  label: string;
  targetRate: number;
  capAmount: number;
  actualAmount: number;
  actualRate: number;
  remainingMargin: number;
  utilizationPct: number;
  isFixedCeiling?: boolean;
  status: 'ok' | 'warning' | 'exceeded';
}

export interface SixLayerCascadeSummary {
  baseIncome: number;
  layers: Record<CascadeLayerKey, CascadeLayerItem>;
  orderedLayers: CascadeLayerItem[];
  operationalTotalRate: number; // 0.75 (Camadas 1–4)
  operationalActualTotal: number;
  operationalCapAmount: number;
  totalAllocatedRate: number; // 1.00 (100% da Cascata de 6 Camadas)
}

export type BillReserveVaultStatus = 'reserved' | 'settled';

export interface BillReserveVaultEntry {
  id?: string;
  cardId: string;
  expenseId?: string | null;
  title: string;
  amount: number;
  purchaseDate: string; // YYYY-MM-DD
  closingMonth: string; // YYYY-MM ou YYYY_MM
  dueDate: string; // YYYY-MM-DD
  status: BillReserveVaultStatus;
  settledAt?: string | null;
  paidByUid?: string | null;
  createdAt?: string;
}

export type ProgrammedPurchaseStatus = 'saving' | 'ready' | 'purchased' | 'cancelled';

export interface ProgrammedPurchaseEnvelope {
  id?: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string | null; // YYYY-MM ou YYYY-MM-DD
  targetMonths?: number;
  monthlyRequiredContribution: number;
  cashDiscountPct?: number;
  category: CategoryKey | string;
  status: ProgrammedPurchaseStatus;
  goalId?: string | null;
  /** Campos locais opcionais de atribuição de dono/rateio (nunca serializados no Firestore) */
  ownerUid?: string | null;
  splitRatio?: PartnerSplitRatio | null;
  createdAt: string;
}

export interface ExpenseArchetypeSpec {
  archetype: ExpenseArchetype;
  title: string;
  shortRule: string;
  recommendedLayer: CascadeLayerKey;
  recommendedPaymentMode: 'pix_or_cash_vault' | 'credit_installments_20pct' | 'programmed_envelope_pote2a' | 'shield_emergency';
  allowLongInstallments: boolean;
  maxRecommendedInstallments: number;
  clinicalAndDailyExamples: string[];
}

export interface ConservativeBaseIncomeResult {
  scope: CreditDebitScope;
  partnerId?: string;
  fixedSalaryAndStipendMonthly: number;
  recurringShiftNetAverage: number;
  excludedOneOffBonusOrExtra: number;
  excludedDefaultedShifts: number;
  conservativeBaseMonthly: number;
  monthsSampled: number;
}

export type TicketToTermTier = 'micro_1x' | 'short_4x' | 'medium_10x' | 'large_12x';

export interface TicketToTermLadderResult {
  purchaseAmount: number;
  conservativeBaseMonthly: number;
  incomeTicketRatio: number;
  tier: TicketToTermTier;
  maxAllowedInstallments: number;
  requestedInstallments: number;
  withinLadder: boolean;
  rationale: string;
}

export type InstallmentTrafficLight = 'green' | 'yellow' | 'orange' | 'red';

export interface CardPhysicalLimitAlert {
  cardId: string;
  cardName: string;
  limitAmount: number;
  committedAmount: number;
  utilizationPct: number;
  exceeds75Pct: boolean;
}

export interface InstallmentCommitmentResult {
  scope: CreditDebitScope;
  partnerId?: string;
  conservativeBaseMonthly: number;
  fixedCapRate: number; // Sempre 0.20 (20% fixo da Renda Base Conservadora)
  capAmountMonthly: number;
  currentCommittedMonthly: number;
  additionalMonthly: number;
  projectedCommittedMonthly: number;
  currentRatio: number;
  projectedRatio: number;
  capUtilizationPct: number; // projectedRatio / 0.20 * 100
  remainingCapacityMonthly: number;
  overflowMonthly: number;
  trafficLight: InstallmentTrafficLight;
  approved: boolean;
  billShieldFrozen: boolean;
  billShieldReason: string | null;
  activePlansCount: number;
  microInstallmentsMonthlyTotal: number;
  microInstallmentsShareOfCap: number;
  fragmentationAlert: boolean;
  fragmentationReasons: string[];
  cardPhysicalLimitAlert: boolean;
  cardPhysicalLimitDetails: CardPhysicalLimitAlert[];
}

export interface ThreeExitsSolution {
  requestedAmount: number;
  installmentsCount: number;
  availableMonthlyMargin: number;
  deficitMonthly: number;
  isExceeded: boolean;
  hybridOption: {
    feasible: boolean;
    downPaymentRequired: number;
    financedRemainder: number;
    resultingMonthlyInstallment: number;
    rationale: string;
  };
  programmedEnvelopeOption: {
    targetMonths: number;
    cashDiscountPct: number;
    discountedCashPrice: number;
    monthlyContributionRequired: number;
    estimatedSavings: number;
    envelopeDraft: Omit<ProgrammedPurchaseEnvelope, 'id'>;
    rationale: string;
  };
  releaseStepOption: {
    found: boolean;
    releaseMonthKey: string | null;
    monthsToWait: number | null;
    freedMonthlyAmountAtRelease: number;
    projectedMarginAtRelease: number;
    rationale: string;
  };
}

export interface PixVsInstallmentsArbitrageResult {
  cashPrice: number;
  installmentTotal: number;
  installmentValue: number;
  installmentsCount: number;
  nominalDiscountAmount: number;
  nominalDiscountPct: number;
  impliedMonthlyIrr: number;
  impliedAnnualIrrPct: number;
  netMonthlyCdi: number;
  presentValueOfInstallments: number;
  netFinancialAdvantageCash: number;
  shieldFloorProtected: boolean;
  shieldMonthsCurrent: number;
  shieldFloorMonths: number;
  recommendedOption: 'pix_cash' | 'installments_and_invest' | 'programmed_envelope_pote2a';
  rationale: string;
}

export interface DatedEventGuardResult {
  purchaseDate: string;
  eventDate: string;
  firstBillingMonth: string;
  eventBillingMonth: string;
  monthsUntilEvent: number;
  maxAllowedInstallments: number;
  requestedInstallments: number;
  isBlocked: boolean;
  isInternationalEvent: boolean;
  suggestCurrencyDCA: boolean;
  recommendedMonthlyEnvelopeAmount: number;
  rationale: string;
}

export interface InstallmentPrepaymentResult {
  remainingInstallments: number;
  installmentAmount: number;
  nominalRemainingTotal: number;
  prepaymentOfferAmount: number;
  discountAmount: number;
  discountPct: number;
  impliedMonthlyIrr: number;
  netMonthlyCdi: number;
  presentValueAtCdi: number;
  netGainVsInvesting: number;
  freedMonthlyCapAmount: number;
  shieldFloorProtected: boolean;
  recommended: boolean;
  rationale: string;
}

export interface InvoiceCardTripartiteBreakdown {
  cardId: string;
  cardName: string;
  layer2RecurringSubscriptionsTotal: number;
  layer4OneTimeCashVaultTotal: number;
  layer3InstallmentsTotal: number;
  totalInvoice: number;
  physicalLimitAmount?: number;
  physicalLimitUtilizationPct?: number;
}

export interface InvoiceTripartiteSummary {
  cycleId: string;
  layer2RecurringTotal: number;
  layer4OneTimeCashVaultTotal: number;
  layer3InstallmentsTotal: number;
  totalInvoice: number;
  byCard: InvoiceCardTripartiteBreakdown[];
}

export type CashForecastClimate = 'vaca_gorda' | 'equilibrado' | 'vaca_magra';

export interface TwelveMonthCashForecastMonth {
  monthKey: string; // YYYY-MM
  cycleId: string; // YYYY_MM
  label: string;
  conservativeBaseIncome: number;
  shiftReceivablesAdjusted: number;
  totalProjectedInflow: number;
  fixedCommitments: number;
  installmentsProjected: number;
  variableAverage: number;
  totalProjectedOutflow: number;
  netCashDelta: number;
  cumulativeFreeCash: number;
  hasReleaseStep: boolean;
  releaseStepAmount: number;
  endingInstallmentsCount: number;
  climate: CashForecastClimate;
}

export type SmartSpendingGrade = 'A' | 'B' | 'C' | 'D';

export interface SmartSpendingScoreResult {
  score: number; // 0..100
  grade: SmartSpendingGrade;
  economyVaultTotal: number;
  breakdown: {
    installmentCapDisciplineScore: number; // max 30
    fragmentationControlScore: number; // max 20
    cashArbitrageScore: number; // max 20
    billReserveComplianceScore: number; // max 30
  };
  insights: string[];
}

export interface EconomyVaultBreakdown {
  cashDiscounts: number;
  prepaymentDiscounts: number;
  avoidedInterest: number;
  total: number;
  cycleTotal?: number;
}

export interface CreditDebitSummary {
  scope: CreditDebitScope;
  conservativeBase: ConservativeBaseIncomeResult;
  sixLayerCascade: SixLayerCascadeSummary;
  installmentCommitment: InstallmentCommitmentResult;
  invoiceTripartite: InvoiceTripartiteSummary;
  smartSpendingScore: SmartSpendingScoreResult;
  economyVaultBreakdown?: EconomyVaultBreakdown;
  billReserveSummary: {
    activeReservedTotal: number;
    settledTotal: number;
    activeCount: number;
    byCardActive: Record<string, number>;
  };
  programmedPurchaseLockedBalance: number;
}

// =============================================================================
// ETAPA 18 — PROTOCOLO D.2 (CARREIRA 1/12) & D.5 (CO-ASSINATURA BILATERAL)
// =============================================================================

export interface MedicalCareerCostCategoryBreakdown {
  category: CareerCostCategory;
  label: string;
  monthlyProvision: number;
  annualTotal: number;
  count: number;
}

export interface MedicalCareerCostSummary {
  monthlyProvisionTotal: number;
  unsettledMonthlyProvisionTotal: number;
  settledAnnualInCycleTotal: number;
  activeItemsCount: number;
  annualItemsTotal: number;
  monthlyRecurringTotal: number;
  deductibleAnnualTotal: number;
  upcomingRenewalsNext60Days: MedicalCareerCostItem[];
  layer2CapAmount: number;
  layer2OtherExpensesTotal: number;
  layer2ProjectedTotal: number;
  layer2UsagePctOfCap: number;
  byCategory: MedicalCareerCostCategoryBreakdown[];
  byPartner: {
    partner1Monthly: number;
    partner2Monthly: number;
    sharedMonthly: number;
  };
}

export type GovernedRuleKey =
  | 'cascade_caps'
  | 'shield_months'
  | 'installment_caps'
  | 'allowance_policy'
  | 'investment_policy'
  | 'budget_rebalance'
  | 'career_cost_rule';

export interface RuleProposalDiffRow {
  field: string;
  beforeLabel: string;
  afterLabel: string;
}

export interface ProposeSharedRuleResult {
  mode: 'queued_for_cosign' | 'applied_directly';
  proposal?: SharedRuleProposal;
  reason?: string;
}


