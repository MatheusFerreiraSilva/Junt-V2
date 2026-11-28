import { useDialogFocus } from '../../hooks/useDialogFocus';
import React, { useState } from 'react';
import {
  X,
  Stethoscope,
  Building2,
  Clock,
  Calendar,
  DollarSign,
  Briefcase,
  Trash2,
  CheckCircle,
  AlertTriangle,
  Percent,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  MedicalShift,
  MedicalShiftPreset,
  MedicalShiftStatusV2,
  ShiftContractType,
  ShiftSector,
} from '../../types/finance';
import {
  SECTOR_CONFIG,
  CONTRACT_CONFIG,
  calculateEstimatedPayDate,
  calculateShiftNetAmount,
  checkShiftOverlap,
} from '../../utils/shiftsEngine';
import { formatCurrency } from '../../utils/formatters';

interface MedicalShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  shiftToEdit?: MedicalShift | null;
}

export const MedicalShiftModal: React.FC<MedicalShiftModalProps> = ({
  isOpen,
  onClose,
  shiftToEdit,
}) => {
  const {
    state,
    householdConfig,
    medicalShiftPresets,
    addMedicalShift,
    updateMedicalShift,
    markShiftAsReceivedDirectly,
    addShiftPreset,
    deleteShiftPreset,
  } = useFinance();

  const p1Name = state?.profile?.partner1Name || 'Parceiro 1';
  const p2Name =
    !state?.profile?.partner2Name || state.profile.partner2Name === 'Aguardando Par...'
      ? 'Parceiro 2'
      : state.profile.partner2Name;

  const todayIso = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);

  const initialLifecycle = (): MedicalShiftStatusV2 => {
    if (shiftToEdit?.status === 'received') return 'paid';
    if (shiftToEdit?.executionStatus === 'performed') return 'pending_payment';
    if (shiftToEdit && shiftToEdit.dateWorked <= todayIso) return 'pending_payment';
    return 'scheduled';
  };

  const initialTaxPercent = (() => {
    if (shiftToEdit && shiftToEdit.grossAmount > 0 && shiftToEdit.netAmount !== undefined) {
      const diff = shiftToEdit.grossAmount - shiftToEdit.netAmount;
      if (diff > 0) {
        return Number(((diff / shiftToEdit.grossAmount) * 100).toFixed(1));
      }
    }
    return Number(((householdConfig?.defaultShiftTaxRate ?? 0) * 100).toFixed(1));
  })();

  const [partner, setPartner] = useState<'partner1' | 'partner2'>(
    shiftToEdit ? shiftToEdit.partner : 'partner1'
  );
  const [title, setTitle] = useState<string>(shiftToEdit?.title || '');
  const [lifecycleStatus, setLifecycleStatus] = useState<MedicalShiftStatusV2>(initialLifecycle);
  const [dateWorked, setDateWorked] = useState<string>(
    shiftToEdit ? shiftToEdit.dateWorked : todayIso
  );
  const [durationHours, setDurationHours] = useState<number>(
    shiftToEdit ? shiftToEdit.durationHours : 12
  );
  const [sector, setSector] = useState<ShiftSector>(
    shiftToEdit ? shiftToEdit.sector : 'porta'
  );
  const [hospitalName, setHospitalName] = useState<string>(
    shiftToEdit ? shiftToEdit.hospitalName : ''
  );
  const [contractType, setContractType] = useState<ShiftContractType>(
    shiftToEdit ? shiftToEdit.contractType : 'pj_oss'
  );
  const [grossAmount, setGrossAmount] = useState<string>(
    shiftToEdit ? shiftToEdit.grossAmount.toString() : ''
  );
  const [taxRatePercent, setTaxRatePercent] = useState<string>(String(initialTaxPercent));
  const [estimatedDelayDays, setEstimatedDelayDays] = useState<number>(
    CONTRACT_CONFIG.pj_oss.typicalDays
  );
  const [customPayDate, setCustomPayDate] = useState<string>(
    shiftToEdit ? shiftToEdit.estimatedPayDate : ''
  );
  const [paidAtDate, setPaidAtDate] = useState<string>(
    shiftToEdit?.actualPayDate || todayIso
  );
  const [notes, setNotes] = useState<string>(shiftToEdit?.notes || '');
  const [startTime, setStartTime] = useState<string>(shiftToEdit?.startTime || '');
  const [endTime, setEndTime] = useState<string>(shiftToEdit?.endTime || '');
  const [commuteMinutes, setCommuteMinutes] = useState<string>(
    shiftToEdit?.commuteMinutes !== undefined ? shiftToEdit.commuteMinutes.toString() : ''
  );
  const [saveAsPreset, setSaveAsPreset] = useState<boolean>(false);
  const [presetTitle, setPresetTitle] = useState<string>('');
  const [showPresetManager, setShowPresetManager] = useState<boolean>(false);
  const [validationError, setValidationError] = useState('');

  const dialogRef = useDialogFocus(isOpen, onClose);

  const isCrossMidnight = Boolean(startTime && endTime && endTime <= startTime);
  const parsedCommute = commuteMinutes ? parseInt(commuteMinutes, 10) : undefined;
  const parsedGross = parseFloat(grossAmount) || 0;
  const parsedTaxRate = Math.min(100, Math.max(0, parseFloat(taxRatePercent.replace(',', '.')) || 0)) / 100;
  const calculatedNet = calculateShiftNetAmount(parsedGross, parsedTaxRate);
  const taxReservedAmount = Math.max(0, parsedGross - calculatedNet);
  const hourlyNetRate = durationHours > 0 ? calculatedNet / durationHours : 0;
  const calculatedPayDate =
    customPayDate || calculateEstimatedPayDate(dateWorked, estimatedDelayDays);

  const executionStatus: NonNullable<MedicalShift['executionStatus']> =
    lifecycleStatus === 'scheduled' ? 'scheduled' : 'performed';

  const overlapWarning = React.useMemo(() => {
    if (!dateWorked || !startTime || !endTime) return null;
    const tempShift: MedicalShift = {
      id: shiftToEdit?.id || 'temp-id',
      partner,
      title: title || 'Plantão',
      hospitalName: hospitalName || 'Hospital',
      sector,
      contractType,
      dateWorked,
      durationHours,
      grossAmount: parsedGross,
      netAmount: calculatedNet,
      estimatedPayDate: calculatedPayDate,
      status: lifecycleStatus === 'paid' ? 'received' : 'pending',
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      commuteMinutes: parsedCommute,
      timePrecision: 'exact',
      executionStatus,
    };

    const otherShifts = (state.medicalShifts || []).filter(
      s => s.id !== (shiftToEdit?.id || 'temp-id')
    );
    for (const other of otherShifts) {
      const res = checkShiftOverlap(tempShift, other, true);
      if (res.overlaps) {
        return res.reason || 'Conflito de horário detectado com outro plantão.';
      }
    }
    return null;
  }, [
    shiftToEdit,
    partner,
    title,
    hospitalName,
    sector,
    contractType,
    dateWorked,
    durationHours,
    parsedGross,
    calculatedNet,
    calculatedPayDate,
    lifecycleStatus,
    startTime,
    endTime,
    parsedCommute,
    executionStatus,
    state.medicalShifts,
  ]);

  if (!isOpen) return null;

  const applyPreset = (preset: MedicalShiftPreset) => {
    setHospitalName(preset.hospitalName);
    setSector(preset.sector);
    setContractType(preset.contractType);
    setDurationHours(preset.defaultDurationHours);
    setGrossAmount(preset.defaultGrossAmount.toString());
    setEstimatedDelayDays(preset.typicalPayDelayDays);
    setTitle(preset.name);
    setCustomPayDate(
      calculateEstimatedPayDate(dateWorked, preset.typicalPayDelayDays)
    );
  };

  const handleContractChange = (newContract: ShiftContractType) => {
    setContractType(newContract);
    const typical = CONTRACT_CONFIG[newContract].typicalDays;
    setEstimatedDelayDays(typical);
    setCustomPayDate(calculateEstimatedPayDate(dateWorked, typical));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !hospitalName.trim() ||
      !Number.isFinite(parsedGross) ||
      parsedGross <= 0 ||
      !Number.isFinite(durationHours) ||
      durationHours <= 0 ||
      durationHours > 168 ||
      !Number.isFinite(estimatedDelayDays) ||
      estimatedDelayDays < 0 ||
      estimatedDelayDays > 3650 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dateWorked) ||
      Number.isNaN(new Date(dateWorked + 'T12:00:00').getTime()) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(calculatedPayDate) ||
      Number.isNaN(new Date(calculatedPayDate + 'T12:00:00').getTime())
    ) {
      setValidationError('Confira hospital, valor, duração e datas antes de salvar.');
      return;
    }

    if (lifecycleStatus === 'pending_payment' && dateWorked > todayIso) {
      setValidationError('Um plantão com data futura deve ficar como Agendado.');
      return;
    }

    if (lifecycleStatus === 'paid' && !/^\d{4}-\d{2}-\d{2}$/.test(paidAtDate)) {
      setValidationError('Informe a data de recebimento efetivo para marcar como Pago.');
      return;
    }

    setValidationError('');

    const finalTitle =
      title.trim() || `${hospitalName.trim()} (${durationHours}h)`;

    const scheduleData = {
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      commuteMinutes: parsedCommute,
      timePrecision: (startTime && endTime ? 'exact' : 'date_only') as 'exact' | 'date_only',
    };

    if (shiftToEdit) {
      updateMedicalShift(shiftToEdit.id, {
        partner,
        executionStatus,
        title: finalTitle,
        dateWorked,
        durationHours,
        sector,
        hospitalName: hospitalName.trim(),
        contractType,
        grossAmount: parsedGross,
        netAmount: calculatedNet,
        estimatedPayDate: calculatedPayDate,
        actualPayDate: lifecycleStatus === 'paid' ? paidAtDate : undefined,
        status: lifecycleStatus === 'paid' ? 'received' : 'pending',
        notes: notes.trim() || undefined,
        ...scheduleData,
      });
      if (lifecycleStatus === 'paid' && shiftToEdit.status !== 'received') {
        markShiftAsReceivedDirectly(shiftToEdit.id, paidAtDate, true);
      }
    } else {
      const created = addMedicalShift({
        partner,
        executionStatus,
        title: finalTitle,
        dateWorked,
        durationHours,
        sector,
        hospitalName: hospitalName.trim(),
        contractType,
        grossAmount: parsedGross,
        netAmount: calculatedNet,
        estimatedPayDate: calculatedPayDate,
        actualPayDate: lifecycleStatus === 'paid' ? paidAtDate : undefined,
        status: lifecycleStatus === 'paid' ? 'received' : 'pending',
        notes: notes.trim() || undefined,
        ...scheduleData,
      });

      if (lifecycleStatus === 'paid') {
        markShiftAsReceivedDirectly(created.id, paidAtDate, true);
      }

      if (saveAsPreset && (presetTitle.trim() || hospitalName.trim())) {
        addShiftPreset({
          name: presetTitle.trim() || `${hospitalName.trim()} (${durationHours}h)`,
          hospitalName: hospitalName.trim(),
          sector,
          contractType,
          defaultDurationHours: durationHours,
          defaultGrossAmount: parsedGross,
          typicalPayDelayDays: estimatedDelayDays,
        });
      }
    }

    onClose();
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Plantão médico"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
    >
      <div className="bg-[#26292E] text-[#F4F5F7] rounded-[28px] max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-[#383D47] my-8 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#383D47]">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] flex items-center justify-center">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#F4F5F7] font-display">
                {shiftToEdit ? 'Editar Plantão Médico' : 'Cadastrar Plantão Médico'}
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Competência vs Caixa · Reserva fiscal · R$/hora líquida
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Presets Carousel (only for new shifts) */}
        {!shiftToEdit && (
          <div className="mt-4 pt-1 pb-2">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider">
                Modelos Rápidos (1-Clique)
              </span>
              <button
                type="button"
                onClick={() => setShowPresetManager(!showPresetManager)}
                className="text-xs text-[var(--accent-primary)] hover:underline font-medium cursor-pointer"
              >
                {showPresetManager ? 'Ocultar Modelos' : 'Gerenciar Modelos'}
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
              {(medicalShiftPresets || []).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="shrink-0 px-3 py-2 rounded-xl text-left bg-[#1E2024] border border-[#383D47] hover:border-[var(--accent-primary)] transition-all text-xs group cursor-pointer"
                >
                  <p className="font-semibold text-[#F4F5F7] group-hover:text-[var(--accent-primary)]">
                    {preset.name}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                    {formatCurrency(preset.defaultGrossAmount)} · {preset.defaultDurationHours}h
                  </p>
                </button>
              ))}
            </div>

            {showPresetManager && (
              <div className="mt-2 p-3 bg-[#1E2024] rounded-xl border border-[#383D47] text-xs space-y-2">
                <p className="font-medium text-[#9CA3AF]">
                  Modelos Salvos:
                </p>
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {(medicalShiftPresets || []).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between py-1.5 px-2.5 bg-[#26292E] border border-[#383D47] rounded-lg"
                    >
                      <span className="text-[#F4F5F7]">
                        <strong>{p.name}</strong> — {p.hospitalName} ({p.defaultDurationHours}h)
                      </span>
                      {(medicalShiftPresets || []).length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteShiftPreset(p.id)}
                          className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {validationError && (
          <p role="alert" className="mt-4 p-3 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-200 font-semibold">
            {validationError}
          </p>
        )}

        {/* Shift Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Status v2.3: Competencia vs Caixa */}
          <div>
            <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
              Ciclo de Vida (Competência vs Caixa)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'scheduled' as const, label: 'Agendado', sub: 'Não entra no caixa' },
                { key: 'pending_payment' as const, label: 'Realizado / A Receber', sub: 'Card A Receber' },
                { key: 'paid' as const, label: 'Pago (No Caixa)', sub: 'Entra na Cascata' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setLifecycleStatus(opt.key)}
                  className={`min-h-[44px] p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    lifecycleStatus === opt.key
                      ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                      : 'bg-[#1E2024] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                  }`}
                >
                  <span className="block text-[11px] font-bold leading-tight">{opt.label}</span>
                  <span className="block text-[10px] opacity-80 mt-0.5">{opt.sub}</span>
                </button>
              ))}
            </div>
          </div>

          {lifecycleStatus === 'paid' && (
            <div className="p-3 rounded-xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/30">
              <label htmlFor="shift-paid-at" className="block text-xs font-semibold text-[var(--accent-primary)] mb-1">
                Data Efetiva do Pagamento (Caixa)
              </label>
              <input
                id="shift-paid-at"
                type="date"
                value={paidAtDate}
                onChange={(e) => setPaidAtDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
          )}

          {/* Partner Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
              Médico(a) Responsável
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPartner('partner1')}
                className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  partner === 'partner1'
                    ? 'text-[#1E2024] border-transparent'
                    : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                }`}
                style={partner === 'partner1' ? { backgroundColor: 'var(--partner-a-color, var(--accent-primary))' } : undefined}
              >
                <span>👨‍⚕️</span> {p1Name}
              </button>
              <button
                type="button"
                onClick={() => setPartner('partner2')}
                className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  partner === 'partner2'
                    ? 'text-[#F4F5F7] border-transparent'
                    : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                }`}
                style={partner === 'partner2' ? { backgroundColor: 'var(--partner-b-color, var(--accent-secondary))' } : undefined}
              >
                <span>👩‍⚕️</span> {p2Name}
              </button>
            </div>
          </div>

          {/* Hospital / Unit Name */}
          <div>
            <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
              Hospital ou Unidade de Saúde
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 absolute left-3 top-3.5 text-[#9CA3AF]" />
              <input
                type="text"
                required
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                placeholder="Ex: UPA Marechal Hermes, Hospital Barra D'Or, Samaritano"
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          {/* Sector & Duration in 2 cols */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                Setor / Atuação Clínica
              </label>
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value as ShiftSector)}
                className="w-full min-h-[44px] py-2 px-3 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
              >
                {(Object.keys(SECTOR_CONFIG) as ShiftSector[]).map((secKey) => (
                  <option key={secKey} value={secKey}>
                    {SECTOR_CONFIG[secKey].emoji} {SECTOR_CONFIG[secKey].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                Duração do Plantão (Horas)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[6, 12, 24].map((hours) => (
                  <button
                    key={hours}
                    type="button"
                    onClick={() => setDurationHours(hours)}
                    className={`min-h-[44px] py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer tabular-nums ${
                      durationHours === hours
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {hours}h
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Date, Gross Amount & Tax Reserve */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                Data do Plantão
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 absolute left-3 top-3.5 text-[#6B7280]" />
                <input
                  type="date"
                  required
                  value={dateWorked}
                  onChange={(e) => {
                    setDateWorked(e.target.value);
                    setCustomPayDate(
                      calculateEstimatedPayDate(e.target.value, estimatedDelayDays)
                    );
                  }}
                  className="w-full min-h-[44px] pl-9 pr-2 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                Valor Bruto (R$)
              </label>
              <div className="relative">
                <DollarSign className="w-4 h-4 absolute left-3 top-3.5 text-[#6B7280]" />
                <input
                  type="number"
                  step="0.01"
                  required
                  value={grossAmount}
                  onChange={(e) => setGrossAmount(e.target.value)}
                  placeholder="1600"
                  className="w-full min-h-[44px] pl-9 pr-2 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="shift-tax-rate" className="block text-xs font-semibold text-[#9CA3AF] mb-1">
                Imposto PJ/RPA (%)
              </label>
              <div className="relative">
                <Percent className="w-4 h-4 absolute left-3 top-3.5 text-[#6B7280]" />
                <input
                  id="shift-tax-rate"
                  type="number"
                  min="0"
                  max="50"
                  step="0.5"
                  value={taxRatePercent}
                  onChange={(e) => setTaxRatePercent(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[44px] pl-9 pr-2 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Net vs Gross Live Preview */}
          <div className="p-3.5 rounded-xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/25 text-xs space-y-1">
            <div className="flex items-center justify-between text-[#F4F5F7]">
              <span className="font-semibold">Valor Líquido para Cascata</span>
              <span className="font-extrabold text-sm text-[var(--accent-primary)] tabular-nums">
                {formatCurrency(calculatedNet)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#9CA3AF] tabular-nums">
              <span>
                Bruto {formatCurrency(parsedGross)} · Reserva Fiscal {formatCurrency(taxReservedAmount)}
              </span>
              <span>{formatCurrency(hourlyNetRate)} / hora líquida</span>
            </div>
          </div>

          {/* Horários & Planejamento de Escala */}
          <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F5F7]">
                <Clock className="w-4 h-4 text-[var(--accent-primary)]" />
                Horário e Deslocamento (Agenda)
              </div>
              {isCrossMidnight && (
                <span className="text-[11px] text-[var(--accent-secondary)] font-semibold">
                  Vira a noite (+1 dia)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#9CA3AF] mb-1">
                  Início
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-1.5 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9CA3AF] mb-1">
                  Término
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-1.5 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9CA3AF] mb-1">
                  Deslocamento (min)
                </label>
                <input
                  type="number"
                  min="0"
                  max="360"
                  step="5"
                  value={commuteMinutes}
                  onChange={(e) => setCommuteMinutes(e.target.value)}
                  placeholder="Ex: 30"
                  className="w-full min-h-[44px] px-2.5 py-1.5 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] tabular-nums"
                />
              </div>
            </div>

            {overlapWarning && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div>
                  <p className="font-semibold">Aviso de Sobreposição na Escala</p>
                  <p className="text-[11px] text-amber-300/90">{overlapWarning}</p>
                </div>
              </div>
            )}
          </div>

          {/* Contract & Pay Delay */}
          <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F5F7]">
              <Briefcase className="w-4 h-4 text-[var(--accent-primary)]" />
              Regime de Pagamento &amp; Janela Real
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(Object.keys(CONTRACT_CONFIG) as ShiftContractType[]).map((cKey) => (
                <button
                  key={cKey}
                  type="button"
                  onClick={() => handleContractChange(cKey)}
                  className={`min-h-[44px] p-2 rounded-xl text-left border transition-all text-xs cursor-pointer ${
                    contractType === cKey
                      ? 'bg-[#2F333A] border-[var(--accent-primary)] text-[#F4F5F7]'
                      : 'bg-transparent border-transparent hover:bg-[#2F333A]/50 text-[#9CA3AF]'
                  }`}
                >
                  <p className="font-bold text-[#F4F5F7]">
                    {CONTRACT_CONFIG[cKey].short}
                  </p>
                  <p className="text-[10px] text-[#9CA3AF] line-clamp-1">
                    {CONTRACT_CONFIG[cKey].delayHint}
                  </p>
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="text-[#9CA3AF]">
                  Estimativa de Dias para Receber:
                </span>
                <span className="font-bold text-[#F4F5F7] tabular-nums">
                  D+{estimatedDelayDays} dias
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="120"
                step="5"
                value={estimatedDelayDays}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setEstimatedDelayDays(val);
                  setCustomPayDate(calculateEstimatedPayDate(dateWorked, val));
                }}
                className="w-full accent-[var(--accent-primary)]"
              />
              <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF] mt-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#6B7280]" />
                Previsão calculada de entrada na conta:{' '}
                <strong className="text-[#F4F5F7]">
                  {new Date(calculatedPayDate + 'T12:00:00').toLocaleDateString('pt-BR')}
                </strong>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-[#9CA3AF] mb-1">
              Observações (Opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Troca com colega, leito extra na UTI, aguardar emissão de NF"
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
            />
          </div>

          {/* Option to Save as Preset */}
          {!shiftToEdit && (
            <div className="pt-1">
              <label className="flex items-center gap-2 cursor-pointer text-xs text-[#9CA3AF]">
                <input
                  type="checkbox"
                  checked={saveAsPreset}
                  onChange={(e) => setSaveAsPreset(e.target.checked)}
                  className="rounded accent-[var(--accent-primary)]"
                />
                Salvar esta configuração como modelo rápido para plantões futuros
              </label>
              {saveAsPreset && (
                <div className="mt-2 pl-5">
                  <input
                    type="text"
                    value={presetTitle}
                    onChange={(e) => setPresetTitle(e.target.value)}
                    placeholder={`Nome do modelo (Ex: ${hospitalName || 'Meu Plantão'} 12h)`}
                    className="w-full px-3 py-1.5 text-xs rounded-lg bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280]"
                  />
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#383D47]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-[#9CA3AF] hover:bg-[#2F333A] hover:text-[#F4F5F7] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold text-[#1E2024] bg-[var(--accent-primary)] hover:brightness-105 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle className="w-4 h-4" />
              {shiftToEdit ? 'Atualizar Plantão' : 'Salvar Plantão na Escala'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
