import React, { useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, ShieldCheck, ChevronDown, ChevronUp } from 'lucide-react';
import type {
  BillReserveVaultEntry,
  CreditCardConfig,
  ExpenseItem,
  ViewLens,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { roundMoney } from '../../domain/waterfallEngine';

interface BillReserveVaultCardProps {
  billReserveVault: BillReserveVaultEntry[];
  billReserveVaultBalance: number;
  creditCards?: CreditCardConfig[];
  expenses?: ExpenseItem[];
  viewLens?: ViewLens;
  myPartnerRole?: 'partner1' | 'partner2';
  myUid?: string;
  onSettleEntry: (entryId: string) => Promise<void>;
  onSettleGroup: (cardId: string, dueDate: string) => Promise<void>;
}

interface BillReserveGroup {
  key: string;
  cardId: string;
  cardName: string;
  dueDate: string;
  closingMonth: string;
  entries: Array<BillReserveVaultEntry & { scopedAmount: number }>;
  totalReserved: number;
}

function resolveIndividualShareRatio(
  entry: BillReserveVaultEntry,
  expenses: ExpenseItem[],
  myPartnerRole: 'partner1' | 'partner2',
  myUid?: string
): number {
  const linked = expenses.find(
    (e) =>
      (entry.expenseId && e.id === entry.expenseId) ||
      (entry.id && e.billReserveId === entry.id)
  );
  if (linked) {
    if (linked.splitRatio) {
      const p1 = Number(linked.splitRatio.partner1Pct) || 0;
      const p2 = Number(linked.splitRatio.partner2Pct) || 0;
      const total = p1 + p2;
      if (total > 0) {
        return myPartnerRole === 'partner1' ? p1 / total : p2 / total;
      }
    }
    if (linked.paidBy === 'both') return 0.5;
    if (linked.paidBy === myPartnerRole) return 1;
    if (linked.paidBy === 'partner1' || linked.paidBy === 'partner2') return 0;
  }
  if (entry.paidByUid) {
    if (myUid && entry.paidByUid === myUid) return 1;
    return 0;
  }
  return 0.5;
}

function formatDueDatePt(isoDate: string): string {
  const clean = (isoDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean || '—';
  const [y, m, d] = clean.split('-');
  return `${d}/${m}/${y}`;
}

export const BillReserveVaultCard: React.FC<BillReserveVaultCardProps> = ({
  billReserveVault = [],
  billReserveVaultBalance = 0,
  creditCards = [],
  expenses = [],
  viewLens = 'couple',
  myPartnerRole = 'partner1',
  myUid,
  onSettleEntry,
  onSettleGroup,
}) => {
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const cardNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of creditCards) {
      if (c?.id && c.name) map.set(c.id, c.name);
    }
    return map;
  }, [creditCards]);

  const { groups, scopedTotal, settledCount, settledTotal } = useMemo(() => {
    const reserved = billReserveVault.filter(
      (e) => e && e.status === 'reserved' && Number.isFinite(e.amount) && e.amount > 0
    );
    const settled = billReserveVault.filter(
      (e) => e && e.status === 'settled' && Number.isFinite(e.amount) && e.amount > 0
    );

    const groupMap = new Map<string, BillReserveGroup>();
    let total = 0;

    for (const entry of reserved) {
      const share =
        viewLens === 'individual'
          ? resolveIndividualShareRatio(entry, expenses, myPartnerRole, myUid)
          : 1;
      const scopedAmount = roundMoney(entry.amount * share);
      if (scopedAmount <= 0) continue;

      total = roundMoney(total + scopedAmount);
      const dueDate = (entry.dueDate || '').slice(0, 10);
      const rawCardId = (entry.cardId || '').trim();
      const cardId =
        !rawCardId || rawCardId === 'sem_cartao' || rawCardId === 'default_card'
          ? 'default_card'
          : rawCardId;
      const key = `${cardId}::${dueDate}`;
      const existing = groupMap.get(key);
      const cardName =
        cardNameMap.get(cardId) ||
        (cardId === 'default_card' ? 'Cartão Geral' : cardId);

      if (existing) {
        existing.entries.push({ ...entry, scopedAmount });
        existing.totalReserved = roundMoney(existing.totalReserved + scopedAmount);
      } else {
        groupMap.set(key, {
          key,
          cardId,
          cardName,
          dueDate,
          closingMonth: entry.closingMonth,
          entries: [{ ...entry, scopedAmount }],
          totalReserved: scopedAmount,
        });
      }
    }

    const sortedGroups = Array.from(groupMap.values()).sort((a, b) =>
      a.dueDate.localeCompare(b.dueDate)
    );

    const settledSum = settled.reduce((s, e) => {
      const share =
        viewLens === 'individual'
          ? resolveIndividualShareRatio(e, expenses, myPartnerRole, myUid)
          : 1;
      return roundMoney(s + e.amount * share);
    }, 0);

    return {
      groups: sortedGroups,
      scopedTotal: viewLens === 'couple' ? roundMoney(billReserveVaultBalance) : total,
      settledCount: settled.length,
      settledTotal: settledSum,
    };
  }, [
    billReserveVault,
    billReserveVaultBalance,
    cardNameMap,
    expenses,
    myPartnerRole,
    myUid,
    viewLens,
  ]);

  const handleConfirmGroupSettle = async (group: BillReserveGroup) => {
    setBusyKey(group.key);
    setErrorMsg('');
    try {
      await onSettleGroup(group.cardId, group.dueDate);
      setConfirmingKey(null);
      setFeedbackMsg(
        `Fatura ${group.cardName} (${formatDueDatePt(group.dueDate)}) de ${formatCurrency(
          group.totalReserved
        )} quitada sem dupla contagem.`
      );
      setTimeout(() => setFeedbackMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível quitar a fatura.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmEntrySettle = async (entry: BillReserveVaultEntry & { scopedAmount: number }) => {
    if (!entry.id) return;
    setBusyKey(entry.id);
    setErrorMsg('');
    try {
      await onSettleEntry(entry.id);
      setFeedbackMsg(
        `Compra "${entry.title}" (${formatCurrency(entry.scopedAmount)}) marcada como quitada.`
      );
      setTimeout(() => setFeedbackMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível quitar este item.');
    } finally {
      setBusyKey(null);
    }
  };

  if (groups.length === 0 && scopedTotal <= 0) {
    return (
      <section
        aria-label="Cofre de Fatura"
        data-testid="bill-reserve-vault-card"
        className="rounded-3xl bg-[#26292E] border border-[#383D47] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#56F09A]/10 border border-[#56F09A]/30 text-[#56F09A] flex items-center justify-center shrink-0">
            <CreditCard className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#F4F5F7]">
              Cofre de Fatura (Crédito 1x)
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              {settledCount > 0
                ? `${settledCount} compra(s) quitada(s) (${formatCurrency(settledTotal)}) · nenhuma fatura 1x pendente.`
                : 'Compras no Crédito 1x travam o caixa aqui automaticamente até a quitação da fatura.'}
            </p>
          </div>
        </div>
        <span className="text-sm font-extrabold text-[#56F09A] tabular-nums">
          {formatCurrency(0)}
        </span>
      </section>
    );
  }

  return (
    <section
      aria-label="Cofre de Fatura"
      data-testid="bill-reserve-vault-card"
      className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#7182E3]/15 border border-[#7182E3]/35 text-[#7182E3] flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#F4F5F7]">
              Cofre de Fatura (Crédito 1x)
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              {viewLens === 'individual'
                ? 'Sua fração travada para cobrir compras Crédito 1x até o vencimento'
                : 'Blindado — dinheiro carimbado e já deduzido do Livre na Conta Agora'}
            </p>
          </div>
        </div>

        <div className="sm:text-right tabular-nums">
          <span className="block text-[11px] text-[#9CA3AF]">Saldo Travado para Fatura</span>
          <strong
            data-testid="bill-reserve-vault-total"
            className="text-xl sm:text-2xl font-extrabold text-[#7182E3]"
          >
            {formatCurrency(scopedTotal)}
          </strong>
        </div>
      </div>

      {feedbackMsg && (
        <div
          role="status"
          className="rounded-2xl bg-[#56F09A]/10 border border-[#56F09A]/30 px-4 py-2.5 text-xs text-[#56F09A] font-medium flex items-center gap-2"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="text-xs text-rose-300 font-medium">
          {errorMsg}
        </p>
      )}

      <div className="space-y-3">
        {groups.map((group) => {
          const isConfirming = confirmingKey === group.key;
          const isExpanded = expandedGroupKey === group.key;
          const isBusy = busyKey === group.key;

          return (
            <div
              key={group.key}
              data-testid={`bill-reserve-group-${group.cardId}-${group.dueDate}`}
              className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#F4F5F7]">{group.cardName}</span>
                    <span className="text-xs text-[#9CA3AF] tabular-nums">
                      · Vence em {formatDueDatePt(group.dueDate)}
                    </span>
                  </div>
                  <p className="text-xs text-[#9CA3AF] tabular-nums">
                    {group.entries.length === 1
                      ? `1 compra reservada (${group.entries[0].title})`
                      : `${group.entries.length} compras reservadas nesta fatura`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <strong className="text-base font-extrabold text-[#F4F5F7] tabular-nums mr-1">
                    {formatCurrency(group.totalReserved)}
                  </strong>

                  {isConfirming ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConfirmGroupSettle(group)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-105 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Quitando...' : 'Confirmar Quitação'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmingKey(null)}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#9CA3AF] cursor-pointer"
                      >
                        Voltar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingKey(group.key)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-105 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Quitar Fatura</span>
                    </button>
                  )}

                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-label={isExpanded ? 'Ocultar itens da fatura' : 'Ver itens da fatura'}
                    onClick={() => setExpandedGroupKey(isExpanded ? null : group.key)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="pt-2 border-t border-[#383D47] space-y-2">
                  {group.entries.map((entry) => (
                    <div
                      key={entry.id || `${entry.title}-${entry.purchaseDate}`}
                      className="flex items-center justify-between gap-3 text-xs py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#F4F5F7] truncate">{entry.title}</p>
                        <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                          Compra em {formatDueDatePt(entry.purchaseDate)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold text-[#F4F5F7] tabular-nums">
                          {formatCurrency(entry.scopedAmount)}
                        </span>
                        {group.entries.length > 1 && entry.id && (
                          <button
                            type="button"
                            disabled={busyKey === entry.id}
                            onClick={() => void handleConfirmEntrySettle(entry)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#2F333A] border border-[#383D47] hover:border-[#56F09A] text-[11px] font-semibold text-[#F4F5F7] cursor-pointer"
                          >
                            Quitar item
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
