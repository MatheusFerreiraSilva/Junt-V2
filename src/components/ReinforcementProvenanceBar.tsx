import React, { useState } from 'react';
import { X, Info, ShieldCheck, AlertTriangle, CheckCircle2, FileText, Sparkles } from 'lucide-react';
import { ReinforcementProvenanceRef } from '../types/finance';
import { formatCurrency } from '../utils/formatters';

interface ReinforcementProvenanceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  categoryName: string;
  competence: string;
  baseBudget: number;
  effectiveBudget: number;
  reinforcementAmount: number;
  reallocationNetAmount?: number;
  spent: number;
  sources: ReinforcementProvenanceRef[];
  verifiableCashStatus?: 'known' | 'partial' | 'unknown';
}

const formatSignedCurrency = (val: number): string => {
  if (val < -0.005) return `-${formatCurrency(Math.abs(val))}`;
  return formatCurrency(Math.abs(val) < 0.005 ? 0 : val);
};

export const ReinforcementProvenanceDialog: React.FC<ReinforcementProvenanceDialogProps> = ({
  isOpen,
  onClose,
  categoryName,
  competence,
  baseBudget,
  effectiveBudget,
  reinforcementAmount,
  reallocationNetAmount = 0,
  spent,
  sources,
  verifiableCashStatus,
}) => {
  if (!isOpen) return null;

  const nominalBalance = effectiveBudget - spent;
  const totalSourcesAmount =
    sources.length > 0
      ? sources.reduce((sum, src) => sum + (src.amountR$ || 0), 0)
      : reinforcementAmount;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Origem do reforço em ${categoryName}`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        className="absolute inset-0"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      />
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full max-w-lg bg-[#26292E] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden flex flex-col max-h-[88vh] text-[#F4F5F7]"
      >
        <div className="p-4 sm:p-5 border-b border-[#383D47] flex items-center justify-between bg-[#1E2024]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-secondary)', color: '#1E2024' }}
            >
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#F4F5F7] leading-tight">
                Origem Azul: {categoryName}
              </h3>
              <p className="text-[11px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                Competência {competence} • Reforço temporário no orçamento unificado
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Fechar detalhes da origem azul"
            className="w-8 h-8 rounded-full hover:bg-[#2F333A] flex items-center justify-center text-[#9CA3AF] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs">
          <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-start gap-2 text-[#F4F5F7]">
            <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-secondary)' }} />
            <div className="space-y-0.5">
              <div className="font-bold">Consulta somente leitura</div>
              <p className="text-[11px] leading-relaxed text-[#9CA3AF]">
                Nenhuma movimentação financeira ocorre ao consultar. A meta habitual e a % do plano seguem intactas, o saldo permanece unificado ao gastar e a renda do mês não é alterada.
              </p>
            </div>
          </div>

          {(verifiableCashStatus === 'unknown' || verifiableCashStatus === 'partial') && (
            <div className="p-3 rounded-2xl bg-amber-950/40 border border-amber-500/40 flex items-start gap-2 text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">
                  {verifiableCashStatus === 'unknown'
                    ? 'Caixa verificável desconhecido'
                    : 'Caixa verificável parcial'}
                </div>
                <p className="text-[11px] leading-relaxed">
                  {verifiableCashStatus === 'unknown'
                    ? 'Não há saldo bancário conciliado recente para comprovar todo o caixa livre; o reforço amplia o teto orçamentário da competência sem criar receita nova.'
                    : 'Existem pendências ou contas bancárias sem saldo confirmado recentemente.'}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF] block">
                Meta habitual
              </span>
              <strong className="text-sm font-bold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {formatCurrency(baseBudget)}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span
                className="text-[10px] font-bold uppercase tracking-wider block"
                style={{ color: 'var(--accent-secondary)' }}
              >
                Reforço temporário
              </span>
              <strong
                className="text-sm font-bold tabular-nums mt-0.5 block"
                style={{ color: 'var(--accent-secondary)' }}
              >
                +{formatCurrency(reinforcementAmount)}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF] block">
                Orçamento efetivo
              </span>
              <strong className="text-sm font-bold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {formatCurrency(effectiveBudget)}
              </strong>
            </div>

            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF] block">
                Consumo atual
              </span>
              <strong className="text-sm font-bold text-[#F4F5F7] tabular-nums mt-0.5 block">
                {formatCurrency(spent)}
              </strong>
            </div>

            {Math.abs(reallocationNetAmount) > 0.005 && (
              <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider block"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  Realocação líquida
                </span>
                <strong
                  className="text-sm font-bold tabular-nums mt-0.5 block"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  {reallocationNetAmount >= 0
                    ? `+${formatCurrency(reallocationNetAmount)}`
                    : formatSignedCurrency(reallocationNetAmount)}
                </strong>
              </div>
            )}

            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF] block">
                Saldo nominal
              </span>
              <strong
                className="text-sm font-bold tabular-nums mt-0.5 block"
                style={{ color: nominalBalance < 0 ? '#FB7185' : 'var(--accent-primary)' }}
              >
                {formatSignedCurrency(nominalBalance)}
              </strong>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
              Origens vinculadas ({sources.length})
            </div>

            {sources.length === 0 ? (
              <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] text-[#9CA3AF]">
                Reforço registrado na competência {competence} no valor total de{' '}
                <strong className="text-[#F4F5F7]">{formatCurrency(reinforcementAmount)}</strong>.
              </div>
            ) : (
              <div className="space-y-2">
                {sources.map((src) => {
                  const badge =
                    src.evidenceType === 'bank_reconciled'
                      ? {
                          label: 'Conciliado em banco',
                          color: 'var(--accent-primary)',
                          icon: <CheckCircle2 className="w-3 h-3" />,
                        }
                      : src.evidenceType === 'virtual_earmark'
                      ? {
                          label: 'Reserva em cofrinho',
                          color: 'var(--accent-secondary)',
                          icon: <ShieldCheck className="w-3 h-3" />,
                        }
                      : {
                          label: 'Declarado manualmente',
                          color: '#FBBF24',
                          icon: <FileText className="w-3 h-3" />,
                        };

                  return (
                    <div
                      key={src.operationId}
                      data-testid="provenance-source-row"
                      className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#F4F5F7]">
                          {src.sourceName}
                        </span>
                        <span
                          className="font-bold tabular-nums"
                          style={{ color: 'var(--accent-secondary)' }}
                        >
                          +{formatCurrency(src.amountR$)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#9CA3AF] font-medium">
                          Competência {src.competence} • Data {src.date.split('-').reverse().join('/')}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 font-semibold text-[11px]"
                          style={{ color: badge.color }}
                        >
                          {badge.icon}
                          <span>{badge.label}</span>
                        </span>
                      </div>

                      {(src.reconciliationRef || src.sourceOperationId || src.notes) && (
                        <div className="text-[10px] text-[#9CA3AF] space-y-0.5 pt-1 border-t border-[#383D47]">
                          {src.reconciliationRef && (
                            <div className="font-mono">Conciliação: {src.reconciliationRef}</div>
                          )}
                          {src.sourceOperationId && (
                            <div className="font-mono">Operação de origem: {src.sourceOperationId}</div>
                          )}
                          {src.notes && <div>{src.notes}</div>}
                        </div>
                      )}
                    </div>
                  );
                })}

                <div
                  data-testid="provenance-sources-total"
                  className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-between font-bold text-[#F4F5F7]"
                >
                  <span>
                    Total de reforços ({sources.length} {sources.length === 1 ? 'origem' : 'origens'})
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
                    +{formatCurrency(totalSourcesAmount)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="p-4 border-t border-[#383D47] bg-[#1E2024] flex justify-end">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
            className="px-4 py-2 rounded-xl font-bold text-xs cursor-pointer"
          >
            Fechar consulta
          </button>
        </div>
      </div>
    </div>
  );
};

interface ReinforcementProvenanceBarProps {
  spent: number;
  baseBudget: number;
  effectiveBudget: number;
  reinforcementAmount: number;
  reallocationNetAmount?: number;
  sources: ReinforcementProvenanceRef[];
  categoryName: string;
  competence: string;
  verifiableCashStatus?: 'known' | 'partial' | 'unknown';
  fillClassName?: string;
  fillColorHex?: string;
  compact?: boolean;
  onOpenProvenance?: () => void;
}

export const ReinforcementProvenanceBar: React.FC<ReinforcementProvenanceBarProps> = ({
  spent,
  baseBudget,
  effectiveBudget,
  reinforcementAmount,
  reallocationNetAmount = 0,
  sources,
  categoryName,
  competence,
  verifiableCashStatus,
  fillClassName,
  fillColorHex,
  compact = false,
  onOpenProvenance,
}) => {
  const [isProvenanceOpen, setIsProvenanceOpen] = useState(false);

  const hasReinforcement = reinforcementAmount > 0.005;
  const safeEffective = effectiveBudget > 0 ? effectiveBudget : Math.max(spent, baseBudget + reinforcementAmount);
  const consumptionPercent =
    safeEffective > 0 ? Math.min(100, Math.max(0, (spent / safeEffective) * 100)) : spent > 0 ? 100 : 0;

  // Blue origin band starts where base habitual (plus any reallocation before reinforcement) ends up to effectiveBudget
  const baseSegmentCapped = Math.max(0, effectiveBudget - reinforcementAmount);
  const blueStartPct = safeEffective > 0 ? Math.min(100, (baseSegmentCapped / safeEffective) * 100) : 0;
  const blueWidthPct = hasReinforcement && safeEffective > 0
    ? Math.max(4, Math.min(100 - blueStartPct, (reinforcementAmount / safeEffective) * 100))
    : 0;

  const isOver = effectiveBudget > 0 ? spent > effectiveBudget : spent > 0;
  const resolvedFillClass = fillClassName || (isOver ? 'bg-rose-500' : 'bg-accent-primary');

  const handleOpen = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (onOpenProvenance) {
      onOpenProvenance();
      return;
    }
    setIsProvenanceOpen(true);
  };

  return (
    <div className="space-y-1.5 w-full">
      <div
        className={`relative w-full bg-[#1E2024] rounded-full overflow-hidden p-0.5 border border-[#383D47] ${
          compact ? 'h-2.5' : 'h-3.5'
        }`}
      >
        {hasReinforcement && (
          <div
            data-testid="blue-origin-layer"
            className="absolute top-0 bottom-0 bg-[#7182E3]/30 border-l-2 border-[#7182E3] pointer-events-none"
            style={{
              left: `${blueStartPct}%`,
              width: `${blueWidthPct}%`,
            }}
          />
        )}

        <div
          className={`relative z-10 h-full rounded-full transition-all duration-700 ${resolvedFillClass}`}
          style={{
            width: `${consumptionPercent}%`,
            backgroundColor: !isOver && fillColorHex ? fillColorHex : undefined,
          }}
        />
      </div>

      {hasReinforcement && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-[#9CA3AF] font-semibold">
            Meta habitual: {formatCurrency(baseBudget)}
          </span>
          <button
            type="button"
            data-testid="blue-origin-marker-btn"
            onClick={handleOpen}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                handleOpen(e);
              }
            }}
            aria-label={`Consultar origem azul do reforço de ${formatCurrency(reinforcementAmount)} em ${categoryName}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl bg-[#26292E] hover:bg-[#2F333A] text-[#7182E3] border border-[#383D47] font-bold transition-colors cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-[#7182E3] inline-block" />
            <span>Origem azul: +{formatCurrency(reinforcementAmount)}</span>
          </button>
        </div>
      )}

      {!onOpenProvenance && (
        <ReinforcementProvenanceDialog
          isOpen={isProvenanceOpen}
          onClose={() => setIsProvenanceOpen(false)}
          categoryName={categoryName}
          competence={competence}
          baseBudget={baseBudget}
          effectiveBudget={effectiveBudget}
          reinforcementAmount={reinforcementAmount}
          reallocationNetAmount={reallocationNetAmount}
          spent={spent}
          sources={sources}
          verifiableCashStatus={verifiableCashStatus}
        />
      )}
    </div>
  );
};
