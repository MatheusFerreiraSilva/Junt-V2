import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Info,
  Lock,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { DuplicateReconciliationCard } from '../components/DuplicateReconciliationCard';
import { PartnerMonogram } from '../components/PartnerMonogram';
import { StatementAuditModal } from '../components/modals/StatementAuditModal';
import { TransactionTriageBottomSheet } from '../components/modals/TransactionTriageBottomSheet';
import { useFinance } from '../context/FinanceContext';
import {
  CategoryKey,
  ExpenseItem,
  TransactionBucket,
} from '../types/finance';
import { formatCurrency } from '../utils/formatters';
import {
  buildUnifiedLedger,
  normalizeSearchTerm,
  StatementItem,
} from '../utils/unifiedLedger';
import { monthKeyToCycleId, TRANSACTION_BUCKET_META } from '../utils/v23Helpers';

interface TransactionHistoryScreenProps {
  onOpenExpenseModal: (category?: CategoryKey, date?: string, toEdit?: ExpenseItem | null) => void;
  onOpenTriageModal?: (expense: ExpenseItem) => void;
}

type HistoryOriginTab = 'all' | 'house' | 'shared_allowance' | 'solo_allowance' | 'inflow';

const ALL_BUCKETS: TransactionBucket[] = [
  'housing',
  'fixed_essential',
  'fixed_cancelable',
  'groceries',
  'routine',
  'buffer',
];

interface UnifiedHistoryRow {
  id: string;
  date: string;
  title: string;
  amount: number;
  kind: 'house' | 'shared_allowance' | 'solo_allowance' | 'inflow' | 'internal';
  bucket?: TransactionBucket;
  v23TxId?: string;
  subtitle: string;
  badgeLabel: string;
  actorUid?: string;
  actorName?: string;
  actorRole?: 'primary' | 'partner';
  rawStatementItem?: StatementItem;
}

export const TransactionHistoryScreen: React.FC<TransactionHistoryScreenProps> = ({
  onOpenExpenseModal,
}) => {
  const {
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    viewLens = 'couple',
    setViewLens,
    setCurrentMonth,
    v23Transactions,
    v23SharedAllowanceExpenses,
    myAllowanceExpenses,
    reclassifyTransactionBucket,
    deleteV23Transaction,
    deleteExpense,
    deleteIncome,
    reverseFinancialOperation,
    detectedDuplicates,
  } = useFinance();

  const [triageExpense, setTriageExpense] = useState<ExpenseItem | null>(null);
  const [inspectAuditItem, setInspectAuditItem] = useState<StatementItem | null>(null);
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [originTab, setOriginTab] = useState<HistoryOriginTab>('all');
  const [selectedBucket, setSelectedBucket] = useState<TransactionBucket | 'all'>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(state.currentMonth || 'all');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>(
    'date-desc'
  );

  useEffect(() => {
    if (state.currentMonth) {
      setSelectedMonth(state.currentMonth);
    }
  }, [state.currentMonth]);

  const myUid = currentUser?.uid || 'local-user';
  const myActorRole: 'primary' | 'partner' =
    (coupleAccount?.partner2Uid && coupleAccount.partner2Uid === myUid) ||
    (householdConfig.memberUids.length >= 2 && householdConfig.memberUids[1] === myUid)
      ? 'partner'
      : 'primary';

  // Merge v2.3 streams + non-duplicated legacy inflows/expenses (excluding partner private data)
  const rows = useMemo<UnifiedHistoryRow[]>(() => {
    const out: UnifiedHistoryRow[] = [];
    const seenHashes = new Set<string>();
    const p1Uid = coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid;
    const p2Uid =
      coupleAccount?.partner2Uid ||
      householdConfig.memberUids.find((id) => id && id !== p1Uid);
    const p1Name = state.profile.partner1Name || coupleAccount?.partner1Name || 'Pessoa 1';
    const p2Name =
      state.profile.partner2Name && state.profile.partner2Name !== 'Aguardando Par...'
        ? state.profile.partner2Name
        : coupleAccount?.partner2Name && coupleAccount.partner2Name !== 'Aguardando Par...'
        ? coupleAccount.partner2Name
        : 'Pessoa 2';

    const resolveActor = (
      actorUid?: string
    ): { actorUid: string; actorName: string; actorRole: 'primary' | 'partner' } | undefined => {
      if (!actorUid) return undefined;
      if (p1Uid && actorUid === p1Uid) return { actorUid, actorName: p1Name, actorRole: 'primary' };
      if (p2Uid && actorUid === p2Uid) return { actorUid, actorName: p2Name, actorRole: 'partner' };
      if (currentUser?.uid && actorUid === currentUser.uid) {
        return {
          actorUid,
          actorName: currentUser.displayName || p1Name,
          actorRole: 'primary',
        };
      }
      return { actorUid, actorName: p1Name, actorRole: 'primary' };
    };

    // 1. Casa & Rotina (v2.3)
    for (const tx of v23Transactions) {
      if (tx.importHash) seenHashes.add(tx.importHash);
      const actor = resolveActor(tx.paidByUid);
      out.push({
        id: `v23-tx-${tx.id}`,
        v23TxId: tx.id,
        date: tx.date,
        title: tx.title,
        amount: tx.amount,
        kind: 'house',
        bucket: tx.bucket,
        subtitle: TRANSACTION_BUCKET_META[tx.bucket]?.label || tx.bucket,
        badgeLabel: 'Casa & Rotina',
        ...actor,
      });
    }

    // 2. Mesada — Dos Dois (50/50)
    for (const shared of v23SharedAllowanceExpenses) {
      if (shared.importHash) seenHashes.add(shared.importHash);
      const actor = resolveActor(shared.paidByUid);
      out.push({
        id: `v23-shared-${shared.id}`,
        date: shared.date,
        title: shared.title,
        amount: shared.totalAmount,
        kind: 'shared_allowance',
        subtitle: `Mesada 50/50 · ${formatCurrency(shared.splitPerPartner)} cada`,
        badgeLabel: 'Dos Dois',
        ...actor,
      });
    }

    // 3. Mesada — Só Minha (estritamente privada do usuário autenticado)
    for (const solo of myAllowanceExpenses) {
      if (solo.importHash) seenHashes.add(solo.importHash);
      const actor = resolveActor(currentUser?.uid) || {
        actorName: p1Name,
        actorRole: 'primary' as const,
      };
      out.push({
        id: `v23-solo-${solo.id}`,
        date: solo.date,
        title: solo.title,
        amount: solo.amount,
        kind: 'solo_allowance',
        subtitle: solo.installmentInfo
          ? `Parcela ${solo.installmentInfo.currentInstallment}/${solo.installmentInfo.totalInstallments} da sua mesada`
          : 'Gasto livre privado da sua mesada',
        badgeLabel: 'Só Minha',
        ...actor,
      });
    }

    // 4. Legacy ledger entries (avoiding duplicates already in v2.3 collections)
    const legacyStream = buildUnifiedLedger(state, 'couple');
    for (const item of legacyStream) {
      const opHash = item.operationId?.startsWith('csv-hash:')
        ? item.operationId.slice('csv-hash:'.length)
        : item.operationId?.startsWith('v23:')
        ? item.operationId.slice('v23:'.length)
        : null;
      if (opHash && seenHashes.has(opHash)) continue;
      if (item.rawExpense?.fundingSource === 'personal_allowance') continue;

      const legacyActor =
        item.paidBy === 'partner1'
          ? { actorName: p1Name, actorRole: 'primary' as const }
          : item.paidBy === 'partner2'
          ? { actorName: p2Name, actorRole: 'partner' as const }
          : undefined;

      if (item.direction === 'inflow') {
        out.push({
          id: `legacy-${item.id}`,
          date: item.date,
          title: item.title,
          amount: item.amount,
          kind: 'inflow',
          subtitle: item.categoryName,
          badgeLabel: 'Entrada',
          rawStatementItem: item,
          ...legacyActor,
        });
      } else if (item.direction === 'internal') {
        out.push({
          id: `legacy-${item.id}`,
          date: item.date,
          title: item.title,
          amount: item.amount,
          kind: 'internal',
          subtitle: 'Transferência interna (impacto zero)',
          badgeLabel: 'Interno',
          rawStatementItem: item,
          ...legacyActor,
        });
      } else {
        out.push({
          id: `legacy-${item.id}`,
          date: item.date,
          title: item.title,
          amount: item.amount,
          kind: 'house',
          bucket: 'routine',
          subtitle: item.categoryName,
          badgeLabel: 'Casa & Rotina',
          rawStatementItem: item,
          ...legacyActor,
        });
      }
    }

    return out;
  }, [
    v23Transactions,
    v23SharedAllowanceExpenses,
    myAllowanceExpenses,
    state,
    coupleAccount?.partner1Uid,
    coupleAccount?.partner2Uid,
    coupleAccount?.partner1Name,
    coupleAccount?.partner2Name,
    householdConfig.memberUids,
    currentUser?.uid,
    currentUser?.displayName,
  ]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    if (state.currentMonth) set.add(state.currentMonth);
    rows.forEach((r) => {
      if (r.date && r.date.length >= 7) set.add(r.date.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [rows, state.currentMonth]);

  const filteredRows = useMemo(() => {
    const { text: termText, numVal: termNumVal } = normalizeSearchTerm(searchTerm);

    return rows
      .filter((row) => {
        if (viewLens === 'individual') {
          const matchesMe =
            row.kind === 'solo_allowance' ||
            row.actorUid === myUid ||
            row.actorRole === myActorRole;
          if (!matchesMe) return false;
        }
        if (selectedMonth !== 'all' && !row.date.startsWith(selectedMonth)) return false;
        if (originTab !== 'all' && row.kind !== originTab) return false;
        if (selectedBucket !== 'all') {
          if (row.kind !== 'house' || row.bucket !== selectedBucket) return false;
        }

        if (termText) {
          const titleMatch = row.title.toLowerCase().includes(termText);
          const subMatch = row.subtitle.toLowerCase().includes(termText);
          const amountMatch =
            termNumVal !== undefined
              ? Math.abs(row.amount - termNumVal) < 0.01
              : row.amount.toString().includes(termText);
          if (!titleMatch && !subMatch && !amountMatch) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date-desc') return b.date.localeCompare(a.date);
        if (sortBy === 'date-asc') return a.date.localeCompare(b.date);
        if (sortBy === 'amount-desc') return b.amount - a.amount;
        return a.amount - b.amount;
      });
  }, [rows, viewLens, myUid, myActorRole, selectedMonth, originTab, selectedBucket, searchTerm, sortBy]);

  const totals = useMemo(() => {
    let inflows = 0;
    let houseOutflow = 0;
    let allowanceOutflow = 0;
    let internal = 0;
    for (const r of filteredRows) {
      if (r.kind === 'inflow') inflows += r.amount;
      else if (r.kind === 'house') houseOutflow += r.amount;
      else if (r.kind === 'shared_allowance' || r.kind === 'solo_allowance') {
        allowanceOutflow += r.amount;
      } else if (r.kind === 'internal') {
        internal += r.amount;
      }
    }
    return {
      inflows,
      houseOutflow,
      allowanceOutflow,
      internal,
      net: inflows - houseOutflow,
      count: filteredRows.length,
    };
  }, [filteredRows]);

  const handleBucketChange = async (row: UnifiedHistoryRow, newBucket: TransactionBucket) => {
    if (!row.v23TxId) return;
    setActionError('');
    try {
      await reclassifyTransactionBucket(row.v23TxId, newBucket);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erro ao reclassificar lançamento.');
    }
  };

  const handleDeleteV23Tx = async (row: UnifiedHistoryRow) => {
    if (!row.v23TxId) return;
    setActionError('');
    setDeletingTxId(row.v23TxId);
    try {
      await deleteV23Transaction(row.v23TxId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível excluir este lançamento.');
    } finally {
      setDeletingTxId(null);
    }
  };

  const handleDeleteLegacy = (item: StatementItem) => {
    try {
      setActionError('');
      if (item.entityType === 'expense') deleteExpense(item.entityId);
      else if (item.entityType === 'income') deleteIncome(item.entityId, true);
      else if (item.entityType === 'financial_operation' && item.operationId) {
        reverseFinancialOperation(item.operationId, 'Estorno pelo Extrato');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Não foi possível estornar este registro.');
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#F4F5F7] font-display tracking-tight">
            Extrato por Destino
          </h2>
          <p className="text-xs sm:text-sm text-[#9CA3AF]">
            Casa & Rotina, Programas a Dois e seus gastos privados da Mesada com reclassificação em 1 toque.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenExpenseModal()}
          className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] text-xs font-semibold shrink-0 self-start sm:self-auto cursor-pointer transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Novo Lançamento</span>
        </button>
      </div>

      {viewLens === 'individual' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#26292E] border border-[#383D47] px-4 py-3 text-xs"
        >
          <div className="flex items-center gap-2 text-[#F4F5F7]">
            <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
            <span>Filtro ativo: Meu Espaço (mostrando apenas seus registros)</span>
          </div>
          <button
            type="button"
            onClick={() => setViewLens?.('couple')}
            className="min-h-[36px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] font-semibold text-[#F4F5F7] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Voltar para Nós (Casal)
          </button>
        </div>
      )}

      {detectedDuplicates.length > 0 && <DuplicateReconciliationCard />}

      {actionError && (
        <p
          role="alert"
          className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-xs font-semibold text-rose-300"
        >
          {actionError}
        </p>
      )}

      {/* Summary Bento Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#26292E] p-4 rounded-3xl border border-[#383D47] space-y-1">
          <span className="text-xs font-semibold text-[#9CA3AF] tracking-wider flex items-center justify-between">
            <span>Saldo Caixa Comum</span>
            <span className="text-[10px] tabular-nums">{totals.count} itens</span>
          </span>
          <div
            className={`text-xl font-black tabular-nums font-display ${
              totals.net >= 0
                ? 'text-[var(--accent-primary)]'
                : 'text-rose-400'
            }`}
          >
            {totals.net >= 0 ? '+ ' : ''}
            {formatCurrency(totals.net)}
          </div>
          <p className="text-[11px] text-[#9CA3AF]">Entradas menos Casa & Rotina</p>
        </div>

        <div className="bg-[#26292E] p-4 rounded-3xl border border-[#383D47] space-y-1">
          <span className="text-xs font-semibold text-[var(--accent-primary)] tracking-wider flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" /> Entradas
          </span>
          <div className="text-xl font-black text-[#F4F5F7] tabular-nums font-display">
            {formatCurrency(totals.inflows)}
          </div>
          <p className="text-[11px] text-[#9CA3AF]">Salários e plantões recebidos</p>
        </div>

        <div className="bg-[#26292E] p-4 rounded-3xl border border-[#383D47] space-y-1">
          <span className="text-xs font-semibold text-rose-400 tracking-wider flex items-center gap-1.5">
            <TrendingDown className="w-3.5 h-3.5" /> Casa & Rotina
          </span>
          <div className="text-xl font-black text-[#F4F5F7] tabular-nums font-display">
            {formatCurrency(totals.houseOutflow)}
          </div>
          <p className="text-[11px] text-[#9CA3AF]">Saídas dos 6 envelopes</p>
        </div>

        <div className="bg-[#26292E] p-4 rounded-3xl border border-[#383D47] space-y-1">
          <span className="text-xs font-semibold text-[var(--accent-secondary)] tracking-wider flex items-center gap-1.5">
            <ArrowRightLeft className="w-3.5 h-3.5" /> Mesada (Seus + Dois)
          </span>
          <div className="text-xl font-black text-[#F4F5F7] tabular-nums font-display">
            {formatCurrency(totals.allowanceOutflow)}
          </div>
          <p className="text-[11px] text-[#9CA3AF]">
            Gastos livres e programas a dois
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#26292E] rounded-3xl p-4 sm:p-5 border border-[#383D47] space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por descrição, envelope ou valor..."
              className="w-full pl-10 pr-10 py-2.5 rounded-2xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] placeholder:text-[#6B7280] text-xs focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={selectedMonth}
            onChange={(e) => {
              const next = e.target.value;
              setSelectedMonth(next);
              if (next !== 'all') setCurrentMonth(next);
            }}
            aria-label="Filtrar por ciclo"
            className="px-3 py-2.5 rounded-2xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-xs font-bold"
          >
            <option value="all">Todo o Histórico</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                Ciclo {monthKeyToCycleId(m)} ({m})
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Ordenação"
            className="px-3 py-2.5 rounded-2xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-xs font-bold"
          >
            <option value="date-desc">Mais recentes</option>
            <option value="date-asc">Mais antigos</option>
            <option value="amount-desc">Maior valor</option>
            <option value="amount-asc">Menor valor</option>
          </select>
        </div>

        {/* 4 Destination Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs font-semibold">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'house', label: 'Casa & Rotina' },
              { id: 'shared_allowance', label: 'Mesada — Dos Dois' },
              { id: 'solo_allowance', label: 'Mesada — Só Minha' },
              { id: 'inflow', label: 'Entradas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setOriginTab(tab.id);
                if (tab.id !== 'house' && tab.id !== 'all') setSelectedBucket('all');
              }}
              className={`px-3.5 py-2 rounded-xl whitespace-nowrap transition-colors cursor-pointer ${
                originTab === tab.id
                  ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                  : 'bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 6 Bucket Chips */}
        {(originTab === 'all' || originTab === 'house') && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-[11px] font-semibold pt-2 border-t border-[#383D47]">
            <button
              type="button"
              onClick={() => setSelectedBucket('all')}
              className={`px-2.5 py-1.5 rounded-xl whitespace-nowrap cursor-pointer transition-colors ${
                selectedBucket === 'all'
                  ? 'bg-[var(--accent-secondary)] text-[#F4F5F7]'
                  : 'bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
            >
              Todos os Envelopes
            </button>
            {ALL_BUCKETS.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setSelectedBucket(b)}
                className={`px-2.5 py-1.5 rounded-xl whitespace-nowrap cursor-pointer transition-colors ${
                  selectedBucket === b
                    ? 'bg-[var(--accent-secondary)] text-[#F4F5F7]'
                    : 'bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                {TRANSACTION_BUCKET_META[b].label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Stream List */}
      <div className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#383D47] pb-3">
          <h3 className="font-bold text-[#F4F5F7] text-base font-display tabular-nums">
            Lançamentos ({filteredRows.length})
          </h3>
          <span className="text-xs text-[#9CA3AF]">
            Zero vigilância: gastos privados do parceiro nunca aparecem aqui
          </span>
        </div>

        {filteredRows.length === 0 ? (
          <div className="text-center py-10 space-y-1">
            <p className="text-sm font-bold text-[#F4F5F7]">
              Nenhum lançamento encontrado para esses filtros.
            </p>
            <p className="text-xs text-[#9CA3AF]">
              Ajuste o período, envelope ou busca acima.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#383D47]">
            {filteredRows.map((row) => {
              const isInflow = row.kind === 'inflow';
              const isInternal = row.kind === 'internal';

              return (
                <div
                  key={row.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {row.actorName && (
                        <PartnerMonogram
                          name={row.actorName}
                          role={row.actorRole || 'primary'}
                          size="xs"
                        />
                      )}
                      <span className="font-bold text-[#F4F5F7] text-sm truncate">
                        {row.title}
                      </span>

                      <span
                        className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                          row.kind === 'solo_allowance'
                            ? 'text-[var(--accent-secondary)]'
                            : row.kind === 'shared_allowance'
                            ? 'text-sky-400'
                            : row.kind === 'inflow'
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[#9CA3AF]'
                        }`}
                      >
                        {row.kind === 'solo_allowance' && <Lock className="w-3 h-3" />}
                        {row.kind === 'shared_allowance' && <Users className="w-3 h-3" />}
                        <span>· {row.badgeLabel}</span>
                      </span>
                    </div>

                    <div className="text-xs text-[#9CA3AF] flex items-center gap-2 flex-wrap">
                      <span>{row.subtitle}</span>
                      <span>·</span>
                      <span className="tabular-nums">{row.date.split('-').reverse().join('/')}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {/* 1-Tap Reclassification for v2.3 Casa & Rotina transactions */}
                    {row.v23TxId && row.bucket && (
                      <select
                        aria-label={`Reclassificar envelope de ${row.title}`}
                        value={row.bucket}
                        onChange={(e) =>
                          void handleBucketChange(row, e.target.value as TransactionBucket)
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-[#383D47] bg-[#2F333A] text-[11px] font-bold text-[#F4F5F7] cursor-pointer"
                      >
                        {ALL_BUCKETS.map((b) => (
                          <option key={b} value={b}>
                            {TRANSACTION_BUCKET_META[b].label}
                          </option>
                        ))}
                      </select>
                    )}

                    <div
                      className={`font-black text-sm sm:text-base tabular-nums font-display ${
                        isInflow
                          ? 'text-[var(--accent-primary)]'
                          : isInternal
                          ? 'text-[var(--accent-secondary)]'
                          : 'text-[#F4F5F7]'
                      }`}
                    >
                      {isInflow ? '+ ' : isInternal ? '' : '- '}
                      {formatCurrency(row.amount)}
                    </div>

                    {row.v23TxId && (
                      <button
                        type="button"
                        disabled={deletingTxId === row.v23TxId}
                        onClick={() => void handleDeleteV23Tx(row)}
                        aria-label={`Excluir ${row.title}`}
                        title="Excluir lançamento"
                        className="w-8 h-8 rounded-xl hover:bg-rose-500/15 text-[#9CA3AF] hover:text-rose-400 flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {row.rawStatementItem && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectAuditItem(row.rawStatementItem!)}
                          className="w-8 h-8 rounded-xl hover:bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
                          title="Rastreabilidade"
                        >
                          <Info className="w-4 h-4" />
                        </button>
                        {row.rawStatementItem.status !== 'reverted' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteLegacy(row.rawStatementItem!)}
                            className="w-8 h-8 rounded-xl hover:bg-rose-500/15 text-[#9CA3AF] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                            title="Excluir ou estornar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <StatementAuditModal
        item={inspectAuditItem}
        onClose={() => setInspectAuditItem(null)}
        onEdit={(item) => {
          if (item.entityType === 'expense' && item.rawExpense) {
            setTriageExpense(item.rawExpense);
          }
        }}
        onDelete={handleDeleteLegacy}
      />

      {triageExpense && (
        <TransactionTriageBottomSheet
          isOpen={!!triageExpense}
          expense={triageExpense}
          onClose={() => setTriageExpense(null)}
        />
      )}
    </div>
  );
};
