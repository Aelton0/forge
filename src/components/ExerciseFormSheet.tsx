import { useEffect, useState } from 'react';
import { createExercise, updateExercise } from '../db/database';
import {
  EQUIPMENT_TYPES,
  getTechniqueInfo,
  MUSCLE_GROUPS,
  TRAINING_TECHNIQUES,
  type EquipmentType,
  type MuscleGroup,
  type TrainingTechnique,
} from '../domain/exerciseMeta';
import {
  formatDecimalPtBr,
  formatDurationMmSs,
  parseDecimalPtBr,
} from '../domain/format';
import type { Exercise } from '../domain/types';
import { BottomSheet } from './BottomSheet';

const LOAD_STEP_PRESETS = [1, 1.25, 2, 2.5, 5];
const REST_PRESETS = [60, 90, 120, 180];

interface ExerciseFormSheetProps {
  open: boolean;
  exercise?: Exercise | null;
  onClose: () => void;
  onRequestArchive?: (exercise: Exercise) => void;
  onSaved?: (exerciseId: number) => void;
}

export function ExerciseFormSheet({
  open,
  exercise,
  onClose,
  onRequestArchive,
  onSaved,
}: ExerciseFormSheetProps) {
  const isEditing = Boolean(exercise?.id);

  const [name, setName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup | undefined>(
    undefined,
  );
  const [secondaryMuscles, setSecondaryMuscles] = useState<MuscleGroup[]>([]);
  const [showSecondary, setShowSecondary] = useState(false);
  const [equipment, setEquipment] = useState<EquipmentType | undefined>(
    undefined,
  );
  const [defaultTechnique, setDefaultTechnique] =
    useState<TrainingTechnique>('normal');
  const [defaultRepRange, setDefaultRepRange] = useState('');
  const [defaultRir, setDefaultRir] = useState('');
  const [tempo, setTempo] = useState('');
  const [executionNotes, setExecutionNotes] = useState('');
  const [stepInput, setStepInput] = useState('2,5');
  const [restSec, setRestSec] = useState(90);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (exercise) {
      setName(exercise.name);
      setMuscleGroup(exercise.muscleGroup);
      setSecondaryMuscles(exercise.secondaryMuscles ?? []);
      setShowSecondary((exercise.secondaryMuscles?.length ?? 0) > 0);
      setEquipment(exercise.equipment);
      setDefaultTechnique(exercise.defaultTechnique ?? 'normal');
      setDefaultRepRange(exercise.defaultRepRange ?? '');
      setDefaultRir(exercise.defaultRir ?? '');
      setTempo(exercise.tempo ?? '');
      setExecutionNotes(exercise.executionNotes ?? '');
      setStepInput(formatDecimalPtBr(exercise.defaultLoadStepKg));
      setRestSec(exercise.defaultRestSec);
    } else {
      setName('');
      setMuscleGroup(undefined);
      setSecondaryMuscles([]);
      setShowSecondary(false);
      setEquipment(undefined);
      setDefaultTechnique('normal');
      setDefaultRepRange('');
      setDefaultRir('');
      setTempo('');
      setExecutionNotes('');
      setStepInput('2,5');
      setRestSec(90);
    }
    setErrorMsg(null);
  }, [open, exercise]);

  function togglePrimaryMuscle(id: MuscleGroup) {
    setMuscleGroup((prev) => {
      const next = prev === id ? undefined : id;
      if (next) {
        setSecondaryMuscles((secs) => secs.filter((s) => s !== next));
      }
      return next;
    });
  }

  function toggleSecondaryMuscle(id: MuscleGroup) {
    setSecondaryMuscles((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Informe o nome do exercício.');
      return;
    }
    const parsedStep = parseDecimalPtBr(stepInput);
    if (parsedStep === null || parsedStep <= 0) {
      setErrorMsg('Informe um incremento válido maior que zero.');
      return;
    }

    const payload = {
      name: trimmed,
      defaultLoadStepKg: parsedStep,
      defaultRestSec: restSec,
      muscleGroup,
      secondaryMuscles,
      equipment,
      defaultTechnique,
      defaultRepRange,
      defaultRir,
      tempo,
      executionNotes,
    };

    let savedId: number;
    if (exercise?.id !== undefined) {
      await updateExercise(exercise.id, payload);
      savedId = exercise.id;
    } else {
      savedId = await createExercise(payload);
    }

    onSaved?.(savedId);
    onClose();
  }

  const selectedTechniqueInfo = getTechniqueInfo(defaultTechnique);

  return (
    <BottomSheet
      open={open}
      title={isEditing ? 'Editar exercício' : 'Novo exercício'}
      onClose={onClose}
    >
      <form onSubmit={handleSave} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Nome do exercício
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Agachamento Livre"
            className="min-h-[48px] rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-base text-white outline-none placeholder:text-white/35 focus:border-white/35"
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Agrupamento muscular principal
          </span>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLE_GROUPS.map((group) => {
              const active = muscleGroup === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => togglePrimaryMuscle(group.id)}
                  className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-white/40 bg-white/15 text-white'
                      : 'border-white/12 bg-white/[0.04] text-white/70'
                  }`}
                >
                  {group.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setShowSecondary((v) => !v)}
            className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)] hover:text-white"
          >
            <span>
              Músculos secundários
              {secondaryMuscles.length > 0 && ` (${secondaryMuscles.length})`}
            </span>
            <span className="text-[11px] font-semibold text-white/75">
              {showSecondary ? 'Ocultar' : 'Selecionar'}
            </span>
          </button>
          {showSecondary && (
            <div className="flex flex-wrap gap-1.5">
              {MUSCLE_GROUPS.filter((g) => g.id !== muscleGroup).map(
                (group) => {
                  const active = secondaryMuscles.includes(group.id);
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => toggleSecondaryMuscle(group.id)}
                      className={`min-h-[34px] rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-white/35 bg-white/15 text-white'
                          : 'border-white/10 bg-white/[0.03] text-white/60'
                      }`}
                    >
                      {group.label}
                    </button>
                  );
                },
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Equipamento
          </span>
          <div className="flex flex-wrap gap-1.5">
            {EQUIPMENT_TYPES.map((eq) => {
              const active = equipment === eq.id;
              return (
                <button
                  key={eq.id}
                  type="button"
                  onClick={() =>
                    setEquipment((prev) => (prev === eq.id ? undefined : eq.id))
                  }
                  className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-white/40 bg-white/15 text-white'
                      : 'border-white/12 bg-white/[0.04] text-white/70'
                  }`}
                >
                  {eq.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Técnica padrão
          </span>
          <div className="flex flex-wrap gap-1.5">
            {TRAINING_TECHNIQUES.map((tech) => {
              const active = defaultTechnique === tech.id;
              return (
                <button
                  key={tech.id}
                  type="button"
                  onClick={() => setDefaultTechnique(tech.id)}
                  className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? tech.id !== 'normal'
                        ? 'border-[#9EE838]/50 bg-[#9EE838]/15 text-[#9EE838]'
                        : 'border-white/40 bg-white/15 text-white'
                      : 'border-white/12 bg-white/[0.04] text-white/70'
                  }`}
                >
                  {tech.label}
                </button>
              );
            })}
          </div>
          <p className="m-0 rounded-xl bg-white/[0.04] px-3 py-2 text-[11px] text-[var(--text-muted)]">
            {selectedTechniqueInfo.shortDescription}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">
              Reps alvo
            </span>
            <input
              type="text"
              value={defaultRepRange}
              onChange={(e) => setDefaultRepRange(e.target.value)}
              placeholder="8-12"
              className="num min-h-[44px] rounded-xl border border-white/15 bg-white/[0.05] px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/35"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">RIR</span>
            <input
              type="text"
              value={defaultRir}
              onChange={(e) => setDefaultRir(e.target.value)}
              placeholder="1-2"
              className="num min-h-[44px] rounded-xl border border-white/15 bg-white/[0.05] px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/35"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">
              Cadência
            </span>
            <input
              type="text"
              value={tempo}
              onChange={(e) => setTempo(e.target.value)}
              placeholder="3-1-1-0"
              className="num min-h-[44px] rounded-xl border border-white/15 bg-white/[0.05] px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/35"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Dicas de execução / observações
          </span>
          <textarea
            rows={3}
            value={executionNotes}
            onChange={(e) => setExecutionNotes(e.target.value)}
            placeholder="Ex.: Escápulas retraídas, descer controlado até 90°, foco no alongamento..."
            className="rounded-2xl border border-white/15 bg-white/[0.05] px-4 py-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-white/35"
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Incremento padrão (kg)
          </span>
          <div className="flex flex-wrap gap-2">
            {LOAD_STEP_PRESETS.map((preset) => {
              const label = formatDecimalPtBr(preset);
              const active = stepInput === label;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setStepInput(label)}
                  className={`num min-h-[42px] rounded-full border px-3.5 text-xs font-semibold ${
                    active
                      ? 'border-white/40 bg-white/15 text-white'
                      : 'border-white/15 bg-white/[0.05] text-white/75'
                  }`}
                >
                  {label} kg
                </button>
              );
            })}
          </div>
          <input
            type="text"
            inputMode="decimal"
            value={stepInput}
            onChange={(e) => setStepInput(e.target.value)}
            placeholder="2,5"
            className="num min-h-[48px] rounded-2xl border border-white/15 bg-white/[0.05] px-4 text-base text-white outline-none focus:border-white/35"
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            Descanso padrão
          </span>
          <div className="grid grid-cols-4 gap-2">
            {REST_PRESETS.map((sec) => {
              const active = restSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setRestSec(sec)}
                  className={`num min-h-[44px] rounded-full border text-xs font-semibold ${
                    active
                      ? 'border-white/40 bg-white/15 text-white'
                      : 'border-white/15 bg-white/[0.05] text-white/75'
                  }`}
                >
                  {formatDurationMmSs(sec)}
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <p className="m-0 text-sm font-medium text-[var(--danger)]">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="submit"
            className="min-h-[50px] w-full rounded-full border border-white/30 bg-white/15 text-sm font-semibold text-white"
          >
            Salvar exercício
          </button>

          {isEditing && exercise && onRequestArchive && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestArchive(exercise);
              }}
              className="min-h-[44px] w-full rounded-full text-sm font-semibold text-[var(--danger)]"
            >
              Arquivar exercício
            </button>
          )}
        </div>
      </form>
    </BottomSheet>
  );
}
