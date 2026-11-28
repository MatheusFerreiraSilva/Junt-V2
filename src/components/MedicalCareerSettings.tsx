import React, { useEffect, useState } from 'react';
import {
  Check,
  Save,
  AlertTriangle,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { MedicalCareerProfile, MedicalCareerStage } from '../types/finance';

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

function PartnerCareerCard({ partner }: { partner: 'partner1' | 'partner2' }) {
  const { state, patchCoupleProfile, triggerCelebration } = useFinance();
  const isP1 = partner === 'partner1';
  const field = isP1 ? 'partner1Career' : 'partner2Career';
  const rawName = isP1 ? state.profile.partner1Name : state.profile.partner2Name;
  const displayName = !rawName || rawName === 'Aguardando Par...' ? (isP1 ? 'Pessoa 1' : 'Pessoa 2') : rawName;
  const specialty = isP1 ? state.profile.partner1Specialty : state.profile.partner2Specialty;

  const [career, setCareer] = useState<MedicalCareerProfile>(
    state.profile[field] || { stage: 'graduacao' }
  );
  const [isDirty, setIsDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!isDirty && state.profile[field]) {
      setCareer(state.profile[field]!);
    }
  }, [state.profile, field, isDirty]);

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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = patchCoupleProfile({ [field]: career });
    if (!res.valid) {
      setErrorMsg(res.errors.join(' '));
      return;
    }
    setIsDirty(false);
    setSaved(true);
    if (res.changedKeys.length > 0) {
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
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-xl font-black border border-[#383D47]"
            style={{
              backgroundColor: isP1
                ? 'color-mix(in srgb, var(--partner-a-color) 16%, #1E2024)'
                : 'color-mix(in srgb, var(--partner-b-color) 16%, #1E2024)',
              color: isP1 ? 'var(--partner-a-color)' : 'var(--partner-b-color)',
            }}
          >
            {displayName.slice(0, 1)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-[#F4F5F7] font-display">
                {displayName}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2F333A] text-[#9CA3AF] border border-[#383D47]">
                {specialty || 'Medicina'}
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF] mt-0.5 flex items-center gap-1.5 font-medium">
              <span>Etapa atual:</span>
              <span className="font-bold text-[#F4F5F7]">
                {activeStage.emoji} {activeStage.label}
              </span>
            </p>
          </div>
        </div>

        <span
          className="text-[11px] font-black px-2.5 py-1 rounded-xl uppercase tracking-wider border border-[#383D47]"
          style={{
            backgroundColor: isP1
              ? 'color-mix(in srgb, var(--partner-a-color) 12%, #1E2024)'
              : 'color-mix(in srgb, var(--partner-b-color) 12%, #1E2024)',
            color: isP1 ? 'var(--partner-a-color)' : 'var(--partner-b-color)',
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
    </section>
  );
}
