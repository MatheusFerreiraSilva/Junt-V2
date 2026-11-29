import React from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  formatMonthYear,
  formatShortMonthYear,
  getPreviousMonth,
  getNextMonth,
  getMonthProgress,
} from '../utils/formatters';

export interface MonthSelectorProps {
  compact?: boolean;
}

export const MonthSelector: React.FC<MonthSelectorProps> = ({ compact = false }) => {
  const { state, setCurrentMonth } = useFinance();
  const progress = getMonthProgress(state.currentMonth);

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-1 bg-[#26292E] border border-[#383D47] rounded-2xl p-1 text-[#F4F5F7] shrink-0"
        aria-label="Seletor de mês do ciclo"
      >
        <button
          type="button"
          onClick={() => setCurrentMonth(getPreviousMonth(state.currentMonth))}
          className="w-9 h-9 rounded-xl bg-[#2F333A] hover:bg-[#353A42] text-[#F4F5F7] flex items-center justify-center transition-colors border border-[#383D47] cursor-pointer shrink-0"
          title="Mês anterior"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.25]" />
        </button>

        <div className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold whitespace-nowrap tabular-nums">
          <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span className="capitalize">{formatShortMonthYear(state.currentMonth)}</span>
        </div>

        <button
          type="button"
          onClick={() => setCurrentMonth(getNextMonth(state.currentMonth))}
          className="w-9 h-9 rounded-xl bg-[#2F333A] hover:bg-[#353A42] text-[#F4F5F7] flex items-center justify-center transition-colors border border-[#383D47] cursor-pointer shrink-0"
          title="Próximo mês"
          aria-label="Próximo mês"
        >
          <ChevronRight className="w-4 h-4 stroke-[2.25]" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 bg-[#26292E] px-4 py-3 sm:py-3.5 rounded-2xl border border-[#383D47] text-[#F4F5F7]">
      <div className="flex items-center justify-between w-full sm:w-auto gap-2">
        <button
          type="button"
          onClick={() => setCurrentMonth(getPreviousMonth(state.currentMonth))}
          className="w-9 h-9 rounded-xl bg-[#2F333A] hover:bg-[#353A42] text-[#F4F5F7] flex items-center justify-center transition-colors border border-[#383D47] cursor-pointer"
          title="Mês anterior"
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.25]" />
        </button>

        <div className="flex items-center gap-2.5 px-4 py-1.5 rounded-xl bg-[#1E2024] border border-[#383D47]">
          <Calendar className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span className="font-bold text-[#F4F5F7] text-sm sm:text-base tracking-tight whitespace-nowrap font-display">
            {formatMonthYear(state.currentMonth)}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCurrentMonth(getNextMonth(state.currentMonth))}
          className="w-9 h-9 rounded-xl bg-[#2F333A] hover:bg-[#353A42] text-[#F4F5F7] flex items-center justify-center transition-colors border border-[#383D47] cursor-pointer"
          title="Próximo mês"
        >
          <ChevronRight className="w-4 h-4 stroke-[2.25]" />
        </button>
      </div>

      <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-3 text-xs text-[#9CA3AF] font-semibold pt-1 sm:pt-0 border-t sm:border-t-0 border-[#383D47]">
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <span>Ritmo:</span>
          <span className="font-bold text-[#F4F5F7] tabular-nums">{progress.percentPassed}%</span>
        </div>

        <div className="w-24 sm:w-32 h-2.5 bg-[#1E2024] rounded-full overflow-hidden border border-[#383D47] shrink-0">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${progress.percentPassed}%`,
              backgroundColor: 'var(--accent-primary)',
            }}
          />
        </div>

        <span
          className="font-bold whitespace-nowrap text-xs tabular-nums"
          style={{ color: 'var(--accent-primary)' }}
        >
          {progress.daysRemaining === 0 ? 'Mês encerrado' : `Faltam ${progress.daysRemaining} dias`}
        </span>
      </div>
    </div>
  );
};
