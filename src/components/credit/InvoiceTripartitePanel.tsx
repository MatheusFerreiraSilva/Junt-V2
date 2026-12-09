import React from 'react';
import {
  AlertTriangle,
  CreditCard,
  Layers,
  Lock,
  Settings,
} from 'lucide-react';
import {
  CardPhysicalLimitAlert,
  CreditCardConfig,
  CreditDebitScope,
  InvoiceTripartiteSummary,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface InvoiceTripartitePanelProps {
  invoiceTripartite: InvoiceTripartiteSummary;
  billReserveSummary: {
    activeReservedTotal: number;
    settledTotal: number;
    activeCount: number;
    byCardActive: Record<string, number>;
  };
  cardPhysicalLimitAlert: boolean;
  cardPhysicalLimitDetails: CardPhysicalLimitAlert[];
  creditCards: CreditCardConfig[];
  selectedCardId: string;
  onSelectCard: (cardId: string) => void;
  onNavigateToSettings?: () => void;
  scope: CreditDebitScope;
}

export const InvoiceTripartitePanel: React.FC<InvoiceTripartitePanelProps> = ({
  invoiceTripartite,
  billReserveSummary,
  cardPhysicalLimitAlert,
  cardPhysicalLimitDetails,
  creditCards,
  selectedCardId,
  onSelectCard,
  onNavigateToSettings,
  scope,
}) => {
  const exceededCards = cardPhysicalLimitDetails.filter((c) => c.exceeds75Pct);
  const total = Math.max(0, invoiceTripartite.totalInvoice);

  const l2Pct = total > 0 ? Math.round((invoiceTripartite.layer2RecurringTotal / total) * 100) : 0;
  const l4Pct =
    total > 0 ? Math.round((invoiceTripartite.layer4OneTimeCashVaultTotal / total) * 100) : 0;
  const l3Pct =
    total > 0 ? Math.max(0, 100 - l2Pct - l4Pct) : 0;

  return (
    <section
      aria-label="Fatura Tripartida por Cartão"
      className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#383D47] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#7182E3]" />
            <h3 className="text-base sm:text-lg font-extrabold text-[#F4F5F7] font-display">
              Fatura Tripartida do Ciclo
            </h3>
          </div>
          <p className="text-xs text-[#9CA3AF]">
            {scope === 'individual'
              ? 'Cota individual separada entre assinaturas (Camada 2), Crédito 1x travado no Cofre (Camada 4) e parcelas (Camada 3).'
              : 'Separação real do cartão em Camada 2 (Assinaturas), Camada 4 (Crédito 1x no Cofre) e Camada 3 (Parcelas 20%).'}
          </p>
        </div>

        <div className="text-left sm:text-right">
          <div className="text-[11px] font-semibold text-[#9CA3AF]">Total Projetado na Fatura</div>
          <div className="text-2xl font-black font-display tabular-nums text-[#F4F5F7]">
            {formatCurrency(invoiceTripartite.totalInvoice)}
          </div>
          <div className="text-[11px] text-[#9CA3AF] tabular-nums flex sm:justify-end items-center gap-1.5 mt-0.5">
            <Lock className="w-3 h-3 text-[#56F09A]" />
            <span>
              Cofre Crédito 1x: {formatCurrency(billReserveSummary.activeReservedTotal)} travado
              {billReserveSummary.settledTotal > 0
                ? ` · ${formatCurrency(billReserveSummary.settledTotal)} quitado`
                : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Physical Card Limit >= 75% Alert */}
      {cardPhysicalLimitAlert && exceededCards.length > 0 && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-amber-500/12 border border-amber-500/45 flex items-start gap-3 text-xs text-amber-200"
        >
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-amber-200">
              Alerta de Limite Físico do Cartão (&ge; 75% comprometido)
            </p>
            <div className="space-y-1 text-amber-200/90 tabular-nums">
              {exceededCards.map((c) => (
                <div key={c.cardId}>
                  <strong>{c.cardName}</strong>: {c.utilizationPct.toFixed(1)}% ocupado (
                  {formatCurrency(c.committedAmount)} de {formatCurrency(c.limitAmount)} de limite total incluindo parcelas futuras).
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tripartite Summary Bar & 3 Layers */}
      <div className="space-y-3">
        {total > 0 && (
          <div
            aria-hidden="true"
            className="h-3 w-full rounded-full overflow-hidden flex bg-[#1E2024] border border-[#383D47]"
          >
            {l2Pct > 0 && (
              <div
                className="h-full bg-[#7182E3]"
                style={{ width: `${l2Pct}%` }}
                title={`Camada 2: ${l2Pct}%`}
              />
            )}
            {l4Pct > 0 && (
              <div
                className="h-full bg-[#56F09A]"
                style={{ width: `${l4Pct}%` }}
                title={`Camada 4: ${l4Pct}%`}
              />
            )}
            {l3Pct > 0 && (
              <div
                className="h-full bg-amber-400"
                style={{ width: `${l3Pct}%` }}
                title={`Camada 3: ${l3Pct}%`}
              />
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-[#7182E3]">
              <span>Camada 2 · Assinaturas</span>
              <span className="tabular-nums">{l2Pct}%</span>
            </div>
            <div className="text-lg font-black font-display tabular-nums text-[#F4F5F7]">
              {formatCurrency(invoiceTripartite.layer2RecurringTotal)}
            </div>
            <p className="text-[11px] text-[#9CA3AF]">
              Recorrentes e serviços no cartão (bloco Demais Fixos 10%).
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-[#56F09A]">
              <span>Camada 4 · Crédito 1x no Cofre</span>
              <span className="tabular-nums">{l4Pct}%</span>
            </div>
            <div className="text-lg font-black font-display tabular-nums text-[#F4F5F7]">
              {formatCurrency(invoiceTripartite.layer4OneTimeCashVaultTotal)}
            </div>
            <p className="text-[11px] text-[#9CA3AF]">
              À vista no cartão com saldo travado no Cofre de Fatura ({billReserveSummary.activeCount} ativo(s)).
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
              <span>Camada 3 · Parcelas (Teto 20%)</span>
              <span className="tabular-nums">{l3Pct}%</span>
            </div>
            <div className="text-lg font-black font-display tabular-nums text-[#F4F5F7]">
              {formatCurrency(invoiceTripartite.layer3InstallmentsTotal)}
            </div>
            <p className="text-[11px] text-[#9CA3AF]">
              Prestações mensais somadas ao teto fixo da Camada 3.
            </p>
          </div>
        </div>
      </div>

      {/* Per-Card Breakdown / Empty Cards Prompt */}
      <div className="space-y-3 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#9CA3AF]">
            Detalhamento por Cartão ({invoiceTripartite.byCard.length})
          </span>
          {selectedCardId !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectCard('all')}
              className="text-xs font-semibold text-[#56F09A] hover:underline cursor-pointer"
            >
              Mostrar todos os cartões
            </button>
          )}
        </div>

        {creditCards.length === 0 && invoiceTripartite.byCard.length === 0 ? (
          <div className="p-4 rounded-2xl bg-[#1E2024] border border-dashed border-[#383D47] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <CreditCard className="w-5 h-5 text-[#7182E3] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#F4F5F7]">
                  Nenhum cartão de crédito cadastrado ainda
                </p>
                <p className="text-[11px] text-[#9CA3AF]">
                  Cadastre seus cartões com fechamento, vencimento e limite físico para ativar a Fatura Tripartida completa.
                </p>
              </div>
            </div>
            {onNavigateToSettings && (
              <button
                type="button"
                onClick={onNavigateToSettings}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F333A] hover:border-[#56F09A]/50 border border-[#383D47] text-xs font-semibold text-[#F4F5F7] cursor-pointer transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-[#56F09A]" />
                <span>Configurar Cartões em Ajustes</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {invoiceTripartite.byCard.map((cardRow) => {
              const cfg = creditCards.find((c) => c.id === cardRow.cardId);
              const limitStats = cardPhysicalLimitDetails.find((d) => d.cardId === cardRow.cardId);
              const isSelected = selectedCardId === cardRow.cardId;
              const limitPct = limitStats?.utilizationPct ?? cardRow.physicalLimitUtilizationPct ?? 0;
              const isHighLimit = Boolean(limitStats?.exceeds75Pct || limitPct >= 75);

              return (
                <button
                  key={cardRow.cardId}
                  type="button"
                  onClick={() => onSelectCard(isSelected ? 'all' : cardRow.cardId)}
                  aria-pressed={isSelected}
                  className={`text-left p-4 rounded-2xl border transition-all cursor-pointer space-y-2.5 ${
                    isSelected
                      ? 'bg-[#2F333A] border-[#56F09A]'
                      : 'bg-[#1E2024] border-[#383D47] hover:border-[#4A515E]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-[#7182E3] shrink-0" />
                        <span className="text-sm font-bold text-[#F4F5F7] truncate">
                          {cardRow.cardName}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
                        {cfg
                          ? `Fecha dia ${cfg.closingDay} · Vence dia ${cfg.dueDay}`
                          : 'Lançamentos sem cartão específico'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black font-display tabular-nums text-[#F4F5F7]">
                        {formatCurrency(cardRow.totalInvoice)}
                      </div>
                      <div className="text-[10px] text-[#9CA3AF]">fatura do ciclo</div>
                    </div>
                  </div>

                  {/* 3-layer inline strip */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#9CA3AF] tabular-nums border-t border-[#383D47] pt-2">
                    <span>
                      C2 Fixos: <strong className="text-[#7182E3]">{formatCurrency(cardRow.layer2RecurringSubscriptionsTotal)}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      C4 1x: <strong className="text-[#56F09A]">{formatCurrency(cardRow.layer4OneTimeCashVaultTotal)}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      C3 Parcelas: <strong className="text-amber-300">{formatCurrency(cardRow.layer3InstallmentsTotal)}</strong>
                    </span>
                  </div>

                  {/* Physical limit utilization when configured */}
                  {(limitStats || cardRow.physicalLimitAmount) && (
                    <div className="space-y-1 pt-0.5">
                      <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums">
                        <span className={isHighLimit ? 'text-amber-300' : 'text-[#9CA3AF]'}>
                          Limite físico comprometido (total futuro): {limitPct.toFixed(1)}%
                        </span>
                        <span className="text-[#9CA3AF]">
                          {formatCurrency(limitStats?.committedAmount ?? cardRow.totalInvoice)} /{' '}
                          {formatCurrency(limitStats?.limitAmount ?? cardRow.physicalLimitAmount ?? 0)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#26292E] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isHighLimit ? 'bg-amber-400' : 'bg-[#7182E3]'
                          }`}
                          style={{ width: `${Math.min(100, Math.round(limitPct))}%` }}
                        />
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
