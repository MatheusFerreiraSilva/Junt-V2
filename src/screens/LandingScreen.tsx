import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  LoaderCircle,
  Stethoscope,
  Target,
  Wallet,
  ShieldCheck,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { JuntoLogo } from '../components/JuntoLogo';
import couplePhoto from '../assets/images/couple_planning_finances_1791083523726.jpg';

export const LandingScreen: React.FC = () => {
  const { signUpWithEmail, signInWithEmail, signInWithGoogle, signInAsGuest } = useFinance();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const runAuth = async (action: () => Promise<unknown>) => {
    setError('');
    setLoading(true);
    try {
      await action();
    } catch (cause: unknown) {
      const code =
        typeof cause === 'object' && cause !== null && 'code' in cause ? String(cause.code) : '';
      const msg = cause instanceof Error ? cause.message : '';
      setError(
        code.includes('invalid-credential')
          ? 'E-mail ou senha não conferem. Confira os dados e tente de novo.'
          : code.includes('email-already-in-use')
          ? 'Este e-mail já tem uma conta. Use a opção Entrar.'
          : code.includes('popup-closed')
          ? 'A janela do Google foi fechada. Você pode tentar novamente.'
          : code.includes('popup-blocked')
          ? 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.'
          : code.includes('unauthorized-domain')
          ? 'Este domínio ainda não está autorizado no Firebase Authentication.'
          : code.includes('operation-not-allowed')
          ? 'O login com Google não está habilitado no Firebase Authentication.'
          : code.includes('account-exists-with-different-credential')
          ? 'Este e-mail já está cadastrado com outro método de acesso.'
          : code.includes('network-request-failed')
          ? 'Falha de rede ao conectar com o Google. Verifique sua internet e tente novamente.'
          : code.includes('permission-denied') || msg.includes('Missing or insufficient permissions')
          ? 'Sem permissão no Firestore para carregar esta conta. Tente novamente em instantes.'
          : 'Não foi possível acessar agora. Confira sua conexão e tente novamente.'
      );
    } finally {
      setLoading(false);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void runAuth(() =>
      mode === 'signup'
        ? signUpWithEmail(email.trim(), password, displayName.trim(), displayName.trim(), 'Aguardando Par...')
        : signInWithEmail(email.trim(), password)
    );
  };

  const changeMode = () => {
    setMode(mode === 'login' ? 'signup' : 'login');
    setError('');
  };

  return (
    <div className="min-h-dvh bg-[#1E2024] text-[#F4F5F7] relative overflow-x-hidden flex flex-col">
      {/* Brilho radial sutil (8%) em menta e índigo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(600px circle at 18% 18%, rgba(86, 240, 154, 0.08), transparent 65%), radial-gradient(640px circle at 82% 24%, rgba(113, 130, 227, 0.08), transparent 65%)',
        }}
      />

      <header className="relative z-10 max-w-7xl w-full mx-auto h-20 px-6 lg:px-12 flex items-center justify-between gap-8 border-b border-[#383D47]">
        <JuntoLogo size="sm" showWordmark interactive />
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#9CA3AF]">
          <a href="#welcome-heading" className="hover:text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0">
            Cascata 60/30/10
          </a>
          <a href="#welcome-pillars" className="hover:text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0">
            Privacidade
          </a>
          <a href="#access-heading" className="hover:text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0">
            Acesso
          </a>
        </nav>
        <button
          type="button"
          onClick={changeMode}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#26292E] border border-[#383D47] hover:border-[#4A515E] text-xs font-semibold text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          {mode === 'login' ? 'Criar uma conta' : 'Já tenho conta'}
          <ArrowUpRight className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
        </button>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-6 lg:px-12 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <section className="lg:col-span-7 space-y-8" aria-labelledby="welcome-heading">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <div className="shrink-0 self-start sm:self-center">
              <JuntoLogo size="hero" animation="orbit" interactive />
            </div>
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#9CA3AF]">
                Finanças para a vida a dois
              </p>
              <h1
                id="welcome-heading"
                className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-[#F4F5F7] max-w-xl"
              >
                Cuidar do agora.{' '}
                <span style={{ color: 'var(--accent-primary)' }}>Construir o depois.</span>
              </h1>
              <p className="text-sm sm:text-base text-[#9CA3AF] leading-relaxed max-w-lg">
                Entre plantões, rotina e planos compartilhados, o dinheiro do casal flui em uma cascata previsível e sem vigilância.
              </p>
            </div>
          </div>

          <div className="relative h-56 sm:h-64 rounded-2xl overflow-hidden border border-[#383D47] bg-[#26292E]">
            <img
              src={couplePhoto}
              alt="Casal conversando sobre seus planos em casa"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1E2024]/90 via-[#1E2024]/25 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto flex items-center gap-3 px-4 py-3 rounded-xl bg-[#26292E]/95 border border-[#383D47]">
              <ShieldCheck className="w-5 h-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <div className="text-xs leading-snug text-[#F4F5F7]">
                <span className="text-[#9CA3AF] block">Um passo de cada vez.</span>
                <strong>Privacidade individual + clareza compartilhada.</strong>
              </div>
            </div>
          </div>

          <div id="welcome-pillars" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[#26292E] border border-[#383D47] space-y-2">
              <Wallet className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
              <strong className="block text-sm font-semibold text-[#F4F5F7]">O mês, com clareza</strong>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Entradas, cascata 60/30/10 e escolhas em um só lugar.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#26292E] border border-[#383D47] space-y-2">
              <Target className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
              <strong className="block text-sm font-semibold text-[#F4F5F7]">Planos que se encontram</strong>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Metas em comum e mesada privada protegida por regras.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#26292E] border border-[#383D47] space-y-2">
              <Stethoscope className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
              <strong className="block text-sm font-semibold text-[#F4F5F7]">Ritmo da medicina</strong>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Plantões previstos e conciliação direta no extrato.
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5" aria-labelledby="access-heading">
          <div className="bg-[#26292E] border border-[#383D47] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Seu espaço Juntô
                </p>
                <h2 id="access-heading" className="text-2xl font-bold text-[#F4F5F7] mt-1">
                  {mode === 'login' ? 'Que bom ter você aqui.' : 'Vamos começar?'}
                </h2>
              </div>
              <JuntoLogo size="sm" animation="float" />
            </div>

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              {mode === 'login'
                ? 'Entre para continuar cuidando dos seus planos.'
                : 'Comece com seu perfil. Depois, convide seu par.'}
            </p>

            <form onSubmit={submit} className="space-y-4" aria-busy={loading}>
              {mode === 'signup' && (
                <div className="space-y-1.5">
                  <label htmlFor="welcome-name" className="block text-xs font-semibold text-[#9CA3AF]">
                    Como você quer ser chamado?
                  </label>
                  <input
                    id="welcome-name"
                    name="name"
                    autoComplete="given-name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    maxLength={80}
                    placeholder="Seu nome"
                    disabled={loading}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm text-[#F4F5F7] placeholder-[#6B7280] focus:outline-none focus:border-[#56F09A]"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="welcome-email" className="block text-xs font-semibold text-[#9CA3AF]">
                  E-mail
                </label>
                <input
                  id="welcome-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="voce@exemplo.com"
                  disabled={loading}
                  aria-describedby={error ? 'welcome-error' : undefined}
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm text-[#F4F5F7] placeholder-[#6B7280] focus:outline-none focus:border-[#56F09A]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="welcome-password" className="block text-xs font-semibold text-[#9CA3AF]">
                  Senha
                </label>
                <div className="relative">
                  <input
                    id="welcome-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    minLength={mode === 'signup' ? 6 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder={mode === 'signup' ? 'Pelo menos 6 caracteres' : 'Sua senha'}
                    disabled={loading}
                    aria-describedby={error ? 'welcome-error' : undefined}
                    className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm text-[#F4F5F7] placeholder-[#6B7280] focus:outline-none focus:border-[#56F09A]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1.5 top-1.5 w-10 h-10 grid place-items-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  id="welcome-error"
                  role="alert"
                  className="rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 px-3.5 py-2.5 text-xs leading-relaxed"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
                className="w-full min-h-[48px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2.5 hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <LoaderCircle size={18} className="animate-spin" />
                    Aguarde um instante
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Entrar no meu espaço' : 'Criar minha conta'}
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center gap-3 text-[11px] text-[#6B7280]">
              <span className="h-px flex-1 bg-[#383D47]" />
              ou
              <span className="h-px flex-1 bg-[#383D47]" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void runAuth(signInWithGoogle)}
              className="w-full min-h-[46px] rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#F4F5F7] text-xs font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M21.6 12.2c0-.7-.1-1.4-.2-2.2H12v4.1h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.2 3-7.4Z"
                />
                <path
                  fill="#34A853"
                  d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H3v2.6A10 10 0 0 0 12 22Z"
                />
                <path
                  fill="#FBBC05"
                  d="M6.3 13.9a6 6 0 0 1 0-3.8V7.5H3a10 10 0 0 0 0 9l3.3-2.6Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8A9.6 9.6 0 0 0 12 2a10 10 0 0 0-9 5.5l3.3 2.6C7.1 7.7 9.4 5.9 12 5.9Z"
                />
              </svg>
              Continuar com o Google
            </button>

            <p className="text-xs text-[#9CA3AF] text-center">
              {mode === 'login' ? 'Ainda não tem conta?' : 'Já faz parte?'}{' '}
              <button
                type="button"
                onClick={changeMode}
                disabled={loading}
                style={{ color: 'var(--accent-primary)' }}
                className="font-semibold underline underline-offset-4 cursor-pointer"
              >
                {mode === 'login' ? 'Começar por aqui' : 'Entrar'}
              </button>
            </p>
          </div>

          <div className="mt-4 text-center space-y-1.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => void runAuth(async () => signInAsGuest())}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#383D47] bg-[#26292E] hover:border-[#4A515E] text-xs font-semibold text-[#F4F5F7] transition-colors cursor-pointer disabled:opacity-60"
            >
              Conhecer o aplicativo <ArrowUpRight size={15} />
            </button>
            <p className="text-[11px] text-[#9CA3AF]">
              Acesso local para explorar. Conexões bancárias exigem login.
            </p>
          </div>
        </section>
      </main>

      <footer className="relative z-10 max-w-7xl w-full mx-auto border-t border-[#383D47] px-6 lg:px-12 py-5 flex flex-col sm:flex-row justify-between gap-2 text-xs text-[#9CA3AF]">
        <span>JUNTÔ · Um plano com espaço para dois.</span>
        <span>Feito para acompanhar a vida real.</span>
      </footer>
    </div>
  );
};
