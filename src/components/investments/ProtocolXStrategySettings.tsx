import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Flame,
  RotateCcw,
  Save,
  ShieldAlert,
  Sliders,
  Sparkles,
  Target,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT,
  DEFAULT_PHASE_RATIOS,
  calculateSmartMonthlyRouting,
  resolvePhaseRatios,
} from '../../domain/shieldEngine';
import type {
  DreamDistributionMode,
  InvestmentAllocationPolicy,
  PhaseRatiosConfig,
  PillarRatioTriple,
  YieldRoutingStrategy,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface PhasePctState {
  shield: string;
  dreams: string;
  wealth: string;
}

interface AllPhasesPctState {
  phaseA: PhasePctState;
  phaseB: PhasePctState;
  phaseC: PhasePctState;
}

function tripleToPctState(triple: PillarRatioTriple): PhasePctState {
  return {
    shield: String(Math.round((triple.shield ?? 0) * 100)),
    dreams: String(Math.round((triple.dreams ?? 0) * 100)),
    wealth: String(Math.round((triple.wealth ?? 0) * 100)),
  };
}

function parsePctState(state: PhasePctState): {
  sum: number;
  triple: PillarRatioTriple;
  valid: boolean;
} {
  const s = Number(state.shield.replace(',', '.'));
  const d = Number(state.dreams.replace(',', '.'));
  const w = Number(state.wealth.replace(',', '.'));
  const validNums =
    Number.isFinite(s) &&
    Number.isFinite(d) &&
    Number.isFinite(w) &&
    s >= 0 &&
    d >= 0 &&
    w >= 0 &&
    s <= 100 &&
    d <= 100 &&
    w <= 100;
  const sum = validNums ? Number((s + d + w).toFixed(2)) : NaN;
  const valid = validNums && Math.abs(sum - 100) <= 0.1;
  return {
    sum,
    valid,
    triple: {
      shield: Number((Math.max(0, s || 0) / 100).toFixed(4)),
      dreams: Number((Math.max(0, d || 0) / 100).toFixed(4)),
      wealth: Number((Math.max(0, w || 0) / 100).toFixed(4)),
    },
  };
}

export const ProtocolXStrategySettings: React.FC = () => {
  const {
    state,
    investmentPolicy,
    updateInvestmentPolicy,
    requiresBilateralCoSign = false,
    proposeSharedRuleChange,
    v23PillarGoals,
    shieldHealth,
    shieldRecoveryMode,
    waterfallResult,
  } = useFinance();

  const resolvedFromPolicy = useMemo(
    () => resolvePhaseRatios(investmentPolicy),
    [investmentPolicy]
  );

  const [phases, setPhases] = useState<AllPhasesPctState>(() => ({
    phaseA: tripleToPctState(resolvedFromPolicy.phaseA),
    phaseB: tripleToPctState(resolvedFromPolicy.phaseB),
    phaseC: tripleToPctState(resolvedFromPolicy.phaseC),
  }));

  const [yieldStrategy, setYieldStrategy] = useState<YieldRoutingStrategy>(
    investmentPolicy.yieldRoutingStrategy ?? 'accelerate_dreams'
  );
  const [dreamMode, setDreamMode] = useState<DreamDistributionMode>(
    investmentPolicy.dreamDistributionMode ?? 'sequential_priority'
  );
  const [focusEnabled, setFocusEnabled] = useState<boolean>(
    investmentPolicy.mode === 'temporary_focus'
  );
  const [focusGoalId, setFocusGoalId] = useState<string>(
    investmentPolicy.temporaryFocusGoalId ?? ''
  );
  const [focusRatioPct, setFocusRatioPct] = useState<string>(
    String(Math.round((investmentPolicy.temporaryFocusRatio ?? 0.75) * 100))
  );
  const [focusReason, setFocusReason] = useState<string>(
    investmentPolicy.temporaryFocusReason ?? ''
  );
  const [autoDisableFocus, setAutoDisableFocus] = useState<boolean>(
    investmentPolicy.autoDisableFocusOnCompletion !== false
  );

  const [yieldShieldPct, setYieldShieldPct] = useState<string>(
    String(
      investmentPolicy.expectedAnnualNetYieldPct?.shield ??
        DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.shield
    )
  );
  const [yieldDreamsPct, setYieldDreamsPct] = useState<string>(
    String(
      investmentPolicy.expectedAnnualNetYieldPct?.dreams ??
        DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.dreams
    )
  );
  const [yieldWealthPct, setYieldWealthPct] = useState<string>(
    String(
      investmentPolicy.expectedAnnualNetYieldPct?.wealth ??
        DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.wealth
    )
  );

  const [cpfPartnerAPct, setCpfPartnerAPct] = useState<string>(
    String(investmentPolicy.wealthCpfSplitTarget?.partnerAPct ?? 50)
  );
  const [cpfPartnerBPct, setCpfPartnerBPct] = useState<string>(
    String(investmentPolicy.wealthCpfSplitTarget?.partnerBPct ?? 50)
  );

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setPhases({
      phaseA: tripleToPctState(resolvedFromPolicy.phaseA),
      phaseB: tripleToPctState(resolvedFromPolicy.phaseB),
      phaseC: tripleToPctState(resolvedFromPolicy.phaseC),
    });
    setYieldStrategy(investmentPolicy.yieldRoutingStrategy ?? 'accelerate_dreams');
    setDreamMode(investmentPolicy.dreamDistributionMode ?? 'sequential_priority');
    setFocusEnabled(investmentPolicy.mode === 'temporary_focus');
    setFocusGoalId(investmentPolicy.temporaryFocusGoalId ?? '');
    setFocusRatioPct(String(Math.round((investmentPolicy.temporaryFocusRatio ?? 0.75) * 100)));
    setFocusReason(investmentPolicy.temporaryFocusReason ?? '');
    setAutoDisableFocus(investmentPolicy.autoDisableFocusOnCompletion !== false);
    setYieldShieldPct(
      String(
        investmentPolicy.expectedAnnualNetYieldPct?.shield ??
          DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.shield
      )
    );
    setYieldDreamsPct(
      String(
        investmentPolicy.expectedAnnualNetYieldPct?.dreams ??
          DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.dreams
      )
    );
    setYieldWealthPct(
      String(
        investmentPolicy.expectedAnnualNetYieldPct?.wealth ??
          DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.wealth
      )
    );
    setCpfPartnerAPct(String(investmentPolicy.wealthCpfSplitTarget?.partnerAPct ?? 50));
    setCpfPartnerBPct(String(investmentPolicy.wealthCpfSplitTarget?.partnerBPct ?? 50));
  }, [investmentPolicy, resolvedFromPolicy]);

  const dreamGoals = useMemo(
    () =>
      v23PillarGoals.filter(
        (g) => g.pillar === 'dreams' || (!g.isSystemVault && g.pillar !== 'shield')
      ),
    [v23PillarGoals]
  );

  const parsedA = useMemo(() => parsePctState(phases.phaseA), [phases.phaseA]);
  const parsedB = useMemo(() => parsePctState(phases.phaseB), [phases.phaseB]);
  const parsedC = useMemo(() => parsePctState(phases.phaseC), [phases.phaseC]);

  const parsedCpfA = Number(cpfPartnerAPct.replace(',', '.'));
  const parsedCpfB = Number(cpfPartnerBPct.replace(',', '.'));
  const cpfSplitValid =
    Number.isFinite(parsedCpfA) &&
    Number.isFinite(parsedCpfB) &&
    parsedCpfA >= 0 &&
    parsedCpfB >= 0 &&
    Math.abs(parsedCpfA + parsedCpfB - 100) <= 0.1;

  const parsedFocusRatio = Math.max(
    0.1,
    Math.min(1, (Number(focusRatioPct.replace(',', '.')) || 75) / 100)
  );

  const draftPolicy = useMemo<InvestmentAllocationPolicy>(
    () => ({
      ...investmentPolicy,
      mode: focusEnabled && focusGoalId ? 'temporary_focus' : 'auto_shield_phases',
      temporaryFocusGoalId: focusEnabled && focusGoalId ? focusGoalId : null,
      temporaryFocusRatio: focusEnabled && focusGoalId ? parsedFocusRatio : null,
      temporaryFocusReason: focusEnabled && focusReason.trim() ? focusReason.trim() : null,
      autoDisableFocusOnCompletion: autoDisableFocus,
      dreamDistributionMode: dreamMode,
      yieldRoutingStrategy: yieldStrategy,
      phaseRatios: {
        phaseA: parsedA.valid ? parsedA.triple : DEFAULT_PHASE_RATIOS.phaseA,
        phaseB: parsedB.valid ? parsedB.triple : DEFAULT_PHASE_RATIOS.phaseB,
        phaseC: parsedC.valid ? parsedC.triple : DEFAULT_PHASE_RATIOS.phaseC,
      },
      expectedAnnualNetYieldPct: {
        shield: Math.max(0, Math.min(100, Number(yieldShieldPct.replace(',', '.')) || 10.5)),
        dreams: Math.max(0, Math.min(100, Number(yieldDreamsPct.replace(',', '.')) || 10.5)),
        wealth: Math.max(0, Math.min(100, Number(yieldWealthPct.replace(',', '.')) || 11.5)),
      },
      wealthCpfSplitTarget: {
        partnerAPct: cpfSplitValid ? Number(parsedCpfA.toFixed(2)) : 50,
        partnerBPct: cpfSplitValid ? Number(parsedCpfB.toFixed(2)) : 50,
      },
      updatedAt: new Date().toISOString(),
    }),
    [
      investmentPolicy,
      focusEnabled,
      focusGoalId,
      parsedFocusRatio,
      focusReason,
      autoDisableFocus,
      dreamMode,
      yieldStrategy,
      parsedA,
      parsedB,
      parsedC,
      yieldShieldPct,
      yieldDreamsPct,
      yieldWealthPct,
      cpfSplitValid,
      parsedCpfA,
      parsedCpfB,
    ]
  );

  const liveRoutingPreview = useMemo(() => {
    const sampleAmount = Math.max(
      0,
      waterfallResult.mandatoryGoal.mandatoryGoalAmount || 0
    );
    return calculateSmartMonthlyRouting({
      investableAmount: sampleAmount,
      goals: v23PillarGoals,
      shieldHealth,
      policy: draftPolicy,
      shieldRecoveryMode,
    });
  }, [
    waterfallResult.mandatoryGoal.mandatoryGoalAmount,
    v23PillarGoals,
    shieldHealth,
    draftPolicy,
    shieldRecoveryMode,
  ]);

  const handlePhaseInputChange = (
    phaseKey: keyof AllPhasesPctState,
    pillarKey: keyof PhasePctState,
    value: string
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setPhases((prev) => ({
      ...prev,
      [phaseKey]: {
        ...prev[phaseKey],
        [pillarKey]: value,
      },
    }));
  };

  const handleRestoreDefaults = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setPhases({
      phaseA: tripleToPctState(DEFAULT_PHASE_RATIOS.phaseA),
      phaseB: tripleToPctState(DEFAULT_PHASE_RATIOS.phaseB),
      phaseC: tripleToPctState(DEFAULT_PHASE_RATIOS.phaseC),
    });
    setYieldStrategy('accelerate_dreams');
    setDreamMode('sequential_priority');
    setFocusEnabled(false);
    setFocusGoalId('');
    setFocusRatioPct('75');
    setFocusReason('');
    setAutoDisableFocus(true);
    setYieldShieldPct(String(DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.shield));
    setYieldDreamsPct(String(DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.dreams));
    setYieldWealthPct(String(DEFAULT_EXPECTED_ANNUAL_NET_YIELD_PCT.wealth));
    setCpfPartnerAPct('50');
    setCpfPartnerBPct('50');
  };

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!parsedA.valid) {
      setErrorMsg(
        `A Fase A (< ${shieldHealth.shieldFloorMonths}m) precisa somar exatamente 100% (atual: ${Number.isFinite(parsedA.sum) ? `${parsedA.sum}%` : 'inválido'}).`
      );
      return;
    }
    if (!parsedB.valid) {
      setErrorMsg(
        `A Fase B (${shieldHealth.shieldFloorMonths}m–${shieldHealth.shieldTargetMonths}m) precisa somar exatamente 100% (atual: ${Number.isFinite(parsedB.sum) ? `${parsedB.sum}%` : 'inválido'}).`
      );
      return;
    }
    if (!parsedC.valid) {
      setErrorMsg(
        `A Fase C (>= ${shieldHealth.shieldTargetMonths}m) precisa somar exatamente 100% (atual: ${Number.isFinite(parsedC.sum) ? `${parsedC.sum}%` : 'inválido'}).`
      );
      return;
    }
    if (!cpfSplitValid) {
      setErrorMsg('A divisão de custódia por CPF no Pote 3 precisa somar 100%.');
      return;
    }
    if (focusEnabled && !focusGoalId) {
      setErrorMsg('Selecione um objetivo para ativar o Modo Foco Temporário.');
      return;
    }

    const phaseRatios: PhaseRatiosConfig = {
      phaseA: parsedA.triple,
      phaseB: parsedB.triple,
      phaseC: parsedC.triple,
    };

    const nextPolicyPayload = {
      mode: focusEnabled && focusGoalId ? ('temporary_focus' as const) : ('auto_shield_phases' as const),
      temporaryFocusGoalId: focusEnabled && focusGoalId ? focusGoalId : null,
      temporaryFocusRatio: focusEnabled && focusGoalId ? parsedFocusRatio : null,
      temporaryFocusReason: focusEnabled && focusReason.trim() ? focusReason.trim() : null,
      autoDisableFocusOnCompletion: autoDisableFocus,
      dreamDistributionMode: dreamMode,
      yieldRoutingStrategy: yieldStrategy,
      phaseRatios,
      expectedAnnualNetYieldPct: draftPolicy.expectedAnnualNetYieldPct,
      wealthCpfSplitTarget: draftPolicy.wealthCpfSplitTarget,
    };

    setIsSaving(true);
    try {
      if (requiresBilateralCoSign && proposeSharedRuleChange) {
        const res = await proposeSharedRuleChange({
          targetRuleKey: 'investment_policy',
          summary: 'Atualização da estratégia Protocolo X (3 Potes)',
          proposedValue: nextPolicyPayload,
          previousValue: {
            mode: investmentPolicy.mode,
            dreamDistributionMode: investmentPolicy.dreamDistributionMode,
            yieldRoutingStrategy: investmentPolicy.yieldRoutingStrategy,
            phaseRatios: resolvedFromPolicy,
            wealthCpfSplitTarget: investmentPolicy.wealthCpfSplitTarget,
            temporaryFocusGoalId: investmentPolicy.temporaryFocusGoalId ?? null,
            temporaryFocusRatio: investmentPolicy.temporaryFocusRatio ?? null,
          },
        });
        setSuccessMsg(
          res.mode === 'queued_for_cosign'
            ? 'Proposta enviada para co-assinatura do cônjuge.'
            : 'Estratégia Protocolo X salva e sincronizada em todas as abas.'
        );
      } else {
        await updateInvestmentPolicy(nextPolicyPayload);
        setSuccessMsg('Estratégia Protocolo X salva e sincronizada em todas as abas.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar estratégia.');
    } finally {
      setIsSaving(false);
    }
  };

  const phaseRows: Array<{
    key: keyof AllPhasesPctState;
    label: string;
    hint: string;
    parsed: ReturnType<typeof parsePctState>;
  }> = [
    {
      key: 'phaseA',
      label: `Fase A: Escudo < ${shieldHealth.shieldFloorMonths}m`,
      hint: 'Padrão: 100% Escudo / 0% Sonhos / 0% Patrimônio',
      parsed: parsedA,
    },
    {
      key: 'phaseB',
      label: `Fase B: Escudo ${shieldHealth.shieldFloorMonths}m–${shieldHealth.shieldTargetMonths}m`,
      hint: 'Padrão: 50% Escudo / 25% Sonhos / 25% Patrimônio',
      parsed: parsedB,
    },
    {
      key: 'phaseC',
      label: `Fase C: Tanque Cheio (>= ${shieldHealth.shieldTargetMonths}m)`,
      hint: 'Padrão: 0% Escudo / 75% Sonhos / 25% Patrimônio',
      parsed: parsedC,
    },
  ];

  const partnerAName = state.profile.partner1Name || 'Parceiro A';
  const partnerBName = state.profile.partner2Name || 'Parceiro B';

  return (
    <div
      data-testid="protocol-x-strategy-studio"
      className="bg-[#26292E] rounded-3xl p-6 border border-[#383D47] space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <h4 className="text-base font-extrabold text-[#F4F5F7] flex items-center gap-2 font-display">
            <Sliders className="w-4 h-4 text-[#56F09A]" />
            <span>Estúdio de Estratégia do Protocolo X (Piloto Automático 3 Potes)</span>
          </h4>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            Configure as proporções por fase do Escudo, o destino dos rendimentos, a fila de sonhos, o Modo Foco Temporário e o equilíbrio por CPF no Pote 3. Todas as alterações refletem ao vivo na Home e na aba Investimentos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#7182E3] text-[#F4F5F7] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar Padrão Protocolo X</span>
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#56F09A] hover:opacity-90 disabled:opacity-50 text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-opacity"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Salvando...' : 'Salvar Estratégia Protocolo X'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-[#56F09A]/15 border border-[#56F09A]/40 text-[#56F09A] text-xs font-bold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 1. Regras das 3 Fases */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
            1. Proporções das 3 Fases do Piloto Automático (Soma = 100%)
          </span>
          {(shieldRecoveryMode || shieldHealth.hasUnresolvedFloorBreach) && (
            <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Recuperação de emergência ativa: trava 100% Escudo até recompor o piso.</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {phaseRows.map((row) => {
            const p = phases[row.key];
            return (
              <div
                key={row.key}
                className={`rounded-2xl bg-[#1E2024] border p-4 space-y-3 ${
                  row.parsed.valid ? 'border-[#383D47]' : 'border-rose-500/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h5 className="text-xs font-extrabold text-[#F4F5F7]">{row.label}</h5>
                    <p className="text-[11px] text-[#9CA3AF] mt-0.5">{row.hint}</p>
                  </div>
                  <span
                    className={`text-xs font-extrabold tabular-nums shrink-0 ${
                      row.parsed.valid ? 'text-[#56F09A]' : 'text-rose-400'
                    }`}
                  >
                    {Number.isFinite(row.parsed.sum) ? `${row.parsed.sum}%` : '—'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <label
                      htmlFor={`px-${row.key}-shield`}
                      className="text-[11px] font-semibold text-[#9CA3AF] block mb-1"
                    >
                      Escudo %
                    </label>
                    <input
                      id={`px-${row.key}-shield`}
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      value={p.shield}
                      onChange={(e) => handlePhaseInputChange(row.key, 'shield', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums focus:border-[#56F09A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`px-${row.key}-dreams`}
                      className="text-[11px] font-semibold text-[#9CA3AF] block mb-1"
                    >
                      Sonhos %
                    </label>
                    <input
                      id={`px-${row.key}-dreams`}
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      value={p.dreams}
                      onChange={(e) => handlePhaseInputChange(row.key, 'dreams', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums focus:border-[#7182E3] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`px-${row.key}-wealth`}
                      className="text-[11px] font-semibold text-[#9CA3AF] block mb-1"
                    >
                      Patrim. %
                    </label>
                    <input
                      id={`px-${row.key}-wealth`}
                      type="number"
                      min={0}
                      max={100}
                      step={5}
                      value={p.wealth}
                      onChange={(e) => handlePhaseInputChange(row.key, 'wealth', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums focus:border-[#56F09A] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Yield Routing & Dream Queue */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-2.5">
          <label
            htmlFor="px-yield-strategy"
            className="text-xs font-bold text-[#F4F5F7] flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#56F09A]" />
            <span>Destino dos Rendimentos (Pote 1 &amp; Pote 2)</span>
          </label>
          <select
            id="px-yield-strategy"
            value={yieldStrategy}
            onChange={(e) => {
              setErrorMsg(null);
              setSuccessMsg(null);
              setYieldStrategy(e.target.value as YieldRoutingStrategy);
            }}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] focus:border-[#56F09A] focus:outline-none"
          >
            <option value="accelerate_dreams">
              Acelerador de Sonhos (Pote 1 + Pote 2 → Sonho #1)
            </option>
            <option value="shield_first">Reinvestir no Escudo primeiro até 10m</option>
            <option value="proportional">Proporcional dentro de cada Pote</option>
          </select>
          <p className="text-[11px] text-[#9CA3AF]">
            No acelerador, os juros reais do Escudo e da fila de sonhos turbinam o próximo objetivo sem mexer no principal de 4 meses.
          </p>
        </div>

        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-2.5">
          <label
            htmlFor="px-dream-distribution"
            className="text-xs font-bold text-[#F4F5F7] flex items-center gap-1.5"
          >
            <Target className="w-3.5 h-3.5 text-[#7182E3]" />
            <span>Distribuição entre Sonhos &amp; Bens (Pote 2)</span>
          </label>
          <select
            id="px-dream-distribution"
            value={dreamMode}
            onChange={(e) => {
              setErrorMsg(null);
              setSuccessMsg(null);
              setDreamMode(e.target.value as DreamDistributionMode);
            }}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] focus:border-[#7182E3] focus:outline-none"
          >
            <option value="sequential_priority">
              Sequencial por Prioridade (#1 → #2 → #3)
            </option>
            <option value="weighted">Ponderada por Peso de Cada Sonho</option>
          </select>
          <p className="text-[11px] text-[#9CA3AF]">
            Sequencial quita um sonho mais rápido para liberar o próximo; Ponderada divide o aporte do Pote 2 entre todos os sonhos ativos.
          </p>
        </div>
      </div>

      {/* 3. Modo Foco Temporário */}
      <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-extrabold text-[#F4F5F7] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#7182E3]" />
              <span>Modo Foco Temporário (Acelerar 1 Objetivo Específico)</span>
            </div>
            <p className="text-[11px] text-[#9CA3AF]">
              Direciona uma fatia maior do aporte mensal para concluir um objetivo prioritário. Abaixo de {shieldHealth.shieldFloorMonths} meses, o Protocolo de Emergência (100% Escudo) sempre tem prioridade absoluta.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-[#F4F5F7] cursor-pointer min-h-[40px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47]">
            <input
              type="checkbox"
              checked={focusEnabled}
              onChange={(e) => {
                setErrorMsg(null);
                setSuccessMsg(null);
                setFocusEnabled(e.target.checked);
              }}
              className="accent-[#7182E3] w-4 h-4"
            />
            <span>Ativar Modo Foco</span>
          </label>
        </div>

        {focusEnabled && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="space-y-1">
              <label htmlFor="px-focus-goal" className="text-[11px] font-bold text-[#9CA3AF] block">
                Objetivo Focado
              </label>
              <select
                id="px-focus-goal"
                value={focusGoalId}
                onChange={(e) => setFocusGoalId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold"
              >
                <option value="">Selecione um objetivo...</option>
                {dreamGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="px-focus-ratio" className="text-[11px] font-bold text-[#9CA3AF] block">
                Concentração no Foco (% do aporte)
              </label>
              <input
                id="px-focus-ratio"
                type="number"
                min={10}
                max={100}
                step={5}
                value={focusRatioPct}
                onChange={(e) => setFocusRatioPct(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="px-focus-reason" className="text-[11px] font-bold text-[#9CA3AF] block">
                Motivo / Observação
              </label>
              <input
                id="px-focus-reason"
                type="text"
                value={focusReason}
                onChange={(e) => setFocusReason(e.target.value)}
                placeholder="Ex: Quitar entrada antes da entrega"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-semibold placeholder:text-[#6B7280]"
              />
            </div>
          </div>
        )}

        <label className="inline-flex items-center gap-2 text-xs text-[#9CA3AF] cursor-pointer">
          <input
            type="checkbox"
            checked={autoDisableFocus}
            onChange={(e) => setAutoDisableFocus(e.target.checked)}
            className="accent-[#56F09A] w-4 h-4"
          />
          <span>Desativar automaticamente o Modo Foco quando o objetivo atingir 100% da meta</span>
        </label>
      </div>

      {/* 4. Premissas de Rendimento Real & Bússola CPF Pote 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-3">
          <span className="text-xs font-extrabold text-[#F4F5F7] block">
            Rentabilidade Líquida Real Esperada (% a.a. para Previsões)
          </span>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <label htmlFor="px-yield-shield" className="text-[11px] text-[#9CA3AF] block mb-1">
                Escudo D+0
              </label>
              <input
                id="px-yield-shield"
                type="number"
                min={0}
                max={50}
                step={0.1}
                value={yieldShieldPct}
                onChange={(e) => setYieldShieldPct(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="px-yield-dreams" className="text-[11px] text-[#9CA3AF] block mb-1">
                Sonhos
              </label>
              <input
                id="px-yield-dreams"
                type="number"
                min={0}
                max={50}
                step={0.1}
                value={yieldDreamsPct}
                onChange={(e) => setYieldDreamsPct(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="px-yield-wealth" className="text-[11px] text-[#9CA3AF] block mb-1">
                Patrimônio
              </label>
              <input
                id="px-yield-wealth"
                type="number"
                min={0}
                max={50}
                step={0.1}
                value={yieldWealthPct}
                onChange={(e) => setYieldWealthPct(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-3">
          <span className="text-xs font-extrabold text-[#F4F5F7] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-[#56F09A]" />
            <span>Alvo de Custódia por CPF no Pote 3 (Soma = 100%)</span>
          </span>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label htmlFor="px-cpf-a" className="text-[11px] text-[#9CA3AF] block mb-1">
                {partnerAName} (%)
              </label>
              <input
                id="px-cpf-a"
                type="number"
                min={0}
                max={100}
                step={1}
                value={cpfPartnerAPct}
                onChange={(e) => {
                  const val = e.target.value;
                  setCpfPartnerAPct(val);
                  const n = Number(val.replace(',', '.'));
                  if (Number.isFinite(n) && n >= 0 && n <= 100) {
                    setCpfPartnerBPct(String(Number((100 - n).toFixed(2))));
                  }
                }}
                className="w-full px-2.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="px-cpf-b" className="text-[11px] text-[#9CA3AF] block mb-1">
                {partnerBName} (%)
              </label>
              <input
                id="px-cpf-b"
                type="number"
                min={0}
                max={100}
                step={1}
                value={cpfPartnerBPct}
                onChange={(e) => {
                  const val = e.target.value;
                  setCpfPartnerBPct(val);
                  const n = Number(val.replace(',', '.'));
                  if (Number.isFinite(n) && n >= 0 && n <= 100) {
                    setCpfPartnerAPct(String(Number((100 - n).toFixed(2))));
                  }
                }}
                className="w-full px-2.5 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 5. Prévia em Tempo Real do Rateio */}
      <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <span className="text-xs font-bold text-[#9CA3AF] block">
            Prévia Ao Vivo com a Meta de 10% Atual (
            {formatCurrency(waterfallResult.mandatoryGoal.mandatoryGoalAmount, true)})
          </span>
          <p className="text-xs font-extrabold text-[#F4F5F7] tabular-nums">
            Escudo: <span className="text-[#56F09A]">{formatCurrency(liveRoutingPreview.byPillar.shield, true)}</span>
            {' · '}
            Sonhos: <span className="text-[#7182E3]">{formatCurrency(liveRoutingPreview.byPillar.dreams, true)}</span>
            {' · '}
            Patrimônio: <span className="text-[#F4F5F7]">{formatCurrency(liveRoutingPreview.byPillar.wealth, true)}</span>
          </p>
        </div>
        {liveRoutingPreview.usedDreamsFallback && (
          <span className="text-[11px] font-semibold text-[#9CA3AF]">
            Fallback ativo sem sonhos na fila
          </span>
        )}
      </div>
    </div>
  );
};
