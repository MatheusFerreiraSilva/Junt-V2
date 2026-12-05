import React, { useEffect, useMemo, useState } from 'react';
import { Compass, Plus, Trash2, X } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { calculateWealthCpfAndRebalanceCompass } from '../../domain/shieldEngine';
import { roundMoney } from '../../domain/waterfallEngine';
import type {
  Goal,
  InvestmentAllocationPolicy,
  WealthAssetClassTarget,
} from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export interface WealthCompassModalProps {
  isOpen: boolean;
  wealthGoal: Goal | null;
  policy: InvestmentAllocationPolicy;
  partnerAUid: string;
  partnerBUid: string;
  partnerAName: string;
  partnerBName: string;
  onClose: () => void;
  onSaveCompass: (params: {
    wealthGoalId: string;
    custodyByPartner: Record<string, number>;
    wealthCpfSplitTarget: { partnerAPct: number; partnerBPct: number };
    wealthAssetClasses: WealthAssetClassTarget[];
  }) => Promise<void>;
}

const DEFAULT_CLASSES: WealthAssetClassTarget[] = [
  { assetClass: 'Tesouro IPCA+', targetPct: 40, currentPct: 40 },
  { assetClass: 'ETFs Globais / Exterior', targetPct: 35, currentPct: 35 },
  { assetClass: 'Ações & FIIs B3', targetPct: 25, currentPct: 25 },
];

export const WealthCompassModal: React.FC<WealthCompassModalProps> = ({
  isOpen,
  wealthGoal,
  policy,
  partnerAUid,
  partnerBUid,
  partnerAName,
  partnerBName,
  onClose,
  onSaveCompass,
}) => {
  const dialogRef = useDialogFocus(isOpen, onClose);

  const [partnerABalanceStr, setPartnerABalanceStr] = useState('0');
  const [partnerBBalanceStr, setPartnerBBalanceStr] = useState('0');
  const [targetAPctStr, setTargetAPctStr] = useState('50');
  const [assetClasses, setAssetClasses] = useState<WealthAssetClassTarget[]>(DEFAULT_CLASSES);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const custody = wealthGoal?.custodyByPartner || {};
    const totalBal = Math.max(0, wealthGoal?.currentAmount || 0);
    const valA =
      custody[partnerAUid] !== undefined
        ? Number(custody[partnerAUid]) || 0
        : roundMoney(totalBal / 2);
    const valB =
      custody[partnerBUid] !== undefined
        ? Number(custody[partnerBUid]) || 0
        : roundMoney(totalBal - valA);

    setPartnerABalanceStr(valA.toFixed(2));
    setPartnerBBalanceStr(valB.toFixed(2));
    setTargetAPctStr(String(policy.wealthCpfSplitTarget?.partnerAPct ?? 50));
    setAssetClasses(
      policy.wealthAssetClasses && policy.wealthAssetClasses.length > 0
        ? policy.wealthAssetClasses.map((c) => ({ ...c }))
        : DEFAULT_CLASSES.map((c) => ({ ...c }))
    );
    setErrorMsg(null);
    setBusy(false);
  }, [isOpen, wealthGoal, policy, partnerAUid, partnerBUid]);

  const parsedA = roundMoney(Math.max(0, parseFloat(partnerABalanceStr.replace(',', '.')) || 0));
  const parsedB = roundMoney(Math.max(0, parseFloat(partnerBBalanceStr.replace(',', '.')) || 0));
  const targetAPct = Math.max(0, Math.min(100, Number(targetAPctStr) || 0));
  const targetBPct = Number((100 - targetAPct).toFixed(1));

  const liveCompass = useMemo(() => {
    const simulatedGoal: Goal | null = wealthGoal
      ? {
          ...wealthGoal,
          custodyByPartner: {
            [partnerAUid]: parsedA,
            [partnerBUid]: parsedB,
          },
        }
      : null;
    return calculateWealthCpfAndRebalanceCompass(
      simulatedGoal,
      {
        ...policy,
        wealthCpfSplitTarget: { partnerAPct: targetAPct, partnerBPct: targetBPct },
        wealthAssetClasses: assetClasses,
      },
      { partnerAUid, partnerBUid, partnerAName, partnerBName }
    );
  }, [
    wealthGoal,
    partnerAUid,
    partnerBUid,
    partnerAName,
    partnerBName,
    parsedA,
    parsedB,
    policy,
    targetAPct,
    targetBPct,
    assetClasses,
  ]);

  if (!isOpen) return null;

  const updateClassField = (
    idx: number,
    field: keyof WealthAssetClassTarget,
    value: string
  ) => {
    setAssetClasses((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === 'assetClass') return { ...row, assetClass: value };
        const numeric = Math.max(0, Math.min(100, parseFloat(value.replace(',', '.')) || 0));
        return { ...row, [field]: numeric };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wealthGoal?.id) {
      setErrorMsg('Cofre de Patrimônio não encontrado.');
      return;
    }
    const cleanClasses = assetClasses
      .map((c) => ({
        assetClass: c.assetClass.trim(),
        targetPct: Number(c.targetPct) || 0,
        currentPct: Number(c.currentPct) || 0,
      }))
      .filter((c) => c.assetClass.length > 0);

    if (cleanClasses.length === 0) {
      setErrorMsg('Adicione ao menos uma classe de ativo para a bússola.');
      return;
    }

    setErrorMsg(null);
    setBusy(true);
    try {
      await onSaveCompass({
        wealthGoalId: wealthGoal.id,
        custodyByPartner: {
          [partnerAUid]: parsedA,
          [partnerBUid]: parsedB,
        },
        wealthCpfSplitTarget: {
          partnerAPct: targetAPct,
          partnerBPct: targetBPct,
        },
        wealthAssetClasses: cleanClasses,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar Bússola do Pote 3.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wealth-compass-modal-title"
        className="w-full max-w-2xl rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Compass className="w-4 h-4 shrink-0" />
              <span>Pote 3 · Bússola CPF &amp; Rebalanceamento Sem Venda</span>
            </div>
            <h2 id="wealth-compass-modal-title" className="text-base font-extrabold font-display mt-0.5">
              Equilíbrio 50/50 por CPF &amp; Classes de Ativos
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar bússola do patrimônio"
            className="w-9 h-9 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {/* CPF Custody */}
          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <strong className="text-[#F4F5F7]">Custódia Atual por CPF</strong>
              <span className="text-[#9CA3AF] tabular-nums">
                Total informado: {formatCurrency(parsedA + parsedB, true)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="compass-cpf-a" className="text-[11px] font-bold text-[#9CA3AF] block">
                  Saldo CPF {partnerAName} (R$)
                </label>
                <input
                  id="compass-cpf-a"
                  type="number"
                  min="0"
                  step="0.01"
                  value={partnerABalanceStr}
                  onChange={(e) => setPartnerABalanceStr(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="compass-cpf-b" className="text-[11px] font-bold text-[#9CA3AF] block">
                  Saldo CPF {partnerBName} (R$)
                </label>
                <input
                  id="compass-cpf-b"
                  type="number"
                  min="0"
                  step="0.01"
                  value={partnerBBalanceStr}
                  onChange={(e) => setPartnerBBalanceStr(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="compass-target-a" className="text-[11px] font-bold text-[#9CA3AF] block">
                  Alvo {partnerAName} (%) / {partnerBName} ({targetBPct}%)
                </label>
                <input
                  id="compass-target-a"
                  type="number"
                  min="0"
                  max="100"
                  step="5"
                  value={targetAPctStr}
                  onChange={(e) => setTargetAPctStr(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7]"
                />
              </div>
            </div>
          </div>

          {/* Macro Asset Classes */}
          <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-xs text-[#F4F5F7]">Classes Macro (Alvo vs. Atual %)</strong>
              <button
                type="button"
                onClick={() =>
                  setAssetClasses((prev) => [
                    ...prev,
                    { assetClass: 'Nova Classe', targetPct: 10, currentPct: 0 },
                  ])
                }
                className="text-[11px] font-bold text-[#56F09A] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Classe</span>
              </button>
            </div>

            <div className="space-y-2">
              {assetClasses.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    aria-label={`Nome da classe ${idx + 1}`}
                    value={row.assetClass}
                    onChange={(e) => updateClassField(idx, 'assetClass', e.target.value)}
                    className="col-span-6 min-h-[40px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#F4F5F7]"
                  />
                  <input
                    type="number"
                    aria-label={`Alvo percentual ${row.assetClass}`}
                    min="0"
                    max="100"
                    step="1"
                    value={row.targetPct}
                    onChange={(e) => updateClassField(idx, 'targetPct', e.target.value)}
                    className="col-span-2 min-h-[40px] px-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold tabular-nums text-[#F4F5F7] text-right"
                    title="Alvo %"
                  />
                  <input
                    type="number"
                    aria-label={`Atual percentual ${row.assetClass}`}
                    min="0"
                    max="100"
                    step="1"
                    value={row.currentPct}
                    onChange={(e) => updateClassField(idx, 'currentPct', e.target.value)}
                    className="col-span-3 min-h-[40px] px-2 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold tabular-nums text-[#F4F5F7] text-right"
                    title="Atual %"
                  />
                  <button
                    type="button"
                    disabled={assetClasses.length <= 1}
                    onClick={() =>
                      setAssetClasses((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remover classe ${row.assetClass}`}
                    className="col-span-1 h-9 rounded-lg bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-rose-300 cursor-pointer disabled:opacity-35"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Live Recommendation Preview */}
          <div
            data-testid="wealth-compass-live-preview"
            className="rounded-2xl bg-[#1E2024] border border-[#56F09A]/35 p-3.5 text-xs space-y-1 tabular-nums"
          >
            <p className="font-bold text-[#56F09A]">Sugestão para o Próximo Aporte (Sem Vender Nada)</p>
            <p className="text-[#F4F5F7]">
              CPF recomendado:{' '}
              <strong>{liveCompass.recommendedNextDepositPartnerName}</strong> ({partnerAName}{' '}
              {liveCompass.partnerACurrentPct.toFixed(0)}% vs {partnerBName}{' '}
              {liveCompass.partnerBCurrentPct.toFixed(0)}%)
              {liveCompass.recommendedNextAssetClass ? (
                <>
                  {' '}
                  · Classe com maior espaço:{' '}
                  <strong className="text-amber-300">
                    {liveCompass.recommendedNextAssetClass}
                  </strong>
                </>
              ) : null}
            </p>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs font-semibold text-rose-300">
              {errorMsg}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold cursor-pointer disabled:opacity-45"
            >
              {busy ? 'Salvando...' : 'Salvar Bússola'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
