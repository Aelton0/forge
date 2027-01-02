import type {
  EquipmentType,
  MuscleGroup,
  TrainingTechnique,
} from './exerciseMeta';

export type { EquipmentType, MuscleGroup, TrainingTechnique };

export type ThemeMode = 'system' | 'dark' | 'light';

export type Modality = 'strength' | 'calisthenics' | 'running';

export interface Exercise {
  id?: number;
  name: string;
  modality: Modality;
  defaultLoadStepKg: number;
  defaultRestSec: number;
  muscleGroup?: MuscleGroup;
  secondaryMuscles?: MuscleGroup[];
  equipment?: EquipmentType;
  defaultTechnique?: TrainingTechnique;
  defaultRepRange?: string;
  defaultRir?: string;
  tempo?: string;
  executionNotes?: string;
  extraFields?: Record<string, string>;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutItem {
  exerciseId: number;
  targetSets: number;
  targetReps?: number;
  restSec?: number;
  technique?: TrainingTechnique;
  targetRepRange?: string;
  targetRir?: string;
  notes?: string;
  extraFields?: Record<string, string>;
}

export interface WorkoutTemplate {
  id?: number;
  name: string;
  modality: Modality;
  items: WorkoutItem[];
  extraFields?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface Session {
  id?: number;
  templateId?: number;
  name: string;
  modality: Modality;
  status: 'in_progress' | 'completed';
  startedAt: string;
  finishedAt?: string;
  activeExerciseIndex: number;
  draftLoadKg?: number;
  draftReps?: number;
  restEndsAt?: number;
  restDurationSec?: number;
}

export interface SetLog {
  id?: number;
  sessionId: number;
  exerciseId: number;
  setIndex: number;
  modality: 'strength' | 'calisthenics';
  loadKg?: number;
  reps?: number;
  holdSec?: number;
  progression?: string;
  completedAt: string;
  undoneAt?: string;
}

export interface ControlPanelMetricItem {
  label: string;
  value: string;
}

export interface ControlPanelSection {
  title: string;
  items: ControlPanelMetricItem[];
}

export interface ControlPanelRoutineDay {
  day: string;
  workout: string;
  suggestedTime?: string;
  preWorkoutMeal?: string;
  notes?: string;
  extraFields?: Record<string, string>;
}

export interface ControlPanelCriterion {
  label: string;
  description: string;
}

export interface ControlPanelSnapshot {
  title?: string;
  subtitle?: string;
  currentWeek?: number;
  currentPhase?: string;
  cycleStartDate?: string;
  sections: ControlPanelSection[];
  weeklyRoutine: ControlPanelRoutineDay[];
  criteria: ControlPanelCriterion[];
  syncedAt: string;
}

export interface AppMeta {
  id: 'default';
  theme: ThemeMode;
  wakeLockEnabled: boolean;
  lastBackupAt?: string;
  sessionsSinceLastBackup: number;
  storagePersisted?: boolean;
  sheetsWebAppUrl?: string;
  sheetsSyncToken?: string;
  sheetsAutoSyncEnabled?: boolean;
  sheetsLastPushAt?: string;
  sheetsLastPullAt?: string;
  sheetsSyncDirty?: boolean;
  sheetsLastError?: string;
  sheetsLastPullSummary?: string;
  controlPanel?: ControlPanelSnapshot;
}

// Tabelas reservadas para v2+ (sem alterar tabelas da v1)
export interface RunLog {
  id?: number;
  sessionId: number;
  distanceKm: number;
  durationSec: number;
  paceSecPerKm: number;
  completedAt: string;
}

export interface DietGoals {
  id: 'default';
  kcalTarget: number;
  carbsTargetG: number;
  fatTargetG: number;
  proteinTargetG: number;
  waterTargetMl?: number;
  extraFields?: Record<string, string>;
  updatedAt: string;
}

export interface WaterLog {
  date: string;
  amountMl: number;
  updatedAt: string;
}

export interface MealTemplate {
  id?: number;
  name: string;
  scheduledTime?: string;
  kcal: number;
  carbsG: number;
  fatG: number;
  proteinG: number;
  order: number;
  extraFields?: Record<string, string>;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MealLog {
  id?: number;
  date: string;
  templateId?: number;
  name: string;
  scheduledTime?: string;
  kcal: number;
  carbsG: number;
  fatG: number;
  proteinG: number;
  consumedAt: string;
}
