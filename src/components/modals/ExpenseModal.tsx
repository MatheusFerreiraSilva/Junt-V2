import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CreditCard,
  Home,
  Lock,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import {
  CategoryKey,
  ExpenseItem,
  TransactionBucket,
  V23CascadeDestination,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { mapBucketToCategory, mapCategoryToBucket, TRANSACTION_BUCKET_META } from '../../utils/v23Helpers';

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCategory?: CategoryKey;
  defaultDate?: string;
  expenseToEdit?: ExpenseItem | null;
  defaultDivided?: boolean;
}

const BUCKET_ORDER: TransactionBucket[] = [
  'housing',
  'fixed_essential',
  'fixed_cancelable',
  'groceries',
  'routine',
  'buffer',
];

const QUICK_AMOUNTS = [20, 50, 100, 250];

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  onClose,
  defaultCategory,
  defaultDate,
  expenseToEdit,
  defaultDivided,
}) => {
  const {
    state,
    currentUser,
    householdConfig,
    addCascadeTransaction,
    editExpense,
    simulateInstallment,
  } = useFinance();

  const dialogRef = useDialogFocus(isOpen, onClose);
  const draftKey = `expense_modal_draft_${currentUser?.uid || 'guest'}`;

  const defaultToday = useMemo(
    () => defaultDate || new Date().toISOString().slice(0, 10),
    [defaultDate]
  );

  const initialBucket = useMemo<TransactionBucket>(
    () =>
      defaultCategory
        ? mapCategoryToBucket(defaultCategory)
        : 'routine',
    [defaultCategory]
  );

  const [amountInput, setAmountInput] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultToday);
  const [destination, setDestination] = useState<V23CascadeDestination>(
    defaultDivided ? 'shared_allowance' : 'house_routine'
  );
  const [bucket, setBucket] = useState<TransactionBucket>(initialBucket);
  const [sharedCategory, setSharedCategory] = useState('lazer_casal');
  const [isInstallment, setIsInstallment] = useState(false);
  const [installmentsCount, setInstallmentsCount] = useState(3);
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'credit'>('pix');
  const [selectedCardId, setSelectedCardId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const creditCards = householdConfig.creditCards || [];

  // Hydrate draft or expenseToEdit when opened
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);

    if (expenseToEdit) {
      setAmountInput(String(expenseToEdit.amount || ''));
      setTitle(expenseToEdit.description || '');
      setDate(expenseToEdit.date || defaultToday);
      setDestination(
        expenseToEdit.fundingSource === 'personal_allowance'
          ? 'shared_allowance'
          : 'house_routine'
      );
      setBucket(
        mapCategoryToBucket(
          expenseToEdit.category,
          expenseToEdit.nature,
          expenseToEdit.priority
        )
      );
      setIsInstallment(false);
      return;
    }

    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setAmountInput(typeof parsed.amount === 'string' ? parsed.amount : '');
          setTitle(typeof parsed.description === 'string' ? parsed.description : '');
          setDate(typeof parsed.date === 'string' && parsed.date ? parsed.date : defaultToday);
          if (
            parsed.destination === 'house_routine' ||
            parsed.destination === 'solo_allowance' ||
            parsed.destination === 'shared_allowance' ||
            parsed.destination === 'internal'
          ) {
            setDestination(parsed.destination);
          } else {
            setDestination(defaultDivided ? 'shared_allowance' : 'house_routine');
          }
          if (parsed.bucket && parsed.bucket in TRANSACTION_BUCKET_META) {
            setBucket(parsed.bucket);
          } else {
            setBucket(initialBucket);
          }
          setIsInstallment(Boolean(parsed.isInstallment));
          setInstallmentsCount(
            typeof parsed.installmentsCount === 'number' && parsed.installmentsCount >= 2
              ? parsed.installmentsCount
              : 3
          );
          setPaymentMethod(parsed.paymentMethod === 'credit' ? 'credit' : 'pix');
          setSelectedCardId(
            typeof parsed.selectedCardId === 'string' && parsed.selectedCardId
              ? parsed.selectedCardId
              : householdConfig.creditCards?.[0]?.id || ''
          );
          return;
        }
      }
    } catch {
      // ignore invalid draft
    }

    setAmountInput('');
    setTitle('');
    setDate(defaultToday);
    setDestination(defaultDivided ? 'shared_allowance' : 'house_routine');
    setBucket(initialBucket);
    setIsInstallment(false);
    setInstallmentsCount(3);
    setPaymentMethod('pix');
    setSelectedCardId(householdConfig.creditCards?.[0]?.id || '');
  }, [isOpen, expenseToEdit, draftKey, defaultToday, defaultDivided, initialBucket, householdConfig.creditCards]);

  // Persist draft live for new entries
  useEffect(() => {
    if (!isOpen || expenseToEdit) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          amount: amountInput,
          description: title,
          date,
          destination,
          bucket,
          isInstallment,
          installmentsCount,
          paymentMethod,
          selectedCardId,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [
    isOpen,
    expenseToEdit,
    draftKey,
    amountInput,
    title,
    date,
    destination,
    bucket,
    isInstallment,
    installmentsCount,
    paymentMethod,
    selectedCardId,
  ]);

  const parsedAmount = useMemo(() => {
    const cleaned = amountInput.replace(',', '.').trim();
    const num = parseFloat(cleaned);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }, [amountInput]);

  const supportsInstallment =
    !expenseToEdit && (destination === 'house_routine' || destination === 'solo_allowance');

  const installmentPreview = useMemo(() => {
    if (!supportsInstallment || !isInstallment || parsedAmount <= 0) return null;
    return simulateInstallment({
      purchaseAmount: parsedAmount,
      installmentsCount,
      scope: destination === 'solo_allowance' ? 'solo_allowance' : 'house',
    });
  }, [supportsInstallment, isInstallment, parsedAmount, installmentsCount, destination, simulateInstallment]);

  const isBlockedByInstallmentRule = installmentPreview?.verdict === 'blocked';

  if (!isOpen) return null;

  const handleQuickAdd = (delta: number) => {
    const next = parsedAmount + delta;
    setAmountInput(next.toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (parsedAmount <= 0) {
      setErrorMsg('Informe um valor maior que zero.');
      return;
    }

    if (isBlockedByInstallmentRule && installmentPreview) {
      setErrorMsg(installmentPreview.reason);
      return;
    }

    setSubmitting(true);
    try {
      if (expenseToEdit && editExpense) {
        editExpense(expenseToEdit.id, {
          description: title.trim() || expenseToEdit.description || 'Lançamento',
          amount: parsedAmount,
          date,
          category: mapBucketToCategory(bucket),
          nature:
            bucket === 'fixed_essential' || bucket === 'fixed_cancelable' ? 'fixa' : 'variavel',
          priority: bucket === 'fixed_cancelable' ? 'dispensavel' : 'essencial',
          fundingSource:
            destination === 'shared_allowance' ? 'personal_allowance' : 'month_budget',
          isExcludedFromMonthlyBudget: destination === 'shared_allowance',
        });
      } else {
        await addCascadeTransaction({
          destination,
          title:
            title.trim() ||
            (destination === 'house_routine'
              ? TRANSACTION_BUCKET_META[bucket].label
              : destination === 'solo_allowance'
              ? 'Gasto pessoal'
              : destination === 'shared_allowance'
              ? 'Programa a dois'
              : 'Movimentação interna'),
          amount: parsedAmount,
          date: date || `${state.currentMonth}-01`,
          bucket: destination === 'house_routine' ? bucket : undefined,
          sharedCategory: destination === 'shared_allowance' ? sharedCategory : undefined,
          installmentsCount: supportsInstallment && isInstallment ? installmentsCount : 1,
          ...(destination === 'house_routine' && !isInstallment
            ? {
                paymentMethod,
                ...(paymentMethod === 'credit' && (selectedCardId || creditCards[0]?.id)
                  ? { cardId: selectedCardId || creditCards[0]?.id }
                  : {}),
              }
            : destination === 'house_routine' && isInstallment && (selectedCardId || creditCards[0]?.id)
            ? { cardId: selectedCardId || creditCards[0]?.id }
            : {}),
        });
      }

      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível salvar este lançamento.');
    } finally {
      setSubmitting(false);
    }
  };

  const destinations: Array<{
    id: V23CascadeDestination;
    label: string;
    sub: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'house_routine',
      label: 'Casa & Rotina',
      sub: 'Caixa Único',
      icon: <Home className="w-4 h-4" />,
    },
    {
      id: 'solo_allowance',
      label: 'Mesada — Só Minha',
      sub: 'Privado',
      icon: <Lock className="w-4 h-4" />,
    },
    {
      id: 'shared_allowance',
      label: 'Mesada — Dos Dois',
      sub: '50/50',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'internal',
      label: 'Interno',
      sub: 'Sem cascata',
      icon: <ArrowLeftRight className="w-4 h-4" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E2024]/80 backdrop-blur-sm p-0 sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-modal-title"
        className="w-full sm:max-w-xl bg-[#26292E] rounded-t-3xl sm:rounded-3xl border border-[#383D47] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col text-[#F4F5F7]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#383D47] flex items-center justify-between bg-[#1E2024] shrink-0">
          <div>
            <h2
              id="expense-modal-title"
              className="text-base sm:text-lg font-bold text-[#F4F5F7]"
            >
              {expenseToEdit ? 'Editar Lançamento' : 'Lançamento Rápido'}
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Escolha o destino direto na cascata — sem rateio por despesa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de lançamento"
            className="w-11 h-11 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#383D47] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-5 overflow-y-auto">
          {/* 1. Valor + Quick Chips */}
          <div className="space-y-2.5">
            <label
              htmlFor="expense-amount-input"
              className="block text-xs font-semibold text-[#9CA3AF]"
            >
              Valor (R$)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-[#6B7280]">
                R$
              </span>
              <input
                id="expense-amount-input"
                type="number"
                step="0.01"
                min="0"
                autoFocus
                placeholder="0,00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full min-h-[56px] pl-12 pr-4 rounded-2xl border border-[#383D47] bg-[#2F333A] text-2xl font-extrabold text-[#F4F5F7] placeholder:text-[#6B7280] tabular-nums focus:border-[var(--accent-primary)] outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAdd(val)}
                  className="min-h-[36px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-xs font-semibold text-[#F4F5F7] tabular-nums transition-colors cursor-pointer"
                >
                  +R$ {val}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Título & Data */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="expense-title-input"
                className="block text-xs font-semibold text-[#9CA3AF] mb-1"
              >
                Descrição
              </label>
              <input
                id="expense-title-input"
                type="text"
                placeholder="Ex: Mercado, Jantar, Spotify..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#383D47] bg-[#2F333A] text-sm text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <div>
              <label
                htmlFor="expense-date-input"
                className="block text-xs font-semibold text-[#9CA3AF] mb-1"
              >
                Data
              </label>
              <input
                id="expense-date-input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#383D47] bg-[#2F333A] text-sm text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          {/* 3. Seletor Segmentado dos 4 Destinos */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#9CA3AF]">
              Destino do Lançamento
            </span>
            <div className="grid grid-cols-2 gap-2">
              {destinations.map((dest) => {
                const active = destination === dest.id;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDestination(dest.id)}
                    className={`min-h-[52px] p-3 rounded-2xl border text-left transition-colors flex items-center gap-2.5 cursor-pointer ${
                      active
                        ? dest.id === 'solo_allowance'
                          ? 'bg-[var(--accent-secondary)] text-[#F4F5F7] border-[var(--accent-secondary)]'
                          : dest.id === 'shared_allowance'
                          ? 'bg-rose-600 text-white border-rose-500'
                          : 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#2F333A] border-[#383D47] text-[#F4F5F7] hover:border-[#4A515E]'
                    }`}
                  >
                    <span className="shrink-0">{dest.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold truncate">{dest.label}</span>
                      <span
                        className={`block text-[11px] ${
                          active ? 'opacity-85' : 'text-[#9CA3AF]'
                        }`}
                      >
                        {dest.sub}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contextual panel per destination */}
          {destination === 'house_routine' && (
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#9CA3AF]">
                Sub-envelope da Estrutura (60%)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {BUCKET_ORDER.map((bKey) => {
                  const meta = TRANSACTION_BUCKET_META[bKey];
                  const active = bucket === bKey;
                  return (
                    <button
                      key={bKey}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setBucket(bKey)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-secondary)] text-[#F4F5F7] border-[var(--accent-secondary)] font-bold'
                          : 'bg-[#2F333A] border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] hover:border-[#4A515E] font-medium'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#9CA3AF]">
                {TRANSACTION_BUCKET_META[bucket].description}
              </p>

              {!expenseToEdit && !isInstallment && (
                <div className="pt-2 border-t border-[#383D47] space-y-2">
                  <span className="block text-xs font-semibold text-[#9CA3AF]">
                    Forma de Pagamento
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={paymentMethod === 'pix'}
                      onClick={() => setPaymentMethod('pix')}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        paymentMethod === 'pix'
                          ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                          : 'bg-[#2F333A] border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]'
                      }`}
                    >
                      Pix / Débito
                    </button>
                    <button
                      type="button"
                      aria-pressed={paymentMethod === 'credit'}
                      onClick={() => setPaymentMethod('credit')}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        paymentMethod === 'credit'
                          ? 'bg-[var(--accent-secondary)] text-[#F4F5F7] border-[var(--accent-secondary)]'
                          : 'bg-[#2F333A] border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]'
                      }`}
                    >
                      Crédito 1x (Reserva Fatura)
                    </button>
                  </div>

                  {paymentMethod === 'credit' && (
                    <div className="space-y-1.5">
                      {creditCards.length > 0 && (
                        <div>
                          <label
                            htmlFor="expense-card-select"
                            className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
                          >
                            Cartão da Reserva
                          </label>
                          <select
                            id="expense-card-select"
                            value={selectedCardId || creditCards[0]?.id || ''}
                            onChange={(e) => setSelectedCardId(e.target.value)}
                            className="w-full min-h-[40px] px-3 rounded-xl border border-[#383D47] bg-[#2F333A] text-xs font-medium text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
                          >
                            {creditCards.map((card) => (
                              <option key={card.id} value={card.id}>
                                {card.name}
                                {card.last4 ? ` •••• ${card.last4}` : ''} (fecha dia {card.closingDay}, vence dia {card.dueDay})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <p className="text-[11px] text-[#9CA3AF]">
                        Carimba automaticamente o valor no Cofre da Fatura até o fechamento/pagamento sem duplicar no orçamento.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {destination === 'solo_allowance' && (
            <div className="rounded-2xl p-3.5 bg-[var(--accent-secondary)]/10 border border-[var(--accent-secondary)]/30 text-[#F4F5F7] flex items-start gap-2.5 text-xs">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent-secondary)]" />
              <div>
                <p className="font-bold">
                  Visível só para você — gravado na sua carteira privada
                </p>
                <p className="mt-0.5 text-[#9CA3AF]">
                  Nunca entra no documento compartilhado do casal nem aparece para o parceiro.
                </p>
              </div>
            </div>
          )}

          {destination === 'shared_allowance' && (
            <div className="rounded-2xl p-3.5 bg-rose-500/10 border border-rose-500/30 text-[#F4F5F7] space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <Users className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <div>
                  <p className="font-bold">
                    Divide 50/50 entre as duas mesadas sem expor saldos
                  </p>
                  {parsedAmount > 0 && (
                    <p className="mt-0.5 font-semibold text-rose-300 tabular-nums">
                      Sua parte: {formatCurrency(parsedAmount / 2)} · Parte do par:{' '}
                      {formatCurrency(parsedAmount / 2)}
                    </p>
                  )}
                </div>
              </div>
              <div>
                <label
                  htmlFor="shared-category-select"
                  className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
                >
                  Categoria do programa a dois
                </label>
                <select
                  id="shared-category-select"
                  value={sharedCategory}
                  onChange={(e) => setSharedCategory(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#383D47] bg-[#2F333A] text-xs font-medium text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  <option value="lazer_casal">Lazer & Date Night</option>
                  <option value="jantar_fora">Jantares & Cafés</option>
                  <option value="viagem">Passeios & Viagens</option>
                  <option value="presentes">Presentes & Mimos</option>
                </select>
              </div>
            </div>
          )}

          {destination === 'internal' && (
            <div className="rounded-2xl p-3.5 bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] text-xs flex items-start gap-2.5">
              <ArrowLeftRight className="w-4 h-4 shrink-0 mt-0.5 text-[#F4F5F7]" />
              <p>
                Movimentação interna entre contas próprias (Pix de mesma titularidade ou pagamento
                de fatura). Sem impacto na cascata mensal.
              </p>
            </div>
          )}

          {/* 4. Toggle compacto Compra Parcelada */}
          {supportsInstallment && (
            <div className="rounded-2xl border border-[#383D47] bg-[#2F333A] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <div>
                    <p className="text-xs font-bold text-[#F4F5F7]">
                      Compra Parcelada
                    </p>
                    <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                      {destination === 'solo_allowance'
                        ? `Limite pessoal: até ${formatCurrency(householdConfig.allowanceFloor * 0.5)}/mês`
                        : 'Avalia teto fixo de 20% da Renda Base Conservadora'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isInstallment}
                  onClick={() => setIsInstallment((prev) => !prev)}
                  className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    isInstallment
                      ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                      : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                  }`}
                >
                  {isInstallment ? 'Parcelado' : 'À vista'}
                </button>
              </div>

              {isInstallment && (
                <div className="space-y-2.5 pt-2 border-t border-[#383D47]">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="expense-installments-select"
                      className="text-xs font-semibold text-[#9CA3AF]"
                    >
                      Número de parcelas
                    </label>
                    <select
                      id="expense-installments-select"
                      value={installmentsCount}
                      onChange={(e) => setInstallmentsCount(Number(e.target.value))}
                      className="min-h-[40px] px-3 rounded-xl border border-[#383D47] bg-[#26292E] text-xs font-bold text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                    >
                      {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                        <option key={n} value={n}>
                          {n}x
                        </option>
                      ))}
                    </select>
                  </div>

                  {destination === 'house_routine' && creditCards.length > 0 && (
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="expense-installment-card-select"
                        className="text-xs font-semibold text-[#9CA3AF]"
                      >
                        Cartão
                      </label>
                      <select
                        id="expense-installment-card-select"
                        value={selectedCardId || creditCards[0]?.id || ''}
                        onChange={(e) => setSelectedCardId(e.target.value)}
                        className="max-w-[65%] min-h-[40px] px-3 rounded-xl border border-[#383D47] bg-[#26292E] text-xs font-medium text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
                      >
                        {creditCards.map((card) => (
                          <option key={card.id} value={card.id}>
                            {card.name}
                            {card.last4 ? ` •••• ${card.last4}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {installmentPreview && (
                    <div
                      role="status"
                      className={`rounded-xl p-3 text-xs border ${
                        installmentPreview.verdict === 'blocked'
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                          : installmentPreview.verdict === 'caution'
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                          : 'bg-[var(--accent-primary)]/10 border-[var(--accent-primary)]/30 text-[var(--accent-primary)]'
                      }`}
                    >
                      <p className="font-bold tabular-nums flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        {installmentsCount}x de {formatCurrency(installmentPreview.monthlyInstallment)}
                      </p>
                      <p className="mt-0.5 text-[#F4F5F7]/90">{installmentPreview.reason}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl p-3 bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Footer CTA */}
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-xl border border-[#383D47] bg-[#2F333A] hover:bg-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || isBlockedByInstallmentRule}
              className="flex-1 min-h-[48px] rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {submitting
                ? 'Salvando...'
                : expenseToEdit
                ? 'Salvar Alterações'
                : 'Registrar Lançamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
