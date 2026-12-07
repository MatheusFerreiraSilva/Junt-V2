import React, { useMemo, useState } from 'react';
import {
  Landmark,
  ShieldCheck,
  CheckCircle2,
  X,
} from 'lucide-react';
import { TaxGuidePaymentRecord, TaxGuideType, TaxReserveSummary } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { shiftCivilToday } from '../../utils/shiftsEngine';

interface TaxReserveVaultCardProps {
  taxReserveSummary: TaxReserveSummary;
  taxGuidePayments: TaxGuidePaymentRecord[];
  activeCycleId?: string;
  onSettleTaxGuide: (params: {
    guideType: TaxGuideType;
    amount: number;
    competenceCycleId?: string;
    paidAt?: string;
    notes?: string;
  }) => Promise<TaxGuidePaymentRecord>;
}

const GUIDE_LABELS: Record<TaxGuideType, string> = {
  das_pj: 'DAS PJ',
  darf_irpf: 'DARF / IRPF',
  inss_iss: 'INSS / ISS',
  outro: 'Outras Guias',
};

export const TaxReserveVaultCard: React.FC<TaxReserveVaultCardProps> = ({
  taxReserveSummary,
  taxGuidePayments,
  activeCycleId,
  onSettleTaxGuide,
}) => {
  const [isSettlingOpen, setIsSettlingOpen] = useState(false);

  const defaultGuideType = useMemo<TaxGuideType>(() => {
    const order: TaxGuideType[] = ['das_pj', 'darf_irpf', 'inss_iss', 'outro'];
    const best = order.find((t) => taxReserveSummary.pendingByType[t] > 0);
    return best || 'das_pj';
  }, [taxReserveSummary.pendingByType]);

  const [guideType, setGuideType] = useState<TaxGuideType>(defaultGuideType);
  const [amountInput, setAmountInput] = useState<string>('');
  const [paidAtInput, setPaidAtInput] = useState<string>(shiftCivilToday());
  const [notesInput, setNotesInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const handleOpenSettle = () => {
    const suggestedType = defaultGuideType;
    const suggestedAmt =
      taxReserveSummary.pendingByType[suggestedType] > 0
        ? taxReserveSummary.pendingByType[suggestedType]
        : taxReserveSummary.taxReserveBalance;
    setGuideType(suggestedType);
    setAmountInput(suggestedAmt > 0 ? suggestedAmt.toFixed(2) : '');
    setPaidAtInput(shiftCivilToday());
    setNotesInput('');
    setErrorMsg('');
    setIsSettlingOpen(true);
  };

  const handleGuideTypeChange = (nextType: TaxGuideType) => {
    setGuideType(nextType);
    const pendingForType = taxReserveSummary.pendingByType[nextType];
    if (pendingForType > 0) {
      setAmountInput(pendingForType.toFixed(2));
    }
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const parsedAmount = Number(amountInput.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Informe um valor válido maior que zero.');
      return;
    }
    setIsSubmitting(true);
    try {
      await onSettleTaxGuide({
        guideType,
        amount: parsedAmount,
        competenceCycleId: activeCycleId,
        paidAt: paidAtInput || shiftCivilToday(),
        notes: notesInput.trim() || undefined,
      });
      setIsSettlingOpen(false);
      setFeedbackMsg(
        `Guia ${GUIDE_LABELS[guideType]} de ${formatCurrency(parsedAmount)} quitada sem afetar despesas do casal.`
      );
      setTimeout(() => setFeedbackMsg(''), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível quitar a guia.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasPendingBalance = taxReserveSummary.taxReserveBalance > 0;

  return (
    <section
      aria-label="Cofre da Receita"
      className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-400/10 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#F4F5F7] font-display">
                Cofre da Receita
              </h2>
              <span className="text-[11px] font-medium text-[#9CA3AF]">
                · Blindado — já descontado do Livre na Conta Agora
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF] mt-0.5 tabular-nums">
              Provisionado acumulado: {formatCurrency(taxReserveSummary.totalProvisioned)} · Guias
              quitadas: {formatCurrency(taxReserveSummary.totalSettled)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4">
          <div className="sm:text-right">
            <span className="block text-[11px] text-[#9CA3AF]">Saldo Reservado Pendente</span>
            <span
              className={`text-xl sm:text-2xl font-extrabold font-display tabular-nums ${
                hasPendingBalance ? 'text-amber-300' : 'text-[#56F09A]'
              }`}
            >
              {formatCurrency(taxReserveSummary.taxReserveBalance)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenSettle}
            disabled={!hasPendingBalance && !isSettlingOpen}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
              hasPendingBalance
                ? 'bg-[#56F09A] text-[#1E2024] hover:brightness-105 cursor-pointer'
                : 'bg-[#2F333A] text-[#6B7280] border border-[#383D47] cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Quitar Guia de Imposto</span>
          </button>
        </div>
      </div>

      {/* Breakdown by Tax Guide Type */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        {(['das_pj', 'darf_irpf', 'inss_iss'] as const).map((typeKey) => {
          const pending = taxReserveSummary.pendingByType[typeKey] || 0;
          const provisioned = taxReserveSummary.provisionedByType[typeKey] || 0;
          const settled = taxReserveSummary.settledByType[typeKey] || 0;
          return (
            <div
              key={typeKey}
              className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 flex items-center justify-between gap-2"
            >
              <div>
                <span className="block text-xs font-semibold text-[#F4F5F7]">
                  {GUIDE_LABELS[typeKey]}
                </span>
                <span className="block text-[11px] text-[#9CA3AF] tabular-nums">
                  Prov. {formatCurrency(provisioned)} · Pago {formatCurrency(settled)}
                </span>
              </div>
              <span
                className={`text-sm font-bold tabular-nums ${
                  pending > 0 ? 'text-amber-300' : 'text-[#9CA3AF]'
                }`}
              >
                {formatCurrency(pending)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Retained at Source Informational Row */}
      {taxReserveSummary.totalRetainedAtSource > 0 && (
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF] tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-[#F4F5F7] font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-[#56F09A] shrink-0" />
            Retido na fonte pelos hospitais/cooperativas (informativo):
          </span>
          <span>
            INSS {formatCurrency(taxReserveSummary.retainedAtSourceByType.inss)} · IRRF{' '}
            {formatCurrency(taxReserveSummary.retainedAtSourceByType.irrf)} · ISS{' '}
            {formatCurrency(taxReserveSummary.retainedAtSourceByType.iss)}
            {taxReserveSummary.retainedAtSourceByType.adminFee > 0
              ? ` · Taxa Coop ${formatCurrency(taxReserveSummary.retainedAtSourceByType.adminFee)}`
              : ''}
          </span>
        </div>
      )}

      {feedbackMsg && (
        <div
          role="status"
          className="rounded-xl bg-[#56F09A]/10 border border-[#56F09A]/30 px-3.5 py-2.5 text-xs text-[#56F09A] font-medium"
        >
          {feedbackMsg}
        </div>
      )}

      {/* Inline Tax Guide Settlement Drawer */}
      {isSettlingOpen && (
        <form
          onSubmit={handleConfirmSettle}
          className="rounded-2xl bg-[#1E2024] border border-[#56F09A]/40 p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#F4F5F7]">Registrar Pagamento de Guia</h3>
            <button
              type="button"
              onClick={() => setIsSettlingOpen(false)}
              aria-label="Fechar quitação de guia"
              className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#2F333A] text-[#9CA3AF] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="tax-guide-type"
                className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
              >
                Tipo de Guia
              </label>
              <select
                id="tax-guide-type"
                value={guideType}
                onChange={(e) => handleGuideTypeChange(e.target.value as TaxGuideType)}
                className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7]"
              >
                {(Object.keys(GUIDE_LABELS) as TaxGuideType[]).map((k) => (
                  <option key={k} value={k}>
                    {GUIDE_LABELS[k]} ({formatCurrency(taxReserveSummary.pendingByType[k] || 0)} pendente)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="tax-guide-amount"
                className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
              >
                Valor Pago (R$)
              </label>
              <input
                id="tax-guide-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="tax-guide-date"
                className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
              >
                Data da Quitação
              </label>
              <input
                id="tax-guide-date"
                type="date"
                value={paidAtInput}
                onChange={(e) => setPaidAtInput(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="tax-guide-notes"
              className="block text-[11px] font-semibold text-[#9CA3AF] mb-1"
            >
              Competência / Comprovante (Opcional)
            </label>
            <input
              id="tax-guide-notes"
              type="text"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="Ex: DAS Simples Nacional competência atual"
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280]"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs text-rose-300 font-medium">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsSettlingOpen(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#9CA3AF] hover:bg-[#2F333A] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-[#56F09A] text-[#1E2024] hover:brightness-105 cursor-pointer whitespace-nowrap shrink-0"
            >
              Confirmar Quitação da Guia
            </button>
          </div>
        </form>
      )}

      {/* Recent Tax Guide Settlements */}
      {taxGuidePayments.length > 0 && (
        <div className="pt-2 border-t border-[#383D47] flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#9CA3AF] tabular-nums">
          <span className="font-semibold text-[#F4F5F7]">Últimas guias quitadas:</span>
          {taxGuidePayments.slice(0, 3).map((g) => (
            <span key={g.id || `${g.guideType}-${g.paidAt}-${g.amount}`}>
              {GUIDE_LABELS[g.guideType]} {formatCurrency(g.amount)} em{' '}
              {new Date(g.paidAt + 'T12:00:00').toLocaleDateString('pt-BR')}
            </span>
          ))}
        </div>
      )}
    </section>
  );
};
