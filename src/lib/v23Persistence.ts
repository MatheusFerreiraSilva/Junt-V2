import { deleteDoc, doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import { db } from './firebase';
import type {
  AllowanceExpense,
  AllowanceInstallmentInfo,
  AllowanceWallet,
  BillReserveVaultEntry,
  BillReserveVaultStatus,
  BudgetCycle,
  CareerCostCadence,
  CareerCostCategory,
  CreditCardConfig,
  DreamDistributionMode,
  DreamLiquidityLayer,
  EqualizationTransfer,
  ExpenseArchetype,
  Goal,
  GoalContribution,
  GoalPillar,
  GoalRedemption,
  GoalRedemptionDestination,
  HospitalConfig,
  HouseholdConfig,
  HouseholdTransaction,
  InstallmentPlan,
  InternalPillarTransfer,
  InvestmentAllocationPolicy,
  InvestmentPolicyMode,
  InvestmentPotMode,
  MedicalCareerCostItem,
  MedicalCareerStage,
  MedicalShiftRecord,
  MedicalShiftStatusV2,
  MedicalTaxRegime,
  MemberTaxProfile,
  PartnerCareerProfile,
  PartnerSplitRatio,
  PhaseRatiosConfig,
  PillarRatioTriple,
  ProgrammedPurchaseEnvelope,
  ProgrammedPurchaseStatus,
  ScholarshipGrant,
  ScholarshipType,
  SharedAllowanceExpense,
  SharedRuleProposal,
  SharedRuleProposalStatus,
  TaxGuidePaymentRecord,
  TaxGuideType,
  TransactionBucket,
  WealthAssetClassTarget,
  YieldRoutingStrategy,
} from '../types/finance';
import {
  clampRate,
  resolveHouseholdConfig,
  roundMoney,
} from '../domain/waterfallEngine';
import {
  SYSTEM_SHIELD_VAULT_ID,
  SYSTEM_WEALTH_VAULT_ID,
  executeGoalRedemption,
  executeInternalPillarTransfer,
  recordInvestmentMarkToMarket,
  recordPotMarkToMarket,
  recordUnifiedPotMarkToMarket,
  type ExecuteGoalRedemptionResult,
  type ExecuteInternalPillarTransferResult,
  type MarkToMarketResult,
  type PotMarkToMarketResult,
  type ShieldHealthResult,
  type ShieldMetricsResult,
  type UnifiedPotMarkToMarketResult,
} from '../domain/shieldEngine';
import {
  reconcileShiftPayment,
  type ReconcileShiftPaymentParams,
} from '../utils/shiftReconciliation';
import type {
  StagedCsvTransaction,
  TriageDestination,
} from '../utils/statementImport';

export interface PersistenceWriter {
  getDocData: <T = Record<string, unknown>>(path: string) => Promise<T | null>;
  setDocData: (path: string, data: Record<string, unknown>) => Promise<void>;
  deleteDocData?: (path: string) => Promise<void>;
}

export function createFirestoreWriter(firestoreDb: Firestore = db): PersistenceWriter {
  return {
    getDocData: async <T = Record<string, unknown>>(path: string): Promise<T | null> => {
      const segments = path.split('/').filter(Boolean);
      const ref = doc(firestoreDb, segments[0], ...segments.slice(1));
      const snap = await getDoc(ref);
      return snap.exists() ? (snap.data() as T) : null;
    },
    setDocData: async (path: string, data: Record<string, unknown>): Promise<void> => {
      const segments = path.split('/').filter(Boolean);
      const ref = doc(firestoreDb, segments[0], ...segments.slice(1));
      await setDoc(ref, data);
    },
    deleteDocData: async (path: string): Promise<void> => {
      const segments = path.split('/').filter(Boolean);
      const ref = doc(firestoreDb, segments[0], ...segments.slice(1));
      await deleteDoc(ref);
    },
  };
}

export interface ConfirmStagedTransactionParams {
  staged: StagedCsvTransaction;
  destination: TriageDestination;
  uid: string;
  householdId?: string;
  bucket?: TransactionBucket;
  sharedCategory?: string;
  householdConfig?: Partial<HouseholdConfig>;
  reconcileShiftId?: string;
  existingShifts?: MedicalShiftRecord[];
  shiftWaterfallContext?: Omit<
    ReconcileShiftPaymentParams,
    'shifts' | 'shiftId' | 'paidAt' | 'householdConfig'
  >;
  writer?: PersistenceWriter;
}

export interface ConfirmStagedTransactionResult {
  destination: TriageDestination;
  writtenPaths: string[];
  householdTransaction?: HouseholdTransaction;
  installmentPlan?: InstallmentPlan;
  allowanceExpense?: AllowanceExpense;
  updatedWallet?: AllowanceWallet;
  sharedAllowanceExpense?: SharedAllowanceExpense;
  reconciledShift?: MedicalShiftRecord;
  updatedBudgetCycle?: BudgetCycle;
}

function buildDocIdFromHash(prefix: string, importHash: string): string {
  const safeHash = (importHash || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return `${prefix}_${safeHash || Date.now().toString(36)}`;
}

/**
 * Persiste uma linha do staging CSV no destino escolhido pelo Protocolo B.4.
 * REGRA DE BLINDAGEM DE PRIVACIDADE (ZERO-SURVEILLANCE):
 * - Quando `destination === "solo_allowance"`, grava EXCLUSIVAMENTE em:
 *   `/users/{uid}/allowance_expenses/{docId}` e `/users/{uid}/allowance_wallets/{cycleId}`.
 *   NUNCA transita por `/households/{hid}/`.
 */
export async function confirmStagedTransactionRoute(
  params: ConfirmStagedTransactionParams
): Promise<ConfirmStagedTransactionResult> {
  const { staged, destination, uid } = params;
  if (!uid || !uid.trim()) {
    throw new Error('Usuário autenticado (uid) é obrigatório para confirmar a triagem.');
  }

  const config = resolveHouseholdConfig(params.householdConfig);
  const writer = params.writer ?? createFirestoreWriter();
  const writtenPaths: string[] = [];
  const safeTitle = staged.description.trim().slice(0, 200) || 'Lançamento';
  const amount = roundMoney(Math.abs(staged.amount));

  // ---------------------------------------------------------------------------
  // DESTINO 2: MESADA — SÓ MINHA (ISOLAMENTO ESTRITO EM /users/{uid}/)
  // ---------------------------------------------------------------------------
  if (destination === 'solo_allowance') {
    let installmentInfo: AllowanceInstallmentInfo | null = null;
    if (staged.installment) {
      const maxPersonalInstallment = roundMoney(config.allowanceFloor * 0.5);
      if (amount > maxPersonalInstallment) {
        throw new Error(
          `Parcela pessoal (R$ ${amount.toFixed(
            2
          )}) excede o teto seguro de 50% do piso da mesada (R$ ${maxPersonalInstallment.toFixed(
            2
          )}).`
        );
      }
      installmentInfo = {
        currentInstallment: staged.installment.currentInstallment,
        totalInstallments: staged.installment.totalInstallments,
        installmentAmount: amount,
      };
    }

    const expenseId = buildDocIdFromHash('solo', staged.importHash);
    const expensePath = `users/${uid.trim()}/allowance_expenses/${expenseId}`;
    const walletPath = `users/${uid.trim()}/allowance_wallets/${staged.cycleId}`;

    const allowanceExpensePayload: AllowanceExpense = {
      title: safeTitle,
      amount,
      installmentInfo,
      date: staged.date,
      cycleId: staged.cycleId,
      importHash: staged.importHash,
    };

    await writer.setDocData(expensePath, {
      title: allowanceExpensePayload.title,
      amount: allowanceExpensePayload.amount,
      installmentInfo: allowanceExpensePayload.installmentInfo ?? null,
      date: allowanceExpensePayload.date,
      cycleId: allowanceExpensePayload.cycleId,
      importHash: allowanceExpensePayload.importHash ?? null,
    });
    writtenPaths.push(expensePath);

    const existingWallet = await writer.getDocData<AllowanceWallet>(walletPath);
    const rolloverFromPrevious = roundMoney(existingWallet?.rolloverFromPrevious ?? 0);
    const monthlyAllocation = Math.max(
      0,
      roundMoney(existingWallet?.monthlyAllocation ?? config.allowanceFloor)
    );
    const boostsNet = roundMoney(existingWallet?.boostsNet ?? 0);
    const soloSpent = roundMoney((existingWallet?.soloSpent ?? 0) + amount);
    const jointAllowanceShareSpent = Math.max(
      0,
      roundMoney(existingWallet?.jointAllowanceShareSpent ?? 0)
    );
    const sweptToSharedGoals = Math.max(
      0,
      roundMoney(existingWallet?.sweptToSharedGoals ?? 0)
    );
    const closingBalance = roundMoney(
      rolloverFromPrevious +
        monthlyAllocation +
        boostsNet -
        soloSpent -
        jointAllowanceShareSpent -
        sweptToSharedGoals
    );

    const updatedWallet: AllowanceWallet = {
      rolloverFromPrevious,
      monthlyAllocation,
      boostsNet,
      soloSpent,
      jointAllowanceShareSpent,
      sweptToSharedGoals,
      closingBalance,
    };

    await writer.setDocData(walletPath, { ...updatedWallet });
    writtenPaths.push(walletPath);

    return {
      destination: 'solo_allowance',
      writtenPaths,
      allowanceExpense: allowanceExpensePayload,
      updatedWallet,
    };
  }

  // ---------------------------------------------------------------------------
  // DESTINO 4: INTERNO (IGNORAR / CONCILIAR PLANTÃO MÉDICO)
  // ---------------------------------------------------------------------------
  if (destination === 'internal') {
    if (params.reconcileShiftId && params.householdId && params.existingShifts) {
      const reconciled = reconcileShiftPayment({
        shifts: params.existingShifts,
        shiftId: params.reconcileShiftId,
        paidAt: staged.date,
        actualNetAmount: staged.type === 'income' ? amount : undefined,
        householdConfig: config,
        ...params.shiftWaterfallContext,
      });

      const shiftPath = `households/${params.householdId}/shifts/${params.reconcileShiftId}`;
      const cyclePath = `households/${params.householdId}/budget_cycles/${reconciled.cycleId}`;

      await writer.setDocData(shiftPath, {
        doctorUid: reconciled.updatedShift.doctorUid,
        institution: reconciled.updatedShift.institution,
        shiftDate: reconciled.updatedShift.shiftDate,
        hours: reconciled.updatedShift.hours,
        grossAmount: reconciled.updatedShift.grossAmount,
        netAmount: reconciled.updatedShift.netAmount,
        status: reconciled.updatedShift.status,
        expectedPayDate: reconciled.updatedShift.expectedPayDate,
        paidAt: reconciled.updatedShift.paidAt ?? null,
        ...(reconciled.updatedShift.taxBreakdown !== undefined
          ? { taxBreakdown: reconciled.updatedShift.taxBreakdown }
          : {}),
        ...(reconciled.updatedShift.paidAmount !== undefined
          ? { paidAmount: reconciled.updatedShift.paidAmount }
          : {}),
        ...(reconciled.updatedShift.disputedAmount !== undefined
          ? { disputedAmount: reconciled.updatedShift.disputedAmount }
          : {}),
        ...(reconciled.updatedShift.disputeReason !== undefined
          ? { disputeReason: reconciled.updatedShift.disputeReason }
          : {}),
        ...(reconciled.updatedShift.overdueDays !== undefined
          ? { overdueDays: reconciled.updatedShift.overdueDays }
          : {}),
        ...(reconciled.updatedShift.defaultedAt !== undefined
          ? { defaultedAt: reconciled.updatedShift.defaultedAt }
          : {}),
        ...(reconciled.updatedShift.anticipatedAt !== undefined
          ? { anticipatedAt: reconciled.updatedShift.anticipatedAt }
          : {}),
        ...(reconciled.updatedShift.originalExpectedPayDate !== undefined
          ? { originalExpectedPayDate: reconciled.updatedShift.originalExpectedPayDate }
          : {}),
      });
      writtenPaths.push(shiftPath);

      await writer.setDocData(cyclePath, { ...reconciled.budgetCycle });
      writtenPaths.push(cyclePath);

      return {
        destination: 'internal',
        writtenPaths,
        reconciledShift: reconciled.updatedShift,
        updatedBudgetCycle: reconciled.budgetCycle,
      };
    }

    return {
      destination: 'internal',
      writtenPaths,
    };
  }

  // Destinos compartilhados exigem householdId
  if (!params.householdId || !params.householdId.trim()) {
    throw new Error('ID do household é obrigatório para lançamentos compartilhados.');
  }
  const hid = params.householdId.trim();

  // ---------------------------------------------------------------------------
  // DESTINO 1: CASA & ROTINA (/households/{hid}/transactions + /installment_plans)
  // ---------------------------------------------------------------------------
  if (destination === 'house_routine') {
    const txId = buildDocIdFromHash('tx', staged.importHash);
    const txPath = `households/${hid}/transactions/${txId}`;
    const bucket = params.bucket ?? staged.suggestedBucket ?? 'routine';

    const householdTransaction: HouseholdTransaction = {
      title: staged.installment?.cleanTitle || safeTitle,
      bucket,
      amount,
      date: staged.date,
      paidByUid: uid.trim(),
      cycleId: staged.cycleId,
      importHash: staged.importHash,
    };

    await writer.setDocData(txPath, {
      title: householdTransaction.title,
      bucket: householdTransaction.bucket,
      amount: householdTransaction.amount,
      date: householdTransaction.date,
      paidByUid: householdTransaction.paidByUid,
      cycleId: householdTransaction.cycleId,
      importHash: householdTransaction.importHash ?? null,
    });
    writtenPaths.push(txPath);

    let installmentPlan: InstallmentPlan | undefined;
    if (staged.installment) {
      const planId = buildDocIdFromHash('plan', staged.importHash);
      const planPath = `households/${hid}/installment_plans/${planId}`;
      installmentPlan = {
        ...staged.installment.draft,
        importHash: staged.importHash,
      };
      await writer.setDocData(planPath, {
        title: installmentPlan.title,
        installmentAmount: installmentPlan.installmentAmount,
        currentInstallment: installmentPlan.currentInstallment,
        totalInstallments: installmentPlan.totalInstallments,
        startCycleId: installmentPlan.startCycleId,
        endCycleId: installmentPlan.endCycleId,
        importHash: installmentPlan.importHash ?? null,
      });
      writtenPaths.push(planPath);
    }

    return {
      destination: 'house_routine',
      writtenPaths,
      householdTransaction,
      installmentPlan,
    };
  }

  // ---------------------------------------------------------------------------
  // DESTINO 3: MESADA — DOS DOIS (/households/{hid}/shared_allowance_expenses)
  // ---------------------------------------------------------------------------
  const sharedId = buildDocIdFromHash('shared', staged.importHash);
  const sharedPath = `households/${hid}/shared_allowance_expenses/${sharedId}`;
  const splitPerPartner = roundMoney(amount / 2);

  const sharedAllowanceExpense: SharedAllowanceExpense = {
    title: safeTitle,
    category: (params.sharedCategory || 'lazer_casal').slice(0, 80),
    totalAmount: amount,
    splitPerPartner,
    paidByUid: uid.trim(),
    date: staged.date,
    cycleId: staged.cycleId,
    importHash: staged.importHash,
  };

  await writer.setDocData(sharedPath, {
    title: sharedAllowanceExpense.title,
    category: sharedAllowanceExpense.category,
    totalAmount: sharedAllowanceExpense.totalAmount,
    splitPerPartner: sharedAllowanceExpense.splitPerPartner,
    paidByUid: sharedAllowanceExpense.paidByUid,
    date: sharedAllowanceExpense.date,
    cycleId: sharedAllowanceExpense.cycleId,
    importHash: sharedAllowanceExpense.importHash ?? null,
  });
  writtenPaths.push(sharedPath);

  return {
    destination: 'shared_allowance',
    writtenPaths,
    sharedAllowanceExpense,
  };
}

export interface V23VisualStudioPreferences {
  themePreset: 'junto-default' | 'junto-inverted' | 'neo-gothic-stealth' | 'clinical-cyan' | 'midnight-amethyst';
  partnerAColor: string;
  partnerBColor: string;
  motionPreference: 'full' | 'subtle' | 'static';
}

export function normalizeV23VisualPreferences(
  input?: Partial<V23VisualStudioPreferences> | null
): V23VisualStudioPreferences {
  const validPresets = new Set([
    'junto-default',
    'junto-inverted',
    'neo-gothic-stealth',
    'clinical-cyan',
    'midnight-amethyst',
  ]);
  const validMotion = new Set(['full', 'subtle', 'static']);
  const hexRe = /^#[0-9A-Fa-f]{6}$/;

  return {
    themePreset:
      input?.themePreset && validPresets.has(input.themePreset)
        ? input.themePreset
        : 'junto-default',
    partnerAColor:
      input?.partnerAColor && hexRe.test(input.partnerAColor)
        ? input.partnerAColor.toUpperCase()
        : '#56F09A',
    partnerBColor:
      input?.partnerBColor && hexRe.test(input.partnerBColor)
        ? input.partnerBColor.toUpperCase()
        : '#7182E3',
    motionPreference:
      input?.motionPreference && validMotion.has(input.motionPreference)
        ? input.motionPreference
        : 'full',
  };
}

// =============================================================================
// NORMALIZADORES RETROCOMPATÍVEIS v2.4 (D.1 – D.6)
// =============================================================================

const VALID_TAX_REGIMES = new Set<MedicalTaxRegime>([
  'scholarship_exempt',
  'bolsa_isenta',
  'pf_rpa',
  'pf_clt',
  'cooperative',
  'pj_simples_anexo3',
  'pj_simples_anexo_iii',
  'pj_simples_anexo5',
  'pj_simples_anexo_v',
  'pj_lucro_presumido',
]);

const VALID_CAREER_STAGES = new Set<MedicalCareerStage>([
  'graduacao',
  'internato',
  'preparacao_residencia',
  'residencia',
  'atuacao',
]);

const VALID_SCHOLARSHIP_TYPES = new Set<ScholarshipType>([
  'fies',
  'prouni',
  'bolsa_parcial',
  'bolsa_integral',
  'auxilio_residencia',
  'nenhuma',
]);

const VALID_SHIFT_STATUSES_V24 = new Set<MedicalShiftStatusV2>([
  'scheduled',
  'pending_payment',
  'overdue',
  'disputed',
  'defaulted',
  'paid',
]);

const VALID_CAREER_COST_CATEGORIES = new Set<CareerCostCategory>([
  'conselho_crm',
  'seguro_rc',
  'contabilidade_pj',
  'sociedade_medica',
  'educacao_congresso',
  'residencia_prova',
  'equipamento',
  'outro',
]);

const VALID_CAREER_COST_CADENCES = new Set<CareerCostCadence>([
  'monthly',
  'annual',
  'one_time',
]);

const VALID_BUCKETS = new Set<TransactionBucket>([
  'housing',
  'fixed_essential',
  'fixed_cancelable',
  'groceries',
  'routine',
  'buffer',
]);

const VALID_PROPOSAL_STATUSES = new Set<SharedRuleProposalStatus>([
  'pending',
  'approved',
  'rejected',
]);

const VALID_TAX_GUIDE_TYPES = new Set<TaxGuideType>([
  'das_pj',
  'darf_irpf',
  'inss_iss',
  'outro',
]);

function normalizeTaxProfile(raw: unknown): MemberTaxProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const regime = VALID_TAX_REGIMES.has(r.regime as MedicalTaxRegime)
    ? (r.regime as MedicalTaxRegime)
    : 'pf_rpa';
  return {
    regime,
    ...(typeof r.hasFixedIss === 'boolean' ? { hasFixedIss: r.hasFixedIss } : {}),
    ...(typeof r.issRate === 'number' && Number.isFinite(r.issRate)
      ? { issRate: clampRate(r.issRate, 0, 0.25) }
      : {}),
    ...(typeof r.customIssRate === 'number' && Number.isFinite(r.customIssRate)
      ? { customIssRate: clampRate(r.customIssRate, 0, 0.25) }
      : {}),
    ...(typeof r.coopAdminFeeRate === 'number' && Number.isFinite(r.coopAdminFeeRate)
      ? { coopAdminFeeRate: clampRate(r.coopAdminFeeRate, 0, 0.5) }
      : {}),
    ...(typeof r.customEffectiveRate === 'number' && Number.isFinite(r.customEffectiveRate)
      ? { customEffectiveRate: clampRate(r.customEffectiveRate, 0, 0.5) }
      : {}),
    ...(typeof r.annualSimplesRevenue12m === 'number' &&
    Number.isFinite(r.annualSimplesRevenue12m) &&
    r.annualSimplesRevenue12m >= 0
      ? { annualSimplesRevenue12m: roundMoney(r.annualSimplesRevenue12m) }
      : {}),
    ...(typeof r.externalInssPaidMonthly === 'number' &&
    Number.isFinite(r.externalInssPaidMonthly) &&
    r.externalInssPaidMonthly >= 0
      ? { externalInssPaidMonthly: roundMoney(r.externalInssPaidMonthly) }
      : {}),
    ...(typeof r.monthlyFixedAccountingCost === 'number' &&
    Number.isFinite(r.monthlyFixedAccountingCost) &&
    r.monthlyFixedAccountingCost >= 0
      ? { monthlyFixedAccountingCost: roundMoney(r.monthlyFixedAccountingCost) }
      : {}),
    ...(typeof r.dependsOnFatorR === 'boolean' ? { dependsOnFatorR: r.dependsOnFatorR } : {}),
    ...(typeof r.otherMonthlyCltGross === 'number' &&
    Number.isFinite(r.otherMonthlyCltGross) &&
    r.otherMonthlyCltGross >= 0
      ? { otherMonthlyCltGross: roundMoney(r.otherMonthlyCltGross) }
      : {}),
    ...(typeof r.dependentsCount === 'number' &&
    Number.isFinite(r.dependentsCount) &&
    r.dependentsCount >= 0
      ? { dependentsCount: Math.trunc(r.dependentsCount) }
      : {}),
    ...(typeof r.monthlyExpectedDividend === 'number' &&
    Number.isFinite(r.monthlyExpectedDividend) &&
    r.monthlyExpectedDividend >= 0
      ? { monthlyExpectedDividend: roundMoney(r.monthlyExpectedDividend) }
      : {}),
  };
}

function normalizeScholarshipGrant(raw: unknown): ScholarshipGrant | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const type = VALID_SCHOLARSHIP_TYPES.has(r.type as ScholarshipType)
    ? (r.type as ScholarshipType)
    : 'nenhuma';
  return {
    type,
    ...(typeof r.coveragePercent === 'number' && Number.isFinite(r.coveragePercent)
      ? { coveragePercent: Math.min(100, Math.max(0, r.coveragePercent)) }
      : {}),
    ...(typeof r.monthlyStipend === 'number' && Number.isFinite(r.monthlyStipend) && r.monthlyStipend >= 0
      ? { monthlyStipend: roundMoney(r.monthlyStipend) }
      : {}),
    ...(typeof r.monthlyDebtService === 'number' &&
    Number.isFinite(r.monthlyDebtService) &&
    r.monthlyDebtService >= 0
      ? { monthlyDebtService: roundMoney(r.monthlyDebtService) }
      : {}),
    ...(typeof r.graceMonthsRemaining === 'number' &&
    Number.isFinite(r.graceMonthsRemaining) &&
    r.graceMonthsRemaining >= 0
      ? { graceMonthsRemaining: Math.trunc(r.graceMonthsRemaining) }
      : {}),
  };
}

export function normalizeCreditCardConfig(raw: unknown, index = 0): CreditCardConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const closingDayRaw = Number(r.closingDay);
  const dueDayRaw = Number(r.dueDay);
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `card_${index + 1}`,
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 80) : 'Cartão',
    ...(typeof r.issuer === 'string' && r.issuer.trim() ? { issuer: r.issuer.trim().slice(0, 80) } : {}),
    closingDay:
      Number.isFinite(closingDayRaw) && closingDayRaw >= 1
        ? Math.min(31, Math.max(1, Math.trunc(closingDayRaw)))
        : 1,
    dueDay:
      Number.isFinite(dueDayRaw) && dueDayRaw >= 1
        ? Math.min(31, Math.max(1, Math.trunc(dueDayRaw)))
        : 10,
    ...(typeof r.ownerUid === 'string' && r.ownerUid.trim() ? { ownerUid: r.ownerUid.trim() } : {}),
    ...(typeof r.last4 === 'string' && r.last4.trim() ? { last4: r.last4.trim().slice(0, 4) } : {}),
    ...(typeof r.limitAmount === 'number' && Number.isFinite(r.limitAmount) && r.limitAmount >= 0
      ? { limitAmount: roundMoney(r.limitAmount) }
      : {}),
  };
}

export function normalizeHospitalConfig(raw: unknown, index = 0): HospitalConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `hosp_${index + 1}`,
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 120) : 'Hospital',
    ...(VALID_TAX_REGIMES.has(r.defaultTaxRegime as MedicalTaxRegime)
      ? { defaultTaxRegime: r.defaultTaxRegime as MedicalTaxRegime }
      : {}),
    ...(typeof r.intermediaryFeeRate === 'number' && Number.isFinite(r.intermediaryFeeRate)
      ? { intermediaryFeeRate: clampRate(r.intermediaryFeeRate) }
      : {}),
    ...(typeof r.paymentGraceDays === 'number' && Number.isFinite(r.paymentGraceDays) && r.paymentGraceDays >= 0
      ? { paymentGraceDays: Math.trunc(r.paymentGraceDays) }
      : {}),
    ...(typeof r.defaultDelayDays === 'number' && Number.isFinite(r.defaultDelayDays) && r.defaultDelayDays >= 0
      ? { defaultDelayDays: Math.trunc(r.defaultDelayDays) }
      : {}),
  };
}

export function normalizePartnerCareerProfile(uid: string, raw: unknown): PartnerCareerProfile {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedUid = typeof r.uid === 'string' && r.uid.trim() ? r.uid.trim() : uid;
  const stage = VALID_CAREER_STAGES.has(r.stage as MedicalCareerStage)
    ? (r.stage as MedicalCareerStage)
    : 'graduacao';
  const taxProfile = normalizeTaxProfile(r.taxProfile);
  const scholarship = normalizeScholarshipGrant(r.scholarship);

  return {
    uid: resolvedUid,
    stage,
    ...(r.institution !== undefined
      ? { institution: typeof r.institution === 'string' ? r.institution.trim().slice(0, 120) : null }
      : {}),
    ...(r.specialty !== undefined
      ? { specialty: typeof r.specialty === 'string' ? r.specialty.trim().slice(0, 120) : null }
      : {}),
    ...(typeof r.expectedMonthlyIncome === 'number' &&
    Number.isFinite(r.expectedMonthlyIncome) &&
    r.expectedMonthlyIncome >= 0
      ? { expectedMonthlyIncome: roundMoney(r.expectedMonthlyIncome) }
      : {}),
    ...(taxProfile ? { taxProfile } : {}),
    ...(scholarship !== undefined ? { scholarship } : {}),
    ...(r.crmNumber !== undefined
      ? { crmNumber: typeof r.crmNumber === 'string' ? r.crmNumber.trim().slice(0, 32) : null }
      : {}),
    ...(r.crmState !== undefined
      ? { crmState: typeof r.crmState === 'string' ? r.crmState.trim().slice(0, 8) : null }
      : {}),
    ...(typeof r.updatedAt === 'string' && r.updatedAt.trim() ? { updatedAt: r.updatedAt.trim() } : {}),
  };
}

export function normalizeEqualizationTransfer(raw: unknown, index = 0): EqualizationTransfer {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `eq_${index + 1}`,
    fromUid: typeof r.fromUid === 'string' ? r.fromUid.trim() : '',
    toUid: typeof r.toUid === 'string' ? r.toUid.trim() : '',
    amount: Math.max(0, roundMoney(Number(r.amount) || 0)),
    date: typeof r.date === 'string' ? r.date : '',
    cycleId: typeof r.cycleId === 'string' ? r.cycleId : '',
    ...(r.note !== undefined ? { note: typeof r.note === 'string' ? r.note.slice(0, 200) : null } : {}),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
  };
}

export function normalizeHouseholdConfigV24(raw: unknown, id?: string): HouseholdConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<HouseholdConfig> &
    Record<string, unknown>;
  const base = resolveHouseholdConfig({
    ...r,
    ...(id ? { id } : {}),
  });

  if (Array.isArray(r.creditCards)) {
    base.creditCards = r.creditCards.slice(0, 30).map((c, idx) => normalizeCreditCardConfig(c, idx));
  }
  if (Array.isArray(r.hospitals)) {
    base.hospitals = r.hospitals.slice(0, 50).map((h, idx) => normalizeHospitalConfig(h, idx));
  }
  if (r.partnerCareerProfiles && typeof r.partnerCareerProfiles === 'object' && !Array.isArray(r.partnerCareerProfiles)) {
    base.partnerCareerProfiles = Object.fromEntries(
      Object.entries(r.partnerCareerProfiles as Record<string, unknown>)
        .slice(0, 4)
        .map(([uidKey, profile]) => [uidKey, normalizePartnerCareerProfile(uidKey, profile)])
    );
  }
  if (Array.isArray(r.equalizationTransfers)) {
    base.equalizationTransfers = r.equalizationTransfers
      .slice(0, 200)
      .map((t, idx) => normalizeEqualizationTransfer(t, idx));
  }

  const normalizedPolicy = normalizeInvestmentPolicy(r.investmentPolicy);
  if (normalizedPolicy) {
    base.investmentPolicy = normalizedPolicy;
  }
  if (typeof r.shieldRecoveryMode === 'boolean') {
    base.shieldRecoveryMode = r.shieldRecoveryMode;
  }

  return base;
}

export function normalizeMedicalShiftV24(raw: unknown, id?: string): MedicalShiftRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawGross = Number(r.grossAmount ?? r.grossValue ?? r.netAmount ?? r.netValue ?? 0);
  const grossAmount = Math.max(0, roundMoney(Number.isFinite(rawGross) ? rawGross : 0));
  const rawNet = Number(r.netAmount ?? r.netValue ?? grossAmount);
  const netSafe = Math.max(0, roundMoney(Number.isFinite(rawNet) ? rawNet : grossAmount));
  const netAmount = grossAmount > 0 ? Math.min(grossAmount, netSafe) : netSafe;

  const rawStatus = String(r.status || 'scheduled');
  let status: MedicalShiftStatusV2 = 'scheduled';
  if (rawStatus === 'pending') status = 'pending_payment';
  else if (rawStatus === 'received') status = 'paid';
  else if (VALID_SHIFT_STATUSES_V24.has(rawStatus as MedicalShiftStatusV2)) {
    status = rawStatus as MedicalShiftStatusV2;
  }

  const shiftDate =
    typeof r.shiftDate === 'string' && r.shiftDate
      ? r.shiftDate
      : typeof r.date === 'string'
      ? r.date
      : '';
  const expectedPayDate =
    typeof r.expectedPayDate === 'string' && r.expectedPayDate
      ? r.expectedPayDate
      : typeof r.expectedPaymentDate === 'string' && r.expectedPaymentDate
      ? r.expectedPaymentDate
      : shiftDate;

  const hoursNum = Number(r.hours);
  const hours = Number.isFinite(hoursNum) && hoursNum > 0 ? Math.min(72, hoursNum) : 12;

  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    doctorUid:
      typeof r.doctorUid === 'string' && r.doctorUid.trim()
        ? r.doctorUid.trim()
        : typeof r.partnerUid === 'string' && r.partnerUid.trim()
        ? r.partnerUid.trim()
        : '',
    ...(r.hospitalId !== undefined
      ? { hospitalId: typeof r.hospitalId === 'string' && r.hospitalId.trim() ? r.hospitalId.trim() : null }
      : {}),
    institution:
      typeof r.institution === 'string' && r.institution.trim()
        ? r.institution.trim().slice(0, 160)
        : typeof r.hospitalName === 'string' && r.hospitalName.trim()
        ? r.hospitalName.trim().slice(0, 160)
        : 'Hospital',
    shiftDate,
    hours,
    grossAmount,
    netAmount,
    status,
    expectedPayDate,
    paidAt:
      typeof r.paidAt === 'string'
        ? r.paidAt
        : typeof r.receivedDate === 'string'
        ? r.receivedDate
        : null,
    ...(r.taxBreakdown !== undefined
      ? { taxBreakdown: r.taxBreakdown as MedicalShiftRecord['taxBreakdown'] }
      : {}),
    ...(r.paidAmount !== undefined
      ? {
          paidAmount:
            typeof r.paidAmount === 'number' && Number.isFinite(r.paidAmount) && r.paidAmount >= 0
              ? roundMoney(r.paidAmount)
              : null,
        }
      : {}),
    ...(r.disputedAmount !== undefined
      ? {
          disputedAmount:
            typeof r.disputedAmount === 'number' &&
            Number.isFinite(r.disputedAmount) &&
            r.disputedAmount >= 0
              ? roundMoney(r.disputedAmount)
              : null,
        }
      : {}),
    ...(r.disputeReason !== undefined
      ? { disputeReason: typeof r.disputeReason === 'string' ? r.disputeReason.slice(0, 300) : null }
      : {}),
    ...(r.overdueDays !== undefined
      ? {
          overdueDays:
            typeof r.overdueDays === 'number' && Number.isFinite(r.overdueDays) && r.overdueDays >= 0
              ? Math.trunc(r.overdueDays)
              : null,
        }
      : {}),
    ...(r.defaultedAt !== undefined
      ? { defaultedAt: typeof r.defaultedAt === 'string' ? r.defaultedAt : null }
      : {}),
    ...(r.anticipatedAt !== undefined
      ? { anticipatedAt: typeof r.anticipatedAt === 'string' ? r.anticipatedAt : null }
      : {}),
    ...(r.originalExpectedPayDate !== undefined
      ? {
          originalExpectedPayDate:
            typeof r.originalExpectedPayDate === 'string' ? r.originalExpectedPayDate : null,
        }
      : {}),
  };
}

export function normalizeTaxGuidePaymentV24(
  raw: unknown,
  id?: string
): TaxGuidePaymentRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const guideType: TaxGuideType = VALID_TAX_GUIDE_TYPES.has(r.guideType as TaxGuideType)
    ? (r.guideType as TaxGuideType)
    : 'outro';
  const amount = roundMoney(Math.max(0.01, Number(r.amount) || 0.01));
  const paidAt =
    typeof r.paidAt === 'string' && r.paidAt.trim()
      ? r.paidAt.trim().slice(0, 64)
      : new Date().toISOString().slice(0, 10);
  const rawCycle = typeof r.competenceCycleId === 'string' ? r.competenceCycleId.trim() : '';
  const competenceCycleId = /^\d{4}_\d{2}$/.test(rawCycle)
    ? rawCycle
    : `${paidAt.slice(0, 4)}_${paidAt.slice(5, 7)}`;

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    guideType,
    competenceCycleId,
    amount,
    paidAt,
    paidByUid: typeof r.paidByUid === 'string' ? r.paidByUid.trim().slice(0, 128) : '',
    ...(r.notes !== undefined
      ? {
          notes:
            typeof r.notes === 'string' && r.notes.trim() ? r.notes.trim().slice(0, 300) : null,
        }
      : {}),
    createdAt:
      typeof r.createdAt === 'string' && r.createdAt.trim()
        ? r.createdAt.trim().slice(0, 64)
        : new Date().toISOString(),
  };
}

const VALID_EXPENSE_ARCHETYPES = new Set<ExpenseArchetype>([
  'ephemeral_routine',
  'dated_event',
  'durable_turnover',
  'durable_structural',
  'furniture_permanent',
  'furniture_temporary',
  'medical_career_annual',
  'urgent_emergency',
]);

export function normalizeExpenseArchetype(raw: unknown): ExpenseArchetype | undefined {
  if (typeof raw !== 'string') return undefined;
  return VALID_EXPENSE_ARCHETYPES.has(raw as ExpenseArchetype)
    ? (raw as ExpenseArchetype)
    : undefined;
}

export function normalizeSplitRatio(raw: unknown): PartnerSplitRatio | null | undefined {
  if (raw === null) return null;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const aRaw = Number(r.partner1Pct);
  const bRaw = Number(r.partner2Pct);
  if (!Number.isFinite(aRaw) && !Number.isFinite(bRaw)) return undefined;
  const partner1Pct = Number.isFinite(aRaw)
    ? Math.max(0, Math.min(100, Number(aRaw.toFixed(2))))
    : Number((100 - Math.max(0, Math.min(100, bRaw))).toFixed(2));
  const partner2Pct = Number.isFinite(bRaw)
    ? Math.max(0, Math.min(100, Number(bRaw.toFixed(2))))
    : Number((100 - partner1Pct).toFixed(2));
  return { partner1Pct, partner2Pct };
}

export function normalizeHouseholdTransactionV24(
  raw: unknown,
  id?: string
): HouseholdTransaction {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const bucket = VALID_BUCKETS.has(r.bucket as TransactionBucket)
    ? (r.bucket as TransactionBucket)
    : 'routine';
  const archetype = normalizeExpenseArchetype(r.archetype);
  const splitRatio = normalizeSplitRatio(r.splitRatio);

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim().slice(0, 200) : 'Lançamento',
    bucket,
    amount: Math.max(0, roundMoney(Number(r.amount) || 0)),
    date: typeof r.date === 'string' ? r.date : '',
    paidByUid: typeof r.paidByUid === 'string' ? r.paidByUid : '',
    cycleId: typeof r.cycleId === 'string' ? r.cycleId : '',
    ...(r.importHash !== undefined
      ? { importHash: typeof r.importHash === 'string' ? r.importHash : null }
      : {}),
    ...(r.cardId !== undefined ? { cardId: typeof r.cardId === 'string' ? r.cardId : null } : {}),
    ...(r.purchaseDate !== undefined
      ? { purchaseDate: typeof r.purchaseDate === 'string' ? r.purchaseDate : null }
      : {}),
    ...(r.billingCycleId !== undefined
      ? { billingCycleId: typeof r.billingCycleId === 'string' ? r.billingCycleId : null }
      : {}),
    ...(r.dueDate !== undefined ? { dueDate: typeof r.dueDate === 'string' ? r.dueDate : null } : {}),
    ...(archetype ? { archetype } : {}),
    ...(typeof r.isRecurringSubscription === 'boolean'
      ? { isRecurringSubscription: r.isRecurringSubscription }
      : {}),
    ...(r.billReserveId !== undefined
      ? {
          billReserveId:
            typeof r.billReserveId === 'string' && r.billReserveId.trim()
              ? r.billReserveId.trim().slice(0, 128)
              : null,
        }
      : {}),
    ...(splitRatio !== undefined ? { splitRatio } : {}),
  };
}

export function normalizeInstallmentPlanV24(raw: unknown, id?: string): InstallmentPlan {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const currentInstallment = Math.max(1, Math.trunc(Number(r.currentInstallment) || 1));
  const totalInstallments = Math.max(
    currentInstallment,
    Math.trunc(Number(r.totalInstallments) || currentInstallment)
  );
  const archetype = normalizeExpenseArchetype(r.archetype);
  const splitRatio = normalizeSplitRatio(r.splitRatio);

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim().slice(0, 200) : 'Parcela',
    installmentAmount: Math.max(0, roundMoney(Number(r.installmentAmount) || 0)),
    currentInstallment,
    totalInstallments,
    startCycleId: typeof r.startCycleId === 'string' ? r.startCycleId : '',
    endCycleId: typeof r.endCycleId === 'string' ? r.endCycleId : '',
    ...(r.importHash !== undefined
      ? { importHash: typeof r.importHash === 'string' ? r.importHash : null }
      : {}),
    ...(r.cardId !== undefined ? { cardId: typeof r.cardId === 'string' ? r.cardId : null } : {}),
    ...(r.purchaseDate !== undefined
      ? { purchaseDate: typeof r.purchaseDate === 'string' ? r.purchaseDate : null }
      : {}),
    ...(r.billingCycleId !== undefined
      ? { billingCycleId: typeof r.billingCycleId === 'string' ? r.billingCycleId : null }
      : {}),
    ...(r.dueDate !== undefined ? { dueDate: typeof r.dueDate === 'string' ? r.dueDate : null } : {}),
    ...(archetype ? { archetype } : {}),
    ...(r.eventDate !== undefined
      ? { eventDate: typeof r.eventDate === 'string' && r.eventDate.trim() ? r.eventDate.trim().slice(0, 64) : null }
      : {}),
    ...(typeof r.isInternationalEvent === 'boolean'
      ? { isInternationalEvent: r.isInternationalEvent }
      : {}),
    ...(r.cashPriceForArbitrage !== undefined
      ? {
          cashPriceForArbitrage:
            typeof r.cashPriceForArbitrage === 'number' &&
            Number.isFinite(r.cashPriceForArbitrage) &&
            r.cashPriceForArbitrage >= 0
              ? roundMoney(r.cashPriceForArbitrage)
              : null,
        }
      : {}),
    ...(typeof r.isRecurringSubscription === 'boolean'
      ? { isRecurringSubscription: r.isRecurringSubscription }
      : {}),
    ...(splitRatio !== undefined ? { splitRatio } : {}),
  };
}

const VALID_BILL_RESERVE_STATUSES = new Set<BillReserveVaultStatus>(['reserved', 'settled']);
const VALID_PROGRAMMED_PURCHASE_STATUSES = new Set<ProgrammedPurchaseStatus>([
  'saving',
  'ready',
  'purchased',
  'cancelled',
]);

export function normalizeBillReserveVaultEntryV25(
  raw: unknown,
  id?: string
): BillReserveVaultEntry {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const status: BillReserveVaultStatus = VALID_BILL_RESERVE_STATUSES.has(
    r.status as BillReserveVaultStatus
  )
    ? (r.status as BillReserveVaultStatus)
    : 'reserved';

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    cardId:
      typeof r.cardId === 'string' && r.cardId.trim()
        ? r.cardId.trim().slice(0, 128)
        : 'default_card',
    ...(r.expenseId !== undefined
      ? {
          expenseId:
            typeof r.expenseId === 'string' && r.expenseId.trim()
              ? r.expenseId.trim().slice(0, 128)
              : null,
        }
      : {}),
    title:
      typeof r.title === 'string' && r.title.trim()
        ? r.title.trim().slice(0, 200)
        : 'Reserva de Fatura 1x',
    amount: Math.max(0, roundMoney(Number(r.amount) || 0)),
    purchaseDate:
      typeof r.purchaseDate === 'string' && r.purchaseDate.trim()
        ? r.purchaseDate.trim().slice(0, 64)
        : new Date().toISOString().slice(0, 10),
    closingMonth:
      typeof r.closingMonth === 'string' && r.closingMonth.trim()
        ? r.closingMonth.trim().slice(0, 16)
        : new Date().toISOString().slice(0, 7),
    dueDate:
      typeof r.dueDate === 'string' && r.dueDate.trim()
        ? r.dueDate.trim().slice(0, 64)
        : new Date().toISOString().slice(0, 10),
    status,
    ...(r.settledAt !== undefined
      ? {
          settledAt:
            typeof r.settledAt === 'string' && r.settledAt.trim()
              ? r.settledAt.trim().slice(0, 64)
              : null,
        }
      : {}),
    ...(r.paidByUid !== undefined
      ? {
          paidByUid:
            typeof r.paidByUid === 'string' && r.paidByUid.trim()
              ? r.paidByUid.trim().slice(0, 128)
              : null,
        }
      : {}),
    ...(typeof r.createdAt === 'string' && r.createdAt.trim()
      ? { createdAt: r.createdAt.trim().slice(0, 64) }
      : {}),
  };
}

export function normalizeProgrammedPurchaseEnvelopeV25(
  raw: unknown,
  id?: string
): ProgrammedPurchaseEnvelope {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const status: ProgrammedPurchaseStatus = VALID_PROGRAMMED_PURCHASE_STATUSES.has(
    r.status as ProgrammedPurchaseStatus
  )
    ? (r.status as ProgrammedPurchaseStatus)
    : 'saving';

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    title:
      typeof r.title === 'string' && r.title.trim()
        ? r.title.trim().slice(0, 200)
        : 'Compra Programada',
    targetAmount: Math.max(0.01, roundMoney(Number(r.targetAmount) || 0.01)),
    currentAmount: Math.max(0, roundMoney(Number(r.currentAmount) || 0)),
    ...(r.targetDate !== undefined
      ? {
          targetDate:
            typeof r.targetDate === 'string' && r.targetDate.trim()
              ? r.targetDate.trim().slice(0, 64)
              : null,
        }
      : {}),
    ...(typeof r.targetMonths === 'number' && Number.isFinite(r.targetMonths) && r.targetMonths >= 1
      ? { targetMonths: Math.min(120, Math.trunc(r.targetMonths)) }
      : {}),
    monthlyRequiredContribution: Math.max(
      0,
      roundMoney(Number(r.monthlyRequiredContribution) || 0)
    ),
    ...(typeof r.cashDiscountPct === 'number' && Number.isFinite(r.cashDiscountPct)
      ? { cashDiscountPct: Math.max(0, Math.min(100, Number(r.cashDiscountPct.toFixed(2)))) }
      : {}),
    category:
      typeof r.category === 'string' && r.category.trim()
        ? r.category.trim().slice(0, 80)
        : 'outro',
    status,
    ...(r.goalId !== undefined
      ? {
          goalId:
            typeof r.goalId === 'string' && r.goalId.trim()
              ? r.goalId.trim().slice(0, 128)
              : null,
        }
      : {}),
    ...(typeof r.ownerUid === 'string' && r.ownerUid.trim()
      ? { ownerUid: r.ownerUid.trim().slice(0, 128) }
      : {}),
    ...(r.splitRatio &&
    typeof r.splitRatio === 'object' &&
    !Array.isArray(r.splitRatio) &&
    typeof (r.splitRatio as Record<string, unknown>).partner1Pct === 'number' &&
    typeof (r.splitRatio as Record<string, unknown>).partner2Pct === 'number'
      ? {
          splitRatio: {
            partner1Pct: Number((r.splitRatio as Record<string, unknown>).partner1Pct),
            partner2Pct: Number((r.splitRatio as Record<string, unknown>).partner2Pct),
          },
        }
      : {}),
    createdAt:
      typeof r.createdAt === 'string' && r.createdAt.trim()
        ? r.createdAt.trim().slice(0, 64)
        : new Date().toISOString(),
  };
}

export function normalizeCareerCostItem(raw: unknown, id?: string): MedicalCareerCostItem {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const rawCategory = r.category === 'crm_anuidade' ? 'conselho_crm' : r.category;
  const category = VALID_CAREER_COST_CATEGORIES.has(rawCategory as CareerCostCategory)
    ? (rawCategory as CareerCostCategory)
    : 'outro';
  const cadence = VALID_CAREER_COST_CADENCES.has(r.cadence as CareerCostCadence)
    ? (r.cadence as CareerCostCadence)
    : 'annual';
  const amount = Math.max(0, roundMoney(Number(r.amount) || 0));
  const fallbackMonthly =
    cadence === 'monthly' ? amount : cadence === 'annual' ? roundMoney(amount / 12) : 0;
  const monthlyEquivalent =
    typeof r.monthlyEquivalent === 'number' &&
    Number.isFinite(r.monthlyEquivalent) &&
    r.monthlyEquivalent >= 0
      ? roundMoney(r.monthlyEquivalent)
      : fallbackMonthly;

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    ownerUid: typeof r.ownerUid === 'string' ? r.ownerUid.trim() : '',
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim().slice(0, 160) : 'Custo Profissional',
    category,
    cadence,
    amount,
    monthlyEquivalent,
    ...(r.dueMonth !== undefined ? { dueMonth: typeof r.dueMonth === 'string' ? r.dueMonth : null } : {}),
    ...(r.renewalDate !== undefined
      ? { renewalDate: typeof r.renewalDate === 'string' ? r.renewalDate : null }
      : {}),
    ...(typeof r.isDeductible === 'boolean' ? { isDeductible: r.isDeductible } : {}),
    ...(r.notes !== undefined
      ? { notes: typeof r.notes === 'string' ? r.notes.slice(0, 300) : null }
      : {}),
    ...(typeof r.sharedWithCouple === 'boolean' ? { sharedWithCouple: r.sharedWithCouple } : {}),
    active: typeof r.active === 'boolean' ? r.active : true,
  };
}

export function normalizeRuleProposal(raw: unknown, id?: string): SharedRuleProposal {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const status = VALID_PROPOSAL_STATUSES.has(r.status as SharedRuleProposalStatus)
    ? (r.status as SharedRuleProposalStatus)
    : 'pending';

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    proposedByUid: typeof r.proposedByUid === 'string' ? r.proposedByUid.trim() : '',
    targetRuleKey: typeof r.targetRuleKey === 'string' ? r.targetRuleKey.trim().slice(0, 128) : '',
    summary: typeof r.summary === 'string' ? r.summary.trim().slice(0, 300) : '',
    proposedValue:
      r.proposedValue && typeof r.proposedValue === 'object' && !Array.isArray(r.proposedValue)
        ? (r.proposedValue as Record<string, unknown>)
        : {},
    ...(r.previousValue !== undefined
      ? {
          previousValue:
            r.previousValue && typeof r.previousValue === 'object' && !Array.isArray(r.previousValue)
              ? (r.previousValue as Record<string, unknown>)
              : null,
        }
      : {}),
    status,
    ...(r.resolvedByUid !== undefined
      ? { resolvedByUid: typeof r.resolvedByUid === 'string' ? r.resolvedByUid : null }
      : {}),
    ...(r.resolvedAt !== undefined
      ? { resolvedAt: typeof r.resolvedAt === 'string' ? r.resolvedAt : null }
      : {}),
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
  };
}

// =============================================================================
// ETAPA 6 & ETAPA 7 — NORMALIZADORES E PERSISTÊNCIA DOS 3 PILARES (C.1 / D.2)
// =============================================================================

const VALID_POLICY_MODES = new Set<InvestmentPolicyMode>([
  'auto_shield_phases',
  'temporary_focus',
  'emergency_recovery',
]);

const VALID_DREAM_MODES = new Set<DreamDistributionMode>([
  'sequential_priority',
  'weighted',
]);

const VALID_PILLARS = new Set<GoalPillar>(['shield', 'dreams', 'wealth']);

const VALID_REDEMPTION_DESTINATIONS = new Set<GoalRedemptionDestination>([
  'cash_emergency',
  'dream_purchase',
  'wealth_redemption',
]);

const VALID_YIELD_ROUTING_STRATEGIES = new Set<YieldRoutingStrategy>([
  'accelerate_dreams',
  'shield_first',
  'proportional',
]);

const VALID_POT_MODES = new Set<InvestmentPotMode>([
  'three_real_pots',
  'unified_daily_liquidity',
  'multi_vehicle',
]);

const VALID_DREAM_LAYERS = new Set<DreamLiquidityLayer>([
  'short_term_d0',
  'medium_term_fixed',
]);

export function normalizeInvestmentPolicy(
  raw: unknown
): InvestmentAllocationPolicy | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const mode: InvestmentPolicyMode = VALID_POLICY_MODES.has(r.mode as InvestmentPolicyMode)
    ? (r.mode as InvestmentPolicyMode)
    : 'auto_shield_phases';
  const dreamDistributionMode: DreamDistributionMode = VALID_DREAM_MODES.has(
    r.dreamDistributionMode as DreamDistributionMode
  )
    ? (r.dreamDistributionMode as DreamDistributionMode)
    : 'sequential_priority';
  const yieldRoutingStrategy: YieldRoutingStrategy = VALID_YIELD_ROUTING_STRATEGIES.has(
    r.yieldRoutingStrategy as YieldRoutingStrategy
  )
    ? (r.yieldRoutingStrategy as YieldRoutingStrategy)
    : 'accelerate_dreams';
  const potMode: InvestmentPotMode = VALID_POT_MODES.has(r.potMode as InvestmentPotMode)
    ? (r.potMode as InvestmentPotMode)
    : 'three_real_pots';

  let customRatios: InvestmentAllocationPolicy['customRatios'] = null;
  if (r.customRatios && typeof r.customRatios === 'object' && !Array.isArray(r.customRatios)) {
    const cr = r.customRatios as Record<string, unknown>;
    customRatios = {
      shield: clampRate(Number(cr.shield) || 0),
      dreams: clampRate(Number(cr.dreams) || 0),
      wealth: clampRate(Number(cr.wealth) || 0),
    };
  }

  let costExpansionSplit: InvestmentAllocationPolicy['costExpansionSplit'] = null;
  if (
    r.costExpansionSplit &&
    typeof r.costExpansionSplit === 'object' &&
    !Array.isArray(r.costExpansionSplit)
  ) {
    const ce = r.costExpansionSplit as Record<string, unknown>;
    costExpansionSplit = {
      shield: clampRate(Number(ce.shield) || 0),
      dreams: clampRate(Number(ce.dreams) || 0),
      wealth: clampRate(Number(ce.wealth) || 0),
    };
  }

  let expectedAnnualNetYieldPct: InvestmentAllocationPolicy['expectedAnnualNetYieldPct'] = null;
  if (
    r.expectedAnnualNetYieldPct &&
    typeof r.expectedAnnualNetYieldPct === 'object' &&
    !Array.isArray(r.expectedAnnualNetYieldPct)
  ) {
    const ey = r.expectedAnnualNetYieldPct as Record<string, unknown>;
    const clampPct = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Number(n.toFixed(2)))) : fallback;
    };
    expectedAnnualNetYieldPct = {
      shield: clampPct(ey.shield, 10.5),
      dreams: clampPct(ey.dreams, 10.5),
      wealth: clampPct(ey.wealth, 11.5),
    };
  }

  let wealthCpfSplitTarget: InvestmentAllocationPolicy['wealthCpfSplitTarget'] = null;
  if (
    r.wealthCpfSplitTarget &&
    typeof r.wealthCpfSplitTarget === 'object' &&
    !Array.isArray(r.wealthCpfSplitTarget)
  ) {
    const wc = r.wealthCpfSplitTarget as Record<string, unknown>;
    const a = Number(wc.partnerAPct);
    const b = Number(wc.partnerBPct);
    wealthCpfSplitTarget = {
      partnerAPct: Number.isFinite(a) ? Math.max(0, Math.min(100, Number(a.toFixed(2)))) : 50,
      partnerBPct: Number.isFinite(b) ? Math.max(0, Math.min(100, Number(b.toFixed(2)))) : 50,
    };
  }

  let wealthAssetClasses: WealthAssetClassTarget[] | null = null;
  if (Array.isArray(r.wealthAssetClasses)) {
    wealthAssetClasses = r.wealthAssetClasses
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .slice(0, 20)
      .map((item) => ({
        assetClass:
          typeof item.assetClass === 'string' && item.assetClass.trim()
            ? item.assetClass.trim().slice(0, 80)
            : 'Classe',
        targetPct: Number.isFinite(Number(item.targetPct))
          ? Math.max(0, Math.min(100, Number(Number(item.targetPct).toFixed(2))))
          : 0,
        currentPct: Number.isFinite(Number(item.currentPct))
          ? Math.max(0, Math.min(100, Number(Number(item.currentPct).toFixed(2))))
          : 0,
      }));
  }

  const parseRatioTriple = (
    rawTriple: unknown,
    fallback: PillarRatioTriple
  ): PillarRatioTriple => {
    if (!rawTriple || typeof rawTriple !== 'object' || Array.isArray(rawTriple)) {
      return { ...fallback };
    }
    const t = rawTriple as Record<string, unknown>;
    const s = Math.max(0, clampRate(Number(t.shield) || 0));
    const d = Math.max(0, clampRate(Number(t.dreams) || 0));
    const w = Math.max(0, clampRate(Number(t.wealth) || 0));
    const sum = s + d + w;
    if (sum <= 0) return { ...fallback };
    return {
      shield: Number((s / sum).toFixed(4)),
      dreams: Number((d / sum).toFixed(4)),
      wealth: Number((w / sum).toFixed(4)),
    };
  };

  let phaseRatios: PhaseRatiosConfig | null = null;
  if (r.phaseRatios && typeof r.phaseRatios === 'object' && !Array.isArray(r.phaseRatios)) {
    const pr = r.phaseRatios as Record<string, unknown>;
    phaseRatios = {
      phaseA: parseRatioTriple(pr.phaseA, { shield: 1, dreams: 0, wealth: 0 }),
      phaseB: parseRatioTriple(pr.phaseB, { shield: 0.5, dreams: 0.25, wealth: 0.25 }),
      phaseC: parseRatioTriple(pr.phaseC, { shield: 0, dreams: 0.75, wealth: 0.25 }),
    };
  }

  return {
    mode,
    dreamDistributionMode,
    yieldRoutingStrategy,
    potMode,
    ...(r.potInstitutionLabel !== undefined
      ? {
          potInstitutionLabel:
            typeof r.potInstitutionLabel === 'string' && r.potInstitutionLabel.trim()
              ? r.potInstitutionLabel.trim().slice(0, 120)
              : null,
        }
      : {}),
    temporaryFocusGoalId:
      typeof r.temporaryFocusGoalId === 'string' && r.temporaryFocusGoalId.trim()
        ? r.temporaryFocusGoalId.trim().slice(0, 128)
        : null,
    temporaryFocusRatio:
      typeof r.temporaryFocusRatio === 'number' && Number.isFinite(r.temporaryFocusRatio)
        ? clampRate(r.temporaryFocusRatio, 0.1, 1)
        : null,
    temporaryFocusReason:
      typeof r.temporaryFocusReason === 'string' && r.temporaryFocusReason.trim()
        ? r.temporaryFocusReason.trim().slice(0, 300)
        : null,
    ...(typeof r.autoDisableFocusOnCompletion === 'boolean'
      ? { autoDisableFocusOnCompletion: r.autoDisableFocusOnCompletion }
      : {}),
    ...(phaseRatios !== null ? { phaseRatios } : {}),
    ...(customRatios !== null ? { customRatios } : {}),
    ...(costExpansionSplit !== null ? { costExpansionSplit } : {}),
    ...(expectedAnnualNetYieldPct !== null ? { expectedAnnualNetYieldPct } : {}),
    ...(wealthCpfSplitTarget !== null ? { wealthCpfSplitTarget } : {}),
    ...(wealthAssetClasses !== null ? { wealthAssetClasses } : {}),
    updatedAt:
      typeof r.updatedAt === 'string' && r.updatedAt.trim()
        ? r.updatedAt.trim().slice(0, 64)
        : new Date().toISOString(),
  };
}

export function normalizeGoalV24(raw: unknown, id?: string): Goal {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const pillar: GoalPillar = VALID_PILLARS.has(r.pillar as GoalPillar)
    ? (r.pillar as GoalPillar)
    : 'dreams';
  const targetAmount = roundMoney(Math.max(1, Number(r.targetAmount) || 1));
  const currentAmount = roundMoney(Math.max(0, Number(r.currentAmount) || 0));
  const principal =
    typeof r.totalPrincipalContributed === 'number' &&
    Number.isFinite(r.totalPrincipalContributed) &&
    r.totalPrincipalContributed >= 0
      ? roundMoney(r.totalPrincipalContributed)
      : currentAmount;
  const yieldEarned =
    typeof r.totalYieldEarned === 'number' && Number.isFinite(r.totalYieldEarned)
      ? roundMoney(r.totalYieldEarned)
      : roundMoney(currentAmount - principal);

  let custodyByPartner: Record<string, number> | null | undefined;
  if (r.custodyByPartner === null) {
    custodyByPartner = null;
  } else if (
    r.custodyByPartner &&
    typeof r.custodyByPartner === 'object' &&
    !Array.isArray(r.custodyByPartner)
  ) {
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.custodyByPartner as Record<string, unknown>).slice(0, 4)) {
      const cleanKey = k.trim().slice(0, 128);
      if (cleanKey && typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        cleaned[cleanKey] = roundMoney(v);
      }
    }
    custodyByPartner = cleaned;
  }

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    title:
      typeof r.title === 'string' && r.title.trim()
        ? r.title.trim().slice(0, 160)
        : 'Objetivo',
    pillar,
    targetAmount,
    currentAmount,
    deadline: typeof r.deadline === 'string' && r.deadline.trim() ? r.deadline.trim() : null,
    autoAllocateWeight:
      typeof r.autoAllocateWeight === 'number' && Number.isFinite(r.autoAllocateWeight)
        ? Math.max(0, Math.min(1000, r.autoAllocateWeight))
        : 25,
    ...(typeof r.isSystemVault === 'boolean' ? { isSystemVault: r.isSystemVault } : {}),
    totalPrincipalContributed: principal,
    totalYieldEarned: yieldEarned,
    ...(typeof r.priorityOrder === 'number' && Number.isFinite(r.priorityOrder) && r.priorityOrder >= 0
      ? { priorityOrder: Math.trunc(r.priorityOrder) }
      : {}),
    ...(r.lastMarkToMarketAt !== undefined
      ? {
          lastMarkToMarketAt:
            typeof r.lastMarkToMarketAt === 'string' && r.lastMarkToMarketAt.trim()
              ? r.lastMarkToMarketAt.trim()
              : null,
        }
      : {}),
    ...(r.dreamLiquidityLayer !== undefined
      ? {
          dreamLiquidityLayer: VALID_DREAM_LAYERS.has(r.dreamLiquidityLayer as DreamLiquidityLayer)
            ? (r.dreamLiquidityLayer as DreamLiquidityLayer)
            : null,
        }
      : {}),
    ...(typeof r.adjustForIpca === 'boolean' ? { adjustForIpca: r.adjustForIpca } : {}),
    ...(r.annualIpcaRatePct !== undefined
      ? {
          annualIpcaRatePct:
            typeof r.annualIpcaRatePct === 'number' && Number.isFinite(r.annualIpcaRatePct)
              ? Math.max(0, Math.min(100, Number(r.annualIpcaRatePct.toFixed(2))))
              : null,
        }
      : {}),
    ...(custodyByPartner !== undefined ? { custodyByPartner } : {}),
  };
}

export function normalizeGoalRedemption(raw: unknown, id?: string): GoalRedemption {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const pillar: GoalPillar = VALID_PILLARS.has(r.pillar as GoalPillar)
    ? (r.pillar as GoalPillar)
    : 'shield';
  const destination: GoalRedemptionDestination = VALID_REDEMPTION_DESTINATIONS.has(
    r.destination as GoalRedemptionDestination
  )
    ? (r.destination as GoalRedemptionDestination)
    : 'cash_emergency';

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    goalId: typeof r.goalId === 'string' ? r.goalId.trim() : '',
    pillar,
    amount: Math.max(0, roundMoney(Number(r.amount) || 0)),
    reason: typeof r.reason === 'string' ? r.reason.trim().slice(0, 300) : '',
    destination,
    isEmergencyFloorBreach: Boolean(r.isEmergencyFloorBreach),
    ...(typeof r.opportunityCost30y === 'number' && Number.isFinite(r.opportunityCost30y)
      ? { opportunityCost30y: Math.max(0, roundMoney(r.opportunityCost30y)) }
      : {}),
    redeemedByUid: typeof r.redeemedByUid === 'string' ? r.redeemedByUid.trim() : '',
    date: typeof r.date === 'string' ? r.date : '',
    cycleId: typeof r.cycleId === 'string' ? r.cycleId : '',
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
  };
}

export function normalizeInternalPillarTransfer(
  raw: unknown,
  id?: string
): InternalPillarTransfer {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const resolvedId = id ?? (typeof r.id === 'string' ? r.id : undefined);
  const fromPillar: GoalPillar = VALID_PILLARS.has(r.fromPillar as GoalPillar)
    ? (r.fromPillar as GoalPillar)
    : 'shield';
  const toPillar: GoalPillar = VALID_PILLARS.has(r.toPillar as GoalPillar)
    ? (r.toPillar as GoalPillar)
    : 'dreams';

  return {
    ...(resolvedId ? { id: resolvedId } : {}),
    fromGoalId: typeof r.fromGoalId === 'string' ? r.fromGoalId.trim() : '',
    toGoalId: typeof r.toGoalId === 'string' ? r.toGoalId.trim() : '',
    fromPillar,
    toPillar,
    amount: Math.max(0, roundMoney(Number(r.amount) || 0)),
    ...(r.reason !== undefined
      ? { reason: typeof r.reason === 'string' ? r.reason.trim().slice(0, 300) : null }
      : {}),
    transferredByUid: typeof r.transferredByUid === 'string' ? r.transferredByUid.trim() : '',
    date: typeof r.date === 'string' ? r.date : '',
    cycleId: typeof r.cycleId === 'string' ? r.cycleId : '',
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
  };
}

export function clearV23LocalStorageCache(uid?: string | null): void {
  if (typeof localStorage === 'undefined') return;
  const candidateKeys = new Set<string>([
    'junto_v23_workspace_v1:local',
    'junto_v23_workspace_v1:guest-default-user',
    ...(uid ? [`junto_v23_workspace_v1:${uid}`] : []),
  ]);

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('junto_v23_workspace_v1:')) {
        if (!uid || k.endsWith(`:${uid}`) || k.endsWith(':local') || k.endsWith(':guest-default-user')) {
          candidateKeys.add(k);
        }
      }
    }
    for (const key of candidateKeys) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

function serializeGoalDocRecord(goal: Goal): Record<string, unknown> {
  const currentAmount = roundMoney(Math.max(0, goal.currentAmount || 0));
  const principal = roundMoney(Math.max(0, goal.totalPrincipalContributed ?? currentAmount));
  const yieldEarned = roundMoney(goal.totalYieldEarned ?? currentAmount - principal);
  return {
    title: goal.title.slice(0, 160),
    pillar: goal.pillar,
    targetAmount: roundMoney(Math.max(1, goal.targetAmount)),
    currentAmount,
    deadline: goal.deadline ?? null,
    autoAllocateWeight: Number.isFinite(goal.autoAllocateWeight) ? goal.autoAllocateWeight : 25,
    ...(typeof goal.isSystemVault === 'boolean' ? { isSystemVault: goal.isSystemVault } : {}),
    totalPrincipalContributed: principal,
    totalYieldEarned: yieldEarned,
    ...(goal.priorityOrder !== undefined ? { priorityOrder: goal.priorityOrder } : {}),
    ...(goal.lastMarkToMarketAt !== undefined
      ? { lastMarkToMarketAt: goal.lastMarkToMarketAt ?? null }
      : {}),
    ...(goal.dreamLiquidityLayer !== undefined
      ? { dreamLiquidityLayer: goal.dreamLiquidityLayer ?? null }
      : {}),
    ...(typeof goal.adjustForIpca === 'boolean' ? { adjustForIpca: goal.adjustForIpca } : {}),
    ...(goal.annualIpcaRatePct !== undefined
      ? { annualIpcaRatePct: goal.annualIpcaRatePct ?? null }
      : {}),
    ...(goal.custodyByPartner !== undefined
      ? { custodyByPartner: goal.custodyByPartner ?? null }
      : {}),
  };
}

export function resolveContributionGoalTarget(
  goalId: string,
  goalsPool: Goal[]
): Goal | null {
  const cleanId = (goalId || '').trim();
  if (!cleanId || goalsPool.length === 0) return null;
  const exact = goalsPool.find((g) => g.id === cleanId);
  if (exact) return exact;

  if (
    cleanId === 'goal_escudo_principal' ||
    cleanId === SYSTEM_SHIELD_VAULT_ID ||
    cleanId.includes('escudo') ||
    cleanId.includes('shield')
  ) {
    return (
      goalsPool.find((g) => g.id === SYSTEM_SHIELD_VAULT_ID) ||
      goalsPool.find((g) => g.pillar === 'shield') ||
      null
    );
  }

  if (
    cleanId === 'goal_liberdade' ||
    cleanId === 'freedom_block' ||
    cleanId === 'goal-wealth' ||
    cleanId === SYSTEM_WEALTH_VAULT_ID ||
    cleanId.includes('wealth')
  ) {
    return (
      goalsPool.find((g) => g.id === SYSTEM_WEALTH_VAULT_ID) ||
      goalsPool.find((g) => g.pillar === 'wealth') ||
      null
    );
  }

  return null;
}

function serializeGoalContributionRecord(contrib: Omit<GoalContribution, 'id'>): Record<string, unknown> {
  return {
    goalId: contrib.goalId,
    amount: roundMoney(contrib.amount),
    source: contrib.source,
    contributorUid: contrib.contributorUid ?? null,
    ...(contrib.programmedPurchaseId !== undefined
      ? {
          programmedPurchaseId:
            typeof contrib.programmedPurchaseId === 'string' && contrib.programmedPurchaseId.trim()
              ? contrib.programmedPurchaseId.trim().slice(0, 128)
              : null,
        }
      : {}),
    date: contrib.date,
    cycleId: contrib.cycleId,
    ...(contrib.note !== undefined
      ? {
          note:
            typeof contrib.note === 'string' && contrib.note.trim()
              ? contrib.note.trim().slice(0, 300)
              : null,
        }
      : {}),
  };
}

export async function updateGoalContribution(params: {
  householdId: string;
  contribId: string;
  previousContrib: GoalContribution;
  nextContrib: Omit<GoalContribution, 'id'>;
  oldGoal?: Goal | null;
  newGoal?: Goal | null;
  goalsPool?: Goal[];
  writer?: PersistenceWriter;
}): Promise<{ writtenPaths: string[] }> {
  const writer = params.writer ?? createFirestoreWriter();
  const hid = params.householdId.trim();
  const writtenPaths: string[] = [];

  const resolvedOldGoal =
    params.oldGoal ??
    (params.goalsPool
      ? resolveContributionGoalTarget(params.previousContrib.goalId, params.goalsPool)
      : null);
  const resolvedNewGoal =
    params.newGoal ??
    (params.goalsPool
      ? resolveContributionGoalTarget(params.nextContrib.goalId, params.goalsPool)
      : null);

  const contribPath = `households/${hid}/goal_contributions/${params.contribId}`;
  await writer.setDocData(contribPath, serializeGoalContributionRecord(params.nextContrib));
  writtenPaths.push(contribPath);

  if (
    resolvedOldGoal?.id &&
    resolvedNewGoal?.id &&
    resolvedOldGoal.id !== resolvedNewGoal.id
  ) {
    const oldNextAmount = roundMoney(
      Math.max(0, (resolvedOldGoal.currentAmount || 0) - params.previousContrib.amount)
    );
    const oldNextPrincipal = roundMoney(
      Math.max(
        0,
        (resolvedOldGoal.totalPrincipalContributed ?? resolvedOldGoal.currentAmount ?? 0) -
          params.previousContrib.amount
      )
    );
    const oldPath = `households/${hid}/goals/${resolvedOldGoal.id}`;
    await writer.setDocData(
      oldPath,
      serializeGoalDocRecord({
        ...resolvedOldGoal,
        currentAmount: oldNextAmount,
        totalPrincipalContributed: oldNextPrincipal,
        totalYieldEarned: roundMoney(oldNextAmount - oldNextPrincipal),
      })
    );
    writtenPaths.push(oldPath);

    const newNextAmount = roundMoney(
      Math.max(0, (resolvedNewGoal.currentAmount || 0) + params.nextContrib.amount)
    );
    const newNextPrincipal = roundMoney(
      Math.max(
        0,
        (resolvedNewGoal.totalPrincipalContributed ?? resolvedNewGoal.currentAmount ?? 0) +
          params.nextContrib.amount
      )
    );
    const newPath = `households/${hid}/goals/${resolvedNewGoal.id}`;
    await writer.setDocData(
      newPath,
      serializeGoalDocRecord({
        ...resolvedNewGoal,
        currentAmount: newNextAmount,
        totalPrincipalContributed: newNextPrincipal,
        totalYieldEarned: roundMoney(newNextAmount - newNextPrincipal),
      })
    );
    writtenPaths.push(newPath);
  } else {
    const targetGoal = resolvedNewGoal || resolvedOldGoal;
    if (targetGoal?.id) {
      const delta = roundMoney(params.nextContrib.amount - params.previousContrib.amount);
      const nextAmount = roundMoney(Math.max(0, (targetGoal.currentAmount || 0) + delta));
      const nextPrincipal = roundMoney(
        Math.max(
          0,
          (targetGoal.totalPrincipalContributed ?? targetGoal.currentAmount ?? 0) + delta
        )
      );
      const goalPath = `households/${hid}/goals/${targetGoal.id}`;
      await writer.setDocData(
        goalPath,
        serializeGoalDocRecord({
          ...targetGoal,
          currentAmount: nextAmount,
          totalPrincipalContributed: nextPrincipal,
          totalYieldEarned: roundMoney(nextAmount - nextPrincipal),
        })
      );
      writtenPaths.push(goalPath);
    }
  }

  return { writtenPaths };
}

export async function deleteGoalContribution(params: {
  householdId: string;
  contribId: string;
  contrib: GoalContribution;
  goal?: Goal | null;
  goalsPool?: Goal[];
  writer?: PersistenceWriter;
}): Promise<{ writtenPaths: string[] }> {
  const writer = params.writer ?? createFirestoreWriter();
  const hid = params.householdId.trim();
  const writtenPaths: string[] = [];

  const resolvedGoal =
    params.goal ??
    (params.goalsPool
      ? resolveContributionGoalTarget(params.contrib.goalId, params.goalsPool)
      : null);

  const contribPath = `households/${hid}/goal_contributions/${params.contribId}`;
  if (writer.deleteDocData) {
    await writer.deleteDocData(contribPath);
  }
  writtenPaths.push(contribPath);

  if (resolvedGoal?.id) {
    const nextAmount = roundMoney(Math.max(0, (resolvedGoal.currentAmount || 0) - params.contrib.amount));
    const nextPrincipal = roundMoney(
      Math.max(
        0,
        (resolvedGoal.totalPrincipalContributed ?? resolvedGoal.currentAmount ?? 0) -
          params.contrib.amount
      )
    );
    const goalPath = `households/${hid}/goals/${resolvedGoal.id}`;
    await writer.setDocData(
      goalPath,
      serializeGoalDocRecord({
        ...resolvedGoal,
        currentAmount: nextAmount,
        totalPrincipalContributed: nextPrincipal,
        totalYieldEarned: roundMoney(nextAmount - nextPrincipal),
      })
    );
    writtenPaths.push(goalPath);
  }

  return { writtenPaths };
}

export async function saveInvestmentAllocationPolicy(params: {
  householdId: string;
  householdConfig: HouseholdConfig;
  policy: InvestmentAllocationPolicy;
  shieldRecoveryMode?: boolean;
  writer?: PersistenceWriter;
}): Promise<{ writtenPaths: string[]; updatedConfig: HouseholdConfig }> {
  const writer = params.writer ?? createFirestoreWriter();
  const hid = params.householdId.trim();
  const normalizedPolicy = normalizeInvestmentPolicy(params.policy) || {
    mode: 'auto_shield_phases',
    dreamDistributionMode: 'sequential_priority',
    yieldRoutingStrategy: 'accelerate_dreams',
    potMode: 'three_real_pots',
    updatedAt: new Date().toISOString(),
  };
  const nextRecovery =
    params.shieldRecoveryMode !== undefined
      ? params.shieldRecoveryMode
      : params.householdConfig.shieldRecoveryMode ?? false;

  const updatedConfig: HouseholdConfig = {
    ...resolveHouseholdConfig(params.householdConfig),
    id: hid,
    investmentPolicy: normalizedPolicy,
    shieldRecoveryMode: nextRecovery,
  };

  const hhPath = `households/${hid}`;
  await writer.setDocData(hhPath, {
    ...updatedConfig,
  });

  return {
    writtenPaths: [hhPath],
    updatedConfig,
  };
}

export async function recordMarkToMarketBalance(params: {
  householdId: string;
  goal: Goal;
  newMarketBalance: number;
  date?: string;
  writer?: PersistenceWriter;
}): Promise<MarkToMarketResult & { writtenPaths: string[] }> {
  const writer = params.writer ?? createFirestoreWriter();
  const hid = params.householdId.trim();
  const goalId = params.goal.id;
  if (!goalId) throw new Error('ID do cofre/objetivo obrigatório para marcação a mercado.');

  const result = recordInvestmentMarkToMarket(params.goal, params.newMarketBalance, params.date);
  const goalPath = `households/${hid}/goals/${goalId}`;
  await writer.setDocData(goalPath, serializeGoalDocRecord(result.updatedGoal));

  return {
    ...result,
    writtenPaths: [goalPath],
  };
}

export async function recordUnifiedPotMarkToMarketPersistence(params: {
  householdId: string;
  goals: Goal[];
  newConsolidatedMarketBalance: number;
  shieldHealth: ShieldHealthResult;
  policy?: Partial<InvestmentAllocationPolicy> | null;
  date?: string;
  writer?: PersistenceWriter;
}): Promise<UnifiedPotMarkToMarketResult & { writtenPaths: string[] }> {
  const writer = params.writer ?? createFirestoreWriter();
  const hid = params.householdId.trim();
  const result = recordUnifiedPotMarkToMarket(
    params.goals,
    params.newConsolidatedMarketBalance,
    params.shieldHealth,
    params.policy,
    params.date
  );

  const writtenPaths: string[] = [];
  for (const g of result.updatedGoals) {
    if (!g.id) continue;
    const goalPath = `households/${hid}/goals/${g.id}`;
    await writer.setDocData(goalPath, serializeGoalDocRecord(g));
    writtenPaths.push(goalPath);
  }

  return {
    ...result,
    writtenPaths,
  };
}

export async function recordSinglePotMarkToMarket(params: {
  householdId: string;
  goals: Goal[];
  targetPot: GoalPillar;
  newMarketBalance: number;
  shieldHealth: ShieldHealthResult;
  policy?: Partial<InvestmentAllocationPolicy> | null;
  date?: string;
  writer?: PersistenceWriter;
}): Promise<PotMarkToMarketResult & { writtenPaths: string[] }> {
  const writer = params.writer ?? createFirestoreWriter();
  const hid = params.householdId.trim();
  const result = recordPotMarkToMarket(
    params.goals,
    params.targetPot,
    params.newMarketBalance,
    params.shieldHealth,
    params.policy,
    params.date
  );

  const writtenPaths: string[] = [];
  for (const g of result.updatedGoals) {
    if (!g.id) continue;
    const goalPath = `households/${hid}/goals/${g.id}`;
    await writer.setDocData(goalPath, serializeGoalDocRecord(g));
    writtenPaths.push(goalPath);
  }

  return {
    ...result,
    writtenPaths,
  };
}

export async function recordGoalRedemption(params: {
  householdId: string;
  goal: Goal;
  amount: number;
  reason: string;
  destination?: GoalRedemptionDestination;
  redeemedByUid: string;
  date: string;
  cycleId: string;
  shieldMetrics?: ShieldMetricsResult | ShieldHealthResult;
  confirmedEmergency?: boolean;
  householdConfig?: HouseholdConfig;
  redemptionId?: string;
  writer?: PersistenceWriter;
}): Promise<ExecuteGoalRedemptionResult & { redemptionId: string; writtenPaths: string[] }> {
  const writer = params.writer ?? createFirestoreWriter();
  const hid = params.householdId.trim();
  const goalId = params.goal.id;
  if (!goalId) throw new Error('ID do cofre/objetivo obrigatório para resgate.');

  const result = executeGoalRedemption({
    goal: params.goal,
    amount: params.amount,
    reason: params.reason,
    destination: params.destination,
    redeemedByUid: params.redeemedByUid,
    date: params.date,
    cycleId: params.cycleId,
    shieldMetrics: params.shieldMetrics,
    confirmedEmergency: params.confirmedEmergency,
  });

  const redemptionId =
    params.redemptionId || `redeem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const goalPath = `households/${hid}/goals/${goalId}`;
  const redemptionPath = `households/${hid}/goal_redemptions/${redemptionId}`;
  const writtenPaths: string[] = [];

  await writer.setDocData(goalPath, serializeGoalDocRecord(result.updatedGoal));
  writtenPaths.push(goalPath);

  const r = result.redemptionRecord;
  await writer.setDocData(redemptionPath, {
    goalId: r.goalId,
    pillar: r.pillar,
    amount: r.amount,
    reason: r.reason,
    destination: r.destination,
    isEmergencyFloorBreach: r.isEmergencyFloorBreach,
    ...(r.opportunityCost30y !== undefined ? { opportunityCost30y: r.opportunityCost30y } : {}),
    redeemedByUid: r.redeemedByUid,
    date: r.date,
    cycleId: r.cycleId,
    createdAt: r.createdAt,
  });
  writtenPaths.push(redemptionPath);

  if (result.triggerShieldRecoveryMode && params.householdConfig) {
    const hhPath = `households/${hid}`;
    const resolved = resolveHouseholdConfig(params.householdConfig);
    await writer.setDocData(hhPath, {
      ...resolved,
      id: hid,
      shieldRecoveryMode: true,
      investmentPolicy: {
        mode: 'emergency_recovery',
        dreamDistributionMode:
          resolved.investmentPolicy?.dreamDistributionMode ?? 'sequential_priority',
        temporaryFocusGoalId: null,
        temporaryFocusRatio: null,
        temporaryFocusReason: null,
        updatedAt: new Date().toISOString(),
      },
    });
    writtenPaths.push(hhPath);
  }

  return {
    ...result,
    redemptionId,
    writtenPaths,
  };
}

export async function recordInternalPillarTransfer(params: {
  householdId: string;
  fromGoal: Goal;
  toGoal: Goal;
  amount: number;
  reason?: string;
  transferredByUid: string;
  date: string;
  cycleId: string;
  shieldMetrics?: ShieldMetricsResult | ShieldHealthResult;
  confirmedBelowFloor?: boolean;
  transferId?: string;
  writer?: PersistenceWriter;
}): Promise<ExecuteInternalPillarTransferResult & { transferId: string; writtenPaths: string[] }> {
  const writer = params.writer ?? createFirestoreWriter();
  const hid = params.householdId.trim();
  const fromId = params.fromGoal.id;
  const toId = params.toGoal.id;
  if (!fromId || !toId) {
    throw new Error('IDs de origem e destino obrigatórios para remanejamento.');
  }

  const result = executeInternalPillarTransfer({
    fromGoal: params.fromGoal,
    toGoal: params.toGoal,
    amount: params.amount,
    reason: params.reason,
    transferredByUid: params.transferredByUid,
    date: params.date,
    cycleId: params.cycleId,
    shieldMetrics: params.shieldMetrics,
    confirmedBelowFloor: params.confirmedBelowFloor,
  });

  const transferId =
    params.transferId || `ptrans_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const fromPath = `households/${hid}/goals/${fromId}`;
  const toPath = `households/${hid}/goals/${toId}`;
  const transferPath = `households/${hid}/pillar_transfers/${transferId}`;

  await writer.setDocData(fromPath, serializeGoalDocRecord(result.updatedFromGoal));
  await writer.setDocData(toPath, serializeGoalDocRecord(result.updatedToGoal));
  const t = result.transferRecord;
  await writer.setDocData(transferPath, {
    fromGoalId: t.fromGoalId,
    toGoalId: t.toGoalId,
    fromPillar: t.fromPillar,
    toPillar: t.toPillar,
    amount: t.amount,
    ...(t.reason !== undefined ? { reason: t.reason } : {}),
    transferredByUid: t.transferredByUid,
    date: t.date,
    cycleId: t.cycleId,
    createdAt: t.createdAt,
  });

  return {
    ...result,
    transferId,
    writtenPaths: [fromPath, toPath, transferPath],
  };
}
