import React, { useState, useEffect } from 'react';
import { X, Sparkles } from 'lucide-react';
import { SavingsPiggyBank } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface PixDiscountComparatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  goal?: SavingsPiggyBank | null;
}

export const PixDiscountComparatorModal: React.FC<PixDiscountComparatorModalProps> = ({
  isOpen,
  onClose,
  goal,
}) => {
  const [totalPrice, setTotalPrice] = useState<number>(5000);
  const [pixDiscountPercent, setPixDiscountPercent] = useState<number>(10);
  const [installmentMonths, setInstallmentMonths] = useState<number>(10);
  const [cdiMonthlyRate, setCdiMonthlyRate] = useState<number>(0.85); // ~10.75% a.a.

  const goalTargetAmount = goal?.targetAmount;

  useEffect(() => {
    if (isOpen && goal) {
      const price = goalTargetAmount && goalTargetAmount > 0 ? goalTargetAmount : 5000;
      setTotalPrice(price);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, goal?.id, goalTargetAmount]);

  if (!isOpen) return null;

  // Real-time calculation:
  // 1. PIX payment
  const discountValue = (totalPrice * pixDiscountPercent) / 100;
  const cashPrice = Math.max(0, totalPrice - discountValue);

  // 2. Installments: Keep money yielding 100% CDI while paying installments each month
  const monthlyInstallment = installmentMonths > 0 ? totalPrice / installmentMonths : 0;
  let remainingCapital = cashPrice; // or totalPrice depending on comparison base, standard: capital needed for PIX
  let totalYieldEarned = 0;

  for (let m = 0; m < installmentMonths; m++) {
    const monthYield = remainingCapital * (cdiMonthlyRate / 100);
    totalYieldEarned += monthYield;
    remainingCapital = Math.max(0, remainingCapital + monthYield - monthlyInstallment);
  }

  const isPixBetter = discountValue > totalYieldEarned;
  const netAdvantage = Math.abs(discountValue - totalYieldEarned);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-lg bg-[#26292E] text-[#F4F5F7] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-[#383D47] flex items-start justify-between gap-3 bg-[#1E2024]/60">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-2xl shrink-0">
              💵
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-lg text-[#F4F5F7] font-display">
                  PIX com Desconto vs. 100% CDI
                </h3>
                {goal && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-[#2F333A] border border-[#383D47] text-[var(--accent-primary)]">
                    {goal.emoji} {goal.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#9CA3AF] font-medium mt-0.5">
                Descubra matematicamente se vale a pena usar o saldo do cofrinho à vista ou parcelar sem juros.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-[#2F333A] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer shrink-0 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Inputs Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="font-bold text-[#9CA3AF] block mb-1">
                Valor Total da Compra (R$)
              </label>
              <input
                type="number"
                value={totalPrice}
                onChange={e => setTotalPrice(Math.max(0, Number(e.target.value)))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-black text-sm tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <div>
              <label className="font-bold text-[#9CA3AF] block mb-1">
                Desconto à vista no PIX (%)
              </label>
              <input
                type="number"
                step="0.5"
                value={pixDiscountPercent}
                onChange={e => setPixDiscountPercent(Math.max(0, Number(e.target.value)))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-black text-sm tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <div>
              <label className="font-bold text-[#9CA3AF] block mb-1">
                Parcelas no Cartão (sem juros)
              </label>
              <input
                type="number"
                min="1"
                max="36"
                value={installmentMonths}
                onChange={e => setInstallmentMonths(Math.max(1, Number(e.target.value)))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-black text-sm tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <div>
              <label className="font-bold text-[#9CA3AF] block mb-1">
                Rendimento do CDB (100% CDI líquido)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.05"
                  value={cdiMonthlyRate}
                  onChange={e => setCdiMonthlyRate(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-black text-sm tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <span className="absolute right-3 top-2.5 text-[#9CA3AF] font-bold">% a.m.</span>
              </div>
            </div>
          </div>

          {/* Quick presets for discount */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider mr-1">
              Descontos comuns no PIX:
            </span>
            {[5, 8, 10, 12, 15].map(pct => (
              <button
                key={pct}
                type="button"
                onClick={() => setPixDiscountPercent(pct)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold cursor-pointer transition-colors tabular-nums ${
                  pixDiscountPercent === pct
                    ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                    : 'bg-[#2F333A] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>

          {/* Side by Side Comparison Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* PIX Option */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isPixBetter
                ? 'bg-[var(--accent-primary)]/10 border-[var(--accent-primary)]'
                : 'bg-[#1E2024] border-[#383D47]'
            }`}>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <span className="font-black text-[#F4F5F7] flex items-center gap-1.5">
                  <span>⚡ Opção 1: À Vista no PIX</span>
                </span>
                {isPixBetter && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-[var(--accent-primary)] text-[#1E2024] uppercase tracking-wider shrink-0">
                    Vencedor ✓
                  </span>
                )}
              </div>
              <div className="text-xl font-black text-[#F4F5F7] tabular-nums font-display">
                {formatCurrency(cashPrice)}
              </div>
              <div className="text-[11px] font-bold text-[var(--accent-primary)] mt-1 tabular-nums">
                Economia imediata: +{formatCurrency(discountValue)} ({pixDiscountPercent}%)
              </div>
            </div>

            {/* Installments Option */}
            <div className={`p-4 rounded-2xl border transition-all ${
              !isPixBetter
                ? 'bg-[var(--accent-primary)]/10 border-[var(--accent-primary)]'
                : 'bg-[#1E2024] border-[#383D47]'
            }`}>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <span className="font-black text-[#F4F5F7] flex items-center gap-1.5">
                  <span>💳 Opção 2: {installmentMonths}x no Cartão</span>
                </span>
                {!isPixBetter && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-[var(--accent-primary)] text-[#1E2024] uppercase tracking-wider shrink-0">
                    Vencedor ✓
                  </span>
                )}
              </div>
              <div className="text-xl font-black text-[#F4F5F7] tabular-nums font-display">
                {formatCurrency(monthlyInstallment)} <span className="text-xs font-normal text-[#9CA3AF]">/mês</span>
              </div>
              <div className="text-[11px] font-bold text-[var(--accent-secondary)] mt-1 tabular-nums">
                Rendimento CDB acumulado: +{formatCurrency(totalYieldEarned)}
              </div>
            </div>
          </div>

          {/* Veredito Inteligente do Casal */}
          <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-2">
            <div className="flex items-center gap-2 font-black text-[var(--accent-primary)] text-xs">
              <Sparkles className="w-4 h-4" />
              <span>Veredito Inteligente do Juntô:</span>
            </div>
            <p className="text-xs text-[#F4F5F7]/90 leading-relaxed font-medium">
              {isPixBetter ? (
                <>
                  Pagar à vista com <strong>PIX</strong> é a escolha mais vantajosa! Vocês economizam <strong className="tabular-nums">{formatCurrency(discountValue)}</strong> imediatamente, superando o ganho de <strong className="tabular-nums">{formatCurrency(totalYieldEarned)}</strong> que o CDB a 100% do CDI geraria. Vantagem líquida para o casal: <strong className="tabular-nums text-[var(--accent-primary)]">+{formatCurrency(netAdvantage)}</strong>. Podem usar o cofrinho sem culpa! 🎉
                </>
              ) : (
                <>
                  <strong>Parcelar em {installmentMonths}x sem juros</strong> compensa mais! O rendimento do dinheiro no CDB a 100% do CDI gerará <strong className="tabular-nums">{formatCurrency(totalYieldEarned)}</strong>, superando o desconto do PIX em <strong className="tabular-nums text-[var(--accent-primary)]">+{formatCurrency(netAdvantage)}</strong>. Mantenham o saldo rendendo e paguem as parcelas mês a mês! 📈
                </>
              )}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-[#383D47] flex justify-end bg-[#1E2024]/60">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] font-semibold text-xs cursor-pointer hover:brightness-105 active:scale-95 transition-all"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
