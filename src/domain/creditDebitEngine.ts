import type {
  BillReserveVaultEntry,
  CardPhysicalLimitAlert,
  CascadeLayerItem,
  CascadeLayerKey,
  CashForecastClimate,
  CategoryKey,
  ConservativeBaseIncomeResult,
  CreditCardConfig,
  CreditDebitScope,
  DatedEventGuardResult,
  ExpenseArchetype,
  ExpenseArchetypeSpec,
  ExpenseItem,
  HouseholdConfig,
  HouseholdTransaction,
  HospitalConfig,
  IncomeItem,
  InstallmentCommitmentResult,
  InstallmentPlan,
  InstallmentPrepaymentResult,
  InstallmentPurchase,
  InstallmentTrafficLight,
  InvoiceCardTripartiteBreakdown,
  InvoiceTripartiteSummary,
  MedicalCareerCostItem,
  MedicalShift,
  MedicalShiftRecord,
  PartnerSplitRatio,
  PixVsInstallmentsArbitrageResult,
  ProgrammedPurchaseEnvelope,
  SixLayerCascadeSummary,
  SmartSpendingGrade,
  SmartSpendingScoreResult,
  ThreeExitsSolution,
  TicketToTermLadderResult,
  TicketToTermTier,
  TwelveMonthCashForecastMonth,
} from '../types/finance';
import { summarizeMedicalCareerCosts } from './careerCostEngine';
import { addCyclesToCycleId, roundMoney } from './waterfallEngine';

// =============================================================================
// CONSTANTES DETERMINÍSTICAS DO PROTOCOLO Y v4
// =============================================================================

/** Camada 3 da Cascata de 6 Camadas: TETO FIXO INEGOCIÁVEL de 20% da Renda Base Conservadora */
export const FIXED_INSTALLMENT_CAP_RATE = 0.2;

/** Referência padrão de CDI líquido mensal (0,85% a.m. ~ 10,69% a.a. líquido) */
export const DEFAULT_NET_MONTHLY_CDI = 0.0085;

/** Piso padrão intocável do Escudo no Protocolo X (4 meses de sobrevivência) */
export const DEFAULT_SHIELD_FLOOR_MONTHS = 4;

/** Limiar do Radar de Pulverização: mais de 6 planos ativos ou micro-parcelas < 3% tomando > 25% do teto */
export const FRAGMENTATION_MAX_ACTIVE_PLANS = 6;
export const MICRO_INSTALLMENT_INCOME_THRESHOLD_RATE = 0.03;
export const MICRO_INSTALLMENT_CAP_SHARE_THRESHOLD = 0.25;

/** Limiar do Radar de Limite Físico do Cartão (75% do limite físico do plástico) */
export const CARD_PHYSICAL_LIMIT_ALERT_RATE = 0.75;

/** Distribuição oficial da Cascata de 6 Camadas (soma exata = 100%) */
export const SIX_LAYER_CASCADE_DEFAULT_RATES: Record<CascadeLayerKey, number> = {
  housing: 0.3,
  other_fixed: 0.1,
  installments: 0.2,
  routine: 0.15,
  allowances: 0.15,
  protocol_x: 0.1,
};

// =============================================================================
// UTILITÁRIOS DE DATA & COMPETÊNCIA
// =============================================================================

export function normalizeMonthKey(value?: string | null): string {
  const clean = (value || '').trim();
  const dashMatch = /^(\d{4})-(\d{2})/.exec(clean);
  if (dashMatch) return `${dashMatch[1]}-${dashMatch[2]}`;
  const underMatch = /^(\d{4})_(\d{2})/.exec(clean);
  if (underMatch) return `${underMatch[1]}-${underMatch[2]}`;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function monthKeyToCycleId(monthKey: string): string {
  const norm = normalizeMonthKey(monthKey);
  return norm.replace('-', '_');
}

export function cycleIdToMonthKey(cycleId: string): string {
  const clean = (cycleId || '').trim();
  if (/^\d{4}_\d{2}$/.test(clean)) return clean.replace('_', '-');
  return normalizeMonthKey(clean);
}

export function addMonthsToMonthKey(monthKey: string, deltaMonths: number): string {
  const norm = normalizeMonthKey(monthKey);
  const year = Number(norm.slice(0, 4));
  const month0 = Number(norm.slice(5, 7)) - 1;
  const total = year * 12 + month0 + deltaMonths;
  const nextYear = Math.floor(total / 12);
  const nextMonth1 = ((total % 12) + 12) % 12 + 1;
  return `${nextYear}-${String(nextMonth1).padStart(2, '0')}`;
}

export function diffCalendarMonths(fromMonthKey: string, toMonthKey: string): number {
  const a = normalizeMonthKey(fromMonthKey);
  const b = normalizeMonthKey(toMonthKey);
  const ay = Number(a.slice(0, 4));
  const am = Number(a.slice(5, 7));
  const by = Number(b.slice(0, 4));
  const bm = Number(b.slice(5, 7));
  return (by - ay) * 12 + (bm - am);
}

function formatShortMonthLabelPt(monthKey: string): string {
  const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const norm = normalizeMonthKey(monthKey);
  const m = Number(norm.slice(5, 7));
  const y = norm.slice(2, 4);
  return `${names[Math.max(0, Math.min(11, m - 1))]}/${y}`;
}

// =============================================================================
// 1. MATRIZ DE 8 ARQUÉTIPOS DE GASTO
// =============================================================================

export const EXPENSE_ARCHETYPES_CATALOG: Record<ExpenseArchetype, ExpenseArchetypeSpec> = {
  ephemeral_routine: {
    archetype: 'ephemeral_routine',
    title: 'Consumo Efêmero & Rotina',
    shortRule: 'Consumo que acaba no mês nunca vira parcela. Pix, Débito ou Crédito 1x blindado no Cofre de Fatura.',
    recommendedLayer: 'routine',
    recommendedPaymentMode: 'pix_or_cash_vault',
    allowLongInstallments: false,
    maxRecommendedInstallments: 1,
    clinicalAndDailyExamples: [
      'Supermercado, açougue e hortifruti',
      'Refeição entre plantões, café e iFood',
      'Combustível, Uber e estacionamento do hospital',
      'Farmácia de uso imediato e lazer de fim de semana',
    ],
  },
  dated_event: {
    archetype: 'dated_event',
    title: 'Evento Datado / Congresso / Viagem',
    shortRule: 'Jamais terminar de pagar depois que o evento aconteceu. Teto máximo igual aos meses restantes até a data.',
    recommendedLayer: 'installments',
    recommendedPaymentMode: 'programmed_envelope_pote2a',
    allowLongInstallments: false,
    maxRecommendedInstallments: 6,
    clinicalAndDailyExamples: [
      'Congresso médico (passagem aérea e inscrição)',
      'Viagem de férias ou casamento de amigos',
      'Hotel e translado de prova de residência/título',
    ],
  },
  durable_turnover: {
    archetype: 'durable_turnover',
    title: 'Bem Durável de Giro Médio',
    shortRule: 'Parcelamento curto permitido dentro da Escada Ticket x Prazo (até 4x–10x) e dentro do teto de 20%.',
    recommendedLayer: 'installments',
    recommendedPaymentMode: 'credit_installments_20pct',
    allowLongInstallments: true,
    maxRecommendedInstallments: 10,
    clinicalAndDailyExamples: [
      'Jalecos, scrubs, tênis de plantão e roupas',
      'Estetoscópio Littmann, oxímetro ou lanterna clínica',
      'Fones de ouvido ou periféricos cotidianos',
    ],
  },
  durable_structural: {
    archetype: 'durable_structural',
    title: 'Bem Durável Estrutural / Alto Impacto',
    shortRule: 'Preferência por Compra Programada no Pote 2A com desconto à vista; se parcelar sem juros, até 12x no teto de 20%.',
    recommendedLayer: 'installments',
    recommendedPaymentMode: 'credit_installments_20pct',
    allowLongInstallments: true,
    maxRecommendedInstallments: 12,
    clinicalAndDailyExamples: [
      'Notebook/MacBook, tablet para estudos ou celular principal',
      'Geladeira, máquina de lavar, ar-condicionado',
      'Equipamento médico pessoal ou lupas cirúrgicas',
    ],
  },
  furniture_permanent: {
    archetype: 'furniture_permanent',
    title: 'Mobiliário Permanente',
    shortRule: 'Acompanha o casal por anos: aceita parcelamento até 12x se couber no teto fixo de 20% ou Compra Programada.',
    recommendedLayer: 'installments',
    recommendedPaymentMode: 'credit_installments_20pct',
    allowLongInstallments: true,
    maxRecommendedInstallments: 12,
    clinicalAndDailyExamples: [
      'Cama box definitiva e colchão principal',
      'Sofá estrutural, mesa de jantar ou marcenaria',
    ],
  },
  furniture_temporary: {
    archetype: 'furniture_temporary',
    title: 'Mobiliário Temporário / Moradia Transitória',
    shortRule: 'Se a mudança de cidade/residência é breve, evitar dívida longa: máximo 4x ou Pote 2A à vista.',
    recommendedLayer: 'routine',
    recommendedPaymentMode: 'programmed_envelope_pote2a',
    allowLongInstallments: false,
    maxRecommendedInstallments: 4,
    clinicalAndDailyExamples: [
      'Móveis compactos para R1/R2 ou internato fora',
      'Eletros portáteis de apartamento alugado temporário',
    ],
  },
  medical_career_annual: {
    archetype: 'medical_career_annual',
    title: 'Custo Anual da Carreira Médica (1/12)',
    shortRule: 'Provisionar 1/12 por mês na Camada 2 (Demais Fixos) para quitar CRM, Seguro RC e Sociedade sem juros.',
    recommendedLayer: 'other_fixed',
    recommendedPaymentMode: 'pix_or_cash_vault',
    allowLongInstallments: false,
    maxRecommendedInstallments: 1,
    clinicalAndDailyExamples: [
      'Anuidade CRM / CREMERJ / CREMESP',
      'Seguro de Responsabilidade Civil Médica (RC)',
      'Certificado Digital e-CPF/e-CNPJ e anuidade de sociedade',
    ],
  },
  urgent_emergency: {
    archetype: 'urgent_emergency',
    title: 'Urgência / Imprevisto Real',
    shortRule: 'Se ultrapassar o buffer mensal da Camada 4, acionar o Escudo D+0 (Pote 1) em vez de entrar no rotativo.',
    recommendedLayer: 'protocol_x',
    recommendedPaymentMode: 'shield_emergency',
    allowLongInstallments: false,
    maxRecommendedInstallments: 1,
    clinicalAndDailyExamples: [
      'Despesa hospitalar ou odontológica de urgência',
      'Reparo emergencial de carro ou vazamento residencial',
    ],
  },
};

export function getExpenseArchetypeSpec(archetype: ExpenseArchetype): ExpenseArchetypeSpec {
  return EXPENSE_ARCHETYPES_CATALOG[archetype] ?? EXPENSE_ARCHETYPES_CATALOG.ephemeral_routine;
}

// =============================================================================
// 2. RENDA BASE CONSERVADORA (EXCLUI BÔNUS / EXTRAS PONTUAIS & CALOTES)
// =============================================================================

export interface ConservativeBaseIncomeInput {
  incomes?: Array<
    Partial<IncomeItem> & {
      amount: number;
      isGross?: boolean;
    }
  >;
  shifts?: Array<(Partial<MedicalShiftRecord> | Partial<MedicalShift>) & { isOneOffBonus?: boolean }>;
  scope?: CreditDebitScope;
  partnerId?: string;
  partnerUidMap?: { partner1Uid?: string; partner2Uid?: string };
  partnerIncomeShares?: { partner1Pct?: number; partner2Pct?: number };
  defaultShiftTaxRate?: number;
  monthsLookback?: number;
  referenceMonthKey?: string;
  fallbackFixedMonthlyIncome?: number;
}

function resolvePartnerRoleForId(
  partnerId?: string,
  partnerUidMap?: { partner1Uid?: string; partner2Uid?: string }
): 'partner1' | 'partner2' | null {
  if (!partnerId) return null;
  if (partnerId === 'partner1' || partnerId === 'partner2') return partnerId;
  if (partnerUidMap?.partner1Uid && partnerId === partnerUidMap.partner1Uid) return 'partner1';
  if (partnerUidMap?.partner2Uid && partnerId === partnerUidMap.partner2Uid) return 'partner2';
  return null;
}

function getPartnerRatioFromSplit(
  splitRatio: PartnerSplitRatio | null | undefined,
  role: 'partner1' | 'partner2' | null
): number | null {
  if (!splitRatio || !role) return null;
  const p1 = Number(splitRatio.partner1Pct);
  const p2 = Number(splitRatio.partner2Pct);
  if (!Number.isFinite(p1) || !Number.isFinite(p2)) return null;
  const total = p1 + p2;
  if (total <= 0) return null;
  return role === 'partner1' ? p1 / total : p2 / total;
}

function isWithinLookbackMonths(
  dateStr: string | undefined | null,
  referenceMonthKey: string | undefined,
  monthsLookback: number
): boolean {
  if (!dateStr || !referenceMonthKey) return true;
  const itemMonth = normalizeMonthKey(dateStr);
  const diff = diffCalendarMonths(itemMonth, referenceMonthKey);
  return diff >= 0 && diff < monthsLookback;
}

export function computeConservativeBaseIncome(
  input: ConservativeBaseIncomeInput
): ConservativeBaseIncomeResult {
  const scope: CreditDebitScope = input.scope ?? 'couple';
  const partnerId = input.partnerId;
  const role = resolvePartnerRoleForId(partnerId, input.partnerUidMap);
  const monthsLookback = Math.max(1, Math.trunc(input.monthsLookback ?? 3));
  const defaultTaxRate = Math.min(0.6, Math.max(0, input.defaultShiftTaxRate ?? 0));

  const nonEligibleClassifications = new Set([
    'internal_transfer',
    'reimbursement',
    'refund',
    'reembolso',
    'loan',
    'emprestimo',
    'principal_redemption',
    'resgate_principal',
    'passive_reinvested',
    'renda_passiva_reinvestida',
    'forecast',
  ]);

  let fixedTotal = 0;
  let excludedOneOffBonusOrExtra = 0;
  const fixedMonthsSet = new Set<string>();

  for (const inc of input.incomes ?? []) {
    if (!inc || !Number.isFinite(inc.amount) || inc.amount <= 0) continue;
    if (inc.status === 'pending' || inc.status === 'projected' || inc.status === 'internal_transfer') {
      continue;
    }
    if (inc.classification && nonEligibleClassifications.has(inc.classification)) {
      continue;
    }
    if (!isWithinLookbackMonths(inc.date, input.referenceMonthKey, monthsLookback)) {
      continue;
    }

    let partnerWeight = 1;
    if (scope === 'individual' && partnerId) {
      if (inc.recipient === 'both' || inc.recipient === 'casal') {
        partnerWeight = 0.5;
      } else if (inc.recipient === partnerId || (role && inc.recipient === role)) {
        partnerWeight = 1;
      } else {
        continue;
      }
    }

    let netAmount = Math.max(0, Number(inc.amount));
    if (inc.classification === 'pj_gross' || inc.isGross) {
      const taxRate = Math.min(0.6, Math.max(0, Number(inc.taxRatePercent ?? 0) / 100));
      netAmount = roundMoney(netAmount * (1 - taxRate));
    }
    const weightedNet = roundMoney(netAmount * partnerWeight);

    if (inc.type === 'bonus' || inc.type === 'extra' || inc.type === 'restituicao') {
      excludedOneOffBonusOrExtra = roundMoney(excludedOneOffBonusOrExtra + weightedNet);
      continue;
    }

    fixedTotal = roundMoney(fixedTotal + weightedNet);
    if (inc.date) {
      fixedMonthsSet.add(normalizeMonthKey(inc.date));
    }
  }

  let shiftsPaidTotal = 0;
  let excludedDefaultedShifts = 0;
  const shiftMonthsSet = new Set<string>();

  for (const shift of input.shifts ?? []) {
    if (!shift) continue;
    const rawStatus = String((shift as MedicalShiftRecord).status || (shift as MedicalShift).v2Status || '');
    const doctorUid = (shift as MedicalShiftRecord).doctorUid;
    const partnerField = (shift as MedicalShift).partner;

    const shiftWeight = 1;
    if (scope === 'individual' && partnerId) {
      const matchesUid = Boolean(doctorUid && doctorUid === partnerId);
      const matchesRole = Boolean(
        role &&
          ((partnerField && partnerField === role) ||
            (doctorUid &&
              ((role === 'partner1' && doctorUid === input.partnerUidMap?.partner1Uid) ||
                (role === 'partner2' && doctorUid === input.partnerUidMap?.partner2Uid))))
      );
      if (!matchesUid && !matchesRole) {
        continue;
      }
    }

    const gross = Math.max(0, Number(shift.grossAmount ?? 0));
    const explicitNet = Number(shift.netAmount ?? 0);
    const paidAmt = Number((shift as MedicalShiftRecord).paidAmount ?? 0);
    const baseNet =
      paidAmt > 0 && paidAmt <= (gross || paidAmt)
        ? paidAmt
        : explicitNet > 0 && (gross <= 0 || explicitNet < gross)
        ? explicitNet
        : gross > 0
        ? roundMoney(gross * (1 - defaultTaxRate))
        : Math.max(0, explicitNet);
    const weightedNet = roundMoney(baseNet * shiftWeight);

    if (rawStatus === 'defaulted') {
      excludedDefaultedShifts = roundMoney(excludedDefaultedShifts + weightedNet);
      continue;
    }

    const shiftDateRef =
      (shift as MedicalShiftRecord).paidAt ||
      (shift as MedicalShiftRecord).shiftDate ||
      (shift as MedicalShift).actualPayDate ||
      (shift as MedicalShift).dateWorked;

    if (!isWithinLookbackMonths(shiftDateRef, input.referenceMonthKey, monthsLookback)) {
      continue;
    }

    if ((shift as { isOneOffBonus?: boolean }).isOneOffBonus || (shift as MedicalShift).sector === 'evento') {
      if (rawStatus === 'paid' || rawStatus === 'received') {
        excludedOneOffBonusOrExtra = roundMoney(excludedOneOffBonusOrExtra + weightedNet);
      }
      continue;
    }

    if (rawStatus === 'paid' || rawStatus === 'received') {
      shiftsPaidTotal = roundMoney(shiftsPaidTotal + weightedNet);
      if (shiftDateRef) {
        shiftMonthsSet.add(normalizeMonthKey(shiftDateRef));
      }
    }
  }

  const fixedMonthsDivisor = Math.max(1, Math.min(monthsLookback, fixedMonthsSet.size || 1));
  const shiftMonthsDivisor = Math.max(1, Math.min(monthsLookback, shiftMonthsSet.size || 1));

  let fixedSalaryAndStipendMonthly = roundMoney(fixedTotal / fixedMonthsDivisor);
  if (
    fixedSalaryAndStipendMonthly <= 0 &&
    input.fallbackFixedMonthlyIncome &&
    input.fallbackFixedMonthlyIncome > 0
  ) {
    let fallbackWeight = 1;
    if (scope === 'individual' && role && input.partnerIncomeShares) {
      const p1 = Number(input.partnerIncomeShares.partner1Pct ?? 50);
      const p2 = Number(input.partnerIncomeShares.partner2Pct ?? 50);
      const sum = p1 + p2;
      if (sum > 0) {
        fallbackWeight = role === 'partner1' ? p1 / sum : p2 / sum;
      }
    } else if (scope === 'individual' && partnerId) {
      fallbackWeight = 0.5;
    }
    fixedSalaryAndStipendMonthly = roundMoney(input.fallbackFixedMonthlyIncome * fallbackWeight);
  }

  const recurringShiftNetAverage = roundMoney(shiftsPaidTotal / shiftMonthsDivisor);
  const conservativeBaseMonthly = roundMoney(
    fixedSalaryAndStipendMonthly + recurringShiftNetAverage
  );

  const monthsSampled = Math.max(fixedMonthsSet.size, shiftMonthsSet.size, 1);

  return {
    scope,
    ...(partnerId ? { partnerId } : {}),
    fixedSalaryAndStipendMonthly,
    recurringShiftNetAverage,
    excludedOneOffBonusOrExtra,
    excludedDefaultedShifts,
    conservativeBaseMonthly,
    monthsSampled,
  };
}

// =============================================================================
// 3. ESCADA TICKET x PRAZO
// =============================================================================

export function evaluateTicketToTermLadder(params: {
  purchaseAmount: number;
  conservativeBaseMonthly: number;
  requestedInstallments?: number;
}): TicketToTermLadderResult {
  const purchaseAmount = Math.max(0, roundMoney(params.purchaseAmount));
  const base = Math.max(0, roundMoney(params.conservativeBaseMonthly));
  const requestedInstallments = Math.max(1, Math.trunc(params.requestedInstallments ?? 1));
  const ratio = base > 0 ? purchaseAmount / base : purchaseAmount > 0 ? Infinity : 0;

  let tier: TicketToTermTier = 'micro_1x';
  let maxAllowedInstallments = 1;
  let rationale =
    'Compra abaixo de 1,5% da Renda Base Conservadora: deve ser paga em 1x (Pix, Débito ou Crédito 1x via Cofre de Fatura).';

  if (ratio > 0.15) {
    tier = 'large_12x';
    maxAllowedInstallments = 12;
    rationale =
      'Compra estrutural acima de 15% da Renda Base Conservadora: teto estendido até 12x sem juros (preferência por Compra Programada no Pote 2A se houver desconto à vista).';
  } else if (ratio >= 0.05) {
    tier = 'medium_10x';
    maxAllowedInstallments = 10;
    rationale =
      'Ticket entre 5% e 15% da Renda Base Conservadora: prazo máximo recomendado de 10x.';
  } else if (ratio >= 0.015) {
    tier = 'short_4x';
    maxAllowedInstallments = 4;
    rationale =
      'Ticket entre 1,5% e 5% da Renda Base Conservadora: prazo máximo recomendado de 4x para evitar acúmulo de micro-parcelas.';
  }

  return {
    purchaseAmount,
    conservativeBaseMonthly: base,
    incomeTicketRatio: Number.isFinite(ratio) ? Number(ratio.toFixed(6)) : Infinity,
    tier,
    maxAllowedInstallments,
    requestedInstallments,
    withinLadder: requestedInstallments <= maxAllowedInstallments,
    rationale,
  };
}

// =============================================================================
// 4. COFRE DE FATURA (CRÉDITO 1x) & ANTI-DUPLA CONTAGEM
// =============================================================================

export function computeCardBillingCycleAndDueDate(params: {
  purchaseDate: string;
  card?: Pick<CreditCardConfig, 'closingDay' | 'dueDay'> | null;
}): { closingMonth: string; dueDate: string } {
  const purchaseDate = (params.purchaseDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const purchaseMonth = normalizeMonthKey(purchaseDate);
  const day = Number(purchaseDate.slice(8, 10)) || 1;
  const closingDay = Math.min(31, Math.max(1, Math.trunc(params.card?.closingDay ?? 1)));
  const dueDay = Math.min(31, Math.max(1, Math.trunc(params.card?.dueDay ?? 10)));

  // Se comprou no dia do fechamento ou depois, cai na fatura do mês seguinte
  const closingOffset = day >= closingDay ? 1 : 0;
  const closingMonth = addMonthsToMonthKey(purchaseMonth, closingOffset);

  // Se o vencimento (ex.: dia 05) é menor que o fechamento (ex.: dia 25), vence no mês posterior ao fechamento
  const dueMonthOffset = dueDay < closingDay ? 1 : 0;
  const dueMonth = addMonthsToMonthKey(closingMonth, dueMonthOffset);
  const safeDueDay = String(Math.min(28, dueDay)).padStart(2, '0');

  return {
    closingMonth,
    dueDate: `${dueMonth}-${safeDueDay}`,
  };
}

export function createBillReserveEntry(params: {
  id?: string;
  cardId: string;
  expenseId?: string | null;
  title: string;
  amount: number;
  purchaseDate: string;
  card?: Pick<CreditCardConfig, 'closingDay' | 'dueDay'> | null;
  closingMonth?: string;
  dueDate?: string;
  paidByUid?: string | null;
  createdAt?: string;
}): BillReserveVaultEntry {
  const schedule = computeCardBillingCycleAndDueDate({
    purchaseDate: params.purchaseDate,
    card: params.card,
  });
  return {
    ...(params.id ? { id: params.id } : {}),
    cardId: (params.cardId || 'card_default').trim() || 'card_default',
    ...(params.expenseId !== undefined ? { expenseId: params.expenseId } : {}),
    title: (params.title || 'Compra Crédito 1x').trim().slice(0, 200),
    amount: Math.max(0, roundMoney(params.amount)),
    purchaseDate: params.purchaseDate.slice(0, 64),
    closingMonth: normalizeMonthKey(params.closingMonth ?? schedule.closingMonth),
    dueDate: (params.dueDate ?? schedule.dueDate).slice(0, 64),
    status: 'reserved',
    settledAt: null,
    paidByUid: params.paidByUid ?? null,
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
}

export function settleBillReserveEntry(
  entry: BillReserveVaultEntry,
  settledAt: string = new Date().toISOString()
): BillReserveVaultEntry {
  return {
    ...entry,
    status: 'settled',
    settledAt,
  };
}

export function summarizeBillReserveVault(
  entries: BillReserveVaultEntry[] = [],
  closingMonthFilter?: string
): {
  activeReservedTotal: number;
  settledTotal: number;
  activeCount: number;
  byCardActive: Record<string, number>;
} {
  let activeReservedTotal = 0;
  let settledTotal = 0;
  let activeCount = 0;
  const byCardActive: Record<string, number> = {};
  const filterNorm = closingMonthFilter ? normalizeMonthKey(closingMonthFilter) : null;

  for (const entry of entries) {
    if (!entry || !Number.isFinite(entry.amount) || entry.amount <= 0) continue;
    if (filterNorm && normalizeMonthKey(entry.closingMonth) !== filterNorm) continue;
    const amt = roundMoney(entry.amount);
    if (entry.status === 'reserved') {
      activeReservedTotal = roundMoney(activeReservedTotal + amt);
      activeCount += 1;
      byCardActive[entry.cardId] = roundMoney((byCardActive[entry.cardId] ?? 0) + amt);
    } else {
      settledTotal = roundMoney(settledTotal + amt);
    }
  }

  return {
    activeReservedTotal,
    settledTotal,
    activeCount,
    byCardActive,
  };
}

export function computeProgrammedPurchaseLockedBalance(
  envelopes: ProgrammedPurchaseEnvelope[] = []
): number {
  let locked = 0;
  for (const env of envelopes) {
    if (!env) continue;
    if (env.status === 'saving' || env.status === 'ready') {
      locked = roundMoney(locked + Math.max(0, roundMoney(env.currentAmount || 0)));
    }
  }
  return locked;
}

// =============================================================================
// 5. CASCATA DE 6 CAMADAS (30% + 10% + 20% + 15% + 15% + 10% = 100%)
// =============================================================================

export function computeSixLayerCascadeSummary(params: {
  baseIncome: number;
  housingActual: number;
  otherFixedActual: number;
  installmentsActual: number;
  routineActual: number;
  allowancesActual: number;
  protocolXActual: number;
  householdConfig?: Partial<HouseholdConfig>;
}): SixLayerCascadeSummary {
  const baseIncome = Math.max(0, roundMoney(params.baseIncome));
  const cfg = params.householdConfig;

  const rates: Record<CascadeLayerKey, number> = {
    housing: cfg?.housingCapRate ?? SIX_LAYER_CASCADE_DEFAULT_RATES.housing,
    other_fixed: cfg?.otherFixedCapRate ?? SIX_LAYER_CASCADE_DEFAULT_RATES.other_fixed,
    installments: FIXED_INSTALLMENT_CAP_RATE, // Sempre 20% fixo
    routine: cfg?.routineCapRate ?? SIX_LAYER_CASCADE_DEFAULT_RATES.routine,
    allowances: cfg?.allowancesCapRate ?? SIX_LAYER_CASCADE_DEFAULT_RATES.allowances,
    protocol_x: cfg?.mandatoryGoalRate ?? SIX_LAYER_CASCADE_DEFAULT_RATES.protocol_x,
  };

  const buildLayer = (
    layerNumber: 1 | 2 | 3 | 4 | 5 | 6,
    key: CascadeLayerKey,
    label: string,
    actual: number,
    isFixedCeiling = false
  ): CascadeLayerItem => {
    const safeActual = Math.max(0, roundMoney(actual));
    const targetRate = rates[key];
    const capAmount = roundMoney(baseIncome * targetRate);
    const actualRate = baseIncome > 0 ? safeActual / baseIncome : safeActual > 0 ? Infinity : 0;
    const remainingMargin = roundMoney(capAmount - safeActual);
    const utilizationPct =
      capAmount > 0 ? roundMoney((safeActual / capAmount) * 100) : safeActual > 0 ? 100 : 0;
    let status: 'ok' | 'warning' | 'exceeded' = 'ok';
    if (safeActual > capAmount + 0.005 || (baseIncome <= 0 && safeActual > 0)) {
      status = 'exceeded';
    } else if (capAmount > 0 && utilizationPct >= 85) {
      status = 'warning';
    }
    return {
      layerNumber,
      key,
      label,
      targetRate,
      capAmount,
      actualAmount: safeActual,
      actualRate: Number.isFinite(actualRate) ? Number(actualRate.toFixed(6)) : Infinity,
      remainingMargin,
      utilizationPct,
      ...(isFixedCeiling ? { isFixedCeiling: true } : {}),
      status,
    };
  };

  const layers: Record<CascadeLayerKey, CascadeLayerItem> = {
    housing: buildLayer(1, 'housing', 'Camada 1 — Moradia Completa', params.housingActual),
    other_fixed: buildLayer(2, 'other_fixed', 'Camada 2 — Demais Fixos & Carreira 1/12', params.otherFixedActual),
    installments: buildLayer(
      3,
      'installments',
      'Camada 3 — Parcelas Dedicadas (20% Fixo)',
      params.installmentsActual,
      true
    ),
    routine: buildLayer(4, 'routine', 'Camada 4 — Compra do Mês, Rotina & Crédito 1x', params.routineActual),
    allowances: buildLayer(5, 'allowances', 'Camada 5 — Mesadas Livres do Casal', params.allowancesActual),
    protocol_x: buildLayer(6, 'protocol_x', 'Camada 6 — Protocolo X (Investimentos)', params.protocolXActual),
  };

  const orderedLayers = [
    layers.housing,
    layers.other_fixed,
    layers.installments,
    layers.routine,
    layers.allowances,
    layers.protocol_x,
  ];

  const operationalTotalRate = roundMoney(
    rates.housing + rates.other_fixed + rates.installments + rates.routine
  );
  const operationalActualTotal = roundMoney(
    layers.housing.actualAmount +
      layers.other_fixed.actualAmount +
      layers.installments.actualAmount +
      layers.routine.actualAmount
  );
  const operationalCapAmount = roundMoney(baseIncome * operationalTotalRate);
  const totalAllocatedRate = roundMoney(
    orderedLayers.reduce((acc, l) => acc + l.targetRate, 0)
  );

  return {
    baseIncome,
    layers,
    orderedLayers,
    operationalTotalRate,
    operationalActualTotal,
    operationalCapAmount,
    totalAllocatedRate,
  };
}

// =============================================================================
// 6. AVALIAÇÃO DO TETO FIXO DE 20%, SEMÁFORO, ESCUDO DE FATURA E RADARES
// =============================================================================

export interface ActiveInstallmentRecordLike {
  id?: string;
  title?: string;
  installmentAmount?: number;
  installmentValue?: number;
  totalAmount?: number;
  installmentsCount?: number;
  totalInstallments?: number;
  currentInstallment?: number;
  paidInstallmentsCount?: number;
  active?: boolean;
  startCycleId?: string;
  endCycleId?: string;
  startMonth?: string;
  paidBy?: string;
  cardId?: string | null;
  bankName?: string;
  splitRatio?: PartnerSplitRatio | null;
  isExcludedFromMonthlyBudget?: boolean;
}

function resolvePlanMonthlyAmount(plan: ActiveInstallmentRecordLike): number {
  if (typeof plan.installmentAmount === 'number' && plan.installmentAmount > 0) {
    return roundMoney(plan.installmentAmount);
  }
  if (typeof plan.installmentValue === 'number' && plan.installmentValue > 0) {
    return roundMoney(plan.installmentValue);
  }
  const total = Number(plan.totalAmount ?? 0);
  const count = Math.max(1, Number(plan.installmentsCount ?? plan.totalInstallments ?? 1));
  return total > 0 ? roundMoney(total / count) : 0;
}

function resolvePlanRemainingMonths(plan: ActiveInstallmentRecordLike, currentCycleId?: string): number {
  if (plan.active === false) return 0;
  if (typeof plan.totalInstallments === 'number' && typeof plan.currentInstallment === 'number') {
    const rem = plan.totalInstallments - plan.currentInstallment + 1;
    if (plan.endCycleId && currentCycleId) {
      const mDiff = diffCalendarMonths(
        cycleIdToMonthKey(currentCycleId),
        cycleIdToMonthKey(plan.endCycleId)
      );
      return Math.max(0, mDiff + 1);
    }
    return Math.max(0, rem);
  }
  const totalCount = Number(plan.installmentsCount ?? plan.totalInstallments ?? 1);
  const paidCount = Number(plan.paidInstallmentsCount ?? 0);
  return Math.max(0, totalCount - paidCount);
}

function resolvePlanPartnerWeight(
  plan: ActiveInstallmentRecordLike,
  scope: CreditDebitScope,
  partnerId?: string,
  partnerUidMap?: { partner1Uid?: string; partner2Uid?: string }
): number {
  if (scope !== 'individual' || !partnerId) return 1;
  const role = resolvePartnerRoleForId(partnerId, partnerUidMap);
  const splitWeight = getPartnerRatioFromSplit(plan.splitRatio, role);
  if (splitWeight !== null) return splitWeight;

  if (plan.paidBy === 'partner1' || plan.paidBy === 'partner2') {
    if (role) return plan.paidBy === role ? 1 : 0;
    return plan.paidBy === partnerId ? 1 : 0;
  }
  return 0.5;
}

export interface EvaluateInstallmentCommitmentInput {
  conservativeBaseMonthly: number;
  activePlans: ActiveInstallmentRecordLike[];
  proposedMonthlyInstallment?: number;
  proposedTotalAmount?: number;
  proposedInstallmentsCount?: number;
  proposedSplitRatio?: PartnerSplitRatio | null;
  proposedPaidBy?: string;
  proposedCardId?: string;
  scope?: CreditDebitScope;
  partnerId?: string;
  partnerUidMap?: { partner1Uid?: string; partner2Uid?: string };
  currentCycleId?: string;
  shifts?: Array<Partial<MedicalShiftRecord> | Partial<MedicalShift>>;
  hospitals?: HospitalConfig[];
  creditCards?: CreditCardConfig[];
  billReserveVault?: BillReserveVaultEntry[];
  freeCashInAccountNow?: number;
  upcomingInvoiceTotal?: number;
}

export function evaluateInstallmentCommitment(
  input: EvaluateInstallmentCommitmentInput
): InstallmentCommitmentResult {
  const scope: CreditDebitScope = input.scope ?? 'couple';
  const partnerId = input.partnerId;
  const conservativeBaseMonthly = Math.max(0, roundMoney(input.conservativeBaseMonthly));
  const fixedCapRate = FIXED_INSTALLMENT_CAP_RATE;
  const capAmountMonthly = roundMoney(conservativeBaseMonthly * fixedCapRate);

  let currentCommittedMonthly = 0;
  let activePlansCount = 0;
  let microInstallmentsMonthlyTotal = 0;
  const microThreshold = roundMoney(conservativeBaseMonthly * MICRO_INSTALLMENT_INCOME_THRESHOLD_RATE);

  const cardCommittedTotalMap: Record<string, number> = {};

  for (const plan of input.activePlans ?? []) {
    if (!plan || plan.active === false || plan.isExcludedFromMonthlyBudget) continue;
    const remMonths = resolvePlanRemainingMonths(plan, input.currentCycleId);
    if (remMonths <= 0) continue;

    const fullMonthly = resolvePlanMonthlyAmount(plan);
    if (fullMonthly <= 0) continue;

    const weight = resolvePlanPartnerWeight(plan, scope, partnerId, input.partnerUidMap);
    const scopedMonthly = roundMoney(fullMonthly * weight);
    if (scopedMonthly <= 0) continue;

    currentCommittedMonthly = roundMoney(currentCommittedMonthly + scopedMonthly);
    activePlansCount += 1;

    if (microThreshold > 0 && scopedMonthly < microThreshold) {
      microInstallmentsMonthlyTotal = roundMoney(microInstallmentsMonthlyTotal + scopedMonthly);
    }

    const cKey = (plan.cardId || plan.bankName || '').trim();
    if (cKey) {
      cardCommittedTotalMap[cKey] = roundMoney(
        (cardCommittedTotalMap[cKey] ?? 0) + fullMonthly * remMonths
      );
    }
  }

  let rawAdditionalMonthly = Math.max(0, roundMoney(input.proposedMonthlyInstallment ?? 0));
  if (
    rawAdditionalMonthly <= 0 &&
    (input.proposedTotalAmount ?? 0) > 0 &&
    (input.proposedInstallmentsCount ?? 0) > 0
  ) {
    rawAdditionalMonthly = roundMoney(
      (input.proposedTotalAmount ?? 0) / Math.max(1, input.proposedInstallmentsCount ?? 1)
    );
  }

  const proposedWeight = resolvePlanPartnerWeight(
    { paidBy: input.proposedPaidBy, splitRatio: input.proposedSplitRatio },
    scope,
    partnerId,
    input.partnerUidMap
  );
  const additionalMonthly = roundMoney(rawAdditionalMonthly * proposedWeight);
  if (additionalMonthly > 0) {
    activePlansCount += 1;
    if (microThreshold > 0 && additionalMonthly < microThreshold) {
      microInstallmentsMonthlyTotal = roundMoney(microInstallmentsMonthlyTotal + additionalMonthly);
    }
    if (input.proposedCardId) {
      const totalProposed =
        input.proposedTotalAmount ??
        roundMoney(rawAdditionalMonthly * Math.max(1, input.proposedInstallmentsCount ?? 1));
      cardCommittedTotalMap[input.proposedCardId] = roundMoney(
        (cardCommittedTotalMap[input.proposedCardId] ?? 0) + totalProposed
      );
    }
  }

  const projectedCommittedMonthly = roundMoney(currentCommittedMonthly + additionalMonthly);
  const currentRatio =
    conservativeBaseMonthly > 0
      ? currentCommittedMonthly / conservativeBaseMonthly
      : currentCommittedMonthly > 0
      ? Infinity
      : 0;
  const projectedRatio =
    conservativeBaseMonthly > 0
      ? projectedCommittedMonthly / conservativeBaseMonthly
      : projectedCommittedMonthly > 0
      ? Infinity
      : 0;
  const capUtilizationPct = Number.isFinite(projectedRatio)
    ? roundMoney((projectedRatio / fixedCapRate) * 100)
    : projectedCommittedMonthly > 0
    ? 999
    : 0;

  const remainingCapacityMonthly = roundMoney(Math.max(0, capAmountMonthly - projectedCommittedMonthly));
  const overflowMonthly = roundMoney(Math.max(0, projectedCommittedMonthly - capAmountMonthly));

  // Escudo de Fatura: checa risco real de atraso/calote hospitalar comprometendo pagamento da fatura
  let overdueOrDisputedTotal = 0;
  let defaultedTotal = 0;
  const riskyHospitals = new Set<string>();

  for (const s of input.shifts ?? []) {
    if (!s) continue;
    const status = String((s as MedicalShiftRecord).status || (s as MedicalShift).v2Status || '');
    const amt = Math.max(0, roundMoney(Number(s.netAmount ?? s.grossAmount ?? 0)));
    const institution = (s as MedicalShiftRecord).institution || (s as MedicalShift).hospitalName;
    if (status === 'defaulted') {
      defaultedTotal = roundMoney(defaultedTotal + amt);
      if (institution) {
        riskyHospitals.add(String(institution));
      }
    } else if (status === 'overdue' || status === 'disputed') {
      overdueOrDisputedTotal = roundMoney(overdueOrDisputedTotal + amt);
      if (institution) {
        riskyHospitals.add(String(institution));
      }
    }
  }

  const atRiskReceivables = roundMoney(overdueOrDisputedTotal + defaultedTotal);
  const activeReserveSum = summarizeBillReserveVault(input.billReserveVault).activeReservedTotal;
  const targetInvoiceCoverage = roundMoney(
    Math.max(0, input.upcomingInvoiceTotal ?? currentCommittedMonthly + activeReserveSum)
  );

  let billShieldFrozen = false;
  let billShieldReason: string | null = null;
  if (atRiskReceivables > 0) {
    const freeCash = input.freeCashInAccountNow;
    const cashGap =
      freeCash !== undefined
        ? roundMoney(targetInvoiceCoverage - Math.max(0, freeCash))
        : atRiskReceivables;
    if (freeCash !== undefined ? freeCash + 0.01 < targetInvoiceCoverage : defaultedTotal > 0) {
      billShieldFrozen = true;
      const hospList = Array.from(riskyHospitals).slice(0, 2).join(', ');
      billShieldReason = `Escudo de Fatura congelou novos parcelamentos: R$ ${atRiskReceivables.toFixed(
        2
      )} em plantões em atraso/calote${hospList ? ` (${hospList})` : ''} com cobertura insuficiente para a fatura${
        cashGap > 0 && freeCash !== undefined ? ` (déficit de caixa R$ ${cashGap.toFixed(2)})` : ''
      }.`;
    }
  }

  // Semáforo oficial sobre utilização do teto de 20%
  let trafficLight: InstallmentTrafficLight = 'green';
  if (
    billShieldFrozen ||
    projectedCommittedMonthly > capAmountMonthly + 0.005 ||
    (conservativeBaseMonthly <= 0 && projectedCommittedMonthly > 0)
  ) {
    trafficLight = 'red';
  } else if (capUtilizationPct > 85) {
    trafficLight = 'orange';
  } else if (capUtilizationPct > 60) {
    trafficLight = 'yellow';
  }

  const approved = !billShieldFrozen && trafficLight !== 'red';

  // Radar de Pulverização
  const microInstallmentsShareOfCap =
    capAmountMonthly > 0
      ? Number((microInstallmentsMonthlyTotal / capAmountMonthly).toFixed(4))
      : microInstallmentsMonthlyTotal > 0
      ? 1
      : 0;
  const fragmentationReasons: string[] = [];
  if (activePlansCount > FRAGMENTATION_MAX_ACTIVE_PLANS) {
    fragmentationReasons.push(
      `${activePlansCount} parcelamentos ativos simultâneos (limite recomendado de ${FRAGMENTATION_MAX_ACTIVE_PLANS}).`
    );
  }
  if (microInstallmentsShareOfCap > MICRO_INSTALLMENT_CAP_SHARE_THRESHOLD) {
    fragmentationReasons.push(
      `Micro-parcelas (< 3% da renda) consomem ${(microInstallmentsShareOfCap * 100).toFixed(
        1
      )}% do teto de 20% (limite saudável: 25%).`
    );
  }
  const fragmentationAlert = fragmentationReasons.length > 0;

  // Radar de Limite Físico do Cartão (> 75%)
  const reserveSummary = summarizeBillReserveVault(input.billReserveVault);
  const cardPhysicalLimitDetails: CardPhysicalLimitAlert[] = [];
  for (const card of input.creditCards ?? []) {
    if (!card || !card.limitAmount || card.limitAmount <= 0) continue;
    const byId = cardCommittedTotalMap[card.id] ?? 0;
    const byName = card.name && card.name !== card.id ? cardCommittedTotalMap[card.name] ?? 0 : 0;
    const reserved = reserveSummary.byCardActive[card.id] ?? 0;
    const committedAmount = roundMoney(byId + byName + reserved);
    const utilizationPct = roundMoney((committedAmount / card.limitAmount) * 100);
    const exceeds75Pct = committedAmount / card.limitAmount > CARD_PHYSICAL_LIMIT_ALERT_RATE;
    cardPhysicalLimitDetails.push({
      cardId: card.id,
      cardName: card.name,
      limitAmount: roundMoney(card.limitAmount),
      committedAmount,
      utilizationPct,
      exceeds75Pct,
    });
  }
  const cardPhysicalLimitAlert = cardPhysicalLimitDetails.some((c) => c.exceeds75Pct);

  return {
    scope,
    ...(partnerId ? { partnerId } : {}),
    conservativeBaseMonthly,
    fixedCapRate,
    capAmountMonthly,
    currentCommittedMonthly,
    additionalMonthly,
    projectedCommittedMonthly,
    currentRatio: Number.isFinite(currentRatio) ? Number(currentRatio.toFixed(6)) : Infinity,
    projectedRatio: Number.isFinite(projectedRatio) ? Number(projectedRatio.toFixed(6)) : Infinity,
    capUtilizationPct,
    remainingCapacityMonthly,
    overflowMonthly,
    trafficLight,
    approved,
    billShieldFrozen,
    billShieldReason,
    activePlansCount,
    microInstallmentsMonthlyTotal,
    microInstallmentsShareOfCap,
    fragmentationAlert,
    fragmentationReasons,
    cardPhysicalLimitAlert,
    cardPhysicalLimitDetails,
  };
}

// =============================================================================
// 7. SOLUCIONADOR DE 3 SAÍDAS (SE COMPRA ESTOURA TETO FIXO DE 20%)
// =============================================================================

export interface SolveCapOverflowInput {
  purchaseAmount: number;
  installmentsCount: number;
  currentCommittedMonthly: number;
  conservativeBaseMonthly: number;
  activePlans: ActiveInstallmentRecordLike[];
  currentCycleId: string;
  title?: string;
  category?: CategoryKey | string;
  cashDiscountPct?: number;
  preferredEnvelopeMonths?: number;
}

export function solveCapOverflowPurchase(
  input: SolveCapOverflowInput
): ThreeExitsSolution {
  const purchaseAmount = Math.max(0, roundMoney(input.purchaseAmount));
  const installmentsCount = Math.max(1, Math.trunc(input.installmentsCount || 1));
  const conservativeBaseMonthly = Math.max(0, roundMoney(input.conservativeBaseMonthly));
  const currentCommittedMonthly = Math.max(0, roundMoney(input.currentCommittedMonthly));
  const capAmount = roundMoney(conservativeBaseMonthly * FIXED_INSTALLMENT_CAP_RATE);

  const requestedMonthly = roundMoney(purchaseAmount / installmentsCount);
  const availableMonthlyMargin = roundMoney(Math.max(0, capAmount - currentCommittedMonthly));
  const deficitMonthly = roundMoney(Math.max(0, requestedMonthly - availableMonthlyMargin));
  const isExceeded = deficitMonthly > 0.01;

  // SAÍDA 1: Compra Híbrida (Entrada em Dinheiro + Parcelamento do Restante no Teto)
  const maxFinancedPrincipal = roundMoney(availableMonthlyMargin * installmentsCount);
  const downPaymentRequired = roundMoney(Math.max(0, purchaseAmount - maxFinancedPrincipal));
  const financedRemainder = roundMoney(Math.max(0, purchaseAmount - downPaymentRequired));
  const resultingMonthlyInstallment = roundMoney(financedRemainder / installmentsCount);
  const hybridFeasible = availableMonthlyMargin > 0.01 && financedRemainder > 0;

  const hybridRationale = hybridFeasible
    ? `Dando R$ ${downPaymentRequired.toFixed(
        2
      )} de entrada à vista e parcelando R$ ${financedRemainder.toFixed(
        2
      )} em ${installmentsCount}x de R$ ${resultingMonthlyInstallment.toFixed(
        2
      )}, a parcela cabe exatamente na margem livre de R$ ${availableMonthlyMargin.toFixed(2)}/mês.`
    : `Sem margem mensal disponível no teto de 20% (${availableMonthlyMargin.toFixed(
        2
      )}): exigiria pagamento integral de R$ ${purchaseAmount.toFixed(2)} à vista.`;

  // SAÍDA 2: Envelope de Compra Programada no Pote 2A (1 a 4 meses) com desconto à vista
  const rawDiscountPct = Math.min(0.6, Math.max(0, input.cashDiscountPct ?? 0));
  const discountedCashPrice = roundMoney(purchaseAmount * (1 - rawDiscountPct));
  const estimatedSavings = roundMoney(purchaseAmount - discountedCashPrice);

  let targetMonths = input.preferredEnvelopeMonths
    ? Math.min(4, Math.max(1, Math.trunc(input.preferredEnvelopeMonths)))
    : 3;
  if (!input.preferredEnvelopeMonths && conservativeBaseMonthly > 0) {
    // Escolhe entre 1 e 4 meses o menor prazo onde o aporte <= 10% da renda base (se possível)
    const monthlyBudgetComfort = roundMoney(conservativeBaseMonthly * 0.1);
    let chosen = 4;
    for (let m = 1; m <= 4; m++) {
      if (discountedCashPrice / m <= monthlyBudgetComfort) {
        chosen = m;
        break;
      }
    }
    targetMonths = chosen;
  }
  const monthlyContributionRequired = roundMoney(discountedCashPrice / targetMonths);
  const currentMonthKey = cycleIdToMonthKey(input.currentCycleId);
  const envelopeTargetMonthKey = addMonthsToMonthKey(currentMonthKey, targetMonths);

  const envelopeDraft: Omit<ProgrammedPurchaseEnvelope, 'id'> = {
    title: (input.title || 'Compra Programada').trim().slice(0, 160),
    targetAmount: discountedCashPrice,
    currentAmount: 0,
    targetDate: envelopeTargetMonthKey,
    targetMonths,
    monthlyRequiredContribution: monthlyContributionRequired,
    cashDiscountPct: rawDiscountPct,
    category: input.category ?? 'outro',
    status: 'saving',
    goalId: null,
    createdAt: new Date().toISOString(),
  };

  // SAÍDA 3: Escada de Liberação Futura (próximo mês YYYY-MM onde parcelas atuais vencem e liberam margem)
  let releaseFound = false;
  let releaseMonthKey: string | null = null;
  let monthsToWait: number | null = null;
  let freedMonthlyAmountAtRelease = 0;
  let projectedMarginAtRelease = availableMonthlyMargin;

  if (capAmount > 0 && requestedMonthly <= capAmount + 0.005) {
    for (let offset = 1; offset <= 36; offset++) {
      const futureCycleId = addCyclesToCycleId(input.currentCycleId, offset);
      const futureMonthKey = cycleIdToMonthKey(futureCycleId);
      let futureCommitted = 0;

      for (const plan of input.activePlans ?? []) {
        if (!plan || plan.active === false || plan.isExcludedFromMonthlyBudget) continue;
        const monthly = resolvePlanMonthlyAmount(plan);
        if (monthly <= 0) continue;

        let activeInFuture = false;
        if (plan.endCycleId) {
          activeInFuture =
            diffCalendarMonths(futureMonthKey, cycleIdToMonthKey(plan.endCycleId)) >= 0;
        } else {
          const rem = resolvePlanRemainingMonths(plan, input.currentCycleId);
          activeInFuture = offset < rem;
        }
        if (activeInFuture) {
          futureCommitted = roundMoney(futureCommitted + monthly);
        }
      }

      const futureMargin = roundMoney(Math.max(0, capAmount - futureCommitted));
      if (futureMargin + 0.005 >= requestedMonthly) {
        releaseFound = true;
        releaseMonthKey = futureMonthKey;
        monthsToWait = offset;
        freedMonthlyAmountAtRelease = roundMoney(
          Math.max(0, currentCommittedMonthly - futureCommitted)
        );
        projectedMarginAtRelease = futureMargin;
        break;
      }
    }
  }

  const releaseRationale = releaseFound
    ? `Em ${releaseMonthKey} (daqui a ${monthsToWait} ${
        monthsToWait === 1 ? 'mês' : 'meses'
      }), o término de parcelas atuais libera R$ ${freedMonthlyAmountAtRelease.toFixed(
        2
      )}/mês e abre margem total de R$ ${projectedMarginAtRelease.toFixed(
        2
      )}/mês dentro do teto de 20%.`
    : `Nenhuma liberação futura nos próximos 36 meses comporta R$ ${requestedMonthly.toFixed(
        2
      )}/mês dentro do teto de 20% (${capAmount.toFixed(2)}/mês).`;

  return {
    requestedAmount: purchaseAmount,
    installmentsCount,
    availableMonthlyMargin,
    deficitMonthly,
    isExceeded,
    hybridOption: {
      feasible: hybridFeasible,
      downPaymentRequired,
      financedRemainder,
      resultingMonthlyInstallment,
      rationale: hybridRationale,
    },
    programmedEnvelopeOption: {
      targetMonths,
      cashDiscountPct: rawDiscountPct,
      discountedCashPrice,
      monthlyContributionRequired,
      estimatedSavings,
      envelopeDraft,
      rationale: `Juntando R$ ${monthlyContributionRequired.toFixed(
        2
      )}/mês por ${targetMonths} ${
        targetMonths === 1 ? 'mês' : 'meses'
      } no Pote 2A, você compra à vista por R$ ${discountedCashPrice.toFixed(2)}${
        estimatedSavings > 0 ? ` e economiza R$ ${estimatedSavings.toFixed(2)}` : ''
      }.`,
    },
    releaseStepOption: {
      found: releaseFound,
      releaseMonthKey,
      monthsToWait,
      freedMonthlyAmountAtRelease,
      projectedMarginAtRelease,
      rationale: releaseRationale,
    },
  };
}

// =============================================================================
// 8. SOLVER NUMÉRICO DE TIR (BISSEÇÃO) — JUROS EMBUTIDOS & FILTRO PROTOCOLO X
// =============================================================================

/**
 * Calcula a TIR mensal exata por bisseção para fluxo uniforme:
 *   cashPrice = sum_{k=1..n} payment / (1 + r)^k
 */
export function solveMonthlyIrrFromPresentValue(
  presentValue: number,
  payment: number,
  installmentsCount: number
): number {
  const pv = roundMoney(presentValue);
  const pmt = roundMoney(payment);
  const n = Math.max(1, Math.trunc(installmentsCount));

  if (pv <= 0 || pmt <= 0 || pmt * n <= pv + 1e-6) {
    return 0;
  }

  const evalNpv = (rate: number): number => {
    let sum = 0;
    const factor = 1 + rate;
    let denom = factor;
    for (let k = 1; k <= n; k++) {
      sum += pmt / denom;
      denom *= factor;
    }
    return sum - pv;
  };

  let low = 0;
  let high = 1.0;
  while (evalNpv(high) > 0 && high < 16) {
    high *= 2;
  }

  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2;
    if (evalNpv(mid) > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }

  return Number(((low + high) / 2).toFixed(8));
}

export function computePresentValueAtRate(
  payment: number,
  installmentsCount: number,
  monthlyRate: number
): number {
  const pmt = Math.max(0, payment);
  const n = Math.max(1, Math.trunc(installmentsCount));
  const r = Math.max(0, monthlyRate);
  if (r === 0) return roundMoney(pmt * n);

  let pv = 0;
  const factor = 1 + r;
  let denom = factor;
  for (let k = 1; k <= n; k++) {
    pv += pmt / denom;
    denom *= factor;
  }
  return roundMoney(pv);
}

export function evaluatePixVsInstallmentsArbitrage(params: {
  cashPrice: number;
  installmentValue?: number;
  installmentTotal?: number;
  installmentsCount: number;
  netMonthlyCdi?: number;
  shieldBalance: number;
  monthlySurvivalBurnRate: number;
  shieldFloorMonths?: number;
}): PixVsInstallmentsArbitrageResult {
  const cashPrice = Math.max(0, roundMoney(params.cashPrice));
  const count = Math.max(1, Math.trunc(params.installmentsCount || 1));
  const installmentValue =
    params.installmentValue && params.installmentValue > 0
      ? roundMoney(params.installmentValue)
      : roundMoney((params.installmentTotal ?? cashPrice) / count);
  const installmentTotal = roundMoney(
    params.installmentTotal && params.installmentTotal > 0
      ? params.installmentTotal
      : installmentValue * count
  );

  const netMonthlyCdi = Math.max(0, params.netMonthlyCdi ?? DEFAULT_NET_MONTHLY_CDI);
  const nominalDiscountAmount = roundMoney(Math.max(0, installmentTotal - cashPrice));
  const nominalDiscountPct =
    installmentTotal > 0 ? roundMoney((nominalDiscountAmount / installmentTotal) * 100) : 0;

  const impliedMonthlyIrr = solveMonthlyIrrFromPresentValue(cashPrice, installmentValue, count);
  const impliedAnnualIrrPct = Number((((1 + impliedMonthlyIrr) ** 12 - 1) * 100).toFixed(2));
  const presentValueOfInstallments = computePresentValueAtRate(
    installmentValue,
    count,
    netMonthlyCdi
  );
  const netFinancialAdvantageCash = roundMoney(presentValueOfInstallments - cashPrice);

  const shieldFloorMonths = Math.max(0, params.shieldFloorMonths ?? DEFAULT_SHIELD_FLOOR_MONTHS);
  const burnRate = Math.max(0, roundMoney(params.monthlySurvivalBurnRate));
  const shieldBalance = Math.max(0, roundMoney(params.shieldBalance));
  const shieldMonthsCurrent =
    burnRate > 0 ? Number((shieldBalance / burnRate).toFixed(2)) : shieldBalance > 0 ? 12 : 0;
  const shieldFloorProtected = shieldMonthsCurrent >= shieldFloorMonths;

  let recommendedOption: PixVsInstallmentsArbitrageResult['recommendedOption'] = 'installments_and_invest';
  let rationale = '';

  const cashBeatsCdi = impliedMonthlyIrr > netMonthlyCdi + 1e-6 && netFinancialAdvantageCash > 0.01;

  if (!shieldFloorProtected && cashBeatsCdi) {
    recommendedOption = 'programmed_envelope_pote2a';
    rationale = `O desconto à vista supera o CDI líquido (${(impliedMonthlyIrr * 100).toFixed(
      2
    )}% a.m. vs ${(netMonthlyCdi * 100).toFixed(
      2
    )}% a.m.), porém seu Escudo está em ${shieldMonthsCurrent.toFixed(
      1
    )}m (< ${shieldFloorMonths}m do Piso da Fase A). Bloqueado queimar caixa líquido agora: crie um Envelope de Compra Programada no Pote 2A.`;
  } else if (cashBeatsCdi && shieldFloorProtected) {
    recommendedOption = 'pix_cash';
    rationale = `Juros embutidos de ${(impliedMonthlyIrr * 100).toFixed(
      2
    )}% a.m. superam o CDI líquido (${(netMonthlyCdi * 100).toFixed(
      2
    )}% a.m.) com economia real a valor presente de R$ ${netFinancialAdvantageCash.toFixed(
      2
    )} e Escudo acima do piso de ${shieldFloorMonths}m. Pague à vista no Pix.`;
  } else if (!shieldFloorProtected && impliedMonthlyIrr <= netMonthlyCdi) {
    recommendedOption = 'installments_and_invest';
    rationale = `Parcelamento sem custo real acima do CDI (${(impliedMonthlyIrr * 100).toFixed(
      2
    )}% a.m. <= ${(netMonthlyCdi * 100).toFixed(
      2
    )}% a.m.) preserva sua liquidez enquanto o Escudo sobe ao piso de ${shieldFloorMonths}m (respeitando o teto de 20%).`;
  } else {
    recommendedOption = 'installments_and_invest';
    rationale = `Parcelamento supera o desconto à vista investindo o saldo a ${(
      netMonthlyCdi * 100
    ).toFixed(2)}% a.m. líquidos (ganho presente de R$ ${Math.abs(
      netFinancialAdvantageCash
    ).toFixed(2)}).`;
  }

  return {
    cashPrice,
    installmentTotal,
    installmentValue,
    installmentsCount: count,
    nominalDiscountAmount,
    nominalDiscountPct,
    impliedMonthlyIrr,
    impliedAnnualIrrPct,
    netMonthlyCdi,
    presentValueOfInstallments,
    netFinancialAdvantageCash,
    shieldFloorProtected,
    shieldMonthsCurrent,
    shieldFloorMonths,
    recommendedOption,
    rationale,
  };
}

// =============================================================================
// 9. TRAVA DE EVENTO DATADO & ANTECIPAÇÃO DE PARCELAS
// =============================================================================

export function evaluateDatedEventGuard(params: {
  purchaseDate: string;
  eventDate: string;
  requestedInstallments: number;
  purchaseAmount: number;
  cardClosingDay?: number;
  isInternationalEvent?: boolean;
}): DatedEventGuardResult {
  const purchaseDate = (params.purchaseDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const eventDate = (params.eventDate || purchaseDate).slice(0, 10);
  const purchaseMonth = normalizeMonthKey(purchaseDate);
  const eventMonth = normalizeMonthKey(eventDate);
  const closingDay = Math.min(31, Math.max(1, Math.trunc(params.cardClosingDay ?? 15)));
  const purchaseDay = Number(purchaseDate.slice(8, 10)) || 1;
  const firstBillingOffset = purchaseDay >= closingDay ? 1 : 0;
  const firstBillingMonth = addMonthsToMonthKey(purchaseMonth, firstBillingOffset);

  const monthsFromPurchase = Math.max(0, diffCalendarMonths(purchaseMonth, eventMonth));
  const monthsUntilEvent = Math.max(1, monthsFromPurchase);
  const rawMaxBeforeEvent = Math.max(
    1,
    diffCalendarMonths(firstBillingMonth, eventMonth) + (firstBillingOffset === 0 ? 0 : 1)
  );
  const maxAllowedInstallments = Math.max(1, Math.min(monthsUntilEvent, rawMaxBeforeEvent));

  const requestedInstallments = Math.max(1, Math.trunc(params.requestedInstallments || 1));
  const isBlocked = requestedInstallments > maxAllowedInstallments;
  const isInternationalEvent = Boolean(params.isInternationalEvent);
  const suggestCurrencyDCA = isInternationalEvent;
  const purchaseAmount = Math.max(0, roundMoney(params.purchaseAmount));
  const recommendedMonthlyEnvelopeAmount = roundMoney(purchaseAmount / maxAllowedInstallments);

  const rationale = isBlocked
    ? `Bloqueado: evento em ${eventMonth} (em ${monthsUntilEvent} ${
        monthsUntilEvent === 1 ? 'mês' : 'meses'
      }) não permite ${requestedInstallments}x (máximo ${maxAllowedInstallments}x para quitar antes da data).${
        suggestCurrencyDCA
          ? ' Recomendado câmbio fracionado (DCA em moeda forte) via Compra Programada no Pote 2A.'
          : ''
      }`
    : `Liberado: ${requestedInstallments}x quita até a data do evento (${eventMonth}).${
        suggestCurrencyDCA ? ' Evento internacional: ative DCA cambial no Pote 2A.' : ''
      }`;

  return {
    purchaseDate,
    eventDate,
    firstBillingMonth,
    eventBillingMonth: eventMonth,
    monthsUntilEvent,
    maxAllowedInstallments,
    requestedInstallments,
    isBlocked,
    isInternationalEvent,
    suggestCurrencyDCA,
    recommendedMonthlyEnvelopeAmount,
    rationale,
  };
}

export function evaluateInstallmentPrepayment(params: {
  remainingInstallments: number;
  installmentAmount: number;
  prepaymentOfferAmount: number;
  netMonthlyCdi?: number;
  shieldBalance: number;
  monthlySurvivalBurnRate: number;
  shieldFloorMonths?: number;
}): InstallmentPrepaymentResult {
  const remainingInstallments = Math.max(1, Math.trunc(params.remainingInstallments || 1));
  const installmentAmount = Math.max(0, roundMoney(params.installmentAmount));
  const nominalRemainingTotal = roundMoney(remainingInstallments * installmentAmount);
  const prepaymentOfferAmount = Math.max(0, roundMoney(params.prepaymentOfferAmount));
  const discountAmount = roundMoney(Math.max(0, nominalRemainingTotal - prepaymentOfferAmount));
  const discountPct =
    nominalRemainingTotal > 0 ? roundMoney((discountAmount / nominalRemainingTotal) * 100) : 0;

  const netMonthlyCdi = Math.max(0, params.netMonthlyCdi ?? DEFAULT_NET_MONTHLY_CDI);
  const impliedMonthlyIrr = solveMonthlyIrrFromPresentValue(
    prepaymentOfferAmount,
    installmentAmount,
    remainingInstallments
  );
  const presentValueAtCdi = computePresentValueAtRate(
    installmentAmount,
    remainingInstallments,
    netMonthlyCdi
  );
  const netGainVsInvesting = roundMoney(presentValueAtCdi - prepaymentOfferAmount);

  const shieldFloorMonths = Math.max(0, params.shieldFloorMonths ?? DEFAULT_SHIELD_FLOOR_MONTHS);
  const burnRate = Math.max(0, roundMoney(params.monthlySurvivalBurnRate));
  const shieldBalance = Math.max(0, roundMoney(params.shieldBalance));
  const shieldMonthsCurrent =
    burnRate > 0 ? shieldBalance / burnRate : shieldBalance > 0 ? 12 : 0;
  const shieldFloorProtected = shieldMonthsCurrent >= shieldFloorMonths;

  const recommended =
    shieldFloorProtected && impliedMonthlyIrr > netMonthlyCdi + 1e-6 && netGainVsInvesting > 0.01;

  const rationale = !shieldFloorProtected
    ? `Antecipação bloqueada pelo Protocolo X: Escudo em ${shieldMonthsCurrent.toFixed(
        1
      )}m (< ${shieldFloorMonths}m). Não consuma liquidez do piso de emergência.`
    : recommended
    ? `Vale antecipar: o desconto gera retorno implícito de ${(impliedMonthlyIrr * 100).toFixed(
        2
      )}% a.m. (acima do CDI de ${(netMonthlyCdi * 100).toFixed(
        2
      )}% a.m.), ganho líquido de R$ ${netGainVsInvesting.toFixed(
        2
      )} e libera R$ ${installmentAmount.toFixed(2)}/mês no teto de 20%.`
    : `Não compensa antecipar: a taxa implícita do desconto (${(impliedMonthlyIrr * 100).toFixed(
        2
      )}% a.m.) é menor que o rendimento líquido no CDI (${(netMonthlyCdi * 100).toFixed(
        2
      )}% a.m.).`;

  return {
    remainingInstallments,
    installmentAmount,
    nominalRemainingTotal,
    prepaymentOfferAmount,
    discountAmount,
    discountPct,
    impliedMonthlyIrr,
    netMonthlyCdi,
    presentValueAtCdi,
    netGainVsInvesting,
    freedMonthlyCapAmount: installmentAmount,
    shieldFloorProtected,
    recommended,
    rationale,
  };
}

// =============================================================================
// 10. FATURA TRIPARTIDA, PREVISÃO 12M & SCORE INTELIGENTE
// =============================================================================

export function buildInvoiceTripartiteBreakdown(params: {
  cycleId: string;
  creditCards?: CreditCardConfig[];
  transactions?: HouseholdTransaction[];
  legacyExpenses?: ExpenseItem[];
  installmentPlans?: InstallmentPlan[];
  legacyInstallments?: InstallmentPurchase[];
  billReserveVault?: BillReserveVaultEntry[];
}): InvoiceTripartiteSummary {
  const cycleId = monthKeyToCycleId(params.cycleId);
  const monthKey = cycleIdToMonthKey(cycleId);
  const cardMap = new Map<string, CreditCardConfig>();
  for (const c of params.creditCards ?? []) {
    if (c?.id) cardMap.set(c.id, c);
  }

  const acc = new Map<
    string,
    {
      cardId: string;
      cardName: string;
      layer2: number;
      layer4: number;
      layer3: number;
      limitAmount?: number;
    }
  >();

  const ensureCardBucket = (rawCardId?: string | null) => {
    const trimmed = (rawCardId || '').trim();
    const id =
      !trimmed || trimmed === 'sem_cartao' || trimmed === 'default_card'
        ? 'default_card'
        : trimmed;
    let row = acc.get(id);
    if (!row) {
      const cfg = cardMap.get(id);
      row = {
        cardId: id,
        cardName: cfg?.name || (id === 'default_card' ? 'Cartão Geral' : id),
        layer2: 0,
        layer4: 0,
        layer3: 0,
        limitAmount: cfg?.limitAmount,
      };
      acc.set(id, row);
    }
    return row;
  };

  for (const c of params.creditCards ?? []) {
    if (c?.id) ensureCardBucket(c.id);
  }

  for (const tx of params.transactions ?? []) {
    const txBillingCycle = monthKeyToCycleId(tx.billingCycleId || tx.cycleId);
    if (txBillingCycle !== cycleId || (!tx.cardId && !tx.billReserveId && !tx.isRecurringSubscription)) {
      continue;
    }
    const row = ensureCardBucket(tx.cardId);
    const amt = Math.max(0, roundMoney(tx.amount));
    if (
      tx.isRecurringSubscription ||
      tx.bucket === 'fixed_cancelable' ||
      tx.bucket === 'fixed_essential'
    ) {
      row.layer2 = roundMoney(row.layer2 + amt);
    } else {
      row.layer4 = roundMoney(row.layer4 + amt);
    }
  }

  for (const exp of params.legacyExpenses ?? []) {
    if (!exp || exp.paymentMethod !== 'credit' || exp.installmentId) continue;
    const expBillingCycle = exp.billingCycleId
      ? monthKeyToCycleId(exp.billingCycleId)
      : exp.billCompetenceMonth
      ? monthKeyToCycleId(exp.billCompetenceMonth)
      : monthKeyToCycleId(exp.date);
    if (expBillingCycle !== cycleId) continue;
    const row = ensureCardBucket(exp.cardId || exp.bankName);
    const amt = Math.max(0, roundMoney(exp.amount));
    if (exp.isRecurringSubscription || exp.nature === 'fixa' || exp.nature === 'fixo') {
      row.layer2 = roundMoney(row.layer2 + amt);
    } else {
      row.layer4 = roundMoney(row.layer4 + amt);
    }
  }

  for (const entry of params.billReserveVault ?? []) {
    if (!entry || normalizeMonthKey(entry.closingMonth) !== monthKey) continue;
    if (entry.expenseId) {
      const alreadyLinked =
        (params.transactions ?? []).some((t) => t.id === entry.expenseId || t.billReserveId === entry.id) ||
        (params.legacyExpenses ?? []).some((e) => e.id === entry.expenseId || e.billReserveId === entry.id);
      if (alreadyLinked) continue;
    }
    const row = ensureCardBucket(entry.cardId);
    row.layer4 = roundMoney(row.layer4 + Math.max(0, roundMoney(entry.amount)));
  }

  for (const plan of params.installmentPlans ?? []) {
    if (!plan) continue;
    const activeHere =
      diffCalendarMonths(cycleIdToMonthKey(plan.startCycleId), monthKey) >= 0 &&
      diffCalendarMonths(monthKey, cycleIdToMonthKey(plan.endCycleId)) >= 0;
    if (!activeHere) continue;
    const row = ensureCardBucket(plan.cardId);
    const amt = Math.max(0, roundMoney(plan.installmentAmount));
    if (plan.isRecurringSubscription) {
      row.layer2 = roundMoney(row.layer2 + amt);
    } else {
      row.layer3 = roundMoney(row.layer3 + amt);
    }
  }

  for (const inst of params.legacyInstallments ?? []) {
    if (!inst || inst.active === false || inst.type === 'financing' || inst.isExcludedFromMonthlyBudget) {
      continue;
    }
    const startM = normalizeMonthKey(inst.startMonth || monthKey);
    const count = Math.max(1, inst.installmentsCount ?? inst.totalInstallments ?? 1);
    const endM = addMonthsToMonthKey(startM, count - 1);
    if (diffCalendarMonths(startM, monthKey) < 0 || diffCalendarMonths(monthKey, endM) < 0) {
      continue;
    }
    const row = ensureCardBucket(inst.bankName);
    const amt = resolvePlanMonthlyAmount(inst);
    if (inst.isRecurringSubscription) {
      row.layer2 = roundMoney(row.layer2 + amt);
    } else {
      row.layer3 = roundMoney(row.layer3 + amt);
    }
  }

  let layer2RecurringTotal = 0;
  let layer4OneTimeCashVaultTotal = 0;
  let layer3InstallmentsTotal = 0;

  const byCard: InvoiceCardTripartiteBreakdown[] = [];
  for (const item of acc.values()) {
    const totalInvoice = roundMoney(item.layer2 + item.layer4 + item.layer3);
    layer2RecurringTotal = roundMoney(layer2RecurringTotal + item.layer2);
    layer4OneTimeCashVaultTotal = roundMoney(layer4OneTimeCashVaultTotal + item.layer4);
    layer3InstallmentsTotal = roundMoney(layer3InstallmentsTotal + item.layer3);
    byCard.push({
      cardId: item.cardId,
      cardName: item.cardName,
      layer2RecurringSubscriptionsTotal: item.layer2,
      layer4OneTimeCashVaultTotal: item.layer4,
      layer3InstallmentsTotal: item.layer3,
      totalInvoice,
      ...(item.limitAmount && item.limitAmount > 0
        ? {
            physicalLimitAmount: roundMoney(item.limitAmount),
            physicalLimitUtilizationPct: roundMoney((totalInvoice / item.limitAmount) * 100),
          }
        : {}),
    });
  }

  return {
    cycleId,
    layer2RecurringTotal,
    layer4OneTimeCashVaultTotal,
    layer3InstallmentsTotal,
    totalInvoice: roundMoney(layer2RecurringTotal + layer4OneTimeCashVaultTotal + layer3InstallmentsTotal),
    byCard,
  };
}

export function buildTwelveMonthCashForecast(params: {
  startCycleId: string;
  conservativeBaseMonthly: number;
  fixedMonthlyCommitments: number;
  variableMonthlyAverage: number;
  initialFreeCash?: number;
  activePlans: ActiveInstallmentRecordLike[];
  receivableShifts?: Array<Partial<MedicalShiftRecord> & Partial<MedicalShift>>;
  hospitals?: HospitalConfig[];
  careerCosts?: MedicalCareerCostItem[];
  transactionsInStartCycle?: HouseholdTransaction[];
  legacyExpensesInStartCycle?: ExpenseItem[];
}): TwelveMonthCashForecastMonth[] {
  const startCycleId = monthKeyToCycleId(params.startCycleId);
  const hospitalMap = new Map<string, HospitalConfig>();
  for (const h of params.hospitals ?? []) {
    if (h?.id) hospitalMap.set(h.id, h);
    if (h?.name) hospitalMap.set(h.name.toLowerCase(), h);
  }

  const activeCareerCosts = (params.careerCosts ?? []).filter(
    (c) => c && c.active !== false
  );
  const careerCostMonthlyExtra = roundMoney(
    activeCareerCosts.reduce(
      (sum, c) => sum + Math.max(0, roundMoney(c.monthlyEquivalent || 0)),
      0
    )
  );
  const hasStartCycleHistory =
    (params.transactionsInStartCycle?.length ?? 0) > 0 ||
    (params.legacyExpensesInStartCycle?.length ?? 0) > 0;
  const unsettledCareerCostMonthlyStart =
    activeCareerCosts.length > 0 && hasStartCycleHistory
      ? summarizeMedicalCareerCosts({
          costs: activeCareerCosts,
          currentCycleId: startCycleId,
          transactionsInCycle: params.transactionsInStartCycle,
          legacyExpensesInCycle: params.legacyExpensesInStartCycle,
        }).unsettledMonthlyProvisionTotal
      : careerCostMonthlyExtra;

  const months: TwelveMonthCashForecastMonth[] = [];
  let cumulativeFreeCash = roundMoney(params.initialFreeCash ?? 0);
  let prevInstallments = -1;

  for (let offset = 0; offset < 12; offset++) {
    const cycleId = addCyclesToCycleId(startCycleId, offset);
    const monthKey = cycleIdToMonthKey(cycleId);

    // Recebíveis previstos ajustados por pontualidade/risco de atraso do hospital
    let shiftReceivablesAdjusted = 0;
    for (const s of params.receivableShifts ?? []) {
      if (!s) continue;
      const status = String((s as MedicalShiftRecord).status || (s as MedicalShift).v2Status || '');
      if (status === 'paid' || status === 'received' || status === 'defaulted') continue;

      const payDate =
        (s as MedicalShiftRecord).expectedPayDate ||
        (s as MedicalShift).estimatedPayDate ||
        (s as MedicalShiftRecord).shiftDate ||
        (s as MedicalShift).dateWorked;
      if (!payDate) continue;

      const hosp =
        ((s as MedicalShiftRecord).hospitalId
          ? hospitalMap.get(String((s as MedicalShiftRecord).hospitalId))
          : undefined) ||
        (s.institution ? hospitalMap.get(s.institution.toLowerCase()) : undefined);
      const delayDays = Math.max(0, Number(hosp?.defaultDelayDays ?? 0));
      const effectivePayDate = new Date(`${payDate.slice(0, 10)}T12:00:00Z`);
      if (!Number.isNaN(effectivePayDate.getTime()) && delayDays > 0) {
        effectivePayDate.setUTCDate(effectivePayDate.getUTCDate() + delayDays);
      }
      const effectiveMonth = Number.isNaN(effectivePayDate.getTime())
        ? normalizeMonthKey(payDate)
        : effectivePayDate.toISOString().slice(0, 7);

      if (effectiveMonth !== monthKey) continue;

      const net = Math.max(0, roundMoney(Number(s.netAmount ?? s.grossAmount ?? 0)));
      const reliabilityFactor = status === 'disputed' ? 0.5 : status === 'overdue' ? 0.75 : 1;
      shiftReceivablesAdjusted = roundMoney(shiftReceivablesAdjusted + net * reliabilityFactor);
    }

    // Parcelas projetadas que ainda estarão ativas nesse mês futuro
    let installmentsProjected = 0;
    let endingInstallmentsCount = 0;

    for (const plan of params.activePlans ?? []) {
      if (!plan || plan.active === false || plan.isExcludedFromMonthlyBudget) continue;
      const monthly = resolvePlanMonthlyAmount(plan);
      if (monthly <= 0) continue;

      let endsThisMonth = false;
      let activeInMonth = false;
      if (plan.endCycleId) {
        const diffEnd = diffCalendarMonths(monthKey, cycleIdToMonthKey(plan.endCycleId));
        const diffStart = plan.startCycleId
          ? diffCalendarMonths(cycleIdToMonthKey(plan.startCycleId), monthKey)
          : 0;
        activeInMonth = diffStart >= 0 && diffEnd >= 0;
        endsThisMonth = diffEnd === 0;
      } else {
        const rem = resolvePlanRemainingMonths(plan, startCycleId);
        activeInMonth = offset < rem;
        endsThisMonth = offset === rem - 1;
      }

      if (activeInMonth) {
        installmentsProjected = roundMoney(installmentsProjected + monthly);
      }
      if (endsThisMonth) {
        endingInstallmentsCount += 1;
      }
    }

    const releaseStepAmount =
      prevInstallments > 0 && installmentsProjected < prevInstallments
        ? roundMoney(prevInstallments - installmentsProjected)
        : 0;
    const hasReleaseStep = releaseStepAmount > 0.01;
    prevInstallments = installmentsProjected;

    const totalProjectedInflow = roundMoney(
      params.conservativeBaseMonthly + shiftReceivablesAdjusted
    );
    const careerProvisionForMonth =
      offset === 0 ? unsettledCareerCostMonthlyStart : careerCostMonthlyExtra;
    const fixedCommitments = roundMoney(
      Math.max(0, params.fixedMonthlyCommitments) + careerProvisionForMonth
    );
    const variableAverage = roundMoney(Math.max(0, params.variableMonthlyAverage));
    const totalProjectedOutflow = roundMoney(
      fixedCommitments + installmentsProjected + variableAverage
    );
    const netCashDelta = roundMoney(totalProjectedInflow - totalProjectedOutflow);
    cumulativeFreeCash = roundMoney(cumulativeFreeCash + netCashDelta);

    let climate: CashForecastClimate = 'equilibrado';
    if (netCashDelta < -0.01) {
      climate = 'vaca_magra';
    } else if (totalProjectedInflow > 0 && netCashDelta >= totalProjectedInflow * 0.15) {
      climate = 'vaca_gorda';
    }

    months.push({
      monthKey,
      cycleId,
      label: formatShortMonthLabelPt(monthKey),
      conservativeBaseIncome: roundMoney(params.conservativeBaseMonthly),
      shiftReceivablesAdjusted,
      totalProjectedInflow,
      fixedCommitments,
      installmentsProjected,
      variableAverage,
      totalProjectedOutflow,
      netCashDelta,
      cumulativeFreeCash,
      hasReleaseStep,
      releaseStepAmount,
      endingInstallmentsCount,
      climate,
    });
  }

  return months;
}

export function computeSmartSpendingScore(params: {
  commitment: Pick<
    InstallmentCommitmentResult,
    'capUtilizationPct' | 'fragmentationAlert' | 'billShieldFrozen'
  >;
  credit1xTotalInMonth: number;
  credit1xReservedInVaultTotal: number;
  cashArbitrageSavingsTotal?: number;
  prepaymentSavingsTotal?: number;
  avoidedInterestTotal?: number;
}): SmartSpendingScoreResult {
  const util = Math.max(0, params.commitment.capUtilizationPct);

  // 1. Disciplina no teto de 20% (max 30 pts)
  let installmentCapDisciplineScore = 30;
  if (util > 100 || params.commitment.billShieldFrozen) {
    installmentCapDisciplineScore = 0;
  } else if (util > 85) {
    installmentCapDisciplineScore = 10;
  } else if (util > 60) {
    installmentCapDisciplineScore = 22;
  }

  // 2. Controle de Pulverização (max 20 pts)
  const fragmentationControlScore = params.commitment.fragmentationAlert ? 6 : 20;

  // 3. Cofre de Economia / Arbitragem Pix vs Parcelado (max 20 pts)
  const economyVaultTotal = roundMoney(
    Math.max(0, params.cashArbitrageSavingsTotal ?? 0) +
      Math.max(0, params.prepaymentSavingsTotal ?? 0) +
      Math.max(0, params.avoidedInterestTotal ?? 0)
  );
  const cashArbitrageScore =
    economyVaultTotal >= 1000 ? 20 : economyVaultTotal > 0 ? 15 : 10;

  // 4. Cobertura no Cofre de Fatura para Crédito 1x (max 30 pts)
  const oneTimeTotal = Math.max(0, roundMoney(params.credit1xTotalInMonth));
  const vaultedTotal = Math.max(0, roundMoney(params.credit1xReservedInVaultTotal));
  let billReserveComplianceScore = 30;
  if (oneTimeTotal > 0) {
    const coverageRatio = Math.min(1, vaultedTotal / oneTimeTotal);
    billReserveComplianceScore = Math.round(coverageRatio * 30);
  }

  const score = Math.max(
    0,
    Math.min(
      100,
      installmentCapDisciplineScore +
        fragmentationControlScore +
        cashArbitrageScore +
        billReserveComplianceScore
    )
  );

  let grade: SmartSpendingGrade = 'A';
  if (score < 50) grade = 'D';
  else if (score < 70) grade = 'C';
  else if (score < 85) grade = 'B';

  const insights: string[] = [];
  if (installmentCapDisciplineScore < 30) {
    insights.push(
      `Uso do teto de parcelas em ${util.toFixed(0)}% da faixa de 20%; priorize quitação ou Compra Programada.`
    );
  }
  if (fragmentationControlScore < 20) {
    insights.push('Radar de Pulverização ativo: reduza micro-parcelas acumuladas.');
  }
  if (billReserveComplianceScore < 30) {
    insights.push('Mantenha 100% das compras em Crédito 1x travadas no Cofre de Fatura.');
  }
  if (economyVaultTotal > 0) {
    insights.push(
      `Cofre de Economia acumulou R$ ${economyVaultTotal.toFixed(
        2
      )} em descontos à vista e juros evitados.`
    );
  }

  return {
    score,
    grade,
    economyVaultTotal,
    breakdown: {
      installmentCapDisciplineScore,
      fragmentationControlScore,
      cashArbitrageScore,
      billReserveComplianceScore,
    },
    insights,
  };
}
