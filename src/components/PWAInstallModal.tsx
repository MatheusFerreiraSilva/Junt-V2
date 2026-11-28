import React from 'react';
import { X, Smartphone, Download, Share, PlusSquare, Check, Sparkles } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { LOGO_PRIMARY_DARK } from '../assets/brand';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({ isOpen, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    const success = await install();
    if (success) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E2024]/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-md bg-[#26292E] text-[#F4F5F7] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 pt-5 pb-3 border-b border-[#383D47] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1E2024] border border-[#383D47] overflow-hidden flex items-center justify-center shrink-0">
              <img
                src={LOGO_PRIMARY_DARK}
                alt="Ícone oficial do Juntô"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <h3 className="font-extrabold text-[#F4F5F7] text-base font-display">
                Instalar no Celular (PWA)
              </h3>
              <p className="text-[11px] text-[#9CA3AF]">
                Notificações na tela de bloqueio e acesso com 1 toque
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Fechar modal de instalação"
            className="w-10 h-10 rounded-2xl bg-[#2F333A] hover:bg-[#353A42] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs">
          {/* Benefits Callout */}
          <div className="p-4 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-2">
            <div className="flex items-center gap-2 text-[#56F09A] font-extrabold text-xs">
              <Sparkles className="w-4 h-4 text-[#56F09A]" />
              <span>Por que instalar como aplicativo?</span>
            </div>
            <ul className="space-y-1.5 text-[#9CA3AF] text-[11px] leading-relaxed">
              <li className="flex items-start gap-1.5">
                <span className="text-[#56F09A] font-bold">•</span>
                <span><strong className="text-[#F4F5F7]">Notificações como WhatsApp:</strong> Lembretes da revisão mensal na primeira segunda-feira do mês às 20h.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <span className="text-[#7182E3] font-bold">•</span>
                <span><strong className="text-[#F4F5F7]">Acesso direto:</strong> Ícone oficial do Juntô na tela inicial sem barras de navegador.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <span className="text-[#56F09A] font-bold">•</span>
                <span><strong className="text-[#F4F5F7]">Offline & Rápido:</strong> Carregamento instantâneo mesmo sem internet.</span>
              </li>
            </ul>
          </div>

          {/* Android / Desktop Chrome 1-Click Install Flow */}
          {isInstallable && (
            <div className="space-y-3">
              <p className="text-[#9CA3AF] text-xs leading-relaxed">
                Seu navegador é compatível com a instalação direta em 1 toque:
              </p>
              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-[#56F09A] hover:brightness-105 text-[#1E2024] font-extrabold text-sm active:scale-95 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Instalar Aplicativo Agora</span>
              </button>
            </div>
          )}

          {/* iOS Safari Guided Steps */}
          {isIOS && (
            <div className="p-4 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-3">
              <div className="flex items-center gap-2 font-bold text-[#F4F5F7] text-xs">
                <Smartphone className="w-4 h-4 text-[#7182E3]" />
                <span>Como instalar no iPhone / iPad (iOS):</span>
              </div>
              <ol className="space-y-2 text-[#9CA3AF] text-xs">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#56F09A] text-[#1E2024] flex items-center justify-center font-bold text-[10px] shrink-0">
                    1
                  </span>
                  <span>
                    Abra este link no <strong className="text-[#F4F5F7]">Safari</strong> e toque no botão <strong className="text-[#F4F5F7]">Compartilhar</strong> (<Share className="inline w-3.5 h-3.5 mx-0.5 text-[#7182E3]" /> na barra inferior).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#56F09A] text-[#1E2024] flex items-center justify-center font-bold text-[10px] shrink-0">
                    2
                  </span>
                  <span>
                    Role para baixo e toque em <strong className="text-[#F4F5F7]">Adicionar à Tela de Início</strong> (<PlusSquare className="inline w-3.5 h-3.5 mx-0.5 text-[#56F09A]" />).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#7182E3] text-[#F4F5F7] flex items-center justify-center font-bold text-[10px] shrink-0">
                    3
                  </span>
                  <span>
                    Toque em <strong className="text-[#F4F5F7]">Adicionar</strong> no canto superior direito. Pronto! O app aparecerá junto com seus outros aplicativos.
                  </span>
                </li>
              </ol>
            </div>
          )}

          {/* Already installed feedback */}
          {isInstalled && (
            <div className="p-4 rounded-2xl bg-[rgba(86,240,154,0.14)] border border-[#383D47] text-[#56F09A] flex items-center gap-2.5">
              <Check className="w-5 h-5 text-[#56F09A] shrink-0" />
              <span className="font-bold">
                O aplicativo já está instalado e funcionando no modo PWA standalone!
              </span>
            </div>
          )}

          {/* Android Manual instructions fallback */}
          {!isInstallable && !isIOS && !isInstalled && (
            <div className="p-4 rounded-2xl bg-[#2F333A] border border-[#383D47] space-y-2">
              <span className="font-bold text-[#F4F5F7] block">
                No Chrome / Edge (Android e PC):
              </span>
              <p className="text-[#9CA3AF] text-[11px]">
                Toque nos <strong className="text-[#F4F5F7]">3 pontinhos (Menu)</strong> do navegador e selecione <strong className="text-[#F4F5F7]">"Instalar aplicativo"</strong> ou <strong className="text-[#F4F5F7]">"Adicionar à tela inicial"</strong>.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
