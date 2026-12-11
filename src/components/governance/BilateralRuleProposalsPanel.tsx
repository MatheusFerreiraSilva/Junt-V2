import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  GOVERNED_RULES_CATALOG,
  buildRuleProposalDiffRows,
} from '../../domain/bilateralGovernanceEngine';
import type { GovernedRuleKey, SharedRuleProposal } from '../../types/finance';

interface BilateralRuleProposalsPanelProps {
  compact?: boolean;
}

export const BilateralRuleProposalsPanel: React.FC<BilateralRuleProposalsPanelProps> = ({
  compact = false,
}) => {
  const {
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    requiresBilateralCoSign = false,
    incomingProposalsForMe = [],
    outgoingProposalsByMe = [],
    resolvedRuleProposals = [],
    approveRuleProposal,
    rejectRuleProposal,
    cancelRuleProposal,
  } = useFinance();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const memberUids = householdConfig?.memberUids ?? [];
  const p1Uid =
    coupleAccount?.partner1Uid || memberUids[0] || currentUser?.uid || 'local-user';
  const p2Uid = coupleAccount?.partner2Uid || memberUids[1];
  const p1Name = state?.profile?.partner1Name || 'Parceiro 1';
  const p2Name =
    state?.profile?.partner2Name && state.profile.partner2Name !== 'Aguardando Par...'
      ? state.profile.partner2Name
      : 'Parceiro 2';

  const resolveUserName = (uid?: string | null): string => {
    if (!uid) return 'Cônjuge';
    if (uid === p2Uid && p2Uid !== p1Uid) return p2Name;
    if (uid === p1Uid) return p1Name;
    return currentUser?.displayName || 'Cônjuge';
  };

  const recentResolved = useMemo(
    () => resolvedRuleProposals.slice(0, compact ? 3 : 8),
    [resolvedRuleProposals, compact]
  );

  const handleApprove = async (proposal: SharedRuleProposal) => {
    if (!proposal.id) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusyId(proposal.id);
    try {
      await approveRuleProposal(proposal.id);
      setFeedback(`Acordo co-assinado e aplicado: "${proposal.summary}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao aprovar proposta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (proposal: SharedRuleProposal) => {
    if (!proposal.id) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusyId(proposal.id);
    try {
      await rejectRuleProposal(proposal.id);
      setFeedback(`Proposta recusada: "${proposal.summary}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao recusar proposta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (proposal: SharedRuleProposal) => {
    if (!proposal.id) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusyId(proposal.id);
    try {
      await cancelRuleProposal(proposal.id);
      setFeedback(`Proposta retirada: "${proposal.summary}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cancelar proposta.');
    } finally {
      setBusyId(null);
    }
  };

  const hasAnyProposals =
    incomingProposalsForMe.length > 0 ||
    outgoingProposalsByMe.length > 0 ||
    recentResolved.length > 0;

  return (
    <section
      data-testid="bilateral-rule-proposals-panel"
      className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <ShieldCheck className="w-4 h-4 text-[#56F09A]" />
            <h3 className="text-base font-extrabold text-[#F4F5F7] font-display">
              Acordos e Co-Assinatura do Casal
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                requiresBilateralCoSign
                  ? 'bg-[#56F09A]/15 text-[#56F09A] border-[#56F09A]/30'
                  : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47]'
              }`}
            >
              {requiresBilateralCoSign ? 'Co-assinatura bilateral ativa' : 'Modo solo / direto'}
            </span>
          </div>
          <p className="text-xs text-[#9CA3AF] leading-relaxed max-w-2xl">
            {requiresBilateralCoSign
              ? 'Alterações em regras do casal (tetos da cascata, meses do Escudo, Protocolo X e reequilíbrio) só entram em vigor após aprovação do outro cônjuge.'
              : 'Quando o segundo cônjuge estiver pareado, mudanças em regras compartilhadas exigirão dupla assinatura antes de aplicar.'}
          </p>
        </div>

        {incomingProposalsForMe.length > 0 && (
          <span
            data-testid="incoming-cosign-badge"
            className="px-3 py-1 rounded-full bg-[#7182E3]/20 border border-[#7182E3]/40 text-[#7182E3] text-xs font-extrabold tabular-nums"
          >
            {incomingProposalsForMe.length} aguardando sua assinatura
          </span>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className="p-3 rounded-2xl bg-[#56F09A]/15 border border-[#56F09A]/40 text-[#56F09A] text-xs font-bold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold"
        >
          {errorMsg}
        </div>
      )}

      {!hasAnyProposals ? (
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-5 text-xs text-[#9CA3AF] flex items-center gap-2.5">
          <FileCheck2 className="w-4 h-4 text-[#56F09A] shrink-0" />
          <span>
            Nenhuma alteração de regra pendente. Todas as regras compartilhadas estão em consenso.
          </span>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Incoming for my signature */}
          {incomingProposalsForMe.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#56F09A]">
                Aguardando Sua Co-Assinatura ({incomingProposalsForMe.length})
              </div>
              {incomingProposalsForMe.map((prop) => {
                const meta = GOVERNED_RULES_CATALOG[prop.targetRuleKey as GovernedRuleKey];
                const diffRows = buildRuleProposalDiffRows(prop);
                const isBusy = busyId === prop.id;
                return (
                  <div
                    key={prop.id}
                    data-testid={`incoming-proposal-${prop.id}`}
                    className="rounded-2xl bg-[#1E2024] border border-[#56F09A]/40 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-[#7182E3] block">
                          {meta?.title || prop.targetRuleKey} · Proposto por {resolveUserName(prop.proposedByUid)}
                        </span>
                        <h4 className="text-sm font-bold text-[#F4F5F7] mt-0.5">
                          {prop.summary}
                        </h4>
                      </div>
                      <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                        {prop.createdAt ? new Date(prop.createdAt).toLocaleDateString('pt-BR') : ''}
                      </span>
                    </div>

                    {diffRows.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {diffRows.map((row) => (
                          <div
                            key={row.field}
                            className="rounded-xl bg-[#26292E] border border-[#383D47] px-3 py-2 flex items-center justify-between gap-2 tabular-nums"
                          >
                            <span className="text-[#9CA3AF] truncate">{row.field}</span>
                            <span className="font-bold text-[#F4F5F7] shrink-0">
                              <span className="text-[#9CA3AF] line-through mr-1.5">
                                {row.beforeLabel}
                              </span>
                              <span className="text-[#56F09A]">{row.afterLabel}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReject(prop)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-rose-400 text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Recusar</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApprove(prop)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#56F09A] hover:opacity-90 text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Co-assinar e Aplicar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Outgoing awaiting partner */}
          {outgoingProposalsByMe.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#7182E3]">
                Enviadas por Você — Aguardando Par ({outgoingProposalsByMe.length})
              </div>
              {outgoingProposalsByMe.map((prop) => {
                const diffRows = buildRuleProposalDiffRows(prop);
                const isBusy = busyId === prop.id;
                return (
                  <div
                    key={prop.id}
                    data-testid={`outgoing-proposal-${prop.id}`}
                    className="rounded-2xl bg-[#1E2024] border border-[#7182E3]/40 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Clock className="w-4 h-4 text-[#7182E3] shrink-0" />
                        <span className="text-sm font-bold text-[#F4F5F7] truncate">
                          {prop.summary}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCancel(prop)}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-rose-400 text-[#9CA3AF] hover:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cancelar proposta</span>
                      </button>
                    </div>

                    {diffRows.length > 0 && (
                      <div className="flex flex-wrap gap-2 text-[11px] text-[#9CA3AF] tabular-nums">
                        {diffRows.map((row) => (
                          <span
                            key={row.field}
                            className="px-2.5 py-1 rounded-lg bg-[#26292E] border border-[#383D47]"
                          >
                            {row.field}: {row.beforeLabel} →{' '}
                            <strong className="text-[#F4F5F7]">{row.afterLabel}</strong>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Resolved audit trail */}
          {recentResolved.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                Histórico de Acordos ({recentResolved.length})
              </div>
              <div className="space-y-1.5">
                {recentResolved.map((prop) => (
                  <div
                    key={prop.id}
                    className="rounded-xl bg-[#1E2024] border border-[#383D47] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#F4F5F7]">{prop.summary}</span>
                      <span className="text-[11px] text-[#9CA3AF] block">
                        Proposta por {resolveUserName(prop.proposedByUid)} · Resolvida por{' '}
                        {resolveUserName(prop.resolvedByUid)}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-bold ${
                        prop.status === 'approved' ? 'text-[#56F09A]' : 'text-rose-400'
                      }`}
                    >
                      {prop.status === 'approved' ? 'Co-assinada' : 'Recusada'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
