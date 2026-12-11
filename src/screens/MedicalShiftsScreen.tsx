import React, { useEffect, useMemo, useState } from 'react';
import {
  Stethoscope,
  Plus,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  Link,
  Edit2,
  Trash2,
  Flame,
  Award,
  Zap,
  Ban,
  TrendingUp,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { PartnerMonogram } from '../components/PartnerMonogram';
import {
  MedicalShift,
  MedicalShiftRecord,
  MedicalShiftStatusV2,
  MedicalTaxRegime,
} from '../types/finance';
import {
  SECTOR_CONFIG,
  CONTRACT_CONFIG,
  calculateHourlyYieldRanking,
  projectCashFlowTimeline,
  shiftCivilToday,
  getShiftBalance,
  getCycleIdFromDate,
  calculateHospitalReliabilityMetrics,
  buildTaxReserveSummary,
} from '../utils/shiftsEngine';
import { formatCurrency, formatMonthYear, getNextMonth, getPreviousMonth } from '../utils/formatters';
import { MedicalShiftModal } from '../components/modals/MedicalShiftModal';
import { ReconcileShiftPaymentModal } from '../components/modals/ReconcileShiftPaymentModal';
import { TaxReserveVaultCard } from '../components/shifts/TaxReserveVaultCard';
import { HospitalScoreBoard } from '../components/shifts/HospitalScoreBoard';

type ShiftStatusFilter = 'all' | 'pending' | 'overdue' | 'paid' | 'disputed_defaulted';

const TAX_REGIME_SHORT_LABEL: Record<MedicalTaxRegime, string> = {
  pj_simples_anexo3: 'PJ Simples III',
  pj_simples_anexo_iii: 'PJ Simples III',
  pj_simples_anexo5: 'PJ Simples V',
  pj_simples_anexo_v: 'PJ Simples V',
  pj_lucro_presumido: 'PJ Presumido',
  pf_rpa: 'PF autônomo (RPA)',
  pf_clt: 'CLT Médico',
  cooperative: 'Cooperativa',
  scholarship_exempt: 'Bolsa isenta',
  bolsa_isenta: 'Bolsa isenta',
};

interface EnrichedShift {
  legacy: MedicalShift;
  record?: MedicalShiftRecord;
  v2Status: MedicalShiftStatusV2;
  netExpected: number;
  grossAmount: number;
  paidCashAmount: number;
  disputedAmount: number;
  overdueDays: number;
  hospitalKey: string;
}

function resolveHospitalFilterKey(shift: MedicalShift, record?: MedicalShiftRecord): string {
  const rawId = record?.hospitalId || shift.hospitalId;
  if (rawId && rawId.trim()) return rawId.trim();
  return (shift.hospitalName || shift.title || 'Hospital')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export const MedicalShiftsScreen: React.FC = () => {
  const {
    medicalShifts,
    v23MedicalShifts,
    taxReserveSummary,
    hospitalReliabilityMap,
    taxGuidePayments,
    settleTaxGuide,
    anticipateOrReconcileShift,
    activeCycleId,
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    viewLens = 'couple',
    setViewLens,
    setCurrentMonth,
    totalActiveInstallmentsAmountMonth,
    deleteMedicalShift,
    undoShiftReconciliation,
    monthlyFixedExpensesAvg,
    careerCostSummary,
  } = useFinance();

  const myUid = currentUser?.uid || 'local-user';
  const myPartnerRole: 'partner1' | 'partner2' =
    (coupleAccount?.partner2Uid && coupleAccount.partner2Uid === myUid) ||
    (householdConfig.memberUids.length >= 2 && householdConfig.memberUids[1] === myUid)
      ? 'partner2'
      : 'partner1';

  const [partnerFilter, setPartnerFilter] = useState<'both' | 'partner1' | 'partner2'>(() =>
    viewLens === 'individual' ? myPartnerRole : 'both'
  );
  const [statusFilter, setStatusFilter] = useState<ShiftStatusFilter>('all');
  const [selectedHospitalKey, setSelectedHospitalKey] = useState<string | null>(null);
  const selectedMonth = state.currentMonth;
  const selectedCycleId = selectedMonth.replace('-', '_');

  useEffect(() => {
    setPartnerFilter(viewLens === 'individual' ? myPartnerRole : 'both');
  }, [viewLens, myPartnerRole]);

  // Modal states
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<MedicalShift | null>(null);
  const [reconcilingShift, setReconcilingShift] = useState<MedicalShift | null>(null);
  const [reconcileInitialMode, setReconcileInitialMode] = useState<
    'anticipate_full' | 'csv_statement' | 'glosa' | 'defaulted'
  >('anticipate_full');
  const [quickSettlingId, setQuickSettlingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const p1Name = state?.profile?.partner1Name || 'Parceiro 1';
  const p2Name =
    !state?.profile?.partner2Name || state.profile.partner2Name === 'Aguardando Par...'
      ? 'Parceiro 2'
      : state.profile.partner2Name;

  const v23ById = useMemo(() => {
    const map = new Map<string, MedicalShiftRecord>();
    for (const rec of v23MedicalShifts || []) {
      if (rec.id) map.set(rec.id, rec);
    }
    return map;
  }, [v23MedicalShifts]);

  const todayStr = shiftCivilToday();
  const cycleStartDay = householdConfig.cycleStartDay || 1;

  const effectivePartnerFilter: 'both' | 'partner1' | 'partner2' =
    viewLens === 'individual' ? myPartnerRole : partnerFilter;

  // Filtered shifts by partner
  const partnerShifts = useMemo(() => {
    const list = medicalShifts || [];
    if (effectivePartnerFilter === 'both') return list;
    return list.filter((s) => s.partner === effectivePartnerFilter);
  }, [medicalShifts, effectivePartnerFilter]);

  // Enrich legacy shifts with live v23MedicalShifts lifecycle state & 2026 net amounts
  const enrichedPartnerShifts = useMemo<EnrichedShift[]>(() => {
    return partnerShifts
      .filter((s) => s.executionStatus !== 'cancelled' && s.executionStatus !== 'replaced')
      .map((legacy) => {
        const record = v23ById.get(legacy.id);
        const balance = getShiftBalance(legacy, state.shiftIncomeAllocations || []);
        let v2Status: MedicalShiftStatusV2 =
          record?.status ||
          legacy.v2Status ||
          (legacy.status === 'received'
            ? 'paid'
            : legacy.status === 'overdue'
              ? 'overdue'
              : legacy.executionStatus === 'scheduled' || legacy.dateWorked > todayStr
                ? 'scheduled'
                : 'pending_payment');

        if (balance.isFullyPaid && v2Status !== 'disputed' && v2Status !== 'defaulted') {
          v2Status = 'paid';
        }

        const grossAmount = record?.grossAmount ?? legacy.grossAmount ?? 0;
        const netExpected = record?.netAmount ?? legacy.netAmount ?? grossAmount;
        const disputedAmount = record?.disputedAmount ?? legacy.disputedAmount ?? 0;
        const paidCashAmount =
          v2Status === 'paid'
            ? record?.paidAmount ?? netExpected
            : v2Status === 'disputed'
              ? record?.paidAmount ?? legacy.paidAmount ?? netExpected
              : balance.receivedAmount;

        return {
          legacy,
          record,
          v2Status,
          netExpected,
          grossAmount,
          paidCashAmount,
          disputedAmount,
          overdueDays: record?.overdueDays ?? legacy.overdueDays ?? 0,
          hospitalKey: resolveHospitalFilterKey(legacy, record),
        };
      });
  }, [partnerShifts, v23ById, state.shiftIncomeAllocations, todayStr]);

  // Shifts belonging to selected month (competence dateWorked, cash paidAt/actualPayDate, or expectedPayDate)
  const monthScopedShifts = useMemo(() => {
    return enrichedPartnerShifts.filter((item) => {
      const { legacy, record } = item;
      const workedInMonth = legacy.dateWorked.startsWith(selectedMonth);
      const expectedInMonth = Boolean(
        legacy.estimatedPayDate && legacy.estimatedPayDate.startsWith(selectedMonth)
      );
      const paidDate = record?.paidAt || legacy.actualPayDate;
      const paidInMonth = Boolean(paidDate && paidDate.startsWith(selectedMonth));
      const paidCycleMatches = paidDate
        ? getCycleIdFromDate(paidDate, cycleStartDay) === selectedCycleId
        : false;
      return workedInMonth || expectedInMonth || paidInMonth || paidCycleMatches;
    });
  }, [enrichedPartnerShifts, selectedMonth, selectedCycleId, cycleStartDay]);

  // Etapa 13 KPIs (Strictly Net Cash vs. Net Receivables vs. Overdue/Disputed vs. Net R$/h)
  const kpiMetrics = useMemo(() => {
    let netReceivedCash = 0;
    let netReceivableExpected = 0;
    let overdueOrDisputedTotal = 0;
    let overdueOrDisputedCount = 0;
    let workedHours = 0;
    let workedNetTotal = 0;
    let receivedCount = 0;
    let receivableCount = 0;

    for (const item of monthScopedShifts) {
      const { legacy, record, v2Status, netExpected, paidCashAmount, disputedAmount } = item;
      if (v2Status === 'defaulted') {
        overdueOrDisputedCount += 1;
        continue;
      }

      const paidDate = record?.paidAt || legacy.actualPayDate;
      const paidCycleMatches = paidDate
        ? getCycleIdFromDate(paidDate, cycleStartDay) === selectedCycleId ||
          paidDate.startsWith(selectedMonth)
        : false;

      if (v2Status === 'paid') {
        if (paidCycleMatches || (!paidDate && legacy.estimatedPayDate.startsWith(selectedMonth))) {
          netReceivedCash += paidCashAmount;
          receivedCount += 1;
        }
      } else if (v2Status === 'disputed') {
        if (paidCycleMatches || !paidDate) {
          netReceivedCash += paidCashAmount;
        }
        overdueOrDisputedTotal += disputedAmount;
        overdueOrDisputedCount += 1;
      } else if (v2Status === 'overdue') {
        overdueOrDisputedTotal += netExpected;
        overdueOrDisputedCount += 1;
      } else {
        netReceivableExpected += netExpected;
        receivableCount += 1;
      }

      if (legacy.dateWorked.startsWith(selectedMonth)) {
        workedHours += legacy.durationHours || 0;
        workedNetTotal += v2Status === 'disputed' ? paidCashAmount : netExpected;
      }
    }

    const avgNetPerHour = workedHours > 0 ? Math.round(workedNetTotal / workedHours) : 0;

    return {
      netReceivedCash,
      netReceivableExpected,
      overdueOrDisputedTotal,
      overdueOrDisputedCount,
      avgNetPerHour,
      workedHours,
      receivedCount,
      receivableCount,
      shiftsCount: monthScopedShifts.length,
    };
  }, [monthScopedShifts, selectedMonth, selectedCycleId, cycleStartDay]);

  // Net Hourly Yield Ranking (excludes defaulted; computes NET R$/h)
  const hourlyRanking = useMemo(() => {
    const netAdjustedShifts: MedicalShift[] = partnerShifts
      .filter((s) => {
        const v2 = v23ById.get(s.id)?.status || s.v2Status;
        return v2 !== 'defaulted';
      })
      .map((s) => {
        const record = v23ById.get(s.id);
        const net = record?.netAmount ?? s.netAmount ?? s.grossAmount;
        return {
          ...s,
          grossAmount: net,
        };
      });
    return calculateHourlyYieldRanking(netAdjustedShifts);
  }, [partnerShifts, v23ById]);

  // Proportional share of couple fixed expenses
  const coupleIncome = (state.profile?.partner1Income || 0) + (state.profile?.partner2Income || 0);
  const partnerShareRatio =
    effectivePartnerFilter === 'partner1'
      ? coupleIncome > 0
        ? (state.profile?.partner1Income || 0) / coupleIncome
        : 0.5
      : effectivePartnerFilter === 'partner2'
        ? coupleIncome > 0
          ? (state.profile?.partner2Income || 0) / coupleIncome
          : 0.5
        : 1.0;

  const totalFixedExpensesAmount = Math.round(
    (monthlyFixedExpensesAvg + (totalActiveInstallmentsAmountMonth || 0)) * partnerShareRatio
  );
  const averageMonthlyIncome =
    effectivePartnerFilter === 'partner1'
      ? state.profile.partner1Income
      : effectivePartnerFilter === 'partner2'
        ? state.profile.partner2Income
        : state.profile.partner1Income + state.profile.partner2Income;
  const includedCareers =
    effectivePartnerFilter === 'partner1'
      ? [state.profile.partner1Career]
      : effectivePartnerFilter === 'partner2'
        ? [state.profile.partner2Career]
        : [state.profile.partner1Career, state.profile.partner2Career];
  const canPlanShifts = includedCareers.every(
    (career) => career && ['residencia', 'atuacao'].includes(career.stage)
  );

  // Cash Flow Timeline (uses net expected values and real paid/expected dates, excludes defaulted)
  const cashFlowTimeline = useMemo(() => {
    const netShifts = partnerShifts
      .filter((s) => {
        const v2 = v23ById.get(s.id)?.status || s.v2Status;
        return v2 !== 'defaulted';
      })
      .map((s) => {
        const record = v23ById.get(s.id);
        const net =
          record?.status === 'disputed'
            ? record.paidAmount ?? record.netAmount
            : record?.netAmount ?? s.netAmount ?? s.grossAmount;
        return {
          ...s,
          grossAmount: net,
          estimatedPayDate: record?.paidAt || s.actualPayDate || s.estimatedPayDate,
        };
      });

    return projectCashFlowTimeline(
      netShifts,
      totalFixedExpensesAmount,
      averageMonthlyIncome,
      selectedMonth,
      6,
      state.shiftIncomeAllocations || [],
      {
        partnerFilter: effectivePartnerFilter,
        partner1Career: state.profile?.partner1Career,
        partner2Career: state.profile?.partner2Career,
      }
    );
  }, [
    partnerShifts,
    v23ById,
    totalFixedExpensesAmount,
    averageMonthlyIncome,
    selectedMonth,
    state.shiftIncomeAllocations,
    effectivePartnerFilter,
    state.profile?.partner1Career,
    state.profile?.partner2Career,
  ]);

  const activeMonthProjection = useMemo(() => {
    return cashFlowTimeline.find((t) => t.monthKey === selectedMonth) || cashFlowTimeline[0];
  }, [cashFlowTimeline, selectedMonth]);

  const recommendations = activeMonthProjection?.recommendation;

  // Filtered shifts for the list view
  const displayShifts = useMemo(() => {
    return monthScopedShifts
      .filter((item) => {
        if (selectedHospitalKey && item.hospitalKey !== selectedHospitalKey) {
          return false;
        }
        if (statusFilter === 'all') return true;
        if (statusFilter === 'pending') {
          return item.v2Status === 'scheduled' || item.v2Status === 'pending_payment';
        }
        if (statusFilter === 'overdue') return item.v2Status === 'overdue';
        if (statusFilter === 'paid') return item.v2Status === 'paid';
        if (statusFilter === 'disputed_defaulted') {
          return item.v2Status === 'disputed' || item.v2Status === 'defaulted';
        }
        return true;
      })
      .sort((a, b) => new Date(b.legacy.dateWorked).getTime() - new Date(a.legacy.dateWorked).getTime());
  }, [monthScopedShifts, selectedHospitalKey, statusFilter]);

  const scopedPartnerUid = useMemo(() => {
    if (effectivePartnerFilter === 'both') return null;
    return effectivePartnerFilter === 'partner2'
      ? coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2'
      : coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
  }, [
    effectivePartnerFilter,
    coupleAccount?.partner1Uid,
    coupleAccount?.partner2Uid,
    householdConfig.memberUids,
    currentUser?.uid,
  ]);

  const scopedV23Shifts = useMemo(() => {
    if (effectivePartnerFilter === 'both') return v23MedicalShifts || [];
    const partnerIds = new Set(partnerShifts.map((s) => s.id));
    return (v23MedicalShifts || []).filter(
      (rec) =>
        (rec.id && partnerIds.has(rec.id)) ||
        rec.doctorUid === effectivePartnerFilter ||
        (scopedPartnerUid ? rec.doctorUid === scopedPartnerUid : false)
    );
  }, [effectivePartnerFilter, v23MedicalShifts, partnerShifts, scopedPartnerUid]);

  const scopedTaxGuidePayments = useMemo(() => {
    if (effectivePartnerFilter === 'both') return taxGuidePayments;
    return taxGuidePayments.filter((p) => {
      if (!p.paidByUid) return effectivePartnerFilter === 'partner1';
      if (p.paidByUid === 'local-user') return effectivePartnerFilter === 'partner1';
      return (
        p.paidByUid === scopedPartnerUid || p.paidByUid === effectivePartnerFilter
      );
    });
  }, [effectivePartnerFilter, taxGuidePayments, scopedPartnerUid]);

  const scopedTaxReserveSummary = useMemo(() => {
    if (effectivePartnerFilter === 'both') return taxReserveSummary;
    return buildTaxReserveSummary(scopedV23Shifts, scopedTaxGuidePayments);
  }, [effectivePartnerFilter, taxReserveSummary, scopedV23Shifts, scopedTaxGuidePayments]);

  const scopedHospitalReliabilityMap = useMemo(() => {
    if (effectivePartnerFilter === 'both') return hospitalReliabilityMap;
    return calculateHospitalReliabilityMetrics(scopedV23Shifts, householdConfig.hospitals);
  }, [effectivePartnerFilter, hospitalReliabilityMap, scopedV23Shifts, householdConfig.hospitals]);

  const selectedHospitalName = selectedHospitalKey
    ? scopedHospitalReliabilityMap[selectedHospitalKey]?.hospitalName || selectedHospitalKey
    : null;

  const formattedMonthLabel = useMemo(() => formatMonthYear(selectedMonth), [selectedMonth]);

  const handleEdit = (shift: MedicalShift) => {
    setEditingShift(shift);
    setIsShiftModalOpen(true);
  };

  const handleOpenNewShift = () => {
    setEditingShift(null);
    setIsShiftModalOpen(true);
  };

  const handleOpenReconcile = (
    shift: MedicalShift,
    mode: 'anticipate_full' | 'csv_statement' | 'glosa' | 'defaulted' = 'anticipate_full'
  ) => {
    setReconcileInitialMode(mode);
    setReconcilingShift(shift);
  };

  const handleQuickReceiveBeforeOrFull = async (shift: MedicalShift) => {
    setActionError(null);
    setQuickSettlingId(shift.id);
    try {
      await anticipateOrReconcileShift({
        shiftId: shift.id,
        paidDate: todayStr,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Não foi possível confirmar o recebimento do plantão.'
      );
    } finally {
      setQuickSettlingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#26292E] p-5 sm:p-6 rounded-[28px] border border-[#383D47]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[#56F09A] text-xs font-semibold">
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Escalas &amp; Plantões Médicos · Protocolo D.1</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#F4F5F7] tracking-tight font-display">
            Gestão de Plantões &amp; Cofre Fiscal
          </h1>
          <p className="text-xs sm:text-sm text-[#9CA3AF] max-w-2xl">
            Cálculo líquido 2026 em tempo real, blindagem de impostos no Cofre da Receita e score de
            pontualidade por hospital.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={handleOpenNewShift}
            className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] font-semibold text-xs transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Novo Plantão
          </button>
        </div>
      </div>

      {viewLens === 'individual' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#26292E] border border-[#383D47] px-4 py-3 text-xs"
        >
          <div className="flex items-center gap-2 text-[#F4F5F7]">
            <Lock className="w-3.5 h-3.5 shrink-0 text-[#7182E3]" />
            <span>Filtro ativo: Meu Espaço (mostrando apenas seus plantões)</span>
          </div>
          <button
            type="button"
            onClick={() => setViewLens?.('couple')}
            className="min-h-[36px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] font-semibold text-[#F4F5F7] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Voltar para Nós (Casal)
          </button>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-2"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-300 font-semibold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Control Bar: Partner Toggle (<PartnerMonogram />) & Month Picker */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#26292E] p-3.5 rounded-2xl border border-[#383D47]">
        <div className="flex flex-wrap items-center gap-1.5 bg-[#1E2024] border border-[#383D47] p-1 rounded-xl">
          <button
            type="button"
            disabled={viewLens === 'individual'}
            onClick={() => {
              if (viewLens !== 'individual') setPartnerFilter('both');
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              viewLens === 'individual' ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
            } ${
              effectivePartnerFilter === 'both'
                ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#4A515E]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            Casal (Todos)
          </button>
          <button
            type="button"
            disabled={viewLens === 'individual' && myPartnerRole !== 'partner1'}
            onClick={() => {
              if (viewLens !== 'individual' || myPartnerRole === 'partner1') {
                setPartnerFilter('partner1');
              }
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              viewLens === 'individual' && myPartnerRole !== 'partner1'
                ? 'opacity-40 cursor-not-allowed'
                : 'cursor-pointer'
            } ${
              effectivePartnerFilter === 'partner1'
                ? 'bg-[#56F09A] text-[#1E2024]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            <PartnerMonogram name={p1Name} role="primary" size="xs" />
            <span>{p1Name}</span>
          </button>
          <button
            type="button"
            disabled={viewLens === 'individual' && myPartnerRole !== 'partner2'}
            onClick={() => {
              if (viewLens !== 'individual' || myPartnerRole === 'partner2') {
                setPartnerFilter('partner2');
              }
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              viewLens === 'individual' && myPartnerRole !== 'partner2'
                ? 'opacity-40 cursor-not-allowed'
                : 'cursor-pointer'
            } ${
              effectivePartnerFilter === 'partner2'
                ? 'bg-[#7182E3] text-[#1E2024]'
                : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
            }`}
          >
            <PartnerMonogram name={p2Name} role="partner" size="xs" />
            <span>{p2Name}</span>
          </button>
        </div>

        {/* Month Navigation */}
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <button
            type="button"
            onClick={() => setCurrentMonth(getPreviousMonth(selectedMonth))}
            aria-label="Mês anterior"
            className="min-w-[36px] min-h-[36px] p-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] capitalize min-w-[140px] text-center">
            {formattedMonthLabel}
          </div>
          <button
            type="button"
            onClick={() => setCurrentMonth(getNextMonth(selectedMonth))}
            aria-label="Próximo mês"
            className="min-w-[36px] min-h-[36px] p-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Layer 1: 4 Etapa 13 KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* 1. Líquido Recebido (No Caixa) */}
        <div className="p-4 rounded-[22px] bg-[#26292E] border border-[#383D47] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#56F09A]">
              Líquido Recebido (No Caixa)
            </span>
            <CheckCircle2 className="w-4 h-4 text-[#56F09A]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-[#56F09A] tabular-nums font-display">
              {formatCurrency(kpiMetrics.netReceivedCash)}
            </span>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
              {kpiMetrics.receivedCount}{' '}
              {kpiMetrics.receivedCount === 1 ? 'plantão conciliado' : 'plantões conciliados'} · livre
              de impostos
            </p>
          </div>
        </div>

        {/* 2. A Receber Previsto */}
        <div className="p-4 rounded-[22px] bg-[#26292E] border border-[#383D47] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F4F5F7]">A Receber Previsto</span>
            <Clock className="w-4 h-4 text-[#7182E3]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-[#F4F5F7] tabular-nums font-display">
              {formatCurrency(kpiMetrics.netReceivableExpected)}
            </span>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
              {kpiMetrics.receivableCount}{' '}
              {kpiMetrics.receivableCount === 1 ? 'plantão no prazo' : 'plantões no prazo'}
            </p>
          </div>
        </div>

        {/* 3. Atrasados / Glosados */}
        <div className="p-4 rounded-[22px] bg-[#26292E] border border-[#383D47] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span
              className={`text-xs font-semibold ${
                kpiMetrics.overdueOrDisputedTotal > 0 ? 'text-rose-400' : 'text-[#9CA3AF]'
              }`}
            >
              Atrasados / Glosados
            </span>
            <AlertTriangle
              className={`w-4 h-4 ${
                kpiMetrics.overdueOrDisputedTotal > 0 ? 'text-rose-400' : 'text-[#6B7280]'
              }`}
            />
          </div>
          <div className="mt-2">
            <span
              className={`text-2xl font-black tabular-nums font-display ${
                kpiMetrics.overdueOrDisputedTotal > 0 ? 'text-rose-400' : 'text-[#F4F5F7]'
              }`}
            >
              {formatCurrency(kpiMetrics.overdueOrDisputedTotal)}
            </span>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
              {kpiMetrics.overdueOrDisputedCount > 0
                ? `${kpiMetrics.overdueOrDisputedCount} ocorrência(s) em cobrança`
                : 'Nenhum atraso ou glosa ativa'}
            </p>
          </div>
        </div>

        {/* 4. Valor/Hora Líquido Médio */}
        <div className="p-4 rounded-[22px] bg-[#26292E] border border-[#383D47] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#9CA3AF]">
              Valor/Hora Líquido Médio
            </span>
            <TrendingUp className="w-4 h-4 text-[#56F09A]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-black text-[#F4F5F7] tabular-nums font-display">
              R$ {kpiMetrics.avgNetPerHour}/h
            </span>
            <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
              {kpiMetrics.workedHours}h trabalhadas em {kpiMetrics.shiftsCount} plantões
            </p>
          </div>
        </div>
      </div>

      {/* Layer 2: Cofre da Receita */}
      <TaxReserveVaultCard
        taxReserveSummary={scopedTaxReserveSummary}
        taxGuidePayments={scopedTaxGuidePayments}
        activeCycleId={activeCycleId}
        onSettleTaxGuide={settleTaxGuide}
      />

      {/* Protocolo D.2: Provisão Mensal 1/12 da Carreira Médica */}
      <div
        data-testid="shifts-career-cost-strip"
        className="rounded-[24px] bg-[#26292E] border border-[#383D47] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3"
      >
        <div className="space-y-0.5">
          <div className="text-xs font-bold text-[#F4F5F7] flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-[#7182E3]" />
            <span>Custos da Carreira Médica (Provisão 1/12 · Camada 2)</span>
          </div>
          <p className="text-[11px] text-[#9CA3AF] tabular-nums">
            {careerCostSummary.activeItemsCount > 0
              ? `${careerCostSummary.activeItemsCount} custo(s) ativo(s) · Dedutíveis no IR/PJ: ${formatCurrency(careerCostSummary.deductibleAnnualTotal)}/ano`
              : 'Cadastre CRM, Seguro RC e contabilidade em Ajustes → Bloco 4 para provisionar 1/12 na Camada 2.'}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums shrink-0">
          <div className="px-3 py-2 rounded-xl bg-[#1E2024] border border-[#383D47]">
            <span className="text-[10px] text-[#9CA3AF] block">Reserva 1/12</span>
            <strong className="text-[#56F09A]">
              {formatCurrency(careerCostSummary.unsettledMonthlyProvisionTotal)}/mês
            </strong>
          </div>
          <div className="px-3 py-2 rounded-xl bg-[#1E2024] border border-[#383D47]">
            <span className="text-[10px] text-[#9CA3AF] block">Anuais</span>
            <strong className="text-[#F4F5F7]">
              {formatCurrency(careerCostSummary.annualItemsTotal)}
            </strong>
          </div>
          <div className="px-3 py-2 rounded-xl bg-[#1E2024] border border-[#383D47]">
            <span className="text-[10px] text-[#9CA3AF] block">Uso Camada 2</span>
            <strong
              className={
                careerCostSummary.layer2UsagePctOfCap > 100 ? 'text-rose-400' : 'text-[#7182E3]'
              }
            >
              {careerCostSummary.layer2UsagePctOfCap.toFixed(0)}%
            </strong>
          </div>
        </div>
      </div>

      {/* Layer 3: Net Hourly Yield Thermometer & Cash Flow Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Net Hourly Yield Thermometer */}
        <div className="lg:col-span-5 p-5 rounded-[26px] bg-[#26292E] border border-[#383D47] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-sm text-[#F4F5F7] font-display">
                  Termômetro Líquido por Hora
                </h2>
                <p className="text-[11px] text-[#9CA3AF]">
                  Ranking real após tributos 2026 por hospital e setor
                </p>
              </div>
            </div>
            <Award className="w-4 h-4 text-amber-400" />
          </div>

          <div className="space-y-2.5">
            {hourlyRanking.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-4 text-center">
                Cadastre plantões realizados para visualizar o ranking líquido de R$/hora.
              </p>
            ) : (
              hourlyRanking.map((item, idx) => {
                const isBest = idx === 0;
                const sectorConf = SECTOR_CONFIG[item.sector];
                return (
                  <div
                    key={item.key}
                    className={`p-3 rounded-2xl border transition-all ${
                      isBest
                        ? 'bg-amber-500/10 border-amber-500/35'
                        : 'bg-[#2F333A] border-[#383D47]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center tabular-nums shrink-0 ${
                            isBest
                              ? 'bg-amber-400 text-[#1E2024] font-extrabold text-xs'
                              : 'bg-[#1E2024] text-[#9CA3AF] font-bold text-xs border border-[#383D47]'
                          }`}
                        >
                          #{idx + 1}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs text-[#F4F5F7] truncate">
                              {item.hospitalName}
                            </span>
                            {isBest && (
                              <span className="text-[10px] text-amber-300 font-semibold">
                                · Mais Rentável
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF] tabular-nums">
                            {sectorConf?.label || item.sector} · {item.shiftsCount} plantões
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-black text-sm text-[#F4F5F7] tabular-nums">
                          R$ {item.ratePerHour}/h líq.
                        </div>
                        <span className="text-[10px] text-[#9CA3AF] font-medium tabular-nums">
                          {formatCurrency(item.totalEarned)} líq.
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Cash Flow Timeline & Dry Month Detector */}
        <div className="lg:col-span-7 p-5 rounded-[26px] bg-[#26292E] border border-[#383D47] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#56F09A]/15 text-[#56F09A] flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-sm text-[#F4F5F7] font-display">
                  Fluxo de Caixa Líquido (Próximos 6 Meses)
                </h2>
                <p className="text-[11px] text-[#9CA3AF]">
                  Projetado com valor líquido após impostos e prazos reais (CLT D+5 a PJ D+90)
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[10px] text-[#9CA3AF] block">Contas Fixas Proporcionais</span>
              <span className="font-bold text-xs text-rose-400 tabular-nums">
                {formatCurrency(totalFixedExpensesAmount)}/mês
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {cashFlowTimeline.map((item) => {
              const isSelected = item.monthKey === selectedMonth;
              const isDry = item.recommendation.isDryMonth;
              return (
                <div
                  key={item.monthKey}
                  onClick={() => setCurrentMonth(item.monthKey)}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-[#56F09A] ring-1 ring-[#56F09A]/40 bg-[#56F09A]/10'
                      : 'border-[#383D47] bg-[#2F333A] hover:border-[#4A515E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#F4F5F7] capitalize">
                      {item.monthLabel}
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        isDry ? 'text-rose-400' : 'text-[#56F09A]'
                      }`}
                    >
                      {isDry ? 'Alerta Seco' : 'Seguro'}
                    </span>
                  </div>

                  <div className="mt-2 space-y-0.5">
                    <span className="text-[10px] text-[#9CA3AF] block">Entrada Líquida:</span>
                    <span
                      className={`text-sm font-extrabold block tabular-nums ${
                        isDry ? 'text-amber-300' : 'text-[#56F09A]'
                      }`}
                    >
                      {formatCurrency(item.projectedIncome)}
                    </span>
                    <div className="text-[10px] text-[#9CA3AF] tabular-nums">
                      Cobertura: {(item.coverageRatio * 100).toFixed(0)}% das contas
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {(!canPlanShifts || !recommendations?.averageShiftValue) && (
            <p className="text-xs text-[#9CA3AF] leading-relaxed p-4 rounded-xl bg-[#1E2024] border border-[#383D47]">
              {canPlanShifts
                ? 'Cadastre um plantão realizado para estimar quantidades a partir dos seus próprios valores líquidos.'
                : 'Seu planejamento respeita a etapa de cada pessoa. Bolsa e ajuda familiar podem compor o orçamento; plantões não são sugeridos durante a graduação ou preparação.'}
            </p>
          )}

          {recommendations && canPlanShifts && recommendations.averageShiftValue > 0 && (
            <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#56F09A]" />
                  <span className="text-xs font-bold text-[#F4F5F7]">
                    Cenário financeiro de {formattedMonthLabel}
                  </span>
                </div>
                <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                  Líquido médio por plantão:{' '}
                  <strong className="text-[#F4F5F7]">
                    {formatCurrency(recommendations.averageShiftValue)}
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[10px] font-bold uppercase text-rose-400 block">
                    1. Blindagem de Contas
                  </span>
                  <p className="font-extrabold text-sm text-[#F4F5F7] mt-1 tabular-nums">
                    {recommendations.shiftsToCoverFixed === 0
                      ? 'Contas cobertas'
                      : `+${recommendations.shiftsToCoverFixed} plantões`}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
                    Frente ao custo fixo de {formatCurrency(totalFixedExpensesAmount)}.
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[10px] font-bold uppercase text-amber-300 block">
                    2. Estilo de Vida
                  </span>
                  <p className="font-extrabold text-sm text-[#F4F5F7] mt-1 tabular-nums">
                    {recommendations.shiftsToMaintainLifestyle === 0
                      ? 'Na média mensal'
                      : `+${recommendations.shiftsToMaintainLifestyle} plantões`}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
                    Para manter a renda média ({formatCurrency(averageMonthlyIncome)}).
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                  <span className="text-[10px] font-bold uppercase text-[#56F09A] block">
                    3. Acelerar Sonhos
                  </span>
                  <p className="font-extrabold text-sm text-[#F4F5F7] mt-1 tabular-nums">
                    +{recommendations.shiftsToAccelerateGains} plantões
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                    Cenário opcional (+20% acima da média líquida).
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Layer 4: Score por Hospital & Pagador */}
      <HospitalScoreBoard
        hospitalReliabilityMap={scopedHospitalReliabilityMap}
        selectedHospitalKey={selectedHospitalKey}
        onSelectHospital={setSelectedHospitalKey}
      />

      {/* Layer 5: Shifts Feed & Status Filters */}
      <div className="bg-[#26292E] p-5 sm:p-6 rounded-[28px] border border-[#383D47] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#383D47]">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-[#F4F5F7] tabular-nums font-display">
              Plantões de {formattedMonthLabel} ({displayShifts.length})
            </h2>
            {selectedHospitalName && (
              <span className="text-xs text-[#7182E3] font-medium">
                · Filtrado por {selectedHospitalName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'pending', label: 'Agendados / Aguardando' },
                { id: 'overdue', label: 'Atrasados' },
                { id: 'paid', label: 'Pagos' },
                { id: 'disputed_defaulted', label: 'Glosa / Calote' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-[#56F09A] text-[#1E2024]'
                    : 'bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7] border border-[#383D47]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {displayShifts.length === 0 ? (
          <div className="text-center py-10 space-y-3">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#56F09A]/15 text-[#56F09A] flex items-center justify-center">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#F4F5F7]">
                Nenhum plantão encontrado com estes filtros
              </p>
              <p className="text-xs text-[#9CA3AF] max-w-sm mx-auto mt-0.5">
                Clique em &ldquo;Novo Plantão&rdquo; para registrar uma escala ou altere o filtro de
                mês/status acima.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenNewShift}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] font-semibold text-xs hover:brightness-105 transition-all cursor-pointer"
            >
              + Adicionar Plantão
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {displayShifts.map((item) => {
              const {
                legacy: shift,
                record,
                v2Status,
                netExpected,
                grossAmount,
                paidCashAmount,
                disputedAmount,
                overdueDays,
              } = item;
              const contract = CONTRACT_CONFIG[shift.contractType];
              const isPaid = v2Status === 'paid';
              const isOverdue = v2Status === 'overdue';
              const isDisputed = v2Status === 'disputed';
              const isDefaulted = v2Status === 'defaulted';
              const isSettled = isPaid || isDisputed || isDefaulted;

              const partnerName = shift.partner === 'partner2' ? p2Name : p1Name;
              const partnerRole = shift.partner === 'partner2' ? 'partner' : 'primary';

              const netHourly =
                shift.durationHours > 0
                  ? (isDisputed ? paidCashAmount : netExpected) / shift.durationHours
                  : 0;

              const taxBreakdown = record?.taxBreakdown || shift.taxBreakdown;
              const regimeApplied =
                taxBreakdown?.regimeApplied || taxBreakdown?.regime || shift.taxRegime;
              const regimeLabel = regimeApplied ? TAX_REGIME_SHORT_LABEL[regimeApplied] : null;
              const taxProvision =
                taxBreakdown?.retainedAtSource === false
                  ? taxBreakdown.taxVaultProvision || 0
                  : 0;
              const totalTaxDeduction =
                taxBreakdown?.totalDeductions ?? Math.max(0, grossAmount - netExpected);

              const allocatedCents = (state.shiftIncomeAllocations || []).reduce(
                (sum, ledger) => sum + (ledger.allocations[shift.id] || 0),
                0
              );
              const canUndoReconcile = isPaid || isDisputed || allocatedCents > 0;

              const statusText = isPaid
                ? record?.anticipatedAt || shift.anticipatedAt
                  ? 'Pago antecipado'
                  : 'Pago'
                : isOverdue
                  ? overdueDays > 0
                    ? `Atrasado (+${overdueDays}d)`
                    : 'Atrasado'
                  : isDisputed
                    ? 'Glosa parcial'
                    : isDefaulted
                      ? 'Calote confirmado'
                      : v2Status === 'scheduled'
                        ? 'Agendado'
                        : 'A Receber';

              const statusColorClass = isPaid
                ? 'text-[#56F09A]'
                : isOverdue || isDefaulted
                  ? 'text-rose-400'
                  : isDisputed
                    ? 'text-amber-300'
                    : 'text-[#9CA3AF]';

              const cardBorderClass = isPaid
                ? 'border-[#56F09A]/40'
                : isOverdue || isDefaulted
                  ? 'border-rose-500/45'
                  : isDisputed
                    ? 'border-amber-400/45'
                    : 'border-[#383D47] hover:border-[#4A515E]';

              const isAnticipatable = Boolean(
                shift.estimatedPayDate && todayStr < shift.estimatedPayDate
              );

              return (
                <div
                  key={shift.id}
                  className={`p-4 rounded-[22px] bg-[#2F333A] border transition-all flex flex-col justify-between space-y-3 ${cardBorderClass}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <PartnerMonogram name={partnerName} role={partnerRole} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-[#9CA3AF] tabular-nums">
                          <span className="font-semibold text-[#F4F5F7]">{partnerName}</span>
                          <span>·</span>
                          <span className={`font-semibold ${statusColorClass}`}>{statusText}</span>
                          <span>·</span>
                          <span>{shift.durationHours}h</span>
                          {shift.startTime && shift.endTime && (
                            <>
                              <span>·</span>
                              <span className="text-[#7182E3] font-medium">
                                {shift.startTime}–{shift.endTime}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-bold text-sm text-[#F4F5F7] mt-0.5 truncate">
                          {shift.hospitalName}
                        </h3>
                        <p className="text-[11px] text-[#9CA3AF]">
                          {shift.title} · {regimeLabel || contract?.short}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-sm font-black text-[#F4F5F7] block tabular-nums font-display">
                        {formatCurrency(isDisputed ? paidCashAmount : netExpected)}
                      </span>
                      <span className="text-[10px] text-[#56F09A] font-semibold block tabular-nums">
                        R$ {netHourly.toFixed(0)}/h líq.
                      </span>
                      {grossAmount > netExpected && (
                        <span className="text-[10px] text-[#9CA3AF] block tabular-nums">
                          Bruto {formatCurrency(grossAmount)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Dates & Tax Info */}
                  <div className="p-2.5 rounded-xl bg-[#26292E] border border-[#383D47] text-xs space-y-1.5 tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-[#9CA3AF] block">Data do plantão</span>
                        <span className="font-semibold text-[#F4F5F7]">
                          {new Date(shift.dateWorked + 'T12:00:00').toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-[#9CA3AF] block">
                          {isPaid || isDisputed ? 'Recebido em' : 'Previsão de crédito'}
                        </span>
                        <span
                          className={`font-bold ${
                            isPaid
                              ? 'text-[#56F09A]'
                              : isOverdue || isDefaulted
                                ? 'text-rose-400'
                                : isDisputed
                                  ? 'text-amber-300'
                                  : 'text-[#F4F5F7]'
                          }`}
                        >
                          {(isPaid || isDisputed) && (record?.paidAt || shift.actualPayDate)
                            ? new Date(
                                (record?.paidAt || shift.actualPayDate)! + 'T12:00:00'
                              ).toLocaleDateString('pt-BR')
                            : new Date(shift.estimatedPayDate + 'T12:00:00').toLocaleDateString(
                                'pt-BR'
                              )}
                        </span>
                      </div>
                    </div>

                    {totalTaxDeduction > 0 && (
                      <div className="pt-1.5 border-t border-[#383D47] flex items-center justify-between text-[11px] text-[#9CA3AF]">
                        <span>
                          {taxProvision > 0
                            ? 'Provisão Cofre da Receita:'
                            : 'Desconto tributário na fonte:'}
                        </span>
                        <strong className={taxProvision > 0 ? 'text-amber-300' : 'text-[#F4F5F7]'}>
                          {formatCurrency(taxProvision > 0 ? taxProvision : totalTaxDeduction)}
                        </strong>
                      </div>
                    )}
                  </div>

                  {isDisputed && disputedAmount > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 tabular-nums">
                      <strong>Glosa registrada:</strong> entrou {formatCurrency(paidCashAmount)}{' '}
                      líquido · {formatCurrency(disputedAmount)} em contestação
                      {record?.disputeReason || shift.disputeReason
                        ? ` (${record?.disputeReason || shift.disputeReason})`
                        : ''}
                      .
                    </div>
                  )}

                  {isDefaulted && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                      <span>
                        Removido do fluxo de caixa e contabilizado no score do hospital.
                      </span>
                    </div>
                  )}

                  {shift.linkedIncomeId && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#56F09A]">
                      <Link className="w-3.5 h-3.5 shrink-0" />
                      <span>Vinculado ao extrato importado</span>
                    </div>
                  )}

                  {/* Card Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#383D47]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEdit(shift)}
                        aria-label="Editar plantão"
                        className="min-w-[36px] min-h-[36px] p-1.5 rounded-lg hover:bg-[#26292E] text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center justify-center cursor-pointer"
                        title="Editar plantão"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (allocatedCents > 0 || Boolean(shift.linkedIncomeId)) {
                            setActionError(
                              'Este plantão possui recebimento conciliado. Clique em "Desfazer baixa" antes de excluí-lo.'
                            );
                          }
                          deleteMedicalShift(shift.id);
                        }}
                        aria-label="Excluir plantão"
                        className="min-w-[36px] min-h-[36px] p-1.5 rounded-lg hover:bg-rose-500/15 text-[#9CA3AF] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                        title="Excluir plantão"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      {canUndoReconcile && (
                        <button
                          type="button"
                          onClick={() => undoShiftReconciliation(shift.id)}
                          className="min-h-[36px] px-2 text-[11px] text-[#9CA3AF] hover:text-[#F4F5F7] underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Desfazer baixa
                        </button>
                      )}
                    </div>

                    {!isSettled ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={quickSettlingId === shift.id}
                          onClick={() => void handleQuickReceiveBeforeOrFull(shift)}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] font-semibold text-xs transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5 shrink-0" />
                          <span>{isAnticipatable ? 'Recebi Antes' : 'Marcar Pago'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenReconcile(shift, 'csv_statement')}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#26292E] border border-[#383D47] hover:border-[#56F09A] text-[#F4F5F7] font-semibold text-xs transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Conciliar</span>
                        </button>
                      </div>
                    ) : (
                      <span className={`text-xs font-bold flex items-center gap-1 ${statusColorClass}`}>
                        {isDefaulted ? (
                          <Ban className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{statusText}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      <MedicalShiftModal
        key={(editingShift?.id || 'new') + String(isShiftModalOpen)}
        isOpen={isShiftModalOpen}
        onClose={() => {
          setIsShiftModalOpen(false);
          setEditingShift(null);
        }}
        shiftToEdit={editingShift}
      />

      <ReconcileShiftPaymentModal
        key={(reconcilingShift?.id || 'closed') + reconcileInitialMode}
        isOpen={!!reconcilingShift}
        onClose={() => setReconcilingShift(null)}
        shift={reconcilingShift}
        initialMode={reconcileInitialMode}
      />
    </div>
  );
};
