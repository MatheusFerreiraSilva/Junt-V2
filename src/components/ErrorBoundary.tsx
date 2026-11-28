import React from 'react';
import { JuntoLogo } from './JuntoLogo';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

/**
 * Catches unexpected render errors so a single broken screen never leaves the
 * whole PWA as a blank page.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[JUNTÔ] Unhandled render error:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="min-h-screen bg-[#1E2024] text-[#F4F5F7] flex items-center justify-center p-6">
        <section className="w-full max-w-md rounded-3xl border border-[#383D47] bg-[#26292E] p-8 shadow-2xl space-y-4">
          <JuntoLogo size="md" variant="mono-mint" animation="float" />
          <h1 className="text-2xl font-bold text-[#F4F5F7]">
            Algo saiu do combinado
          </h1>
          <p className="text-sm leading-relaxed text-[#9CA3AF]">
            Tivemos um imprevisto ao carregar esta parte do JUNTÔ. Seus dados
            continuam salvos — tente recarregar a página.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
            className="w-full rounded-xl px-4 py-3 text-sm font-semibold transition hover:brightness-105 focus:outline-none cursor-pointer"
          >
            Recarregar o app
          </button>
          {this.state.error?.message ? (
            <p className="break-words text-xs text-[#9CA3AF]">
              Detalhe técnico: {this.state.error.message}
            </p>
          ) : null}
        </section>
      </main>
    );
  }
}
