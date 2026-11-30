import { describe, expect, it } from 'vitest';
import {
  INSS_CEILING_2026,
  INSS_COOP_MAX_MONTHLY_2026,
  INSS_RPA_MAX_MONTHLY_2026,
  calculateShiftNetBreakdown,
  computeMonthlyIrrf2026,
  generateMedicalTaxAlerts,
  recalculateMonthlyShiftsTaxes,
} from '../taxShiftEngine';
import { calculateCycleLiquidity } from '../waterfallEngine';
import type {
  HospitalConfig,
  MedicalShiftRecord,
  PartnerCareerProfile,
} from '../../types/finance';

describe('taxShiftEngine (Motor Tributário Médico 2026 — Protocolo D.1)', () => {
  it('Cenário 1: Bolsa / Graduação / Internato (scholarship_exempt) aplica 0% de imposto e preserva 100% do líquido', () => {
    const breakdown = calculateShiftNetBreakdown({
      grossAmount: 4106.09,
      taxProfile: { regime: 'scholarship_exempt' },
    });

    expect(breakdown.inssAmount).toBe(0);
    expect(breakdown.irrfAmount).toBe(0);
    expect(breakdown.issAmount).toBe(0);
    expect(breakdown.simplesOrPresumidoAmount).toBe(0);
    expect(breakdown.totalDeductions).toBe(0);
    expect(breakdown.netAmount).toBe(4106.09);
    expect(breakdown.retainedAtSource).toBe(true);
    expect(breakdown.taxVaultProvision).toBe(0);

    // Alias legado bolsa_isenta com taxa administrativa hospitalar opcional
    const withFee = calculateShiftNetBreakdown({
      grossAmount: 1000,
      taxProfile: { regime: 'bolsa_isenta' },
      hospitalConfig: { id: 'h1', name: 'Liga Acadêmica', intermediaryFeeRate: 0.02 },
    });
    expect(withFee.intermediaryFeeAmount).toBe(20);
    expect(withFee.netAmount).toBe(980);
  });

  it('Cenário 2: PF / RPA respeita teto INSS 2026 (R$ 8.475,55 -> max R$ 932,31), isenção IRRF até R$ 5.000, redutor 2026 (5k-7.35k), alíquota cheia > 7.35k e ISS fixo', () => {
    expect(INSS_CEILING_2026).toBe(8475.55);
    expect(INSS_RPA_MAX_MONTHLY_2026).toBe(932.31);
    expect(INSS_COOP_MAX_MONTHLY_2026).toBe(1695.11);

    // Base até R$ 5.000 -> IRRF = 0
    expect(computeMonthlyIrrf2026(5000)).toBe(0);
    // Base R$ 6.000 -> redutor 2026 = 978.62 - 0.133145 * 6000 = 179.75; 6000*0.275 - 908.73 - 179.75 = 561.52
    expect(computeMonthlyIrrf2026(6000)).toBe(561.52);
    // Base R$ 10.000 -> cheia 27.5%: 2750 - 908.73 = 1841.27
    expect(computeMonthlyIrrf2026(10000)).toBe(1841.27);

    // Plantão único R$ 3.000 PF RPA com ISS fixo municipal -> INSS 11% = 330, base = 2.670 <= 5.000 -> IRRF 0, ISS 0
    const lowShift = calculateShiftNetBreakdown({
      grossAmount: 3000,
      taxProfile: { regime: 'pf_rpa', hasFixedIss: true },
    });
    expect(lowShift.inssAmount).toBe(330);
    expect(lowShift.irrfAmount).toBe(0);
    expect(lowShift.issAmount).toBe(0);
    expect(lowShift.netAmount).toBe(2670);

    // Plantão único R$ 12.000 PF RPA sem ISS fixo (ISS 5%), considerando externalInssPaidMonthly = R$ 500
    // INSS restante até teto 932,31 = 432,31; ISS 5% = 600; Base IRRF = 12000 - 432.31 = 11567.69
    // IRRF = 11567.69 * 0.275 - 908.73 = 2272.38
    const highShift = calculateShiftNetBreakdown({
      grossAmount: 12000,
      taxProfile: {
        regime: 'pf_rpa',
        hasFixedIss: false,
        issRate: 0.05,
        externalInssPaidMonthly: 500,
      },
    });
    expect(highShift.inssAmount).toBe(432.31);
    expect(highShift.issAmount).toBe(600);
    expect(highShift.irrfAmount).toBe(2272.38);
    expect(highShift.retainedAtSource).toBe(true);
    expect(highShift.taxVaultProvision).toBe(0);
    expect(highShift.netAmount).toBe(8695.31);
  });

  it('Cenário 3: PJ Simples Anexo III/V, Lucro Presumido e Cooperativa separam taxVaultProvision no Cofre da Receita fora do caixa livre', () => {
    const simplesAnexo3 = calculateShiftNetBreakdown({
      grossAmount: 2000,
      taxProfile: { regime: 'pj_simples_anexo3', annualSimplesRevenue12m: 150000 },
    });
    expect(simplesAnexo3.simplesOrPresumidoAmount).toBe(120); // 6%
    expect(simplesAnexo3.retainedAtSource).toBe(false);
    expect(simplesAnexo3.taxVaultProvision).toBe(120);
    expect(simplesAnexo3.netAmount).toBe(1880);

    const simplesAnexo5 = calculateShiftNetBreakdown({
      grossAmount: 2000,
      taxProfile: { regime: 'pj_simples_anexo5', annualSimplesRevenue12m: 120000 },
    });
    expect(simplesAnexo5.simplesOrPresumidoAmount).toBe(310); // 15.5%
    expect(simplesAnexo5.taxVaultProvision).toBe(310);
    expect(simplesAnexo5.netAmount).toBe(1690);

    // Lucro Presumido: 1.5% IRRF + 4.65% CSRF + 5% ISS retidos + 5.18% complemento trimestral no Cofre
    const presumido = calculateShiftNetBreakdown({
      grossAmount: 10000,
      taxProfile: { regime: 'pj_lucro_presumido', issRate: 0.05 },
    });
    expect(presumido.irrfAmount).toBe(150);
    expect(presumido.issAmount).toBe(500);
    expect(presumido.taxVaultProvision).toBe(518);
    expect(presumido.retainedAtSource).toBe(false);
    expect(presumido.simplesOrPresumidoAmount).toBe(983); // 465 CSRF + 518 complemento
    expect(presumido.netAmount).toBe(8367);

    // Cooperativa: 5% taxa adm + 20% INSS sobre crédito do cooperado + IRRF
    const coop = calculateShiftNetBreakdown({
      grossAmount: 5000,
      taxProfile: { regime: 'cooperative', coopAdminFeeRate: 0.05 },
    });
    expect(coop.adminFeeAmount).toBe(250);
    expect(coop.inssAmount).toBe(950); // 20% de 4.750 <= 1.695,11
    expect(coop.irrfAmount).toBe(0); // 4750 - 950 = 3800 <= 5000
    expect(coop.netAmount).toBe(3800);
    expect(coop.retainedAtSource).toBe(true);

    // Integração com waterfallEngine: DAS/provisão fica trancada em taxVaultLockedTotal e fora de newNetIncome
    const paidPjShift: MedicalShiftRecord = {
      id: 'pj-paid-1',
      doctorUid: 'uid-a',
      institution: 'Hospital Copa Star',
      shiftDate: '2026-11-05',
      hours: 12,
      grossAmount: 2000,
      netAmount: simplesAnexo3.netAmount,
      status: 'paid',
      expectedPayDate: '2026-11-20',
      paidAt: '2026-11-20',
      paidAmount: 2000, // Hospital depositou bruto R$ 2.000 na conta PJ
      taxBreakdown: simplesAnexo3,
    };

    const liquidity = calculateCycleLiquidity({
      settledIncomesTotal: 0,
      shifts: [paidPjShift],
    });
    expect(liquidity.paidShiftsNetTotal).toBe(1880);
    expect(liquidity.newNetIncome).toBe(1880);
    expect(liquidity.taxVaultLockedTotal).toBe(120);
    expect(liquidity.totalAvailableCash).toBe(1880);
  });

  it('Cenário 4: recalculateMonthlyShiftsTaxes aplica progressividade marginal cronológica no mês sem dupla contagem', () => {
    const partnerProfiles: Record<string, PartnerCareerProfile> = {
      'uid-a': {
        uid: 'uid-a',
        stage: 'atuacao',
        taxProfile: {
          regime: 'pf_rpa',
          hasFixedIss: true,
        },
      },
    };
    const hospitals: HospitalConfig[] = [
      { id: 'h-1', name: 'Hospital Barra', intermediaryFeeRate: 0 },
    ];

    // 3 plantões de R$ 4.000 no mesmo mês em ordem fora de sequência no array de entrada
    // Ordem cronológica real: s1 (dia 02), s2 (dia 10), s3 (dia 20)
    const shifts: MedicalShiftRecord[] = [
      {
        id: 's3',
        doctorUid: 'uid-a',
        hospitalId: 'h-1',
        institution: 'Hospital Barra',
        shiftDate: '2026-11-20',
        hours: 12,
        grossAmount: 4000,
        netAmount: 4000,
        status: 'pending_payment',
        expectedPayDate: '2026-12-20',
      },
      {
        id: 's1',
        doctorUid: 'uid-a',
        hospitalId: 'h-1',
        institution: 'Hospital Barra',
        shiftDate: '2026-11-02',
        hours: 12,
        grossAmount: 4000,
        netAmount: 4000,
        status: 'paid',
        expectedPayDate: '2026-11-15',
        paidAt: '2026-11-15',
      },
      {
        id: 's2',
        doctorUid: 'uid-a',
        hospitalId: 'h-1',
        institution: 'Hospital Barra',
        shiftDate: '2026-11-10',
        hours: 12,
        grossAmount: 4000,
        netAmount: 4000,
        status: 'pending_payment',
        expectedPayDate: '2026-12-10',
      },
    ];

    const updated = recalculateMonthlyShiftsTaxes(shifts, partnerProfiles, hospitals);
    const s1 = updated.find((s) => s.id === 's1')!;
    const s2 = updated.find((s) => s.id === 's2')!;
    const s3 = updated.find((s) => s.id === 's3')!;

    // s1 (dia 02): INSS 11% = 440, Base = 3560 <= 5000 -> IRRF = 0
    expect(s1.taxBreakdown?.inssAmount).toBe(440);
    expect(s1.taxBreakdown?.irrfAmount).toBe(0);
    expect(s1.netAmount).toBe(3560);

    // s2 (dia 10): INSS 11% = 440 (total 880 < 932.31), Base acumulada = 7120 (faixa redutor 2026)
    expect(s2.taxBreakdown?.inssAmount).toBe(440);
    expect(s2.taxBreakdown?.irrfAmount).toBe(computeMonthlyIrrf2026(7120));
    expect(s2.taxBreakdown!.irrfAmount).toBeGreaterThan(0);

    // s3 (dia 20): INSS restante até teto 932,31 = 52,31! Total INSS mês = 932,31 exato!
    expect(s3.taxBreakdown?.inssAmount).toBe(52.31);
    const totalInss =
      (s1.taxBreakdown?.inssAmount ?? 0) +
      (s2.taxBreakdown?.inssAmount ?? 0) +
      (s3.taxBreakdown?.inssAmount ?? 0);
    expect(Math.round(totalInss * 100) / 100).toBe(932.31);

    // Base acumulada final = 12000 - 932.31 = 11067.69 -> soma exata dos IRRFs marginais = IRRF(11067.69)
    const totalIrrf =
      (s1.taxBreakdown?.irrfAmount ?? 0) +
      (s2.taxBreakdown?.irrfAmount ?? 0) +
      (s3.taxBreakdown?.irrfAmount ?? 0);
    expect(Math.round(totalIrrf * 100) / 100).toBe(computeMonthlyIrrf2026(11067.69));
  });

  it('Gera alertas tributários preventivos de 2026 (PF > 7.350, Simples RBT12/Fator R e Dividendos > 50k)', () => {
    const pfShifts: MedicalShiftRecord[] = [
      {
        id: 'pf-1',
        doctorUid: 'uid-a',
        institution: 'Hospital A',
        shiftDate: '2026-11-05',
        hours: 24,
        grossAmount: 9500,
        netAmount: 8000,
        status: 'pending_payment',
        expectedPayDate: '2026-12-05',
        taxBreakdown: {
          grossAmount: 9500,
          inssAmount: 932.31,
          irrfAmount: 1450,
          issAmount: 0,
          netAmount: 7117.69,
        },
      },
    ];
    const pfAlerts = generateMedicalTaxAlerts(pfShifts, { regime: 'pf_rpa', hasFixedIss: true });
    expect(pfAlerts.some((a) => a.type === 'pf_irrf_threshold')).toBe(true);

    const pjAlerts = generateMedicalTaxAlerts(pfShifts, {
      regime: 'pj_simples_anexo3',
      annualSimplesRevenue12m: 175000,
      monthlyExpectedDividend: 55000,
    });
    expect(pjAlerts.some((a) => a.type === 'simples_bracket_warning')).toBe(true);
    expect(pjAlerts.some((a) => a.type === 'dividend_50k_warning')).toBe(true);
  });
});
