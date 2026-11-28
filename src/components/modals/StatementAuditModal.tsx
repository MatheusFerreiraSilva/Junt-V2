import React from 'react';
import {
  X,
  Building,
  ShieldCheck,
  Trash2,
  Edit3,
  Layers,
} from 'lucide-react';
import { StatementItem } from '../../utils/unifiedLedger';
import { formatCurrency } from '../../utils/formatters';

interface StatementAuditModalProps {
  item: StatementItem | null;
  onClose: () => void;
  onEdit?: (item: StatementItem) => void;
  onDelete?: (item: StatementItem) => void;
}

export const StatementAuditModal: React.FC<StatementAuditModalProps> = ({
  item,
  onClose,
  onEdit,
  onDelete,
}) => {
  if (!item) return null;

  const isInflow = item.direction === 'inflow';
  const isTransfer = item.direction === 'internal';
  const isNegativeAdjustment = item.type === 'valuation_adjustment' && item.amount < 0;
  const formattedSignedAmount = isNegativeAdjustment
    ? `-${formatCurrency(Math.abs(item.amount))}`
    : `${isInflow ? '+ ' : isTransfer ? '' : '- '}${formatCurrency(item.amount)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in">
      <div className="w-full max-w-lg bg-[#26292E] text-[#F4F5F7] rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 border border-[#383D47] max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#383D47] pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xl border ${
                isInflow
                  ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border-[var(--accent-primary)]/30'
                  : isNegativeAdjustment
                  ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  : isTransfer
                  ? 'bg-[var(--accent-secondary)]/15 text-[var(--accent-secondary)] border-[var(--accent-secondary)]/30'
                  : 'bg-[#2F333A] text-[#F4F5F7] border-[#383D47]'
              }`}
            >
              {item.categoryEmoji}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[#9CA3AF] uppercase tracking-wider">
                  Rastreabilidade e Origem
                </span>
              </div>
              <h3 className="font-bold text-[#F4F5F7] text-base sm:text-lg font-display">
                Por que este registro está aqui?
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-xl hover:bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Amount & Title Hero Card */}
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
            isInflow
              ? 'bg-[var(--accent-primary)]/10 border-[var(--accent-primary)]/30'
              : isNegativeAdjustment
              ? 'bg-rose-500/10 border-rose-500/30'
              : isTransfer
              ? 'bg-[var(--accent-secondary)]/10 border-[var(--accent-secondary)]/30'
              : 'bg-[#1E2024] border-[#383D47]'
          }`}
        >
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[#9CA3AF] block truncate">
              {item.title}
            </span>
            <div
              className={`text-xl sm:text-2xl font-black tabular-nums font-display ${
                isInflow
                  ? 'text-[var(--accent-primary)]'
                  : isNegativeAdjustment
                  ? 'text-rose-400'
                  : isTransfer
                  ? 'text-[var(--accent-secondary)]'
                  : 'text-[#F4F5F7]'
              }`}
            >
              {formattedSignedAmount}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            {item.status === 'pending' && (
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Em liquidação
              </span>
            )}
            {item.status === 'reconciled' && (
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/30">
                Conciliado
              </span>
            )}
            {item.status === 'reverted' && (
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                Estornado
              </span>
            )}
            <span
              className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                isInflow
                  ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border-[var(--accent-primary)]/30'
                  : isTransfer
                  ? 'bg-[var(--accent-secondary)]/15 text-[var(--accent-secondary)] border-[var(--accent-secondary)]/30'
                  : 'bg-[#2F333A] text-[#F4F5F7] border-[#383D47]'
              }`}
            >
              {isInflow ? 'Entrada' : isTransfer ? 'Transferência Interna' : 'Saída'}
            </span>
          </div>
        </div>

        {/* Audit Details Grid */}
        <div className="space-y-3 text-xs">
          {/* 1. Fonte e Origem da Informação */}
          <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
            <div className="text-[11px] font-bold text-[#9CA3AF] uppercase tracking-wider flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              Fonte do Lançamento
            </div>
            <div className="font-bold text-[#F4F5F7]">
              {item.auditDetails.sourceDescription}
            </div>
            {item.bankName && (
              <div className="text-[11px] text-[#9CA3AF]">
                Instituição: <span className="font-semibold text-[#F4F5F7]">{item.bankName}</span>
              </div>
            )}
          </div>

          {/* 2. FITID / ID de Importação */}
          {item.fitid && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1">
              <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                Identificador Único Bancário (FITID)
              </div>
              <div className="font-mono text-xs font-bold text-amber-200 break-all">
                {item.fitid}
              </div>
              <div className="text-[11px] text-amber-200/80">
                Preservado para impedir duplicatas ao reimportar extratos bancários. Editar a categoria não apaga este ID.
              </div>
            </div>
          )}

          {/* 3. Evento / Vínculo Relacionado */}
          {item.auditDetails.linkedEvent && (
            <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
              <div className="text-[11px] font-bold text-[#9CA3AF] uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Evento ou Contrato Vinculado
              </div>
              <div className="font-bold text-[#F4F5F7]">
                {item.auditDetails.linkedEvent}
              </div>
            </div>
          )}

          {/* 4. Datas e Competência Orçamentária */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[11px] font-semibold text-[#9CA3AF] block">Data Civil</span>
              <span className="font-bold text-[#F4F5F7] text-xs tabular-nums">
                {item.date.split('-').reverse().join('/')}
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[11px] font-semibold text-[#9CA3AF] block">Competência Orçamentária</span>
              <span className="font-bold text-[#F4F5F7] text-xs tabular-nums">
                {item.competenceMonth}
              </span>
            </div>
          </div>

          {/* 5. Categoria e Titularidade */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[11px] font-semibold text-[#9CA3AF] block">Categoria</span>
              <span className="font-bold text-[#F4F5F7] text-xs flex items-center gap-1">
                <span>{item.categoryEmoji}</span>
                <span>{item.categoryName}</span>
              </span>
            </div>

            <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
              <span className="text-[11px] font-semibold text-[#9CA3AF] block">Titular / Quem Pagou</span>
              <span className="font-bold text-[#F4F5F7] text-xs">
                {item.paidByName}
              </span>
            </div>
          </div>

          {(item.operationId ||
            item.costBasisR$ !== undefined ||
            item.realizedGainR$ !== undefined ||
            item.grossAmountR$ !== undefined ||
            item.netAmountR$ !== undefined ||
            item.differenceToReviewR$ !== undefined ||
            item.planningDivergenceR$ !== undefined ||
            item.bankTransactionId ||
            item.withdrawalChannel) && (
            <div className="p-3.5 rounded-2xl bg-[var(--accent-secondary)]/10 border border-[var(--accent-secondary)]/30 space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--accent-secondary)] uppercase tracking-wider">
                Auditoria Patrimonial (Custo Base, Bruto/Líquido &amp; Conciliação)
              </div>
              {item.operationId && (
                <div className="font-mono text-xs font-bold text-[#F4F5F7] break-all">
                  operationId: {item.operationId}
                </div>
              )}
              {item.withdrawalChannel && (
                <div className="text-[11px] font-bold text-[#F4F5F7]">
                  Canal: {item.withdrawalChannel === 'virtual_reallocation' ? 'Realocação Virtual' : 'Resgate Real'}
                </div>
              )}
              <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
                {item.grossAmountR$ !== undefined && (
                  <span>Bruto: <strong className="text-[#F4F5F7]">{formatCurrency(item.grossAmountR$)}</strong></span>
                )}
                {item.netAmountR$ !== undefined && (
                  <span>Líquido: <strong className="text-[#F4F5F7]">{formatCurrency(item.netAmountR$)}</strong></span>
                )}
                {item.differenceToReviewR$ !== undefined && item.differenceToReviewR$ > 0 && (
                  <span className="text-amber-300 font-bold">
                    Diferença a revisar: {formatCurrency(item.differenceToReviewR$)}
                  </span>
                )}
                {item.costBasisR$ !== undefined && (
                  <span>Custo base movimentado: <strong className="text-[#F4F5F7]">{formatCurrency(item.costBasisR$)}</strong></span>
                )}
                {item.realizedGainR$ !== undefined && (
                  <span>
                    Resultado realizado:{' '}
                    <strong className="text-[#F4F5F7]">
                      {item.realizedGainR$ < 0
                        ? `-${formatCurrency(Math.abs(item.realizedGainR$))}`
                        : `+${formatCurrency(item.realizedGainR$)}`}
                    </strong>
                  </span>
                )}
              </div>
              {item.planningDivergenceR$ !== undefined && item.planningDivergenceR$ > 0 && (
                <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-[11px] font-bold text-rose-300 tabular-nums">
                  Divergência de planejamento registrada: {formatCurrency(item.planningDivergenceR$)}
                </div>
              )}
              {item.bankTransactionId && (
                <div className="font-mono text-[11px] text-[var(--accent-primary)] break-all">
                  Extrato bancário vinculado: {item.bankTransactionId}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-between border-t border-[#383D47] pt-4 gap-2">
          <div className="text-[11px] text-[#6B7280] font-mono truncate">
            ID: {item.operationId || item.entityId}
          </div>

          <div className="flex items-center gap-2">
            {onDelete && item.status !== 'reverted' && (
              <button
                type="button"
                onClick={() => {
                  onDelete(item);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 hover:bg-rose-500/25 text-rose-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Estornar / Excluir</span>
              </button>
            )}

            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onEdit(item);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] hover:brightness-105 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar Categoria</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
