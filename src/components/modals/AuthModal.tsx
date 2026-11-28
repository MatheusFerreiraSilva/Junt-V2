import React, { useState } from 'react';
import { X, Cloud, Users, Mail, Lock, Check, Sparkles, LogOut, Copy, RefreshCw, Smartphone, Laptop } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { JuntoLogo } from '../JuntoLogo';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAIOnboardingModal?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onOpenAIOnboardingModal }) => {
  const {
    currentUser,
    userProfile,
    coupleAccount,
    signUpWithEmail,
    signInWithEmail,
    signInWithGoogle,
    joinCoupleWithInviteCode,
    signOutUser,
    generateNewInviteCode,
  } = useFinance();

  const [mode, setMode] = useState<'login' | 'signup' | 'join'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const formatAuthError = (err: unknown, fallback: string): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
    const msg = err instanceof Error ? err.message : '';
    if (code.includes('popup-closed')) return 'A janela do Google foi fechada. Você pode tentar novamente.';
    if (code.includes('popup-blocked')) return 'O navegador bloqueou o pop-up do Google. Permita pop-ups e tente novamente.';
    if (code.includes('unauthorized-domain')) return 'Este domínio ainda não está autorizado no Firebase Authentication.';
    if (code.includes('network-request-failed')) return 'Falha de conexão com o Google. Verifique sua internet e tente novamente.';
    if (code.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
      return 'Sem permissão para acessar esta conta no Firestore. Tente sair e entrar novamente.';
    }
    if (msg && !msg.trim().startsWith('{')) return msg;
    return fallback;
  };

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(formatAuthError(err, 'Erro ao realizar login com o Google.'));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      if (mode === 'signup') {
        if (!email || !password || !displayName) {
          setErrorMsg('Por favor, preencha e-mail, senha e seu nome.');
          setLoading(false);
          return;
        }
        await signUpWithEmail(email, password, displayName, displayName, 'Aguardando Par...');
      } else if (mode === 'login') {
        if (!email || !password) {
          setErrorMsg('Por favor, digite seu e-mail e senha.');
          setLoading(false);
          return;
        }
        await signInWithEmail(email, password);
      } else if (mode === 'join') {
        if (!inviteCodeInput) {
          setErrorMsg('Digite o código de convite do seu par.');
          setLoading(false);
          return;
        }
        await joinCoupleWithInviteCode(inviteCodeInput.trim());
      }
      onClose();
    } catch (err: unknown) {
      setErrorMsg(formatAuthError(err, 'Erro ao autenticar. Tente novamente.'));
    } finally {
      setLoading(false);
    }
  };

  const handleCopyInviteCode = () => {
    if (coupleAccount?.inviteCode) {
      navigator.clipboard.writeText(coupleAccount.inviteCode);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 3000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E2024]/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-[#26292E] text-[#F4F5F7] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-[#383D47] bg-[#1E2024]/60">
          <div className="flex items-center gap-3.5">
            <JuntoLogo size="lg" animation="float" />
            <div>
              <h3 className="font-extrabold text-[#F4F5F7] text-base font-display">
                Conta do Casal & Sincronização em Nuvem
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                Acesse o mesmo aplicativo e dados no PC, celular e no celular do seu amor!
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {currentUser ? (
            /* SIGNED IN VIEW */
            <div className="space-y-5">
              <div className="p-4 rounded-2xl bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/30 text-[#F4F5F7] space-y-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[var(--accent-primary)]" />
                  <span className="font-bold text-sm text-[var(--accent-primary)]">Sincronizado na Nuvem Firebase ✅</span>
                </div>
                <p className="text-xs leading-relaxed text-[#9CA3AF]">
                  Conectado como <strong className="text-[#F4F5F7]">{currentUser.email}</strong> ({userProfile?.displayName || 'Usuário'}).
                  Qualquer lançamento feito neste aparelho aparece instantaneamente nos outros aparelhos conectados do casal!
                </p>
              </div>

              {/* Couple Invite Code Box */}
              {coupleAccount && (
                <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase text-[#9CA3AF] tracking-wider block">
                        Código do Casal (Para Conectar Outro Celular)
                      </span>
                      <span className="text-xs break-all font-semibold text-[var(--accent-primary)] font-mono block my-0.5">
                        {coupleAccount.inviteCode || 'Nenhum convite ativo'}
                      </span>
                    </div>

                    <button
                      onClick={handleCopyInviteCode}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] text-[#F4F5F7] text-xs font-bold transition-all cursor-pointer shrink-0"
                    >
                      {copiedInvite ? <Check className="w-4 h-4 text-[var(--accent-primary)]" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedInvite ? 'Copiado!' : 'Copiar Código'}</span>
                    </button>
                  </div>

                  <button
                    className="w-full py-2.5 px-4 rounded-xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] text-[#F4F5F7] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all"
                    onClick={async () => { try { await generateNewInviteCode(); } catch (cause) { setErrorMsg(cause instanceof Error ? cause.message : 'Não foi possível gerar o convite.'); } }}
                  >
                    <RefreshCw size={15} />
                    Gerar novo convite
                  </button>
                  <p className="text-[11px] text-[#9CA3AF] leading-normal">
                    💡 Instale o app no celular do seu par ou entre no computador, crie a conta dele(a) e digite este código de convite para sincronizarem em tempo real.
                  </p>
                </div>
              )}

              {/* Device Icons Display */}
              <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex items-center justify-around text-xs text-[#F4F5F7] font-bold">
                <div className="flex items-center gap-1.5">
                  <Laptop className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>Computador</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>Seu Celular</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <span>Celular do Par</span>
                </div>
              </div>

              {/* AI Setup Action */}
              {onOpenAIOnboardingModal && (
                <button
                  type="button"
                  onClick={onOpenAIOnboardingModal}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-[var(--accent-primary)] hover:opacity-90 text-[#1E2024] font-semibold text-xs active:scale-95 transition-all cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Calibrar Divisões do Casal com IA</span>
                </button>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  onClick={signOutUser}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold hover:bg-rose-500/20 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sair da Conta</span>
                </button>
              </div>
            </div>
          ) : (
            /* NOT SIGNED IN VIEW — FORM */
            <form onSubmit={handleAuth} className="space-y-4">
              {/* Mode Selector Tabs */}
              <div className="flex items-center p-1 bg-[#1E2024] border border-[#383D47] rounded-2xl">
                <button
                  type="button"
                  onClick={() => setMode('signup')}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#383D47]'
                      : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                  }`}
                >
                  Criar Conta Casal
                </button>
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#383D47]'
                      : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                  }`}
                >
                  Já Tenho Conta
                </button>
                <button
                  type="button"
                  onClick={() => setMode('join')}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                    mode === 'join'
                      ? 'bg-[#2F333A] text-[#F4F5F7] border border-[#383D47]'
                      : 'text-[#9CA3AF] hover:text-[#F4F5F7]'
                  }`}
                >
                  Conectar Código
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold">
                  {errorMsg}
                </div>
              )}

              {mode === 'signup' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#9CA3AF]">Seu Nome</label>
                  <input
                    type="text"
                    placeholder="Ex: Matheus"
                    value={displayName}
                    onChange={e => setDisplayName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] text-xs font-bold"
                    required
                  />
                </div>
              )}

              {mode !== 'join' && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#9CA3AF]">E-mail</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]" />
                      <input
                        type="email"
                        placeholder="seu@email.com"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] text-xs font-bold"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#9CA3AF]">Senha</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]" />
                      <input
                        type="password"
                        placeholder="••••••••"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-[#F4F5F7] placeholder:text-[#6B7280] text-xs font-bold"
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              {mode === 'join' && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#9CA3AF]">
                    Digite o Código de 6 Dígitos do Casal
                  </label>
                  <input
                    type="text"
                    maxLength={128}
                    placeholder="Ex: AB12CD"
                    value={inviteCodeInput}
                    onChange={e => setInviteCodeInput(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl bg-[#2F333A] border border-[#383D47] text-center font-black text-xl tracking-widest font-display text-[var(--accent-primary)] uppercase"
                    required
                  />
                  <p className="text-[11px] text-[#9CA3AF] text-center">
                    Peça o código de convite que aparece na tela do celular do seu par.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-2xl bg-[var(--accent-primary)] hover:opacity-90 text-[#1E2024] font-semibold text-xs active:scale-95 transition-all flex items-center justify-center gap-2 mt-2 cursor-pointer"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Cloud className="w-4 h-4" />}
                <span>
                  {mode === 'signup'
                    ? 'Criar Conta & Sincronizar Nuvem'
                    : mode === 'login'
                    ? 'Entrar e Carregar Dados'
                    : 'Conectar Celular com o Código'}
                </span>
              </button>

              {mode !== 'join' && (
                <>
                  <div className="relative flex py-1 items-center">
                    <div className="flex-grow border-t border-[#383D47]"></div>
                    <span className="flex-shrink mx-3 text-[#9CA3AF] text-[10px] font-bold uppercase tracking-wider">ou</span>
                    <div className="flex-grow border-t border-[#383D47]"></div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleAuth}
                    disabled={loading}
                    className="w-full py-3 rounded-2xl border border-[#383D47] bg-[#2F333A] hover:bg-[#383D47] text-[#F4F5F7] font-extrabold text-xs active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path
                        fill="#EA4335"
                        d="M23.49 12.275c0-.825-.075-1.62-.21-2.385H12v4.515h6.45c-.277 1.485-1.11 2.745-2.355 3.585v2.985h3.81c2.228-2.055 3.585-5.085 3.585-8.7z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.955-1.08 7.935-2.91l-3.81-2.985c-1.058.705-2.415 1.125-4.125 1.125-3.18 0-5.865-2.145-6.825-5.025H1.23v3.09C3.21 21.09 7.32 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.175 14.205c-.24-.72-.375-1.485-.375-2.205s.135-1.485.375-2.205V6.705H1.23C.435 8.355 0 10.155 0 12s.435 3.645 1.23 5.295l3.945-3.09z"
                      />
                      <path
                        fill="#4285F4"
                        d="M12 4.75c1.77 0 3.345.61 4.59 1.8l3.435-3.435C17.94 1.185 15.225 0 12 0 7.32 0 3.21 2.91 1.23 6.705l3.945 3.09c.96-2.88 3.645-5.04 6.825-5.04z"
                      />
                    </svg>
                    <span>Entrar rápido com o Google</span>
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
