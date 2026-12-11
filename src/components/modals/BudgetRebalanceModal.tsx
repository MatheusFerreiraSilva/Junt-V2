import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Lock,
  Unlock,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Sparkles,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { DestinationKey } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import {
  rebalanceBudget,
  computeCompetenceBudgetSnapshot,
  previewFutureMonthsScope,
  proposeCustomInvestmentRatio,
  ALL_DESTINATIONS,
  DESTINATION_NAMES,
  RebalanceResult,
} from '../../utils/rebalanceBudgetEngine';

interface BudgetRebalanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCompetence?: string;
}

export const BudgetRebalanceModal: React.FC<BudgetRebalanceModalProps> = ({
  isOpen,
  onClose,
  initialCompetence,
}) => {
  const {
    state,
    totalIncome,
    activeLifeTier,
    applyBudgetRebalanceProposal,
    requiresBilateralCoSign = false,
    proposeSharedRuleChange,
  } = useFinance();

  const [competence, setCompetence] = useState<string>(
    initialCompetence || state.currentMonth || new Date().toISOString().slice(0, 7)
  );
  const [applyToFutureMonths, setApplyToFutureMonths] = useState(false);
  const [overwriteApprovedFutureMonths, setOverwriteApprovedFutureMonths] = useState(false);
  const [useTierReferenceWeights, setUseTierReferenceWeights] = useState(false);

  // Live canonical snapshot for the selected competence using 29B selectors
  const liveSnapshot = useMemo(
    () => computeCompetenceBudgetSnapshot(state, competence),
    [state, competence]
  );

  const effectivePlannedIncome =
    liveSnapshot.plannedNetIncome > 0 ? liveSnapshot.plannedNetIncome : totalIncome;

  const [percentages, setPercentages] = useState<Record<DestinationKey, number>>(() => ({
    ...liveSnapshot.currentPercentages,
  }));

  const [locks, setLocks] = useState<Record<DestinationKey, boolean>>(() => ({
    ...liveSnapshot.locks,
  }));

  const [proposal, setProposal] = useState<RebalanceResult | null>(null);
  const [previewSignature, setPreviewSignature] = useState<string | null>(null);
  const [previewRevision, setPreviewRevision] = useState<number>(0);
  const [approvalWarning, setApprovalWarning] = useState<string | null>(null);
  const [cosignFeedback, setCosignFeedback] = useState<string | null>(null);
  const [isSubmittingCosign, setIsSubmittingCosign] = useState(false);

  // Synchronize editable state when modal opens or selected competence changes
  useEffect(() => {
    if (!isOpen) return;
    setPercentages({ ...liveSnapshot.currentPercentages });
    setLocks({ ...liveSnapshot.locks });
    setProposal(null);
    setPreviewSignature(null);
    setPreviewRevision(liveSnapshot.planRevision);
    setApprovalWarning(null);
    setCosignFeedback(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, competence]);

  // Detect if underlying data changed after calculating proposal (stale preview invalidation)
  const isPreviewStale = Boolean(
    proposal && previewSignature && previewSignature !== liveSnapshot.signature
  );

  // Active LifeTier Reference Preset (informational reference only — NEVER imposed unless user opts in!)
  const tierReferencePreset = useMemo<Record<DestinationKey, number>>(() => {
    return {
      moradia: activeLifeTier.percentages.moradia ?? 30,
      transporte: activeLifeTier.percentages.transporte ?? 10,
      comida: activeLifeTier.percentages.comida ?? 15,
      lazer: activeLifeTier.percentages.lazer ?? 15,
      protecao: activeLifeTier.percentages.protecao ?? 10,
      profissional: activeLifeTier.percentages.profissional ?? 10,
      investimentos: activeLifeTier.percentages.investimentos ?? 10,
    };
  }, [activeLifeTier]);

  const customInvestProposal = useMemo(
    () => proposeCustomInvestmentRatio(percentages.investimentos ?? 10),
    [percentages.investimentos]
  );

  const futureScopePreview = useMemo(
    () =>
      applyToFutureMonths
        ? previewFutureMonthsScope(
            { monthlyBudgetPlans: state.monthlyBudgetPlans },
            competence,
            proposal?.proposedPercentages || percentages,
            6,
            overwriteApprovedFutureMonths
          )
        : null,
    [
      applyToFutureMonths,
      state.monthlyBudgetPlans,
      competence,
      proposal,
      percentages,
      overwriteApprovedFutureMonths,
    ]
  );

  if (!isOpen) return null;

  const handleToggleLock = (dest: DestinationKey) => {
    setLocks((prev) => ({ ...prev, [dest]: !prev[dest] }));
    setProposal(null);
    setApprovalWarning(null);
  };

  const handlePercentageChange = (dest: DestinationKey, val: number) => {
    const safeVal = Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 0;
    setPercentages((prev) => ({ ...prev, [dest]: safeVal }));
    setProposal(null);
    setApprovalWarning(null);
  };

  const handleCalculateRebalance = () => {
    setApprovalWarning(null);
    const res = rebalanceBudget({
      plannedNetIncome: effectivePlannedIncome,
      currentPercentages: percentages,
      locks,
      floorsR$: liveSnapshot.floorsR$,
      commitmentsR$: liveSnapshot.pendingCommitmentsR$,
      actualSpentR$: liveSnapshot.actualSpentR$,
      actualSpentByNatureR$: liveSnapshot.actualSpentByNatureR$,
      pendingByNatureR$: liveSnapshot.pendingByNatureR$,
      referencePreset: useTierReferenceWeights ? tierReferencePreset : undefined,
      competence,
      applyToFutureMonths,
      baseSnapshotSignature: liveSnapshot.signature,
    });

    setProposal(res);
    setPreviewSignature(liveSnapshot.signature);
    setPreviewRevision(liveSnapshot.planRevision);
  };

  const handleApprovePlan = () => {
    if (!proposal || proposal.status !== 'feasible') return;

    if (requiresBilateralCoSign && proposeSharedRuleChange) {
      setIsSubmittingCosign(true);
      setApprovalWarning(null);
      void proposeSharedRuleChange({
        targetRuleKey: 'budget_rebalance',
        summary: `Reequilíbrio orçamentário (${proposal.competence})`,
        proposedValue: {
          competence: proposal.competence,
          plannedNetIncome: proposal.plannedNetIncome,
          investmentsPercentage: proposal.proposedPercentages.investimentos,
          rebalanceProposal: proposal,
          applyOptions: {
            expectedSignature: previewSignature ?? undefined,
            expectedPlanRevision: previewRevision,
            overwriteExistingFutureApprovedPlans: overwriteApprovedFutureMonths,
          },
        },
        previousValue: {
          competence: proposal.competence,
          plannedNetIncome: liveSnapshot.plannedNetIncome,
          investmentsPercentage: liveSnapshot.currentPercentages.investimentos,
        },
      })
        .then((res) => {
          if (res.mode === 'queued_for_cosign') {
            setCosignFeedback('Proposta enviada para co-assinatura do cônjuge.');
          } else {
            onClose();
          }
        })
        .catch((err) => {
          setApprovalWarning(
            err instanceof Error ? err.message : 'Não foi possível enviar a proposta para co-assinatura.'
          );
        })
        .finally(() => {
          setIsSubmittingCosign(false);
        });
      return;
    }

    const result = applyBudgetRebalanceProposal(proposal, {
      expectedSignature: previewSignature ?? undefined,
      expectedPlanRevision: previewRevision,
      overwriteExistingFutureApprovedPlans: overwriteApprovedFutureMonths,
    });

    if (result.status !== 'ready') {
      setApprovalWarning(result.reason);
      setProposal(null);
      setPreviewSignature(null);
      return;
    }

    onClose();
  };

  const totalCurrentPctSum = Number(
    Object.values(percentages)
      .reduce((s, p) => s + (Number.isFinite(p) ? p : 0), 0)
      .toFixed(2)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E2024]/80 backdrop-blur-md animate-in fade-in">
      <div className="w-full max-w-2xl bg-[#26292E] rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 border border-[#383D47] max-h-[92vh] overflow-y-auto text-[#F4F5F7]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#383D47] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] flex items-center justify-center font-bold text-lg">
              ⚖️
            </div>
            <div>
              <h3 className="font-bold text-[#F4F5F7] text-base sm:text-lg font-display">
                Reequilibrar Orçamento Respeitando minhas Travas
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                Fixe prioridades (ex: Investimentos 10%) e o sistema calcula a redistribuição exata em centavos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de reequilíbrio"
            className="w-8 h-8 rounded-xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Competence Month & Future Scope Selection */}
        <div className="p-4 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Calendar className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="font-bold text-[#F4F5F7]">Competência:</span>
              <input
                type="month"
                aria-label="Competência do plano"
                value={competence}
                onChange={(e) => {
                  setCompetence(e.target.value);
                  setProposal(null);
                  setApprovalWarning(null);
                }}
                className="px-3 py-1.5 rounded-xl border border-[#383D47] bg-[#26292E] font-bold text-[#F4F5F7] text-xs tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
              />
              {competence > state.currentMonth && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--accent-secondary)]/15 border border-[var(--accent-secondary)]/30 text-[var(--accent-secondary)] font-bold text-[10px]">
                  Planejamento Futuro (não altera {state.currentMonth})
                </span>
              )}
            </div>

            <label className="flex items-center gap-2 font-medium text-[#9CA3AF] cursor-pointer">
              <input
                type="checkbox"
                checked={applyToFutureMonths}
                onChange={(e) => {
                  setApplyToFutureMonths(e.target.checked);
                  setProposal(null);
                }}
                className="rounded border-[#383D47] bg-[#26292E] text-[var(--accent-primary)] focus:ring-[var(--accent-primary)] w-4 h-4"
              />
              <span>Usar também nos próximos meses</span>
            </label>
          </div>

          {applyToFutureMonths && futureScopePreview && (
            <div className="pt-2 border-t border-[#383D47] space-y-2 text-[11px] text-[#9CA3AF]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Alcance concreto ({futureScopePreview.targetMonths[0]} a{' '}
                  {futureScopePreview.targetMonths[futureScopePreview.targetMonths.length - 1]}):{' '}
                  <strong className="text-[#F4F5F7]">{futureScopePreview.monthsToApply.length}</strong> mês(es) aplicarão o plano
                  {futureScopePreview.preservedApprovedMonths.length > 0 &&
                    `, preservando ${futureScopePreview.preservedApprovedMonths.length} já aprovado(s)`}
                  .
                </span>
                {futureScopePreview.preservedApprovedMonths.length > 0 && (
                  <label className="flex items-center gap-1.5 font-semibold text-[#F4F5F7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overwriteApprovedFutureMonths}
                      onChange={(e) => setOverwriteApprovedFutureMonths(e.target.checked)}
                      className="rounded border-[#383D47] bg-[#26292E] text-amber-400 w-3.5 h-3.5"
                    />
                    <span>Substituir meses futuros já aprovados</span>
                  </label>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px]">
                {futureScopePreview.monthsWithDiffs.map((item) => (
                  <div
                    key={item.month}
                    className={`px-2 py-1 rounded-lg border ${
                      item.status === 'preserved_approved'
                        ? 'bg-[var(--accent-primary)]/10 border-[var(--accent-primary)]/30 text-[var(--accent-primary)]'
                        : item.status === 'will_overwrite'
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                        : 'bg-[#26292E] border-[#383D47] text-[#9CA3AF]'
                    }`}
                  >
                    {item.summary}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Renda Líquida e Política Personalizada vs Referência */}
        <div className="p-3.5 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <div>
                <span className="font-bold text-[#F4F5F7] tabular-nums">
                  Renda Líquida Planejada: {formatCurrency(effectivePlannedIncome)}
                </span>
                <span className="text-[#9CA3AF] block text-[11px]">
                  {customInvestProposal.policyLabel} · Referência da faixa: {activeLifeTier.name}
                </span>
              </div>
            </div>
            <span className="text-[11px] font-extrabold text-[var(--accent-primary)] tabular-nums shrink-0">
              {totalCurrentPctSum}% alocado
            </span>
          </div>

          <label className="flex items-center gap-2 text-[11px] text-[#9CA3AF] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={useTierReferenceWeights}
              onChange={(e) => {
                setUseTierReferenceWeights(e.target.checked);
                setProposal(null);
              }}
              className="rounded border-[#383D47] bg-[#26292E] text-[var(--accent-primary)] w-3.5 h-3.5"
            />
            <span>
              Usar pesos sugeridos da faixa {activeLifeTier.name} nas categorias destravadas (opcional)
            </span>
          </label>
        </div>

        {/* Stale / Conflict Alert */}
        {(approvalWarning || isPreviewStale) && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {approvalWarning ||
                  'Os gastos ou compromissos desta competência mudaram. Recalcule a prévia antes de aprovar.'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCalculateRebalance}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1E2024] font-bold text-[11px] shrink-0 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Recalcular</span>
            </button>
          </div>
        )}

        {/* Destinations Edit Table with Locks, Realized, Pending Commitments and Floors */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#6B7280] uppercase tracking-wider px-1">
            <span>Destinação & Compromissos</span>
            <span>Ref. Faixa vs Escolha</span>
            <span>Porcentagem (%) & Trava</span>
          </div>

          {ALL_DESTINATIONS.map((dest) => {
            const isLocked = locks[dest];
            const currentVal = percentages[dest] ?? 0;
            const currentR$ = (effectivePlannedIncome * currentVal) / 100;
            const refVal = tierReferencePreset[dest] ?? 0;
            const spentR$ = liveSnapshot.actualSpentR$[dest] || 0;
            const pendingR$ = liveSnapshot.pendingCommitmentsR$[dest] || 0;
            const floorR$ = liveSnapshot.floorsR$[dest] || 0;
            const hMinR$ = Math.max(floorR$, spentR$ + pendingR$);
            const isInvest = dest === 'investimentos';

            return (
              <div
                key={dest}
                className={`p-3.5 rounded-2xl border transition-all ${
                  isLocked
                    ? 'bg-[var(--accent-secondary)]/10 border-[var(--accent-secondary)]/40'
                    : 'bg-[#2F333A] border-[#383D47]'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#F4F5F7] truncate">
                        {isInvest ? '🎯' : '🏷️'} {DESTINATION_NAMES[dest]}
                      </span>
                      {hMinR$ > 0 && (
                        <span className="text-[10px] text-[#9CA3AF] font-medium tabular-nums">
                          · Mín: {formatCurrency(hMinR$)}
                        </span>
                      )}
                    </div>
                    {(spentR$ > 0 || pendingR$ > 0 || floorR$ > 0) && (
                      <div className="text-[10px] text-[#9CA3AF] mt-0.5 flex flex-wrap gap-2 tabular-nums">
                        {spentR$ > 0 && <span>Realizado: {formatCurrency(spentR$)}</span>}
                        {pendingR$ > 0 && <span>Pendente: {formatCurrency(pendingR$)}</span>}
                        {floorR$ > 0 && <span>Piso: {formatCurrency(floorR$)}</span>}
                      </div>
                    )}
                  </div>

                  <div className="text-[11px] text-[#9CA3AF] tabular-nums text-right shrink-0">
                    <span>Ref: {refVal}%</span>
                    <span className="mx-1">→</span>
                    <span className="font-bold text-[#F4F5F7]">
                      {formatCurrency(currentR$)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleLock(dest)}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all border cursor-pointer ${
                        isLocked
                          ? 'bg-[var(--accent-secondary)] text-[#F4F5F7] border-[var(--accent-secondary)]'
                          : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                      }`}
                      title={
                        isLocked
                          ? 'Destinação travada no reequilíbrio'
                          : 'Clique para travar esta destinação'
                      }
                    >
                      {isLocked ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        <Unlock className="w-3 h-3 text-[#6B7280]" />
                      )}
                      <span>{isLocked ? 'Travado' : 'Destravado'}</span>
                    </button>

                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      aria-label={`Porcentagem de ${DESTINATION_NAMES[dest]}`}
                      value={currentVal}
                      onChange={(e) => {
                        const raw = e.target.value;
                        handlePercentageChange(dest, raw === '' ? 0 : parseFloat(raw));
                      }}
                      className="w-16 px-2 py-1 rounded-xl border border-[#383D47] bg-[#26292E] font-extrabold text-[#F4F5F7] text-xs text-right tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                    <span className="font-bold text-[#6B7280]">%</span>
                  </div>
                </div>

                <input
                  type="range"
                  min="0"
                  max="100"
                  step="0.5"
                  value={currentVal}
                  onChange={(e) => handlePercentageChange(dest, parseFloat(e.target.value) || 0)}
                  className="w-full accent-[var(--accent-primary)] cursor-pointer"
                />
              </div>
            );
          })}
        </div>

        {/* Action Button: Solicitar Redistribuição */}
        <div className="pt-1">
          <button
            type="button"
            onClick={handleCalculateRebalance}
            className="w-full py-3 rounded-2xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Sliders className="w-4 h-4" />
            <span>Solicitar Redistribuição do Orçamento</span>
          </button>
        </div>

        {/* Proposal Output Box */}
        {proposal && (
          <div className="p-4 sm:p-5 rounded-3xl bg-[#2F333A] border border-[#383D47] space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-[#383D47] pb-3">
              <div className="flex items-center gap-2 font-bold text-sm text-[#F4F5F7]">
                <Layers className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>Proposta de Reequilíbrio Calculada</span>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                  proposal.status === 'feasible'
                    ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/30'
                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                }`}
              >
                {proposal.status === 'feasible' ? '✅ Plano Viável' : '⚠️ Plano Inviável'}
              </span>
            </div>

            <p className="text-xs text-[#9CA3AF] leading-relaxed font-medium">
              {proposal.explanation}
            </p>

            {/* MacroGroup Closure Summary */}
            {proposal.status === 'feasible' && (
              <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[#9CA3AF] font-bold block">Grupo Fixos</span>
                  <strong className="text-[#F4F5F7]">
                    {proposal.macroGroups.fixos.percentage}% ({formatCurrency(proposal.macroGroups.fixos.amountR$)})
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[#9CA3AF] font-bold block">Grupo Variáveis</span>
                  <strong className="text-[#F4F5F7]">
                    {proposal.macroGroups.variaveis.percentage}% ({formatCurrency(proposal.macroGroups.variaveis.amountR$)})
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[#9CA3AF] font-bold block">Investimentos</span>
                  <strong className="text-[var(--accent-primary)]">
                    {proposal.macroGroups.investimentos.percentage}% ({formatCurrency(proposal.macroGroups.investimentos.amountR$)})
                  </strong>
                </div>
              </div>
            )}

            {/* If Infeasible Warning Alert */}
            {proposal.status === 'infeasible' && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5 text-rose-300 tabular-nums">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Déficit Identificado: {formatCurrency(proposal.deficitR$)}</span>
                </div>
                {proposal.conflicts.map((c, i) => (
                  <div key={i} className="text-[11px] opacity-90">
                    • {c.message}
                  </div>
                ))}
                {proposal.recoveryOptions.length > 0 && (
                  <div className="pt-1 border-t border-rose-500/30 space-y-0.5 text-[11px]">
                    <span className="font-bold block">Opções de revisão:</span>
                    {proposal.recoveryOptions.map((opt, idx) => (
                      <div key={idx}>→ {opt}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Before vs After Table */}
            {proposal.status === 'feasible' && (
              <div className="space-y-2 pt-1">
                <div className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider">
                  Proposta Antes vs Depois
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {ALL_DESTINATIONS.map((dest) => {
                    const oldPct = proposal.oldPercentages[dest] ?? 0;
                    const newPct = proposal.proposedPercentages[dest] ?? 0;
                    const newR$ = proposal.proposedAmountsR$[dest] ?? 0;
                    const isLocked = proposal.locks[dest];

                    return (
                      <div
                        key={dest}
                        className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47] flex items-center justify-between"
                      >
                        <div className="font-semibold text-[#F4F5F7] flex items-center gap-1.5">
                          {isLocked && <Lock className="w-3 h-3 text-[var(--accent-secondary)] shrink-0" />}
                          <span>{DESTINATION_NAMES[dest]}</span>
                        </div>

                        <div className="text-right tabular-nums">
                          <div className="font-bold text-[#F4F5F7]">
                            {newPct}% ({formatCurrency(newR$)})
                          </div>
                          {oldPct !== newPct && (
                            <div className="text-[10px] text-[#9CA3AF]">Anterior: {oldPct}%</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {cosignFeedback && (
          <div
            role="status"
            className="p-3.5 rounded-2xl bg-[#56F09A]/15 border border-[#56F09A]/40 text-[#56F09A] text-xs font-bold flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{cosignFeedback}</span>
          </div>
        )}

        {/* Modal Bottom Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-[#383D47] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl text-xs font-bold text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] transition-colors cursor-pointer"
          >
            {cosignFeedback ? 'Fechar' : 'Cancelar'}
          </button>

          <button
            type="button"
            disabled={!proposal || proposal.status !== 'feasible' || isPreviewStale || isSubmittingCosign || Boolean(cosignFeedback)}
            onClick={handleApprovePlan}
            className={`px-5 py-2.5 rounded-2xl text-xs font-semibold shadow-md flex items-center gap-1.5 transition-all ${
              proposal && proposal.status === 'feasible' && !isPreviewStale && !isSubmittingCosign && !cosignFeedback
                ? 'bg-[var(--accent-primary)] text-[#1E2024] hover:brightness-105 cursor-pointer'
                : 'bg-[#2F333A] text-[#6B7280] border border-[#383D47] cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {requiresBilateralCoSign
                ? isSubmittingCosign
                  ? 'Enviando...'
                  : 'Enviar para Co-assinatura do Cônjuge'
                : 'Aprovar e Salvar Plano do Casal'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
