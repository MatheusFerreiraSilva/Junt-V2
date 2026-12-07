import React from 'react';
import { Building2, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { HospitalReliabilityMetrics } from '../../utils/shiftsEngine';

interface HospitalScoreBoardProps {
  hospitalReliabilityMap: Record<string, HospitalReliabilityMetrics>;
  selectedHospitalKey?: string | null;
  onSelectHospital?: (hospitalKey: string | null) => void;
}

export const HospitalScoreBoard: React.FC<HospitalScoreBoardProps> = ({
  hospitalReliabilityMap,
  selectedHospitalKey = null,
  onSelectHospital,
}) => {
  const hospitals = Object.values(hospitalReliabilityMap).sort((a, b) => {
    const rank = { low: 0, medium: 1, high: 2 };
    if (rank[a.reliabilityLevel] !== rank[b.reliabilityLevel]) {
      return rank[a.reliabilityLevel] - rank[b.reliabilityLevel];
    }
    return b.totalShifts - a.totalShifts;
  });

  if (hospitals.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Score de Confiabilidade por Hospital"
      className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#7182E3] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#F4F5F7] font-display">
              Score por Hospital &amp; Pagador
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Pontualidade real vs. previsão contratual, atraso médio e índice de glosa/calote
            </p>
          </div>
        </div>
        {selectedHospitalKey && onSelectHospital && (
          <button
            type="button"
            onClick={() => onSelectHospital(null)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-medium text-[#F4F5F7] hover:border-[#56F09A] cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            Limpar filtro de hospital
          </button>
        )}
      </div>

      <div className="divide-y divide-[#383D47] rounded-2xl bg-[#1E2024] border border-[#383D47] overflow-hidden">
        {hospitals.map((item) => {
          const isSelected = selectedHospitalKey === item.hospitalKey;
          const statusColorClass =
            item.reliabilityLevel === 'high'
              ? 'text-[#56F09A]'
              : item.reliabilityLevel === 'medium'
                ? 'text-amber-300'
                : 'text-rose-400';
          const StatusIcon =
            item.reliabilityLevel === 'high'
              ? CheckCircle2
              : item.reliabilityLevel === 'medium'
                ? AlertTriangle
                : ShieldAlert;

          return (
            <div
              key={item.hospitalKey}
              onClick={() =>
                onSelectHospital?.(isSelected ? null : item.hospitalKey)
              }
              className={`p-3.5 sm:px-4 transition-colors ${
                onSelectHospital ? 'cursor-pointer hover:bg-[#2F333A]/60' : ''
              } ${isSelected ? 'bg-[#2F333A]' : ''}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#F4F5F7] truncate">
                      {item.hospitalName}
                    </span>
                    <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                      · {item.totalShifts} {item.totalShifts === 1 ? 'plantão' : 'plantões'}
                    </span>
                  </div>
                  {item.warningMessage && (
                    <p className="text-[11px] text-[#9CA3AF] mt-0.5">{item.warningMessage}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs tabular-nums shrink-0">
                  <div>
                    <span className="block text-[10px] text-[#9CA3AF]">Pontualidade</span>
                    <span className="font-bold text-[#F4F5F7]">{item.punctualityRatePct}%</span>
                  </div>

                  <div>
                    <span className="block text-[10px] text-[#9CA3AF]">Atraso Médio</span>
                    <span
                      className={`font-bold ${
                        item.averageDelayDays > 0 ? 'text-amber-300' : 'text-[#F4F5F7]'
                      }`}
                    >
                      {item.averageDelayDays > 0 ? `+${item.averageDelayDays}d` : '0d — No prazo'}
                    </span>
                  </div>

                  <div>
                    <span className="block text-[10px] text-[#9CA3AF]">Glosa / Calote</span>
                    <span
                      className={`font-bold ${
                        item.glosaOrDefaultRatePct > 0 ? 'text-rose-400' : 'text-[#F4F5F7]'
                      }`}
                    >
                      {item.glosaOrDefaultRatePct}%
                    </span>
                  </div>

                  <div className="min-w-[116px] sm:text-right">
                    <span className="block text-[10px] text-[#9CA3AF]">Status</span>
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${statusColorClass}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                      {item.statusLabel}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
