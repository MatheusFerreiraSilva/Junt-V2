import type {
  HospitalConfig,
  MedicalShiftRecord,
  MedicalTaxRegime,
  MemberTaxProfile,
  PartnerCareerProfile,
  ShiftTaxBreakdown,
} from '../types/finance';
import { clampRate, roundMoney } from './waterfallEngine';

// =============================================================================
// CONSTANTES FISCAIS BRASILEIRAS VIGENTES EM 2026
// =============================================================================

export const INSS_CEILING_2026 = 8475.55;
export const INSS_RPA_RATE_2026 = 0.11;
export const INSS_RPA_MAX_MONTHLY_2026 = roundMoney(INSS_CEILING_2026 * INSS_RPA_RATE_2026); // R$ 932,31
export const INSS_COOP_RATE_2026 = 0.2;
export const INSS_COOP_MAX_MONTHLY_2026 = roundMoney(INSS_CEILING_2026 * INSS_COOP_RATE_2026); // R$ 1.695,11

export const IRRF_EXEMPTION_LIMIT_2026 = 5000.0;
export const IRRF_REDUCER_UPPER_LIMIT_2026 = 7350.0;
export const IRRF_REDUCER_INTERCEPT_2026 = 978.62;
export const IRRF_REDUCER_SLOPE_2026 = 0.133145;
export const IRRF_DEPENDENT_DEDUCTION_2026 = 189.59;

export const LUCRO_PRESUMIDO_IRRF_RATE = 0.015;
export const LUCRO_PRESUMIDO_CSRF_RATE = 0.0465;
export const LUCRO_PRESUMIDO_QUARTERLY_COMPLEMENT_RATE = 0.0518;

export const DIVIDEND_50K_MONTHLY_THRESHOLD_2026 = 50000.0;

export type CanonicalMedicalTaxRegime =
  | 'scholarship_exempt'
  | 'pf_rpa'
  | 'pf_clt'
  | 'cooperative'
  | 'pj_simples_anexo3'
  | 'pj_simples_anexo5'
  | 'pj_lucro_presumido';

export function normalizeMedicalTaxRegime(regime: MedicalTaxRegime): CanonicalMedicalTaxRegime {
  switch (regime) {
    case 'bolsa_isenta':
    case 'scholarship_exempt':
      return 'scholarship_exempt';
    case 'pj_simples_anexo_iii':
    case 'pj_simples_anexo3':
      return 'pj_simples_anexo3';
    case 'pj_simples_anexo_v':
    case 'pj_simples_anexo5':
      return 'pj_simples_anexo5';
    case 'cooperative':
      return 'cooperative';
    case 'pj_lucro_presumido':
      return 'pj_lucro_presumido';
    case 'pf_clt':
      return 'pf_clt';
    case 'pf_rpa':
    default:
      return 'pf_rpa';
  }
}

export interface ShiftTaxMonthlyContext {
  priorGrossInMonth?: number;
  priorInssRetainedInMonth?: number;
  priorTaxableBaseInMonth?: number;
  priorIrrfRetainedInMonth?: number;
}

export interface CalculateShiftNetBreakdownParams {
  grossAmount: number;
  taxProfile: MemberTaxProfile;
  hospitalConfig?: HospitalConfig;
  monthlyContext?: ShiftTaxMonthlyContext;
}

/**
 * Calcula o IRRF mensal acumulado conforme a regra de 2026 (Lei nº 15.270/2025):
 * - Base tributável mensal até R$ 5.000,00 -> isenção total (R$ 0,00).
 * - Base de R$ 5.000,01 até R$ 7.350,00 -> tabela progressiva menos redutor
 *   progressivo max(0, 978,62 - 0,133145 * Base).
 * - Base acima de R$ 7.350,00 -> alíquota cheia de 27,5% (parcela a deduzir R$ 908,73).
 */
export function computeMonthlyIrrf2026(monthlyTaxableBase: number): number {
  const base = Math.max(0, Number.isFinite(monthlyTaxableBase) ? monthlyTaxableBase : 0);
  if (base <= IRRF_EXEMPTION_LIMIT_2026) {
    return 0;
  }

  let progressiveTax = 0;
  if (base <= 2428.8) {
    progressiveTax = 0;
  } else if (base <= 2826.65) {
    progressiveTax = base * 0.075 - 182.16;
  } else if (base <= 3751.05) {
    progressiveTax = base * 0.15 - 394.16;
  } else if (base <= 4664.68) {
    progressiveTax = base * 0.225 - 675.49;
  } else {
    progressiveTax = base * 0.275 - 908.73;
  }

  if (base <= IRRF_REDUCER_UPPER_LIMIT_2026) {
    const reducer = Math.max(
      0,
      IRRF_REDUCER_INTERCEPT_2026 - IRRF_REDUCER_SLOPE_2026 * base
    );
    return roundMoney(Math.max(0, progressiveTax - reducer));
  }

  return roundMoney(Math.max(0, progressiveTax));
}

function resolveSimplesEffectiveRate(
  anexo: 'anexo3' | 'anexo5',
  annualRevenue12m: number | undefined,
  customEffectiveRate: number | undefined
): number {
  if (customEffectiveRate !== undefined && Number.isFinite(customEffectiveRate)) {
    return clampRate(customEffectiveRate, 0, 0.5);
  }

  const rbt12 = Math.max(0, Number.isFinite(annualRevenue12m ?? 0) ? annualRevenue12m ?? 0 : 0);
  if (rbt12 <= 180000) {
    return anexo === 'anexo3' ? 0.06 : 0.155;
  }

  const brackets =
    anexo === 'anexo3'
      ? [
          { upTo: 360000, rate: 0.112, deduction: 9360 },
          { upTo: 720000, rate: 0.135, deduction: 17640 },
          { upTo: 1800000, rate: 0.16, deduction: 35640 },
          { upTo: 3600000, rate: 0.21, deduction: 125640 },
          { upTo: 4800000, rate: 0.33, deduction: 648000 },
        ]
      : [
          { upTo: 360000, rate: 0.18, deduction: 4500 },
          { upTo: 720000, rate: 0.195, deduction: 9900 },
          { upTo: 1800000, rate: 0.205, deduction: 17100 },
          { upTo: 3600000, rate: 0.23, deduction: 62100 },
          { upTo: 4800000, rate: 0.305, deduction: 540000 },
        ];

  const matched = brackets.find((b) => rbt12 <= b.upTo) ?? brackets[brackets.length - 1];
  const effective = (rbt12 * matched.rate - matched.deduction) / rbt12;
  return clampRate(effective, 0, 0.5);
}

function estimateExternalInssPaid(taxProfile: MemberTaxProfile): number {
  if (
    typeof taxProfile.externalInssPaidMonthly === 'number' &&
    Number.isFinite(taxProfile.externalInssPaidMonthly)
  ) {
    return Math.max(0, roundMoney(taxProfile.externalInssPaidMonthly));
  }
  if (
    typeof taxProfile.otherMonthlyCltGross === 'number' &&
    Number.isFinite(taxProfile.otherMonthlyCltGross) &&
    taxProfile.otherMonthlyCltGross > 0
  ) {
    const cappedGross = Math.min(INSS_CEILING_2026, taxProfile.otherMonthlyCltGross);
    return roundMoney(cappedGross * INSS_RPA_RATE_2026);
  }
  return 0;
}

function computeCumulativeShiftIrrf(params: {
  shiftTaxableBeforeDependents: number;
  dependentsCount: number;
  monthlyContext?: ShiftTaxMonthlyContext;
}): { irrfAmount: number; newCumulativeTaxableBase: number } {
  const { shiftTaxableBeforeDependents, dependentsCount, monthlyContext } = params;
  const totalDependentsDeduction = roundMoney(
    Math.max(0, dependentsCount) * IRRF_DEPENDENT_DEDUCTION_2026
  );

  const priorBase = Math.max(0, monthlyContext?.priorTaxableBaseInMonth ?? 0);
  const priorIrrf = Math.max(0, monthlyContext?.priorIrrfRetainedInMonth ?? 0);
  const priorGross = Math.max(0, monthlyContext?.priorGrossInMonth ?? 0);
  const priorInss = Math.max(0, monthlyContext?.priorInssRetainedInMonth ?? 0);

  let effectiveShiftBaseAddition = Math.max(0, shiftTaxableBeforeDependents);
  if (priorBase === 0 && totalDependentsDeduction > 0) {
    const priorPreDepNet = Math.max(0, priorGross - priorInss);
    const remainingDepAllowance = Math.max(0, totalDependentsDeduction - priorPreDepNet);
    effectiveShiftBaseAddition = Math.max(0, effectiveShiftBaseAddition - remainingDepAllowance);
  }

  const newCumulativeTaxableBase = roundMoney(priorBase + effectiveShiftBaseAddition);
  const totalCumulativeIrrf = computeMonthlyIrrf2026(newCumulativeTaxableBase);
  const irrfAmount = roundMoney(Math.max(0, totalCumulativeIrrf - priorIrrf));

  return { irrfAmount, newCumulativeTaxableBase };
}

/**
 * Motor tributário puro (regras brasileiras 2026) para um único plantão médico,
 * suportando cálculo marginal no mês via `monthlyContext`.
 */
export function calculateShiftNetBreakdown(
  params: CalculateShiftNetBreakdownParams
): ShiftTaxBreakdown {
  const grossAmount = Math.max(
    0,
    roundMoney(Number.isFinite(params.grossAmount) ? params.grossAmount : 0)
  );
  const taxProfile = params.taxProfile;
  const canonicalRegime = normalizeMedicalTaxRegime(taxProfile.regime);

  const intermediaryRate = clampRate(params.hospitalConfig?.intermediaryFeeRate ?? 0, 0, 0.5);
  const intermediaryFeeAmount = roundMoney(grossAmount * intermediaryRate);

  if (grossAmount <= 0) {
    return {
      grossAmount: 0,
      inssAmount: 0,
      irrfAmount: 0,
      issAmount: 0,
      simplesOrPresumidoAmount: 0,
      adminFeeAmount: 0,
      pjTaxesAmount: 0,
      intermediaryFeeAmount: 0,
      totalDeductions: 0,
      netAmount: 0,
      retainedAtSource: canonicalRegime !== 'pj_simples_anexo3' && canonicalRegime !== 'pj_simples_anexo5' && canonicalRegime !== 'pj_lucro_presumido',
      taxVaultProvision: 0,
      regimeApplied: taxProfile.regime,
      regime: taxProfile.regime,
      effectiveTaxRate: 0,
    };
  }

  let inssAmount = 0;
  let irrfAmount = 0;
  let issAmount = 0;
  let simplesOrPresumidoAmount = 0;
  let adminFeeAmount = 0;
  let retainedAtSource = true;
  let taxVaultProvision = 0;

  if (canonicalRegime === 'scholarship_exempt') {
    retainedAtSource = true;
    taxVaultProvision = 0;
  } else if (canonicalRegime === 'pf_rpa' || canonicalRegime === 'pf_clt') {
    const externalInss = estimateExternalInssPaid(taxProfile);
    const priorInss = Math.max(0, params.monthlyContext?.priorInssRetainedInMonth ?? 0);
    const remainingInssCap = Math.max(
      0,
      roundMoney(INSS_RPA_MAX_MONTHLY_2026 - externalInss - priorInss)
    );
    inssAmount = roundMoney(Math.min(remainingInssCap, roundMoney(grossAmount * INSS_RPA_RATE_2026)));

    if (!taxProfile.hasFixedIss && canonicalRegime === 'pf_rpa') {
      const issRate = clampRate(taxProfile.issRate ?? taxProfile.customIssRate ?? 0.05, 0, 0.25);
      issAmount = roundMoney(grossAmount * issRate);
    }

    const { irrfAmount: marginalIrrf } = computeCumulativeShiftIrrf({
      shiftTaxableBeforeDependents: Math.max(0, grossAmount - inssAmount),
      dependentsCount: taxProfile.dependentsCount ?? 0,
      monthlyContext: params.monthlyContext,
    });
    irrfAmount = marginalIrrf;
    retainedAtSource = true;
    taxVaultProvision = 0;
  } else if (canonicalRegime === 'cooperative') {
    const coopAdminFeeRate = clampRate(taxProfile.coopAdminFeeRate ?? 0.05, 0, 0.5);
    adminFeeAmount = roundMoney(grossAmount * coopAdminFeeRate);
    const cooperadoCredit = Math.max(0, roundMoney(grossAmount - adminFeeAmount));

    const externalInss = estimateExternalInssPaid(taxProfile);
    const priorInss = Math.max(0, params.monthlyContext?.priorInssRetainedInMonth ?? 0);
    const remainingInssCap = Math.max(
      0,
      roundMoney(INSS_COOP_MAX_MONTHLY_2026 - externalInss - priorInss)
    );
    inssAmount = roundMoney(
      Math.min(remainingInssCap, roundMoney(cooperadoCredit * INSS_COOP_RATE_2026))
    );

    const { irrfAmount: marginalIrrf } = computeCumulativeShiftIrrf({
      shiftTaxableBeforeDependents: Math.max(0, cooperadoCredit - inssAmount),
      dependentsCount: taxProfile.dependentsCount ?? 0,
      monthlyContext: params.monthlyContext,
    });
    irrfAmount = marginalIrrf;
    retainedAtSource = true;
    taxVaultProvision = 0;
  } else if (canonicalRegime === 'pj_simples_anexo3' || canonicalRegime === 'pj_simples_anexo5') {
    const anexo = canonicalRegime === 'pj_simples_anexo3' ? 'anexo3' : 'anexo5';
    const effectiveRate = resolveSimplesEffectiveRate(
      anexo,
      taxProfile.annualSimplesRevenue12m,
      taxProfile.customEffectiveRate
    );
    simplesOrPresumidoAmount = roundMoney(grossAmount * effectiveRate);
    retainedAtSource = false;
    taxVaultProvision = simplesOrPresumidoAmount;
  } else if (canonicalRegime === 'pj_lucro_presumido') {
    irrfAmount = roundMoney(grossAmount * LUCRO_PRESUMIDO_IRRF_RATE);
    const csrfRetained = roundMoney(grossAmount * LUCRO_PRESUMIDO_CSRF_RATE);
    const issRate = taxProfile.hasFixedIss
      ? 0
      : clampRate(taxProfile.issRate ?? taxProfile.customIssRate ?? 0.05, 0, 0.05);
    issAmount = roundMoney(grossAmount * issRate);
    const quarterlyComplement = roundMoney(grossAmount * LUCRO_PRESUMIDO_QUARTERLY_COMPLEMENT_RATE);

    simplesOrPresumidoAmount = roundMoney(csrfRetained + quarterlyComplement);
    retainedAtSource = false;
    taxVaultProvision = quarterlyComplement;
  }

  const rawTotalDeductions = roundMoney(
    inssAmount +
      irrfAmount +
      issAmount +
      simplesOrPresumidoAmount +
      adminFeeAmount +
      intermediaryFeeAmount
  );
  const totalDeductions = Math.min(grossAmount, rawTotalDeductions);
  const netAmount = roundMoney(Math.max(0, grossAmount - totalDeductions));
  const effectiveTaxRate = grossAmount > 0 ? Number((totalDeductions / grossAmount).toFixed(4)) : 0;

  return {
    grossAmount,
    inssAmount,
    irrfAmount,
    issAmount,
    simplesOrPresumidoAmount,
    adminFeeAmount,
    pjTaxesAmount: simplesOrPresumidoAmount,
    intermediaryFeeAmount,
    totalDeductions,
    netAmount,
    retainedAtSource,
    taxVaultProvision,
    regimeApplied: taxProfile.regime,
    regime: taxProfile.regime,
    effectiveTaxRate,
  };
}

function normalizeHospitalNameForMatch(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function findHospitalConfigForShift(
  shift: MedicalShiftRecord,
  hospitals?: HospitalConfig[]
): HospitalConfig | undefined {
  if (!hospitals || hospitals.length === 0) return undefined;
  if (shift.hospitalId) {
    const byId = hospitals.find((h) => h.id === shift.hospitalId);
    if (byId) return byId;
  }
  const targetName = normalizeHospitalNameForMatch(shift.institution);
  return hospitals.find((h) => normalizeHospitalNameForMatch(h.name) === targetName);
}

/**
 * Recalcula todos os plantões do mês em ordem cronológica por médico (`doctorUid`),
 * aplicando a progressividade marginal mensal de INSS e IRRF 2026 sem dupla contagem.
 */
export function recalculateMonthlyShiftsTaxes(
  shifts: MedicalShiftRecord[],
  partnerProfiles: Record<string, PartnerCareerProfile> = {},
  hospitals?: HospitalConfig[]
): MedicalShiftRecord[] {
  const result = shifts.map((s) => ({ ...s }));
  const groupedIndices = new Map<string, number[]>();

  result.forEach((shift, idx) => {
    const monthKey = (shift.shiftDate || shift.expectedPayDate || '').slice(0, 7) || 'unknown';
    const key = `${shift.doctorUid || 'unknown'}::${monthKey}`;
    const list = groupedIndices.get(key) ?? [];
    list.push(idx);
    groupedIndices.set(key, list);
  });

  for (const indices of groupedIndices.values()) {
    indices.sort((a, b) => {
      const sa = result[a];
      const sb = result[b];
      const dateCmp = (sa.shiftDate || '').localeCompare(sb.shiftDate || '');
      if (dateCmp !== 0) return dateCmp;
      return (sa.id || '').localeCompare(sb.id || '');
    });

    let priorGrossInMonth = 0;
    let priorInssRetainedInMonth = 0;
    let priorTaxableBaseInMonth = 0;
    let priorIrrfRetainedInMonth = 0;

    for (const idx of indices) {
      const shift = result[idx];
      if (shift.status === 'defaulted') continue;

      const hospitalConfig = findHospitalConfigForShift(shift, hospitals);
      const profileFromPartner = partnerProfiles[shift.doctorUid]?.taxProfile;
      const taxProfile: MemberTaxProfile = profileFromPartner ?? {
        regime: hospitalConfig?.defaultTaxRegime ?? 'pf_rpa',
      };

      const breakdown = calculateShiftNetBreakdown({
        grossAmount: shift.grossAmount,
        taxProfile,
        hospitalConfig,
        monthlyContext: {
          priorGrossInMonth,
          priorInssRetainedInMonth,
          priorTaxableBaseInMonth,
          priorIrrfRetainedInMonth,
        },
      });

      const canonical = normalizeMedicalTaxRegime(taxProfile.regime);
      if (canonical === 'pf_rpa' || canonical === 'pf_clt' || canonical === 'cooperative') {
        const shiftContributionBeforeDep =
          canonical === 'cooperative'
            ? Math.max(0, breakdown.grossAmount - (breakdown.adminFeeAmount ?? 0) - breakdown.inssAmount)
            : Math.max(0, breakdown.grossAmount - breakdown.inssAmount);

        const { newCumulativeTaxableBase } = computeCumulativeShiftIrrf({
          shiftTaxableBeforeDependents: shiftContributionBeforeDep,
          dependentsCount: taxProfile.dependentsCount ?? 0,
          monthlyContext: {
            priorGrossInMonth,
            priorInssRetainedInMonth,
            priorTaxableBaseInMonth,
            priorIrrfRetainedInMonth,
          },
        });

        priorGrossInMonth = roundMoney(
          priorGrossInMonth +
            (canonical === 'cooperative'
              ? Math.max(0, breakdown.grossAmount - (breakdown.adminFeeAmount ?? 0))
              : breakdown.grossAmount)
        );
        priorInssRetainedInMonth = roundMoney(priorInssRetainedInMonth + breakdown.inssAmount);
        priorTaxableBaseInMonth = newCumulativeTaxableBase;
        priorIrrfRetainedInMonth = roundMoney(priorIrrfRetainedInMonth + breakdown.irrfAmount);
      }

      result[idx] = {
        ...shift,
        netAmount: breakdown.netAmount,
        taxBreakdown: breakdown,
      };
    }
  }

  return result;
}

export type MedicalTaxAlertType =
  | 'pf_irrf_threshold'
  | 'simples_bracket_warning'
  | 'dividend_50k_warning';

export interface MedicalTaxAlert {
  id: string;
  type: MedicalTaxAlertType;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  recommendation?: string;
}

/**
 * Gera alertas tributários preventivos para 2026 com base nos plantões do mês e perfil fiscal.
 */
export function generateMedicalTaxAlerts(
  monthlyShifts: MedicalShiftRecord[],
  taxProfile: MemberTaxProfile
): MedicalTaxAlert[] {
  const alerts: MedicalTaxAlert[] = [];
  const canonical = normalizeMedicalTaxRegime(taxProfile.regime);

  const activeShifts = monthlyShifts.filter((s) => s && s.status !== 'defaulted');
  const totalMonthlyGross = roundMoney(
    activeShifts.reduce((sum, s) => sum + Math.max(0, s.grossAmount || 0), 0)
  );
  const totalMonthlyInss = roundMoney(
    activeShifts.reduce((sum, s) => sum + Math.max(0, s.taxBreakdown?.inssAmount ?? 0), 0)
  );
  const dependentsDeduction = roundMoney(
    Math.max(0, taxProfile.dependentsCount ?? 0) * IRRF_DEPENDENT_DEDUCTION_2026
  );
  const estimatedTaxableBase = roundMoney(
    Math.max(0, totalMonthlyGross - totalMonthlyInss - dependentsDeduction)
  );

  // 1. Alerta de faixa PF/RPA x PJ Simples (isenção de R$ 5.000 vs alíquota cheia acima de R$ 7.350)
  if (canonical === 'pf_rpa' || canonical === 'cooperative' || canonical === 'pf_clt') {
    if (estimatedTaxableBase > IRRF_REDUCER_UPPER_LIMIT_2026) {
      alerts.push({
        id: 'alert_pf_irrf_full_275',
        type: 'pf_irrf_threshold',
        severity: 'warning',
        title: 'Base PF acima da faixa de transição de 2026 (R$ 7.350/mês)',
        message: `Seus plantões somam base tributável estimada de R$ ${estimatedTaxableBase.toFixed(
          2
        )} neste mês, entrando na alíquota cheia de 27,5% do IRRF.`,
        recommendation:
          'Compare com PJ Simples Nacional Anexo III (a partir de 6% com Fator R ≥ 28%) para reduzir mordida fiscal.',
      });
    } else if (estimatedTaxableBase > IRRF_EXEMPTION_LIMIT_2026) {
      alerts.push({
        id: 'alert_pf_irrf_transition',
        type: 'pf_irrf_threshold',
        severity: 'info',
        title: 'Plantões cruzaram o limite de isenção de R$ 5.000/mês',
        message: `Sua base tributável mensal chegou a R$ ${estimatedTaxableBase.toFixed(
          2
        )} e já sofre retenção progressiva do IRRF 2026.`,
        recommendation:
          'Avalie concentrar novos plantões em CNPJ Anexo III caso supere R$ 7.350/mês com frequência.',
      });
    }
  }

  // 2. Alerta de desenquadramento de faixa no Simples Nacional ou Fator R
  if (canonical === 'pj_simples_anexo3' || canonical === 'pj_simples_anexo5') {
    const projectedAnnual = Math.max(
      taxProfile.annualSimplesRevenue12m ?? 0,
      roundMoney(totalMonthlyGross * 12)
    );

    if (canonical === 'pj_simples_anexo5' || taxProfile.dependsOnFatorR) {
      alerts.push({
        id: 'alert_simples_fator_r',
        type: 'simples_bracket_warning',
        severity: canonical === 'pj_simples_anexo5' ? 'warning' : 'info',
        title:
          canonical === 'pj_simples_anexo5'
            ? 'PJ enquadrada no Anexo V (alíquota inicial 15,5%)'
            : 'Atenção ao Fator R ≥ 28% do Simples Nacional',
        message:
          canonical === 'pj_simples_anexo5'
            ? 'Sem pró-labore suficiente (Fator R ≥ 28%), a tributação sobe de ~6% (Anexo III) para 15,5%+.'
            : 'Mantenha o pró-labore mensal igual ou superior a 28% do faturamento bruto para preservar o Anexo III.',
        recommendation: 'Alinhe o pró-labore mensal com a contabilidade antes do fechamento da competência.',
      });
    } else if (projectedAnnual >= 162000) {
      const nextCeiling =
        projectedAnnual <= 180000
          ? 180000
          : projectedAnnual <= 360000
          ? 360000
          : projectedAnnual <= 720000
          ? 720000
          : 1800000;
      alerts.push({
        id: 'alert_simples_bracket',
        type: 'simples_bracket_warning',
        severity: projectedAnnual > 180000 ? 'warning' : 'info',
        title: 'Aproximação / mudança de faixa do Simples Nacional (RBT12)',
        message: `Faturamento 12M projetado de R$ ${projectedAnnual.toFixed(
          2
        )} próximo ou acima do teto de R$ ${nextCeiling.toLocaleString('pt-BR')} do Anexo III.`,
        recommendation: 'Revise a alíquota efetiva do DAS no Cofre da Receita para evitar subprovisionamento.',
      });
    }
  }

  // 3. Alerta de dividendo mensal > R$ 50.000 (IRPFM / retenção de 10% em 2026)
  const expectedDividend = Math.max(0, taxProfile.monthlyExpectedDividend ?? 0);
  if (expectedDividend > DIVIDEND_50K_MONTHLY_THRESHOLD_2026) {
    alerts.push({
      id: 'alert_dividend_50k',
      type: 'dividend_50k_warning',
      severity: 'critical',
      title: 'Distribuição mensal de lucros acima de R$ 50.000',
      message: `Distribuição prevista de R$ ${expectedDividend.toFixed(
        2
      )} por uma única PJ ultrapassa o teto mensal de R$ 50.000,00 (regra IRPFM 2026 com retenção de 10% na fonte).`,
      recommendation:
        'Consulte seu contador para escalonar a distribuição de dividendos entre competências ou manter reservas na PJ.',
    });
  }

  return alerts;
}
