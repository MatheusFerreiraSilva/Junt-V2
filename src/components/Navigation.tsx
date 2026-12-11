import React, { useState } from 'react';
import { CoupleMonogramPair, PartnerMonogram } from './PartnerMonogram';
import {
  Home,
  Stethoscope,
  Calendar,
  PieChart,
  CreditCard,
  Target,
  Settings,
  TrendingUp,
  BarChart2,
  Bell,
  Sparkles,
  Menu,
  X,
  ListFilter,
  Cloud,
  Plus,
  Coins,
  ChevronRight,
  Users,
  FileSpreadsheet,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { JuntoLogo } from './JuntoLogo';

export type ScreenId =
  | 'home'
  | 'calendar'
  | 'categories'
  | 'transactions'
  | 'installments'
  | 'goals'
  | 'trends'
  | 'settings'
  | 'projections'
  | 'shifts'
  | 'couple_hub';

interface NavigationProps {
  currentScreen: ScreenId;
  onSelectScreen: (screen: ScreenId) => void;
  onOpenExpenseModal: () => void;
  onOpenIncomeModal: () => void;
  onOpenInstallmentModal: () => void;
  onOpenBankSyncModal: () => void;
  onOpenNotifications: () => void;
  onOpenChat: () => void;
  onOpenAuthModal: () => void;
  onOpenAIOnboardingModal: () => void;
  onOpenStrategicIntentModal?: () => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentScreen,
  onSelectScreen,
  onOpenExpenseModal,
  onOpenIncomeModal,
  onOpenInstallmentModal,
  onOpenBankSyncModal,
  onOpenNotifications,
  onOpenChat,
  onOpenAuthModal,
  onOpenAIOnboardingModal,
  onOpenStrategicIntentModal,
}) => {
  const {
    state,
    blownCategories,
    isInstallmentCommitmentHigh,
    unreadNotificationsCount,
    isCloudSynced,
    viewLens = 'couple',
    setViewLens,
    currentUser,
    coupleAccount,
    householdConfig,
    incomingProposalsForMe = [],
  } = useFinance();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isQuickActionModalOpen, setIsQuickActionModalOpen] = useState(false);

  const p1Short = state.profile.partner1Name?.trim().split(' ')[0] || 'Você';
  const isPartner2 = Boolean(
    (coupleAccount?.partner2Uid && currentUser?.uid && coupleAccount.partner2Uid === currentUser.uid) ||
      (householdConfig?.memberUids?.length >= 2 &&
        currentUser?.uid &&
        householdConfig.memberUids[1] === currentUser.uid)
  );
  const partnerRole: 'primary' | 'partner' = isPartner2 ? 'partner' : 'primary';
  const ownProfileName = isPartner2
    ? state.profile.partner2Name && state.profile.partner2Name !== 'Aguardando Par...'
      ? state.profile.partner2Name
      : currentUser?.displayName || 'Você'
    : state.profile.partner1Name || currentUser?.displayName || 'Você';
  const ownFirstName = ownProfileName.trim().split(' ')[0] || 'Você';

  const pendingCoSignCount = incomingProposalsForMe.length;

  const navItems: {
    id: ScreenId;
    label: string;
    icon: React.ReactNode;
    warning?: boolean;
    badgeCount?: number;
  }[] = [
    { id: 'home', label: 'Início', icon: <Home className="w-4 h-4 shrink-0" /> },
    { id: 'couple_hub', label: 'Mesada', icon: <Users className="w-4 h-4 shrink-0" /> },
    { id: 'calendar', label: 'Calendário', icon: <Calendar className="w-4 h-4 shrink-0" /> },
    {
      id: 'categories',
      label: 'Gastos',
      icon: <PieChart className="w-4 h-4 shrink-0" />,
      warning: blownCategories.length > 0,
    },
    { id: 'transactions', label: 'Extrato', icon: <ListFilter className="w-4 h-4 shrink-0" /> },
    {
      id: 'installments',
      label: 'Crédito & Débito',
      icon: <CreditCard className="w-4 h-4 shrink-0" />,
      warning: isInstallmentCommitmentHigh,
    },
    { id: 'goals', label: 'Investimentos', icon: <Target className="w-4 h-4 shrink-0" /> },
    { id: 'shifts', label: 'Plantões', icon: <Stethoscope className="w-4 h-4 shrink-0" /> },
    { id: 'trends', label: 'Tendências', icon: <BarChart2 className="w-4 h-4 shrink-0" /> },
    { id: 'projections', label: 'Projeções', icon: <TrendingUp className="w-4 h-4 shrink-0" /> },
    {
      id: 'settings',
      label: 'Ajustes',
      icon: <Settings className="w-4 h-4 shrink-0" />,
      badgeCount: pendingCoSignCount,
    },
  ];

  const handleMobileNav = (id: ScreenId) => {
    onSelectScreen(id);
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      {/* DESKTOP SIDEBAR NAVIGATION */}
      <aside className="hidden lg:flex flex-col w-64 xl:w-72 h-screen sticky top-0 shrink-0 border-r border-[#383D47] bg-[#1E2024] text-[#F4F5F7] z-40">
        <div className="p-4 xl:p-5 border-b border-[#383D47] space-y-3 shrink-0">
          <button
            type="button"
            onClick={() => onSelectScreen('home')}
            className="flex items-center gap-2 text-left focus:outline-none w-full group cursor-pointer"
          >
            <JuntoLogo size="sm" showWordmark interactive />
          </button>

          {/* Couple Identity Card */}
          <div className="flex items-center justify-between gap-1.5 text-xs font-semibold bg-[#26292E] px-3 py-2 rounded-2xl border border-[#383D47]">
            <span className="text-[#F4F5F7] truncate max-w-[85px]">
              {state.profile.partner1Name}
            </span>
            <span style={{ color: 'var(--accent-primary)' }} aria-hidden="true">
              ·
            </span>
            <span className="text-[#F4F5F7] truncate max-w-[85px]">
              {state.profile.partner2Name === 'Aguardando Par...'
                ? 'Convide o Par'
                : state.profile.partner2Name}
            </span>
            {state.profile.city && (
              <span className="text-[11px] text-[#9CA3AF] shrink-0 ml-1 truncate max-w-[70px]">
                {state.profile.city.split('-')[0].trim()}
              </span>
            )}
          </div>

          {/* Lente de Visualização Persistente: Nós vs. Meu Espaço */}
          <div
            role="group"
            aria-label="Lente de visualização"
            className="grid grid-cols-2 items-center gap-1 p-1 bg-[#26292E] rounded-2xl border border-[#383D47] min-h-[40px]"
          >
            <button
              type="button"
              aria-pressed={viewLens === 'couple'}
              onClick={() => setViewLens?.('couple')}
              className={`min-h-[32px] px-2 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors text-center select-none whitespace-nowrap shrink-0 cursor-pointer border ${
                viewLens === 'couple'
                  ? 'bg-[#2F333A]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
              style={
                viewLens === 'couple'
                  ? { borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }
                  : undefined
              }
              title="Visão compartilhada do casal (Caixa Único)"
            >
              <CoupleMonogramPair
                primaryName={p1Short}
                partnerName={state.profile.partner2Name}
                size="xs"
              />
              <span>Nós</span>
            </button>

            <button
              type="button"
              aria-pressed={viewLens === 'individual'}
              onClick={() => setViewLens?.('individual')}
              className={`min-h-[32px] px-2 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors text-center select-none whitespace-nowrap shrink-0 cursor-pointer border ${
                viewLens === 'individual'
                  ? 'bg-[#2F333A]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
              style={
                viewLens === 'individual'
                  ? { borderColor: 'var(--accent-secondary)', color: 'var(--accent-secondary)' }
                  : undefined
              }
              title={`Meu Espaço (${ownFirstName})`}
            >
              <PartnerMonogram name={ownProfileName} role={partnerRole} size="xs" />
              <span>Meu Espaço</span>
            </button>
          </div>
        </div>

        {/* Sidebar Nav Links */}
        <div className="flex-1 overflow-y-auto px-3 xl:px-4 py-3 space-y-1">
          <div className="text-[11px] font-bold text-[#9CA3AF] uppercase tracking-wider px-2 pb-1.5">
            Menu
          </div>

          {navItems.map((item) => {
            const isActive = currentScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectScreen(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer border ${
                  isActive
                    ? 'bg-[#26292E] border-[#383D47]'
                    : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#26292E]/60'
                }`}
                style={isActive ? { color: 'var(--accent-primary)' } : undefined}
              >
                <div className="flex items-center gap-2.5">
                  {item.icon}
                  <span className="whitespace-nowrap">{item.label}</span>
                </div>

                {item.badgeCount && item.badgeCount > 0 ? (
                  <span
                    className="min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-extrabold tabular-nums flex items-center justify-center bg-[#7182E3] text-[#1E2024]"
                    title={`${item.badgeCount} proposta(s) aguardando co-assinatura`}
                  >
                    {item.badgeCount}
                  </span>
                ) : item.warning ? (
                  <span className="text-[10px] font-bold text-rose-400">Alerta</span>
                ) : null}
              </button>
            );
          })}

          {/* Quick Actions */}
          <div className="pt-4 pb-1">
            <div className="text-[11px] font-bold text-[#9CA3AF] uppercase tracking-wider px-2 pb-1.5">
              Registro Rápido
            </div>

            <button
              type="button"
              onClick={onOpenExpenseModal}
              style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl text-xs font-bold active:scale-[0.98] transition-all cursor-pointer mt-1"
            >
              <Plus className="w-4 h-4 stroke-[2.75]" />
              <span>Registrar gasto</span>
            </button>

            <div className="grid grid-cols-2 gap-2 mt-2">
              <button
                type="button"
                onClick={onOpenIncomeModal}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold bg-[#26292E] hover:bg-[#2F333A] text-[#F4F5F7] border border-[#383D47] transition-colors cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>+ Recebi</span>
              </button>

              <button
                type="button"
                onClick={onOpenInstallmentModal}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold bg-[#26292E] hover:bg-[#2F333A] text-[#F4F5F7] border border-[#383D47] transition-colors cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
                <span>+ Parcelei</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sidebar Footer & Utilities */}
        <div className="p-3 xl:p-4 border-t border-[#383D47] bg-[#26292E]/60 space-y-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold border border-[#383D47] bg-[#26292E] hover:bg-[#2F333A] text-[#F4F5F7] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Cloud
                className="w-4 h-4 shrink-0"
                style={{ color: isCloudSynced ? 'var(--accent-primary)' : '#9CA3AF' }}
              />
              <span className="truncate">
                {isCloudSynced ? 'Nuvem Conectada' : 'Entrar / Sincronizar'}
              </span>
            </div>
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onOpenChat}
              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#F4F5F7] text-[11px] font-semibold transition-colors cursor-pointer"
              title="Falar com Dr. Finanças"
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Dr. Finanças</span>
            </button>

            <button
              type="button"
              onClick={onOpenBankSyncModal}
              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] text-[#F4F5F7] text-[11px] font-semibold transition-colors cursor-pointer"
              title="Importar Extratos Bancários (OFX / CSV)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
              <span>Extratos</span>
            </button>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={onOpenAIOnboardingModal}
              className="text-[11px] font-semibold text-[#9CA3AF] hover:text-[#F4F5F7] flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
              <span>Onboarding</span>
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative w-8 h-8 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#4A515E] flex items-center justify-center text-[#F4F5F7] transition-colors cursor-pointer"
              title="Central de Alertas"
              aria-label="Central de Alertas"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#1E2024' }}
                  className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center"
                >
                  {unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE TOP HEADER BAR (< lg) */}
      <header className="lg:hidden sticky top-0 z-40 bg-[#1E2024]/95 backdrop-blur-md border-b border-[#383D47]">
        <div className="px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectScreen('home')}
            className="flex items-center gap-1.5 focus:outline-none cursor-pointer"
          >
            <JuntoLogo size="sm" showWordmark interactive />
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectScreen('shifts')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
                currentScreen === 'shifts'
                  ? 'bg-[#26292E] border-[#56F09A]'
                  : 'bg-[#26292E] text-[#F4F5F7] border-[#383D47]'
              }`}
              style={currentScreen === 'shifts' ? { color: 'var(--accent-primary)', borderColor: 'var(--accent-primary)' } : undefined}
              title="Gestão de Plantões Médicos"
            >
              <Stethoscope className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
              <span>Plantões</span>
            </button>

            <button
              type="button"
              onClick={onOpenAuthModal}
              className="p-2 rounded-xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] cursor-pointer"
              title="Nuvem"
              aria-label="Conta e nuvem"
            >
              <Cloud
                className="w-4 h-4"
                style={{ color: isCloudSynced ? 'var(--accent-primary)' : '#9CA3AF' }}
              />
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative p-2 rounded-xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] cursor-pointer"
              title="Alertas"
              aria-label="Alertas"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  className="absolute top-1 right-1 w-2 h-2 rounded-full"
                />
              )}
            </button>
          </div>
        </div>

        {/* Seletor persistente de lente no cabeçalho mobile */}
        <div className="px-3 sm:px-6 pb-2 pt-1 border-t border-[#383D47]/60 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#9CA3AF] whitespace-nowrap shrink-0">
            Lente ativa
          </span>
          <div
            role="group"
            aria-label="Lente de visualização mobile"
            className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-[#26292E] border border-[#383D47] flex-1 max-w-[240px]"
          >
            <button
              type="button"
              aria-pressed={viewLens === 'couple'}
              onClick={() => setViewLens?.('couple')}
              className={`min-h-[30px] px-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                viewLens === 'couple'
                  ? 'bg-[#2F333A]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
              style={
                viewLens === 'couple'
                  ? { borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }
                  : undefined
              }
            >
              Nós
            </button>
            <button
              type="button"
              aria-pressed={viewLens === 'individual'}
              onClick={() => setViewLens?.('individual')}
              className={`min-h-[30px] px-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                viewLens === 'individual'
                  ? 'bg-[#2F333A]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F4F5F7]'
              }`}
              style={
                viewLens === 'individual'
                  ? { borderColor: 'var(--accent-secondary)', color: 'var(--accent-secondary)' }
                  : undefined
              }
            >
              Meu Espaço
            </button>
          </div>
        </div>
      </header>

      {/* FLOATING DARK BOTTOM BAR */}
      <nav
        aria-label="Navegação principal"
        className="lg:hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] inset-x-4 sm:max-w-md sm:mx-auto z-40 floating-dark-bar p-1.5"
      >
        <div className="grid grid-cols-5 items-center h-14 relative">
          <button
            type="button"
            onClick={() => onSelectScreen('home')}
            className="flex flex-col items-center justify-center py-1 select-none min-h-[44px] cursor-pointer transition-colors"
            style={{ color: currentScreen === 'home' ? 'var(--accent-primary)' : '#9CA3AF' }}
          >
            <Home className="w-4 h-4 stroke-[2.25]" />
            <span className="text-[10px] font-semibold tracking-tight mt-0.5 truncate">Início</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectScreen('calendar')}
            className="flex flex-col items-center justify-center py-1 select-none min-h-[44px] cursor-pointer transition-colors"
            style={{ color: currentScreen === 'calendar' ? 'var(--accent-primary)' : '#9CA3AF' }}
          >
            <Calendar className="w-4 h-4 stroke-[2.25]" />
            <span className="text-[10px] font-semibold tracking-tight mt-0.5 truncate">Agenda</span>
          </button>

          <div className="flex items-center justify-center relative -top-3">
            <button
              type="button"
              onClick={() => setIsQuickActionModalOpen(true)}
              className="floating-magic-button w-13 h-13 rounded-full flex items-center justify-center shadow-xl active:scale-90 transition-all cursor-pointer ring-4 ring-[#1E2024]"
              title="Registro Rápido: Gastei, Recebi, Parcelei"
              aria-label="Abrir registro rápido"
            >
              <Plus className="w-6 h-6 stroke-[3] text-[#1E2024]" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectScreen('categories')}
            className="flex flex-col items-center justify-center py-1 select-none min-h-[44px] cursor-pointer transition-colors"
            style={{ color: currentScreen === 'categories' ? 'var(--accent-primary)' : '#9CA3AF' }}
          >
            <PieChart className="w-4 h-4 stroke-[2.25]" />
            <span className="text-[10px] font-semibold tracking-tight mt-0.5 truncate">Gastos</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className="relative flex flex-col items-center justify-center py-1 select-none min-h-[44px] cursor-pointer transition-colors"
            style={{
              color:
                currentScreen === 'goals' ||
                currentScreen === 'shifts' ||
                currentScreen === 'trends' ||
                currentScreen === 'projections' ||
                currentScreen === 'installments' ||
                currentScreen === 'transactions' ||
                currentScreen === 'settings'
                  ? 'var(--accent-primary)'
                  : '#9CA3AF',
            }}
          >
            <Menu className="w-4 h-4 stroke-[2.25]" />
            <span className="text-[10px] font-semibold tracking-tight mt-0.5 truncate">Mais</span>
            {pendingCoSignCount > 0 && (
              <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-[#7182E3]" />
            )}
          </button>
        </div>
      </nav>

      {/* QUICK ACTION SHEET MODAL */}
      {isQuickActionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-3xl border border-[#383D47] bg-[#26292E] p-6 space-y-4 text-[#F4F5F7]">
            <div className="flex items-center justify-between pb-2 border-b border-[#383D47]">
              <span className="font-bold text-[#F4F5F7] text-sm font-display">
                O que você quer registrar agora?
              </span>
              <button
                type="button"
                onClick={() => setIsQuickActionModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-[#2F333A] flex items-center justify-center text-[#9CA3AF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsQuickActionModalOpen(false);
                  onOpenExpenseModal();
                }}
                className="w-full p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] hover:border-[#4A515E] flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#2F333A] border border-[#383D47] text-amber-400 flex items-center justify-center font-bold shrink-0">
                    -
                  </span>
                  <div>
                    <h4 className="font-bold text-sm text-[#F4F5F7]">Gastei</h4>
                    <p className="text-[11px] text-[#9CA3AF]">Despesa à vista, mercado ou delivery</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsQuickActionModalOpen(false);
                  onOpenIncomeModal();
                }}
                className="w-full p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] hover:border-[#4A515E] flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-10 h-10 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center font-bold shrink-0"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    +
                  </span>
                  <div>
                    <h4 className="font-bold text-sm text-[#F4F5F7]">Recebi</h4>
                    <p className="text-[11px] text-[#9CA3AF]">Bolsa, plantão, salário ou renda extra</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsQuickActionModalOpen(false);
                  onOpenInstallmentModal();
                }}
                className="w-full p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] hover:border-[#4A515E] flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-10 h-10 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center shrink-0"
                    style={{ color: 'var(--accent-secondary)' }}
                  >
                    <CreditCard className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="font-bold text-sm text-[#F4F5F7]">Parcelei</h4>
                    <p className="text-[11px] text-[#9CA3AF]">Compra parcelada no cartão (teto 20%)</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsQuickActionModalOpen(false);
                  onOpenStrategicIntentModal?.();
                }}
                className="w-full p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] hover:border-[#4A515E] flex items-center justify-between text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-10 h-10 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center shrink-0"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <Target className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="font-bold text-sm text-[#F4F5F7]">Gasto Estratégico</h4>
                    <p className="text-[11px] text-[#9CA3AF]">Planejar compra da Reserva ou Meta</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#9CA3AF]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE "MAIS" DRAWER BOTTOM SHEET */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-xs">
          <div className="w-full bg-[#26292E] rounded-t-3xl p-5 border-t border-[#383D47] space-y-4 max-h-[85vh] overflow-y-auto text-[#F4F5F7]">
            <div className="flex items-center justify-between pb-2 border-b border-[#383D47]">
              <span className="font-bold text-[#F4F5F7] text-sm font-display">
                Explore seu Juntô
              </span>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-[#2F333A] flex items-center justify-center text-[#9CA3AF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleMobileNav('couple_hub')}
                className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col items-center text-center gap-1 col-span-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 font-bold text-sm text-[#F4F5F7]">
                  <Users className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
                  <span>Mesada</span>
                </div>
                <span className="text-[11px] text-[#9CA3AF]">
                  Carteira privada, Turbo e gastos a dois (50/50)
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('shifts')}
                className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col items-center text-center gap-1 col-span-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 font-bold text-sm text-[#F4F5F7]">
                  <Stethoscope className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <span>Plantões Médicos</span>
                </div>
                <span className="text-[11px] text-[#9CA3AF]">
                  Escalas, plantões a receber e conciliação com extrato
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('goals')}
                className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <Target className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                <span className="font-bold text-xs text-[#F4F5F7]">Investimentos</span>
                <span className="text-[10px] text-[#9CA3AF]">Metas e Blocos</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('installments')}
                className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <CreditCard className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
                <span className="font-bold text-xs text-[#F4F5F7]">Crédito &amp; Débito</span>
                <span className="text-[10px] text-[#9CA3AF]">Fatura e teto 20%</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('transactions')}
                className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <ListFilter className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                <span className="font-bold text-xs text-[#F4F5F7]">Extrato</span>
                <span className="text-[10px] text-[#9CA3AF]">Histórico completo</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('trends')}
                className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <BarChart2 className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
                <span className="font-bold text-xs text-[#F4F5F7]">Tendências</span>
                <span className="text-[10px] text-[#9CA3AF]">Análise histórica</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('projections')}
                className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <TrendingUp className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                <span className="font-bold text-xs text-[#F4F5F7]">Projeções</span>
                <span className="text-[10px] text-[#9CA3AF]">Futuro 5 a 30 anos</span>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('settings')}
                className="relative p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <Settings className="w-5 h-5 text-[#9CA3AF]" />
                <span className="font-bold text-xs text-[#F4F5F7]">
                  Ajustes{pendingCoSignCount > 0 ? ` (${pendingCoSignCount})` : ''}
                </span>
                <span className="text-[10px] text-[#9CA3AF]">
                  {pendingCoSignCount > 0 ? 'Co-assinatura pendente' : 'Cores e perfis'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenBankSyncModal();
                }}
                className="p-3.5 rounded-2xl bg-[#2F333A] border border-[#383D47] flex flex-col items-center text-center gap-1 col-span-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
                <span className="font-bold text-xs text-[#F4F5F7]">Extratos Bancários (OFX e CSV)</span>
                <span className="text-[10px] text-[#9CA3AF]">
                  Importação client-side com triagem direta
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
