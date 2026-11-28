import { useDialogFocus } from '../../hooks/useDialogFocus';
import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  Calendar,
  CreditCard,
  Sparkles,
  Link,
  AlertCircle,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { MedicalShift } from '../../types/finance';
import { findMatchingBankIncomesForShift } from '../../utils/shiftsEngine';
import { formatCurrency } from '../../utils/formatters';

interface ReconcileShiftPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  shift: MedicalShift | null;
}

export const ReconcileShiftPaymentModal: React.FC<ReconcileShiftPaymentModalProps> = ({
  isOpen,
  onClose,
  shift,
}) => {
  const {
    state,
    hospitalMappingRules = [],
    reconcileShiftWithIncome,
    markShiftAsReceivedDirectly,
  } = useFinance();

  const p1Name = state?.profile?.partner1Name || 'Parceiro 1';
  const p2Name =
    !state?.profile?.partner2Name || state.profile.partner2Name === 'Aguardando Par...'
      ? 'Parceiro 2'
      : state.profile.partner2Name;

  const [selectedIncomeId, setSelectedIncomeId] = useState<string>('');
  const [allocationAmount, setAllocationAmount] = useState('');
  const [error, setError] = useState('');
  const [actualReceivedDate, setActualReceivedDate] = useState<string>(
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0]
  );
  const [rememberPattern, setRememberPattern] = useState<boolean>(true);
  const [mode, setMode] = useState<'csv_statement' | 'direct'>('csv_statement');

  const dialogRef = useDialogFocus(isOpen, onClose);

  if (!isOpen || !shift) return null;

  const { exactMatches, probableMatches } = findMatchingBankIncomesForShift(
    shift,
    state.incomes,
    hospitalMappingRules
  );
  const suggested = [
    ...exactMatches,
    ...probableMatches.filter(p => !exactMatches.some(e => e.id === p.id)),
  ];
  const allMatches = [
    ...suggested,
    ...state.incomes.filter(
      income => income.amount > 0 && !suggested.some(match => match.id === income.id)
    ),
  ];
  const alreadyAllocated =
    (state.shiftIncomeAllocations || []).reduce(
      (sum, ledger) => sum + (ledger.allocations[shift.id] || 0),
      0
    ) / 100;
  const netExpected = shift.netAmount ?? shift.grossAmount;
  const taxReserved = Math.max(0, shift.grossAmount - netExpected);
  const pendingAmount = Math.max(0, netExpected - alreadyAllocated);

  const handleSelectIncome = (incomeId: string, date: string) => {
    setSelectedIncomeId(incomeId);
    setActualReceivedDate(date);
  };

  const handleConfirm = () => {
    setError('');
    try {
      if (mode === 'csv_statement' && selectedIncomeId) {
        const value = allocationAmount ? Number(allocationAmount.replace(',', '.')) : undefined;
        if (value !== undefined && (!Number.isFinite(value) || value <= 0 || value > pendingAmount)) {
          setError('Informe um valor positivo até o saldo pendente.');
          return;
        }
        reconcileShiftWithIncome(shift.id, selectedIncomeId, rememberPattern, value);
      } else if (mode === 'direct' && actualReceivedDate) {
        markShiftAsReceivedDirectly(shift.id, actualReceivedDate, true);
      }
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível confirmar o recebimento.');
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar recebimento de plantão"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
    >
      <div className="bg-[#26292E] text-[#F4F5F7] rounded-[28px] max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-[#383D47] my-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#383D47]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#F4F5F7] font-display">
                Confirmar Recebimento de Plantão
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Vincule ao extrato CSV importado ou registre baixa manual
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shift Details Summary Card */}
        <div className="mt-4 p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-2">
          <div className="flex justify-between items-start gap-3">
            <div>
              <span
                className="text-[11px] font-semibold uppercase"
                style={{
                  color:
                    shift.partner === 'partner1'
                      ? 'var(--partner-a-color, var(--accent-primary))'
                      : 'var(--partner-b-color, var(--accent-secondary))',
                }}
              >
                {shift.partner === 'partner1' ? `👨‍⚕️ ${p1Name}` : `👩‍⚕️ ${p2Name}`}
              </span>
              <h3 className="font-bold text-base text-[#F4F5F7]">
                {shift.hospitalName}
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                {shift.title} · Realizado em{' '}
                {new Date(shift.dateWorked + 'T12:00:00').toLocaleDateString('pt-BR')}
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs text-[#9CA3AF]">Líquido a receber</span>
              <p className="font-extrabold text-base text-[var(--accent-primary)] tabular-nums font-display">
                {formatCurrency(pendingAmount)}
              </p>
            </div>
          </div>
          {taxReserved > 0 && (
            <div className="pt-2 border-t border-[#383D47] flex items-center justify-between text-[11px] text-[#9CA3AF] tabular-nums">
              <span>Bruto: {formatCurrency(shift.grossAmount)}</span>
              <span>Reserva Fiscal: {formatCurrency(taxReserved)}</span>
            </div>
          )}
        </div>

        {/* Mode Selector */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('csv_statement')}
            className={`min-h-[44px] p-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all whitespace-nowrap cursor-pointer ${
              mode === 'csv_statement'
                ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
            }`}
          >
            <Link className="w-3.5 h-3.5 shrink-0" />
            <span>Extrato CSV ({allMatches.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('direct')}
            className={`min-h-[44px] p-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all whitespace-nowrap cursor-pointer ${
              mode === 'direct'
                ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5 shrink-0" />
            <span>Baixa Manual</span>
          </button>
        </div>

        {/* Content based on Mode */}
        {mode === 'csv_statement' ? (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F4F5F7]">
                Créditos importados disponíveis para vincular:
              </span>
              <span className="text-[11px] text-[var(--accent-primary)] font-medium">
                Extrato local
              </span>
            </div>

            {allMatches.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-1 text-center">
                <AlertCircle className="w-4 h-4 mx-auto mb-1 text-amber-400" />
                <p className="font-semibold">Nenhuma entrada compatível encontrada no extrato.</p>
                <p className="text-[11px] text-amber-200/80">
                  Importe o CSV da conta ou selecione &ldquo;Baixa Manual&rdquo; acima para marcar como Pago.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {allMatches.map((inc) => {
                  const isSelected = selectedIncomeId === inc.id;
                  return (
                    <div
                      key={inc.id}
                      onClick={() => handleSelectIncome(inc.id, inc.date)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                        isSelected
                          ? 'bg-[var(--accent-primary)]/10 border-[var(--accent-primary)]'
                          : 'bg-[#1E2024] border-[#383D47] hover:border-[#4A515E]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-[#F4F5F7]">
                            {inc.description || 'Crédito em Conta'}
                          </span>
                          {(inc.description || '').toUpperCase().includes('VIVA') ||
                          (inc.description || '').toUpperCase().includes('RIO') ||
                          (inc.description || '').toUpperCase().includes("D'OR") ? (
                            <span className="text-[10px] text-[var(--accent-primary)] font-semibold flex items-center gap-1">
                              <Sparkles className="w-2.5 h-2.5" /> Recomendado
                            </span>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                          {new Date(inc.date + 'T12:00:00').toLocaleDateString('pt-BR')} ·{' '}
                          {inc.type === 'salario' ? 'Salário/Contrato' : 'Repasse/Extra'}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-sm text-[var(--accent-primary)] tabular-nums">
                          {formatCurrency(inc.amount)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedIncomeId && (
              <div className="p-3 rounded-xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/30 text-xs space-y-1">
                <label className="flex items-start gap-2 cursor-pointer font-medium text-[#F4F5F7]">
                  <input
                    type="checkbox"
                    checked={rememberPattern}
                    onChange={(e) => setRememberPattern(e.target.checked)}
                    className="mt-0.5 rounded accent-[var(--accent-primary)]"
                  />
                  <span>
                    Aprender este padrão bancário para <strong>{shift.hospitalName}</strong>
                  </span>
                </label>
                <p className="text-[11px] text-[#9CA3AF] pl-5">
                  Nas próximas importações de CSV, o sistema sugerirá este hospital automaticamente.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                Data do Recebimento Real (Caixa)
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 absolute left-3 top-3.5 text-[#9CA3AF]" />
                <input
                  type="date"
                  value={actualReceivedDate}
                  onChange={(e) => setActualReceivedDate(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#9CA3AF]">
              Ao confirmar a baixa manual, o plantão passa a <strong className="text-[#F4F5F7]">Pago</strong> e o líquido de{' '}
              <strong className="tabular-nums text-[var(--accent-primary)]">{formatCurrency(pendingAmount)}</strong> entra na
              liquidez real do ciclo.
            </p>
          </div>
        )}

        {mode === 'csv_statement' && selectedIncomeId && (
          <div className="mt-4">
            <label htmlFor="shift-allocation-amount" className="block text-xs font-semibold text-[#9CA3AF] mb-2">
              Valor deste recebimento para o plantão (R$)
            </label>
            <input
              id="shift-allocation-amount"
              type="number"
              min="0.01"
              max={pendingAmount}
              step="0.01"
              placeholder="Automático até o saldo pendente"
              value={allocationAmount}
              onChange={(event) => setAllocationAmount(event.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] placeholder:text-[#6B7280] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
            />
            <p className="text-[11px] text-[#9CA3AF] mt-2">
              Um depósito pode quitar múltiplos plantões. Apenas o valor alocado é abatido deste saldo.
            </p>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 p-3 rounded-xl text-xs text-rose-200 bg-rose-500/15 border border-rose-500/30"
          >
            {error}
          </p>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 mt-4 border-t border-[#383D47]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] cursor-pointer transition-colors"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={
              (mode === 'csv_statement' && !selectedIncomeId) ||
              (mode === 'direct' && !actualReceivedDate)
            }
            className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 ${
              mode === 'csv_statement' && !selectedIncomeId
                ? 'bg-[#2F333A] text-[#6B7280] border border-[#383D47] cursor-not-allowed'
                : 'bg-[var(--accent-primary)] text-[#1E2024] hover:brightness-105 cursor-pointer'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {mode === 'csv_statement' && selectedIncomeId
              ? 'Vincular e Marcar Pago'
              : 'Confirmar Recebimento'}
          </button>
        </div>
      </div>
    </div>
  );
};
