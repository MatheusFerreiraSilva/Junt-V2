import React from 'react';
import {
  X,
  Sparkles,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Calendar,
  ChevronRight,
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { WeeklyPulseData } from '../../utils/notificationEngine';

interface WeeklyPulseModalProps {
  isOpen: boolean;
  onClose: () => void;
  pulseData: WeeklyPulseData;
  onExecuteAction: (action: WeeklyPulseData['actionItem']) => void;
}

export const WeeklyPulseModal: React.FC<WeeklyPulseModalProps> = ({
  isOpen,
  onClose,
  pulseData,
  onExecuteAction,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#1E2024]/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative z-10 w-full max-w-2xl bg-[#26292E] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden flex flex-col max-h-[92vh] text-[#F4F5F7]">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#1E2024] text-[#F4F5F7] shrink-0 border-b border-[#383D47]">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-xl shrink-0 font-bold">
              🕊️
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-base sm:text-lg font-display text-[#F4F5F7]">
                  {pulseData.title}
                </h3>
                <span className="text-[11px] text-[#9CA3AF] font-semibold">
                  · Domingo 19h30
                </span>
              </div>
              <p className="text-xs text-[#9CA3AF] line-clamp-1">{pulseData.subtitle}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-2xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        {/* 5 Distinct Blocks Container */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {/* BLOCO 1 */}
          <div className="space-y-2">
            <span className="text-[11px] font-black uppercase text-[#6B7280] tracking-wider block">
              Bloco 1 — A Semana em Três Números
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-[#2F333A] border border-[var(--accent-primary)]/30 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-[var(--accent-primary)] uppercase tracking-wide flex items-center gap-1">
                  <ArrowDownLeft className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Entrou na Semana
                </span>
                <span className="text-2xl sm:text-3xl font-black text-[var(--accent-primary)] font-display tabular-nums my-1">
                  {formatCurrency(pulseData.incomeThisWeek)}
                </span>
                <span className="text-[10px] text-[#9CA3AF] font-medium">
                  Receitas registradas nos últimos 7 dias
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-[#2F333A] border border-rose-500/30 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-rose-400 uppercase tracking-wide flex items-center gap-1">
                  <ArrowUpRight className="w-3.5 h-3.5 text-rose-400" />
                  Saiu na Semana
                </span>
                <span className="text-2xl sm:text-3xl font-black text-rose-400 font-display tabular-nums my-1">
                  {formatCurrency(pulseData.spentThisWeek)}
                </span>
                <span className="text-[10px] text-[#9CA3AF] font-medium">
                  Total de gastos dos últimos 7 dias
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-[#2F333A] border border-[var(--accent-secondary)]/30 flex flex-col justify-between">
                <span className="text-[11px] font-bold text-[var(--accent-secondary)] uppercase tracking-wide flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
                  Ainda Podem Gastar
                </span>
                <span className="text-2xl sm:text-3xl font-black text-[#F4F5F7] font-display tabular-nums my-1">
                  {formatCurrency(pulseData.remainingThisMonth)}
                </span>
                <span className="text-[10px] text-[#9CA3AF] font-medium">
                  Margem livre para o resto do mês
                </span>
              </div>
            </div>
          </div>

          {/* BLOCO 2 */}
          <div className="p-4 sm:p-5 rounded-3xl bg-[#2F333A] border border-[#383D47] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase text-[var(--accent-secondary)] tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--accent-secondary)]" />
                Bloco 2 — A Observação da Semana
              </span>
              {pulseData.observationMetric && (
                <span className="text-[11px] font-extrabold text-[var(--accent-secondary)] tabular-nums">
                  {pulseData.observationMetric}
                </span>
              )}
            </div>
            <h4 className="font-extrabold text-[#F4F5F7] text-base">
              {pulseData.observationTitle}
            </h4>
            <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed font-medium">
              {pulseData.observationText}
            </p>
          </div>

          {/* BLOCO 3 */}
          <div className="p-4 sm:p-5 rounded-3xl bg-[#2F333A] border border-[var(--accent-primary)]/40 space-y-3">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/30 text-[var(--accent-primary)] flex items-center justify-center font-bold text-sm">
                ⚡
              </span>
              <div>
                <span className="text-[10px] font-black uppercase text-[var(--accent-primary)] tracking-wider block">
                  Bloco 3 — A Ação Recomendada da Semana (Uma Só)
                </span>
                <h4 className="font-extrabold text-[#F4F5F7] text-sm sm:text-base">
                  {pulseData.actionTitle}
                </h4>
              </div>
            </div>

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              {pulseData.actionText}
            </p>

            <button
              onClick={() => {
                onExecuteAction(pulseData.actionItem);
                onClose();
              }}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:brightness-105 text-[#1E2024] font-semibold text-xs shadow-sm flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
            >
              <span>{pulseData.actionItem.label}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* BLOCO 4 */}
          <div className="space-y-2">
            <span className="text-[11px] font-black uppercase text-[#6B7280] tracking-wider block">
              Bloco 4 — A Semana que Vem (Sem Surpresas)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {pulseData.upcomingEvents.map(evt => (
                <div
                  key={evt.id}
                  className="p-3 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Calendar className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                    <span className="font-bold text-[#F4F5F7] truncate">
                      {evt.title}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    {evt.amount && (
                      <span className="font-black text-[#F4F5F7] block tabular-nums">
                        {formatCurrency(evt.amount)}
                      </span>
                    )}
                    <span className="text-[10px] text-[#6B7280] font-medium tabular-nums">{evt.dueDate}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* BLOCO 5 */}
          <div className="p-4 rounded-2xl bg-[#1E2024] text-[#F4F5F7] border border-[#383D47] flex items-center gap-3">
            <span className="text-2xl shrink-0">
              {pulseData.humanTouchMood === 'good'
                ? '🌿'
                : pulseData.humanTouchMood === 'tight'
                ? '💪'
                : pulseData.humanTouchMood === 'conquest'
                ? '🏆'
                : '✨'}
            </span>
            <div className="space-y-0.5">
              <span className="text-[10px] font-bold text-[#6B7280] uppercase tracking-wider block">
                Bloco 5 — O Toque Humano
              </span>
              <p className="text-xs sm:text-sm font-semibold text-[#F4F5F7] leading-snug">
                "{pulseData.humanTouchMessage}"
              </p>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-[#1E2024] border-t border-[#383D47] flex items-center justify-between shrink-0">
          <span className="text-[11px] text-[#9CA3AF]">
            Ritual de Domingo Juntô · Horário de Brasília
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] text-[#F4F5F7] font-bold text-xs transition-colors cursor-pointer"
          >
            Fechar Pulso
          </button>
        </div>
      </div>
    </div>
  );
};
