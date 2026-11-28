import React, { useState } from 'react';
import {
  Sparkles,
  Target,
  Shield,
  X,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { CategoryKey } from '../types/finance';
import { formatCurrency } from '../utils/formatters';

interface AIPredictiveInsightsCardProps {
  className?: string;
  onOpenGoalModal?: () => void;
  onNavigateToGoals?: () => void;
  onOpenExpenseModal?: (categoryKey?: CategoryKey) => void;
}

export const AIPredictiveInsightsCard: React.FC<AIPredictiveInsightsCardProps> = ({
  className = '',
}) => {
  const {
    aiPredictiveInsights,
    applyAISuggestionAction,
    dismissAISuggestion,
    state,
  } = useFinance();

  const [appliedFeedback, setAppliedFeedback] = useState<string | null>(null);

  const activeInsights = aiPredictiveInsights.filter(i => i.status === 'active');

  const handleActionClick = (
    insightId: string,
    actionType: 'use_reward' | 'send_to_goal' | 'keep_buffer',
    feedbackMessage: string
  ) => {
    applyAISuggestionAction(insightId, actionType);
    setAppliedFeedback(feedbackMessage);
    setTimeout(() => {
      setAppliedFeedback(null);
    }, 5000);
  };

  if (activeInsights.length === 0) {
    return (
      <div
        className={`animate-bento-in bg-[#26292E] rounded-3xl p-5 sm:p-6 border border-[#383D47] flex flex-wrap items-center justify-between gap-4 text-[#F4F5F7] ${className}`}
      >
        <div className="flex items-center gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-bold text-sm sm:text-base text-[#F4F5F7] font-display">
                Inteligência do Junto — Sincronia em Dia
              </h4>
              <span className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
                · Pacing Ativo
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              Acompanhando o ritmo de abastecimento e as sobras do casal para sugerir oportunidades reais.
            </p>
          </div>
        </div>

        <div className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
          <span>{state.profile.partner1Name} &amp; {state.profile.partner2Name} em harmonia</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {appliedFeedback && (
        <div
          className="p-4 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-between"
          style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{appliedFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setAppliedFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeInsights.map((insight) => {
        return (
          <div
            key={insight.id}
            className="animate-bento-in rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4 text-[#F4F5F7]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-center text-2xl shrink-0">
                  {insight.emoji}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className="font-bold uppercase tracking-wider"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {insight.badgeText}
                    </span>
                    <span className="text-[#9CA3AF]">· IA do Junto</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[#F4F5F7] font-display mt-0.5">
                    {insight.title}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => dismissAISuggestion(insight.id)}
                className="p-1.5 rounded-xl text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] transition-colors cursor-pointer"
                title="Pular sugestão"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#F4F5F7] leading-relaxed bg-[#1E2024] p-4 rounded-2xl border border-[#383D47]">
              {insight.message}
            </p>

            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF] block">
                Escolha com 1 toque:
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {insight.options.useReward && (
                  <button
                    type="button"
                    onClick={() =>
                      handleActionClick(
                        insight.id,
                        'use_reward',
                        'Recompensa ativada! Limite ajustado para o momento especial de vocês.'
                      )
                    }
                    className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] hover:border-[#4A515E] text-[#F4F5F7] text-left transition-colors cursor-pointer flex flex-col justify-between space-y-1.5"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-bold flex items-center gap-1.5 text-amber-400">
                        <Sparkles className="w-4 h-4" />
                        <span>Opção 1</span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-snug">
                        {insight.options.useReward.label}
                      </div>
                      <p className="text-[10px] text-[#9CA3AF] line-clamp-2 mt-0.5">
                        {insight.options.useReward.description}
                      </p>
                    </div>
                  </button>
                )}

                {insight.options.sendToGoal && (
                  <button
                    type="button"
                    onClick={() =>
                      handleActionClick(
                        insight.id,
                        'send_to_goal',
                        `Sobra de ${formatCurrency(insight.options.sendToGoal?.amount || 0)} transferida direto para seu objetivo!`
                      )
                    }
                    className="p-3.5 rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between space-y-1.5"
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-bold flex items-center gap-1.5">
                        <Target className="w-4 h-4" />
                        <span>Opção 2</span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-snug">
                        {insight.options.sendToGoal.label}
                      </div>
                      <p className="text-[10px] opacity-80 line-clamp-2 mt-0.5">
                        {insight.options.sendToGoal.description}
                      </p>
                    </div>
                  </button>
                )}

                {insight.options.keepBuffer && (
                  <button
                    type="button"
                    onClick={() =>
                      handleActionClick(
                        insight.id,
                        'keep_buffer',
                        'Saldo preservado na conta como amortecedor de caixa para o mês.'
                      )
                    }
                    className="p-3.5 rounded-2xl bg-[#1E2024] hover:bg-[#2F333A] text-[#F4F5F7] border border-[#383D47] text-left transition-colors cursor-pointer flex flex-col justify-between space-y-1.5"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className="text-xs font-bold flex items-center gap-1.5"
                        style={{ color: 'var(--accent-secondary)' }}
                      >
                        <Shield className="w-4 h-4" />
                        <span>Opção 3</span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#9CA3AF]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-snug">
                        {insight.options.keepBuffer.label}
                      </div>
                      <p className="text-[10px] text-[#9CA3AF] line-clamp-2 mt-0.5">
                        {insight.options.keepBuffer.description}
                      </p>
                    </div>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
