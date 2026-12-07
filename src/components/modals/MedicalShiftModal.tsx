import { useDialogFocus } from '../../hooks/useDialogFocus';
import React, { useEffect, useMemo, useState } from 'react';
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
  ShieldCheck,
  Receipt,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { PartnerMonogram } from '../PartnerMonogram';
import {
  MedicalShift,
  MedicalShiftPreset,
  MedicalShiftStatusV2,
  MedicalTaxRegime,
  MemberTaxProfile,
  ShiftContractType,
  ShiftSector,
} from '../../types/finance';
import {
  SECTOR_CONFIG,
  CONTRACT_CONFIG,
  calculateEstimatedPayDate,
  checkShiftOverlap,
  shiftCivilToday,
} from '../../utils/shiftsEngine';
import { formatCurrency } from '../../utils/formatters';

interface MedicalShiftModalProps {
  isOpen: boolean;
  onClose: () => void;
  shiftToEdit?: MedicalShift | null;
}

const TAX_REGIME_OPTIONS: Array<{
  value: MedicalTaxRegime;
  label: string;
  hint: string;
}> = [
  {
    value: 'pj_simples_anexo3',
    label: 'PJ Simples · Anexo III',
    hint: 'Cofre da Receita (DAS a partir de 6% com Fator R)',
  },
  {
    value: 'pj_simples_anexo5',
    label: 'PJ Simples · Anexo V',
    hint: 'Cofre da Receita (DAS a partir de 15,5%)',
  },
  {
    value: 'pj_lucro_presumido',
    label: 'PJ Lucro Presumido',
    hint: 'Cofre da Receita (Federais 11,33% + ISS)',
  },
  {
    value: 'pf_rpa',
    label: 'PF Autônomo (RPA 2026)',
    hint: 'Retido na fonte: INSS + IRRF 2026 + ISS',
  },
  {
    value: 'cooperative',
    label: 'Cooperativa Médica',
    hint: 'Retido na fonte: Taxa Adm + INSS 20% + IRRF',
  },
  {
    value: 'scholarship_exempt',
    label: 'Bolsa Isenta (Residência)',
    hint: 'Isento de IR/INSS (Líquido = Bruto)',
  },
];

function resolveInitialPartnerRegime(params: {
  shiftToEdit?: MedicalShift | null;
  partner: 'partner1' | 'partner2';
  partnerUid: string;
  partnerCareerProfiles: Record<string, { taxProfile?: MemberTaxProfile }>;
  fiscal?: { regime?: string; cnpjTaxRate?: number; dependents?: number; cltGrossSalary?: number };
  careerStage?: string;
}): MemberTaxProfile {
  if (params.shiftToEdit?.taxProfileOverride) {
    return params.shiftToEdit.taxProfileOverride;
  }
  if (params.shiftToEdit?.taxBreakdown?.regimeApplied || params.shiftToEdit?.taxBreakdown?.regime) {
    const applied =
      params.shiftToEdit.taxBreakdown.regimeApplied ||
      params.shiftToEdit.taxBreakdown.regime ||
      'pf_rpa';
    return { regime: applied };
  }
  if (params.shiftToEdit?.taxRegime) {
    return { regime: params.shiftToEdit.taxRegime };
  }

  const fromHousehold =
    params.partnerCareerProfiles[params.partnerUid]?.taxProfile ||
    params.partnerCareerProfiles[params.partner]?.taxProfile;
  if (fromHousehold) {
    return { ...fromHousehold };
  }

  if (params.careerStage === 'residencia' && !params.fiscal?.regime) {
    return { regime: 'scholarship_exempt' };
  }

  if (params.fiscal?.regime) {
    const mapped: MedicalTaxRegime =
      params.fiscal.regime === 'pj_simples'
        ? (params.fiscal.cnpjTaxRate ?? 6) >= 15
          ? 'pj_simples_anexo5'
          : 'pj_simples_anexo3'
        : params.fiscal.regime === 'pf_autonomo'
          ? 'pf_rpa'
          : params.fiscal.regime === 'clt'
            ? 'pf_clt'
            : params.fiscal.regime === 'cooperativa'
              ? 'cooperative'
              : 'pj_lucro_presumido';
    return {
      regime: mapped,
      dependentsCount: params.fiscal.dependents ?? 0,
      otherMonthlyCltGross: params.fiscal.cltGrossSalary ?? 0,
    };
  }

  return { regime: 'pj_simples_anexo3', dependsOnFatorR: true, issRate: 0.05 };
}

export const MedicalShiftModal: React.FC<MedicalShiftModalProps> = ({
  isOpen,
  onClose,
  shiftToEdit,
}) => {
  const {
    state,
    currentUser,
    coupleAccount,
    viewLens,
    householdConfig,
    v23Preferences,
    partnerCareerProfiles,
    medicalShiftPresets,
    addMedicalShift,
    updateMedicalShift,
    markShiftAsReceivedDirectly,
    addShiftPreset,
    deleteShiftPreset,
    previewShiftNetCalculation,
  } = useFinance();

  const p1Name = state?.profile?.partner1Name || 'Parceiro 1';
  const p2Name =
    !state?.profile?.partner2Name || state.profile.partner2Name === 'Aguardando Par...'
      ? 'Parceiro 2'
      : state.profile.partner2Name;

  const p1Uid = coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
  const p2Uid = coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2';
  const defaultPartnerFromLens: 'partner1' | 'partner2' =
    viewLens === 'individual' && currentUser?.uid && currentUser.uid === p2Uid ? 'partner2' : 'partner1';

  const todayIso = shiftCivilToday();

  const initialLifecycle = (): MedicalShiftStatusV2 => {
    if (shiftToEdit?.v2Status) return shiftToEdit.v2Status;
    if (shiftToEdit?.status === 'received') return 'paid';
    if (shiftToEdit?.executionStatus === 'performed') return 'pending_payment';
    if (shiftToEdit && shiftToEdit.dateWorked <= todayIso) return 'pending_payment';
    return 'scheduled';
  };

  const initialPartner = shiftToEdit ? shiftToEdit.partner : defaultPartnerFromLens;
  const initialPartnerUid = initialPartner === 'partner2' ? p2Uid : p1Uid;
  const initialFiscal =
    initialPartner === 'partner2' ? state?.profile?.partner2Fiscal : state?.profile?.partner1Fiscal;
  const initialCareer =
    initialPartner === 'partner2' ? state?.profile?.partner2Career : state?.profile?.partner1Career;

  const [partner, setPartner] = useState<'partner1' | 'partner2'>(initialPartner);
  const [title, setTitle] = useState<string>(shiftToEdit?.title || '');
  const [lifecycleStatus, setLifecycleStatus] = useState<MedicalShiftStatusV2>(initialLifecycle);
  const [dateWorked, setDateWorked] = useState<string>(
    shiftToEdit ? shiftToEdit.dateWorked : todayIso
  );
  const [durationHours, setDurationHours] = useState<number>(
    shiftToEdit ? shiftToEdit.durationHours : 12
  );
  const [customHoursMode, setCustomHoursMode] = useState<boolean>(
    Boolean(shiftToEdit && ![6, 12, 24].includes(shiftToEdit.durationHours))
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

  const [taxProfile, setTaxProfile] = useState<MemberTaxProfile>(() =>
    resolveInitialPartnerRegime({
      shiftToEdit,
      partner: initialPartner,
      partnerUid: initialPartnerUid,
      partnerCareerProfiles,
      fiscal: initialFiscal,
      careerStage: initialCareer?.stage,
    })
  );
  const [hasManualTaxOverride, setHasManualTaxOverride] = useState<boolean>(
    Boolean(shiftToEdit?.taxProfileOverride || shiftToEdit?.taxRegime)
  );

  // Sincroniza regime tributário com o perfil do médico selecionado (cross-tab Settings <-> Modal)
  useEffect(() => {
    if (shiftToEdit || hasManualTaxOverride) return;
    const activeUid = partner === 'partner2' ? p2Uid : p1Uid;
    const activeFiscal =
      partner === 'partner2' ? state?.profile?.partner2Fiscal : state?.profile?.partner1Fiscal;
    const activeCareer =
      partner === 'partner2' ? state?.profile?.partner2Career : state?.profile?.partner1Career;

    const synced = resolveInitialPartnerRegime({
      partner,
      partnerUid: activeUid,
      partnerCareerProfiles,
      fiscal: activeFiscal,
      careerStage: activeCareer?.stage,
    });
    setTaxProfile(synced);
  }, [
    partner,
    p1Uid,
    p2Uid,
    partnerCareerProfiles,
    state?.profile?.partner1Fiscal,
    state?.profile?.partner2Fiscal,
    state?.profile?.partner1Career,
    state?.profile?.partner2Career,
    shiftToEdit,
    hasManualTaxOverride,
  ]);

  const dialogRef = useDialogFocus(isOpen, onClose);

  const hospitalSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const h of householdConfig.hospitals || []) {
      if (h.name?.trim()) names.add(h.name.trim());
    }
    for (const fav of v23Preferences?.favoriteHospitals || []) {
      if (fav?.trim()) names.add(fav.trim());
    }
    for (const s of state?.medicalShifts || []) {
      if (s.hospitalName?.trim()) names.add(s.hospitalName.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [householdConfig.hospitals, v23Preferences?.favoriteHospitals, state?.medicalShifts]);

  const matchedHospital = useMemo(() => {
    const clean = hospitalName.trim().toLowerCase();
    if (!clean) return undefined;
    return (householdConfig.hospitals || []).find(
      (h) => h.name.trim().toLowerCase() === clean
    );
  }, [hospitalName, householdConfig.hospitals]);

  const handleHospitalInputChange = (value: string) => {
    setHospitalName(value);
    const match = (householdConfig.hospitals || []).find(
      (h) => h.name.trim().toLowerCase() === value.trim().toLowerCase()
    );
    if (match) {
      if (typeof match.defaultDelayDays === 'number' && match.defaultDelayDays >= 0) {
        setEstimatedDelayDays(match.defaultDelayDays);
        setCustomPayDate(calculateEstimatedPayDate(dateWorked, match.defaultDelayDays));
      }
      if (!hasManualTaxOverride && match.defaultTaxRegime) {
        setTaxProfile((prev) => ({ ...prev, regime: match.defaultTaxRegime! }));
      }
    }
  };

  const isCrossMidnight = Boolean(startTime && endTime && endTime <= startTime);
  const parsedCommute = commuteMinutes ? parseInt(commuteMinutes, 10) : undefined;
  const parsedGross = Math.max(0, parseFloat(grossAmount.replace(',', '.')) || 0);

  const activeDoctorUid = partner === 'partner2' ? p2Uid : p1Uid;
  const liveBreakdown = useMemo(
    () =>
      previewShiftNetCalculation({
        grossAmount: parsedGross,
        doctorUid: activeDoctorUid,
        partnerRole: partner,
        hospitalId: matchedHospital?.id,
        institution: hospitalName.trim() || undefined,
        shiftDate: dateWorked,
        taxProfileOverride: taxProfile,
      }),
    [
      previewShiftNetCalculation,
      parsedGross,
      activeDoctorUid,
      partner,
      matchedHospital?.id,
      hospitalName,
      dateWorked,
      taxProfile,
    ]
  );

  const calculatedNet = liveBreakdown.netAmount;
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
      (s) => s.id !== (shiftToEdit?.id || 'temp-id')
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
    handleHospitalInputChange(preset.hospitalName);
    setSector(preset.sector);
    setContractType(preset.contractType);
    setDurationHours(preset.defaultDurationHours);
    setCustomHoursMode(![6, 12, 24].includes(preset.defaultDurationHours));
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
    if (!hasManualTaxOverride) {
      if (newContract === 'clt') {
        setTaxProfile((prev) => ({ ...prev, regime: 'pf_clt' }));
      } else if (newContract === 'pj_privado' || newContract === 'pj_oss') {
        setTaxProfile((prev) =>
          prev.regime === 'pf_clt' || prev.regime === 'scholarship_exempt'
            ? { ...prev, regime: 'pj_simples_anexo3', dependsOnFatorR: true }
            : prev
        );
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !hospitalName.trim() ||
      !Number.isFinite(parsedGross) ||
      parsedGross <= 0 ||
      !Number.isFinite(durationHours) ||
      durationHours <= 0 ||
      durationHours > 72 ||
      !Number.isFinite(estimatedDelayDays) ||
      estimatedDelayDays < 0 ||
      estimatedDelayDays > 3650 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dateWorked) ||
      Number.isNaN(new Date(dateWorked + 'T12:00:00').getTime()) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(calculatedPayDate) ||
      Number.isNaN(new Date(calculatedPayDate + 'T12:00:00').getTime())
    ) {
      setValidationError('Confira hospital, valor, duração (1–72h) e datas antes de salvar.');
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

    const resolvedStatus: MedicalShift['status'] =
      lifecycleStatus === 'paid'
        ? 'received'
        : lifecycleStatus === 'overdue'
          ? 'overdue'
          : 'pending';

    if (shiftToEdit) {
      updateMedicalShift(shiftToEdit.id, {
        partner,
        executionStatus,
        title: finalTitle,
        dateWorked,
        durationHours,
        sector,
        hospitalName: hospitalName.trim(),
        hospitalId: matchedHospital?.id ?? shiftToEdit.hospitalId ?? null,
        contractType,
        grossAmount: parsedGross,
        netAmount: calculatedNet,
        taxRegime: taxProfile.regime,
        taxProfileOverride: taxProfile,
        taxBreakdown: liveBreakdown,
        v2Status: lifecycleStatus,
        estimatedPayDate: calculatedPayDate,
        actualPayDate: lifecycleStatus === 'paid' ? paidAtDate : undefined,
        status: resolvedStatus,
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
        hospitalId: matchedHospital?.id ?? null,
        contractType,
        grossAmount: parsedGross,
        netAmount: calculatedNet,
        taxRegime: taxProfile.regime,
        taxProfileOverride: taxProfile,
        taxBreakdown: liveBreakdown,
        v2Status: lifecycleStatus,
        estimatedPayDate: calculatedPayDate,
        actualPayDate: lifecycleStatus === 'paid' ? paidAtDate : undefined,
        status: resolvedStatus,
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

  const isPjRegime =
    taxProfile.regime === 'pj_simples_anexo3' ||
    taxProfile.regime === 'pj_simples_anexo_iii' ||
    taxProfile.regime === 'pj_simples_anexo5' ||
    taxProfile.regime === 'pj_simples_anexo_v' ||
    taxProfile.regime === 'pj_lucro_presumido';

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
                Calculadora Líquida 2026 · Cofre da Receita · R$/hora líquida
              </p>
            </div>
          </div>
          <button
            type="button"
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
                <p className="font-medium text-[#9CA3AF]">Modelos Salvos:</p>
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
                          aria-label={`Excluir modelo ${p.name}`}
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
          <p
            role="alert"
            className="mt-4 p-3 rounded-xl text-xs bg-rose-500/15 border border-rose-500/30 text-rose-200 font-semibold"
          >
            {validationError}
          </p>
        )}

        {/* Shift Form */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Status v2.4: Competencia vs Caixa */}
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
              <label
                htmlFor="shift-paid-at"
                className="block text-xs font-semibold text-[var(--accent-primary)] mb-1"
              >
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

          {/* Partner Selector with PartnerMonogram */}
          <div>
            <label className="block text-xs font-semibold text-[#9CA3AF] mb-1.5">
              Médico(a) Responsável
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setHasManualTaxOverride(false);
                  setPartner('partner1');
                }}
                className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  partner === 'partner1'
                    ? 'bg-[#2F333A] text-[#F4F5F7] border-[var(--partner-a-color,var(--accent-primary))]'
                    : 'bg-[#1E2024] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                }`}
              >
                <PartnerMonogram name={p1Name} role="primary" size="xs" />
                <span className="truncate">{p1Name}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHasManualTaxOverride(false);
                  setPartner('partner2');
                }}
                className={`min-h-[44px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                  partner === 'partner2'
                    ? 'bg-[#2F333A] text-[#F4F5F7] border-[var(--partner-b-color,var(--accent-secondary))]'
                    : 'bg-[#1E2024] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                }`}
              >
                <PartnerMonogram name={p2Name} role="partner" size="xs" />
                <span className="truncate">{p2Name}</span>
              </button>
            </div>
          </div>

          {/* Hospital / Unit Name with Autocomplete */}
          <div>
            <label
              htmlFor="shift-hospital-input"
              className="block text-xs font-semibold text-[#9CA3AF] mb-1"
            >
              Hospital ou Unidade de Saúde
            </label>
            <div className="relative">
              <Building2 className="w-4 h-4 absolute left-3 top-3.5 text-[#9CA3AF]" />
              <input
                id="shift-hospital-input"
                type="text"
                list="junto-hospital-suggestions"
                required
                value={hospitalName}
                onChange={(e) => handleHospitalInputChange(e.target.value)}
                placeholder="Ex: UPA Marechal Hermes, Hospital Barra D'Or, Samaritano"
                className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <datalist id="junto-hospital-suggestions">
                {hospitalSuggestions.map((hName) => (
                  <option key={hName} value={hName} />
                ))}
              </datalist>
            </div>
            {hospitalSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {hospitalSuggestions.slice(0, 5).map((hName) => (
                  <button
                    key={hName}
                    type="button"
                    onClick={() => handleHospitalInputChange(hName)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      hospitalName.trim().toLowerCase() === hName.toLowerCase()
                        ? 'bg-[var(--accent-primary)]/15 border-[var(--accent-primary)] text-[var(--accent-primary)]'
                        : 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {hName}
                  </button>
                ))}
              </div>
            )}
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
              <div className="grid grid-cols-4 gap-1.5">
                {[6, 12, 24].map((hours) => (
                  <button
                    key={hours}
                    type="button"
                    onClick={() => {
                      setDurationHours(hours);
                      setCustomHoursMode(false);
                    }}
                    className={`min-h-[44px] py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer tabular-nums ${
                      !customHoursMode && durationHours === hours
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {hours}h
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCustomHoursMode(true)}
                  className={`min-h-[44px] py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                    customHoursMode
                      ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                      : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                  }`}
                >
                  Outro
                </button>
              </div>
              {customHoursMode && (
                <div className="mt-2">
                  <input
                    aria-label="Horas personalizadas do plantão"
                    type="number"
                    min="1"
                    max="72"
                    step="0.5"
                    value={durationHours}
                    onChange={(e) => setDurationHours(Math.max(0.5, Number(e.target.value) || 0))}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Date, Gross Amount & Regime Tributário 2026 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="shift-date-worked"
                className="block text-xs font-semibold text-[#9CA3AF] mb-1"
              >
                Data do Plantão
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 absolute left-3 top-3.5 text-[#6B7280]" />
                <input
                  id="shift-date-worked"
                  type="date"
                  required
                  value={dateWorked}
                  onChange={(e) => {
                    setDateWorked(e.target.value);
                    setCustomPayDate(
                      calculateEstimatedPayDate(e.target.value, estimatedDelayDays)
                    );
                  }}
                  className="w-full min-h-[44px] pl-9 pr-2 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="shift-gross-amount"
                className="block text-xs font-semibold text-[#9CA3AF] mb-1"
              >
                Valor Bruto (R$)
              </label>
              <div className="relative">
                <DollarSign className="w-4 h-4 absolute left-3 top-3.5 text-[#6B7280]" />
                <input
                  id="shift-gross-amount"
                  type="number"
                  step="0.01"
                  required
                  value={grossAmount}
                  onChange={(e) => setGrossAmount(e.target.value)}
                  placeholder="1600"
                  className="w-full min-h-[44px] pl-9 pr-2 py-2 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent-primary)] tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Seletor do Regime Tributário 2026 */}
          <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="shift-tax-regime"
                className="text-xs font-bold text-[#F4F5F7] flex items-center gap-1.5"
              >
                <Receipt className="w-4 h-4 text-[var(--accent-primary)]" />
                Regime Tributário (Motor 2026)
              </label>
              <span className="text-[11px] text-[#9CA3AF]">
                {hasManualTaxOverride ? 'Ajuste deste plantão' : 'Padrão do perfil médico'}
              </span>
            </div>

            <select
              id="shift-tax-regime"
              value={taxProfile.regime}
              onChange={(e) => {
                setHasManualTaxOverride(true);
                const nextRegime = e.target.value as MedicalTaxRegime;
                setTaxProfile((prev) => ({
                  ...prev,
                  regime: nextRegime,
                  dependsOnFatorR:
                    nextRegime === 'pj_simples_anexo3' || nextRegime === 'pj_simples_anexo_iii',
                }));
              }}
              className="w-full min-h-[44px] py-2 px-3 text-sm rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {TAX_REGIME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} — {opt.hint}
                </option>
              ))}
            </select>

            {/* Subparâmetros específicos do regime */}
            {isPjRegime && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#9CA3AF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(taxProfile.dependsOnFatorR ?? true)}
                    onChange={(e) => {
                      setHasManualTaxOverride(true);
                      setTaxProfile((prev) => ({
                        ...prev,
                        dependsOnFatorR: e.target.checked,
                        regime: e.target.checked ? 'pj_simples_anexo3' : prev.regime,
                      }));
                    }}
                    className="rounded accent-[var(--accent-primary)]"
                  />
                  <span>Fator R aplicado (Anexo III)</span>
                </label>
                <div>
                  <label
                    htmlFor="shift-rbt12"
                    className="block text-[11px] font-medium text-[#9CA3AF] mb-1"
                  >
                    Faturamento PJ 12m (RBT12)
                  </label>
                  <input
                    id="shift-rbt12"
                    type="number"
                    min="0"
                    step="1000"
                    placeholder="Até R$ 180.000"
                    value={taxProfile.annualSimplesRevenue12m ?? ''}
                    onChange={(e) => {
                      setHasManualTaxOverride(true);
                      setTaxProfile((prev) => ({
                        ...prev,
                        annualSimplesRevenue12m:
                          e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                      }));
                    }}
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>
            )}

            {taxProfile.regime === 'cooperative' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label
                    htmlFor="shift-coop-fee"
                    className="block text-[11px] font-medium text-[#9CA3AF] mb-1"
                  >
                    Taxa Adm Cooperativa (%)
                  </label>
                  <input
                    id="shift-coop-fee"
                    type="number"
                    min="0"
                    max="30"
                    step="0.5"
                    value={Number((((taxProfile.coopAdminFeeRate ?? 0.05) * 100)).toFixed(1))}
                    onChange={(e) => {
                      setHasManualTaxOverride(true);
                      setTaxProfile((prev) => ({
                        ...prev,
                        coopAdminFeeRate: Math.max(0, Math.min(0.3, (Number(e.target.value) || 0) / 100)),
                      }));
                    }}
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>
            )}

            {taxProfile.regime === 'pf_rpa' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#9CA3AF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(taxProfile.hasFixedIss)}
                    onChange={(e) => {
                      setHasManualTaxOverride(true);
                      setTaxProfile((prev) => ({ ...prev, hasFixedIss: e.target.checked }));
                    }}
                    className="rounded accent-[var(--accent-primary)]"
                  />
                  <span>Tenho ISS fixo anual na prefeitura</span>
                </label>
                <span className="text-[11px] text-[#9CA3AF]">
                  Regra 2026: isenção até R$ 5.000/mês
                </span>
              </div>
            )}
          </div>

          {/* Live Preview da Calculadora 2026 */}
          <div className="p-4 rounded-2xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/30 space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <span className="block text-[11px] text-[#9CA3AF]">Valor Bruto</span>
                <span className="text-sm font-bold text-[#F4F5F7] tabular-nums">
                  {formatCurrency(parsedGross)}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[#9CA3AF]">
                  {liveBreakdown.retainedAtSource === false
                    ? 'Reserva Cofre da Receita'
                    : 'Retido na Fonte'}
                </span>
                <span className="text-sm font-bold text-amber-300 tabular-nums">
                  {formatCurrency(
                    liveBreakdown.retainedAtSource === false
                      ? liveBreakdown.taxVaultProvision || 0
                      : liveBreakdown.totalDeductions || 0
                  )}
                </span>
              </div>
              <div className="text-right">
                <span className="block text-[11px] text-[#9CA3AF]">Líquido Real no Bolso</span>
                <span className="text-base font-extrabold text-[var(--accent-primary)] tabular-nums font-display">
                  {formatCurrency(calculatedNet)}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--accent-primary)]/20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF] tabular-nums">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {liveBreakdown.inssAmount > 0 && (
                  <span>INSS: {formatCurrency(liveBreakdown.inssAmount)}</span>
                )}
                {liveBreakdown.irrfAmount > 0 && (
                  <span>IRRF 2026: {formatCurrency(liveBreakdown.irrfAmount)}</span>
                )}
                {liveBreakdown.issAmount > 0 && (
                  <span>ISS: {formatCurrency(liveBreakdown.issAmount)}</span>
                )}
                {(liveBreakdown.simplesOrPresumidoAmount ?? 0) > 0 && (
                  <span>
                    DAS / PJ: {formatCurrency(liveBreakdown.simplesOrPresumidoAmount || 0)}
                  </span>
                )}
                {(liveBreakdown.adminFeeAmount ?? 0) > 0 && (
                  <span>Taxa Adm: {formatCurrency(liveBreakdown.adminFeeAmount || 0)}</span>
                )}
                {(liveBreakdown.intermediaryFeeAmount ?? 0) > 0 && (
                  <span>
                    Intermediação: {formatCurrency(liveBreakdown.intermediaryFeeAmount || 0)}
                  </span>
                )}
                {(liveBreakdown.totalDeductions ?? 0) === 0 && parsedGross > 0 && (
                  <span className="inline-flex items-center gap-1 text-[var(--accent-primary)] font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Isento de retenções neste lançamento
                  </span>
                )}
              </div>
              <span className="font-semibold text-[#F4F5F7]">
                {formatCurrency(hourlyNetRate)} / hora líquida
              </span>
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
                  className="w-full min-h-[44px] px-2.5 py-1.5 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)] tabular-nums"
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
                  className="w-full min-h-[44px] px-2.5 py-1.5 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)] tabular-nums"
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
                  className="w-full min-h-[44px] px-2.5 py-1.5 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent-primary)] tabular-nums"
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
              Vínculo Contratual &amp; Janela de Recebimento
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
                  <p className="font-bold text-[#F4F5F7]">{CONTRACT_CONFIG[cKey].short}</p>
                  <p className="text-[10px] text-[#9CA3AF] line-clamp-1">
                    {CONTRACT_CONFIG[cKey].delayHint}
                  </p>
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="text-[#9CA3AF]">Estimativa de Dias para Receber:</span>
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
              className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[var(--accent-primary)]"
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
              className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-[#9CA3AF] hover:bg-[#2F333A] hover:text-[#F4F5F7] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold text-[#1E2024] bg-[var(--accent-primary)] hover:brightness-105 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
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
