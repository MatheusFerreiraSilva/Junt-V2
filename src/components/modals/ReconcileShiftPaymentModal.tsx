import { useDialogFocus } from '../../hooks/useDialogFocus';
import React, { useMemo, useState } from 'react';
import {
  X,
  CheckCircle2,
  Calendar,
  Zap,
  Sparkles,
  Link,
  AlertCircle,
  AlertTriangle,
  Ban,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { PartnerMonogram } from '../PartnerMonogram';
import { MedicalShift, MedicalShiftRecord } from '../../types/finance';
import {
  calculateProportionalGlosaBreakdown,
  findMatchingBankIncomesForShift,
  mapLegacyShiftToRecord,
  shiftCivilToday,
} from '../../utils/shiftsEngine';
import { formatCurrency } from '../../utils/formatters';

interface ReconcileShiftPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  shift: MedicalShift | null;
  initialMode?: 'anticipate_full' | 'csv_statement' | 'glosa' | 'defaulted';
}

export const ReconcileShiftPaymentModal: React.FC<ReconcileShiftPaymentModalProps> = ({
  isOpen,
  onClose,
  shift,
  initialMode = 'anticipate_full',
}) => {
  const {
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    partnerCareerProfiles,
    hospitalMappingRules = [],
    reconcileShiftWithIncome,
    anticipateOrReconcileShift,
    markShiftGlosa,
    markShiftDefaultedAction,
  } = useFinance();

  const p1Name = state?.profile?.partner1Name || 'Parceiro 1';
  const p2Name =
    !state?.profile?.partner2Name || state.profile.partner2Name === 'Aguardando Par...'
      ? 'Parceiro 2'
      : state.profile.partner2Name;

  const todayIso = shiftCivilToday();

  const [mode, setMode] = useState<'anticipate_full' | 'csv_statement' | 'glosa' | 'defaulted'>(
    initialMode
  );
  const [selectedIncomeId, setSelectedIncomeId] = useState<string>('');
  const [allocationAmount, setAllocationAmount] = useState('');
  const [actualReceivedDate, setActualReceivedDate] = useState<string>(todayIso);
  const [rememberPattern, setRememberPattern] = useState<boolean>(true);
  const [actualPaidGrossInput, setActualPaidGrossInput] = useState<string>('');
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [defaultReason, setDefaultReason] = useState<string>(
    'Calote confirmado — hospital/OSS não quitou após cobrança'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (isOpen && shift) {
      setMode(initialMode);
      setActualReceivedDate(todayIso);
      setActualPaidGrossInput(String(shift.grossAmount));
      setDisputeReason(shift.disputeReason || '');
      setSelectedIncomeId('');
      setAllocationAmount('');
      setError('');
    }
  }, [isOpen, shift, initialMode, todayIso]);

  const dialogRef = useDialogFocus(isOpen, onClose);

  const shiftRecord = useMemo<MedicalShiftRecord | null>(() => {
    if (!shift) return null;
    const doctorUid =
      shift.partner === 'partner2'
        ? coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2'
        : coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
    return mapLegacyShiftToRecord(shift, doctorUid, householdConfig.defaultShiftTaxRate);
  }, [shift, coupleAccount?.partner1Uid, coupleAccount?.partner2Uid, householdConfig.memberUids, householdConfig.defaultShiftTaxRate, currentUser?.uid]);

  const parsedGlosaGross = useMemo(() => {
    const val = Number(actualPaidGrossInput.replace(',', '.'));
    return Number.isFinite(val) ? Math.max(0, val) : 0;
  }, [actualPaidGrossInput]);

  const glosaPreview = useMemo(() => {
    if (!shiftRecord || !shift) return null;
    const doctorUid = shiftRecord.doctorUid;
    const taxProfile =
      shift.taxProfileOverride ||
      partnerCareerProfiles[doctorUid]?.taxProfile ||
      partnerCareerProfiles[shift.partner]?.taxProfile ||
      (shift.taxBreakdown?.regimeApplied || shift.taxBreakdown?.regime
        ? { regime: (shift.taxBreakdown.regimeApplied || shift.taxBreakdown.regime)! }
        : undefined);
    const matchedHospital = (householdConfig.hospitals || []).find(
      (h) =>
        (shift.hospitalId && h.id === shift.hospitalId) ||
        h.name.trim().toLowerCase() === shift.hospitalName.trim().toLowerCase()
    );
    return calculateProportionalGlosaBreakdown({
      shift: shiftRecord,
      actualPaidGross: parsedGlosaGross,
      taxProfile,
      hospitalConfig: matchedHospital,
    });
  }, [shiftRecord, shift, partnerCareerProfiles, householdConfig.hospitals, parsedGlosaGross]);

  if (!isOpen || !shift) return null;

  const { exactMatches, probableMatches } = findMatchingBankIncomesForShift(
    shift,
    state.incomes,
    hospitalMappingRules
  );
  const suggested = [
    ...exactMatches,
    ...probableMatches.filter((p) => !exactMatches.some((e) => e.id === p.id)),
  ];
  const allMatches = [
    ...suggested,
    ...state.incomes.filter(
      (income) => income.amount > 0 && !suggested.some((match) => match.id === income.id)
    ),
  ];
  const alreadyAllocated =
    (state.shiftIncomeAllocations || []).reduce(
      (sum, ledger) => sum + (ledger.allocations[shift.id] || 0),
      0
    ) / 100;
  const netExpected = shift.netAmount ?? shift.grossAmount;
  const taxVaultProvision =
    shift.taxBreakdown?.retainedAtSource === false
      ? shift.taxBreakdown.taxVaultProvision || 0
      : 0;
  const pendingAmount = Math.max(0, netExpected - alreadyAllocated);
  const isAnticipation = Boolean(
    actualReceivedDate && shift.estimatedPayDate && actualReceivedDate < shift.estimatedPayDate
  );

  const handleSelectIncome = (incomeId: string, date: string) => {
    setSelectedIncomeId(incomeId);
    setActualReceivedDate(date);
  };

  const handleConfirm = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      if (mode === 'anticipate_full') {
        if (!actualReceivedDate) {
          setError('Informe a data efetiva do recebimento.');
          setIsSubmitting(false);
          return;
        }
        await anticipateOrReconcileShift({
          shiftId: shift.id,
          paidDate: actualReceivedDate,
        });
      } else if (mode === 'csv_statement') {
        if (!selectedIncomeId) {
          setError('Selecione um crédito do extrato para vincular.');
          setIsSubmitting(false);
          return;
        }
        const value = allocationAmount ? Number(allocationAmount.replace(',', '.')) : undefined;
        if (value !== undefined && (!Number.isFinite(value) || value <= 0 || value > pendingAmount)) {
          setError('Informe um valor positivo até o saldo pendente.');
          setIsSubmitting(false);
          return;
        }
        reconcileShiftWithIncome(shift.id, selectedIncomeId, rememberPattern, value);
      } else if (mode === 'glosa') {
        if (!Number.isFinite(parsedGlosaGross) || parsedGlosaGross >= shift.grossAmount) {
          setError('Na glosa, informe o valor bruto realmente pago menor que o bruto original.');
          setIsSubmitting(false);
          return;
        }
        if (!disputeReason.trim()) {
          setError('Informe o motivo da glosa para auditoria e score do hospital.');
          setIsSubmitting(false);
          return;
        }
        await markShiftGlosa({
          shiftId: shift.id,
          actualPaidGross: parsedGlosaGross,
          paidDate: actualReceivedDate || todayIso,
          disputeReason: disputeReason.trim(),
        });
      } else if (mode === 'defaulted') {
        await markShiftDefaultedAction({
          shiftId: shift.id,
          reason: defaultReason.trim() || 'Calote confirmado pelo médico',
        });
      }
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir a conciliação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const partnerName = shift.partner === 'partner2' ? p2Name : p1Name;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Conciliar recebimento de plantão"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
    >
      <div className="bg-[#26292E] text-[#F4F5F7] rounded-[28px] max-w-xl w-full p-6 sm:p-7 shadow-2xl border border-[#383D47] my-8 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#383D47]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#F4F5F7] font-display">
                Conciliar Recebimento do Plantão
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Antecipação · Extrato CSV · Glosa parcial · Calote confirmado
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shift Summary */}
        <div className="mt-4 p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-2">
          <div className="flex justify-between items-start gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <PartnerMonogram
                  name={partnerName}
                  role={shift.partner === 'partner2' ? 'partner' : 'primary'}
                  size="xs"
                />
                <span className="text-xs font-semibold text-[#F4F5F7]">{partnerName}</span>
              </div>
              <h3 className="font-bold text-base text-[#F4F5F7]">{shift.hospitalName}</h3>
              <p className="text-xs text-[#9CA3AF] tabular-nums">
                {shift.title} · Realizado em{' '}
                {new Date(shift.dateWorked + 'T12:00:00').toLocaleDateString('pt-BR')} · Previsão{' '}
                {new Date(shift.estimatedPayDate + 'T12:00:00').toLocaleDateString('pt-BR')}
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs text-[#9CA3AF]">Líquido esperado</span>
              <p className="font-extrabold text-base text-[var(--accent-primary)] tabular-nums font-display">
                {formatCurrency(pendingAmount)}
              </p>
            </div>
          </div>
          <div className="pt-2 border-t border-[#383D47] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF] tabular-nums">
            <span>Bruto combinado: {formatCurrency(shift.grossAmount)}</span>
            {taxVaultProvision > 0 && (
              <span className="text-amber-300">
                Cofre da Receita blindado: {formatCurrency(taxVaultProvision)}
              </span>
            )}
          </div>
        </div>

        {/* 4 Flows Selector */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => setMode('anticipate_full')}
            className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'anticipate_full'
                ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>Recebi Antes</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('csv_statement')}
            className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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
            onClick={() => setMode('glosa')}
            className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'glosa'
                ? 'bg-amber-400 text-[#1E2024] border-amber-400'
                : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Com Glosa</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('defaulted')}
            className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'defaulted'
                ? 'bg-rose-500 text-white border-rose-500'
                : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
            }`}
          >
            <Ban className="w-3.5 h-3.5 shrink-0" />
            <span>Calote</span>
          </button>
        </div>

        {/* Mode 1: Recebi Antes / Pagamento Integral */}
        {mode === 'anticipate_full' && (
          <div className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="reconcile-paid-date"
                className="block text-xs font-semibold text-[#9CA3AF] mb-1"
              >
                Data do Recebimento Real (Caixa)
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 absolute left-3 top-3.5 text-[#9CA3AF]" />
                <input
                  id="reconcile-paid-date"
                  type="date"
                  value={actualReceivedDate}
                  onChange={(e) => setActualReceivedDate(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
            </div>

            {isAnticipation && (
              <div className="p-3 rounded-xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/30 text-xs text-[#F4F5F7]">
                <strong>Recebimento antecipado detectado:</strong> data escolhida anterior à previsão
                contratual ({new Date(shift.estimatedPayDate + 'T12:00:00').toLocaleDateString('pt-BR')}).
                A previsão original permanece registrada para auditoria do hospital.
              </div>
            )}

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Ao confirmar, entra exatamente{' '}
              <strong className="tabular-nums text-[var(--accent-primary)]">
                {formatCurrency(pendingAmount)}
              </strong>{' '}
              no seu <strong className="text-[#F4F5F7]">Livre na Conta Agora</strong>
              {taxVaultProvision > 0 ? (
                <>
                  {' '}e os{' '}
                  <strong className="tabular-nums text-amber-300">
                    {formatCurrency(taxVaultProvision)}
                  </strong>{' '}
                  do imposto ficam blindados no Cofre da Receita.
                </>
              ) : (
                '.'
              )}
            </p>
          </div>
        )}

        {/* Mode 2: Extrato CSV */}
        {mode === 'csv_statement' && (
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
                  Importe o CSV da conta ou selecione &ldquo;Recebi Antes&rdquo; acima para marcar como Pago.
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
                      <span className="font-bold text-sm text-[var(--accent-primary)] tabular-nums">
                        {formatCurrency(inc.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedIncomeId && (
              <>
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

                <div>
                  <label
                    htmlFor="shift-allocation-amount"
                    className="block text-xs font-semibold text-[#9CA3AF] mb-1.5"
                  >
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
                </div>
              </>
            )}
          </div>
        )}

        {/* Mode 3: Recebimento com Glosa */}
        {mode === 'glosa' && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="glosa-actual-gross"
                  className="block text-xs font-semibold text-[#9CA3AF] mb-1"
                >
                  Valor Bruto Recebido (R$)
                </label>
                <input
                  id="glosa-actual-gross"
                  type="number"
                  min="0"
                  max={shift.grossAmount}
                  step="0.01"
                  value={actualPaidGrossInput}
                  onChange={(e) => setActualPaidGrossInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label
                  htmlFor="glosa-paid-date"
                  className="block text-xs font-semibold text-[#9CA3AF] mb-1"
                >
                  Data do Repasse Parcial
                </label>
                <input
                  id="glosa-paid-date"
                  type="date"
                  value={actualReceivedDate}
                  onChange={(e) => setActualReceivedDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {glosaPreview && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 grid grid-cols-3 gap-2 text-xs tabular-nums">
                <div>
                  <span className="block text-[11px] text-[#9CA3AF]">Glosa Bruta</span>
                  <strong className="text-amber-300">
                    {formatCurrency(glosaPreview.glosaGrossAmount)}
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] text-[#9CA3AF]">Imposto Recalculado</span>
                  <strong className="text-[#F4F5F7]">
                    {formatCurrency(glosaPreview.actualBreakdown.totalDeductions || 0)}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="block text-[11px] text-[#9CA3AF]">Líquido Recebido</span>
                  <strong className="text-[var(--accent-primary)]">
                    {formatCurrency(glosaPreview.actualNetPaid)}
                  </strong>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="glosa-reason"
                className="block text-xs font-semibold text-[#9CA3AF] mb-1"
              >
                Motivo da Glosa / Divergência
              </label>
              <input
                id="glosa-reason"
                type="text"
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Ex: Corte de adicional noturno ou erro de faturamento"
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>
        )}

        {/* Mode 4: Calote Confirmado */}
        {mode === 'defaulted' && (
          <div className="mt-4 space-y-3">
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-rose-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Confirmar Calote (Inadimplência Definitiva)
              </p>
              <p className="text-[#D1D5DB] leading-relaxed">
                O plantão será removido do fluxo de caixa e dos recebíveis esperados, e o score de
                confiabilidade de <strong>{shift.hospitalName}</strong> será rebaixado automaticamente.
              </p>
            </div>
            <div>
              <label
                htmlFor="defaulted-reason"
                className="block text-xs font-semibold text-[#9CA3AF] mb-1"
              >
                Registro do ocorrido
              </label>
              <input
                id="defaulted-reason"
                type="text"
                value={defaultReason}
                onChange={(e) => setDefaultReason(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:border-rose-500"
              />
            </div>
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
            className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            Voltar
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleConfirm()}
            className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'defaulted'
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : mode === 'glosa'
                  ? 'bg-amber-400 text-[#1E2024] hover:brightness-105'
                  : 'bg-[var(--accent-primary)] text-[#1E2024] hover:brightness-105'
            }`}
          >
            {mode === 'defaulted' ? (
              <>
                <Ban className="w-4 h-4" />
                Marcar como Calote Confirmado
              </>
            ) : mode === 'glosa' ? (
              <>
                <AlertTriangle className="w-4 h-4" />
                Registrar Recebimento com Glosa
              </>
            ) : mode === 'csv_statement' ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Vincular e Marcar Pago
              </>
            ) : (
              <>
                <Zap className="w-4 h-4" />
                Confirmar Recebimento
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
