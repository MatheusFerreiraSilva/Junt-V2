import React from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  Calculator,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { ShieldHealthResult } from '../../domain/shieldEngine';
import type { PotMetricsSummary } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export interface ShieldTankVisualizerProps {
  shieldPot: PotMetricsSummary;
  shieldHealth: ShieldHealthResult;
  rollingEssentialCost: number;
  cancelableFixedTotal: number;
  estimatedMonthlyYield: number;
  onOpenMarkToMarket: () => void;
  onOpenRedeemModal: (mode: 'shield_fat' | 'emergency') => void;
  onOpenTransfer?: () => void;
  onOpenSimulator?: () => void;
}

export const ShieldTankVisualizer: React.FC<ShieldTankVisualizerProps> = ({
  shieldPot,
  shieldHealth,
  rollingEssentialCost,
  cancelableFixedTotal,
  estimatedMonthlyYield,
  onOpenMarkToMarket,
  onOpenRedeemModal,
  onOpenTransfer,
  onOpenSimulator,
}) => {
  const balance = Math.max(0, shieldPot.marketBalance);
  const floorAmt = Math.max(0, shieldHealth.shieldFloorAmount);
  const targetAmt = Math.max(floorAmt, shieldHealth.shieldTargetAmount);
  const scaleMax = Math.max(targetAmt * 1.1, balance, 1);

  const floorMarkerPct = Math.min(96, Math.max(2, (floorAmt / scaleMax) * 100));
  const targetMarkerPct = Math.min(98, Math.max(floorMarkerPct + 4, (targetAmt / scaleMax) * 100));

  const zone1FillPct = Math.min(floorMarkerPct, (Math.min(balance, floorAmt) / scaleMax) * 100);
  const zone2FillPct =
    balance > floorAmt
      ? Math.min(
          targetMarkerPct - floorMarkerPct,
          ((Math.min(balance, targetAmt) - floorAmt) / scaleMax) * 100
        )
      : 0;
  const zone3FillPct =
    balance > targetAmt
      ? Math.min(100 - targetMarkerPct, ((balance - targetAmt) / scaleMax) * 100)
      : 0;

  const yieldPositive = shieldPot.yieldEarned >= 0;

  return (
    <section
      aria-label="Tanque Visual do Escudo de Segurança (Pote 1)"
      className="rounded-3xl bg-[#26292E] border border-[#383D47] p-5 sm:p-6 space-y-5"
    >
      {/* Header & Main Numbers */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#56F09A]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Pote 1 · Escudo de Segurança (Liquidez D+0)</span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="text-3xl sm:text-4xl font-black tabular-nums font-display text-[#F4F5F7]">
              {formatCurrency(shieldPot.marketBalance, true)}
            </h3>
            <span className="text-xs font-bold text-[#9CA3AF] tabular-nums">
              Cobertura atual:{' '}
              <strong className="text-[#F4F5F7]">
                {shieldHealth.coverageMonths.toFixed(1).replace('.', ',')} meses
              </strong>{' '}
              · +{formatCurrency(estimatedMonthlyYield, true)}/mês estimado
            </span>
          </div>

          <p className="text-xs text-[#9CA3AF] tabular-nums">
            Média móvel 3M do custo essencial:{' '}
            <strong className="text-[#F4F5F7]">{formatCurrency(rollingEssentialCost)}/mês</strong>
            {' · '}
            {formatCurrency(cancelableFixedTotal)} de Fixos Canceláveis excluídos automaticamente
          </p>
        </div>

        {/* Accounting breakdown box */}
        <div className="rounded-2xl bg-[#1E2024] border border-[#383D47] px-4 py-3 min-w-[240px] space-y-1.5">
          <div className="flex items-center justify-between gap-4 text-xs tabular-nums">
            <span className="text-[#9CA3AF]">Do Nosso Bolso</span>
            <strong className="font-bold text-[#F4F5F7]">
              {formatCurrency(shieldPot.principalContributed, true)}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-4 text-xs tabular-nums">
            <span className="text-[#9CA3AF]">Juros Ganhos</span>
            <strong
              className={`font-extrabold ${
                yieldPositive ? 'text-[#56F09A]' : 'text-rose-300'
              }`}
            >
              {yieldPositive ? '+' : ''}
              {formatCurrency(shieldPot.yieldEarned, true)}
            </strong>
          </div>
          <div className="pt-1 border-t border-[#383D47] flex items-center justify-between gap-4 text-xs tabular-nums">
            <span className="text-[#9CA3AF]">Gordura Sem Dor (&gt;{shieldHealth.shieldFloorMonths}m)</span>
            <strong
              data-testid="shield-usable-fat"
              className="font-extrabold text-[#56F09A]"
            >
              {formatCurrency(shieldHealth.fatAvailableForWithdrawal, true)}
            </strong>
          </div>
        </div>
      </div>

      {/* Segmented Tank Bar: 0m -> 4m -> 10m -> >10m */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-[#F4F5F7]">
            <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            Chão Intocável ({shieldHealth.shieldFloorMonths}m):{' '}
            {formatCurrency(shieldHealth.shieldFloorAmount)}
          </span>
          <span className="text-[#9CA3AF]">
            Tanque Cheio ({shieldHealth.shieldTargetMonths}m):{' '}
            <strong className="text-[#F4F5F7]">
              {formatCurrency(shieldHealth.shieldTargetAmount)}
            </strong>
          </span>
        </div>

        <div
          role="img"
          aria-label={`Tanque do escudo em ${shieldHealth.coverageMonths.toFixed(1)} meses de ${shieldHealth.shieldTargetMonths} meses`}
          className="relative h-5 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden flex"
        >
          {/* Zona 1: 0 -> 4m */}
          {zone1FillPct > 0 && (
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${zone1FillPct}%`,
                backgroundColor: '#10B981',
              }}
            />
          )}
          {/* Zona 2: 4m -> 10m */}
          {zone2FillPct > 0 && (
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${zone2FillPct}%`,
                backgroundColor: '#56F09A',
              }}
            />
          )}
          {/* Zona 3: Pós-10m Rendimento Livre */}
          {zone3FillPct > 0 && (
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${zone3FillPct}%`,
                backgroundColor: '#F5B95E',
              }}
            />
          )}

          {/* Marker 4m */}
          {shieldHealth.shieldTargetAmount > 0 && (
            <div
              title={`Chão Intocável (${shieldHealth.shieldFloorMonths}m)`}
              className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
              style={{ left: `${floorMarkerPct}%` }}
            />
          )}
          {/* Marker 10m */}
          {shieldHealth.shieldTargetAmount > 0 && (
            <div
              title={`Tanque Cheio (${shieldHealth.shieldTargetMonths}m)`}
              className="absolute top-0 bottom-0 w-0.5 bg-[#F4F5F7]/70"
              style={{ left: `${targetMarkerPct}%` }}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF] tabular-nums">
          <span>
            {shieldHealth.isFloorSecured
              ? `Chão de ${shieldHealth.shieldFloorMonths} meses protegido`
              : `Faltam ${formatCurrency(shieldHealth.missingToFloorAmount)} para blindar o Chão`}
          </span>
          <span>
            {shieldHealth.postTankYieldSurplus > 0
              ? `Excedente pós-10m livre: ${formatCurrency(shieldHealth.postTankYieldSurplus, true)}`
              : shieldHealth.isTankFull
              ? `Tanque Cheio (100% de ${shieldHealth.shieldTargetMonths}m atingido)`
              : `Falta para 100% (${shieldHealth.shieldTargetMonths}m): ${formatCurrency(
                  shieldHealth.missingToTargetAmount,
                  true
                )}`}
          </span>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-[#383D47]">
        <button
          type="button"
          onClick={onOpenMarkToMarket}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:opacity-90 transition-opacity"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Atualizar Saldo Real</span>
        </button>

        <button
          type="button"
          disabled={shieldHealth.fatAvailableForWithdrawal <= 0}
          onClick={() => onOpenRedeemModal('shield_fat')}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#56F09A] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ArrowDownLeft className="w-3.5 h-3.5 text-[#56F09A]" />
          <span>Resgatar Gordura</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenRedeemModal('emergency')}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-rose-400/60 text-xs font-bold text-rose-300 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Emergência (&lt;4m)</span>
        </button>

        {onOpenTransfer && (
          <button
            type="button"
            onClick={onOpenTransfer}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2F333A] border border-[#383D47] hover:border-[#7182E3] text-xs font-bold text-[#F4F5F7] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#7182E3]" />
            <span>Remanejar</span>
          </button>
        )}

        {shieldHealth.isTankFull && onOpenSimulator && (
          <button
            type="button"
            onClick={onOpenSimulator}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2F333A] border border-[#7182E3]/50 hover:border-[#7182E3] text-xs font-bold text-[#7182E3] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ml-auto"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Simular Grande Compra</span>
          </button>
        )}
      </div>
    </section>
  );
};
