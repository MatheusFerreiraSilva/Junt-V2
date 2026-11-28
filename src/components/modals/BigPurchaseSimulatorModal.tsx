import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Home,
  Plane,
  ShieldCheck,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  simulateBigPurchase,
  type AmortizationSystem,
  type BigPurchaseAssetType,
  type BigPurchaseSimulationResult,
} from '../../domain/shieldEngine';
import { resolveHouseholdConfig, roundMoney } from '../../domain/waterfallEngine';
import type { Goal } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

interface BigPurchaseSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialAssetType?: BigPurchaseAssetType;
  initialGoal?: Goal | null;
  onGoalCreated?: (goal: Goal) => void;
}

function inferAssetTypeFromTitle(title?: string): BigPurchaseAssetType {
  const lower = (title || '').toLowerCase();
  if (
    lower.includes('apartamento') ||
    lower.includes('casa') ||
    lower.includes('imóvel') ||
    lower.includes('imovel') ||
    lower.includes('terreno')
  ) {
    return 'apartment';
  }
  if (
    lower.includes('viagem') ||
    lower.includes('eurotrip') ||
    lower.includes('férias') ||
    lower.includes('ferias') ||
    lower.includes('japão') ||
    lower.includes('japao') ||
    lower.includes('intercâmbio')
  ) {
    return 'trip';
  }
  return 'car';
}

function defaultTitleForAsset(asset: BigPurchaseAssetType): string {
  if (asset === 'apartment') return 'Apartamento do Casal';
  if (asset === 'trip') return 'Grande Viagem Internacional';
  return 'Carro da Família';
}

function computeSuggestedHiddenCosts(asset: BigPurchaseAssetType, totalPrice: number): number {
  const safePrice = Math.max(0, totalPrice);
  if (asset === 'car') {
    // IPVA (~4%/ano) + Seguro (~4%/ano) + Manutenção/Combustível base
    return Math.round((safePrice * 0.08) / 12 + 650);
  }
  if (asset === 'apartment') {
    // Condomínio + IPTU médio proporcional ao valor do imóvel
    return Math.round(safePrice * 0.0022 + 350);
  }
  return 0;
}

function invertMaxPrincipal(
  maxAllowedInstallment: number,
  monthlyRate: number,
  months: number,
  system: AmortizationSystem
): number {
  if (maxAllowedInstallment <= 0 || months <= 0) return 0;
  const i = Math.max(0, monthlyRate);
  if (system === 'sac') {
    const denom = 1 / months + i;
    return denom > 0 ? roundMoney(maxAllowedInstallment / denom) : 0;
  }
  if (i === 0) return roundMoney(maxAllowedInstallment * months);
  const p = maxAllowedInstallment * ((1 - Math.pow(1 + i, -months)) / i);
  return roundMoney(Math.max(0, p));
}

export const BigPurchaseSimulatorModal: React.FC<BigPurchaseSimulatorModalProps> = ({
  isOpen,
  onClose,
  initialAssetType,
  initialGoal,
  onGoalCreated,
}) => {
  const {
    waterfallResult,
    shieldMetrics,
    householdConfig,
    v23Goals,
    createV23Goal,
  } = useFinance();

  const resolvedAssetFromGoal = useMemo(
    () => initialAssetType ?? (initialGoal ? inferAssetTypeFromTitle(initialGoal.title) : 'car'),
    [initialAssetType, initialGoal]
  );

  const [assetType, setAssetType] = useState<BigPurchaseAssetType>(resolvedAssetFromGoal);
  const [title, setTitle] = useState<string>(
    initialGoal?.title || defaultTitleForAsset(resolvedAssetFromGoal)
  );
  const [totalPriceStr, setTotalPriceStr] = useState<string>('110000');
  const [downPaymentStr, setDownPaymentStr] = useState<string>('25000');
  const [monthsStr, setMonthsStr] = useState<string>('48');
  const [monthlyRatePctStr, setMonthlyRatePctStr] = useState<string>('1.39');
  const [amortizationSystem, setAmortizationSystem] = useState<AmortizationSystem>('price');
  const [monthlyHiddenCostsStr, setMonthlyHiddenCostsStr] = useState<string>('1530');
  const [selectedGoalId, setSelectedGoalId] = useState<string>(initialGoal?.id || '');
  const [replacesCurrentRent, setReplacesCurrentRent] = useState<boolean>(true);
  const [replaceableRentStr, setReplaceableRentStr] = useState<string>(
    String(roundMoney(waterfallResult.guards.housing.total || 0))
  );
  const [creatingGoal, setCreatingGoal] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const dreamsGoals = useMemo(
    () => v23Goals.filter((g) => g.pillar === 'dreams' || g.pillar === 'wealth'),
    [v23Goals]
  );

  // Sync defaults when modal opens or prefilled goal changes
  useEffect(() => {
    if (!isOpen) return;
    const nextAsset =
      initialAssetType ?? (initialGoal ? inferAssetTypeFromTitle(initialGoal.title) : 'car');
    setAssetType(nextAsset);
    setActionMsg(null);
    setActionError(null);
    setReplacesCurrentRent(true);
    setReplaceableRentStr(String(roundMoney(waterfallResult.guards.housing.total || 0)));

    if (initialGoal) {
      setTitle(initialGoal.title);
      setSelectedGoalId(initialGoal.id || '');
      if (nextAsset === 'apartment') {
        const estimatedPrice = Math.max(initialGoal.targetAmount * 4, 450000);
        setTotalPriceStr(String(Math.round(estimatedPrice)));
        setDownPaymentStr(String(Math.round(initialGoal.targetAmount)));
        setMonthsStr('360');
        setMonthlyRatePctStr('0.85');
        setMonthlyHiddenCostsStr(String(computeSuggestedHiddenCosts('apartment', estimatedPrice)));
      } else if (nextAsset === 'trip') {
        setTotalPriceStr(String(Math.round(initialGoal.targetAmount)));
        setDownPaymentStr(String(Math.round(initialGoal.targetAmount)));
        setMonthsStr('0');
        setMonthlyRatePctStr('0');
        setMonthlyHiddenCostsStr('0');
      } else {
        setTotalPriceStr(String(Math.round(initialGoal.targetAmount)));
        setDownPaymentStr(String(Math.round(Math.min(initialGoal.targetAmount * 0.25, initialGoal.currentAmount || initialGoal.targetAmount * 0.25))));
        setMonthsStr('48');
        setMonthlyRatePctStr('1.39');
        setMonthlyHiddenCostsStr(String(computeSuggestedHiddenCosts('car', initialGoal.targetAmount)));
      }
    } else {
      applyAssetPreset(nextAsset);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialGoal?.id, initialAssetType]);

  const applyAssetPreset = (nextAsset: BigPurchaseAssetType) => {
    setAssetType(nextAsset);
    setTitle(defaultTitleForAsset(nextAsset));
    setActionMsg(null);
    setActionError(null);
    if (nextAsset === 'car') {
      setTotalPriceStr('110000');
      setDownPaymentStr('25000');
      setMonthsStr('48');
      setMonthlyRatePctStr('1.39');
      setAmortizationSystem('price');
      setMonthlyHiddenCostsStr(String(computeSuggestedHiddenCosts('car', 110000)));
    } else if (nextAsset === 'apartment') {
      setTotalPriceStr('550000');
      setDownPaymentStr('110000');
      setMonthsStr('360');
      setMonthlyRatePctStr('0.85');
      setAmortizationSystem('sac');
      setMonthlyHiddenCostsStr(String(computeSuggestedHiddenCosts('apartment', 550000)));
      setReplacesCurrentRent(true);
      setReplaceableRentStr(String(roundMoney(waterfallResult.guards.housing.total || 0)));
    } else {
      setTotalPriceStr('25000');
      setDownPaymentStr('25000');
      setMonthsStr('0');
      setMonthlyRatePctStr('0');
      setAmortizationSystem('price');
      setMonthlyHiddenCostsStr('0');
    }
  };

  const totalPrice = Math.max(0, parseFloat(totalPriceStr.replace(',', '.')) || 0);
  const downPayment = Math.min(
    totalPrice,
    Math.max(0, parseFloat(downPaymentStr.replace(',', '.')) || 0)
  );
  const installmentsCount = Math.max(0, Math.floor(parseFloat(monthsStr) || 0));
  const monthlyInterestRate = Math.max(0, (parseFloat(monthlyRatePctStr.replace(',', '.')) || 0) / 100);
  const monthlyHiddenCosts = Math.max(0, parseFloat(monthlyHiddenCostsStr.replace(',', '.')) || 0);

  const selectedGoal = useMemo(
    () => v23Goals.find((g) => g.id === selectedGoalId) || null,
    [v23Goals, selectedGoalId]
  );
  const currentGoalSavedAmount = selectedGoal ? Math.max(0, selectedGoal.currentAmount || 0) : 0;

  const replaceableAmount =
    assetType === 'apartment' && replacesCurrentRent
      ? Math.max(0, parseFloat(replaceableRentStr.replace(',', '.')) || 0)
      : 0;

  const simulation: BigPurchaseSimulationResult = useMemo(
    () =>
      simulateBigPurchase({
        assetType,
        totalPrice,
        downPayment,
        installmentsCount,
        monthlyInterestRate,
        amortizationSystem,
        monthlyHiddenCosts,
        currentGoalSavedAmount,
        shieldMetrics,
        waterfallResult,
        householdConfig,
        currentHousingReplaceableAmount: assetType === 'apartment' ? replaceableAmount : undefined,
      }),
    [
      assetType,
      totalPrice,
      downPayment,
      installmentsCount,
      monthlyInterestRate,
      amortizationSystem,
      monthlyHiddenCosts,
      currentGoalSavedAmount,
      shieldMetrics,
      waterfallResult,
      householdConfig,
      replaceableAmount,
    ]
  );

  // Compute exact mathematical fix to reach Green today when verdict is 'red'
  const redCorrectionSuggestion = useMemo(() => {
    if (simulation.verdict !== 'red') return null;

    const config = resolveHouseholdConfig(householdConfig);
    const newNetIncome = waterfallResult.liquidity.newNetIncome;
    const referenceIncome3M = waterfallResult.liquidity.referenceIncome3M;
    const baseHousing = waterfallResult.guards.housing.total;
    const baseInstallments = waterfallResult.guards.installments.total;
    const baseStructure = waterfallResult.guards.structure.actualStructureTotal;

    const caps: number[] = [];

    if (assetType === 'apartment') {
      const replaceable = Math.min(baseHousing, replaceableAmount);
      const maxHousing = newNetIncome * config.housingCapRate;
      const allowedByHousing = maxHousing - (baseHousing - replaceable) - monthlyHiddenCosts;
      const maxStructure = newNetIncome * config.structureCapRate;
      const allowedByStructure = maxStructure - (baseStructure - replaceable) - monthlyHiddenCosts;
      caps.push(allowedByHousing, allowedByStructure);
    } else {
      const maxInstallments = referenceIncome3M * config.installmentCapMax;
      const allowedByInstallments = maxInstallments - baseInstallments;
      const maxStructure = newNetIncome * config.structureCapRate;
      const allowedByStructure = maxStructure - baseStructure - monthlyHiddenCosts;
      caps.push(allowedByInstallments, allowedByStructure);
    }

    const maxAllowedInstallment = Math.max(0, Math.min(...caps));
    const maxFinancedPrincipal =
      installmentsCount > 0
        ? invertMaxPrincipal(
            maxAllowedInstallment,
            monthlyInterestRate,
            installmentsCount,
            amortizationSystem
          )
        : 0;

    const additionalDownPaymentForInstallment = Math.max(
      0,
      roundMoney(simulation.financedPrincipal - maxFinancedPrincipal)
    );
    const recommendedDownPayment = roundMoney(downPayment + additionalDownPaymentForInstallment);
    const maxAffordablePriceToday = roundMoney(
      maxFinancedPrincipal + Math.min(totalPrice, simulation.availableDownPayment)
    );
    const needsIncomeOrLowerHiddenCosts = maxAllowedInstallment <= 0.01 && simulation.financedPrincipal > 0;

    return {
      maxAllowedInstallment: roundMoney(maxAllowedInstallment),
      maxFinancedPrincipal,
      additionalDownPaymentForInstallment,
      recommendedDownPayment,
      maxAffordablePriceToday,
      needsIncomeOrLowerHiddenCosts,
    };
  }, [
    simulation.verdict,
    simulation.financedPrincipal,
    simulation.availableDownPayment,
    householdConfig,
    waterfallResult,
    assetType,
    replaceableAmount,
    monthlyHiddenCosts,
    installmentsCount,
    monthlyInterestRate,
    amortizationSystem,
    downPayment,
    totalPrice,
  ]);

  if (!isOpen) return null;

  const handleConvertToDreamsGoal = async () => {
    setActionError(null);
    setActionMsg(null);
    setCreatingGoal(true);
    try {
      const goalTarget = downPayment > 0 ? downPayment : totalPrice;
      const cleanName = title.trim() || defaultTitleForAsset(assetType);
      const goalTitle =
        assetType === 'apartment' && downPayment > 0 && downPayment < totalPrice
          ? `Entrada · ${cleanName}`
          : cleanName;

      const created = await createV23Goal({
        title: goalTitle,
        pillar: 'dreams',
        targetAmount: Math.max(1, roundMoney(goalTarget)),
        currentAmount: Math.min(roundMoney(goalTarget), roundMoney(currentGoalSavedAmount)),
        deadline: null,
        autoAllocateWeight: 35,
      });
      setActionMsg(`Meta "${created.title}" adicionada ao Pilar Sonhos.`);
      onGoalCreated?.(created);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Erro ao criar meta.');
    } finally {
      setCreatingGoal(false);
    }
  };

  const verdictStyle =
    simulation.verdict === 'green'
      ? {
          border: 'border-[#56F09A]/50',
          bg: 'bg-[#56F09A]/10',
          text: 'text-[#56F09A]',
          title: 'Compra Segura Hoje',
          Icon: CheckCircle2,
        }
      : simulation.verdict === 'yellow'
      ? {
          border: 'border-amber-400/50',
          bg: 'bg-amber-500/10',
          text: 'text-amber-300',
          title: Number.isFinite(simulation.monthsToSaveDownPayment) && simulation.monthsToSaveDownPayment > 0
            ? `Viável em ${simulation.monthsToSaveDownPayment} ${simulation.monthsToSaveDownPayment === 1 ? 'mês' : 'meses'}`
            : 'Faixa de Atenção',
          Icon: Sparkles,
        }
      : {
          border: 'border-rose-400/50',
          bg: 'bg-rose-500/10',
          text: 'text-rose-300',
          title: 'Compromete o Orçamento',
          Icon: AlertTriangle,
        };

  const VerdictIcon = verdictStyle.Icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="big-purchase-sim-title"
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#383D47] bg-[#26292E] text-[#F4F5F7] p-5 sm:p-7 space-y-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#383D47] pb-4">
          <div>
            <h2
              id="big-purchase-sim-title"
              className="text-lg sm:text-xl font-extrabold font-display text-[#F4F5F7]"
            >
              Simulador Patrimonial &ldquo;Posso Comprar?&rdquo;
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Testa entrada sem furar o Chão de {shieldMetrics.shieldFloorMonths}m do Escudo e valida tetos de Moradia, Parcelas e Estrutura.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar simulador"
            className="w-10 h-10 rounded-xl bg-[#2F333A] border border-[#383D47] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Asset Type Segmented Selector */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'car', label: 'Carro', Icon: Car },
              { id: 'apartment', label: 'Apartamento', Icon: Home },
              { id: 'trip', label: 'Grande Viagem', Icon: Plane },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = assetType === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => applyAssetPreset(id)}
                className={`min-h-[44px] px-3 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[#1E2024] border-[var(--accent-primary)]'
                    : 'bg-[#2F333A] text-[#F4F5F7] border-[#383D47] hover:border-[#4A515E]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Main 2-column Simulation Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Inputs Column */}
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="sim-asset-title" className="text-xs font-bold text-[#9CA3AF] block">
                Nome da Conquista
              </label>
              <input
                id="sim-asset-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-semibold text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="sim-total-price" className="text-xs font-bold text-[#9CA3AF] block">
                  Valor Total (R$)
                </label>
                <input
                  id="sim-total-price"
                  type="number"
                  min="0"
                  step="500"
                  value={totalPriceStr}
                  onChange={(e) => setTotalPriceStr(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sim-down-payment" className="text-xs font-bold text-[#9CA3AF] block">
                  Entrada Planejada (R$)
                </label>
                <input
                  id="sim-down-payment"
                  type="number"
                  min="0"
                  step="500"
                  value={downPaymentStr}
                  onChange={(e) => setDownPaymentStr(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sim-goal-link" className="text-xs font-bold text-[#9CA3AF] block">
                Usar saldo já acumulado em Meta (somado à Gordura do Escudo)
              </label>
              <select
                id="sim-goal-link"
                value={selectedGoalId}
                onChange={(e) => setSelectedGoalId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-medium text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="">Sem meta prévia (usar apenas Gordura de {formatCurrency(shieldMetrics.usableFatAmount)})</option>
                {dreamsGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({formatCurrency(g.currentAmount)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="sim-months" className="text-xs font-bold text-[#9CA3AF] block">
                  Prazo (meses)
                </label>
                <input
                  id="sim-months"
                  type="number"
                  min="0"
                  max="480"
                  value={monthsStr}
                  onChange={(e) => setMonthsStr(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sim-rate" className="text-xs font-bold text-[#9CA3AF] block">
                  Juros (% a.m.)
                </label>
                <input
                  id="sim-rate"
                  type="number"
                  min="0"
                  max="15"
                  step="0.05"
                  value={monthlyRatePctStr}
                  onChange={(e) => setMonthlyRatePctStr(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#9CA3AF] block">Tabela</span>
                <div className="grid grid-cols-2 gap-1">
                  {(['price', 'sac'] as const).map((sys) => (
                    <button
                      key={sys}
                      type="button"
                      onClick={() => setAmortizationSystem(sys)}
                      className={`min-h-[44px] rounded-xl text-xs font-bold uppercase border cursor-pointer ${
                        amortizationSystem === sys
                          ? 'bg-[var(--accent-secondary)] text-[#1E2024] border-[var(--accent-secondary)]'
                          : 'bg-[#2F333A] text-[#9CA3AF] border-[#383D47]'
                      }`}
                    >
                      {sys}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Custos Invisíveis Mensais */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="sim-hidden-costs" className="text-xs font-bold text-[#9CA3AF]">
                  {assetType === 'apartment'
                    ? 'Condomínio + IPTU Mensal (R$)'
                    : assetType === 'car'
                    ? 'Custos Invisíveis / mês (IPVA, Seguro, Combustível)'
                    : 'Gastos Extras no Mês (R$)'}
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setMonthlyHiddenCostsStr(
                      String(computeSuggestedHiddenCosts(assetType, totalPrice))
                    )
                  }
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Sugerir custos médios
                </button>
              </div>
              <input
                id="sim-hidden-costs"
                type="number"
                min="0"
                step="50"
                value={monthlyHiddenCostsStr}
                onChange={(e) => setMonthlyHiddenCostsStr(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-sm font-bold tabular-nums text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            {/* Apartment Rent Replacement Toggle */}
            {assetType === 'apartment' && (
              <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#F4F5F7]">Substitui Aluguel Atual</p>
                    <p className="text-[11px] text-[#9CA3AF]">
                      Abate a moradia atual dentro do teto de {(householdConfig.housingCapRate * 100).toFixed(0)}%.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={replacesCurrentRent}
                    onClick={() => setReplacesCurrentRent((prev) => !prev)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                      replacesCurrentRent
                        ? 'bg-[var(--accent-primary)] text-[#1E2024]'
                        : 'bg-[#2F333A] text-[#9CA3AF] border border-[#383D47]'
                    }`}
                  >
                    {replacesCurrentRent ? 'Sim · Substitui' : 'Não · Soma ao atual'}
                  </button>
                </div>

                {replacesCurrentRent && (
                  <div className="space-y-1">
                    <label
                      htmlFor="sim-replaceable-rent"
                      className="text-[11px] font-semibold text-[#9CA3AF] block"
                    >
                      Moradia atual substituída (R$/mês)
                    </label>
                    <input
                      id="sim-replaceable-rent"
                      type="number"
                      min="0"
                      step="100"
                      value={replaceableRentStr}
                      onChange={(e) => setReplaceableRentStr(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold tabular-nums text-[#F4F5F7] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Results & Verdict Column */}
          <div className="lg:col-span-6 space-y-4">
            {/* Traffic Light Verdict Card */}
            <div
              data-testid="big-purchase-verdict"
              className={`rounded-2xl border p-4 space-y-2 ${verdictStyle.border} ${verdictStyle.bg}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`flex items-center gap-2 font-extrabold text-sm sm:text-base ${verdictStyle.text}`}>
                  <VerdictIcon className="w-5 h-5 shrink-0" />
                  <span>{verdictStyle.title}</span>
                </div>
                <span className="text-xs font-bold text-[#F4F5F7] tabular-nums">
                  {simulation.verdict === 'green'
                    ? 'Aprovado'
                    : simulation.verdict === 'yellow'
                    ? 'Atenção'
                    : 'Bloqueado'}
                </span>
              </div>
              <p className="text-xs text-[#F4F5F7] leading-relaxed">{simulation.summary}</p>
            </div>

            {/* Key Simulation Metrics */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
                <span className="text-[#9CA3AF] block">Parcela + Invisíveis/mês</span>
                <strong className="text-base font-extrabold text-[#F4F5F7] tabular-nums mt-0.5 block">
                  {formatCurrency(simulation.totalMonthlyAssetImpact)}
                </strong>
                <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                  Financiamento: {formatCurrency(simulation.monthlyInstallment)}/mês
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-[#1E2024] border border-[#383D47]">
                <span className="text-[#9CA3AF] block">Disponível p/ Entrada</span>
                <strong className="text-base font-extrabold text-[var(--accent-primary)] tabular-nums mt-0.5 block">
                  {formatCurrency(simulation.availableDownPayment)}
                </strong>
                <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                  {simulation.downPaymentGap > 0
                    ? `Faltam ${formatCurrency(simulation.downPaymentGap)}`
                    : 'Cobre 100% da entrada'}
                </span>
              </div>
            </div>

            {/* Projected Budget Caps */}
            <div className="p-4 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#F4F5F7]">Impacto nos Tetos do Casal</span>
                <span className="text-[11px] text-[#9CA3AF] inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  Chão de {shieldMetrics.shieldFloorMonths}m Intocado
                </span>
              </div>

              {[
                {
                  label: 'Moradia Completa',
                  projected: simulation.projectedHousingRatio,
                  limit: householdConfig.housingCapRate,
                  amount: simulation.projectedHousingTotal,
                },
                {
                  label: 'Parcelas (média 3M)',
                  projected: simulation.projectedInstallmentRatio,
                  limit: householdConfig.installmentCapMax,
                  amount: simulation.projectedInstallmentsTotal,
                },
                {
                  label: 'Estrutura de Vida Global',
                  projected: simulation.projectedStructureRatio,
                  limit: householdConfig.structureCapRate,
                  amount: simulation.projectedStructureTotal,
                },
              ].map((cap) => {
                const pct = Number.isFinite(cap.projected) ? cap.projected * 100 : 100;
                const limitPct = cap.limit * 100;
                const exceeded = cap.projected > cap.limit + 1e-6;
                return (
                  <div key={cap.label} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[#9CA3AF]">{cap.label}</span>
                      <span
                        className={`font-bold tabular-nums ${
                          exceeded ? 'text-rose-300' : 'text-[#F4F5F7]'
                        }`}
                      >
                        {formatCurrency(cap.amount)} · {Number.isFinite(cap.projected) ? `${pct.toFixed(1)}%` : '∞'} / {limitPct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#2F333A] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, (pct / Math.max(limitPct, 1)) * 100)}%`,
                          backgroundColor: exceeded ? '#FB7185' : 'var(--accent-primary)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Violations list + Mathematical Correction when Red */}
            {simulation.violations.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-2 text-xs">
                <p className="font-bold text-[#F4F5F7]">Alertas da Simulação</p>
                <ul className="space-y-1.5 text-[#9CA3AF]">
                  {simulation.violations.map((v, idx) => (
                    <li
                      key={`${v.code}-${idx}`}
                      className={v.severity === 'blocking' ? 'text-rose-300 font-semibold' : 'text-amber-300'}
                    >
                      • {v.message}
                    </li>
                  ))}
                </ul>

                {redCorrectionSuggestion && (
                  <div className="pt-2 border-t border-[#383D47] text-[#F4F5F7]">
                    {redCorrectionSuggestion.needsIncomeOrLowerHiddenCosts ? (
                      <p className="text-xs font-semibold text-amber-300">
                        Os custos mensais já superam os tetos do mês. Reduza os custos recorrentes ou aumente a renda líquida antes de financiar.
                      </p>
                    ) : (
                      <p className="text-xs font-semibold text-[var(--accent-primary)] tabular-nums">
                        Para ficar Verde hoje, aumente a entrada em{' '}
                        {formatCurrency(redCorrectionSuggestion.additionalDownPaymentForInstallment)}{' '}
                        (total de {formatCurrency(redCorrectionSuggestion.recommendedDownPayment)}) ou reduza o valor do bem para{' '}
                        {formatCurrency(redCorrectionSuggestion.maxAffordablePriceToday)}.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {actionError && (
              <p role="alert" className="text-xs font-semibold text-rose-300">
                {actionError}
              </p>
            )}
            {actionMsg && (
              <p className="text-xs font-semibold text-[var(--accent-primary)]">{actionMsg}</p>
            )}

            {/* CTA Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={creatingGoal || totalPrice <= 0}
                onClick={() => void handleConvertToDreamsGoal()}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] text-[#1E2024] text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Target className="w-4 h-4 shrink-0" />
                <span>
                  {creatingGoal ? 'Salvando...' : 'Transformar em Meta no Pilar Sonhos'}
                </span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2F333A] border border-[#383D47] text-xs font-bold text-[#F4F5F7] whitespace-nowrap cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
