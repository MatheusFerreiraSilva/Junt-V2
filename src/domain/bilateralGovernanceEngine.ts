import type {
  CoupleAccountData,
  GovernedRuleKey,
  HouseholdConfig,
  InvestmentAllocationPolicy,
  RuleProposalDiffRow,
  SharedRuleProposal,
} from '../types/finance';

export interface GovernedRuleDescriptor {
  key: GovernedRuleKey;
  title: string;
  description: string;
  impactScope: string;
}

export const GOVERNED_RULES_CATALOG: Record<GovernedRuleKey, GovernedRuleDescriptor> = {
  cascade_caps: {
    key: 'cascade_caps',
    title: 'Tetos da Cascata & Estrutura (60/30/10)',
    description: 'Altera limites percentuais de Moradia, Estrutura, Outros Fixos ou Mesadas.',
    impactScope: 'Motor da Cascata de 6 Camadas e Home',
  },
  shield_months: {
    key: 'shield_months',
    title: 'Piso e Alvo do Escudo (Protocolo X)',
    description: 'Define quantos meses de estrutura são exigidos no Piso e Alvo do Escudo.',
    impactScope: 'Transição entre Fases A, B e C dos 3 Potes',
  },
  installment_caps: {
    key: 'installment_caps',
    title: 'Travas de Parcelamento & Reserva',
    description: 'Ajusta os limites da Camada 3 sobre a Renda Base Conservadora.',
    impactScope: 'Simulador e Semáforo de Parcelas',
  },
  allowance_policy: {
    key: 'allowance_policy',
    title: 'Política de Mesadas Híbridas (50/50)',
    description: 'Altera piso, teto e teto de parcelamento pessoal da mesada.',
    impactScope: 'Carteiras individuais na aba Mesada',
  },
  investment_policy: {
    key: 'investment_policy',
    title: 'Estúdio de Estratégia (Protocolo X)',
    description: 'Ajusta proporções dos 3 Potes por fase, Modo Foco, rendimentos e custódia CPF.',
    impactScope: 'Alocação automática Pote 1, Pote 2 e Pote 3',
  },
  budget_rebalance: {
    key: 'budget_rebalance',
    title: 'Contrato de Reequilíbrio Orçamentário',
    description: 'Redefine percentuais e travas de destinação do orçamento do casal.',
    impactScope: 'Limites mensais e competências futuras',
  },
  career_cost_rule: {
    key: 'career_cost_rule',
    title: 'Custo Compartilhado de Carreira Médica',
    description: 'Adiciona ou altera provisionamento 1/12 compartilhado na Camada 2.',
    impactScope: 'Camada 2 — Demais Fixos & Carreira 1/12',
  },
};

export function evaluateBilateralRequirement(params: {
  householdConfig?: Partial<HouseholdConfig> | null;
  coupleAccount?: Partial<CoupleAccountData> | null;
  currentUid?: string | null;
}): {
  requiresCoSign: boolean;
  memberUids: string[];
  partnerUid: string | null;
} {
  const { householdConfig, coupleAccount, currentUid } = params;
  const uidSet = new Set<string>();

  for (const uid of householdConfig?.memberUids ?? []) {
    if (typeof uid === 'string' && uid.trim()) uidSet.add(uid.trim());
  }
  if (typeof coupleAccount?.partner1Uid === 'string' && coupleAccount.partner1Uid.trim()) {
    uidSet.add(coupleAccount.partner1Uid.trim());
  }
  if (typeof coupleAccount?.partner2Uid === 'string' && coupleAccount.partner2Uid.trim()) {
    uidSet.add(coupleAccount.partner2Uid.trim());
  }

  const memberUids = Array.from(uidSet);
  const acting = (currentUid || '').trim();
  const distinctPartner = acting
    ? memberUids.find((uid) => uid !== acting) ?? null
    : memberUids.length >= 2
    ? memberUids[1]
    : null;

  const requiresCoSign = Boolean(acting && memberUids.length >= 2 && distinctPartner);
  return {
    requiresCoSign,
    memberUids,
    partnerUid: distinctPartner,
  };
}

/**
 * Regra absoluta de integridade (espelha `firestore.rules` `/rule_proposals/{proposalId}`):
 * - Somente propostas `pending` podem ser resolvidas;
 * - O autor (`proposedByUid`) NUNCA pode auto-aprovar ou auto-rejeitar.
 */
export function canResolveRuleProposal(
  proposal: Pick<SharedRuleProposal, 'status' | 'proposedByUid'>,
  actingUid?: string | null
): boolean {
  const actor = (actingUid || '').trim();
  if (!actor) return false;
  if (proposal.status !== 'pending') return false;
  return proposal.proposedByUid.trim() !== actor;
}

export function canCancelRuleProposal(
  proposal: Pick<SharedRuleProposal, 'status' | 'proposedByUid'>,
  actingUid?: string | null
): boolean {
  const actor = (actingUid || '').trim();
  if (!actor) return false;
  if (proposal.status !== 'pending') return false;
  return proposal.proposedByUid.trim() === actor;
}

const RULE_FIELD_LABELS: Record<string, string> = {
  mandatoryGoalRate: 'Meta Obrigatória de Investimentos',
  housingCapRate: 'Teto Camada 1 (Moradia)',
  otherFixedCapRate: 'Teto Camada 2 (Outros Fixos & Carreira)',
  routineCapRate: 'Teto Camada 4 (Rotina & 1x)',
  allowancesCapRate: 'Teto Camada 5 (Mesadas)',
  structureCapRate: 'Teto Global de Estrutura',
  shieldFloorMonths: 'Piso do Escudo (meses)',
  shieldTargetMonths: 'Alvo do Escudo (meses)',
  allowanceFloor: 'Piso da Mesada (por parceiro)',
  allowanceCap: 'Teto da Mesada (por parceiro)',
  installmentCapMin: 'Trava Mínima de Parcelas',
  installmentCapTarget: 'Meta Saudável de Parcelas',
  installmentCapMax: 'Teto Máximo de Parcelas',
  mode: 'Modo de Roteamento (Protocolo X)',
  dreamDistributionMode: 'Distribuição entre Sonhos',
  yieldRoutingStrategy: 'Destino dos Rendimentos',
  temporaryFocusGoalId: 'Objetivo em Foco Temporário',
  temporaryFocusRatio: 'Concentração no Foco',
  competence: 'Competência do Plano',
  plannedNetIncome: 'Renda Líquida Planejada',
  investmentsPercentage: 'Investimentos do Orçamento',
  cycleStartDay: 'Dia de Início do Ciclo',
  monthlyNetYieldRate: 'Rendimento Líquido Mensal Esperado',
  title: 'Descrição do Custo',
  category: 'Categoria Médica',
  cadence: 'Cadência',
  amount: 'Valor',
  sharedWithCouple: 'Compartilhado (Casal)',
  isDeductible: 'Dedutível IR / Livro-Caixa',
  renewalDate: 'Vencimento / Renovação',
};

const RATE_FIELDS = new Set([
  'mandatoryGoalRate',
  'housingCapRate',
  'otherFixedCapRate',
  'routineCapRate',
  'allowancesCapRate',
  'structureCapRate',
  'installmentCapMin',
  'installmentCapTarget',
  'installmentCapMax',
  'temporaryFocusRatio',
  'monthlyNetYieldRate',
]);

const CURRENCY_FIELDS = new Set([
  'allowanceFloor',
  'allowanceCap',
  'plannedNetIncome',
  'amount',
  'monthlyEquivalent',
]);

function formatRuleFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (RATE_FIELDS.has(key)) {
      return `${Number((value * 100).toFixed(1))}%`;
    }
    if (CURRENCY_FIELDS.has(key)) {
      return `R$ ${value.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    if (key.toLowerCase().includes('month')) {
      return `${value} meses`;
    }
    if (key.toLowerCase().includes('pct') || key.toLowerCase().includes('percentage')) {
      return `${value}%`;
    }
    return String(value);
  }
  if (typeof value === 'string') {
    if (value === 'auto_shield_phases') return 'Automático por Fases';
    if (value === 'temporary_focus') return 'Foco Temporário';
    if (value === 'sequential_priority') return 'Sequencial (#1 → #2)';
    if (value === 'weighted') return 'Ponderada por Peso';
    if (value === 'accelerate_dreams') return 'Acelerador de Sonhos';
    if (value === 'shield_first') return 'Escudo Primeiro';
    if (value === 'proportional') return 'Proporcional';
    if (value === 'monthly') return 'Mensal';
    if (value === 'annual') return 'Anual (1/12)';
    if (value === 'one_time') return 'Pontual';
    if (value === 'conselho_crm') return 'CRM & Anuidade do Conselho';
    return value;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('phaseA' in obj || 'phaseB' in obj || 'phaseC' in obj) {
      const formatTriple = (t: unknown) => {
        if (!t || typeof t !== 'object') return '—';
        const tr = t as Record<string, number>;
        return `${Math.round((tr.shield ?? 0) * 100)}/${Math.round((tr.dreams ?? 0) * 100)}/${Math.round((tr.wealth ?? 0) * 100)}`;
      };
      return `A ${formatTriple(obj.phaseA)} · B ${formatTriple(obj.phaseB)} · C ${formatTriple(obj.phaseC)}`;
    }
    if ('partnerAPct' in obj && 'partnerBPct' in obj) {
      return `${obj.partnerAPct ?? 50}% / ${obj.partnerBPct ?? 50}%`;
    }
    if ('shield' in obj && 'dreams' in obj && 'wealth' in obj) {
      return `${obj.shield}% / ${obj.dreams}% / ${obj.wealth}%`;
    }
    try {
      return JSON.stringify(obj);
    } catch {
      return '[objeto]';
    }
  }
  return String(value);
}

export function buildRuleProposalDiffRows(
  proposal: Pick<SharedRuleProposal, 'proposedValue' | 'previousValue'>
): RuleProposalDiffRow[] {
  const proposed = proposal.proposedValue ?? {};
  const previous = proposal.previousValue ?? {};
  const rows: RuleProposalDiffRow[] = [];

  for (const [key, nextVal] of Object.entries(proposed)) {
    // Skip internal payload helper keys
    if (key === 'proposalKind' || key === 'rebalanceProposal' || key === 'applyOptions') {
      continue;
    }
    const prevVal = previous[key];
    const beforeLabel = formatRuleFieldValue(key, prevVal);
    const afterLabel = formatRuleFieldValue(key, nextVal);
    if (beforeLabel === afterLabel && prevVal !== undefined) continue;
    rows.push({
      field: RULE_FIELD_LABELS[key] ?? key,
      beforeLabel,
      afterLabel,
    });
  }

  return rows;
}

export function extractHouseholdConfigPatchFromProposal(
  proposal: SharedRuleProposal
): Partial<HouseholdConfig> | null {
  const v = proposal.proposedValue ?? {};
  const patch: Partial<HouseholdConfig> = {};
  const numericKeys: Array<keyof HouseholdConfig> = [
    'mandatoryGoalRate',
    'housingCapRate',
    'otherFixedCapRate',
    'routineCapRate',
    'allowancesCapRate',
    'installmentCapMin',
    'installmentCapMax',
    'installmentCapTarget',
    'structureCapRate',
    'allowanceFloor',
    'allowanceCap',
    'shieldFloorMonths',
    'shieldTargetMonths',
    'defaultShiftTaxRate',
    'cycleStartDay',
    'monthlyNetYieldRate',
  ];

  let hasAny = false;
  for (const k of numericKeys) {
    const raw = v[k];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      (patch as Record<string, unknown>)[k] = raw;
      hasAny = true;
    }
  }

  if (Array.isArray(v.goalAllocationRules)) {
    patch.goalAllocationRules = v.goalAllocationRules as HouseholdConfig['goalAllocationRules'];
    hasAny = true;
  }

  return hasAny ? patch : null;
}

export function extractInvestmentPolicyPatchFromProposal(
  proposal: SharedRuleProposal
): Partial<InvestmentAllocationPolicy> | null {
  if (proposal.targetRuleKey !== 'investment_policy') return null;
  const v = proposal.proposedValue ?? {};
  const patch: Partial<InvestmentAllocationPolicy> = {};

  if (v.mode === 'auto_shield_phases' || v.mode === 'temporary_focus') {
    patch.mode = v.mode;
  }
  if (v.temporaryFocusGoalId !== undefined) {
    patch.temporaryFocusGoalId =
      typeof v.temporaryFocusGoalId === 'string' ? v.temporaryFocusGoalId : null;
  }
  if (v.temporaryFocusRatio !== undefined) {
    patch.temporaryFocusRatio =
      typeof v.temporaryFocusRatio === 'number' ? v.temporaryFocusRatio : null;
  }
  if (v.temporaryFocusReason !== undefined) {
    patch.temporaryFocusReason =
      typeof v.temporaryFocusReason === 'string' ? v.temporaryFocusReason : null;
  }
  if (typeof v.autoDisableFocusOnCompletion === 'boolean') {
    patch.autoDisableFocusOnCompletion = v.autoDisableFocusOnCompletion;
  }
  if (
    v.dreamDistributionMode === 'sequential_priority' ||
    v.dreamDistributionMode === 'weighted'
  ) {
    patch.dreamDistributionMode = v.dreamDistributionMode;
  }
  if (
    v.yieldRoutingStrategy === 'accelerate_dreams' ||
    v.yieldRoutingStrategy === 'shield_first' ||
    v.yieldRoutingStrategy === 'proportional'
  ) {
    patch.yieldRoutingStrategy = v.yieldRoutingStrategy;
  }
  if (v.phaseRatios && typeof v.phaseRatios === 'object') {
    patch.phaseRatios = v.phaseRatios as InvestmentAllocationPolicy['phaseRatios'];
  }
  if (v.expectedAnnualNetYieldPct && typeof v.expectedAnnualNetYieldPct === 'object') {
    patch.expectedAnnualNetYieldPct =
      v.expectedAnnualNetYieldPct as InvestmentAllocationPolicy['expectedAnnualNetYieldPct'];
  }
  if (v.wealthCpfSplitTarget && typeof v.wealthCpfSplitTarget === 'object') {
    patch.wealthCpfSplitTarget =
      v.wealthCpfSplitTarget as InvestmentAllocationPolicy['wealthCpfSplitTarget'];
  }

  return Object.keys(patch).length > 0 ? patch : null;
}
