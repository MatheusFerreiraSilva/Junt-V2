import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { AVATAR_OPTIONS, DEFAULT_AVATAR, randomAvatar, type AvatarConfig } from './avatarConfig';

export interface AvatarEditorProps {
  initialConfig: AvatarConfig;
  name: string;
  onSave: (config: AvatarConfig) => Promise<void>;
  onCancel: () => void;
  localOnly?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onSavingChange?: (saving: boolean) => void;
}

type Field = Exclude<keyof AvatarConfig, 'version'>;
type Group = 'appearance' | 'hair' | 'face' | 'outfit' | 'details';
type History = { past: AvatarConfig[]; present: AvatarConfig; future: AvatarConfig[] };

const GROUPS: { id: Group; label: string; fields: Field[] }[] = [
  { id: 'appearance', label: 'Silhueta & Pele', fields: ['gender', 'skin'] },
  { id: 'hair', label: 'Cabelo', fields: ['hair', 'hairColor'] },
  { id: 'face', label: 'Rosto', fields: ['eyes', 'eyeColor', 'mouth'] },
  { id: 'outfit', label: 'Trajes & Médicos', fields: ['outfit', 'outfitColor'] },
  { id: 'details', label: 'Acessórios', fields: ['accessory'] },
];

const LABELS: Record<Field, string> = {
  gender: 'Silhueta & Gênero',
  skin: 'Tom de pele',
  hair: 'Estilo de cabelo',
  hairColor: 'Cor do cabelo',
  eyes: 'Formato dos olhos',
  eyeColor: 'Cor dos olhos',
  mouth: 'Expressão',
  outfit: 'Traje (Scrub médico, Jaleco, etc.)',
  outfitColor: 'Cor do traje',
  accessory: 'Acessório (Estetoscópio, Fone, Mochila, etc.)',
};

const equal = (a: AvatarConfig, b: AvatarConfig) => JSON.stringify(a) === JSON.stringify(b);
const control =
  'min-h-11 rounded-xl px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56F09A] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';

/** Owns a draft only. Financial state and authenticated persistence stay outside the editor. */
export function AvatarEditor({
  initialConfig,
  name,
  onSave,
  onCancel,
  localOnly = false,
  onDirtyChange,
  onSavingChange,
}: AvatarEditorProps) {
  const [history, setHistory] = useState<History>(() => ({
    past: [],
    present: { ...initialConfig },
    future: [],
  }));
  const [group, setGroup] = useState<Group>('appearance');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const draft = history.present;
  const dirty = !equal(draft, initialConfig);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    onSavingChange?.(saving);
  }, [saving, onSavingChange]);

  const change = (next: AvatarConfig) => {
    if (saving) return;
    setHistory((current) =>
      equal(current.present, next)
        ? current
        : {
            past: [...current.past, current.present].slice(-30),
            present: next,
            future: [],
          }
    );
    setError('');
    setConfirmDiscard(false);
  };

  const undo = () =>
    setHistory((current) =>
      current.past.length
        ? {
            past: current.past.slice(0, -1),
            present: current.past[current.past.length - 1],
            future: [current.present, ...current.future],
          }
        : current
    );

  const redo = () =>
    setHistory((current) =>
      current.future.length
        ? {
            past: [...current.past, current.present].slice(-30),
            present: current.future[0],
            future: current.future.slice(1),
          }
        : current
    );

  const cancel = () => {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onCancel();
  };

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await onSave({ ...draft });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não conseguimos salvar agora. Suas escolhas continuam aqui para tentar novamente.'
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const currentGroup = GROUPS.find((item) => item.id === group)!;

  return (
    <section
      aria-label={`Personalizar avatar de ${name}`}
      aria-busy={saving}
      className="overflow-hidden rounded-3xl border border-[#383D47] bg-[#26292E] shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#383D47] px-4 py-4 sm:px-6">
        <div>
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#56F09A]">
            Ateliê do Juntô
          </p>
          <h3 className="font-display text-xl font-bold text-[#F4F5F7]">
            Personalizar {name}
          </h3>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Combine silhuetas, trajes médicos e acessórios para expressar sua presença.
          </p>
        </div>
        <button
          type="button"
          onClick={cancel}
          disabled={saving}
          className={`${control} inline-flex items-center gap-2 border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] hover:bg-[#353A42]`}
        >
          <ArrowLeft size={16} aria-hidden="true" /> Voltar
        </button>
      </div>

      <div className="grid min-w-0 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* Studio Stage Showcase */}
        <div className="flex items-center justify-center gap-3 border-b border-[#383D47] bg-[#1E2024] px-4 py-4 lg:flex-col lg:gap-4 lg:border-b-0 lg:border-r lg:px-6 lg:py-6">
          <div className="relative flex w-32 shrink-0 items-center justify-center rounded-3xl border border-[#383D47] bg-[#2F333A] p-3 lg:w-full lg:max-w-64 lg:rounded-[2.2rem] lg:px-5 lg:pb-3 lg:pt-5">
            <span
              aria-hidden="true"
              className="absolute right-3 top-3 hidden text-[#56F09A] lg:block"
            >
              <Sparkles size={18} />
            </span>
            <Avatar
              config={draft}
              variant="body"
              size={220}
              className="w-32 lg:w-[220px]"
              label={`Prévia do avatar de ${name}`}
            />
          </div>

          <div className="min-w-0 space-y-3 w-full max-w-64">
            <div className="flex flex-col items-start gap-2 rounded-2xl border border-[#383D47] bg-[#2F333A] px-3 py-2.5 sm:flex-row sm:items-center lg:gap-3 lg:px-4">
              <Avatar config={draft} variant="face" size={42} />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#F4F5F7] truncate">
                  Visual em miniatura
                </p>
                <p className="text-[11px] text-[#9CA3AF] truncate">
                  Usado nas notificações e listas
                </p>
              </div>
            </div>
            <p className="hidden max-w-60 text-center text-xs leading-relaxed text-[#9CA3AF] lg:block">
              {localOnly
                ? 'Modo de demonstração: seu rascunho fica preservado neste aparelho.'
                : 'Seu avatar acompanha sua conta e brilha no dashboard do casal.'}
            </p>
          </div>
        </div>

        <div className="min-w-0 p-4 sm:p-6">
          <div
            className="mb-5 grid grid-cols-2 gap-1.5 sm:grid-cols-5"
            role="group"
            aria-label="Grupos de personalização"
          >
            {GROUPS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={group === item.id}
                disabled={saving}
                onClick={() => setGroup(item.id)}
                className={`${control} px-2 text-xs truncate border ${
                  group === item.id
                    ? 'border-[#56F09A] bg-[#56F09A] text-[#1E2024]'
                    : 'border-[#383D47] bg-[#2F333A] text-[#9CA3AF] hover:bg-[#353A42] hover:text-[#F4F5F7]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="min-h-52 space-y-6">
            {currentGroup.fields.map((field) => (
              <fieldset key={field} disabled={saving}>
                <legend className="mb-3 text-sm font-bold text-[#F4F5F7]">
                  {LABELS[field]}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_OPTIONS[field].map((option) => {
                    const color =
                      'value' in option && typeof option.value === 'string'
                        ? option.value
                        : undefined;
                    const selected = draft[field] === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-label={`${LABELS[field]}: ${option.label}`}
                        aria-pressed={selected}
                        title={option.label}
                        onClick={() => change({ ...draft, [field]: option.id })}
                        className={`${control} inline-flex items-center justify-center gap-2 border ${
                          color ? 'min-w-11 px-2' : 'px-3'
                        } ${
                          selected
                            ? 'border-[#56F09A] bg-[rgba(86,240,154,0.14)] text-[#56F09A] ring-1 ring-[#56F09A]'
                            : 'border-[#383D47] bg-[#2F333A] text-[#F4F5F7] hover:border-[#4A515E] hover:bg-[#353A42]'
                        }`}
                      >
                        {color && (
                          <span
                            aria-hidden="true"
                            className="h-6 w-6 rounded-full border border-white/20"
                            style={{ backgroundColor: color }}
                          />
                        )}
                        {!color && <span>{option.label}</span>}
                        {selected && <Check size={14} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-[#383D47] pt-4">
            <button
              type="button"
              onClick={undo}
              disabled={saving || !history.past.length}
              className={`${control} inline-flex items-center gap-1 border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] hover:bg-[#353A42]`}
            >
              <ChevronLeft size={16} aria-hidden="true" /> Desfazer
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={saving || !history.future.length}
              className={`${control} inline-flex items-center gap-1 border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] hover:bg-[#353A42]`}
            >
              Refazer <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => change(randomAvatar())}
              disabled={saving}
              className={`${control} inline-flex items-center gap-2 border border-[#7182E3]/40 bg-[rgba(113,130,227,0.16)] text-[#7182E3] hover:brightness-110`}
            >
              <Shuffle size={16} aria-hidden="true" /> Me surpreenda
            </button>
            <button
              type="button"
              onClick={() => change({ ...DEFAULT_AVATAR })}
              disabled={saving}
              className={`${control} inline-flex items-center gap-2 border border-[#383D47] bg-[#2F333A] text-[#9CA3AF] hover:bg-[#353A42] hover:text-[#F4F5F7]`}
            >
              <RotateCcw size={15} aria-hidden="true" /> Recomeçar
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-[#383D47] p-4 sm:px-6">
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-sm text-rose-200"
          >
            {error}
          </p>
        )}
        {confirmDiscard && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/40 bg-[#2F333A] p-3 text-sm text-[#F4F5F7]"
          >
            <p className="flex-1">Descartar as alterações que ainda não foram salvas?</p>
            <button
              type="button"
              onClick={() => setConfirmDiscard(false)}
              className={`${control} border border-[#383D47] bg-[#26292E] text-[#F4F5F7]`}
            >
              Continuar editando
            </button>
            <button
              type="button"
              onClick={onCancel}
              className={`${control} text-amber-300 underline underline-offset-4`}
            >
              Descartar e voltar
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            className="text-xs text-[#9CA3AF]"
            role="status"
            aria-live="polite"
          >
            {saving
              ? 'Salvando suas escolhas…'
              : dirty
                ? 'Prévia com alterações ainda não salvas.'
                : 'A prévia só será aplicada quando você salvar.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={cancel}
              disabled={saving}
              className={`${control} border border-[#383D47] bg-[#2F333A] text-[#F4F5F7] hover:bg-[#353A42]`}
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className={`${control} inline-flex items-center gap-2 bg-[#56F09A] text-[#1E2024] hover:brightness-105`}
            >
              <Check size={16} aria-hidden="true" />{' '}
              {saving ? 'Salvando…' : localOnly ? 'Salvar neste aparelho' : 'Salvar meu avatar'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
