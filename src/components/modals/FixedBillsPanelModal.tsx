import React, { useEffect, useState, useMemo } from 'react';
import {
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  Check,
  Shield,
  Info,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { CategoryKey } from '../../types/finance';
import { formatCurrency, formatMonthYear, getNextMonth, getPreviousMonth } from '../../utils/formatters';
import {
  calculateFixedBillsSummary,
  FixedBillOccurrence,
  DomainScope,
} from '../../utils/fixedBillEngine';

interface FixedBillsPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMonth?: string;
  onNavigateToExpense?: (expenseId: string) => void;
  onNavigateToCategory?: (categoryKey: CategoryKey) => void;
}

export const FixedBillsPanelModal: React.FC<FixedBillsPanelModalProps> = ({
  isOpen,
  onClose,
  initialMonth,
  onNavigateToCategory,
}) => {
  const {
    state,
    viewMode,
    viewLens = 'couple',
    currentUser,
    coupleAccount,
    householdConfig,
    careerCostSummary,
    waterfallResult,
    payFixedBill,
    unpayFixedBill,
    triggerCelebration,
  } = useFinance();

  const myUid = currentUser?.uid || 'local-user';
  const myPartnerRole: 'partner1' | 'partner2' =
    (coupleAccount?.partner2Uid && coupleAccount.partner2Uid === myUid) ||
    (householdConfig.memberUids.length >= 2 && householdConfig.memberUids[1] === myUid)
      ? 'partner2'
      : 'partner1';

  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialMonth || state.currentMonth || new Date().toISOString().slice(0, 7)
  );

  const [scope, setScope] = useState<DomainScope>(
    viewLens === 'individual'
      ? myPartnerRole
      : viewMode === 'partner1'
        ? 'partner1'
        : viewMode === 'partner2'
          ? 'partner2'
          : 'casal'
  );

  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'paid'>('all');
  const [filterNature, setFilterNature] = useState<'all' | 'essential' | 'optional'>('all');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedMonth(initialMonth || state.currentMonth || new Date().toISOString().slice(0, 7));
    setScope(
      viewLens === 'individual'
        ? myPartnerRole
        : viewMode === 'partner1'
          ? 'partner1'
          : viewMode === 'partner2'
            ? 'partner2'
            : 'casal'
    );
  }, [isOpen, initialMonth, state.currentMonth, viewLens, viewMode, myPartnerRole]);

  const effectiveScope: DomainScope = viewLens === 'individual' ? myPartnerRole : scope;

  const summary = useMemo(() => {
    return calculateFixedBillsSummary(state, selectedMonth, effectiveScope);
  }, [state, selectedMonth, effectiveScope]);

  if (!isOpen) return null;

  const handlePay = (occ: FixedBillOccurrence) => {
    payFixedBill(occ.billId, selectedMonth);
    triggerCelebration();
  };

  const handleUnpay = (occ: FixedBillOccurrence) => {
    unpayFixedBill(occ.billId, selectedMonth);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-5 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-[#26292E] text-[#F4F5F7] rounded-3xl shadow-2xl border border-[#383D47] my-auto flex flex-col max-h-[90vh] overflow-hidden">
        
        {/* HEADER DO PAINEL */}
        <div className="p-5 sm:p-6 border-b border-[#383D47] bg-[#1E2024]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-2xl">📌</span>
              <h2 className="text-lg sm:text-xl font-black text-[#F4F5F7] font-display">
                Fixos do Mês (Prompt 28I)
              </h2>
              <span className="px-2.5 py-0.5 text-[10px] font-extrabold rounded-md bg-[var(--accent-secondary)]/15 text-[var(--accent-secondary)] border border-[var(--accent-secondary)]/30">
                {formatMonthYear(selectedMonth)}
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF] font-medium mt-0.5">
              Painel consolidado de compromissos fixos, vencimentos e conciliação com o teto aprovado
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {/* Scope Switcher */}
            <div className="inline-flex p-1 bg-[#1E2024] rounded-xl border border-[#383D47]">
              <button
                type="button"
                disabled={viewLens === 'individual'}
                onClick={() => {
                  if (viewLens !== 'individual') setScope('casal');
                }}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  viewLens === 'individual' ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  effectiveScope === 'casal'
                    ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                    : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                👥 Casal
              </button>
              <button
                type="button"
                disabled={viewLens === 'individual' && myPartnerRole !== 'partner1'}
                onClick={() => {
                  if (viewLens !== 'individual' || myPartnerRole === 'partner1') {
                    setScope('partner1');
                  }
                }}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  viewLens === 'individual' && myPartnerRole !== 'partner1'
                    ? 'opacity-40 cursor-not-allowed'
                    : 'cursor-pointer'
                } ${
                  effectiveScope === 'partner1'
                    ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                    : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                👤 {state.profile.partner1Name || 'P1'}
              </button>
              <button
                type="button"
                disabled={viewLens === 'individual' && myPartnerRole !== 'partner2'}
                onClick={() => {
                  if (viewLens !== 'individual' || myPartnerRole === 'partner2') {
                    setScope('partner2');
                  }
                }}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  viewLens === 'individual' && myPartnerRole !== 'partner2'
                    ? 'opacity-40 cursor-not-allowed'
                    : 'cursor-pointer'
                } ${
                  effectiveScope === 'partner2'
                    ? 'bg-[var(--accent-secondary)] text-[#F4F5F7]'
                    : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                👤 {state.profile.partner2Name || 'P2'}
              </button>
            </div>

            <button
              onClick={onClose}
              aria-label="Fechar painel"
              className="p-2 rounded-full hover:bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* METRICS BAR DO TOPO (CONTRATO 28I) */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          <div className="p-4 sm:p-5 rounded-2xl border border-[#383D47] bg-[#1E2024] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#383D47] pb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-[var(--accent-secondary)]" />
                <span className="text-sm font-black text-[#F4F5F7] uppercase tracking-wider">
                  Balanço Reconciliado de Fixos ({effectiveScope === 'casal' ? 'Casal' : effectiveScope})
                </span>
              </div>

              {summary.ceilingState === 'explicit_positive' ? (
                <div className="text-right">
                  <span className="text-xs font-extrabold text-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 px-3 py-1 rounded-lg border border-[var(--accent-secondary)]/30 tabular-nums">
                    Consumo: {summary.pctConsumedOfCeiling.toFixed(1)}% do Teto Fixo
                  </span>
                </div>
              ) : summary.ceilingState === 'explicit_zero' ? (
                <div className="text-right">
                  <span className="text-xs font-extrabold text-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 px-3 py-1 rounded-lg border border-[var(--accent-secondary)]/30">
                    Teto Fixo Explícito: R$ 0,00
                  </span>
                </div>
              ) : (
                <span className="text-xs font-extrabold text-amber-300 bg-amber-500/15 px-2.5 py-1 rounded-lg border border-amber-500/30">
                  ⚠️ Sem teto fixo aprovado
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {/* Teto Aprovado */}
              <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Teto Aprovado
                </div>
                <div className="text-sm sm:text-base font-black text-[#F4F5F7] tabular-nums mt-0.5">
                  {summary.hasExplicitCeiling ? formatCurrency(summary.fixedCeilingR$) : 'Não definido'}
                </div>
              </div>

              {/* Realizado Líquido */}
              <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Realizado Líquido
                </div>
                <div className="text-sm sm:text-base font-black text-[var(--accent-primary)] tabular-nums mt-0.5">
                  {formatCurrency(summary.realizedLiquidR$)}
                </div>
              </div>

              {/* Pendências */}
              <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Pendentes
                </div>
                <div className="text-sm sm:text-base font-black text-amber-400 tabular-nums mt-0.5">
                  {formatCurrency(summary.pendingR$)}
                </div>
              </div>

              {/* Comprometido Projetado */}
              <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Comprometido
                </div>
                <div className="text-sm sm:text-base font-black text-[var(--accent-secondary)] tabular-nums mt-0.5">
                  {formatCurrency(summary.projectedCommittedR$)}
                </div>
              </div>

              {/* Margem Assinada */}
              <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47] col-span-2 sm:col-span-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Margem Assinada
                </div>
                <div
                  className={`text-sm sm:text-base font-black tabular-nums mt-0.5 ${
                    summary.signedMarginR$ >= 0
                      ? 'text-[var(--accent-primary)]'
                      : 'text-rose-400'
                  }`}
                >
                  {formatCurrency(summary.signedMarginR$)}
                </div>
              </div>
            </div>

            {/* Excesso Alert */}
            {summary.hasExcess && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center gap-2 text-rose-200 text-xs font-bold tabular-nums">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  Atenção: O comprometido fixo ultrapassou o teto em {formatCurrency(summary.excessR$)}.
                </span>
              </div>
            )}

            {/* Conflito entre cadastros de fixos (R29-11) */}
            {summary.registryConflicts && summary.registryConflicts.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-start gap-2 text-amber-200 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div>Divergência detectada entre cadastros de contas fixas:</div>
                  <ul className="list-disc list-inside font-medium mt-0.5">
                    {summary.registryConflicts.map((c) => (
                      <li key={c.billId}>{c.reason}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Provisão Carreira Médica 1/12 (Camada 2 — Protocolo D.2) */}
            {(careerCostSummary.activeItemsCount > 0 ||
              waterfallResult.careerCostsMonthlyProvision > 0) && (
              <div
                data-testid="fixed-bills-career-1-12"
                className="p-3.5 rounded-xl bg-[#26292E] border border-[#383D47] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-[#F4F5F7]">
                    Provisão Carreira Médica (1/12 na Camada 2)
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] tabular-nums">
                    {careerCostSummary.activeItemsCount} item(ns) ativo(s) · Total 1/12:{' '}
                    <strong className="text-[#F4F5F7]">
                      {formatCurrency(careerCostSummary.monthlyProvisionTotal)}/mês
                    </strong>
                    {careerCostSummary.settledAnnualInCycleTotal > 0 && (
                      <>
                        {' '}
                        · Quitados no ciclo:{' '}
                        <span className="text-[#56F09A]">
                          -{formatCurrency(careerCostSummary.settledAnnualInCycleTotal)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-left sm:text-right tabular-nums shrink-0">
                  <div className="font-extrabold text-[#56F09A]">
                    +{formatCurrency(waterfallResult.careerCostsMonthlyProvision)}/mês reservado
                  </div>
                  <div className="text-[11px] text-[#9CA3AF]">
                    Camada 2: {formatCurrency(waterfallResult.cascadeLayers.layers.other_fixed.actualAmount)} /{' '}
                    {formatCurrency(waterfallResult.cascadeLayers.layers.other_fixed.capAmount)} (
                    {careerCostSummary.layer2UsagePctOfCap.toFixed(0)}%)
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* FILTROS & NAVEGAÇÃO DE COMPETÊNCIA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1E2024] p-3 rounded-2xl border border-[#383D47]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#9CA3AF]">Mês:</span>
              <button
                onClick={() => setSelectedMonth(getPreviousMonth(selectedMonth))}
                className="px-2.5 py-1 rounded-lg bg-[#2F333A] text-xs font-bold text-[#F4F5F7] hover:bg-[#383D47] border border-[#383D47] cursor-pointer"
              >
                ‹ Anterior
              </button>
              <span className="text-xs font-black text-[#F4F5F7] tabular-nums px-2">
                {formatMonthYear(selectedMonth)}
              </span>
              <button
                onClick={() => setSelectedMonth(getNextMonth(selectedMonth))}
                className="px-2.5 py-1 rounded-lg bg-[#2F333A] text-xs font-bold text-[#F4F5F7] hover:bg-[#383D47] border border-[#383D47] cursor-pointer"
              >
                Próximo ›
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-[#2F333A] text-[#F4F5F7] border border-[#383D47] focus:outline-none focus:border-[var(--accent-primary)]"
              >
                <option value="all">Todos os Estados</option>
                <option value="pending">Somente Pendentes</option>
                <option value="paid">Somente Baixados / Pagos</option>
              </select>

              <select
                value={filterNature}
                onChange={(e) => setFilterNature(e.target.value as any)}
                className="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-[#2F333A] text-[#F4F5F7] border border-[#383D47] focus:outline-none focus:border-[var(--accent-primary)]"
              >
                <option value="all">Todas as Naturezas</option>
                <option value="essential">📌 Essenciais</option>
                <option value="optional">💡 Opcionais</option>
              </select>
            </div>
          </div>

          {/* LISTAGEM AGRUPADA POR CATEGORIA */}
          <div className="space-y-4 pt-2">
            {summary.categories.map((cat) => {
              const filteredOccs = cat.occurrences.filter((o) => {
                if (filterStatus === 'pending' && o.status === 'paid') return false;
                if (filterStatus === 'paid' && o.status !== 'paid') return false;
                if (filterNature === 'essential' && !o.isEssential) return false;
                if (filterNature === 'optional' && o.isEssential) return false;
                return true;
              });

              if (filteredOccs.length === 0 && filterStatus !== 'all') return null;

              return (
                <div
                  key={cat.categoryKey}
                  className="rounded-2xl border border-[#383D47] bg-[#1E2024] p-4 space-y-3"
                >
                  {/* Category Card Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#383D47] pb-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{cat.emoji}</span>
                      <div>
                        <h3 className="text-sm font-black text-[#F4F5F7] flex items-center gap-2">
                          {cat.categoryName}
                          {onNavigateToCategory && (
                            <button
                              onClick={() => {
                                onNavigateToCategory(cat.categoryKey);
                                onClose();
                              }}
                              className="text-[10px] text-[var(--accent-primary)] font-bold hover:underline cursor-pointer"
                            >
                              Ver categoria →
                            </button>
                          )}
                        </h3>
                        <p className="text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
                          {cat.pctOfFixedCeiling.toFixed(1)}% do teto global de Fixos · {cat.pctOfFixedCommitted.toFixed(1)}% do total fixo comprometido
                        </p>
                      </div>
                    </div>

                    <div className="text-right tabular-nums">
                      <div className="text-xs font-black text-[#F4F5F7]">
                        Comprometido: {formatCurrency(cat.committedR$)}
                      </div>
                      <div className="text-[11px] font-bold text-[#9CA3AF]">
                        Realizado: {formatCurrency(cat.fixedSpentR$)} | Pendente: {formatCurrency(cat.pendingR$)}
                      </div>
                    </div>
                  </div>

                  {/* List of occurrences inside category */}
                  <div className="space-y-2">
                    {filteredOccs.length === 0 ? (
                      <p className="text-xs font-medium text-[#6B7280] italic py-2 text-center">
                        Nenhum compromisso fixo nesta categoria para os filtros selecionados.
                      </p>
                    ) : (
                      filteredOccs.map((occ) => {
                        const isDifferentPayDateMonth =
                          occ.paidAt && !occ.paidAt.startsWith(selectedMonth);

                        return (
                          <div
                            key={occ.occurrenceId}
                            className="p-3 rounded-xl border border-[#383D47] bg-[#26292E] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-[#F4F5F7] text-sm">
                                  {occ.title}
                                </span>

                                <span
                                  className={`px-2 py-0.5 text-[10px] font-extrabold rounded-md ${
                                    occ.isEssential
                                      ? 'bg-[var(--accent-secondary)]/15 text-[var(--accent-secondary)] border border-[var(--accent-secondary)]/30'
                                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  }`}
                                >
                                  {occ.isEssential ? '📌 Essencial' : '💡 Opcional'}
                                </span>

                                {occ.isDirectExpense && (
                                  <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-md bg-[#2F333A] text-[#9CA3AF] border border-[#383D47]">
                                    Lançamento Direto
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9CA3AF] font-medium tabular-nums">
                                <span>Vencimento: {occ.dueDate.slice(8, 10)}/{occ.dueDate.slice(5, 7)}</span>
                                <span>·</span>
                                <span>Competência: {occ.competenceMonth}</span>
                                <span>·</span>
                                <span>Paga por: {occ.assignedPayer === 'both' ? 'Ambos (50-50)' : occ.assignedPayer}</span>
                              </div>

                              {isDifferentPayDateMonth && (
                                <div className="text-[11px] font-bold text-[var(--accent-secondary)] flex items-center gap-1">
                                  <Info className="w-3.5 h-3.5" />
                                  <span>
                                    Pago no extrato em {occ.paidAt} (Fluxo de caixa computado no mês real do pagamento)
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-3 self-end sm:self-center">
                              <div className="text-right">
                                <div className="text-sm font-black text-[#F4F5F7] tabular-nums">
                                  {formatCurrency(occ.apportionedAmount)}
                                </div>
                                {occ.status === 'paid' ? (
                                  <span className="text-[11px] font-bold text-[var(--accent-primary)] flex items-center justify-end gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Baixado
                                  </span>
                                ) : occ.status === 'overdue' ? (
                                  <span className="text-[11px] font-bold text-rose-400 flex items-center justify-end gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5" /> Vencido
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-bold text-amber-400 flex items-center justify-end gap-1">
                                    <Clock className="w-3.5 h-3.5" /> Pendente
                                  </span>
                                )}
                              </div>

                              {/* Action Buttons */}
                              {occ.status !== 'paid' ? (
                                <button
                                  onClick={() => handlePay(occ)}
                                  className="px-3 py-1.5 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold transition-all cursor-pointer flex items-center gap-1"
                                >
                                  <Check className="w-4 h-4" />
                                  Baixar
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleUnpay(occ)}
                                  className="px-3 py-1.5 rounded-xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] text-[#F4F5F7] text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Reabrir
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* FOOTER */}
        <div className="p-4 border-t border-[#383D47] bg-[#1E2024]/60 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-semibold hover:brightness-105 transition-all cursor-pointer"
          >
            Fechar Painel
          </button>
        </div>
      </div>
    </div>
  );
};
