import React, { useState, useEffect } from 'react';
import {
  X,
  Trash2,
  CheckCheck,
  Send,
  Smartphone,
  CheckCircle2,
  Zap,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../utils/formatters';
import {
  getNotificationLogs,
  getNotificationMetrics,
  detectPlatform,
  getIOSInstallationStatus,
  triggerWeeklyPulseNotification,
  triggerUrgencyNotification,
  triggerConquestNotification,
  buildWeeklyPulseData,
  NotificationLogRecord,
  NotificationMetrics,
} from '../utils/notificationEngine';
import { WeeklyPulseModal } from './modals/WeeklyPulseModal';

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenDepositModal?: (bankId?: string) => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    state,
    totalIncome,
    installmentLimitPercentage,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    updateAlertRule,
    depositToProtection,
    depositToFreedom,
    depositToGoal,
    incomingProposalsForMe = [],
    approveRuleProposal,
    rejectRuleProposal,
  } = useFinance();

  const [cosignBusyId, setCosignBusyId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'notifications' | 'pulse' | 'metrics' | 'rules'>('notifications');
  const [logs, setLogs] = useState<NotificationLogRecord[]>([]);
  const [metrics, setMetrics] = useState<NotificationMetrics>(getNotificationMetrics());
  const [isPulseModalOpen, setIsPulseModalOpen] = useState(false);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);

  const iosStatus = getIOSInstallationStatus();
  const platform = detectPlatform();

  useEffect(() => {
    if (isOpen) {
      setLogs(getNotificationLogs());
      setMetrics(getNotificationMetrics());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const weeklyPulse = buildWeeklyPulseData(state, totalIncome);

  const handleTestWeeklyPulse = async () => {
    const res = await triggerWeeklyPulseNotification(state, totalIncome, true);
    setTestFeedback(res.message);
    setLogs(getNotificationLogs());
    setMetrics(getNotificationMetrics());
    setTimeout(() => setTestFeedback(null), 4000);
  };

  const handleTestUrgency = async () => {
    const res = await triggerUrgencyNotification('category_blown', {
      categoryName: 'Lazer',
      overAmount: 180,
    }, true);
    setTestFeedback(res.message);
    setLogs(getNotificationLogs());
    setMetrics(getNotificationMetrics());
    setTimeout(() => setTestFeedback(null), 4000);
  };

  const handleTestConquest = async () => {
    const res = await triggerConquestNotification('reserve_completed', {}, true);
    setTestFeedback(res.message);
    setLogs(getNotificationLogs());
    setMetrics(getNotificationMetrics());
    setTimeout(() => setTestFeedback(null), 4000);
  };

  const handleExecutePulseAction = (action: any) => {
    if (action.actionKey === 'deposit_protection') {
      depositToProtection(action.suggestedAmount || 200);
    } else if (action.actionKey === 'deposit_freedom') {
      depositToFreedom(action.suggestedAmount || 60);
    } else if (action.actionKey === 'deposit_goal' && action.targetId) {
      depositToGoal(action.targetId, action.suggestedAmount || 300);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center sm:items-start justify-center sm:justify-end p-3 sm:p-6 bg-[#1E2024]/80 backdrop-blur-xs animate-in fade-in">
        {/* Click outside to close */}
        <div className="absolute inset-0" onClick={onClose} />

        <div className="relative z-10 w-full max-w-lg bg-[#26292E] text-[#F4F5F7] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[88vh] sm:mt-14">
          {/* Header */}
          <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[#383D47] bg-[#1E2024]/60 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] text-[var(--accent-primary)] flex items-center justify-center text-base font-bold shrink-0">
                🔔
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-[#F4F5F7] text-sm truncate font-display">
                    Sistema de Notificações Juntô
                  </h3>
                  <span className="text-[10px] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/30 font-bold px-2 py-0.5 rounded-full">
                    Brasília (GMT-3)
                  </span>
                </div>
                <p className="text-[11px] text-[#9CA3AF] truncate">
                  O Pulso Semanal, Urgências & Conquistas com Anti-Spam
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {unreadNotificationsCount > 0 && (
                <button
                  onClick={markAllNotificationsRead}
                  className="px-2.5 py-1.5 rounded-xl hover:bg-[#2F333A] text-[#9CA3AF] hover:text-[#F4F5F7] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Marcar todas como lidas"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span className="hidden sm:inline text-[11px]">Lidas</span>
                </button>
              )}
              <button
                onClick={onClose}
                className="w-9 h-9 rounded-2xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Feedback Toast */}
          {testFeedback && (
            <div className="mx-4 mt-3 p-3 rounded-2xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-semibold flex items-center gap-2 shadow-md animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{testFeedback}</span>
            </div>
          )}

          {/* iOS Standalone Warning Banner if in iOS Safari browser */}
          {iosStatus.isIOS && !iosStatus.isStandalone && (
            <div className="mx-4 mt-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-300">
                <Smartphone className="w-4 h-4" />
                <span>Instalação no iPhone Necessária</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                No iPhone, a Apple só libera o recebimento de notificações se o app estiver instalado na Tela de Início. Toque em <strong>Compartilhar ⎋</strong> no Safari e selecione <strong>"Adicionar à Tela de Início"</strong>.
              </p>
            </div>
          )}

          {/* Tab Switcher */}
          <div className="grid grid-cols-4 px-3 pt-2 border-b border-[#383D47] bg-[#1E2024]/50 text-center">
            <button
              onClick={() => setActiveTab('notifications')}
              className={`pb-2 text-[11px] font-bold border-b-2 transition-colors cursor-pointer ${
                activeTab === 'notifications'
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
            >
              Avisos ({state.notifications.length})
            </button>
            <button
              onClick={() => setActiveTab('pulse')}
              className={`pb-2 text-[11px] font-bold border-b-2 transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                activeTab === 'pulse'
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
            >
              <span>🕊️</span>
              <span>O Pulso</span>
            </button>
            <button
              onClick={() => setActiveTab('metrics')}
              className={`pb-2 text-[11px] font-bold border-b-2 transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                activeTab === 'metrics'
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
            >
              <span>📊</span>
              <span>Auditoria</span>
            </button>
            <button
              onClick={() => setActiveTab('rules')}
              className={`pb-2 text-[11px] font-bold border-b-2 transition-colors cursor-pointer ${
                activeTab === 'rules'
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
            >
              Disparos
            </button>
          </div>

          {/* Tab Contents */}
          <div className="p-4 overflow-y-auto flex-1 space-y-3">
            {/* TAB 1: NOTIFICAÇÕES GERAIS */}
            {activeTab === 'notifications' && (
              <>
                {incomingProposalsForMe.length > 0 && (
                  <div
                    data-testid="notification-cosign-banner"
                    className="p-3.5 rounded-2xl bg-[#7182E3]/15 border border-[#7182E3]/40 space-y-2.5 text-xs"
                  >
                    <div className="font-bold text-[#F4F5F7] flex items-center justify-between gap-2">
                      <span>Co-assinatura Bilateral Pendente ({incomingProposalsForMe.length})</span>
                      <span className="text-[10px] text-[#7182E3] uppercase font-bold">
                        Protocolo D.5
                      </span>
                    </div>
                    {incomingProposalsForMe.map((prop) => (
                      <div
                        key={prop.id}
                        className="p-2.5 rounded-xl bg-[#1E2024] border border-[#383D47] space-y-2"
                      >
                        <div className="font-semibold text-[#F4F5F7]">{prop.summary}</div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={cosignBusyId === prop.id || !approveRuleProposal}
                            onClick={() => {
                              if (!prop.id || !approveRuleProposal) return;
                              setCosignBusyId(prop.id);
                              void approveRuleProposal(prop.id)
                                .then(() => {
                                  setTestFeedback('Regra co-assinada e aplicada ao casal.');
                                  setTimeout(() => setTestFeedback(null), 4000);
                                })
                                .catch((err) => {
                                  setTestFeedback(
                                    err instanceof Error ? err.message : 'Erro ao co-assinar.'
                                  );
                                })
                                .finally(() => setCosignBusyId(null));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#56F09A] text-[#1E2024] font-bold text-[11px] cursor-pointer disabled:opacity-50"
                          >
                            Co-assinar e Aplicar
                          </button>
                          <button
                            type="button"
                            disabled={cosignBusyId === prop.id || !rejectRuleProposal}
                            onClick={() => {
                              if (!prop.id || !rejectRuleProposal) return;
                              setCosignBusyId(prop.id);
                              void rejectRuleProposal(prop.id)
                                .then(() => {
                                  setTestFeedback('Proposta recusada.');
                                  setTimeout(() => setTestFeedback(null), 4000);
                                })
                                .finally(() => setCosignBusyId(null));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                          >
                            Recusar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {state.notifications.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <span className="text-3xl block">✨</span>
                  <p className="text-xs font-bold text-[#F4F5F7]">
                    Nenhuma notificação pendente
                  </p>
                  <p className="text-[11px] text-[#9CA3AF]">
                    As notificações do ritual semanal, conquistas e alertas aparecerão aqui.
                  </p>
                </div>
              ) : (
                state.notifications.map(notif => (
                  <div
                    key={notif.id}
                    onClick={() => markNotificationRead(notif.id)}
                    className={`p-3.5 rounded-2xl border transition-all text-xs cursor-pointer relative group ${
                      notif.isRead
                        ? 'bg-[#1E2024] border-[#383D47] text-[#9CA3AF]'
                        : 'bg-[var(--accent-primary)]/10 border-[var(--accent-primary)]/30 text-[#F4F5F7]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <span className="text-base shrink-0 mt-0.5">
                          {notif.type === 'alert' ? '⚠️' : notif.type === 'success' ? '🎉' : '🕊️'}
                        </span>
                        <div>
                          <div className="font-bold text-[#F4F5F7]">{notif.title}</div>
                          <p className="text-[11px] text-[#9CA3AF] mt-0.5 leading-relaxed">
                            {notif.message}
                          </p>
                          <span className="text-[10px] text-[#6B7280] mt-1 block">
                            {notif.timestamp}
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={e => {
                          e.stopPropagation();
                          deleteNotification(notif.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 text-[#6B7280] hover:text-rose-400 p-1 rounded-md transition-all shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
              </>
            )}

            {/* TAB 2: O PULSO SEMANAL */}
            {activeTab === 'pulse' && (
              <div className="space-y-4">
                <div className="p-4 rounded-3xl bg-[#1E2024] text-[#F4F5F7] space-y-3 border border-[var(--accent-secondary)]/40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase text-[var(--accent-secondary)] flex items-center gap-1.5">
                      <span>🕊️</span>
                      <span>O Pulso de Domingo — 19h30</span>
                    </span>
                    <span className="text-[10px] bg-[#2F333A] border border-[#383D47] px-2 py-0.5 rounded-full text-[#9CA3AF]">
                      Ritual Semanal
                    </span>
                  </div>

                  <p className="text-xs text-[#9CA3AF] leading-relaxed">
                    Todo domingo às 19h30 (Horário de Brasília), o Juntô envia o resumo da semana em 3 linhas na tela de bloqueio. Ao tocar, abre a experiência completa em 5 blocos.
                  </p>

                  <button
                    onClick={() => setIsPulseModalOpen(true)}
                    className="w-full py-2.5 rounded-xl bg-[var(--accent-primary)] hover:opacity-90 text-[#1E2024] font-semibold text-xs shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <span>Abrir Tela Cheia do Pulso da Semana (5 Blocos)</span>
                    <Zap className="w-4 h-4" />
                  </button>
                </div>

                {/* Lock Screen Preview Card */}
                <div className="p-4 rounded-3xl bg-[#1E2024] text-[#F4F5F7] border border-[#383D47] space-y-2">
                  <span className="text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider block">
                    Como aparece na Tela de Bloqueio do Celular:
                  </span>

                  <div className="p-3.5 rounded-2xl bg-[#26292E] border border-[#383D47] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                      <span className="flex items-center gap-1 font-bold text-[#F4F5F7]">
                        <span>JUNTÔ</span>
                        <span>·</span>
                        <span>agora</span>
                      </span>
                      <span>Domingo 19:30</span>
                    </div>
                    <div className="font-bold text-xs text-[#F4F5F7]">
                      {weeklyPulse.title}
                    </div>
                    <div className="text-[11px] text-[var(--accent-primary)] font-semibold tabular-nums">
                      Entrou {formatCurrency(weeklyPulse.incomeThisWeek)} · Saiu {formatCurrency(weeklyPulse.spentThisWeek)} · Restam {formatCurrency(weeklyPulse.remainingThisMonth)}
                    </div>
                    <div className="text-[10px] text-[#9CA3AF] leading-snug">
                      {weeklyPulse.observationTitle}. Toque para abrir os 5 blocos da semana.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: MÉTRICAS & AUDITORIA */}
            {activeTab === 'metrics' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                  <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
                    <span className="text-[10px] text-[#9CA3AF] uppercase font-bold block">Enviadas</span>
                    <span className="text-xl font-black text-[#F4F5F7] tabular-nums">
                      {metrics.totalSent}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/30">
                    <span className="text-[10px] text-[var(--accent-primary)] uppercase font-bold block">Abertas</span>
                    <span className="text-xl font-black text-[var(--accent-primary)] tabular-nums">
                      {metrics.totalOpened}
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--accent-secondary)]/10 border border-[var(--accent-secondary)]/30">
                    <span className="text-[10px] text-[var(--accent-secondary)] uppercase font-bold block">Taxa Abertura</span>
                    <span className="text-xl font-black text-[var(--accent-secondary)] tabular-nums">
                      {metrics.openRatePct}%
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
                    <span className="text-[10px] text-[#9CA3AF] uppercase font-bold block">Ignoradas</span>
                    <span className="text-xl font-black text-[#9CA3AF] tabular-nums">
                      {metrics.totalIgnored}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-3xl bg-[#1E2024] border border-[#383D47] space-y-2.5 text-xs">
                  <span className="font-extrabold text-[#F4F5F7] text-xs block">
                    Checklist de Verificação Técnica:
                  </span>

                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA3AF]">1. Dispositivo Detectado:</span>
                      <strong className="text-[#F4F5F7] capitalize">{platform}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA3AF]">2. Fuso Horário Configurado:</span>
                      <strong className="text-[var(--accent-primary)]">América/São Paulo (GMT-3) ✓</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA3AF]">3. Sistema Anti-Spam:</span>
                      <strong className="text-[var(--accent-primary)]">Máx 1/dia + Repouso 22h-08h ✓</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA3AF]">4. Hierarquia de Prioridades:</span>
                      <strong className="text-[var(--accent-primary)]">Urgência &gt; Conquista &gt; Pulso ✓</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA3AF]">5. Modo Faculdade Adaptado:</span>
                      <strong className="text-[var(--accent-primary)]">Ativo (Bolsa & Semestres) ✓</strong>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-[#9CA3AF] uppercase tracking-wider block">
                    Histórico Recente de Disparos:
                  </span>

                  {logs.length === 0 ? (
                    <div className="text-center py-4 text-xs text-[#6B7280]">
                      Nenhum disparo registrado ainda.
                    </div>
                  ) : (
                    logs.slice(0, 5).map(log => (
                      <div
                        key={log.id}
                        className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#F4F5F7] truncate">
                            {log.title}
                          </div>
                          <span className="text-[10px] text-[#6B7280]">
                            {new Date(log.sentAt).toLocaleString('pt-BR')} · {log.priority}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            log.status === 'opened'
                              ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]'
                              : 'bg-[#2F333A] text-[#9CA3AF]'
                          }`}
                        >
                          {log.status === 'opened' ? 'Aberta ✓' : 'Enviada'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: DISPAROS & REGRAS */}
            {activeTab === 'rules' && (
              <div className="space-y-4">
                <div className="text-[11px] text-[#9CA3AF]">
                  Teste o recebimento das 3 notificações premium no seu celular:
                </div>

                <div className="space-y-2.5">
                  <button
                    onClick={handleTestWeeklyPulse}
                    className="w-full p-3 rounded-2xl bg-[var(--accent-secondary)]/10 hover:bg-[var(--accent-secondary)]/20 border border-[var(--accent-secondary)]/30 text-left transition-all flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <span className="font-bold text-[#F4F5F7] text-xs block">
                        🕊️ Testar: Notificação Semanal "O Pulso"
                      </span>
                      <span className="text-[11px] text-[#9CA3AF]">
                        Dispara a mensagem do ritual de domingo (19h30) com seus números reais
                      </span>
                    </div>
                    <Send className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
                  </button>

                  <button
                    onClick={handleTestUrgency}
                    className="w-full p-3 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-left transition-all flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <span className="font-bold text-rose-200 text-xs block">
                        ⚠️ Testar: Notificação de Urgência
                      </span>
                      <span className="text-[11px] text-rose-300/80">
                        Dispara aviso calmo sobre limite de categoria atingido
                      </span>
                    </div>
                    <Send className="w-4 h-4 text-rose-400 shrink-0" />
                  </button>

                  <button
                    onClick={handleTestConquest}
                    className="w-full p-3 rounded-2xl bg-[var(--accent-primary)]/10 hover:bg-[var(--accent-primary)]/20 border border-[var(--accent-primary)]/30 text-left transition-all flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <span className="font-bold text-[#F4F5F7] text-xs block">
                        🎉 Testar: Notificação de Conquista
                      </span>
                      <span className="text-[11px] text-[#9CA3AF]">
                        Dispara mensagem celebratória de reserva completa ou meta atingida
                      </span>
                    </div>
                    <Send className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  </button>
                </div>

                {/* Configurable Alert Triggers */}
                <div className="pt-2 border-t border-[#383D47] space-y-2">
                  <span className="text-[11px] font-bold text-[#F4F5F7] block">
                    Gatilhos Automáticos Ativos:
                  </span>

                  {state.alertRules.map(rule => {
                    const isParcelRule = rule.type === 'parcel_limit' || rule.id === 'rule-3';
                    const ruleTitle = isParcelRule
                      ? `Avisar se parcelas passarem de ${installmentLimitPercentage}% da renda`
                      : rule.title;

                    return (
                      <div
                        key={rule.id}
                        className="p-3 rounded-2xl border border-[#383D47] bg-[#1E2024] flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="font-bold text-[#F4F5F7]">
                          {ruleTitle}
                        </span>

                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={e => updateAlertRule({ ...rule, title: ruleTitle, enabled: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-[#2F333A] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-[#F4F5F7] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#F4F5F7] after:border-[#383D47] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--accent-primary)]"></div>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Screen Weekly Pulse Modal */}
      <WeeklyPulseModal
        isOpen={isPulseModalOpen}
        onClose={() => setIsPulseModalOpen(false)}
        pulseData={weeklyPulse}
        onExecuteAction={handleExecutePulseAction}
      />
    </>
  );
};
