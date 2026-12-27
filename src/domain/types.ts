export type WorkoutId = 'lower-a' | 'upper' | 'lower-b' | 'push' | 'pull';

export type Phase = 'adaptacao' | 'principal' | 'deload' | 'reavaliacao';

export type ExerciseUnit = 'reps' | 'reps_per_side' | 'seconds';

export type MuscleGroup =
  | 'Quadríceps'
  | 'Posteriores'
  | 'Glúteos'
  | 'Panturrilhas'
  | 'Core'
  | 'Costas'
  | 'Peitoral'
  | 'Ombros'
  | 'Bíceps'
  | 'Tríceps';

export interface ExerciseSpec {
  id: string;
  workoutId: WorkoutId;
  order: number;
  name: string;
  muscleGroup: MuscleGroup;
  setsAdaptacao: number;
  setsPrincipal: number;
  repMin: number;
  repMax: number;
  unit: ExerciseUnit;
  restSeconds: number;
  restLabel: string;
  rirTarget: string;
  isCalisthenics: boolean;
  supersetGroup?: 'A';
  cues: string;
}

export interface WorkoutTemplate {
  id: WorkoutId;
  name: string;
  shortName: string;
  suggestedDayLabel: string;
  suggestedDayIndex: number; // 0 = Sunday .. 6 = Saturday
  focus: string;
  durationLabel: string;
  warmupTitle: string;
  warmupSteps: string[];
  warmupHipFocus: boolean;
  exercises: ExerciseSpec[];
}

export interface SetLog {
  setIndex: number;
  weightKg: number | null;
  repsOrSec: number | null;
  completed: boolean;
}

export interface ExerciseLog {
  exerciseId: string;
  sets: SetLog[];
}

export interface WorkoutSession {
  id?: number;
  workoutId: WorkoutId;
  weekNumber: number;
  phase: Phase;
  startedAt: string;
  finishedAt: string;
  durationSeconds: number;
  warmupCompleted: boolean;
  exercises: ExerciseLog[];
  notes?: string;
}

export interface WeeklyCheckIn {
  weekNumber: number; // 1..16
  weights: [number | null, number | null, number | null, number | null];
  waistCm: number | null;
  dietAdherencePct: number | null;
  workoutsDone: number | null;
  cardioDone: number | null;
  sleepHours: number | null;
  recoveryScore: number | null; // 1..10
  hipPainScore: number | null; // 0..10
  updatedAt: string;
}

export interface AppSettings {
  id: 'default';
  cycleStartDate: string; // YYYY-MM-DD (default: 2026-12-28)
  manualWeekOverride: number | null;
  baseWeightKg: number;
  heightCm: number;
  age: number;
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
  targetWaterL: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}

export type ProgressionStatus =
  | 'first_time'
  | 'increase_weight'
  | 'advance_calisthenics'
  | 'advance_isometric'
  | 'maintain';

export interface ProgressionAdvice {
  status: ProgressionStatus;
  badgeText: string;
  detailText: string;
  suggestedWeightKg: number | null;
  lastBestWeightKg: number | null;
  lastBestReps: number | null;
}

export type SignalSeverity = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export interface WeeklySignal {
  severity: SignalSeverity;
  title: string;
  message: string;
}

export interface MuscleGroupVolume {
  muscleGroup: MuscleGroup;
  completedSets: number;
  targetMin: number;
  targetMax: number;
}

export interface DaySchedule {
  dayIndex: number; // 0 = Sunday .. 6 = Saturday
  dayName: string;
  activity: string;
  suggestedWorkoutId: WorkoutId | null;
  isFixed: boolean;
  workoutWindow: string;
  preWorkoutTime: string;
  notes: string;
}
