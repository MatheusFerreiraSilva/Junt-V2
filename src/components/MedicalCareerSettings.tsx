import React, { useEffect, useState } from 'react';
import {
  Check,
  Save,
  AlertTriangle,
  Receipt,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { PartnerMonogram } from './PartnerMonogram';
import { MedicalCareerCostsCard } from './settings/MedicalCareerCostsCard';
import {
  FiscalProfile,
  MedicalCareerProfile,
  MedicalCareerStage,
  MedicalTaxRegime,
  MemberTaxProfile,
  PartnerCareerProfile,
} from '../types/finance';

interface StageMeta {
  key: MedicalCareerStage;
  step: number;
  label: string;
  badge: string;
  emoji: string;
  desc: string;
  typicalDuration: string;
}

const STAGES: StageMeta[] = [
  {
    key: 'graduacao',
    step: 1,
    label: 'Graduação Médica',
    badge: 'Ciclo Básico & Clínico',
    emoji: '📚',
    desc: 'Foco na formação básica, anatomia, semiologia e primeiros contatos ambulatoriais.',
    typicalDuration: 'Anos 1 a 4',
  },
  {
    key: 'internato',
    step: 2,
    label: 'Internato',
    badge: 'Vivência Hospitalar',
    emoji: '🏥',
    desc: 'Estágio curricular obrigatório em prontos-socorros, enfermarias e centros cirúrgicos.',
    typicalDuration: 'Anos 5 e 6',
  },
  {
    key: 'preparacao_residencia',
    step: 3,
    label: 'Preparação Residência',
    badge: 'Ano de Provas',
    emoji: '🎯',
    desc: 'Cursos preparatórios (Medcurso/Medgrupo), simulados e plantões de suporte financeiro.',
    typicalDuration: '1 a 2 anos',
  },
  {
    key: 'residencia',
    step: 4,
    label: 'Residência Médica',
    badge: 'R1 a R4 em Especialização',
    emoji: '🩺',
    desc: 'Bolsa MEC + plantões extras. Aprendizado intensivo na especialidade médica escolhida.',
    typicalDuration: '2 a 5 anos',
  },
  {
    key: 'atuacao',
    step: 5,
    label: 'Atuação Médica Plena',
    badge: 'Staff & Especialista',
    emoji: '✨',
    desc: 'Consultório próprio, procedimentos, corpo clínico de hospitais de ponta e autonomia total.',
    typicalDuration: 'Carreira',
  },
];

const TAX_REGIME_OPTIONS: Array<{ value: MedicalTaxRegime; label: string }> = [
  { value: 'pj_simples_anexo3', label: 'PJ Simples · Anexo III (Fator R)' },
  { value: 'pj_simples_anexo5', label: 'PJ Simples · Anexo V' },
  { value: 'pj_lucro_presumido', label: 'PJ Lucro Presumido' },
  { value: 'pf_rpa', label: 'PF Autônomo (RPA 2026)' },
  { value: 'cooperative', label: 'Cooperativa Médica' },
  { value: 'scholarship_exempt', label: 'Bolsa Isenta (Residência)' },
];

function mapMemberTaxToLegacyFiscal(
  taxProfile: MemberTaxProfile,
  existingFiscal?: FiscalProfile
): FiscalProfile {
  const regimeMap: Record<MedicalTaxRegime, FiscalProfile['regime']> = {
    pj_simples_anexo3: 'pj_simples',
    pj_simples_anexo_iii: 'pj_simples',
    pj_simples_anexo5: 'pj_simples',
    pj_simples_anexo_v: 'pj_simples',
    pj_lucro_presumido: 'pj_presumido',
    pf_rpa: 'pf_autonomo',
    pf_clt: 'clt',
    cooperative: 'cooperativa',
    scholarship_exempt: 'pj_simples',
    bolsa_isenta: 'pj_simples',
  };

  const cnpjTaxRate =
    taxProfile.regime === 'pj_simples_anexo3' || taxProfile.regime === 'pj_simples_anexo_iii'
      ? 6
      : taxProfile.regime === 'pj_simples_anexo5' || taxProfile.regime === 'pj_simples_anexo_v'
        ? 15.5
        : taxProfile.regime === 'pj_lucro_presumido'
          ? 16.33
          : taxProfile.regime === 'scholarship_exempt' || taxProfile.regime === 'bolsa_isenta'
            ? 0
            : existingFiscal?.cnpjTaxRate;

  return {
    ...(existingFiscal || {}),
    regime: regimeMap[taxProfile.regime] || 'pj_simples',
    workType:
      taxProfile.regime.startsWith('pj') ? 'cnpj' : 'cpf',
    dependents: taxProfile.dependentsCount ?? 0,
    ...(cnpjTaxRate !== undefined ? { cnpjTaxRate } : {}),
  };
}

function PartnerCareerCard({ partner }: { partner: 'partner1' | 'partner2' }) {
  const {
    state,
    currentUser,
    coupleAccount,
    householdConfig,
    partnerCareerProfiles,
    resolvePartnerDefaultTaxProfile,
    saveHouseholdConfig,
    patchCoupleProfile,
    triggerCelebration,
  } = useFinance();
  const isP1 = partner === 'partner1';
  const field = isP1 ? 'partner1Career' : 'partner2Career';
  const fiscalField = isP1 ? 'partner1Fiscal' : 'partner2Fiscal';
  const rawName = isP1 ? state.profile.partner1Name : state.profile.partner2Name;
  const displayName = !rawName || rawName === 'Aguardando Par...' ? (isP1 ? 'Pessoa 1' : 'Pessoa 2') : rawName;
  const specialty = isP1 ? state.profile.partner1Specialty : state.profile.partner2Specialty;

  const partnerUid = isP1
    ? coupleAccount?.partner1Uid || householdConfig.memberUids[0] || currentUser?.uid || 'local-user'
    : coupleAccount?.partner2Uid || householdConfig.memberUids[1] || 'partner2';

  const [career, setCareer] = useState<MedicalCareerProfile>(
    state.profile[field] || { stage: 'graduacao' }
  );
  const [taxProfile, setTaxProfile] = useState<MemberTaxProfile>(
    () =>
      resolvePartnerDefaultTaxProfile(partnerUid, partner) || {
        regime: 'pj_simples_anexo3',
        dependsOnFatorR: true,
        issRate: 0.05,
        dependentsCount: 0,
      }
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isTaxDirty, setIsTaxDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isDirty) {
      setCareer(state.profile[field] || { stage: 'graduacao' });
    }
  }, [state.profile, field, isDirty]);

  useEffect(() => {
    if (!isTaxDirty) {
      const resolved = resolvePartnerDefaultTaxProfile(partnerUid, partner);
      if (resolved) {
        setTaxProfile(resolved);
      }
    }
  }, [isTaxDirty, resolvePartnerDefaultTaxProfile, partnerUid, partner]);

  const currentStageIndex = STAGES.findIndex(s => s.key === career.stage);
  const activeStage = STAGES[currentStageIndex] || STAGES[0];
  const progressPct = ((currentStageIndex + 1) / STAGES.length) * 100;

  const update = (values: Partial<MedicalCareerProfile>) => {
    setCareer(old => {
      const next = { ...old, ...values };
      if ('expectedMonthlyIncome' in values && values.expectedMonthlyIncome === undefined) {
        delete next.expectedMonthlyIncome;
      }
      return next;
    });
    setIsDirty(true);
    setErrorMsg(null);
    setSaved(false);
  };

  const updateTax = (values: Partial<MemberTaxProfile>) => {
    setTaxProfile((old) => ({ ...old, ...values }));
    setIsTaxDirty(true);
    setErrorMsg(null);
    setSaved(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const existingFiscal = state.profile[fiscalField];
    const patchPayload: Record<string, unknown> = { [field]: career };
    if (isTaxDirty) {
      patchPayload[fiscalField] = mapMemberTaxToLegacyFiscal(taxProfile, existingFiscal);
    }

    const res = patchCoupleProfile(patchPayload);
    if (!res.valid) {
      setErrorMsg(res.errors.join(' '));
      return;
    }

    if (isTaxDirty) {
      const nextPartnerCareer: PartnerCareerProfile = {
        ...(partnerCareerProfiles[partnerUid] || partnerCareerProfiles[partner] || {}),
        uid: partnerUid,
        stage: career.stage,
        ...(career.expectedMonthlyIncome !== undefined
          ? { expectedMonthlyIncome: career.expectedMonthlyIncome }
          : {}),
        taxProfile,
        updatedAt: new Date().toISOString(),
      };
      void saveHouseholdConfig({
        partnerCareerProfiles: {
          ...partnerCareerProfiles,
          [partnerUid]: nextPartnerCareer,
          [partner]: nextPartnerCareer,
        },
      });
    }

    setIsDirty(false);
    setIsTaxDirty(false);
    setSaved(true);
    if (res.changedKeys.length > 0 || isTaxDirty) {
      triggerCelebration();
    }
    setTimeout(() => setSaved(false), 3000);
  };

  const prefix = `career-${partner}`;
  const isProfessional = career.stage === 'residencia' || career.stage === 'atuacao';

  return (
    <form
      onSubmit={handleSave}
      className="relative rounded-3xl border border-[#383D47] bg-[#26292E] p-5 sm:p-6 space-y-5 transition-all"
    >
      {/* Partner Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#383D47] pb-4">
        <div className="flex items-center gap-3">
          <PartnerMonogram
            name={displayName}
            role={isP1 ? 'primary' : 'partner'}
            size="lg"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-extrabold text-[#F4F5F7] font-display">
                {displayName}
              </h3>
              <span className="text-[11px] font-medium text-[#9CA3AF]">
                · {specialty || 'Medicina'}
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF] mt-0.5 flex items-center gap-1.5 font-medium">
              <span>Etapa atual:</span>
              <span className="font-bold text-[#F4F5F7]">
                {activeStage.label}
              </span>
            </p>
          </div>
        </div>

        <span
          className="text-[11px] font-bold uppercase tracking-wider shrink-0"
          style={{
            color: isP1 ? 'var(--partner-a-color, #56F09A)' : 'var(--partner-b-color, #7182E3)',
          }}
        >
          {activeStage.badge}
        </span>
      </div>

      {/* Progress Bar through the 5 medical stages */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#9CA3AF]">
          <span>Jornada Médica</span>
          <span className="text-[var(--accent-primary)] font-extrabold tabular-nums">
            Passo {currentStageIndex + 1} de {STAGES.length} • {Math.round(progressPct)}%
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-[#1E2024] border border-[#383D47] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${progressPct}%`,
              background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
            }}
          />
        </div>
      </div>

      {/* Visual Roadmap Selector */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-black uppercase tracking-wider text-[#9CA3AF] block">
          Selecionar Etapa Atual
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {STAGES.map((s, idx) => {
            const isSelected = s.key === career.stage;
            const isPassed = idx < currentStageIndex;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => update({ stage: s.key })}
                className={`p-3 rounded-2xl text-left border transition-all cursor-pointer flex items-start gap-2.5 ${
                  isSelected
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                    : isPassed
                    ? 'border-[#383D47] bg-[#1E2024]/70 opacity-75'
                    : 'border-[#383D47] hover:border-[#4A515E] bg-[#1E2024]'
                }`}
              >
                <span className="text-xl shrink-0 mt-0.5">{s.emoji}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-[#F4F5F7] truncate">
                      {s.label}
                    </span>
                    {isSelected && (
                      <span className="w-4 h-4 rounded-full bg-[var(--accent-primary)] text-[#1E2024] flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#9CA3AF] block mt-0.5 line-clamp-1">
                    {s.typicalDuration}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inputs Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div>
          <label
            htmlFor={`${prefix}-graduation`}
            className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
          >
            Previsão de formatura <span className="font-normal text-[#6B7280]">(opcional)</span>
          </label>
          <div className="relative">
            <input
              id={`${prefix}-graduation`}
              type="date"
              value={career.graduationDate || ''}
              onChange={e => update({ graduationDate: e.target.value })}
              className="w-full px-3 py-2 text-xs font-bold border border-[#383D47] rounded-xl bg-[#2F333A] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`${prefix}-residency`}
            className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
          >
            Início da residência <span className="font-normal text-[#6B7280]">(opcional)</span>
          </label>
          <input
            id={`${prefix}-residency`}
            type="date"
            value={career.residencyStartDate || ''}
            onChange={e => update({ residencyStartDate: e.target.value })}
            className="w-full px-3 py-2 text-xs font-bold border border-[#383D47] rounded-xl bg-[#2F333A] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`${prefix}-income`}
          className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
        >
          {isProfessional
            ? 'Renda mensal prevista na próxima etapa (R$)'
            : 'Bolsa ou ajuda prevista na próxima etapa (R$)'}
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#6B7280]">
            R$
          </span>
          <input
            id={`${prefix}-income`}
            type="number"
            min="0"
            max="10000000"
            step="100"
            placeholder="Ex: 4.500,00"
            value={career.expectedMonthlyIncome ?? ''}
            onChange={e =>
              update({
                expectedMonthlyIncome: e.target.value === '' ? undefined : Number(e.target.value),
              })
            }
            className="w-full pl-9 pr-3 py-2.5 text-xs font-bold border border-[#383D47] rounded-xl bg-[#2F333A] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)] tabular-nums"
          />
        </div>
        <p className="text-[10px] text-[#9CA3AF] mt-1">
          Valores previstos alimentam o simulador e o Hub do Casal sem inflar a renda antes da hora.
        </p>
      </div>

      {/* Perfil Tributário Padrão 2026 (Plantões & Cofre da Receita) */}
      <div className="p-3.5 rounded-2xl bg-[#1E2024] border border-[#383D47] space-y-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F5F7]">
          <Receipt className="w-4 h-4 text-[#56F09A] shrink-0" />
          <span>Perfil Tributário Padrão (Plantões 2026)</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${prefix}-tax-regime`}
              className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
            >
              Regime padrão de {displayName}
            </label>
            <select
              id={`${prefix}-tax-regime`}
              value={taxProfile.regime}
              onChange={(e) => {
                const nextRegime = e.target.value as MedicalTaxRegime;
                updateTax({
                  regime: nextRegime,
                  dependsOnFatorR: nextRegime === 'pj_simples_anexo3',
                });
              }}
              className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold border border-[#383D47] rounded-xl bg-[#2F333A] text-[#F4F5F7] focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {TAX_REGIME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${prefix}-dependents`}
              className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
            >
              Dependentes IRRF
            </label>
            <input
              id={`${prefix}-dependents`}
              type="number"
              min="0"
              max="20"
              step="1"
              value={taxProfile.dependentsCount ?? 0}
              onChange={(e) =>
                updateTax({
                  dependentsCount: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                })
              }
              className="w-full min-h-[40px] px-3 py-2 text-xs font-bold border border-[#383D47] rounded-xl bg-[#2F333A] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>
        </div>

        {(taxProfile.regime === 'pj_simples_anexo3' ||
          taxProfile.regime === 'pj_simples_anexo5' ||
          taxProfile.regime === 'pj_lucro_presumido') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label
                htmlFor={`${prefix}-rbt12`}
                className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
              >
                Faturamento 12M (RBT12)
              </label>
              <input
                id={`${prefix}-rbt12`}
                type="number"
                min="0"
                step="1000"
                placeholder="Ex: 180000"
                value={taxProfile.annualSimplesRevenue12m ?? ''}
                onChange={(e) =>
                  updateTax({
                    annualSimplesRevenue12m:
                      e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                className="w-full min-h-[40px] px-3 py-2 text-xs font-bold border border-[#383D47] rounded-xl bg-[#2F333A] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <div className="flex items-end pb-1">
              <label
                htmlFor={`${prefix}-fator-r`}
                className="flex items-center gap-2 text-xs text-[#D1D5DB] cursor-pointer"
              >
                <input
                  id={`${prefix}-fator-r`}
                  type="checkbox"
                  checked={taxProfile.dependsOnFatorR ?? taxProfile.regime === 'pj_simples_anexo3'}
                  onChange={(e) =>
                    updateTax({
                      dependsOnFatorR: e.target.checked,
                      regime:
                        taxProfile.regime === 'pj_lucro_presumido'
                          ? 'pj_lucro_presumido'
                          : e.target.checked
                            ? 'pj_simples_anexo3'
                            : 'pj_simples_anexo5',
                    })
                  }
                  className="rounded accent-[#56F09A]"
                />
                <span>Cumpre Fator R (&gt;= 28% pró-labore)</span>
              </label>
            </div>
          </div>
        )}

        {taxProfile.regime === 'pf_rpa' && (
          <label
            htmlFor={`${prefix}-fixed-iss`}
            className="flex items-center gap-2 text-xs text-[#D1D5DB] cursor-pointer"
          >
            <input
              id={`${prefix}-fixed-iss`}
              type="checkbox"
              checked={Boolean(taxProfile.hasFixedIss)}
              onChange={(e) => updateTax({ hasFixedIss: e.target.checked })}
              className="rounded accent-[#56F09A]"
            />
            <span>Possui ISS fixo municipal (não retém 5% no RPA)</span>
          </label>
        )}

        {taxProfile.regime === 'cooperative' && (
          <div>
            <label
              htmlFor={`${prefix}-coop-fee`}
              className="block text-[11px] font-bold text-[#9CA3AF] mb-1"
            >
              Taxa administrativa da cooperativa (%)
            </label>
            <input
              id={`${prefix}-coop-fee`}
              type="number"
              min="0"
              max="30"
              step="0.5"
              value={((taxProfile.coopAdminFeeRate ?? 0.08) * 100).toFixed(1)}
              onChange={(e) =>
                updateTax({
                  coopAdminFeeRate: Math.max(0, Math.min(0.3, (Number(e.target.value) || 0) / 100)),
                })
              }
              className="w-full min-h-[40px] px-3 py-2 text-xs font-bold border border-[#383D47] rounded-xl bg-[#2F333A] text-[#F4F5F7] tabular-nums focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>
        )}

        <p className="text-[10px] text-[#9CA3AF]">
          Sincronizado automaticamente com novos plantões e pré-visualização líquida de {displayName}.
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <button
        type="submit"
        className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-primary)] hover:opacity-90 text-[#1E2024] font-semibold text-xs flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
      >
        {saved ? (
          <>
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Etapa salva com sucesso!</span>
          </>
        ) : (
          <>
            <Save className="w-4 h-4" />
            <span>Salvar etapa de {displayName}</span>
          </>
        )}
      </button>
    </form>
  );
}

export function MedicalCareerSettings() {
  return (
    <section className="bg-[#26292E] rounded-3xl border border-[#383D47] p-6 sm:p-7 space-y-6">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[#2F333A] border border-[#383D47] text-[var(--accent-primary)] flex items-center justify-center text-2xl shrink-0">
          🩺
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] border border-[var(--accent-primary)]/30">
              Planejamento de Vida & Carreira Médica
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-[#F4F5F7] font-display tracking-tight">
            A medicina no tempo de cada um
          </h2>
          <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed max-w-3xl">
            Cada um de vocês tem seu próprio ritmo profissional: formatura, internato, provas do R1, plantões e consultório. Organizem seus marcos sem antecipar dinheiro que ainda não caiu na conta, mantendo o casal sincronizado e seguro.
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <PartnerCareerCard partner="partner1" />
        <PartnerCareerCard partner="partner2" />
      </div>

      <MedicalCareerCostsCard />
    </section>
  );
}
