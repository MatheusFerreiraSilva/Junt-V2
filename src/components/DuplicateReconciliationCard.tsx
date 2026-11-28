import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useFinance, CATEGORIES_BASE } from '../context/FinanceContext';
import { formatCurrency } from '../utils/formatters';

export const DuplicateReconciliationCard: React.FC = () => {
  const { detectedDuplicates, resolveDuplicateMerge } = useFinance();
  const [dismissedGroupIds, setDismissedGroupIds] = useState<Set<string>>(new Set());
  const [isExpanded, setIsExpanded] = useState(true);

  const activeGroups = detectedDuplicates.filter((g) => !dismissedGroupIds.has(g.id));

  if (activeGroups.length === 0) {
    return null;
  }

  const handleDismiss = (groupId: string) => {
    setDismissedGroupIds((prev) => new Set([...prev, groupId]));
  };

  const handleMergeAll = () => {
    activeGroups.forEach((group) => {
      const idsToDelete = group.duplicates.map((d) => d.id);
      resolveDuplicateMerge(group.primary.id, idsToDelete);
    });
  };

  return (
    <div className="animate-bento-in bg-[#26292E] rounded-3xl p-5 border border-[#383D47] space-y-4 text-[#F4F5F7]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-2xl bg-[#1E2024] border border-[#383D47] text-amber-400 flex items-center justify-center text-lg shrink-0">
            !
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-sm sm:text-base text-[#F4F5F7] font-display">
                Conciliação Inteligente: {activeGroups.length} Lançamento(s) Suspeito(s)
              </h4>
              <span className="text-[11px] font-semibold text-amber-400">
                · Detecção Automática
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF]">
              Transações com valores ou descrições idênticas no mesmo dia. Desejam unificar ou manter ambas?
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeGroups.length > 1 && (
            <button
              type="button"
              onClick={handleMergeAll}
              style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
            >
              Unificar Todas (Manter 1 de cada)
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 rounded-xl bg-[#2F333A] text-[#F4F5F7] border border-[#383D47] cursor-pointer"
            title={isExpanded ? 'Recolher detalhes' : 'Expandir detalhes'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-3 pt-1">
          {activeGroups.map((group) => {
            const cat = CATEGORIES_BASE[group.primary.category];
            const duplicateIds = group.duplicates.map((d) => d.id);

            return (
              <div
                key={group.id}
                className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#383D47] pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{cat?.emoji || '💳'}</span>
                    <span className="text-xs font-bold text-[#F4F5F7]">
                      {group.primary.description}
                    </span>
                    <span className="text-xs font-bold text-rose-400 tabular-nums">
                      {formatCurrency(group.amount)}
                    </span>
                    <span className="text-[11px] text-[#9CA3AF]">
                      · {group.date}
                    </span>
                  </div>

                  <span className="text-[11px] font-semibold text-amber-400">
                    {group.duplicates.length + 1} lançamentos idênticos encontrados
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-[#9CA3AF]">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#26292E] border border-[#383D47]">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#F4F5F7]">Lançamento Principal:</span>
                      <span>{group.primary.description}</span>
                      <span className="text-[#9CA3AF] font-mono">({group.primary.paidBy})</span>
                    </div>
                    <span className="text-[11px] font-bold" style={{ color: 'var(--accent-primary)' }}>
                      Será mantido
                    </span>
                  </div>

                  {group.duplicates.map((dup, idx) => (
                    <div
                      key={dup.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-[#26292E] border border-rose-500/30"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#F4F5F7]">
                          Possível Cópia #{idx + 1}:
                        </span>
                        <span>{dup.description}</span>
                        <span className="text-[#9CA3AF] font-mono">({dup.paidBy})</span>
                      </div>
                      <span className="text-[11px] font-bold text-rose-400">
                        Será removido na unificação
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleDismiss(group.id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#9CA3AF] hover:bg-[#2F333A] hover:text-[#F4F5F7] transition-colors cursor-pointer"
                  >
                    Manter Ambos (São Gastos Diferentes)
                  </button>

                  <button
                    type="button"
                    onClick={() => resolveDuplicateMerge(group.primary.id, duplicateIds)}
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
                    className="px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Unificar (Excluir Cópia)</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
