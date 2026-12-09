import { useDialogFocus } from '../../hooks/useDialogFocus';
import React, { useEffect, useState, useMemo } from 'react';
import {
  X,
  ArrowRight,
  ArrowLeft,
  Check,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { PaidBy, ShiftSector, MedicalShift, IncomeSourceClassification } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { migrateLegacyShiftAllocations } from '../../utils/shiftReconciliation';

interface IncomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDate?: string;
}

type IncomeTypeKey = 'salario' | 'plantao' | 'bonus' | 'extra' | 'restituicao' | 'outro';

export const IncomeModal: React.FC<IncomeModalProps> = ({ isOpen, onClose, defaultDate }) => {
  const {
    state,
    addIncome,
    registerIncomeWithReconciliation,
    addMedicalShift,
    triggerCelebration,
  } = useFinance();

  const [step, setStep] = useState<number>(1);
  const [amount, setAmount] = useState<string>('');
  const [recipient, setRecipient] = useState<PaidBy>('partner1');
  const [incomeType, setIncomeType] = useState<IncomeTypeKey>('salario');
  const [description, setDescription] = useState<string>('');
  const [successCelebration, setSuccessCelebration] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Medical Shift Integration State
  const [shiftReceiptMode, setShiftReceiptMode] = useState<'pending_shift' | 'new_shift'>('pending_shift');
  const [selectedPendingShiftId, setSelectedPendingShiftId] = useState<string>('');
  const [hospitalName, setHospitalName] = useState<string>('');
  const [shiftHours, setShiftHours] = useState<number>(12);
  const shiftSector: ShiftSector = 'porta';
  const [shiftDateWorked, setShiftDateWorked] = useState<string>(() =>
    defaultDate || new Date().toISOString().split('T')[0]
  );
  const [errorMsg, setErrorMsg] = useState<string>('');

  const dialogRef = useDialogFocus(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setAmount('');
    setRecipient('partner1');
    setIncomeType('salario');
    setDescription('');
    setHospitalName('');
    setShiftHours(12);
    setSelectedPendingShiftId('');
    setShiftReceiptMode('pending_shift');
    setShiftDateWorked(defaultDate || new Date().toISOString().split('T')[0]);
    setErrorMsg('');
    setSuccessCelebration(false);
    setIsSubmitting(false);
  }, [isOpen, defaultDate]);

  const pendingShifts = useMemo(() => {
    return (state.medicalShifts || []).filter(s => {
      if (s.status === 'received') return false;
      if (s.executionStatus === 'cancelled') return false;
      // Filtra por titular se o modal já definiu o parceiro (partner1 ou partner2)
      if (recipient === 'partner1' && s.partner !== 'partner1') return false;
      if (recipient === 'partner2' && s.partner !== 'partner2') return false;

      // Saldo derivado das alocações em centavos
      const ledgers = migrateLegacyShiftAllocations(
        state.medicalShifts || [],
        state.incomes || [],
        state.shiftIncomeAllocations || []
      );
      const receivedCents = ledgers.reduce(
        (sum, entry) => sum + (entry.allocations[s.id] || 0),
        0
      );
      const totalShiftCents = Math.round((s.netAmount ?? s.grossAmount) * 100);
      const outstandingCents = Math.max(0, totalShiftCents - receivedCents);
      return outstandingCents > 0;
    });
  }, [state.medicalShifts, state.incomes, state.shiftIncomeAllocations, recipient]);

  if (!isOpen) return null;

  const quickIncomeTypes: { key: IncomeTypeKey; label: string; emoji: string; desc: string }[] = [
    { key: 'salario', label: 'Salário Mensal', emoji: '💼', desc: 'Renda CLT ou pró-labore fixo' },
    { key: 'plantao', label: 'Plantão Médico', emoji: '🩺', desc: 'Plantão hospitalar ou cobertura' },
    { key: 'bonus', label: 'Bônus / PLR', emoji: '🎁', desc: 'Premiação ou participação nos lucros' },
    { key: 'extra', label: 'Trabalho Extra / Freela', emoji: '⚡', desc: 'Consultoria, parecer ou evento' },
    { key: 'restituicao', label: 'Restituição / Reembolso', emoji: '🏛️', desc: 'Imposto de renda ou convênio' },
    { key: 'outro', label: 'Outro Ganho', emoji: '✨', desc: 'Entrada avulsa ou rendimentos' },
  ];

  const handleSelectPendingShift = (shift: MedicalShift) => {
    setSelectedPendingShiftId(shift.id);
    const ledgers = migrateLegacyShiftAllocations(
      state.medicalShifts || [],
      state.incomes || [],
      state.shiftIncomeAllocations || []
    );
    const receivedCents = ledgers.reduce(
      (sum, entry) => sum + (entry.allocations[shift.id] || 0),
      0
    );
    const totalShiftCents = Math.round((shift.netAmount ?? shift.grossAmount) * 100);
    const outstandingCents = Math.max(0, totalShiftCents - receivedCents);
    const val = outstandingCents / 100;

    setAmount(val.toString());
    setHospitalName(shift.hospitalName);
    setShiftHours(shift.durationHours);
    setShiftDateWorked(shift.dateWorked);
    setDescription(`Plantão ${shift.hospitalName} (${shift.durationHours}h)`);
    if (shift.partner) {
      setRecipient(shift.partner);
    }
  };

  const handleNext = () => {
    setErrorMsg('');
    if (step === 1) {
      const val = parseFloat(amount.replace(',', '.'));
      if (!Number.isFinite(val) || val <= 0) {
        setErrorMsg('Informe um valor válido maior que zero.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    } else if (step === 3) {
      handleSave();
    }
  };

  const handleSave = () => {
    if (isSubmitting) return;
    setErrorMsg('');
    setIsSubmitting(true);

    const numAmount = parseFloat(amount.replace(',', '.'));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setErrorMsg('Informe um valor válido maior que zero.');
      setIsSubmitting(false);
      return;
    }

    try {

    const partnerName =
      recipient === 'partner1'
        ? state.profile.partner1Name
        : recipient === 'partner2'
        ? state.profile.partner2Name
        : 'Casal';

    const today = defaultDate || new Date().toISOString().split('T')[0];
    const canonicalIncomeId = `inc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (incomeType === 'plantao') {
      const finalHosp = hospitalName.trim() || 'Hospital Geral';
      const finalDesc = description.trim() || `Plantão ${finalHosp} (${shiftHours}h) - ${partnerName}`;
      const shiftPartner: 'partner1' | 'partner2' =
        recipient === 'partner2' ? 'partner2' : 'partner1';

      if (shiftReceiptMode === 'pending_shift' && selectedPendingShiftId) {
        // Conciliação atômica consistente com identidade canônica única
        registerIncomeWithReconciliation(
          {
            id: canonicalIncomeId,
            description: finalDesc,
            amount: numAmount,
            date: today,
            recipient: shiftPartner,
            type: 'extra',
            classification: 'pj_gross',
            linkedShiftId: selectedPendingShiftId,
          },
          selectedPendingShiftId,
          numAmount,
          false
        );
      } else {
        // Novo plantão criado e quitado com a mesma identidade
        const newShiftId = `shift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        addMedicalShift({
          id: newShiftId,
          partner: shiftPartner,
          title: `Plantão ${finalHosp}`,
          hospitalName: finalHosp,
          sector: shiftSector,
          contractType: 'pj_privado',
          dateWorked: shiftDateWorked || today,
          durationHours: shiftHours,
          grossAmount: numAmount,
          netAmount: numAmount,
          estimatedPayDate: today,
          actualPayDate: today,
          status: 'received',
          linkedIncomeId: canonicalIncomeId,
          linkedIncomeDescription: finalDesc,
        });

        registerIncomeWithReconciliation(
          {
            id: canonicalIncomeId,
            description: finalDesc,
            amount: numAmount,
            date: today,
            recipient: shiftPartner,
            type: 'extra',
            classification: 'pj_gross',
            linkedShiftId: newShiftId,
          },
          newShiftId,
          numAmount,
          false
        );
      }
    } else {
      const typeObj = quickIncomeTypes.find(t => t.key === incomeType);
      const finalDesc = description.trim() || `${typeObj?.label || 'Entrada'} (${partnerName})`;

      let classification: IncomeSourceClassification | undefined = 'pf_net';
      if (incomeType === 'restituicao') {
        classification = 'reimbursement';
      } else if (incomeType === 'outro') {
        classification = undefined;
      }

      addIncome({
        id: canonicalIncomeId,
        description: finalDesc,
        amount: numAmount,
        date: today,
        recipient,
        type: incomeType, // Preserva tipo exato (salario, bonus, extra, restituicao, outro)
        classification,
      });
    }

    setSuccessCelebration(true);
    triggerCelebration();

    setTimeout(() => {
      setSuccessCelebration(false);
      setIsSubmitting(false);
      handleReset();
      onClose();
    }, 1300);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível registrar esta entrada.'
      );
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setStep(1);
    setAmount('');
    setRecipient('partner1');
    setDescription('');
    setHospitalName('');
    setShiftHours(12);
    setSelectedPendingShiftId('');
    setIncomeType('salario');
    setShiftReceiptMode('pending_shift');
    setShiftDateWorked(defaultDate || new Date().toISOString().split('T')[0]);
    setErrorMsg('');
  };

  const handleClose = () => {
    if (isSubmitting) return;
    handleReset();
    onClose();
  };

  const p1Name = state.profile.partner1Name || 'Pessoa 1';
  const p2Name = state.profile.partner2Name || 'Pessoa 2';

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Registrar receita ou plantão"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E2024]/80 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="absolute inset-0" onClick={handleClose} />

      <div className="relative z-10 w-full max-w-lg bg-[#26292E] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden flex flex-col max-h-[92vh] text-[#F4F5F7] transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-[#383D47] bg-[#1E2024] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] flex items-center justify-center text-base font-bold shrink-0">
              💰
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#F4F5F7] text-sm sm:text-base font-display truncate">
                {incomeType === 'plantao' ? 'Registrar Recebimento de Plantão' : 'Registrar Entrada'}
              </h3>
              <p className="text-[11px] text-[#9CA3AF] tabular-nums">Passo {step} de 3</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="w-10 h-10 rounded-2xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors shrink-0 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 flex flex-col justify-center">
          {successCelebration ? (
            <div className="py-12 flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-full bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] flex items-center justify-center mb-4">
                <Check className="w-8 h-8 stroke-[3]" />
              </div>
              <h3 className="text-2xl font-bold text-[#F4F5F7] mb-2 font-display">
                {incomeType === 'plantao' ? 'Plantão Recebido & Conciliado!' : 'Entrada Registrada!'}
              </h3>
              <p className="text-[#9CA3AF] text-sm max-w-xs tabular-nums">
                {formatCurrency(parseFloat(amount.replace(',', '.')) || 0)} somados ao orçamento do casal!
              </p>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)]">
                <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                {incomeType === 'plantao'
                  ? 'Aba de plantões atualizada automaticamente'
                  : 'Mais tranquilidade para o mês do casal'}
              </div>
            </div>
          ) : (
            <>
              {/* STEP 1: Quanto entrou? */}
              {step === 1 && (
                <div className="space-y-6">
                  <div className="text-center">
                    <span className="text-xs font-semibold text-[var(--accent-primary)] uppercase tracking-wider">
                      Passo 1
                    </span>
                    <h2 className="text-2xl font-bold text-[#F4F5F7] mt-1 font-display">
                      Quanto entrou na conta?
                    </h2>
                    <p className="text-xs text-[#9CA3AF] mt-1">
                      Digite o valor líquido que caiu no extrato
                    </p>
                  </div>

                  <div className="relative max-w-xs mx-auto">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-[#6B7280]">
                      R$
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      autoFocus
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleNext()}
                      placeholder="0,00"
                      className="w-full pl-14 pr-4 py-4 text-3xl font-extrabold text-[#F4F5F7] placeholder:text-[#6B7280] bg-[#2F333A] border border-[#383D47] rounded-2xl text-center focus:outline-none focus:border-[var(--accent-primary)] transition-all tabular-nums"
                    />
                  </div>

                  {/* Suggestions for salaries */}
                  <div className="flex flex-wrap justify-center gap-2">
                    {state.profile.partner1Income > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAmount(state.profile.partner1Income.toString());
                          setRecipient('partner1');
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-xs font-semibold text-[#F4F5F7] transition-colors cursor-pointer tabular-nums"
                      >
                        Salário {p1Name} ({formatCurrency(state.profile.partner1Income)})
                      </button>
                    )}
                    {state.profile.partner2Income > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAmount(state.profile.partner2Income.toString());
                          setRecipient('partner2');
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[var(--accent-secondary)] hover:text-[var(--accent-secondary)] text-xs font-semibold text-[#F4F5F7] transition-colors cursor-pointer tabular-nums"
                      >
                        Salário {p2Name} ({formatCurrency(state.profile.partner2Income)})
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 2: De quem foi? */}
              {step === 2 && (
                <div className="space-y-5">
                  <div className="text-center">
                    <span className="text-xs font-semibold text-[var(--accent-primary)] uppercase tracking-wider">
                      Passo 2
                    </span>
                    <h2 className="text-2xl font-bold text-[#F4F5F7] mt-1 font-display">
                      De quem é esse dinheiro?
                    </h2>
                    <p className="text-xs text-[#9CA3AF] mt-1">
                      Quem recebeu essa entrada no extrato?
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 max-w-md mx-auto w-full">
                    <button
                      type="button"
                      onClick={() => setRecipient('partner1')}
                      className={`flex flex-col items-center p-4 rounded-2xl border transition-all cursor-pointer ${
                        recipient === 'partner1'
                          ? 'border-[var(--partner-a-color,var(--accent-primary))] bg-[var(--partner-a-color,var(--accent-primary))]/10'
                          : 'border-[#383D47] bg-[#2F333A] hover:border-[#4A515E]'
                      }`}
                    >
                      <span className="w-12 h-12 rounded-full bg-[var(--partner-a-color,var(--accent-primary))]/20 text-[var(--partner-a-color,var(--accent-primary))] flex items-center justify-center font-bold text-lg mb-2">
                        {p1Name[0]}
                      </span>
                      <span className="font-bold text-[#F4F5F7] text-sm truncate max-w-full">
                        {p1Name}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRecipient('partner2')}
                      className={`flex flex-col items-center p-4 rounded-2xl border transition-all cursor-pointer ${
                        recipient === 'partner2'
                          ? 'border-[var(--partner-b-color,var(--accent-secondary))] bg-[var(--partner-b-color,var(--accent-secondary))]/15'
                          : 'border-[#383D47] bg-[#2F333A] hover:border-[#4A515E]'
                      }`}
                    >
                      <span className="w-12 h-12 rounded-full bg-[var(--partner-b-color,var(--accent-secondary))]/20 text-[var(--partner-b-color,var(--accent-secondary))] flex items-center justify-center font-bold text-lg mb-2">
                        {p2Name[0]}
                      </span>
                      <span className="font-bold text-[#F4F5F7] text-sm truncate max-w-full">
                        {p2Name}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRecipient('both')}
                      className={`flex flex-col items-center p-4 rounded-2xl border transition-all cursor-pointer ${
                        recipient === 'both'
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                          : 'border-[#383D47] bg-[#2F333A] hover:border-[#4A515E]'
                      }`}
                    >
                      <span className="w-12 h-12 rounded-full bg-[var(--accent-secondary)]/15 text-[#F4F5F7] flex items-center justify-center font-bold text-lg mb-2">
                        💑
                      </span>
                      <span className="font-bold text-[#F4F5F7] text-sm">
                        Ambos / Conjunto
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: Qual o motivo & Integração de Plantões */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="text-center">
                    <span className="text-xs font-semibold text-[var(--accent-primary)] uppercase tracking-wider">
                      Passo 3
                    </span>
                    <h2 className="text-2xl font-bold text-[#F4F5F7] mt-1 font-display">
                      Qual a origem do recebimento?
                    </h2>
                    <p className="text-xs text-[#9CA3AF] mt-1">
                      Identifique a fonte para categorizar e conciliar
                    </p>
                  </div>

                  {/* Income Types Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-md mx-auto w-full">
                    {quickIncomeTypes.map(item => {
                      const isSelected = incomeType === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setIncomeType(item.key)}
                          className={`flex flex-col items-start p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                              : 'border-[#383D47] bg-[#2F333A] hover:border-[#4A515E]'
                          }`}
                        >
                          <span className="text-2xl mb-1">{item.emoji}</span>
                          <span className="font-bold text-[#F4F5F7] text-xs leading-tight">
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* PLANTÃO MÉDICO INTEGRATION SUB-PANEL */}
                  {incomeType === 'plantao' && (
                    <div className="p-4 rounded-2xl bg-[#2F333A] border border-[var(--accent-primary)]/30 space-y-3.5 max-w-md mx-auto w-full animate-in fade-in">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--accent-primary)]">
                          <Stethoscope className="w-4 h-4 text-[var(--accent-primary)]" />
                          <span>Sincronização com a Aba de Plantões</span>
                        </div>
                        <span className="text-[10px] font-bold text-[#9CA3AF]">
                          Integração Total
                        </span>
                      </div>

                      {/* Mode Segmented Control: Pendente vs Novo */}
                      <div className="grid grid-cols-2 p-1 bg-[#1E2024] rounded-xl border border-[#383D47] text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => setShiftReceiptMode('pending_shift')}
                          className={`py-1.5 rounded-lg transition-all cursor-pointer tabular-nums ${
                            shiftReceiptMode === 'pending_shift'
                              ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                              : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                          }`}
                        >
                          Baixar Plantão Pendente ({pendingShifts.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setShiftReceiptMode('new_shift')}
                          className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                            shiftReceiptMode === 'new_shift'
                              ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                              : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                          }`}
                        >
                          Novo Plantão e Quitar
                        </button>
                      </div>

                      {shiftReceiptMode === 'pending_shift' ? (
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-[#9CA3AF] block">
                            Selecione o plantão para dar baixa:
                          </label>
                          {pendingShifts.length > 0 ? (
                            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                              {pendingShifts.map(shift => {
                                const isSelected = selectedPendingShiftId === shift.id;
                                return (
                                  <button
                                    key={shift.id}
                                    type="button"
                                    onClick={() => handleSelectPendingShift(shift)}
                                    className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between text-xs transition-all cursor-pointer ${
                                      isSelected
                                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                                        : 'border-[#383D47] bg-[#26292E] hover:border-[#4A515E]'
                                    }`}
                                  >
                                    <div>
                                      <div className="font-extrabold text-[#F4F5F7] flex items-center gap-1.5">
                                        <span>{shift.hospitalName}</span>
                                        <span className="text-[10px] text-[#9CA3AF] tabular-nums">
                                          · {shift.durationHours}h
                                        </span>
                                      </div>
                                      <span className="text-[10px] text-[#9CA3AF] tabular-nums">
                                        Trabalhado em {shift.dateWorked}
                                      </span>
                                    </div>
                                    <div className="text-right">
                                      <span className="font-bold text-[var(--accent-primary)] block tabular-nums">
                                        {formatCurrency(shift.netAmount ?? shift.grossAmount)}
                                      </span>
                                      {isSelected && (
                                        <span className="text-[10px] font-black text-[var(--accent-primary)] flex items-center justify-end gap-0.5">
                                          <Check className="w-3 h-3 stroke-[3]" /> Selecionado
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47] text-center">
                              <p className="text-xs text-[#9CA3AF]">
                                Nenhum plantão pendente no momento.
                              </p>
                              <button
                                type="button"
                                onClick={() => setShiftReceiptMode('new_shift')}
                                className="text-xs text-[var(--accent-primary)] font-bold hover:underline mt-1 cursor-pointer"
                              >
                                Cadastrar novo plantão agora
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div>
                            <label className="text-[11px] font-bold text-[#9CA3AF] block mb-1">
                              Nome do Hospital / Serviço
                            </label>
                            <input
                              type="text"
                              value={hospitalName}
                              onChange={e => setHospitalName(e.target.value)}
                              placeholder="Ex: Hospital Samaritano, UPA Central..."
                              className="w-full px-3 py-2 text-xs font-bold rounded-xl bg-[#26292E] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent-primary)]"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] font-bold text-[#9CA3AF] block mb-1">
                                Carga Horária
                              </label>
                              <div className="grid grid-cols-3 gap-1">
                                {[6, 12, 24].map(h => (
                                  <button
                                    key={h}
                                    type="button"
                                    onClick={() => setShiftHours(h)}
                                    className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums ${
                                      shiftHours === h
                                        ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                                        : 'bg-[#26292E] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]'
                                    }`}
                                  >
                                    {h}h
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div>
                              <label className="text-[11px] font-bold text-[#9CA3AF] block mb-1">
                                Data do Plantão
                              </label>
                              <input
                                type="date"
                                value={shiftDateWorked}
                                onChange={e => setShiftDateWorked(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs font-bold rounded-xl bg-[#26292E] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Standard Description input */}
                  {incomeType !== 'plantao' && (
                    <div className="max-w-md mx-auto w-full pt-1">
                      <label className="text-[11px] font-bold text-[#9CA3AF] block mb-1">
                        Descrição / Detalhe
                      </label>
                      <input
                        type="text"
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        placeholder="Ex: Salário mensal, Restituição IRPF..."
                        className="w-full px-4 py-2.5 text-xs font-medium text-[#F4F5F7] placeholder:text-[#6B7280] bg-[#2F333A] border border-[#383D47] rounded-xl focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <p
                  role="alert"
                  className="mt-4 max-w-md mx-auto w-full p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300 text-center"
                >
                  {errorMsg}
                </p>
              )}
            </>
          )}
        </div>

        {/* Footer Navigation */}
        {!successCelebration && (
          <div className="flex items-center justify-between px-6 py-4 bg-[#1E2024] border-t border-[#383D47]">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(prev => prev - 1)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] font-semibold text-xs transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2.5 rounded-xl text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] text-xs font-semibold transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              disabled={step === 1 && (!amount || parseFloat(amount.replace(',', '.')) <= 0)}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] font-semibold text-xs shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer"
            >
              {step === 3 ? (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Concluir Entrada</span>
                </>
              ) : (
                <>
                  <span>Avançar</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
