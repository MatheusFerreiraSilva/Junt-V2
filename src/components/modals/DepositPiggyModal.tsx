import React, { useEffect, useMemo, useState } from 'react';
import { X, Check, AlertTriangle, Sparkles, ShieldCheck, Layers } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { calculateSmartMonthlyRouting } from '../../domain/shieldEngine';
import { GoalPillar, SavingsPiggyBank } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';
import { CategoryReinforcementModal } from './CategoryReinforcementModal';

interface DepositPiggyModalProps {
  isOpen: boolean;
  onClose: () => void;
  bank?: SavingsPiggyBank | null;
}

type DepositAllocationStrategy = 'auto_protocol_x' | 'specific_target';

interface TargetSelectOption {
  id: string;
  label: string;
  pillarLabel: string;
  pillar: GoalPillar;
  currentAmount: number;
  targetAmount: number;
  isPiggyBank: boolean;
}

export const DepositPiggyModal: React.FC<DepositPiggyModalProps> = ({
  isOpen,
  onClose,
  bank = null,
}) => {
  const {
    state,
    waterfallResult,
    v23PillarGoals = [],
    shieldHealth,
    investmentPolicy,
    shieldRecoveryMode,
    depositToPiggyBank,
    withdrawFromPiggyBank,
    previewWithdrawal,
    executeSmartMonthlyRouting,
    contributeToV23Goal,
  } = useFinance();

  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [allocationStrategy, setAllocationStrategy] = useState<DepositAllocationStrategy>(
    bank ? 'specific_target' : 'auto_protocol_x'
  );
  const [selectedTargetId, setSelectedTargetId] = useState<string>(bank?.id ?? '');
  const [amount, setAmount] = useState<string>('');
  const [netAmountInput, setNetAmountInput] = useState<string>('');
  const [withdrawalChannel, setWithdrawalChannel] = useState<
    'asset_redemption' | 'virtual_reallocation'
  >('asset_redemption');
  const [executionMode, setExecutionMode] = useState<'pending_settlement' | 'occurred_manual'>(
    'occurred_manual'
  );
  const [destinationAccountId, setDestinationAccountId] = useState<string>('');
  const [overrideDivergence, setOverrideDivergence] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [needsCompletedConfirmation, setNeedsCompletedConfirmation] = useState(false);
  const [confirmedCompleted, setConfirmedCompleted] = useState(false);
  const [isReinforceOpen, setIsReinforceOpen] = useState(false);

  const freeCashInAccountNow = waterfallResult?.freeCashInAccountNow ?? 0;
  const mandatoryGoalsRemaining = waterfallResult?.mandatoryGoalsRemaining ?? 0;

  const targetOptions = useMemo<TargetSelectOption[]>(() => {
    const options: TargetSelectOption[] = [];
    const seen = new Set<string>();
    const piggyIds = new Set((state.piggyBanks || []).map((pb) => pb.id));

    if (bank) {
      seen.add(bank.id);
      options.push({
        id: bank.id,
        label: bank.name,
        pillarLabel: 'Cofrinho Selecionado',
        pillar: 'shield',
        currentAmount: bank.currentAmount,
        targetAmount: bank.targetAmount,
        isPiggyBank: true,
      });
    }

    for (const g of v23PillarGoals) {
      if (!g.id || seen.has(g.id)) continue;
      if (g.pillar === 'dreams' && g.targetAmount > 0 && g.currentAmount >= g.targetAmount - 0.005) {
        continue;
      }
      seen.add(g.id);
      const pillarLabel =
        g.pillar === 'shield'
          ? 'Pote 1 · Escudo D+0'
          : g.pillar === 'dreams'
          ? 'Pote 2 · Sonhos'
          : 'Pote 3 · Patrimônio';
      options.push({
        id: g.id,
        label: g.title,
        pillarLabel,
        pillar: g.pillar,
        currentAmount: g.currentAmount,
        targetAmount: g.targetAmount,
        isPiggyBank: piggyIds.has(g.id),
      });
    }

    return options;
  }, [bank, v23PillarGoals, state.piggyBanks]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setMode('deposit');
    setNeedsCompletedConfirmation(false);
    setConfirmedCompleted(false);
    setOverrideDivergence(false);
    setNetAmountInput('');
    if (bank) {
      setAllocationStrategy('specific_target');
      setSelectedTargetId(bank.id);
      setAmount('');
    } else {
      setAllocationStrategy('auto_protocol_x');
      setSelectedTargetId((prev) => prev || targetOptions[0]?.id || '');
      setAmount(mandatoryGoalsRemaining > 0 ? String(mandatoryGoalsRemaining) : '');
    }
  }, [isOpen, bank?.id]);

  const selectedTarget = useMemo(
    () => targetOptions.find((t) => t.id === selectedTargetId) ?? targetOptions[0] ?? null,
    [targetOptions, selectedTargetId]
  );

  const activeWithdrawBank = useMemo<SavingsPiggyBank | null>(() => {
    if (bank) return bank;
    if (selectedTarget?.isPiggyBank) {
      return (state.piggyBanks || []).find((pb) => pb.id === selectedTarget.id) ?? null;
    }
    return null;
  }, [bank, selectedTarget, state.piggyBanks]);

  const checkingAccounts = useMemo(
    () =>
      (state.linkedAccounts || []).filter(
        (a) => a.accountType === 'corrente' || a.accountType === 'poupanca'
      ),
    [state.linkedAccounts]
  );

  const grossVal = parseFloat(amount.replace(',', '.')) || 0;
  const parsedNet = netAmountInput.trim()
    ? parseFloat(netAmountInput.replace(',', '.'))
    : grossVal;
  const netVal = Number.isFinite(parsedNet) && parsedNet > 0 ? parsedNet : grossVal;

  const autoRoutingPreview = useMemo(() => {
    if (!shieldHealth || v23PillarGoals.length === 0) return null;
    return calculateSmartMonthlyRouting({
      investableAmount: grossVal > 0 ? grossVal : 0,
      goals: v23PillarGoals,
      shieldHealth,
      policy: investmentPolicy,
      shieldRecoveryMode,
    });
  }, [grossVal, v23PillarGoals, shieldHealth, investmentPolicy, shieldRecoveryMode]);

  const withdrawalPreview = useMemo(() => {
    if (!activeWithdrawBank || mode !== 'withdraw' || grossVal <= 0) return null;
    return previewWithdrawal({
      goalId: activeWithdrawBank.id,
      sourceType: 'piggy_bank',
      grossAmountR$: grossVal,
      netAmountR$: netVal,
      withdrawalChannel,
      executionMode,
      destinationAccountId: destinationAccountId || undefined,
      overrideInsufficientPlanning: overrideDivergence,
    });
  }, [
    activeWithdrawBank,
    mode,
    grossVal,
    netVal,
    withdrawalChannel,
    executionMode,
    destinationAccountId,
    overrideDivergence,
    previewWithdrawal,
  ]);

  if (!isOpen) return null;

  const quickVals = [100, 200, 500, 1000, 1500];
  const hasInsufficientFreeCash =
    mode === 'deposit' && grossVal > 0 && grossVal > freeCashInAccountNow + 0.01;

  const handleClose = () => {
    setErrorMsg('');
    setNeedsCompletedConfirmation(false);
    setConfirmedCompleted(false);
    setNetAmountInput('');
    setOverrideDivergence(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) {
      setErrorMsg('Informe um valor maior que zero.');
      return;
    }

    if (mode === 'deposit' && val > freeCashInAccountNow + 0.01) {
      setErrorMsg(
        `Saldo livre na conta agora (${formatCurrency(freeCashInAccountNow, true)}) insuficiente para aportar ${formatCurrency(val, true)}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      setErrorMsg('');
      if (mode === 'deposit') {
        if (allocationStrategy === 'auto_protocol_x') {
          await executeSmartMonthlyRouting(
            val,
            mandatoryGoalsRemaining > 0 ? 'mandatory_10_percent' : 'cycle_surplus'
          );
        } else {
          const targetId = selectedTarget?.id || bank?.id;
          if (!targetId) {
            throw new Error('Selecione um Pote ou Sonho para receber o aporte.');
          }
          const matchedPiggy =
            (bank && bank.id === targetId ? bank : null) ??
            (state.piggyBanks || []).find((pb) => pb.id === targetId) ??
            null;

          if (matchedPiggy) {
            depositToPiggyBank(matchedPiggy.id, val, 'both', undefined, {
              completedGoalContributionConfirmed: confirmedCompleted,
            });
          } else {
            await contributeToV23Goal(
              targetId,
              val,
              mandatoryGoalsRemaining > 0 ? 'mandatory_10_percent' : 'cycle_surplus'
            );
          }
        }
      } else {
        if (!activeWithdrawBank) {
          throw new Error('Selecione um cofrinho válido para registrar o resgate.');
        }
        const finalNet = netAmountInput.trim()
          ? parseFloat(netAmountInput.replace(',', '.'))
          : val;
        if (!Number.isFinite(finalNet) || finalNet <= 0) {
          setErrorMsg('Informe um valor líquido válido maior que zero.');
          setSubmitting(false);
          return;
        }
        withdrawFromPiggyBank(activeWithdrawBank.id, val, {
          withdrawalChannel,
          executionMode,
          grossAmountR$: val,
          netAmountR$: finalNet,
          destinationAccountId: destinationAccountId || undefined,
          overrideInsufficientPlanning: overrideDivergence,
        });
      }
      setAmount('');
      setNetAmountInput('');
      setOverrideDivergence(false);
      setNeedsCompletedConfirmation(false);
      setConfirmedCompleted(false);
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a movimentação no cofrinho.';
      setErrorMsg(msg);
      if (msg.includes('concluída') || msg.includes('CONFIRMATION_REQUIRED')) {
        setNeedsCompletedConfirmation(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const diffR$ = withdrawalPreview
    ? withdrawalPreview.differenceToReviewCents / 100
    : Math.max(0, grossVal - netVal);

  const headerTitle =
    mode === 'withdraw' && activeWithdrawBank
      ? activeWithdrawBank.name
      : allocationStrategy === 'auto_protocol_x'
      ? 'Aporte Inteligente · Protocolo X'
      : selectedTarget?.label || bank?.name || 'Aporte nos 3 Pilares';

  const headerSubtitle =
    mode === 'withdraw' && activeWithdrawBank
      ? `Guardado até agora: ${formatCurrency(activeWithdrawBank.currentAmount)}`
      : `Livre na Conta Agora: ${formatCurrency(freeCashInAccountNow, true)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#1E2024]/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={handleClose} />

      <div className="relative z-10 w-full max-w-md bg-[#26292E] rounded-3xl shadow-2xl border border-[#383D47] overflow-hidden text-[#F4F5F7] transition-colors max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-[#383D47] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center shrink-0">
              {allocationStrategy === 'auto_protocol_x' && mode === 'deposit' ? (
                <Sparkles className="w-4 h-4 text-[#56F09A]" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[#56F09A]" />
              )}
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#F4F5F7] text-sm sm:text-base font-display truncate">
                {headerTitle}
              </h3>
              <p className="text-[11px] text-[#9CA3AF] truncate tabular-nums">{headerSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 rounded-2xl bg-[#2F333A] hover:bg-[#383D47] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] transition-colors shrink-0 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4 overflow-y-auto">
          {errorMsg && (
            <p
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300"
            >
              {errorMsg}
            </p>
          )}

          {hasInsufficientFreeCash && !errorMsg && (
            <p
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300 tabular-nums"
            >
              Valor acima do Livre na Conta Agora ({formatCurrency(freeCashInAccountNow, true)}). Reduza o aporte ou lance uma entrada antes.
            </p>
          )}

          {needsCompletedConfirmation && mode === 'deposit' && (
            <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={confirmedCompleted}
                onChange={(e) => setConfirmedCompleted(e.target.checked)}
                className="rounded border-[#383D47] bg-[#2F333A] text-amber-400 focus:ring-amber-400"
              />
              <span className="font-bold text-amber-300">
                Confirmar aporte extra nesta meta já concluída e integralmente utilizada
              </span>
            </label>
          )}

          {/* Deposit / Withdraw Switcher (withdraw shown when a piggy bank target is available) */}
          {activeWithdrawBank && (
            <div className="flex items-center p-1 bg-[#1E2024] border border-[#383D47] rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setMode('deposit');
                  setErrorMsg('');
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'deposit'
                    ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/40'
                    : 'text-[#9CA3AF] hover:text-[#F4F5F7] border border-transparent'
                }`}
              >
                Guardar Dinheiro
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('withdraw');
                  setErrorMsg('');
                  setNeedsCompletedConfirmation(false);
                  setConfirmedCompleted(false);
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mode === 'withdraw'
                    ? 'bg-rose-500/15 text-rose-300 border border-rose-500/40'
                    : 'text-[#9CA3AF] hover:text-[#F4F5F7] border border-transparent'
                }`}
              >
                Retirar do Cofrinho
              </button>
            </div>
          )}

          {/* Deposit Strategy Switcher (Piloto Automático Trifásico vs. Pote/Sonho Específico) */}
          {mode === 'deposit' && (
            <div className="space-y-2.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                Estratégia de Destino
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAllocationStrategy('auto_protocol_x');
                    setErrorMsg('');
                  }}
                  className={`p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                    allocationStrategy === 'auto_protocol_x'
                      ? 'bg-[#1E2024] border-[#56F09A] text-[#F4F5F7]'
                      : 'bg-[#2F333A] border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Sparkles className="w-3.5 h-3.5 text-[#56F09A] shrink-0" />
                    <span>Piloto Automático Trifásico</span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-1">
                    Recomendado · Divide nos 3 Potes conforme a fase atual
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAllocationStrategy('specific_target');
                    setErrorMsg('');
                  }}
                  className={`p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                    allocationStrategy === 'specific_target'
                      ? 'bg-[#1E2024] border-[#7182E3] text-[#F4F5F7]'
                      : 'bg-[#2F333A] border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Layers className="w-3.5 h-3.5 text-[#7182E3] shrink-0" />
                    <span>Pote / Sonho Específico</span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-1">
                    Direcionar 100% para Escudo, Sonho ou Patrimônio
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Specific Pot/Dream Selector */}
          {mode === 'deposit' && allocationStrategy === 'specific_target' && (
            <div className="space-y-1.5">
              <label
                htmlFor="deposit-target-select"
                className="block text-[11px] font-bold text-[#9CA3AF]"
              >
                Pote ou Sonho de Destino
              </label>
              <select
                id="deposit-target-select"
                value={selectedTarget?.id || ''}
                onChange={(e) => setSelectedTargetId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] focus:border-[#7182E3] focus:outline-none"
              >
                {targetOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} ({opt.pillarLabel})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="text-center">
            <label className="block text-xs font-semibold text-[#9CA3AF] uppercase tracking-wider mb-2">
              {mode === 'deposit'
                ? 'Quanto vocês querem aportar agora?'
                : 'Valor bruto a retirar (R$)'}
            </label>
            <div className="relative max-w-xs mx-auto">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-[#6B7280]">
                R$
              </span>
              <input
                type="number"
                step="0.01"
                autoFocus
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="0,00"
                className="w-full pl-14 pr-4 py-3.5 text-2xl font-extrabold text-[#F4F5F7] placeholder:text-[#6B7280] bg-[#2F333A] border border-[#383D47] rounded-2xl text-center focus:outline-none focus:border-[var(--accent-primary)] transition-all tabular-nums"
              />
            </div>
          </div>

          {/* Quick buttons */}
          <div className="flex flex-wrap justify-center gap-1.5">
            {quickVals.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setAmount(val.toString());
                  if (errorMsg) setErrorMsg('');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] text-xs font-semibold text-[#F4F5F7] transition-colors tabular-nums cursor-pointer"
              >
                +{val}
              </button>
            ))}
          </div>

          {/* Live 3-Pot Preview when Piloto Automático is active */}
          {mode === 'deposit' &&
            allocationStrategy === 'auto_protocol_x' &&
            autoRoutingPreview && (
              <div
                data-testid="deposit-protocol-x-preview"
                className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#F4F5F7]">
                    Divisão Automática nos 3 Potes
                  </span>
                  <span className="text-[11px] text-[#56F09A] font-semibold">
                    {autoRoutingPreview.appliedMode === 'emergency_recovery'
                      ? 'Recuperação'
                      : autoRoutingPreview.appliedMode === 'temporary_focus'
                      ? 'Foco Temporário'
                      : 'Piloto Automático'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div>
                    <span className="text-[11px] text-[#9CA3AF] block">Escudo D+0</span>
                    <strong className="text-[#56F09A]">
                      {formatCurrency(autoRoutingPreview.byPillar.shield, true)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#9CA3AF] block">Sonhos</span>
                    <strong className="text-[#7182E3]">
                      {formatCurrency(autoRoutingPreview.byPillar.dreams, true)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#9CA3AF] block">Patrimônio</span>
                    <strong className="text-[#F4F5F7]">
                      {formatCurrency(autoRoutingPreview.byPillar.wealth, true)}
                    </strong>
                  </div>
                </div>
                {autoRoutingPreview.usedDreamsFallback && (
                  <p className="text-[11px] text-[#9CA3AF]">
                    Sem sonhos ativos: fatia de sonhos redirecionada automaticamente.
                  </p>
                )}
              </div>
            )}

          {mode === 'withdraw' && activeWithdrawBank && (
            <div className="space-y-3 p-3.5 rounded-2xl bg-[#2F333A] border border-[#383D47] text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                  Canal do Resgate
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWithdrawalChannel('asset_redemption')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      withdrawalChannel === 'asset_redemption'
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Resgate real de ativo
                  </button>
                  <button
                    type="button"
                    onClick={() => setWithdrawalChannel('virtual_reallocation')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      withdrawalChannel === 'virtual_reallocation'
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Realocação virtual (mesma conta)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                  Estágio da Liquidação
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExecutionMode('pending_settlement')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      executionMode === 'pending_settlement'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                        : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Solicitar / Planejar (em liquidação)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExecutionMode('occurred_manual')}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      executionMode === 'occurred_manual'
                        ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                        : 'bg-[#26292E] text-[#9CA3AF] border-[#383D47] hover:text-[#F4F5F7]'
                    }`}
                  >
                    Registrar que ocorreu no banco
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="piggy-net-amount"
                    className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
                  >
                    Valor líquido recebido (R$)
                  </label>
                  <input
                    id="piggy-net-amount"
                    type="number"
                    step="0.01"
                    value={netAmountInput}
                    onChange={(e) => setNetAmountInput(e.target.value)}
                    placeholder={amount || 'Mesmo do bruto'}
                    className="w-full px-3 py-2 rounded-xl bg-[#26292E] border border-[#383D47] text-xs font-bold text-[#F4F5F7] placeholder:text-[#6B7280] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>

                {withdrawalChannel === 'asset_redemption' && checkingAccounts.length > 0 && (
                  <div>
                    <label
                      htmlFor="piggy-dest-account"
                      className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
                    >
                      Conta corrente destino
                    </label>
                    <select
                      id="piggy-dest-account"
                      value={destinationAccountId}
                      onChange={(e) => setDestinationAccountId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#26292E] border border-[#383D47] text-xs font-bold text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
                    >
                      <option value="">Selecionar conta destino</option>
                      {checkingAccounts.map((acc) => (
                        <option key={acc.id} value={acc.canonicalAccountId || acc.id}>
                          {acc.bankName} ({acc.accountType})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {diffR$ > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] font-semibold text-amber-300 tabular-nums">
                  Diferença a revisar: <strong>{formatCurrency(diffR$)}</strong> (sem inventar IR/IOF/taxa)
                </div>
              )}

              {grossVal > activeWithdrawBank.currentAmount && (
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    checked={overrideDivergence}
                    onChange={(e) => setOverrideDivergence(e.target.checked)}
                    className="mt-0.5 rounded border-rose-500/50 bg-[#26292E] text-rose-400 focus:ring-rose-500"
                  />
                  <span className="font-bold text-rose-300 tabular-nums">
                    Registrar divergência ocorrida no banco (saldo planejado{' '}
                    {formatCurrency(activeWithdrawBank.currentAmount)} insuficiente)
                  </span>
                </label>
              )}

              {withdrawalPreview && (
                <div className="p-3 rounded-xl bg-[#26292E] border border-[#383D47] space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-[#F4F5F7]">
                    <span>Prévia da Operação</span>
                    <span className="text-[var(--accent-primary)] tabular-nums">
                      Renda nova gerada: R$ 0,00
                    </span>
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                    <span>Bruto: {formatCurrency(withdrawalPreview.grossAmountCents / 100)}</span>
                    <span>Líquido: {formatCurrency(withdrawalPreview.netAmountCents / 100)}</span>
                    <span>
                      Livre p/ caixa: {formatCurrency(withdrawalPreview.freeCashNetCents / 100)}
                    </span>
                  </div>
                  {withdrawalPreview.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-1 text-[10px] text-amber-300">
                      <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Impact Summary Footer Box */}
          <div className="text-center text-xs text-[#9CA3AF] bg-[#2F333A] p-3 rounded-2xl border border-[#383D47] tabular-nums space-y-1">
            {mode === 'deposit' ? (
              <>
                <p>
                  Deduz{' '}
                  <strong className="text-[#F4F5F7]">{formatCurrency(grossVal, true)}</strong> do
                  Livre na Conta Agora (restará{' '}
                  <strong className="text-[#56F09A]">
                    {formatCurrency(Math.max(0, freeCashInAccountNow - grossVal), true)}
                  </strong>
                  ).
                </p>
                {allocationStrategy === 'specific_target' && selectedTarget && (
                  <p>
                    Meta de {selectedTarget.label}:{' '}
                    <strong className="text-[#F4F5F7]">
                      {formatCurrency(selectedTarget.targetAmount)}
                    </strong>
                    . Falta{' '}
                    <strong className="text-[var(--accent-primary)] font-bold">
                      {formatCurrency(
                        Math.max(
                          0,
                          selectedTarget.targetAmount -
                            (selectedTarget.currentAmount + grossVal)
                        )
                      )}
                    </strong>
                    .
                  </p>
                )}
              </>
            ) : activeWithdrawBank && grossVal > activeWithdrawBank.currentAmount ? (
              <span className="text-rose-400 font-bold">
                Valor acima do saldo disponível ({formatCurrency(activeWithdrawBank.currentAmount)}).
              </span>
            ) : activeWithdrawBank ? (
              <>
                Saldo restante ficará em:{' '}
                <strong className="text-[#F4F5F7] font-bold">
                  {formatCurrency(activeWithdrawBank.currentAmount - grossVal)}
                </strong>
              </>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl text-[#9CA3AF] hover:text-[#F4F5F7] hover:bg-[#2F333A] text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <div className="flex items-center gap-2">
              {activeWithdrawBank && activeWithdrawBank.currentAmount > 0 && (
                <button
                  type="button"
                  onClick={() => setIsReinforceOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--accent-secondary)]/15 hover:bg-[var(--accent-secondary)]/25 text-[var(--accent-secondary)] border border-[var(--accent-secondary)]/40 font-black text-xs transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Reforçar Categoria</span>
                </button>
              )}
              <button
                type="submit"
                disabled={submitting || !amount || grossVal <= 0 || hasInsufficientFreeCash}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-xs shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer ${
                  mode === 'deposit'
                    ? 'bg-[var(--accent-primary)] text-[#1E2024] hover:brightness-105'
                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                }`}
              >
                <Check className="w-4 h-4" />
                {mode === 'deposit'
                  ? allocationStrategy === 'auto_protocol_x'
                    ? submitting
                      ? 'Aplicando...'
                      : 'Aplicar no Piloto Automático'
                    : 'Guardar no Cofrinho'
                  : executionMode === 'pending_settlement'
                  ? 'Solicitar / Planejar Resgate'
                  : 'Confirmar Retirada'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {activeWithdrawBank && (
        <CategoryReinforcementModal
          isOpen={isReinforceOpen}
          onClose={() => {
            setIsReinforceOpen(false);
            onClose();
          }}
          initialSourceId={activeWithdrawBank.id}
          initialSourceKind="piggy_bank"
        />
      )}
    </div>
  );
};
