import type { ForgeBackupData } from './backup';
import { toLocalDateKey } from './dietLogic';
import type {
  ControlPanelCriterion,
  ControlPanelRoutineDay,
  ControlPanelSection,
  ControlPanelSnapshot,
  DietGoals,
  EquipmentType,
  Exercise,
  MealTemplate,
  Modality,
  MuscleGroup,
  SetLog,
  TrainingTechnique,
  WorkoutItem,
  WorkoutTemplate,
} from './types';

export interface SheetsWorkoutItemPlan {
  name: string;
  muscleGroupRaw?: string;
  equipmentRaw?: string;
  techniqueRaw?: string;
  targetSets: number;
  targetRepRange?: string;
  restSec?: number;
  targetRir?: string;
  tempo?: string;
  executionNotes?: string;
  notes?: string;
  modality?: Modality;
  extraFields?: Record<string, string>;
}

export interface SheetsWorkoutPlan {
  name: string;
  modality?: Modality;
  items: SheetsWorkoutItemPlan[];
  extraFields?: Record<string, string>;
}

export interface SheetsDietGoalsPlan {
  kcalTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatTargetG: number;
  waterTargetMl?: number;
  extraFields?: Record<string, string>;
}

export interface SheetsMealPlan {
  name: string;
  scheduledTime?: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  order: number;
  extraFields?: Record<string, string>;
}

export type SheetsControlPanelPlan = Omit<ControlPanelSnapshot, 'syncedAt'>;

export interface SheetsPlanPayload {
  ok: true;
  version: number;
  fetchedAt: string;
  cycleStartDate?: string;
  currentWeek?: number;
  currentPhase?: string;
  workouts: SheetsWorkoutPlan[];
  dietGoals?: SheetsDietGoalsPlan | null;
  mealTemplates: SheetsMealPlan[];
  controlPanel?: SheetsControlPanelPlan | null;
  warnings?: string[];
}

export interface SheetsPushPayload {
  token: string;
  version: number;
  pushedAt: string;
  data: ForgeBackupData;
  workoutLogRows: Array<Record<string, string | number>>;
  dietLogRows: Array<Record<string, string | number>>;
  weeklyLoadSummary: Array<{
    sessionName: string;
    exerciseName: string;
    dateKey: string;
    loadKg: number;
    repsOrSec: number;
  }>;
  weeklyAdherenceSummary: Array<{
    weekStartDate: string;
    completedWorkouts: number;
    dietAdherencePct: number | null;
  }>;
}

export interface ReconciledWorkoutItem extends Omit<WorkoutItem, 'exerciseId'> {
  exerciseId?: number;
  exerciseMatchKey: string;
}

export interface ReconciledWorkoutTemplate
  extends Omit<WorkoutTemplate, 'items'> {
  items: ReconciledWorkoutItem[];
}

export interface ReconcilePlanResult {
  exercises: Exercise[];
  workoutTemplates: ReconciledWorkoutTemplate[];
  removedWorkoutTemplateIds: number[];
  dietGoals: DietGoals | null;
  mealTemplates: MealTemplate[];
  controlPanel: ControlPanelSnapshot | null;
  extraFieldKeys: string[];
  summaryText: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Lowercase, strip diacritics, and collapse whitespace for exact comparisons.
 */
export function normalizeExactKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strip parenthetical alternatives and bracket tags so minor AI wording edits
 * still match the underlying exercise or workout.
 */
export function normalizeBaseKey(text: string): string {
  const withoutParens = text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ');
  const normalized = normalizeExactKey(withoutParens);
  return normalized.length > 0 ? normalized : normalizeExactKey(text);
}

const MUSCLE_GROUP_RULES: ReadonlyArray<[RegExp, MuscleGroup]> = [
  [/quadricep|quad/, 'quads'],
  [/posterior|isquio|femoral/, 'hamstrings'],
  [/gluteo/, 'glutes'],
  [/costa|dorsal|latiss/, 'back'],
  [/peito|peitoral/, 'chest'],
  [/ombro|deltoid/, 'shoulders'],
  [/bicep/, 'biceps'],
  [/tricep/, 'triceps'],
  [/panturrilh|gemeo|soleo/, 'calves'],
  [/core|abdom|lombar/, 'core'],
  [/antebrac/, 'forearms'],
  [/corpo todo|full/, 'full_body'],
];

export function mapMuscleGroupPtBr(raw?: string): MuscleGroup | undefined {
  if (!raw) return undefined;
  const key = normalizeExactKey(raw);
  if (!key) return undefined;
  for (const [pattern, group] of MUSCLE_GROUP_RULES) {
    if (pattern.test(key)) return group;
  }
  return undefined;
}

const TECHNIQUE_RULES: ReadonlyArray<[RegExp, TrainingTechnique]> = [
  [/drop/, 'drop_set'],
  [/rest[\s-]*pause/, 'rest_pause'],
  [/super[\s-]*serie|bi[\s-]*set|superset/, 'superset'],
  [/piramid/, 'pyramid'],
  [/isometr|hold|prancha|hollow/, 'isometric'],
  [/myo/, 'myo_reps'],
  [/cluster/, 'cluster'],
  [/parcia/, 'partials'],
  [/pre[\s-]*exaust/, 'pre_exhaust'],
  [/normal|tradicional/, 'normal'],
];

export function mapTechniquePtBr(raw?: string): TrainingTechnique | undefined {
  if (!raw) return undefined;
  const key = normalizeExactKey(raw);
  if (!key) return undefined;
  for (const [pattern, tech] of TECHNIQUE_RULES) {
    if (pattern.test(key)) return tech;
  }
  return undefined;
}

const EQUIPMENT_RULES: ReadonlyArray<[RegExp, EquipmentType]> = [
  [/barra/, 'barbell'],
  [/halter/, 'dumbbell'],
  [/maquina|leg press|extensora|flexora|hack|peck/, 'machine'],
  [/polia|cabo|cross|pulldown/, 'cable'],
  [/corporal|calisten|barra fixa|paralela|flexao|prancha|hollow/, 'bodyweight'],
  [/kettlebell/, 'kettlebell'],
  [/elastico|band/, 'band'],
];

export function mapEquipmentPtBr(raw?: string): EquipmentType | undefined {
  if (!raw) return undefined;
  const key = normalizeExactKey(raw);
  if (!key) return undefined;
  for (const [pattern, eq] of EQUIPMENT_RULES) {
    if (pattern.test(key)) return eq;
  }
  return undefined;
}

export function sanitizeExtraFields(
  raw?: unknown,
): Record<string, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const result: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(raw)) {
    const key = rawKey.trim();
    if (!key) continue;
    if (rawVal === null || rawVal === undefined) continue;
    const val = String(rawVal).trim();
    if (val) {
      result[key] = val;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function asOptionalCleanString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isFiniteNonNegNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function validateWorkoutItem(item: unknown): SheetsWorkoutItemPlan | null {
  if (!isRecord(item)) return null;
  const name = asOptionalCleanString(item.name);
  if (!name) return null;
  if (
    typeof item.targetSets !== 'number' ||
    !Number.isFinite(item.targetSets) ||
    item.targetSets < 1
  ) {
    return null;
  }
  const restSec = isFiniteNonNegNumber(item.restSec)
    ? Math.round(item.restSec)
    : undefined;
  const modality: Modality | undefined =
    item.modality === 'strength' ||
    item.modality === 'calisthenics' ||
    item.modality === 'running'
      ? item.modality
      : undefined;

  return {
    name,
    muscleGroupRaw: asOptionalCleanString(item.muscleGroupRaw),
    equipmentRaw: asOptionalCleanString(item.equipmentRaw),
    techniqueRaw: asOptionalCleanString(item.techniqueRaw),
    targetSets: Math.round(item.targetSets),
    targetRepRange: asOptionalCleanString(item.targetRepRange),
    restSec,
    targetRir: asOptionalCleanString(item.targetRir),
    tempo: asOptionalCleanString(item.tempo),
    executionNotes: asOptionalCleanString(item.executionNotes),
    notes: asOptionalCleanString(item.notes),
    modality,
    extraFields: sanitizeExtraFields(item.extraFields),
  };
}

function validateWorkout(
  workout: unknown,
  warnings: string[],
): SheetsWorkoutPlan | null {
  if (!isRecord(workout)) {
    warnings.push('Um treino com formato inválido foi ignorado.');
    return null;
  }
  const name = asOptionalCleanString(workout.name);
  if (!name || !Array.isArray(workout.items) || workout.items.length === 0) {
    warnings.push(
      name
        ? `Treino "${name}" sem exercícios válidos foi ignorado.`
        : 'Um treino sem nome ou exercícios foi ignorado.',
    );
    return null;
  }
  const items: SheetsWorkoutItemPlan[] = [];
  let skippedItems = 0;
  for (const rawItem of workout.items) {
    const parsed = validateWorkoutItem(rawItem);
    if (!parsed) {
      skippedItems += 1;
      continue;
    }
    items.push(parsed);
  }
  if (skippedItems > 0) {
    warnings.push(
      `${skippedItems} ${skippedItems === 1 ? 'exercício ignorado' : 'exercícios ignorados'} em "${name}" por dados inválidos.`,
    );
  }
  if (items.length === 0) {
    return null;
  }
  const modality: Modality | undefined =
    workout.modality === 'strength' ||
    workout.modality === 'calisthenics' ||
    workout.modality === 'running'
      ? workout.modality
      : undefined;

  return {
    name,
    modality,
    items,
    extraFields: sanitizeExtraFields(workout.extraFields),
  };
}

function validateDietGoals(raw: unknown): SheetsDietGoalsPlan | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.kcalTarget !== 'number' ||
    !Number.isFinite(raw.kcalTarget) ||
    raw.kcalTarget <= 0 ||
    !isFiniteNonNegNumber(raw.proteinTargetG) ||
    !isFiniteNonNegNumber(raw.carbsTargetG) ||
    !isFiniteNonNegNumber(raw.fatTargetG)
  ) {
    return null;
  }
  const waterTargetMl =
    typeof raw.waterTargetMl === 'number' &&
    Number.isFinite(raw.waterTargetMl) &&
    raw.waterTargetMl > 0
      ? Math.round(raw.waterTargetMl)
      : undefined;

  return {
    kcalTarget: Math.round(raw.kcalTarget),
    proteinTargetG: Math.round(raw.proteinTargetG),
    carbsTargetG: Math.round(raw.carbsTargetG),
    fatTargetG: Math.round(raw.fatTargetG),
    waterTargetMl,
    extraFields: sanitizeExtraFields(raw.extraFields),
  };
}

function validateMeal(raw: unknown, fallbackOrder: number): SheetsMealPlan | null {
  if (!isRecord(raw)) return null;
  const name = asOptionalCleanString(raw.name);
  if (!name) return null;
  if (
    !isFiniteNonNegNumber(raw.kcal) ||
    !isFiniteNonNegNumber(raw.proteinG) ||
    !isFiniteNonNegNumber(raw.carbsG) ||
    !isFiniteNonNegNumber(raw.fatG)
  ) {
    return null;
  }
  const order =
    typeof raw.order === 'number' && Number.isFinite(raw.order)
      ? Math.round(raw.order)
      : fallbackOrder;

  return {
    name,
    scheduledTime: asOptionalCleanString(raw.scheduledTime),
    kcal: Math.round(raw.kcal),
    proteinG: Math.round(raw.proteinG),
    carbsG: Math.round(raw.carbsG),
    fatG: Math.round(raw.fatG),
    order,
    extraFields: sanitizeExtraFields(raw.extraFields),
  };
}

function validateControlPanel(raw: unknown): SheetsControlPanelPlan | null {
  if (!isRecord(raw)) return null;

  const sections: ControlPanelSection[] = [];
  if (Array.isArray(raw.sections)) {
    for (const sec of raw.sections) {
      if (!isRecord(sec)) continue;
      const title = asOptionalCleanString(sec.title);
      if (!title || !Array.isArray(sec.items)) continue;
      const items = sec.items
        .filter((it): it is Record<string, unknown> => isRecord(it))
        .map((it) => ({
          label: asOptionalCleanString(it.label) ?? '',
          value: asOptionalCleanString(it.value) ?? '—',
        }))
        .filter((it) => it.label.length > 0);
      if (items.length > 0) {
        sections.push({ title, items });
      }
    }
  }

  const weeklyRoutine: ControlPanelRoutineDay[] = [];
  if (Array.isArray(raw.weeklyRoutine)) {
    for (const row of raw.weeklyRoutine) {
      if (!isRecord(row)) continue;
      const day = asOptionalCleanString(row.day);
      const workout = asOptionalCleanString(row.workout);
      if (!day || !workout) continue;
      weeklyRoutine.push({
        day,
        workout,
        suggestedTime: asOptionalCleanString(row.suggestedTime),
        preWorkoutMeal: asOptionalCleanString(row.preWorkoutMeal),
        notes: asOptionalCleanString(row.notes),
        extraFields: sanitizeExtraFields(row.extraFields),
      });
    }
  }

  const criteria: ControlPanelCriterion[] = [];
  if (Array.isArray(raw.criteria)) {
    for (const crit of raw.criteria) {
      if (!isRecord(crit)) continue;
      const label = asOptionalCleanString(crit.label);
      const description = asOptionalCleanString(crit.description);
      if (!label || !description) continue;
      criteria.push({ label, description });
    }
  }

  if (
    sections.length === 0 &&
    weeklyRoutine.length === 0 &&
    criteria.length === 0
  ) {
    return null;
  }

  return {
    title: asOptionalCleanString(raw.title),
    subtitle: asOptionalCleanString(raw.subtitle),
    currentWeek:
      typeof raw.currentWeek === 'number' && Number.isFinite(raw.currentWeek)
        ? raw.currentWeek
        : undefined,
    currentPhase: asOptionalCleanString(raw.currentPhase),
    cycleStartDate: asOptionalCleanString(raw.cycleStartDate),
    sections,
    weeklyRoutine,
    criteria,
  };
}

export function validateSheetsPlanPayload(
  raw: unknown,
): { ok: true; plan: SheetsPlanPayload } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Resposta inválida da planilha (esperado JSON).' };
  }
  if (raw.ok !== true) {
    const msg =
      typeof raw.error === 'string' && raw.error.trim()
        ? raw.error.trim()
        : 'A planilha retornou erro ao gerar o plano.';
    return { ok: false, error: msg };
  }

  const validationWarnings: string[] = [];
  const workouts: SheetsWorkoutPlan[] = [];
  if (Array.isArray(raw.workouts)) {
    for (const rawWorkout of raw.workouts) {
      const parsed = validateWorkout(rawWorkout, validationWarnings);
      if (parsed) {
        workouts.push(parsed);
      }
    }
  } else if (raw.workouts !== undefined) {
    validationWarnings.push('Lista de treinos com formato inválido foi ignorada.');
  }

  let dietGoals: SheetsDietGoalsPlan | null = null;
  if (raw.dietGoals !== undefined && raw.dietGoals !== null) {
    dietGoals = validateDietGoals(raw.dietGoals);
    if (!dietGoals) {
      validationWarnings.push(
        'Metas nutricionais ignoradas por formato inválido.',
      );
    }
  }

  const mealTemplates: SheetsMealPlan[] = [];
  if (raw.mealTemplates !== undefined) {
    if (!Array.isArray(raw.mealTemplates)) {
      validationWarnings.push('Lista de refeições inválida foi ignorada.');
    } else {
      let skippedMeals = 0;
      for (let i = 0; i < raw.mealTemplates.length; i += 1) {
        const parsed = validateMeal(raw.mealTemplates[i], i + 1);
        if (!parsed) {
          skippedMeals += 1;
          continue;
        }
        mealTemplates.push(parsed);
      }
      if (skippedMeals > 0) {
        validationWarnings.push(
          `${skippedMeals} ${skippedMeals === 1 ? 'refeição ignorada' : 'refeições ignoradas'} por dados inválidos.`,
        );
      }
    }
  }

  let controlPanel: SheetsControlPanelPlan | null = null;
  if (raw.controlPanel !== undefined && raw.controlPanel !== null) {
    controlPanel = validateControlPanel(raw.controlPanel);
  }

  if (
    workouts.length === 0 &&
    dietGoals === null &&
    mealTemplates.length === 0 &&
    controlPanel === null
  ) {
    return {
      ok: false,
      error: 'Nenhum treino, meta, refeição ou painel válido encontrado na planilha.',
    };
  }

  const rawWarnings = Array.isArray(raw.warnings)
    ? raw.warnings.filter(
        (w): w is string => typeof w === 'string' && w.trim().length > 0,
      )
    : [];
  const mergedWarnings = Array.from(
    new Set([...rawWarnings, ...validationWarnings]),
  );
  const warnings = mergedWarnings.length > 0 ? mergedWarnings : undefined;

  return {
    ok: true,
    plan: {
      ok: true,
      version: typeof raw.version === 'number' ? raw.version : 1,
      fetchedAt:
        typeof raw.fetchedAt === 'string' ? raw.fetchedAt : new Date().toISOString(),
      cycleStartDate: asOptionalCleanString(raw.cycleStartDate),
      currentWeek:
        typeof raw.currentWeek === 'number' && Number.isFinite(raw.currentWeek)
          ? raw.currentWeek
          : undefined,
      currentPhase: asOptionalCleanString(raw.currentPhase),
      workouts,
      dietGoals,
      mealTemplates,
      controlPanel,
      warnings,
    },
  };
}

function collectKeys(
  target: Set<string>,
  extraFields?: Record<string, string>,
): void {
  if (!extraFields) return;
  for (const key of Object.keys(extraFields)) {
    target.add(key);
  }
}

export function reconcilePlanWithLocalData(
  plan: SheetsPlanPayload,
  localData: ForgeBackupData,
  nowIso: string = new Date().toISOString(),
): ReconcilePlanResult {
  const exactExerciseMap = new Map<string, Exercise>();
  const baseExerciseMap = new Map<string, Exercise>();
  for (const ex of localData.exercises) {
    const exact = normalizeExactKey(ex.name);
    if (!exactExerciseMap.has(exact)) exactExerciseMap.set(exact, ex);
    const base = normalizeBaseKey(ex.name);
    if (!baseExerciseMap.has(base)) baseExerciseMap.set(base, ex);
  }

  const extraKeySet = new Set<string>();
  const exerciseByMatchKey = new Map<string, Exercise>();
  const matchedExerciseIds = new Set<number>();

  for (const workout of plan.workouts) {
    collectKeys(extraKeySet, workout.extraFields);
    for (const item of workout.items) {
      collectKeys(extraKeySet, item.extraFields);
      const exactKey = normalizeExactKey(item.name);
      const baseKey = normalizeBaseKey(item.name);
      const existing =
        exactExerciseMap.get(exactKey) ?? baseExerciseMap.get(baseKey);
      if (existing?.id !== undefined) {
        matchedExerciseIds.add(existing.id);
      }
      const matchKey =
        existing?.id !== undefined ? `id:${existing.id}` : `exact:${exactKey}`;

      const prevMapped = exerciseByMatchKey.get(matchKey);
      const mappedMuscle =
        mapMuscleGroupPtBr(item.muscleGroupRaw) ??
        prevMapped?.muscleGroup ??
        existing?.muscleGroup;
      const mappedEq =
        mapEquipmentPtBr(item.equipmentRaw) ??
        prevMapped?.equipment ??
        existing?.equipment;
      const mappedTech =
        mapTechniquePtBr(item.techniqueRaw) ??
        prevMapped?.defaultTechnique ??
        existing?.defaultTechnique ??
        'normal';

      const modality: Modality =
        item.modality ??
        prevMapped?.modality ??
        existing?.modality ??
        (mappedEq === 'bodyweight' ? 'calisthenics' : 'strength');

      const mergedExtra = sanitizeExtraFields({
        ...existing?.extraFields,
        ...prevMapped?.extraFields,
        ...item.extraFields,
      });

      const reconciledExercise: Exercise = {
        ...(existing ?? {}),
        id: existing?.id,
        name: item.name.trim(),
        modality,
        defaultLoadStepKg: existing?.defaultLoadStepKg ?? 2.5,
        defaultRestSec: item.restSec ?? existing?.defaultRestSec ?? 90,
        muscleGroup: mappedMuscle,
        secondaryMuscles: existing?.secondaryMuscles,
        equipment: mappedEq,
        defaultTechnique: mappedTech,
        defaultRepRange: item.targetRepRange ?? existing?.defaultRepRange,
        defaultRir: item.targetRir ?? existing?.defaultRir,
        tempo: item.tempo ?? existing?.tempo,
        executionNotes: item.executionNotes ?? existing?.executionNotes,
        extraFields: mergedExtra,
        archived: false,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };

      exerciseByMatchKey.set(matchKey, reconciledExercise);
    }
  }

  const exactTemplateMap = new Map<string, WorkoutTemplate>();
  const baseTemplateMap = new Map<string, WorkoutTemplate>();
  for (const tpl of localData.workoutTemplates) {
    const exact = normalizeExactKey(tpl.name);
    if (!exactTemplateMap.has(exact)) exactTemplateMap.set(exact, tpl);
    const base = normalizeBaseKey(tpl.name);
    if (!baseTemplateMap.has(base)) baseTemplateMap.set(base, tpl);
  }

  const matchedTemplateIds = new Set<number>();
  const workoutTemplates: ReconciledWorkoutTemplate[] = plan.workouts.map(
    (workout) => {
      const exact = normalizeExactKey(workout.name);
      const base = normalizeBaseKey(workout.name);
      const existing = exactTemplateMap.get(exact) ?? baseTemplateMap.get(base);
      if (existing?.id !== undefined) {
        matchedTemplateIds.add(existing.id);
      }

      const items: ReconciledWorkoutItem[] = workout.items.map((item) => {
        const exactExKey = normalizeExactKey(item.name);
        const baseExKey = normalizeBaseKey(item.name);
        const existingEx =
          exactExerciseMap.get(exactExKey) ?? baseExerciseMap.get(baseExKey);
        const matchKey =
          existingEx?.id !== undefined
            ? `id:${existingEx.id}`
            : `exact:${exactExKey}`;

        return {
          exerciseId: existingEx?.id,
          exerciseMatchKey: matchKey,
          targetSets: item.targetSets,
          restSec: item.restSec,
          technique: mapTechniquePtBr(item.techniqueRaw),
          targetRepRange: item.targetRepRange,
          targetRir: item.targetRir,
          notes: item.notes,
          extraFields: item.extraFields,
        };
      });

      return {
        id: existing?.id,
        name: workout.name.trim(),
        modality: workout.modality ?? existing?.modality ?? 'strength',
        items,
        extraFields: workout.extraFields,
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
    },
  );

  let dietGoals: DietGoals | null = localData.dietGoals ?? null;
  if (plan.dietGoals) {
    collectKeys(extraKeySet, plan.dietGoals.extraFields);
    dietGoals = {
      id: 'default',
      kcalTarget: plan.dietGoals.kcalTarget,
      proteinTargetG: plan.dietGoals.proteinTargetG,
      carbsTargetG: plan.dietGoals.carbsTargetG,
      fatTargetG: plan.dietGoals.fatTargetG,
      waterTargetMl:
        plan.dietGoals.waterTargetMl ?? localData.dietGoals?.waterTargetMl ?? 3000,
      extraFields: plan.dietGoals.extraFields,
      updatedAt: nowIso,
    };
  }

  const localMeals = localData.mealTemplates ?? [];
  const exactMealMap = new Map<string, MealTemplate>();
  const baseMealMap = new Map<string, MealTemplate>();
  for (const meal of localMeals) {
    const exact = normalizeExactKey(meal.name);
    if (!exactMealMap.has(exact)) exactMealMap.set(exact, meal);
    const base = normalizeBaseKey(meal.name);
    if (!baseMealMap.has(base)) baseMealMap.set(base, meal);
  }

  const matchedMealIds = new Set<number>();
  const mealTemplates: MealTemplate[] = plan.mealTemplates.map((mealPlan) => {
    collectKeys(extraKeySet, mealPlan.extraFields);
    const exact = normalizeExactKey(mealPlan.name);
    const base = normalizeBaseKey(mealPlan.name);
    const existing = exactMealMap.get(exact) ?? baseMealMap.get(base);
    if (existing?.id !== undefined) {
      matchedMealIds.add(existing.id);
    }
    return {
      id: existing?.id,
      name: mealPlan.name.trim(),
      scheduledTime: mealPlan.scheduledTime,
      kcal: mealPlan.kcal,
      carbsG: mealPlan.carbsG,
      fatG: mealPlan.fatG,
      proteinG: mealPlan.proteinG,
      order: mealPlan.order,
      extraFields: mealPlan.extraFields,
      archived: false,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
  });

  // Archive removed meal templates only when meals were returned, so partial pulls never wipe local meals
  if (plan.mealTemplates.length > 0) {
    for (const localMeal of localMeals) {
      if (localMeal.id !== undefined && !matchedMealIds.has(localMeal.id)) {
        mealTemplates.push({
          ...localMeal,
          archived: true,
          updatedAt: nowIso,
        });
      }
    }
  }

  const exercises = Array.from(exerciseByMatchKey.values());
  const activeExerciseCount = exercises.length;
  const removedWorkoutTemplateIds: number[] = [];

  if (plan.workouts.length > 0) {
    for (const localEx of localData.exercises) {
      if (
        localEx.id !== undefined &&
        !matchedExerciseIds.has(localEx.id) &&
        !localEx.archived
      ) {
        exercises.push({
          ...localEx,
          archived: true,
          updatedAt: nowIso,
        });
      }
    }

    for (const localTpl of localData.workoutTemplates) {
      if (localTpl.id !== undefined && !matchedTemplateIds.has(localTpl.id)) {
        removedWorkoutTemplateIds.push(localTpl.id);
      }
    }
  }

  let controlPanel: ControlPanelSnapshot | null = null;
  if (plan.controlPanel) {
    for (const dayRow of plan.controlPanel.weeklyRoutine) {
      collectKeys(extraKeySet, dayRow.extraFields);
    }
    controlPanel = {
      ...plan.controlPanel,
      currentWeek: plan.controlPanel.currentWeek ?? plan.currentWeek,
      currentPhase: plan.controlPanel.currentPhase ?? plan.currentPhase,
      cycleStartDate: plan.controlPanel.cycleStartDate ?? plan.cycleStartDate,
      syncedAt: nowIso,
    };
  }
  const extraFieldKeys = Array.from(extraKeySet).sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );

  const summaryParts = [
    `${workoutTemplates.length} treinos`,
    `${activeExerciseCount} exercícios`,
    `${plan.mealTemplates.length} refeições`,
  ];
  if (extraFieldKeys.length > 0) {
    summaryParts.push(`Campos extras: ${extraFieldKeys.join(', ')}`);
  }

  return {
    exercises,
    workoutTemplates,
    removedWorkoutTemplateIds,
    dietGoals,
    mealTemplates,
    controlPanel,
    extraFieldKeys,
    summaryText: summaryParts.join(' · '),
  };
}

function getMondayWeekStartKey(dateKey: string): string {
  const [yStr, mStr, dStr] = dateKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateKey;
  }
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return toLocalDateKey(dt);
}

function isStrongerSet(candidate: SetLog, current: SetLog): boolean {
  const candLoad = candidate.loadKg ?? 0;
  const currLoad = current.loadKg ?? 0;
  if (candLoad !== currLoad) return candLoad > currLoad;
  const candReps = candidate.holdSec ?? candidate.reps ?? 0;
  const currReps = current.holdSec ?? current.reps ?? 0;
  return candReps > currReps;
}

export function buildSheetsPushPayload(
  data: ForgeBackupData,
  token: string,
  pushedAtIso: string = new Date().toISOString(),
): SheetsPushPayload {
  const sessionById = new Map(
    data.sessions
      .filter((s) => s.id !== undefined)
      .map((s) => [s.id!, s] as const),
  );
  const exerciseById = new Map(
    data.exercises
      .filter((e) => e.id !== undefined)
      .map((e) => [e.id!, e] as const),
  );

  const activeSetLogs = data.setLogs.filter((log) => !log.undoneAt);

  const workoutLogRows: Array<Record<string, string | number>> = activeSetLogs.map(
    (log) => {
      const session = sessionById.get(log.sessionId);
      const exercise = exerciseById.get(log.exerciseId);
      const dateKey = toLocalDateKey(new Date(log.completedAt));
      return {
        date: dateKey,
        completedAt: log.completedAt,
        sessionId: log.sessionId,
        sessionName: session?.name ?? `Treino #${log.sessionId}`,
        sessionStatus: session?.status ?? 'completed',
        exerciseName: exercise?.name ?? `Exercício #${log.exerciseId}`,
        setIndex: log.setIndex,
        loadKg: log.loadKg ?? 0,
        repsOrSec: log.holdSec ?? log.reps ?? 0,
      };
    },
  );

  const waterByDate = new Map(
    (data.waterLogs ?? []).map((w) => [w.date, w.amountMl] as const),
  );
  const dietLogRows: Array<Record<string, string | number>> = (
    data.mealLogs ?? []
  ).map((log) => ({
    date: log.date,
    consumedAt: log.consumedAt,
    mealName: log.name,
    scheduledTime: log.scheduledTime ?? '',
    kcal: log.kcal,
    proteinG: log.proteinG,
    carbsG: log.carbsG,
    fatG: log.fatG,
    dayWaterMl: waterByDate.get(log.date) ?? 0,
  }));

  // Strongest set per (completed session, exercise)
  const completedSessions = data.sessions.filter(
    (s) => s.status === 'completed' && s.id !== undefined,
  );
  const weeklyLoadSummary: SheetsPushPayload['weeklyLoadSummary'] = [];

  for (const session of completedSessions) {
    const sessionLogs = activeSetLogs.filter((l) => l.sessionId === session.id);
    const bestByExercise = new Map<number, SetLog>();
    for (const log of sessionLogs) {
      const current = bestByExercise.get(log.exerciseId);
      if (!current || isStrongerSet(log, current)) {
        bestByExercise.set(log.exerciseId, log);
      }
    }
    const dateKey = toLocalDateKey(
      new Date(session.finishedAt ?? session.startedAt),
    );
    for (const [exerciseId, best] of bestByExercise.entries()) {
      const exercise = exerciseById.get(exerciseId);
      weeklyLoadSummary.push({
        sessionName: session.name,
        exerciseName: exercise?.name ?? `Exercício #${exerciseId}`,
        dateKey,
        loadKg: best.loadKg ?? 0,
        repsOrSec: best.holdSec ?? best.reps ?? 0,
      });
    }
  }

  // Weekly adherence summary (Monday-start weeks)
  const workoutsByWeek = new Map<string, number>();
  for (const session of completedSessions) {
    const dateKey = toLocalDateKey(
      new Date(session.finishedAt ?? session.startedAt),
    );
    const weekStart = getMondayWeekStartKey(dateKey);
    workoutsByWeek.set(weekStart, (workoutsByWeek.get(weekStart) ?? 0) + 1);
  }

  const kcalByDay = new Map<string, number>();
  for (const meal of data.mealLogs ?? []) {
    kcalByDay.set(meal.date, (kcalByDay.get(meal.date) ?? 0) + meal.kcal);
  }

  const kcalTarget = data.dietGoals?.kcalTarget ?? 0;
  const dailyAdherenceByWeek = new Map<string, number[]>();
  if (kcalTarget > 0) {
    for (const [dateKey, dayKcal] of kcalByDay.entries()) {
      const weekStart = getMondayWeekStartKey(dateKey);
      const ratioPct = Math.round(
        Math.max(0, 1 - Math.abs(dayKcal - kcalTarget) / kcalTarget) * 100,
      );
      const list = dailyAdherenceByWeek.get(weekStart) ?? [];
      list.push(ratioPct);
      dailyAdherenceByWeek.set(weekStart, list);
    }
  }

  const allWeeks = new Set<string>([
    ...workoutsByWeek.keys(),
    ...dailyAdherenceByWeek.keys(),
  ]);
  const weeklyAdherenceSummary: SheetsPushPayload['weeklyAdherenceSummary'] =
    Array.from(allWeeks)
      .sort()
      .map((weekStartDate) => {
        const dayPcts = dailyAdherenceByWeek.get(weekStartDate);
        const dietAdherencePct =
          dayPcts && dayPcts.length > 0
            ? Math.round(
                dayPcts.reduce((acc, v) => acc + v, 0) / dayPcts.length,
              )
            : null;
        return {
          weekStartDate,
          completedWorkouts: workoutsByWeek.get(weekStartDate) ?? 0,
          dietAdherencePct,
        };
      });

  return {
    token,
    version: 1,
    pushedAt: pushedAtIso,
    data,
    workoutLogRows,
    dietLogRows,
    weeklyLoadSummary,
    weeklyAdherenceSummary,
  };
}
