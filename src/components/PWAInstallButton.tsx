import React, { useState } from 'react';
import { Download, Smartphone, Share2, PlusSquare, Check, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { LOGO_PRIMARY_DARK } from '../assets/brand';

interface PWAInstallButtonProps {
  variant?: 'header' | 'banner' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  // If already running inside standalone app, do not show install prompt
  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#2F333A] text-[#56F09A] text-xs font-bold border border-[#383D47]">
          <Check className="w-4 h-4" />
          <span>App Instalado no Celular (PWA Ativo)</span>
        </div>
      );
    }
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      setIsInstalling(true);
      await install();
      setIsInstalling(false);
    } else if (isIOS) {
      setShowIOSGuide(true);
    } else {
      setShowIOSGuide(true);
    }
  };

  if (variant === 'header') {
    return (
      <>
        <button
          onClick={handleInstallClick}
          title="Instalar aplicativo no celular ou computador"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#2F333A] hover:bg-[#353A42] text-[#F4F5F7] border border-[#383D47] text-[11px] sm:text-xs font-bold transition-all active:scale-95 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#56F09A]" />
          <span className="hidden xs:inline">Instalar App</span>
        </button>

        {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} isIOS={isIOS} />}
      </>
    );
  }

  if (variant === 'banner') {
    return (
      <>
        <div className="p-4 sm:p-5 rounded-3xl bg-[#26292E] border border-[#383D47] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#1E2024] border border-[#383D47] overflow-hidden flex items-center justify-center shrink-0">
              <img
                src={LOGO_PRIMARY_DARK}
                alt="Ícone oficial do Juntô"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-[#F4F5F7]">
                  Instale o App no seu Celular
                </h4>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-[rgba(86,240,154,0.14)] text-[#56F09A] border border-[#383D47] font-extrabold uppercase">
                  PWA
                </span>
              </div>
              <p className="text-xs text-[#9CA3AF] mt-0.5 max-w-xl">
                Receba notificações na tela de bloqueio com as revisões mensais do casal na primeira segunda-feira do mês e acerte tudo em 5 minutos.
              </p>
            </div>
          </div>

          <button
            onClick={handleInstallClick}
            disabled={isInstalling}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] text-xs font-extrabold transition-all active:scale-95 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{isInstalling ? 'Instalando...' : 'Instalar Agora'}</span>
          </button>
        </div>

        {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} isIOS={isIOS} />}
      </>
    );
  }

  // Settings variant
  return (
    <>
      <button
        onClick={handleInstallClick}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] text-xs font-bold active:scale-95 transition-all cursor-pointer"
      >
        <Smartphone className="w-4 h-4" />
        <span>Instalar App no Dispositivo</span>
      </button>

      {showIOSGuide && <IOSInstallModal onClose={() => setShowIOSGuide(false)} isIOS={isIOS} />}
    </>
  );
};

const IOSInstallModal: React.FC<{ onClose: () => void; isIOS: boolean }> = ({ onClose, isIOS }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E2024]/80 backdrop-blur-xs animate-in fade-in">
      <div className="w-full max-w-md bg-[#26292E] rounded-3xl p-6 shadow-2xl border border-[#383D47] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1E2024] border border-[#383D47] overflow-hidden shrink-0">
              <img
                src={LOGO_PRIMARY_DARK}
                alt="Juntô"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <h3 className="font-bold text-base text-[#F4F5F7]">
                Como instalar no {isIOS ? 'iPhone / iPad' : 'Celular'}
              </h3>
              <p className="text-xs text-[#9CA3AF]">
                Instalação rápida em 2 toques
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar guia de instalação"
            className="p-2 rounded-xl text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-3 text-xs text-[#9CA3AF]">
          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-[#56F09A] text-[#1E2024] font-bold text-xs flex items-center justify-center shrink-0">
              1
            </span>
            <p className="pt-0.5">
              Toque no botão <strong className="text-[#F4F5F7]">Compartilhar</strong> (ícone de quadrado com seta para cima <Share2 className="w-3.5 h-3.5 inline mx-0.5 text-[#7182E3]" />) na barra inferior do Safari.
            </p>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-[#56F09A] text-[#1E2024] font-bold text-xs flex items-center justify-center shrink-0">
              2
            </span>
            <p className="pt-0.5">
              Role a lista para baixo e toque em <strong className="text-[#F4F5F7]">"Adicionar à Tela de Início"</strong> (<PlusSquare className="w-3.5 h-3.5 inline mx-0.5 text-[#56F09A]" />).
            </p>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-6 h-6 rounded-full bg-[#7182E3] text-[#F4F5F7] font-bold text-xs flex items-center justify-center shrink-0">
              3
            </span>
            <p className="pt-0.5">
              Toque em <strong className="text-[#F4F5F7]">"Adicionar"</strong> no canto superior direito. Pronto! O app abrirá em tela cheia com notificações de revisão mensal.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] font-bold text-xs transition-all active:scale-95 cursor-pointer"
        >
          Entendido
        </button>
      </div>
    </div>
  );
};
