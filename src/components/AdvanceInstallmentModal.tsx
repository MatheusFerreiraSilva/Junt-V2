import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  DollarSign,
  Scale,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Target,
  TrendingDown,
  X,
  Zap,
} from 'lucide-react';
import { CATEGORIES_BASE, useFinance } from '../context/FinanceContext';
import {
  DEFAULT_NET_MONTHLY_CDI,
  DEFAULT_SHIELD_FLOOR_MONTHS,
  evaluateInstallmentPrepayment,
} from '../domain/creditDebitEngine';
import { InstallmentPurchase } from '../types/finance';
import { addMonths, formatCurrency, formatMonthYear } from '../utils/formatters';
import { remainingInstallmentValue } from '../utils/installmentMoney';

interface AdvanceInstallmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetInstallment?: InstallmentPurchase | null;
}

export const AdvanceInstallmentModal: React.FC<AdvanceInstallmentModalProps> = ({
  isOpen,
  onClose,
  targetInstallment,
}) => {
  const {
    state,
    activeInstallments,
    emergencyReserveFloorAmount,
    emergencyReserveExcessAmount,
    categoriesSpending,
    advanceInstallmentPayment,
    householdConfig,
    investmentPolicy,
    shieldMetrics,
    threePotsSummary,
    rollingEssentialCost,
  } = useFinance();

  const currentInst = useMemo(
    () => targetInstallment || activeInstallments[0] || null,
    [targetInstallment, activeInstallments]
  );

  const remainingInstallmentsCount = currentInst
    ? Math.max(1, (currentInst.installmentsCount || 1) - currentInst.paidInstallmentsCount)
    : 1;

  const [installmentsToAdvance, setInstallmentsToAdvance] = useState<number>(1);
  const [fundingMode, setFundingMode] = useState<'reserve' | 'goal' | 'surplus' | 'custom'>('reserve');
  const [discountInput, setDiscountInput] = useState<string>('');

  // Funding inputs for custom split
  const [selectedGoalId, setSelectedGoalId] = useState<string>(
    state.piggyBanks.find((g) => !g.completed && g.currentAmount > 0)?.id || ''
  );
  const [reserveInput, setReserveInput] = useState<string>('');
  const [goalInput, setGoalInput] = useState<string>('');
  const [surplusInput, setSurplusInput] = useState<string>('');

  const discountAmount = useMemo(() => {
    const parsed = parseFloat(discountInput.replace(',', '.'));
    return !Number.isNaN(parsed) && parsed > 0 ? parsed : 0;
  }, [discountInput]);

  const grossAdvanceAmount = useMemo(() => {
    if (!currentInst) return 0;
    return remainingInstallmentValue(currentInst, installmentsToAdvance);
  }, [currentInst, installmentsToAdvance]);

  const totalAdvanceAmount = useMemo(() => {
    return Math.max(0, Math.round((grossAdvanceAmount - discountAmount) * 100) / 100);
  }, [grossAdvanceAmount, discountAmount]);

  // Protocolo Y + Protocolo X Prepayment IRR vs Net CDI & Shield Floor check
  const netMonthlyCdi = useMemo(() => {
    const rawYield = investmentPolicy?.expectedAnnualNetYieldPct;
    const annualPct = typeof rawYield === 'number' ? rawYield : rawYield?.shield;
    if (typeof annualPct === 'number' && annualPct > 0) {
      return Math.pow(1 + annualPct / 100, 1 / 12) - 1;
    }
    return DEFAULT_NET_MONTHLY_CDI;
  }, [investmentPolicy?.expectedAnnualNetYieldPct]);

  const shieldFloorMonths = householdConfig?.shieldFloorMonths ?? DEFAULT_SHIELD_FLOOR_MONTHS;
  const shieldBalance =
    threePotsSummary?.shieldPot?.marketBalance ??
    shieldMetrics?.currentShieldBalance ??
    emergencyReserveFloorAmount + emergencyReserveExcessAmount;
  const monthlySurvivalBurnRate =
    rollingEssentialCost ??
    shieldMetrics?.essentialMonthlyBase ??
    (emergencyReserveFloorAmount > 0 ? emergencyReserveFloorAmount / Math.max(1, shieldFloorMonths) : 0);

  const prepaymentEval = useMemo(() => {
    if (!currentInst) return null;
    const perInst =
      currentInst.installmentAmount ??
      currentInst.installmentValue ??
      (currentInst.totalAmount || 0) / Math.max(1, currentInst.installmentsCount || 1);
    return evaluateInstallmentPrepayment({
      remainingInstallments: installmentsToAdvance,
      installmentAmount: perInst,
      prepaymentOfferAmount: totalAdvanceAmount,
      netMonthlyCdi,
      shieldBalance,
      monthlySurvivalBurnRate,
      shieldFloorMonths,
    });
  }, [
    currentInst,
    installmentsToAdvance,
    totalAdvanceAmount,
    netMonthlyCdi,
    shieldBalance,
    monthlySurvivalBurnRate,
    shieldFloorMonths,
  ]);

  const availableReserveExcess = emergencyReserveExcessAmount;
  const availableGoalBalance = useMemo(() => {
    const goal = state.piggyBanks.find((g) => g.id === selectedGoalId);
    return goal ? goal.currentAmount : 0;
  }, [state.piggyBanks, selectedGoalId]);
  const availableSurplus = useMemo(() => {
    return Math.max(0, categoriesSpending['lazer']?.remaining || 0);
  }, [categoriesSpending]);

  const allocatedAmounts = useMemo(() => {
    if (fundingMode === 'reserve') {
      const fromReserve = Math.min(totalAdvanceAmount, availableReserveExcess);
      return {
        fromReserve,
        fromGoal: 0,
        fromSurplus: 0,
        total: fromReserve,
      };
    }
    if (fundingMode === 'goal') {
      const fromGoal = Math.min(totalAdvanceAmount, availableGoalBalance);
      return {
        fromReserve: 0,
        fromGoal,
        fromSurplus: 0,
        total: fromGoal,
      };
    }
    if (fundingMode === 'surplus') {
      const fromSurplus = Math.min(totalAdvanceAmount, availableSurplus);
      return {
        fromReserve: 0,
        fromGoal: 0,
        fromSurplus,
        total: fromSurplus,
      };
    }
    const fromReserve = parseFloat(reserveInput) || 0;
    const fromGoal = parseFloat(goalInput) || 0;
    const fromSurplus = parseFloat(surplusInput) || 0;
    return {
      fromReserve,
      fromGoal,
      fromSurplus,
      total: fromReserve + fromGoal + fromSurplus,
    };
  }, [
    fundingMode,
    totalAdvanceAmount,
    availableReserveExcess,
    availableGoalBalance,
    availableSurplus,
    reserveInput,
    goalInput,
    surplusInput,
  ]);

  const diffAmount = totalAdvanceAmount - allocatedAmounts.total;
  const isExactCoverage = Math.abs(diffAmount) < 0.01;
  const shieldReserveBlocked =
    Boolean(prepaymentEval && !prepaymentEval.shieldFloorProtected) && allocatedAmounts.fromReserve > 0;
  const canConfirm =
    isExactCoverage &&
    totalAdvanceAmount > 0 &&
    !shieldReserveBlocked &&
    allocatedAmounts.fromReserve <= availableReserveExcess &&
    allocatedAmounts.fromGoal <= availableGoalBalance;

  const newEndMonth = useMemo(() => {
    if (!currentInst) return '';
    const newRemaining = remainingInstallmentsCount - installmentsToAdvance;
    if (newRemaining <= 0) return 'Quitada neste mês!';
    return formatMonthYear(addMonths(state.currentMonth, newRemaining));
  }, [currentInst, remainingInstallmentsCount, installmentsToAdvance, state.currentMonth]);

  const handleFillMaxFromAvailable = () => {
    if (fundingMode === 'custom') {
      let needed = totalAdvanceAmount;
      const res = Math.min(needed, availableReserveExcess);
      needed -= res;
      const goal = Math.min(needed, availableGoalBalance);
      needed -= goal;
      const sur = Math.min(needed, availableSurplus);

      setReserveInput(res > 0 ? res.toString() : '');
      setGoalInput(goal > 0 ? goal.toString() : '');
      setSurplusInput(sur > 0 ? sur.toString() : '');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentInst || !canConfirm) return;

    advanceInstallmentPayment({
      installmentId: currentInst.id,
      installmentsToAdvance,
      totalAdvanceAmount,
      discountAmount: discountAmount > 0 ? discountAmount : undefined,
      funding: {
        fromProtectionExcess: allocatedAmounts.fromReserve,
        fromGoalId: allocatedAmounts.fromGoal > 0 ? selectedGoalId : undefined,
        fromGoalAmount: allocatedAmounts.fromGoal,
        fromMonthSurplus: allocatedAmounts.fromSurplus,
      },
      note:
        discountAmount > 0
          ? `Adiantamento de ${installmentsToAdvance}x parcela(s) com R$ ${discountAmount.toFixed(2)} de desconto`
          : `Adiantamento de ${installmentsToAdvance}x parcela(s) com fontes customizadas`,
    });

    onClose();
  };

  if (!isOpen || !currentInst) return null;

  const cat = CATEGORIES_BASE[currentInst.category] || CATEGORIES_BASE.outro;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl bg-[#26292E] rounded-3xl shadow-2xl border border-[#383D47] max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-5 sm:p-6 bg-[#26292E]/95 backdrop-blur-md border-b border-[#383D47]">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#2F333A] border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <Zap className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#F4F5F7] font-display">
                Adiantar Parcelas Inteligente
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                Compare a TIR do desconto contra o CDI líquido e proteja o piso do Escudo ({shieldFloorMonths}m).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de adiantamento"
            className="p-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] hover:border-[#4A515E] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
          {/* Target Installment Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{cat?.emoji || '💳'}</span>
                <div>
                  <h4 className="font-bold text-[#F4F5F7] text-sm sm:text-base">
                    {currentInst.title}
                  </h4>
                  <span className="text-xs text-[#9CA3AF]">
                    {cat?.name || 'Parcelamento'} · {currentInst.bankName || 'Cartão'}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <span className="text-xs font-semibold text-[#9CA3AF] block">
                  Valor da Parcela:
                </span>
                <span className="text-base font-black text-[#F4F5F7] tabular-nums font-display">
                  {formatCurrency(currentInst.installmentAmount || currentInst.installmentValue || 0)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-[#383D47]">
              <span className="text-[#9CA3AF] font-medium tabular-nums">
                Pagas: <strong className="text-[#F4F5F7]">{currentInst.paidInstallmentsCount}</strong> de{' '}
                <strong className="text-[#F4F5F7]">{currentInst.installmentsCount}</strong> parcelas
              </span>
              <span className="text-amber-400 font-bold tabular-nums">
                Restam {remainingInstallmentsCount}x de{' '}
                {formatCurrency(currentInst.installmentAmount || currentInst.installmentValue || 0)}
              </span>
            </div>
          </div>

          {/* STEP 1: Select How Many Installments to Advance */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-[#9CA3AF] flex items-center justify-between">
              <span>1. Quantas parcelas desejam adiantar?</span>
              <span className="text-amber-400 font-bold tabular-nums">
                Total: {formatCurrency(totalAdvanceAmount)}
              </span>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[1, 2, 3]
                .filter((n) => n <= remainingInstallmentsCount)
                .map((num) => (
                  <button
                    type="button"
                    key={num}
                    onClick={() => setInstallmentsToAdvance(num)}
                    className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                      installmentsToAdvance === num
                        ? 'bg-amber-400 text-[#1E2024] border-amber-400 font-bold'
                        : 'bg-[#1E2024] text-[#F4F5F7] border-[#383D47] hover:border-[#4A515E]'
                    }`}
                  >
                    <span className="text-xs font-bold block">
                      {num}x Parcela{num > 1 ? 's' : ''}
                    </span>
                    <span className="text-[11px] opacity-90 tabular-nums">
                      {formatCurrency(remainingInstallmentValue(currentInst, num))}
                    </span>
                  </button>
                ))}

              <button
                type="button"
                onClick={() => setInstallmentsToAdvance(remainingInstallmentsCount)}
                className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                  installmentsToAdvance === remainingInstallmentsCount
                    ? 'bg-[#56F09A] text-[#1E2024] border-[#56F09A] font-bold'
                    : 'bg-[#1E2024] text-[#F4F5F7] border-[#383D47] hover:border-[#4A515E]'
                }`}
              >
                <span className="text-xs font-bold block">Quitar Todas</span>
                <span className="text-[11px] opacity-90 tabular-nums">
                  {remainingInstallmentsCount}x ({formatCurrency(remainingInstallmentValue(currentInst))})
                </span>
              </button>
            </div>
          </div>

          {/* STEP 1.5: Desconto Concedido na Antecipação (Opcional) */}
          <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="advance-discount-input" className="text-xs font-bold text-[#F4F5F7] flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-[#56F09A]" />
                <span>Desconto concedido pelo cartão / credor (opcional):</span>
              </label>
              {discountAmount > 0 && (
                <span className="text-[11px] font-bold text-[#56F09A] tabular-nums">
                  Economia nominal de {formatCurrency(discountAmount)}
                </span>
              )}
            </div>
            <div className="relative max-w-xs">
              <span className="absolute left-3 top-2 text-xs font-bold text-[#6B7280]">R$</span>
              <input
                id="advance-discount-input"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder-[#6B7280] text-xs font-bold tabular-nums focus:outline-none focus:border-[#56F09A]"
              />
            </div>
          </div>

          {/* Protocolo Y Prepayment Financial Analysis (TIR vs CDI + Protocolo X Guard) */}
          {prepaymentEval && (
            <div
              className={`p-4 rounded-2xl border space-y-3 text-xs ${
                !prepaymentEval.shieldFloorProtected
                  ? 'bg-rose-500/10 border-rose-500/45 text-rose-100'
                  : prepaymentEval.recommended
                  ? 'bg-[#56F09A]/10 border-[#56F09A]/40 text-[#F4F5F7]'
                  : 'bg-[#1E2024] border-[#383D47] text-[#F4F5F7]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  {!prepaymentEval.shieldFloorProtected ? (
                    <ShieldAlert className="w-4 h-4 text-rose-300" />
                  ) : (
                    <Scale className="w-4 h-4 text-[#56F09A]" />
                  )}
                  <span>Análise de Antecipação (TIR Implícita vs. CDI Líquido)</span>
                </div>
                <span
                  className={`font-extrabold ${
                    !prepaymentEval.shieldFloorProtected
                      ? 'text-rose-300'
                      : prepaymentEval.recommended
                      ? 'text-[#56F09A]'
                      : 'text-amber-300'
                  }`}
                >
                  {!prepaymentEval.shieldFloorProtected
                    ? `Escudo < ${shieldFloorMonths}m`
                    : prepaymentEval.recommended
                    ? 'Matematicamente Vantajoso'
                    : 'CDI Rende Mais'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 tabular-nums">
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <div className="text-[10px] text-[#9CA3AF]">TIR do Desconto</div>
                  <div className="text-sm font-black text-[#F4F5F7]">
                    {(prepaymentEval.impliedMonthlyIrr * 100).toFixed(2)}% a.m.
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <div className="text-[10px] text-[#9CA3AF]">CDI Líquido</div>
                  <div className="text-sm font-black text-[#F4F5F7]">
                    {(prepaymentEval.netMonthlyCdi * 100).toFixed(2)}% a.m.
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <div className="text-[10px] text-[#9CA3AF]">Ganho vs. CDI</div>
                  <div
                    className={`text-sm font-black ${
                      prepaymentEval.netGainVsInvesting >= 0 ? 'text-[#56F09A]' : 'text-amber-300'
                    }`}
                  >
                    {prepaymentEval.netGainVsInvesting >= 0 ? '+' : ''}
                    {formatCurrency(prepaymentEval.netGainVsInvesting)}
                  </div>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-[#D1D5DB]">{prepaymentEval.rationale}</p>
            </div>
          )}

          {/* STEP 2: Choose Funding Source */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#9CA3AF]">
                2. De onde desejam debitar esse adiantamento?
              </label>
              {fundingMode === 'custom' && (
                <button
                  type="button"
                  onClick={handleFillMaxFromAvailable}
                  className="text-[11px] font-bold text-amber-400 hover:underline cursor-pointer"
                >
                  Preenchimento Automático
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setFundingMode('reserve')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  fundingMode === 'reserve'
                    ? 'bg-[#2F333A] border-[#56F09A] text-[#F4F5F7] font-bold'
                    : 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                  <Shield className="w-4 h-4 text-[#56F09A]" />
                  <span>Excesso Reserva</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] tabular-nums">
                  Disp: {formatCurrency(availableReserveExcess)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFundingMode('goal')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  fundingMode === 'goal'
                    ? 'bg-[#2F333A] border-[#7182E3] text-[#F4F5F7] font-bold'
                    : 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                  <Target className="w-4 h-4 text-[#7182E3]" />
                  <span>Do Cofrinho X</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] tabular-nums">
                  Disp: {formatCurrency(availableGoalBalance)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFundingMode('surplus')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  fundingMode === 'surplus'
                    ? 'bg-[#2F333A] border-purple-400 text-[#F4F5F7] font-bold'
                    : 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  <span>Sobra do Mês</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] tabular-nums">
                  Disp: {formatCurrency(availableSurplus)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setFundingMode('custom')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  fundingMode === 'custom'
                    ? 'bg-[#2F333A] border-amber-400 text-[#F4F5F7] font-bold'
                    : 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF] hover:border-[#4A515E] hover:text-[#F4F5F7]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                  <Sliders className="w-4 h-4 text-amber-400" />
                  <span>Misto / Custom</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF]">Dividir entre fontes</div>
              </button>
            </div>

            {fundingMode === 'reserve' && (
              <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#56F09A]/30 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#F4F5F7]">
                  <span className="flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-[#56F09A]" />
                    <span>Débito do Excesso da Reserva de Emergência</span>
                  </span>
                  <span className="tabular-nums font-black text-[#56F09A]">
                    {formatCurrency(allocatedAmounts.fromReserve)}
                  </span>
                </div>
                <p className="text-[11px] text-[#9CA3AF] leading-snug">
                  <strong className="text-[#F4F5F7]">Piso Intocável Protocolo X ({shieldFloorMonths} meses):</strong>{' '}
                  o chão de emergência (<strong className="text-[#F4F5F7] tabular-nums">{formatCurrency(emergencyReserveFloorAmount)}</strong>) permanece intacto.
                </p>
                {availableReserveExcess < totalAdvanceAmount && (
                  <div className="text-xs text-rose-400 font-bold flex items-center gap-1 mt-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>
                      Excesso disponível ({formatCurrency(availableReserveExcess)}) é menor que o valor total (
                      {formatCurrency(totalAdvanceAmount)}).
                    </span>
                  </div>
                )}
              </div>
            )}

            {fundingMode === 'goal' && (
              <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#7182E3]/30 space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#F4F5F7] block">
                    Escolha de qual Cofrinho / Objetivo debitar:
                  </label>
                  <select
                    value={selectedGoalId}
                    onChange={(e) => setSelectedGoalId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] focus:outline-none focus:border-[#7182E3]"
                  >
                    {state.piggyBanks.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.emoji} {g.name} — Saldo: {formatCurrency(g.currentAmount)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-[#F4F5F7]">
                  <span>Valor a descontar deste objetivo:</span>
                  <span className="tabular-nums font-black text-[#7182E3]">
                    {formatCurrency(allocatedAmounts.fromGoal)}
                  </span>
                </div>
              </div>
            )}

            {fundingMode === 'surplus' && (
              <div className="p-4 rounded-2xl bg-[#1E2024] border border-purple-400/30 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#F4F5F7]">
                  <span>Débito da Sobra do Mês (Orçamento Livre / Lazer):</span>
                  <span className="tabular-nums font-black text-purple-300">
                    {formatCurrency(allocatedAmounts.fromSurplus)}
                  </span>
                </div>
                {availableSurplus < totalAdvanceAmount && (
                  <div className="text-xs text-rose-400 font-bold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>
                      Sobra livre ({formatCurrency(availableSurplus)}) é menor que o adiantamento (
                      {formatCurrency(totalAdvanceAmount)}).
                    </span>
                  </div>
                )}
              </div>
            )}

            {fundingMode === 'custom' && (
              <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#9CA3AF] flex items-center justify-between">
                      <span>Excesso Reserva</span>
                      <span className="text-[10px] text-[#56F09A] font-semibold tabular-nums">
                        Max {formatCurrency(availableReserveExcess)}
                      </span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0,00"
                      value={reserveInput}
                      onChange={(e) => setReserveInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#9CA3AF] flex items-center justify-between">
                      <span>Do Cofrinho</span>
                      <span className="text-[10px] text-[#7182E3] font-semibold tabular-nums">
                        Max {formatCurrency(availableGoalBalance)}
                      </span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0,00"
                      value={goalInput}
                      onChange={(e) => setGoalInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#9CA3AF] flex items-center justify-between">
                      <span>Sobra Lazer</span>
                      <span className="text-[10px] text-purple-400 font-semibold tabular-nums">
                        Max {formatCurrency(availableSurplus)}
                      </span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0,00"
                      value={surplusInput}
                      onChange={(e) => setSurplusInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] text-xs font-bold tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Allocation Balance Status Bar */}
          <div
            className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs font-bold ${
              isExactCoverage
                ? 'bg-[#56F09A]/10 border-[#56F09A]/40 text-[#56F09A]'
                : diffAmount > 0
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {isExactCoverage ? (
                <CheckCircle2 className="w-4 h-4 text-[#56F09A]" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
              <span>
                {isExactCoverage
                  ? 'Cobertura exata de 100%! Pronto para adiantar.'
                  : diffAmount > 0
                  ? `Falta alocar ${formatCurrency(diffAmount)} das fontes`
                  : `Valor alocado excede o necessário em ${formatCurrency(Math.abs(diffAmount))}`}
              </span>
            </div>

            <span className="tabular-nums font-black">
              {formatCurrency(allocatedAmounts.total)} / {formatCurrency(totalAdvanceAmount)}
            </span>
          </div>

          {/* STEP 3: Instant Impact Preview */}
          <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#7182E3]/30 space-y-2">
            <span className="text-[11px] font-bold text-[#7182E3] block">
              Impacto Instantâneo no Orçamento e Teto de 20%
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-start gap-2">
                <TrendingDown className="w-4 h-4 text-[#56F09A] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#F4F5F7] block tabular-nums">
                    + {formatCurrency(prepaymentEval?.freedMonthlyCapAmount ?? currentInst.installmentAmount ?? 0)}/mês Liberados
                  </span>
                  <span className="text-[#9CA3AF] text-[11px]">
                    Margem destravada no teto fixo de 20%.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-[#F4F5F7] block">Término Antecipado</span>
                  <span className="text-[#9CA3AF] text-[11px]">
                    Nova previsão de quitação: {newEndMonth}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Modal Footer Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#383D47]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] text-xs font-bold transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={!canConfirm}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
                canConfirm
                  ? 'bg-[#56F09A] hover:opacity-90 text-[#1E2024] cursor-pointer'
                  : 'bg-[#2F333A] text-[#6B7280] border border-[#383D47] cursor-not-allowed opacity-60'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>Confirmar Adiantamento ({formatCurrency(totalAdvanceAmount)})</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
