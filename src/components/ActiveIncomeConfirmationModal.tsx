import React, { useState } from 'react';
import {
  Sparkles,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { IncomeSourceClassification, PendingIncomeConfirmation } from '../types/finance';
import { formatCurrency } from '../utils/formatters';
import { calculateNetLiquidFromGross } from '../utils/incomeTiersEngine';

interface ActiveIncomeConfirmationModalProps {
  confirmation: PendingIncomeConfirmation;
  onClose: () => void;
}

export const ActiveIncomeConfirmationModal: React.FC<ActiveIncomeConfirmationModalProps> = ({
  confirmation,
  onClose,
}) => {
  const { state, confirmPendingIncome, dismissPendingIncome } = useFinance();

  // Find partner's fiscal profile
  const partnerFiscal =
    confirmation.recipient === 'partner2'
      ? state.profile.partner2Fiscal
      : state.profile.partner1Fiscal;

  const defaultTaxRate = partnerFiscal?.cnpjTaxRate || 6;
  const [customTaxRate, setCustomTaxRate] = useState<number>(defaultTaxRate);
  const [rememberRule, setRememberRule] = useState<boolean>(true);

  const pjCalc = calculateNetLiquidFromGross(confirmation.amount, customTaxRate, 0);

  const handleSelect = (classification: IncomeSourceClassification) => {
    confirmPendingIncome(confirmation.id, classification, customTaxRate);
    onClose();
  };

  const recipientName =
    confirmation.recipient === 'partner1'
      ? state.profile.partner1Name
      : confirmation.recipient === 'partner2'
      ? state.profile.partner2Name
      : 'Conta Conjunta do Casal';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
      <div className="bg-[#26292E] rounded-3xl p-6 sm:p-7 border border-[#383D47] shadow-2xl w-full max-w-lg space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#383D47]">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-2xl bg-[#2F333A] border border-amber-500/30 text-amber-400">
              <Sparkles className="w-5 h-5" />
            </span>
            <div>
              <div className="text-[11px] font-semibold text-amber-400 tracking-wide">
                Motor de Confirmação Ativa · Meu Pluggy
              </div>
              <h3 className="text-base sm:text-lg font-bold text-[#F4F5F7]">
                Novo Recebimento Detectado
              </h3>
            </div>
          </div>

          <button
            onClick={() => {
              dismissPendingIncome(confirmation.id);
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Deposit Highlight Card */}
        <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Fonte Pagadora:</span>
            <span className="font-bold text-[#F4F5F7] truncate max-w-[200px]">
              {confirmation.sourceName}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#9CA3AF]">Valor Creditado:</span>
            <span className="text-xl sm:text-2xl font-black text-[var(--accent-primary)] tabular-nums">
              {formatCurrency(confirmation.amount)}
            </span>
          </div>
          <div className="text-[11px] text-[#6B7280] flex items-center justify-between pt-1.5 border-t border-[#383D47]">
            <span>Conta de {recipientName}</span>
            <span className="tabular-nums">Data: {confirmation.date}</span>
          </div>
        </div>

        {/* Main Question */}
        <div>
          <p className="text-xs sm:text-sm font-bold text-[#F4F5F7]">
            Como devemos classificar este valor no orçamento de vocês?
          </p>
          <p className="text-[11px] text-[#9CA3AF]">
            O algoritmo utiliza a classificação para alimentar com precisão as Faixas de Vida Financeira.
          </p>
        </div>

        {/* 3 Action Options */}
        <div className="space-y-2.5">
          {/* Opção A: Salário / Rendimento Líquido PF */}
          <button
            onClick={() => handleSelect('pf_net')}
            className="w-full p-3.5 rounded-2xl border border-[var(--accent-primary)]/40 bg-[#1E2024] hover:border-[var(--accent-primary)] hover:bg-[#2F333A] text-left transition-all group cursor-pointer active:scale-98"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-base">💼</span>
                <span className="text-xs font-bold text-[#F4F5F7]">
                  Opção A: Salário / Rendimento Líquido PF
                </span>
              </div>
              <span className="text-xs font-bold text-[var(--accent-primary)]">
                100% no Orçamento
              </span>
            </div>
            <p className="text-[11px] text-[#9CA3AF] mt-1 pl-6">
              Dinheiro de residência médica, CLT, bolsa ou distribuição de lucros com imposto já retido. Entra o valor total de {formatCurrency(confirmation.amount)}.
            </p>
          </button>

          {/* Opção B: Faturamento Bruto PJ */}
          <div className="p-3.5 rounded-2xl border border-[var(--accent-secondary)]/40 bg-[#1E2024] text-left space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-base">🏢</span>
                <span className="text-xs font-bold text-[#F4F5F7]">
                  Opção B: Faturamento Bruto PJ (Nota Fiscal)
                </span>
              </div>
              <span className="text-xs font-bold text-[var(--accent-secondary)] tabular-nums">
                Líquido: {formatCurrency(pjCalc.netLiquid)}
              </span>
            </div>
            <p className="text-[11px] text-[#9CA3AF] pl-6">
              Desconta automaticamente a alíquota de imposto do CNPJ (Simples Nacional) para calcular a Renda Líquida Real do casal.
            </p>

            <div className="flex items-center justify-between pt-1 pl-6 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 text-[#9CA3AF]">
                <span>Alíquota de Imposto:</span>
                <input
                  type="number"
                  min="0"
                  max="40"
                  step="0.5"
                  value={customTaxRate}
                  onChange={e => setCustomTaxRate(parseFloat(e.target.value) || 0)}
                  className="w-16 px-2 py-1 rounded-lg border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] text-xs font-bold text-center tabular-nums focus:outline-none focus:border-[var(--accent-secondary)]"
                />
                <span>%</span>
              </div>

              <button
                onClick={() => handleSelect('pj_gross')}
                className="px-3.5 py-1.5 rounded-xl bg-[var(--accent-secondary)] hover:opacity-90 text-[#F4F5F7] text-xs font-semibold cursor-pointer active:scale-95 transition-all"
              >
                Confirmar como PJ
              </button>
            </div>
          </div>

          {/* Opção C: Transferência Pessoal / Reembolso */}
          <button
            onClick={() => handleSelect('internal_transfer')}
            className="w-full p-3.5 rounded-2xl border border-[#383D47] bg-[#1E2024] hover:bg-[#2F333A] hover:border-[#4A515E] text-left transition-all cursor-pointer active:scale-98"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-base">🔄</span>
                <span className="text-xs font-bold text-[#F4F5F7]">
                  Opção C: Transferência Pessoal / Reembolso
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#6B7280]">
                Não é Nova Renda
              </span>
            </div>
            <p className="text-[11px] text-[#9CA3AF] mt-1 pl-6">
              Movimentação interna entre contas do casal, devolução de dinheiro ou reembolso. Não altera sua faixa de renda.
            </p>
          </button>
        </div>

        {/* Remember Checkbox */}
        <div className="flex items-center justify-between pt-1 text-xs">
          <label className="flex items-center gap-2 cursor-pointer select-none text-[#9CA3AF] font-semibold">
            <input
              type="checkbox"
              checked={rememberRule}
              onChange={e => setRememberRule(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--accent-primary)] bg-[#2F333A] border-[#383D47]"
            />
            <span>Memorizar esta fonte e automatizar recebimentos futuros</span>
          </label>

          <button
            onClick={() => {
              dismissPendingIncome(confirmation.id);
              onClose();
            }}
            className="text-[11px] font-bold text-[#6B7280] hover:text-[#F4F5F7] cursor-pointer"
          >
            Ignorar por enquanto
          </button>
        </div>
      </div>
    </div>
  );
};
