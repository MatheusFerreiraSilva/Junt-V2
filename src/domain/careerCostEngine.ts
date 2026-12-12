import type {
  CareerCostCadence,
  CareerCostCategory,
  ExpenseItem,
  HouseholdTransaction,
  MedicalCareerCostCategoryBreakdown,
  MedicalCareerCostItem,
  MedicalCareerCostSummary,
} from '../types/finance';

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export const CAREER_COST_CATEGORY_LABELS: Record<CareerCostCategory, string> = {
  conselho_crm: 'CRM & Anuidade do Conselho',
  seguro_rc: 'Seguro de Responsabilidade Civil Médica',
  contabilidade_pj: 'Contabilidade & CNPJ Médico',
  sociedade_medica: 'Sociedade / Associação Médica',
  educacao_congresso: 'Congressos, Cursos & Educação Médica',
  residencia_prova: 'Prova de Título / Residência',
  equipamento: 'Equipamentos & Jalecos / Estetoscópio',
  outro: 'Outros Custos da Carreira',
};

export const CAREER_COST_CADENCE_LABELS: Record<CareerCostCadence, string> = {
  monthly: 'Mensal',
  annual: 'Anual (Provisionado 1/12)',
  one_time: 'Pontual',
};

export function calculateCareerCostMonthlyEquivalent(
  amount: number,
  cadence: CareerCostCadence
): number {
  const safe = Math.max(0, roundMoney(Number(amount) || 0));
  if (cadence === 'monthly') return safe;
  if (cadence === 'annual') return roundMoney(safe / 12);
  return 0;
}

export interface MedicalCareerCostPreset {
  key: string;
  title: string;
  category: CareerCostCategory;
  cadence: CareerCostCadence;
  suggestedAmount: number;
  isDeductible: boolean;
  notes: string;
}

export const MEDICAL_CAREER_COST_PRESETS: MedicalCareerCostPreset[] = [
  {
    key: 'conselho_crm',
    title: 'Anuidade CRM (CFM)',
    category: 'conselho_crm',
    cadence: 'annual',
    suggestedAmount: 902,
    isDeductible: true,
    notes: 'Provisionamento mensal 1/12 para quitação à vista com desconto.',
  },
  {
    key: 'seguro_rc',
    title: 'Seguro Responsabilidade Civil Médica',
    category: 'seguro_rc',
    cadence: 'annual',
    suggestedAmount: 2400,
    isDeductible: true,
    notes: 'Cobertura anual de responsabilidade civil profissional.',
  },
  {
    key: 'contabilidade_pj',
    title: 'Contabilidade Médica & Taxa PJ',
    category: 'contabilidade_pj',
    cadence: 'monthly',
    suggestedAmount: 450,
    isDeductible: true,
    notes: 'Mensalidade contábil, certificado digital e emissão de NF.',
  },
  {
    key: 'sociedade_medica',
    title: 'Anuidade Sociedade de Especialidade',
    category: 'sociedade_medica',
    cadence: 'annual',
    suggestedAmount: 1100,
    isDeductible: true,
    notes: 'Manutenção de filiação anual em sociedade médica.',
  },
  {
    key: 'congresso_acls',
    title: 'Congressos, ACLS / PALS & Atualização',
    category: 'educacao_congresso',
    cadence: 'annual',
    suggestedAmount: 3600,
    isDeductible: true,
    notes: 'Reserva mensal 1/12 para congressos e certificações médicas.',
  },
  {
    key: 'prova_titulo',
    title: 'Prova de Título / Preparatório R+',
    category: 'residencia_prova',
    cadence: 'annual',
    suggestedAmount: 3000,
    isDeductible: false,
    notes: 'Reserva anual fracionada para taxa de inscrição e curso.',
  },
];

export function buildDefaultMedicalCareerCostPresets(
  ownerUid: string
): MedicalCareerCostItem[] {
  return MEDICAL_CAREER_COST_PRESETS.map((preset) => ({
    ownerUid,
    title: preset.title,
    category: preset.category,
    cadence: preset.cadence,
    amount: preset.suggestedAmount,
    monthlyEquivalent: calculateCareerCostMonthlyEquivalent(
      preset.suggestedAmount,
      preset.cadence
    ),
    dueMonth: preset.cadence === 'annual' ? '03' : null,
    renewalDate: null,
    isDeductible: preset.isDeductible,
    notes: preset.notes,
    active: true,
  }));
}

const VALID_CAREER_COST_CATEGORIES_ENGINE = new Set<CareerCostCategory>([
  'conselho_crm',
  'seguro_rc',
  'contabilidade_pj',
  'sociedade_medica',
  'educacao_congresso',
  'residencia_prova',
  'equipamento',
  'outro',
]);

export function normalizeCareerCostCategory(raw: unknown): CareerCostCategory {
  if (raw === 'crm_anuidade') return 'conselho_crm';
  if (typeof raw === 'string' && VALID_CAREER_COST_CATEGORIES_ENGINE.has(raw as CareerCostCategory)) {
    return raw as CareerCostCategory;
  }
  return 'outro';
}

export function normalizeCareerCostInput(
  input: Omit<MedicalCareerCostItem, 'monthlyEquivalent'> & {
    monthlyEquivalent?: number;
  }
): MedicalCareerCostItem {
  const amount = Math.max(0, roundMoney(Number(input.amount) || 0));
  const monthlyEquivalent =
    typeof input.monthlyEquivalent === 'number' &&
    Number.isFinite(input.monthlyEquivalent) &&
    input.monthlyEquivalent >= 0 &&
    input.cadence !== 'annual'
      ? roundMoney(input.monthlyEquivalent)
      : calculateCareerCostMonthlyEquivalent(amount, input.cadence);

  return {
    ...(input.id ? { id: input.id } : {}),
    ownerUid: (input.ownerUid || '').trim(),
    title: (input.title || 'Custo da Carreira Médica').trim().slice(0, 160),
    category: normalizeCareerCostCategory(input.category),
    cadence: input.cadence,
    amount,
    monthlyEquivalent,
    dueMonth: input.dueMonth ?? null,
    renewalDate: input.renewalDate ?? null,
    isDeductible: Boolean(input.isDeductible),
    notes: input.notes ?? null,
    ...(input.sharedWithCouple !== undefined ? { sharedWithCouple: Boolean(input.sharedWithCouple) } : {}),
    active: input.active !== false,
  };
}

function normalizeTextToken(value: string | undefined | null): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function getCycleYearMonth(cycleId: string | undefined): string {
  if (!cycleId) return '';
  return cycleId.replace('_', '-').slice(0, 7);
}

/**
 * Resolve qual parceiro ('partner1' | 'partner2' | 'shared') é o dono do item de carreira.
 */
export function resolveCareerCostPartnerRole(
  ownerUid: string | undefined | null,
  partnerUidMap?: { partner1Uid?: string | null; partner2Uid?: string | null },
  sharedWithCouple?: boolean
): 'partner1' | 'partner2' | 'shared' {
  if (sharedWithCouple) return 'shared';
  const normalized = (ownerUid || '').trim();
  if (!normalized || normalized === 'shared' || normalized === 'both') return 'shared';
  if (normalized === 'partner1') return 'partner1';
  if (normalized === 'partner2') return 'partner2';
  if (partnerUidMap?.partner1Uid && normalized === partnerUidMap.partner1Uid) {
    return 'partner1';
  }
  if (partnerUidMap?.partner2Uid && normalized === partnerUidMap.partner2Uid) {
    return 'partner2';
  }
  return 'shared';
}

/**
 * Verifica se um custo anual já teve sua quitação lançada no ciclo atual
 * para evitar dupla contagem entre o provisionamento 1/12 e a despesa paga no mês.
 */
export function isAnnualCareerCostSettledInCycle(params: {
  item: MedicalCareerCostItem;
  currentCycleId?: string;
  transactionsInCycle?: HouseholdTransaction[];
  legacyExpensesInCycle?: ExpenseItem[];
}): boolean {
  const { item, currentCycleId, transactionsInCycle = [], legacyExpensesInCycle = [] } = params;
  if (item.cadence !== 'annual') return false;

  const targetTitle = normalizeTextToken(item.title);
  if (!targetTitle) return false;
  const targetYM = getCycleYearMonth(currentCycleId);

  const txMatched = transactionsInCycle.some((tx) => {
    if (!tx) return false;
    if (targetYM && tx.cycleId && getCycleYearMonth(tx.cycleId) !== targetYM) {
      return false;
    }
    const txTitle = normalizeTextToken(tx.title);
    if (!txTitle) return false;
    const matchesName =
      txTitle === targetTitle ||
      txTitle.includes(targetTitle) ||
      targetTitle.includes(txTitle);
    const matchesAmount = Math.abs((tx.amount || 0) - item.amount) <= Math.max(5, item.amount * 0.15);
    return matchesName && (matchesAmount || tx.bucket === 'fixed_essential' || tx.bucket === 'fixed_cancelable');
  });

  if (txMatched) return true;

  return legacyExpensesInCycle.some((exp) => {
    if (!exp) return false;
    if (targetYM && exp.date && !exp.date.startsWith(targetYM)) {
      return false;
    }
    const expDesc = normalizeTextToken(exp.description);
    if (!expDesc) return false;
    const matchesName =
      expDesc === targetTitle ||
      expDesc.includes(targetTitle) ||
      targetTitle.includes(expDesc);
    const matchesAmount = Math.abs((exp.amount || 0) - item.amount) <= Math.max(5, item.amount * 0.15);
    return matchesName && (matchesAmount || exp.category === 'profissional');
  });
}

export function filterCareerCostsByScope(params: {
  costs: MedicalCareerCostItem[];
  scope: 'all' | 'me';
  currentUid?: string | null;
  activePartnerRole?: 'partner1' | 'partner2';
  partnerUidMap?: { partner1Uid?: string | null; partner2Uid?: string | null };
}): MedicalCareerCostItem[] {
  const { costs, scope, currentUid, activePartnerRole, partnerUidMap } = params;
  if (scope === 'all') return costs;
  return costs.filter((item) => {
    if (item.sharedWithCouple) return true;
    const owner = (item.ownerUid || '').trim();
    if (!owner || owner === 'shared' || owner === 'both') return true;
    if (currentUid && owner === currentUid) return true;
    const role = resolveCareerCostPartnerRole(owner, partnerUidMap, item.sharedWithCouple);
    if (activePartnerRole && role === activePartnerRole) return true;
    return false;
  });
}

function parseRenewalDateMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed.length === 10 ? `${trimmed}T12:00:00Z` : trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function summarizeMedicalCareerCosts(params: {
  costs: MedicalCareerCostItem[];
  currentDateISO?: string;
  currentCycleId?: string;
  layer2CapAmount?: number;
  layer2OtherExpensesTotal?: number;
  transactionsInCycle?: HouseholdTransaction[];
  legacyExpensesInCycle?: ExpenseItem[];
  partnerUidMap?: { partner1Uid?: string | null; partner2Uid?: string | null };
}): MedicalCareerCostSummary {
  const {
    costs,
    currentDateISO = new Date().toISOString().slice(0, 10),
    currentCycleId,
    layer2CapAmount = 0,
    layer2OtherExpensesTotal = 0,
    transactionsInCycle = [],
    legacyExpensesInCycle = [],
    partnerUidMap,
  } = params;

  const activeItems = (costs || []).filter((item) => item && item.active !== false);

  const nowMs =
    parseRenewalDateMs(currentDateISO) ?? Date.parse(`${new Date().toISOString().slice(0, 10)}T12:00:00Z`);
  const sixtyDaysMs = nowMs + 60 * 24 * 60 * 60 * 1000;

  let monthlyProvisionTotal = 0;
  let unsettledMonthlyProvisionTotal = 0;
  let settledAnnualInCycleTotal = 0;
  let annualItemsTotal = 0;
  let monthlyRecurringTotal = 0;
  let deductibleAnnualTotal = 0;
  let partner1Monthly = 0;
  let partner2Monthly = 0;
  let sharedMonthly = 0;

  const byCategoryMap = new Map<
    CareerCostCategory,
    { monthlyProvision: number; annualTotal: number; count: number }
  >();
  const upcomingRenewalsNext60Days: MedicalCareerCostItem[] = [];

  for (const item of activeItems) {
    const monthly =
      Number.isFinite(item.monthlyEquivalent) && item.monthlyEquivalent > 0
        ? roundMoney(item.monthlyEquivalent)
        : calculateCareerCostMonthlyEquivalent(item.amount, item.cadence);

    const annualized =
      item.cadence === 'monthly'
        ? roundMoney(item.amount * 12)
        : item.cadence === 'annual'
        ? roundMoney(item.amount)
        : roundMoney(item.amount);

    monthlyProvisionTotal = roundMoney(monthlyProvisionTotal + monthly);

    const settledInCycle = isAnnualCareerCostSettledInCycle({
      item,
      currentCycleId,
      transactionsInCycle,
      legacyExpensesInCycle,
    });
    if (settledInCycle) {
      settledAnnualInCycleTotal = roundMoney(settledAnnualInCycleTotal + monthly);
    } else {
      unsettledMonthlyProvisionTotal = roundMoney(unsettledMonthlyProvisionTotal + monthly);
    }

    if (item.cadence === 'annual') {
      annualItemsTotal = roundMoney(annualItemsTotal + item.amount);
    } else if (item.cadence === 'monthly') {
      monthlyRecurringTotal = roundMoney(monthlyRecurringTotal + item.amount);
    }

    if (item.isDeductible) {
      deductibleAnnualTotal = roundMoney(deductibleAnnualTotal + annualized);
    }

    const role = resolveCareerCostPartnerRole(
      item.ownerUid,
      partnerUidMap,
      item.sharedWithCouple
    );
    if (role === 'partner1') {
      partner1Monthly = roundMoney(partner1Monthly + monthly);
    } else if (role === 'partner2') {
      partner2Monthly = roundMoney(partner2Monthly + monthly);
    } else {
      sharedMonthly = roundMoney(sharedMonthly + monthly);
    }

    const normalizedCat = normalizeCareerCostCategory(item.category);
    const prevCat = byCategoryMap.get(normalizedCat) ?? {
      monthlyProvision: 0,
      annualTotal: 0,
      count: 0,
    };
    byCategoryMap.set(normalizedCat, {
      monthlyProvision: roundMoney(prevCat.monthlyProvision + monthly),
      annualTotal: roundMoney(prevCat.annualTotal + annualized),
      count: prevCat.count + 1,
    });

    const renewalMs = parseRenewalDateMs(item.renewalDate);
    if (renewalMs !== null && renewalMs >= nowMs && renewalMs <= sixtyDaysMs) {
      upcomingRenewalsNext60Days.push(item);
    }
  }

  upcomingRenewalsNext60Days.sort((a, b) => {
    const aMs = parseRenewalDateMs(a.renewalDate) ?? Number.MAX_SAFE_INTEGER;
    const bMs = parseRenewalDateMs(b.renewalDate) ?? Number.MAX_SAFE_INTEGER;
    return aMs - bMs;
  });

  const byCategory: MedicalCareerCostCategoryBreakdown[] = Array.from(byCategoryMap.entries())
    .map(([category, stats]) => ({
      category,
      label: CAREER_COST_CATEGORY_LABELS[category] ?? category,
      monthlyProvision: stats.monthlyProvision,
      annualTotal: stats.annualTotal,
      count: stats.count,
    }))
    .sort((a, b) => b.monthlyProvision - a.monthlyProvision);

  const safeLayer2Other = Math.max(0, roundMoney(layer2OtherExpensesTotal));
  const safeCap = Math.max(0, roundMoney(layer2CapAmount));
  const layer2ProjectedTotal = roundMoney(safeLayer2Other + unsettledMonthlyProvisionTotal);
  const layer2UsagePctOfCap =
    safeCap > 0
      ? roundMoney((layer2ProjectedTotal / safeCap) * 100)
      : layer2ProjectedTotal > 0
      ? 100
      : 0;

  return {
    monthlyProvisionTotal,
    unsettledMonthlyProvisionTotal,
    settledAnnualInCycleTotal,
    activeItemsCount: activeItems.length,
    annualItemsTotal,
    monthlyRecurringTotal,
    deductibleAnnualTotal,
    upcomingRenewalsNext60Days,
    layer2CapAmount: safeCap,
    layer2OtherExpensesTotal: safeLayer2Other,
    layer2ProjectedTotal,
    layer2UsagePctOfCap,
    byCategory,
    byPartner: {
      partner1Monthly,
      partner2Monthly,
      sharedMonthly,
    },
  };
}
