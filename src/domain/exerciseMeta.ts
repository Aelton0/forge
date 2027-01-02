import type { Exercise, WorkoutItem } from './types';

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'calves'
  | 'core'
  | 'forearms'
  | 'full_body';

export const MUSCLE_GROUPS: ReadonlyArray<{ id: MuscleGroup; label: string }> = [
  { id: 'chest', label: 'Peito' },
  { id: 'back', label: 'Costas' },
  { id: 'quads', label: 'Quadríceps' },
  { id: 'hamstrings', label: 'Posteriores' },
  { id: 'glutes', label: 'Glúteos' },
  { id: 'shoulders', label: 'Ombros' },
  { id: 'biceps', label: 'Bíceps' },
  { id: 'triceps', label: 'Tríceps' },
  { id: 'calves', label: 'Panturrilha' },
  { id: 'core', label: 'Core / Abdômen' },
  { id: 'forearms', label: 'Antebraço' },
  { id: 'full_body', label: 'Corpo Todo' },
];

export type TrainingTechnique =
  | 'normal'
  | 'drop_set'
  | 'rest_pause'
  | 'superset'
  | 'pyramid'
  | 'isometric'
  | 'myo_reps'
  | 'cluster'
  | 'partials'
  | 'pre_exhaust';

export const TRAINING_TECHNIQUES: ReadonlyArray<{
  id: TrainingTechnique;
  label: string;
  shortDescription: string;
}> = [
  {
    id: 'normal',
    label: 'Normal',
    shortDescription: 'Séries tradicionais com descanso completo entre séries.',
  },
  {
    id: 'drop_set',
    label: 'Drop-set',
    shortDescription:
      'Ao atingir a falha, reduza a carga em 20-30% e continue sem descanso.',
  },
  {
    id: 'rest_pause',
    label: 'Rest-pause',
    shortDescription:
      'Faça até perto da falha, descanse 10-15s e faça mais repetições.',
  },
  {
    id: 'superset',
    label: 'Super-série',
    shortDescription:
      'Execute em sequência imediata com outro exercício sem descanso entre eles.',
  },
  {
    id: 'pyramid',
    label: 'Pirâmide',
    shortDescription:
      'Ajuste carga e repetições progressivamente a cada série.',
  },
  {
    id: 'isometric',
    label: 'Isometria',
    shortDescription:
      'Segure o pico de contração ou alongamento por alguns segundos em cada rep.',
  },
  {
    id: 'myo_reps',
    label: 'Myo-reps',
    shortDescription:
      'Série ativadora seguida de mini-séries de 3-5 reps com 5-15s de pausa.',
  },
  {
    id: 'cluster',
    label: 'Cluster',
    shortDescription:
      'Divida a série em blocos curtos com 15-20s de micro-pausa entre eles.',
  },
  {
    id: 'partials',
    label: 'Parciais',
    shortDescription:
      'Após a falha completa, execute repetições parciais no alongamento.',
  },
  {
    id: 'pre_exhaust',
    label: 'Pré-exaustão',
    shortDescription:
      'Isole o músculo alvo antes do exercício composto principal.',
  },
];

export type EquipmentType =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'other';

export const EQUIPMENT_TYPES: ReadonlyArray<{
  id: EquipmentType;
  label: string;
}> = [
  { id: 'barbell', label: 'Barra' },
  { id: 'dumbbell', label: 'Halteres' },
  { id: 'machine', label: 'Máquina' },
  { id: 'cable', label: 'Polia / Cabo' },
  { id: 'bodyweight', label: 'Peso Corporal' },
  { id: 'kettlebell', label: 'Kettlebell' },
  { id: 'band', label: 'Elástico' },
  { id: 'other', label: 'Outro' },
];

const MUSCLE_GROUP_MAP = new Map(MUSCLE_GROUPS.map((m) => [m.id, m.label]));
const TECHNIQUE_MAP = new Map(TRAINING_TECHNIQUES.map((t) => [t.id, t]));
const EQUIPMENT_MAP = new Map(EQUIPMENT_TYPES.map((e) => [e.id, e.label]));

export function getMuscleGroupLabel(
  group?: MuscleGroup | string,
): string | undefined {
  if (!group) return undefined;
  return MUSCLE_GROUP_MAP.get(group as MuscleGroup);
}

export function getTechniqueInfo(technique?: TrainingTechnique | string): {
  id: TrainingTechnique;
  label: string;
  shortDescription: string;
} {
  if (technique && TECHNIQUE_MAP.has(technique as TrainingTechnique)) {
    return TECHNIQUE_MAP.get(technique as TrainingTechnique)!;
  }
  return TRAINING_TECHNIQUES[0];
}

export function getEquipmentLabel(
  equipment?: EquipmentType | string,
): string | undefined {
  if (!equipment) return undefined;
  return EQUIPMENT_MAP.get(equipment as EquipmentType);
}

function cleanText(value?: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export interface ResolvedPrescription {
  technique: TrainingTechnique;
  techniqueLabel: string;
  techniqueDescription: string;
  techniqueIsOverridden: boolean;
  muscleGroup?: MuscleGroup;
  muscleGroupLabel?: string;
  secondaryMuscles: MuscleGroup[];
  secondaryMuscleLabels: string[];
  equipment?: EquipmentType;
  equipmentLabel?: string;
  targetRepRange?: string;
  targetRir?: string;
  tempo?: string;
  executionNotes?: string;
  workoutNotes?: string;
  extraFields: Record<string, string>;
  restSec: number;
  loadStepKg: number;
}

export function resolveExercisePrescription(
  exercise?: Exercise,
  item?: WorkoutItem,
): ResolvedPrescription {
  const defaultTechnique = exercise?.defaultTechnique ?? 'normal';
  const itemTechnique = item?.technique;
  const technique: TrainingTechnique = itemTechnique ?? defaultTechnique;
  const techniqueInfo = getTechniqueInfo(technique);
  const techniqueIsOverridden =
    itemTechnique !== undefined && itemTechnique !== defaultTechnique;

  const muscleGroup = exercise?.muscleGroup;
  const secondaryMuscles = (exercise?.secondaryMuscles ?? []).filter(
    (m, idx, arr) => m !== muscleGroup && arr.indexOf(m) === idx,
  );
  const secondaryMuscleLabels = secondaryMuscles
    .map((m) => getMuscleGroupLabel(m))
    .filter((label): label is string => Boolean(label));

  const equipment = exercise?.equipment;

  const targetRepRange =
    cleanText(item?.targetRepRange) ??
    cleanText(exercise?.defaultRepRange) ??
    (item?.targetReps !== undefined ? String(item.targetReps) : undefined);

  const targetRir =
    cleanText(item?.targetRir) ?? cleanText(exercise?.defaultRir);

  const tempo = cleanText(exercise?.tempo);
  const executionNotes = cleanText(exercise?.executionNotes);
  const workoutNotes = cleanText(item?.notes);

  const restSec = item?.restSec ?? exercise?.defaultRestSec ?? 90;
  const loadStepKg = exercise?.defaultLoadStepKg ?? 2.5;

  const extraFields: Record<string, string> = {};
  for (const source of [exercise?.extraFields, item?.extraFields]) {
    if (!source) continue;
    for (const [rawKey, rawVal] of Object.entries(source)) {
      const key = rawKey.trim();
      const val = typeof rawVal === 'string' ? rawVal.trim() : '';
      if (key && val) {
        extraFields[key] = val;
      }
    }
  }

  return {
    technique,
    techniqueLabel: techniqueInfo.label,
    techniqueDescription: techniqueInfo.shortDescription,
    techniqueIsOverridden,
    muscleGroup,
    muscleGroupLabel: getMuscleGroupLabel(muscleGroup),
    secondaryMuscles,
    secondaryMuscleLabels,
    equipment,
    equipmentLabel: getEquipmentLabel(equipment),
    targetRepRange,
    targetRir,
    tempo,
    executionNotes,
    workoutNotes,
    extraFields,
    restSec,
    loadStepKg,
  };
}

export function parseInitialRepsFromRange(
  repRange?: string,
  fallback?: number,
): number {
  const safeFallback =
    fallback !== undefined && Number.isFinite(fallback) && fallback >= 1
      ? Math.round(fallback)
      : 8;
  if (typeof repRange !== 'string') return safeFallback;
  const match = repRange.trim().match(/^(\d+)/);
  if (!match) return safeFallback;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : safeFallback;
}
