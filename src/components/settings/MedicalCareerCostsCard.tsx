import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Plus,
  Receipt,
  Sparkles,
  Stethoscope,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  CAREER_COST_CADENCE_LABELS,
  CAREER_COST_CATEGORY_LABELS,
  MEDICAL_CAREER_COST_PRESETS,
  calculateCareerCostMonthlyEquivalent,
} from '../../domain/careerCostEngine';
import type { CareerCostCadence, CareerCostCategory, MedicalCareerCostItem } from '../../types/finance';
import { formatCurrency } from '../../utils/formatters';

export const MedicalCareerCostsCard: React.FC = () => {
  const {
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    careerCosts,
    careerCostSummary,
    addCareerCost,
    deleteCareerCost,
    toggleCareerCostActive,
    requiresBilateralCoSign,
    proposeSharedRuleChange,
  } = useFinance();

  const p1Uid =
    coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user';
  const p2Uid =
    coupleAccount?.partner2Uid || householdConfig.memberUids[1] || p1Uid;
  const p1Name = state.profile.partner1Name || 'Parceiro 1';
  const p2Name =
    state.profile.partner2Name && state.profile.partner2Name !== 'Aguardando Par...'
      ? state.profile.partner2Name
      : 'Parceiro 2';

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CareerCostCategory>('conselho_crm');
  const [cadence, setCadence] = useState<CareerCostCadence>('annual');
  const [amountInput, setAmountInput] = useState('');
  const [ownerUid, setOwnerUid] = useState<string>(currentUser?.uid || p1Uid);
  const [renewalDate, setRenewalDate] = useState('');
  const [isDeductible, setIsDeductible] = useState(true);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewMonthly = useMemo(() => {
    const val = Number(amountInput.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return 0;
    return calculateCareerCostMonthlyEquivalent(val, cadence);
  }, [amountInput, cadence]);

  const ownerOptions = useMemo(() => {
    const opts: Array<{ uid: string; label: string }> = [
      { uid: p1Uid, label: p1Name },
    ];
    if (p2Uid && p2Uid !== p1Uid) {
      opts.push({ uid: p2Uid, label: p2Name });
    }
    opts.push({ uid: '__shared_couple__', label: 'Compartilhado (Casal)' });
    return opts;
  }, [p1Uid, p2Uid, p1Name, p2Name]);

  const resolveOwnerLabel = (item: MedicalCareerCostItem): string => {
    if (
      item.sharedWithCouple ||
      item.ownerUid === 'shared' ||
      item.ownerUid === 'both' ||
      !item.ownerUid
    ) {
      return 'Compartilhado (Casal)';
    }
    if (item.ownerUid === p2Uid && p2Uid !== p1Uid) return p2Name;
    return p1Name;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    const parsedAmount = Number(amountInput.replace(',', '.'));
    if (!title.trim()) {
      setErrorMsg('Informe o nome do custo profissional (ex: Anuidade CRM).');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Informe um valor positivo.');
      return;
    }

    setBusy(true);
    try {
      const isSharedCouple = ownerUid === '__shared_couple__';
      const resolvedOwnerUid = isSharedCouple
        ? currentUser?.uid || p1Uid
        : ownerUid || p1Uid;
      const dueMonthValue = renewalDate.trim() ? renewalDate.slice(5, 7) : null;

      if (isSharedCouple && requiresBilateralCoSign && proposeSharedRuleChange) {
        const res = await proposeSharedRuleChange({
          targetRuleKey: 'career_cost_rule',
          summary: `Custo compartilhado da carreira: ${title.trim()}`,
          proposedValue: {
            ownerUid: resolvedOwnerUid,
            sharedWithCouple: true,
            title: title.trim(),
            category,
            cadence,
            amount: parsedAmount,
            dueMonth: dueMonthValue,
            renewalDate: renewalDate.trim() || null,
            isDeductible,
            notes: notes.trim() || null,
            active: true,
          },
          previousValue: null,
        });
        if (res.mode === 'queued_for_cosign') {
          setTitle('');
          setAmountInput('');
          setRenewalDate('');
          setNotes('');
          setIsFormOpen(false);
          setFeedback('Proposta enviada para co-assinatura do cônjuge.');
          return;
        }
      }

      await addCareerCost({
        ownerUid: resolvedOwnerUid,
        sharedWithCouple: isSharedCouple,
        title: title.trim(),
        category,
        cadence,
        amount: parsedAmount,
        renewalDate: renewalDate.trim() || null,
        dueMonth: dueMonthValue,
        isDeductible,
        notes: notes.trim() || null,
        active: true,
      });
      setTitle('');
      setAmountInput('');
      setRenewalDate('');
      setNotes('');
      setIsFormOpen(false);
      setFeedback('Custo da carreira salvo e provisionado em 1/12 na Camada 2.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar custo da carreira.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyPreset = async (presetKey: string) => {
    const preset = MEDICAL_CAREER_COST_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      await addCareerCost({
        ownerUid: currentUser?.uid || p1Uid,
        title: preset.title,
        category: preset.category,
        cadence: preset.cadence,
        amount: preset.suggestedAmount,
        dueMonth: preset.cadence === 'annual' ? '03' : null,
        renewalDate: null,
        isDeductible: preset.isDeductible,
        notes: preset.notes,
        active: true,
      });
      setFeedback(`"${preset.title}" adicionado à provisão mensal 1/12.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao adicionar modelo.');
    } finally {
      setBusy(false);
    }
  };

  const capBarPct = Math.min(100, Math.max(0, careerCostSummary.layer2UsagePctOfCap));
  const isLayer2OverCap =
    careerCostSummary.layer2CapAmount > 0 &&
    careerCostSummary.layer2ProjectedTotal > careerCostSummary.layer2CapAmount + 0.01;

  return (
    <div
      data-testid="medical-career-costs-card"
      className="rounded-3xl bg-[#1E2024] border border-[#383D47] p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Stethoscope className="w-4 h-4 text-[#56F09A]" />
            <h3 className="text-base font-extrabold text-[#F4F5F7] font-display">
              Custos da Carreira Médica (Provisionamento 1/12)
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-[#7182E3]/15 border border-[#7182E3]/30 text-[#7182E3] text-[10px] font-bold">
              Camada 2 · Cascata
            </span>
          </div>
          <p className="text-xs text-[#9CA3AF] leading-relaxed max-w-2xl">
            Dilua anuidades (CRM, Seguro RC, Sociedades, Congressos) em 1/12 mensal dentro da Camada 2 para quitar à vista sem sustos no orçamento.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setFeedback(null);
            setIsFormOpen((v) => !v);
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#56F09A] hover:opacity-90 text-[#1E2024] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isFormOpen ? 'Fechar Formulário' : 'Adicionar Custo Profissional'}</span>
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-2xl bg-[#26292E] border border-[#383D47] p-3.5">
          <span className="text-[11px] font-semibold text-[#9CA3AF] block">
            Provisão Mensal 1/12
          </span>
          <strong
            data-testid="career-monthly-provision"
            className="text-lg font-black text-[#56F09A] mt-0.5 block"
          >
            {formatCurrency(careerCostSummary.monthlyProvisionTotal)}/mês
          </strong>
          {careerCostSummary.settledAnnualInCycleTotal > 0 && (
            <span className="text-[10px] text-[#9CA3AF] block mt-0.5">
              Quitado no ciclo: {formatCurrency(careerCostSummary.settledAnnualInCycleTotal)}
            </span>
          )}
        </div>

        <div className="rounded-2xl bg-[#26292E] border border-[#383D47] p-3.5">
          <span className="text-[11px] font-semibold text-[#9CA3AF] block">
            Compromissos Anuais
          </span>
          <strong className="text-lg font-black text-[#F4F5F7] mt-0.5 block">
            {formatCurrency(careerCostSummary.annualItemsTotal)}/ano
          </strong>
          <span className="text-[10px] text-[#9CA3AF] block mt-0.5">
            {careerCostSummary.activeItemsCount} item(ns) ativo(s)
          </span>
        </div>

        <div className="rounded-2xl bg-[#26292E] border border-[#383D47] p-3.5">
          <span className="text-[11px] font-semibold text-[#9CA3AF] block">
            Dedutível IR / Livro-Caixa
          </span>
          <strong className="text-lg font-black text-[#7182E3] mt-0.5 block">
            {formatCurrency(careerCostSummary.deductibleAnnualTotal)}/ano
          </strong>
          <span className="text-[10px] text-[#9CA3AF] block mt-0.5">
            Elegível a abatimento fiscal
          </span>
        </div>

        <div className="rounded-2xl bg-[#26292E] border border-[#383D47] p-3.5">
          <span className="text-[11px] font-semibold text-[#9CA3AF] block">
            Pressão na Camada 2
          </span>
          <strong
            className={`text-lg font-black mt-0.5 block ${
              isLayer2OverCap ? 'text-rose-400' : 'text-[#F4F5F7]'
            }`}
          >
            {careerCostSummary.layer2UsagePctOfCap.toFixed(1)}% do teto
          </strong>
          <div className="mt-1.5 h-1.5 rounded-full bg-[#1E2024] overflow-hidden">
            <div
              className={`h-full rounded-full ${
                isLayer2OverCap ? 'bg-rose-400' : 'bg-[#56F09A]'
              }`}
              style={{ width: `${capBarPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Upcoming 60 days renewals alert */}
      {careerCostSummary.upcomingRenewalsNext60Days.length > 0 && (
        <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-200 flex items-start gap-2.5">
          <CalendarClock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold block">
              Renovações médicas nos próximos 60 dias ({careerCostSummary.upcomingRenewalsNext60Days.length}):
            </span>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {careerCostSummary.upcomingRenewalsNext60Days.map((item) => (
                <span key={item.id} className="font-semibold text-[#F4F5F7]">
                  {item.title} ({item.renewalDate}) · {formatCurrency(item.amount)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="p-3 rounded-2xl bg-[#56F09A]/15 border border-[#56F09A]/40 text-[#56F09A] text-xs font-bold flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Quick Presets */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#9CA3AF]">
          <Sparkles className="w-3.5 h-3.5 text-[#56F09A]" />
          <span>Atalhos médicos (1 clique para provisionar em 1/12):</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {MEDICAL_CAREER_COST_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              disabled={busy}
              onClick={() => void handleApplyPreset(preset.key)}
              className="px-3 py-1.5 rounded-xl bg-[#26292E] hover:bg-[#2F333A] border border-[#383D47] text-xs font-semibold text-[#F4F5F7] transition-colors cursor-pointer disabled:opacity-50"
            >
              + {preset.title} ({formatCurrency(preset.suggestedAmount)})
            </button>
          ))}
        </div>
      </div>

      {/* Add Form */}
      {isFormOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl bg-[#26292E] border border-[#383D47] p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label htmlFor="cc-title" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                Descrição do Custo
              </label>
              <input
                id="cc-title"
                type="text"
                placeholder="Ex: Anuidade CRM-SP"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#F4F5F7] font-semibold focus:border-[#56F09A] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cc-category" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                Categoria Médica
              </label>
              <select
                id="cc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CareerCostCategory)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#F4F5F7] font-semibold focus:border-[#56F09A] focus:outline-none"
              >
                {Object.entries(CAREER_COST_CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cc-cadence" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                Cadência
              </label>
              <select
                id="cc-cadence"
                value={cadence}
                onChange={(e) => setCadence(e.target.value as CareerCostCadence)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#F4F5F7] font-semibold focus:border-[#56F09A] focus:outline-none"
              >
                {Object.entries(CAREER_COST_CADENCE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cc-amount" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                Valor {cadence === 'annual' ? 'Anual (R$)' : cadence === 'monthly' ? 'Mensal (R$)' : 'Pontual (R$)'}
              </label>
              <input
                id="cc-amount"
                type="number"
                min="0"
                step="0.01"
                placeholder="Ex: 1200"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#F4F5F7] font-bold tabular-nums focus:border-[#56F09A] focus:outline-none"
              />
              {previewMonthly > 0 && (
                <span className="text-[10px] text-[#56F09A] font-semibold block mt-1 tabular-nums">
                  Equivalente na Camada 2: {formatCurrency(previewMonthly)}/mês
                </span>
              )}
            </div>

            <div>
              <label htmlFor="cc-owner" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                Titular Médico
              </label>
              <select
                id="cc-owner"
                value={ownerUid}
                onChange={(e) => setOwnerUid(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#F4F5F7] font-semibold focus:border-[#56F09A] focus:outline-none"
              >
                {ownerOptions.map((opt) => (
                  <option key={opt.uid} value={opt.uid}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cc-renewal" className="block text-[11px] font-bold text-[#9CA3AF] mb-1">
                Próximo Vencimento / Renovação
              </label>
              <input
                id="cc-renewal"
                type="date"
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#F4F5F7] font-semibold focus:border-[#56F09A] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[#D1D5DB] cursor-pointer">
              <input
                type="checkbox"
                checked={isDeductible}
                onChange={(e) => setIsDeductible(e.target.checked)}
                className="accent-[#56F09A] w-4 h-4"
              />
              <span>Despesa profissional dedutível (Livro-Caixa / IR / PJ)</span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#56F09A] text-[#1E2024] font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Salvando...' : 'Salvar Custo na Camada 2'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {careerCosts.length === 0 ? (
        <div className="rounded-2xl bg-[#26292E] border border-[#383D47] p-6 text-center text-xs text-[#9CA3AF]">
          Nenhum custo anual ou recorrente da carreira médica cadastrado ainda. Use um atalho acima ou adicione manualmente.
        </div>
      ) : (
        <div className="space-y-2.5">
          {careerCosts.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl bg-[#26292E] border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                item.active ? 'border-[#383D47]' : 'border-[#383D47]/50 opacity-60'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm text-[#F4F5F7] truncate">
                    {item.title}
                  </span>
                  <span className="text-[11px] font-semibold text-[#7182E3]">
                    {CAREER_COST_CATEGORY_LABELS[item.category]}
                  </span>
                  {item.isDeductible && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#56F09A]">
                      <Receipt className="w-3 h-3" />
                      Dedutível IR
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#9CA3AF] flex flex-wrap gap-2 tabular-nums">
                  <span>Titular: {resolveOwnerLabel(item)}</span>
                  <span>·</span>
                  <span>{CAREER_COST_CADENCE_LABELS[item.cadence]}</span>
                  <span>·</span>
                  <span>Valor base: {formatCurrency(item.amount)}</span>
                  {item.renewalDate && (
                    <>
                      <span>·</span>
                      <span>Renova em {item.renewalDate}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                <div className="text-right tabular-nums">
                  <div className="text-sm font-black text-[#56F09A]">
                    {formatCurrency(item.monthlyEquivalent)}/mês
                  </div>
                  <div className="text-[10px] text-[#9CA3AF]">
                    {item.cadence === 'annual' ? 'Reserva 1/12' : 'Mensalidade'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => item.id && void toggleCareerCostActive(item.id)}
                  title={item.active ? 'Pausar provisionamento' : 'Reativar provisionamento'}
                  aria-label={item.active ? `Pausar ${item.title}` : `Reativar ${item.title}`}
                  className="p-2 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#9CA3AF] hover:text-[#F4F5F7] cursor-pointer"
                >
                  {item.active ? (
                    <ToggleRight className="w-4 h-4 text-[#56F09A]" />
                  ) : (
                    <ToggleLeft className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => item.id && void deleteCareerCost(item.id)}
                  title="Excluir custo da carreira"
                  aria-label={`Excluir ${item.title}`}
                  className="p-2 rounded-xl bg-[#1E2024] border border-[#383D47] text-[#9CA3AF] hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
