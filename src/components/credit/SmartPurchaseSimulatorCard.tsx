import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Calculator,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Globe,
  PiggyBank,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  DEFAULT_NET_MONTHLY_CDI,
  DEFAULT_SHIELD_FLOOR_MONTHS,
  EXPENSE_ARCHETYPES_CATALOG,
  evaluateDatedEventGuard,
  evaluateInstallmentCommitment,
  evaluatePixVsInstallmentsArbitrage,
  evaluateTicketToTermLadder,
  getExpenseArchetypeSpec,
  solveCapOverflowPurchase,
} from '../../domain/creditDebitEngine';
import {
  BillReserveVaultEntry,
  CreditCardConfig,
  CreditDebitScope,
  ExpenseArchetype,
  HospitalConfig,
  InstallmentPlan,
  MedicalShift,
  MedicalShiftRecord,
  ProgrammedPurchaseEnvelope,
} from '../../types/finance';
import { formatCurrency, formatMonthYear } from '../../utils/formatters';

interface SmartPurchaseSimulatorCardProps {
  currentMonth: string;
  currentCycleId: string;
  globalScope: CreditDebitScope;
  coupleConservativeBaseMonthly: number;
  individualConservativeBaseMonthly: number;
  partnerId?: string;
  partnerUidMap?: { partner1Uid?: string; partner2Uid?: string };
  activePlans: InstallmentPlan[];
  creditCards: CreditCardConfig[];
  shifts: Array<Partial<MedicalShiftRecord> | Partial<MedicalShift>>;
  hospitals: HospitalConfig[];
  billReserveVault: BillReserveVaultEntry[];
  freeCashInAccountNow: number;
  shieldBalance: number;
  monthlySurvivalBurnRate: number;
  shieldFloorMonths?: number;
  netMonthlyCdi?: number;
  onRegisterPurchase: (params: {
    title: string;
    amount: number;
    date: string;
    installmentsCount: number;
    paymentMethod: 'pix' | 'credit';
    cardId?: string;
    archetype: ExpenseArchetype;
    eventDate?: string | null;
    isInternationalEvent?: boolean;
    cashPriceForArbitrage?: number | null;
  }) => Promise<void>;
  onCreateProgrammedPurchase?: (
    input: Omit<
      ProgrammedPurchaseEnvelope,
      'id' | 'createdAt' | 'currentAmount' | 'monthlyRequiredContribution' | 'status'
    > & {
      currentAmount?: number;
      monthlyRequiredContribution?: number;
    }
  ) => Promise<ProgrammedPurchaseEnvelope>;
}

const ARCHETYPE_OPTIONS: ExpenseArchetype[] = [
  'durable_structural',
  'durable_turnover',
  'furniture_permanent',
  'furniture_temporary',
  'dated_event',
  'ephemeral_routine',
  'medical_career_annual',
  'urgent_emergency',
];

const TRAFFIC_BADGE: Record<
  'green' | 'yellow' | 'orange' | 'red',
  { label: string; boxClass: string; textClass: string }
> = {
  green: {
    label: 'Zona Verde · Liberado',
    boxClass: 'bg-[#56F09A]/10 border-[#56F09A]/40 text-[#F4F5F7]',
    textClass: 'text-[#56F09A]',
  },
  yellow: {
    label: 'Zona Amarela · Atenção',
    boxClass: 'bg-amber-500/10 border-amber-400/40 text-[#F4F5F7]',
    textClass: 'text-amber-300',
  },
  orange: {
    label: 'Zona Laranja · Pré-Teto (17%–20%)',
    boxClass: 'bg-orange-500/10 border-orange-400/45 text-[#F4F5F7]',
    textClass: 'text-orange-300',
  },
  red: {
    label: 'Zona Vermelha · Bloqueado',
    boxClass: 'bg-rose-500/12 border-rose-500/45 text-rose-100',
    textClass: 'text-rose-300',
  },
};

export const SmartPurchaseSimulatorCard: React.FC<SmartPurchaseSimulatorCardProps> = ({
  currentMonth,
  currentCycleId,
  globalScope,
  coupleConservativeBaseMonthly,
  individualConservativeBaseMonthly,
  partnerId,
  partnerUidMap,
  activePlans,
  creditCards,
  shifts,
  hospitals,
  billReserveVault,
  freeCashInAccountNow,
  shieldBalance,
  monthlySurvivalBurnRate,
  shieldFloorMonths = DEFAULT_SHIELD_FLOOR_MONTHS,
  netMonthlyCdi = DEFAULT_NET_MONTHLY_CDI,
  onRegisterPurchase,
  onCreateProgrammedPurchase,
}) => {
  const [simScope, setSimScope] = useState<CreditDebitScope>(globalScope);
  useEffect(() => {
    setSimScope(globalScope);
  }, [globalScope]);

  const [title, setTitle] = useState('');
  const [archetype, setArchetype] = useState<ExpenseArchetype>('durable_structural');
  const [amountInput, setAmountInput] = useState('2400');
  const [cashPriceInput, setCashPriceInput] = useState('');
  const [installmentsCount, setInstallmentsCount] = useState(6);
  const [selectedCardId, setSelectedCardId] = useState<string>(creditCards[0]?.id || '');

  // Default eventDate = 2 months ahead of currentMonth
  const defaultEventDate = useMemo(() => {
    const baseYear = Number(currentMonth.slice(0, 4)) || 2026;
    const baseMonth = Number(currentMonth.slice(5, 7)) || 1;
    const targetTotal = baseYear * 12 + (baseMonth - 1) + 2;
    const y = Math.floor(targetTotal / 12);
    const m = (targetTotal % 12) + 1;
    return `${y}-${String(m).padStart(2, '0')}-15`;
  }, [currentMonth]);

  const [eventDate, setEventDate] = useState<string>(defaultEventDate);
  const [isInternationalEvent, setIsInternationalEvent] = useState(false);

  const [busyRegister, setBusyRegister] = useState(false);
  const [busyEnvelope, setBusyEnvelope] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!selectedCardId && creditCards.length > 0) {
      setSelectedCardId(creditCards[0].id);
    }
  }, [creditCards, selectedCardId]);

  const effectiveScope: CreditDebitScope = globalScope === 'individual' ? 'individual' : simScope;
  const activeConservativeBase =
    effectiveScope === 'individual'
      ? individualConservativeBaseMonthly
      : coupleConservativeBaseMonthly;

  const parsedAmount = Math.max(0, parseFloat(amountInput.replace(',', '.')) || 0);
  const parsedCashInput = parseFloat(cashPriceInput.replace(',', '.'));
  const effectiveCashPrice =
    !Number.isNaN(parsedCashInput) && parsedCashInput > 0 ? parsedCashInput : parsedAmount;
  const cashDiscountFraction =
    parsedAmount > 0 && effectiveCashPrice < parsedAmount
      ? Math.min(0.6, Math.max(0, (parsedAmount - effectiveCashPrice) / parsedAmount))
      : 0;
  const cashDiscountPct100 = Number((cashDiscountFraction * 100).toFixed(2));

  const archetypeSpec = useMemo(() => getExpenseArchetypeSpec(archetype), [archetype]);
  const selectedCard = useMemo(
    () => creditCards.find((c) => c.id === selectedCardId) || creditCards[0] || null,
    [creditCards, selectedCardId]
  );

  // 1. Baseline (before proposed purchase) + Proposed evaluation
  const baseCommitment = useMemo(
    () =>
      evaluateInstallmentCommitment({
        conservativeBaseMonthly: activeConservativeBase,
        activePlans,
        scope: effectiveScope,
        partnerId: effectiveScope === 'individual' ? partnerId : undefined,
        partnerUidMap,
        currentCycleId,
        shifts,
        hospitals,
        creditCards,
        billReserveVault,
        freeCashInAccountNow,
      }),
    [
      activeConservativeBase,
      activePlans,
      effectiveScope,
      partnerId,
      partnerUidMap,
      currentCycleId,
      shifts,
      hospitals,
      creditCards,
      billReserveVault,
      freeCashInAccountNow,
    ]
  );

  const simCommitment = useMemo(
    () =>
      evaluateInstallmentCommitment({
        conservativeBaseMonthly: activeConservativeBase,
        activePlans,
        proposedTotalAmount: installmentsCount > 1 ? parsedAmount : 0,
        proposedInstallmentsCount: installmentsCount > 1 ? installmentsCount : 0,
        proposedCardId: selectedCard?.id,
        scope: effectiveScope,
        partnerId: effectiveScope === 'individual' ? partnerId : undefined,
        partnerUidMap,
        currentCycleId,
        shifts,
        hospitals,
        creditCards,
        billReserveVault,
        freeCashInAccountNow,
      }),
    [
      activeConservativeBase,
      activePlans,
      installmentsCount,
      parsedAmount,
      selectedCard?.id,
      effectiveScope,
      partnerId,
      partnerUidMap,
      currentCycleId,
      shifts,
      hospitals,
      creditCards,
      billReserveVault,
      freeCashInAccountNow,
    ]
  );

  // 2. Ticket x Term Ladder
  const ladder = useMemo(
    () =>
      evaluateTicketToTermLadder({
        purchaseAmount: parsedAmount,
        conservativeBaseMonthly: activeConservativeBase,
        requestedInstallments: installmentsCount,
      }),
    [parsedAmount, activeConservativeBase, installmentsCount]
  );

  // 3. 3-Exits Solver when overflow or blocked by 20% cap
  const showThreeExits =
    parsedAmount > 0 &&
    installmentsCount > 1 &&
    (simCommitment.overflowMonthly > 0.01 || simCommitment.trafficLight === 'red');

  const threeExits = useMemo(
    () =>
      showThreeExits
        ? solveCapOverflowPurchase({
            purchaseAmount: parsedAmount,
            installmentsCount,
            currentCommittedMonthly: baseCommitment.currentCommittedMonthly,
            conservativeBaseMonthly: activeConservativeBase,
            activePlans,
            currentCycleId,
            title: title.trim() || archetypeSpec.title,
            category: 'outro',
            cashDiscountPct: cashDiscountFraction,
          })
        : null,
    [
      showThreeExits,
      parsedAmount,
      installmentsCount,
      baseCommitment.currentCommittedMonthly,
      activeConservativeBase,
      activePlans,
      currentCycleId,
      title,
      archetypeSpec.title,
      cashDiscountFraction,
    ]
  );

  // 4. Pix vs Installments Bisection IRR + Protocolo X < 4m guard
  const arbitrage = useMemo(() => {
    if (parsedAmount <= 0 || installmentsCount <= 1) return null;
    return evaluatePixVsInstallmentsArbitrage({
      cashPrice: effectiveCashPrice,
      installmentTotal: parsedAmount,
      installmentsCount,
      netMonthlyCdi,
      shieldBalance,
      monthlySurvivalBurnRate,
      shieldFloorMonths,
    });
  }, [
    parsedAmount,
    installmentsCount,
    effectiveCashPrice,
    netMonthlyCdi,
    shieldBalance,
    monthlySurvivalBurnRate,
    shieldFloorMonths,
  ]);

  // 5. Dated Event Guard
  const purchaseDateStr = `${currentMonth}-10`;
  const datedGuard = useMemo(() => {
    if (archetype !== 'dated_event' || parsedAmount <= 0) return null;
    return evaluateDatedEventGuard({
      purchaseDate: purchaseDateStr,
      eventDate: eventDate || defaultEventDate,
      requestedInstallments: installmentsCount,
      purchaseAmount: parsedAmount,
      cardClosingDay: selectedCard?.closingDay ?? 15,
      isInternationalEvent,
    });
  }, [
    archetype,
    parsedAmount,
    purchaseDateStr,
    eventDate,
    defaultEventDate,
    installmentsCount,
    selectedCard?.closingDay,
    isInternationalEvent,
  ]);

  const isHardBlocked =
    parsedAmount <= 0 ||
    (installmentsCount > 1 &&
      (!simCommitment.approved || simCommitment.trafficLight === 'red' || simCommitment.billShieldFrozen)) ||
    Boolean(datedGuard?.isBlocked);

  const badge = TRAFFIC_BADGE[simCommitment.trafficLight];
  const projectedIncomePct = Number.isFinite(simCommitment.projectedRatio)
    ? (simCommitment.projectedRatio * 100).toFixed(1)
    : '100.0';

  const handleRegister = async () => {
    if (isHardBlocked) return;
    setFeedback(null);
    setBusyRegister(true);
    try {
      await onRegisterPurchase({
        title: title.trim() || archetypeSpec.title,
        amount: parsedAmount,
        date: purchaseDateStr,
        installmentsCount,
        paymentMethod: installmentsCount === 1 && !selectedCard?.id ? 'pix' : 'credit',
        cardId: selectedCard?.id,
        archetype,
        eventDate: archetype === 'dated_event' ? eventDate || defaultEventDate : undefined,
        isInternationalEvent: archetype === 'dated_event' ? isInternationalEvent : undefined,
        cashPriceForArbitrage: effectiveCashPrice < parsedAmount ? effectiveCashPrice : undefined,
      });
      setTitle('');
      setFeedback({
        kind: 'success',
        text:
          installmentsCount > 1
            ? `Parcelamento de ${installmentsCount}x registrado na Camada 3 (Teto 20%).`
            : 'Compra registrada em 1x com proteção de caixa.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao registrar compra.',
      });
    } finally {
      setBusyRegister(false);
    }
  };

  const handleCreateEnvelopePote2A = async () => {
    if (!onCreateProgrammedPurchase || parsedAmount <= 0) return;
    setFeedback(null);
    setBusyEnvelope(true);
    try {
      const draft = threeExits?.programmedEnvelopeOption.envelopeDraft;
      const targetAmount = draft ? draft.targetAmount : effectiveCashPrice;
      const targetMonths = draft
        ? draft.targetMonths
        : datedGuard
        ? Math.max(1, Math.min(4, datedGuard.monthsUntilEvent))
        : 3;
      const monthlyRequiredContribution =
        draft?.monthlyRequiredContribution ?? Number((targetAmount / targetMonths).toFixed(2));
      const envelopeTitle =
        title.trim() ||
        draft?.title ||
        `${archetypeSpec.title}${isInternationalEvent ? ' (DCA Cambial)' : ''}`;

      await onCreateProgrammedPurchase({
        title: envelopeTitle,
        targetAmount,
        targetDate: draft?.targetDate ?? (archetype === 'dated_event' ? eventDate : undefined),
        targetMonths,
        monthlyRequiredContribution,
        cashDiscountPct: cashDiscountPct100 > 0 ? cashDiscountPct100 : undefined,
        category: 'outro',
      });

      setFeedback({
        kind: 'success',
        text: `Envelope "${envelopeTitle}" criado no Pote 2A (${targetMonths}x de ${formatCurrency(
          monthlyRequiredContribution
        )}/mês).`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar Compra Programada.',
      });
    } finally {
      setBusyEnvelope(false);
    }
  };

  return (
    <section
      aria-label="Simulador Inteligente Posso Comprar"
      className="bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] space-y-5"
    >
      {/* Header & Scope Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#56F09A]">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#F4F5F7] font-display">
              Simulador Inteligente: Posso Comprar? (Crédito, Pix ou Pote 2A)
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Valida arquétipo, teto de 20% sobre a Renda Base Conservadora ({formatCurrency(activeConservativeBase)}), TIR do desconto à vista vs. CDI e eventos datados.
            </p>
          </div>
        </div>

        <div className="flex items-center bg-[#1E2024] border border-[#383D47] rounded-xl p-1 text-xs font-semibold">
          {globalScope !== 'individual' && (
            <button
              type="button"
              onClick={() => setSimScope('couple')}
              aria-pressed={effectiveScope === 'couple'}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                effectiveScope === 'couple'
                  ? 'bg-[#56F09A] text-[#1E2024]'
                  : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
            >
              Casal (Teto 20%)
            </button>
          )}
          <button
            type="button"
            onClick={() => setSimScope('individual')}
            aria-pressed={effectiveScope === 'individual'}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              effectiveScope === 'individual'
                ? 'bg-[#7182E3] text-[#1E2024]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            Meu Espaço (Cota 20%)
          </button>
        </div>
      </div>

      {/* Primary Inputs Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2">
          <label htmlFor="sim-title" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
            O que pretende comprar?
          </label>
          <input
            id="sim-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: MacBook, Congresso, Sofá"
            className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#56F09A]"
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="sim-archetype" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
            Arquétipo de Gasto (8 perfis)
          </label>
          <select
            id="sim-archetype"
            value={archetype}
            onChange={(e) => setArchetype(e.target.value as ExpenseArchetype)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#56F09A]"
          >
            {ARCHETYPE_OPTIONS.map((key) => (
              <option key={key} value={key}>
                {EXPENSE_ARCHETYPES_CATALOG[key].title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="sim-amount" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
            Valor total / parcelado (R$)
          </label>
          <input
            id="sim-amount"
            type="number"
            min="0"
            step="50"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#56F09A]"
          />
        </div>

        <div>
          <label htmlFor="sim-count" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
            Parcelas (x)
          </label>
          <select
            id="sim-count"
            value={installmentsCount}
            onChange={(e) => setInstallmentsCount(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#56F09A]"
          >
            {[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => (
              <option key={n} value={n}>
                {n}x
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Secondary Inputs Row: Cash Price (Pix), Card Selector, and Conditional Dated Event Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label htmlFor="sim-cash-price" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
            Preço à vista / Pix (R$)
          </label>
          <input
            id="sim-cash-price"
            type="number"
            min="0"
            step="50"
            value={cashPriceInput}
            onChange={(e) => setCashPriceInput(e.target.value)}
            placeholder={parsedAmount > 0 ? String(parsedAmount) : 'Opcional (com desconto)'}
            className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] text-xs font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#56F09A]"
          />
        </div>

        <div>
          <label htmlFor="sim-card" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
            Cartão de Crédito
          </label>
          <select
            id="sim-card"
            value={selectedCard?.id || ''}
            onChange={(e) => setSelectedCardId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#56F09A]"
          >
            {creditCards.length === 0 ? (
              <option value="">Cartão Geral (fechamento dia 15)</option>
            ) : (
              creditCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (fecha dia {c.closingDay})
                </option>
              ))
            )}
          </select>
        </div>

        {archetype === 'dated_event' && (
          <>
            <div>
              <label htmlFor="sim-event-date" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                Data do Evento / Viagem
              </label>
              <input
                id="sim-event-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#7182E3]"
              />
            </div>

            <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#1E2024] border border-[#383D47] text-xs font-semibold text-[#F4F5F7] cursor-pointer">
              <input
                type="checkbox"
                checked={isInternationalEvent}
                onChange={(e) => setIsInternationalEvent(e.target.checked)}
                className="accent-[#7182E3] w-4 h-4"
              />
              <Globe className="w-3.5 h-3.5 text-[#7182E3] shrink-0" />
              <span>Evento internacional (DCA cambial)</span>
            </label>
          </>
        )}
      </div>

      {/* Archetype Guidance Line */}
      <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="space-y-0.5">
          <div className="font-bold text-[#F4F5F7]">{archetypeSpec.title}</div>
          <p className="text-[11px] text-[#9CA3AF]">{archetypeSpec.shortRule}</p>
        </div>
        <div className="text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
          Limite sugerido pelo arquétipo: até{' '}
          <strong className="text-[#F4F5F7]">{archetypeSpec.maxRecommendedInstallments}x</strong>
        </div>
      </div>

      {/* Verdict Banner: 4-Zone Semáforo + Escada Ticket x Prazo */}
      <div className={`p-4 rounded-2xl border space-y-3 ${badge.boxClass}`}>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase text-[#9CA3AF] block">
              Veredito Semáforo 20%
            </span>
            <strong className={`text-sm font-black flex items-center gap-1.5 ${badge.textClass}`}>
              {simCommitment.trafficLight === 'red' ? (
                <AlertOctagon className="w-4 h-4 shrink-0" />
              ) : simCommitment.trafficLight === 'green' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{simCommitment.billShieldFrozen ? 'Escudo Congelado' : badge.label}</span>
            </strong>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase text-[#9CA3AF] block">
              Nova Prestação
            </span>
            <strong className="text-sm font-black tabular-nums text-[#F4F5F7]">
              {installmentsCount}x de{' '}
              {formatCurrency(parsedAmount / Math.max(1, installmentsCount))}
            </strong>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase text-[#9CA3AF] block">
              Uso Projetado (Base Conservadora)
            </span>
            <strong className="text-sm font-black tabular-nums text-[#F4F5F7]">
              {projectedIncomePct}% ({simCommitment.capUtilizationPct.toFixed(0)}% do teto 20%)
            </strong>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase text-[#9CA3AF] block">
              Escada Ticket × Prazo
            </span>
            <strong
              className={`text-xs font-extrabold tabular-nums ${
                ladder.withinLadder ? 'text-[#56F09A]' : 'text-amber-300'
              }`}
            >
              {ladder.withinLadder
                ? `Dentro da escada (máx ${ladder.maxAllowedInstallments}x)`
                : `Acima da escada (sugere até ${ladder.maxAllowedInstallments}x)`}
            </strong>
          </div>
        </div>

        <p className="text-[11px] text-[#9CA3AF] pt-2 border-t border-[#383D47]">
          {simCommitment.billShieldFrozen && simCommitment.billShieldReason
            ? simCommitment.billShieldReason
            : ladder.withinLadder
            ? `Parcela projetada total: ${formatCurrency(
                simCommitment.projectedCommittedMonthly
              )}/mês contra teto fixo de ${formatCurrency(simCommitment.capAmountMonthly)}/mês.`
            : ladder.rationale}
        </p>
      </div>

      {/* Physical Card Limit Warning during Simulation */}
      {simCommitment.cardPhysicalLimitAlert &&
        simCommitment.cardPhysicalLimitDetails.some((d) => d.exceeds75Pct) && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/40 flex items-start gap-2.5 text-xs text-amber-200">
            <CreditCard className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div className="tabular-nums">
              <strong>Atenção ao Limite Físico:</strong> esta compra eleva o comprometimento futuro do cartão para{' '}
              {simCommitment.cardPhysicalLimitDetails
                .filter((d) => d.exceeds75Pct)
                .map((d) => `${d.cardName} (${d.utilizationPct.toFixed(1)}%)`)
                .join(', ')}{' '}
              (&ge; 75% do limite físico).
            </div>
          </div>
        )}

      {/* Dated Event Guard Panel */}
      {datedGuard && (
        <div
          className={`p-4 rounded-2xl border space-y-2 text-xs ${
            datedGuard.isBlocked
              ? 'bg-rose-500/12 border-rose-500/45 text-rose-100'
              : 'bg-[#7182E3]/10 border-[#7182E3]/40 text-[#F4F5F7]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <CalendarClock
                className={`w-4 h-4 ${datedGuard.isBlocked ? 'text-rose-300' : 'text-[#7182E3]'}`}
              />
              <span>
                Trava de Evento Datado ({datedGuard.monthsUntilEvent}{' '}
                {datedGuard.monthsUntilEvent === 1 ? 'mês' : 'meses'} até {datedGuard.eventBillingMonth})
              </span>
            </div>
            <span className="font-extrabold tabular-nums">
              Máx. permitido: {datedGuard.maxAllowedInstallments}x
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-[#D1D5DB]">{datedGuard.rationale}</p>

          {(datedGuard.isBlocked || datedGuard.suggestCurrencyDCA) && onCreateProgrammedPurchase && (
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#9CA3AF] tabular-nums">
                Aporte sugerido no Pote 2A:{' '}
                <strong className="text-[#F4F5F7]">
                  {formatCurrency(datedGuard.recommendedMonthlyEnvelopeAmount)}/mês
                </strong>
              </span>
              <button
                type="button"
                disabled={busyEnvelope}
                onClick={handleCreateEnvelopePote2A}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7182E3] hover:brightness-110 text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <PiggyBank className="w-3.5 h-3.5" />
                <span>
                  {datedGuard.suggestCurrencyDCA
                    ? 'Criar DCA Cambial no Pote 2A'
                    : 'Criar Envelope Evento no Pote 2A'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pix vs Installments Bisection IRR & Protocolo X < 4m Guard */}
      {arbitrage && (
        <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-[#F4F5F7]">
              <Scale className="w-4 h-4 text-[#56F09A]" />
              <span>Arbitragem Pix à Vista × Parcelado (TIR vs. CDI)</span>
            </div>
            <span
              className={`font-bold ${
                arbitrage.recommendedOption === 'pix_cash'
                  ? 'text-[#56F09A]'
                  : arbitrage.recommendedOption === 'programmed_envelope_pote2a'
                  ? 'text-amber-300'
                  : 'text-[#7182E3]'
              }`}
            >
              {arbitrage.recommendedOption === 'pix_cash'
                ? 'Recomendado: Pagar à Vista no Pix'
                : arbitrage.recommendedOption === 'programmed_envelope_pote2a'
                ? 'Bloqueado Queimar Liquidez (Escudo < 4m) → Pote 2A'
                : 'Recomendado: Parcelar e Investir no CDI'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
            <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
              <div className="text-[10px] text-[#9CA3AF]">TIR Embutida (a.m.)</div>
              <div className="text-sm font-black text-[#F4F5F7]">
                {(arbitrage.impliedMonthlyIrr * 100).toFixed(2)}% a.m.
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
              <div className="text-[10px] text-[#9CA3AF]">CDI Líquido Ref.</div>
              <div className="text-sm font-black text-[#F4F5F7]">
                {(arbitrage.netMonthlyCdi * 100).toFixed(2)}% a.m.
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
              <div className="text-[10px] text-[#9CA3AF]">Vantagem a Valor Presente</div>
              <div
                className={`text-sm font-black ${
                  arbitrage.netFinancialAdvantageCash > 0 ? 'text-[#56F09A]' : 'text-[#7182E3]'
                }`}
              >
                {formatCurrency(Math.abs(arbitrage.netFinancialAdvantageCash))}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
              <div className="text-[10px] text-[#9CA3AF]">Protocolo X (Escudo)</div>
              <div
                className={`text-sm font-black ${
                  arbitrage.shieldFloorProtected ? 'text-[#56F09A]' : 'text-rose-300'
                }`}
              >
                {arbitrage.shieldMonthsCurrent.toFixed(1)}m / {arbitrage.shieldFloorMonths}m
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#9CA3AF] leading-relaxed">{arbitrage.rationale}</p>

          {arbitrage.recommendedOption === 'programmed_envelope_pote2a' &&
            onCreateProgrammedPurchase && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-200 text-xs font-semibold">
                  <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Escudo abaixo do piso de {arbitrage.shieldFloorMonths} meses: proteja o caixa criando uma Compra Programada no Pote 2A.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyEnvelope}
                  onClick={handleCreateEnvelopePote2A}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer hover:brightness-105 disabled:opacity-50"
                >
                  <PiggyBank className="w-3.5 h-3.5" />
                  <span>Criar Compra Programada no Pote 2A</span>
                </button>
              </div>
            )}
        </div>
      )}

      {/* 3-Exits Solver when 20% Cap Overflows */}
      {threeExits && threeExits.isExceeded && (
        <div
          aria-label="Solucionador de 3 Saídas"
          className="p-4 sm:p-5 rounded-2xl bg-[#1E2024] border border-rose-500/35 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#F4F5F7] font-display">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Solucionador de 3 Saídas (Estouro de {formatCurrency(threeExits.deficitMonthly)}/mês no Teto 20%)</span>
            </div>
            <span className="text-[11px] text-[#9CA3AF] tabular-nums">
              Margem mensal disponível: {formatCurrency(threeExits.availableMonthlyMargin)}/mês
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {/* Exit 1: Hybrid */}
            <div className="p-3.5 rounded-2xl bg-[#26292E] border border-[#383D47] space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-[#7182E3]">
                  Saída 1 · Compra Híbrida
                </div>
                <div className="text-sm font-black font-display tabular-nums text-[#F4F5F7]">
                  Entrada {formatCurrency(threeExits.hybridOption.downPaymentRequired)}
                </div>
                <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
                  {threeExits.hybridOption.rationale}
                </p>
              </div>
            </div>

            {/* Exit 2: Programmed Purchase Pote 2A */}
            <div className="p-3.5 rounded-2xl bg-[#26292E] border border-[#56F09A]/45 space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-[#56F09A]">
                  Saída 2 · Compra Programada (Pote 2A)
                </div>
                <div className="text-sm font-black font-display tabular-nums text-[#F4F5F7]">
                  {threeExits.programmedEnvelopeOption.targetMonths}x de{' '}
                  {formatCurrency(threeExits.programmedEnvelopeOption.monthlyContributionRequired)}/mês
                </div>
                <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
                  {threeExits.programmedEnvelopeOption.rationale}
                </p>
              </div>
              {onCreateProgrammedPurchase && (
                <button
                  type="button"
                  disabled={busyEnvelope}
                  onClick={handleCreateEnvelopePote2A}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <PiggyBank className="w-3.5 h-3.5" />
                  <span>{busyEnvelope ? 'Criando...' : 'Criar Envelope no Pote 2A'}</span>
                </button>
              )}
            </div>

            {/* Exit 3: Release Step */}
            <div className="p-3.5 rounded-2xl bg-[#26292E] border border-[#383D47] space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-amber-300">
                  Saída 3 · Degrau de Liberação Futura
                </div>
                <div className="text-sm font-black font-display tabular-nums text-[#F4F5F7]">
                  {threeExits.releaseStepOption.found && threeExits.releaseStepOption.releaseMonthKey
                    ? `${formatMonthYear(threeExits.releaseStepOption.releaseMonthKey)} (${threeExits.releaseStepOption.monthsToWait}m)`
                    : 'Sem janela em 36 meses'}
                </div>
                <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
                  {threeExits.releaseStepOption.rationale}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#383D47]">
        {feedback ? (
          <p
            role="status"
            className={`text-xs font-bold ${
              feedback.kind === 'error' ? 'text-rose-400' : 'text-[#56F09A]'
            }`}
          >
            {feedback.text}
          </p>
        ) : (
          <span className="text-xs text-[#9CA3AF] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#7182E3]" />
            <span>
              Impacto em Cascata: Camada 3 (Parcelas) ou Camada 4 (Crédito 1x no Cofre)
            </span>
          </span>
        )}

        <button
          type="button"
          disabled={busyRegister || isHardBlocked}
          onClick={handleRegister}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
        >
          <span>
            {busyRegister
              ? 'Registrando...'
              : installmentsCount === 1
              ? 'Registrar Compra 1x'
              : 'Registrar Parcelamento'}
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
};
