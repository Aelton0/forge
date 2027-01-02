import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BottomSheet } from '../components/BottomSheet';
import {
  FatFillIcon,
  MiniFatIcon,
  MiniProteinIcon,
  MiniWheatIcon,
  ProteinFillIcon,
  WheatFillIcon,
} from '../components/ForgeIcons';
import { HeroProgressRing } from '../components/HeroProgressRing';
import { WaterLiquidCard } from '../components/WaterLiquidCard';
import {
  adjustWaterForDate,
  archiveMealTemplate,
  createMealTemplate,
  db,
  DEFAULT_DIET_GOALS,
  deleteMealLog,
  getOrCreateDietGoals,
  logQuickMeal,
  saveDietGoals,
  togglePlannedMealForDate,
  updateMealTemplate,
} from '../db/database';
import {
  buildDietWeekDays,
  computeDailyDietSummary,
  computeWaterProgress,
  estimateKcalFromMacros,
  partitionDayMeals,
  toLocalDateKey,
} from '../domain/dietLogic';
import { splitTitleSubtitle } from '../domain/format';
import type { MealLog, MealTemplate } from '../domain/types';

export type DietSubTab = 'today' | 'plan' | 'goals';

interface DietPageProps {
  subTab: DietSubTab;
  onSelectSubTab: (tab: DietSubTab) => void;
}

interface MealFormState {
  name: string;
  scheduledTime: string;
  kcal: string;
  carbsG: string;
  fatG: string;
  proteinG: string;
}

const EMPTY_MEAL_FORM: MealFormState = {
  name: '',
  scheduledTime: '',
  kcal: '',
  carbsG: '',
  fatG: '',
  proteinG: '',
};

function parseNonNegInt(raw: string): number {
  const n = Number(raw.replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

export function DietPage({ subTab, onSelectSubTab }: DietPageProps) {
  const todayKey = toLocalDateKey();
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const dietGoals = useLiveQuery(() => db.dietGoals.get('default'), [], undefined);
  const mealTemplates = useLiveQuery(
    () => db.mealTemplates.toArray(),
    [],
    [] as MealTemplate[]
  );
  const dayMealLogs = useLiveQuery(
    () => db.mealLogs.where('date').equals(selectedDateKey).toArray(),
    [selectedDateKey],
    [] as MealLog[]
  );
  const dayWaterLog = useLiveQuery(
    () => db.waterLogs.get(selectedDateKey),
    [selectedDateKey],
    undefined
  );

  useEffect(() => {
    void getOrCreateDietGoals();
  }, []);

  const effectiveGoals = dietGoals ?? {
    ...DEFAULT_DIET_GOALS,
    updatedAt: '',
  };

  const weekDays = useMemo(
    () => buildDietWeekDays(selectedDateKey),
    [selectedDateKey]
  );

  const summary = useMemo(
    () => computeDailyDietSummary(effectiveGoals, dayMealLogs),
    [effectiveGoals, dayMealLogs]
  );

  const water = useMemo(
    () =>
      computeWaterProgress(
        dayWaterLog?.amountMl ?? 0,
        effectiveGoals.waterTargetMl ?? DEFAULT_DIET_GOALS.waterTargetMl ?? 2500
      ),
    [dayWaterLog?.amountMl, effectiveGoals.waterTargetMl]
  );

  const { upcoming, consumed } = useMemo(
    () => partitionDayMeals(mealTemplates, dayMealLogs),
    [mealTemplates, dayMealLogs]
  );

  const activeTemplates = useMemo(
    () =>
      mealTemplates
        .filter((t) => !t.archived)
        .sort((a, b) => {
          if (a.order !== b.order) return a.order - b.order;
          return (a.scheduledTime ?? '99:99').localeCompare(
            b.scheduledTime ?? '99:99'
          );
        }),
    [mealTemplates]
  );

  const planTotals = useMemo(() => {
    return activeTemplates.reduce(
      (acc, tpl) => ({
        kcal: acc.kcal + tpl.kcal,
        carbsG: acc.carbsG + tpl.carbsG,
        fatG: acc.fatG + tpl.fatG,
        proteinG: acc.proteinG + tpl.proteinG,
      }),
      { kcal: 0, carbsG: 0, fatG: 0, proteinG: 0 }
    );
  }, [activeTemplates]);

  const [quickOpen, setQuickOpen] = useState(false);
  const [quickForm, setQuickForm] = useState<MealFormState>(EMPTY_MEAL_FORM);
  const [quickError, setQuickError] = useState<string | null>(null);

  const [planSheetOpen, setPlanSheetOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<MealTemplate | null>(
    null
  );
  const [planForm, setPlanForm] = useState<MealFormState>(EMPTY_MEAL_FORM);
  const [planError, setPlanError] = useState<string | null>(null);

  const [kcalInput, setKcalInput] = useState(String(DEFAULT_DIET_GOALS.kcalTarget));
  const [carbsInput, setCarbsInput] = useState(
    String(DEFAULT_DIET_GOALS.carbsTargetG)
  );
  const [fatInput, setFatInput] = useState(String(DEFAULT_DIET_GOALS.fatTargetG));
  const [proteinInput, setProteinInput] = useState(
    String(DEFAULT_DIET_GOALS.proteinTargetG)
  );
  const [waterInput, setWaterInput] = useState(
    String(DEFAULT_DIET_GOALS.waterTargetMl ?? 2500)
  );
  const [goalsSavedMsg, setGoalsSavedMsg] = useState(false);

  useEffect(() => {
    if (!dietGoals) return;
    setKcalInput(String(dietGoals.kcalTarget));
    setCarbsInput(String(dietGoals.carbsTargetG));
    setFatInput(String(dietGoals.fatTargetG));
    setProteinInput(String(dietGoals.proteinTargetG));
    setWaterInput(String(dietGoals.waterTargetMl ?? 2500));
  }, [dietGoals]);

  function openQuickModal() {
    setQuickForm(EMPTY_MEAL_FORM);
    setQuickError(null);
    setQuickOpen(true);
  }

  async function handleSaveQuickMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!quickForm.name.trim()) {
      setQuickError('Informe o nome da refeição.');
      return;
    }
    const carbsG = parseNonNegInt(quickForm.carbsG);
    const fatG = parseNonNegInt(quickForm.fatG);
    const proteinG = parseNonNegInt(quickForm.proteinG);
    const kcalRaw = quickForm.kcal.trim();
    const kcal = kcalRaw
      ? parseNonNegInt(kcalRaw)
      : estimateKcalFromMacros(carbsG, fatG, proteinG);

    await logQuickMeal({
      date: selectedDateKey,
      name: quickForm.name,
      kcal,
      carbsG,
      fatG,
      proteinG,
    });
    setQuickOpen(false);
  }

  function openCreatePlanModal() {
    setEditingTemplate(null);
    setPlanForm(EMPTY_MEAL_FORM);
    setPlanError(null);
    setPlanSheetOpen(true);
  }

  function openEditPlanModal(tpl: MealTemplate) {
    setEditingTemplate(tpl);
    setPlanForm({
      name: tpl.name,
      scheduledTime: tpl.scheduledTime ?? '',
      kcal: String(tpl.kcal),
      carbsG: String(tpl.carbsG),
      fatG: String(tpl.fatG),
      proteinG: String(tpl.proteinG),
    });
    setPlanError(null);
    setPlanSheetOpen(true);
  }

  async function handleSavePlanMeal(e: React.FormEvent) {
    e.preventDefault();
    if (!planForm.name.trim()) {
      setPlanError('Informe o nome da refeição.');
      return;
    }
    const carbsG = parseNonNegInt(planForm.carbsG);
    const fatG = parseNonNegInt(planForm.fatG);
    const proteinG = parseNonNegInt(planForm.proteinG);
    const kcalRaw = planForm.kcal.trim();
    const kcal = kcalRaw
      ? parseNonNegInt(kcalRaw)
      : estimateKcalFromMacros(carbsG, fatG, proteinG);

    if (editingTemplate?.id !== undefined) {
      await updateMealTemplate(editingTemplate.id, {
        name: planForm.name,
        scheduledTime: planForm.scheduledTime,
        kcal,
        carbsG,
        fatG,
        proteinG,
      });
    } else {
      await createMealTemplate({
        name: planForm.name,
        scheduledTime: planForm.scheduledTime,
        kcal,
        carbsG,
        fatG,
        proteinG,
      });
    }
    setPlanSheetOpen(false);
  }

  async function handleSaveGoals(e: React.FormEvent) {
    e.preventDefault();
    const kcalTarget = Math.max(1, parseNonNegInt(kcalInput));
    const carbsTargetG = parseNonNegInt(carbsInput);
    const fatTargetG = parseNonNegInt(fatInput);
    const proteinTargetG = parseNonNegInt(proteinInput);
    const waterTargetMl = Math.max(250, parseNonNegInt(waterInput));

    await saveDietGoals({
      kcalTarget,
      carbsTargetG,
      fatTargetG,
      proteinTargetG,
      waterTargetMl,
    });
    setGoalsSavedMsg(true);
    window.setTimeout(() => setGoalsSavedMsg(false), 2000);
  }

  const macroEstimatedKcal = estimateKcalFromMacros(
    parseNonNegInt(carbsInput),
    parseNonNegInt(fatInput),
    parseNonNegInt(proteinInput)
  );

  const ringAccentColor =
    summary.overKcal > 0
      ? '#F5B749'
      : summary.plannedKcal > 0 &&
          summary.consumedKcal / summary.plannedKcal >= 0.9
        ? '#9EE838'
        : '#FFFFFF';

  return (
    <div className="flex flex-col gap-4">
      {subTab === 'today' && (
        <>
          <section
            aria-label="Semana da dieta"
            className="grid grid-cols-7 gap-1 pt-0.5"
          >
            {weekDays.map((day) => {
              const active = day.isSelected;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(day.dateKey)}
                  data-gl-glass={active ? 'capsule' : undefined}
                  aria-pressed={active}
                  className={
                    active
                      ? 'day-capsule mx-auto flex h-[82px] w-[50px] flex-col items-center justify-center'
                      : 'mx-auto flex h-[82px] w-[50px] flex-col items-center justify-center'
                  }
                >
                  <span
                    className="text-[13.5px] leading-none"
                    style={{
                      color: active
                        ? 'var(--text-primary)'
                        : 'var(--text-subtle)',
                    }}
                  >
                    {day.weekdayShort}
                  </span>
                  <span
                    className={`num mt-[7px] text-[18px] leading-none ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                    style={{
                      color: active
                        ? 'var(--text-primary)'
                        : 'var(--text-subtle)',
                    }}
                  >
                    {day.dayNumber}
                  </span>
                  <span
                    className="mt-[7px] h-[5px] w-[5px] rounded-full"
                    style={{
                      backgroundColor: active ? '#ffffff' : 'transparent',
                    }}
                  />
                </button>
              );
            })}
          </section>

          <section className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1">
            <div className="text-center">
              <div className="num text-[18px] font-bold tracking-[-0.02em] text-white">
                {summary.plannedKcal}
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Planejado
              </div>
            </div>

            <HeroProgressRing
              completed={summary.consumedKcal}
              target={summary.plannedKcal}
              label="Kcal consumidas"
              showTarget={false}
              accentColor={ringAccentColor}
            />

            <div className="text-center">
              <div
                className="num text-[18px] font-bold tracking-[-0.02em]"
                style={{
                  color: summary.overKcal > 0 ? '#F5B749' : '#FFFFFF',
                }}
              >
                {summary.overKcal > 0
                  ? `+${summary.overKcal}`
                  : summary.remainingKcal}
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                {summary.overKcal > 0 ? 'Excedente' : 'Restante'}
              </div>
            </div>
          </section>

          <section
            aria-label="Macros do dia"
            className="grid grid-cols-3 gap-[10px]"
          >
            <div
              data-gl-glass="frosted"
              className="frosted-tile flex min-h-[148px] flex-col items-center justify-center px-2.5 py-4 text-center"
            >
              <WheatFillIcon className="mb-3 h-[26px] w-[26px]" />
              <div className="text-[15px] font-medium text-white">Carbos</div>
              <div
                className="my-2.5 h-[5px] w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--track-empty)' }}
              >
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${Math.round(summary.carbsRatio * 100)}%`,
                    backgroundColor: summary.carbsRatio >= 1 ? '#9EE838' : '#FFFFFF',
                  }}
                />
              </div>
              <div className="num text-[13px] text-[var(--text-secondary)]">
                {summary.carbsG}g / {summary.carbsTargetG}g
              </div>
            </div>

            <div
              data-gl-glass="frosted"
              className="frosted-tile flex min-h-[148px] flex-col items-center justify-center px-2.5 py-4 text-center"
            >
              <FatFillIcon className="mb-3 h-[26px] w-[26px]" />
              <div className="text-[15px] font-medium text-white">Gordura</div>
              <div
                className="my-2.5 h-[5px] w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--track-empty)' }}
              >
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${Math.round(summary.fatRatio * 100)}%`,
                    backgroundColor: summary.fatRatio >= 1 ? '#9EE838' : '#FFFFFF',
                  }}
                />
              </div>
              <div className="num text-[13px] text-[var(--text-secondary)]">
                {summary.fatG}g / {summary.fatTargetG}g
              </div>
            </div>

            <div
              data-gl-glass="frosted"
              className="frosted-tile flex min-h-[148px] flex-col items-center justify-center px-2.5 py-4 text-center"
            >
              <ProteinFillIcon className="mb-3 h-[26px] w-[26px]" />
              <div className="text-[15px] font-medium text-white">Proteína</div>
              <div
                className="my-2.5 h-[5px] w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--track-empty)' }}
              >
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${Math.round(summary.proteinRatio * 100)}%`,
                    backgroundColor: summary.proteinRatio >= 1 ? '#9EE838' : '#FFFFFF',
                  }}
                />
              </div>
              <div className="num text-[13px] text-[var(--text-secondary)]">
                {summary.proteinG}g / {summary.proteinTargetG}g
              </div>
            </div>
          </section>

          <section aria-label="Controle de água">
            <WaterLiquidCard
              amountMl={water.amountMl}
              targetMl={water.targetMl}
              ratio={water.ratio}
              onAdjust={(deltaMl) => void adjustWaterForDate(selectedDateKey, deltaMl)}
            />
          </section>

          <button
            type="button"
            data-gl-glass="pill"
            onClick={openQuickModal}
            className="liquid-pill flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-[14px] font-semibold tracking-[-0.01em] text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              className="h-4 w-4"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>Registrar Refeição</span>
          </button>

          <section className="mt-1 flex flex-col gap-3">
            <h2 className="text-[19px] leading-[1.2] font-bold tracking-[-0.02em] text-white">
              Próximas
            </h2>

            {activeTemplates.length === 0 ? (
              <div
                data-gl-glass="card"
                className="frosted-card flex flex-col items-start gap-3 p-4"
              >
                <p className="m-0 text-sm text-[var(--text-secondary)]">
                  Monte seu plano diário de refeições para marcar com 1 toque.
                </p>
                <button
                  type="button"
                  data-gl-glass="pill"
                  onClick={() => onSelectSubTab('plan')}
                  className="liquid-pill min-h-[42px] px-4 text-xs font-semibold text-white"
                >
                  Configurar Plano
                </button>
              </div>
            ) : upcoming.length === 0 ? (
              <div
                data-gl-glass="card"
                className="frosted-card p-4 text-sm text-[var(--text-muted)]"
              >
                Todas as refeições do plano foram registradas neste dia.
              </div>
            ) : (
              upcoming.map((tpl, idx) => {
                const badgeText = tpl.scheduledTime
                  ? tpl.scheduledTime
                  : tpl.name.trim().charAt(0).toUpperCase();
                const parts = splitTitleSubtitle(tpl.name);
                const isNext = idx === 0;
                return (
                  <article
                    key={tpl.id}
                    data-gl-glass="card"
                    className="frosted-card flex items-center gap-3.5 px-4 py-3.5"
                  >
                    <div className="num flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-white/[0.07] text-[12px] font-bold text-white/90">
                      {badgeText}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="num text-[11px] font-medium text-[var(--text-muted)]">
                          {tpl.kcal} kcal
                        </span>
                        {isNext && (
                          <span className="rounded-full bg-[#9EE838]/15 px-2 py-0.5 text-[10px] font-bold tracking-[0.06em] text-[#9EE838]">
                            PRÓXIMA
                          </span>
                        )}
                      </div>
                      <h3 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white">
                        {parts.title}
                      </h3>
                      {parts.subtitle && (
                        <p className="truncate text-[12px] text-[var(--text-muted)]">
                          {parts.subtitle}
                        </p>
                      )}
                      <div className="num mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <MiniWheatIcon />
                          {tpl.carbsG}g
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MiniFatIcon />
                          {tpl.fatG}g
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MiniProteinIcon />
                          {tpl.proteinG}g
                        </span>
                      </div>
                      {tpl.extraFields && Object.keys(tpl.extraFields).length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {Object.entries(tpl.extraFields).map(([key, val]) => (
                            <span
                              key={key}
                              className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                            >
                              <strong className="text-white">{key}:</strong> {val}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      data-gl-glass="circle"
                      onClick={() =>
                        void togglePlannedMealForDate(tpl, selectedDateKey)
                      }
                      aria-label={`Marcar ${tpl.name} como consumida`}
                      className="liquid-circle flex h-[46px] w-[46px] shrink-0 items-center justify-center text-white"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-[18px] w-[18px]"
                      >
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    </button>
                  </article>
                );
              })
            )}
          </section>

          <section className="mt-1 flex flex-col gap-3">
            <h2 className="text-[19px] leading-[1.2] font-bold tracking-[-0.02em] text-white">
              {selectedDateKey === todayKey
                ? 'Consumidas hoje'
                : 'Consumidas no dia'}
            </h2>

            {consumed.length === 0 ? (
              <div
                data-gl-glass="card"
                className="frosted-card p-4 text-sm text-[var(--text-muted)]"
              >
                Nenhuma refeição registrada neste dia ainda.
              </div>
            ) : (
              consumed.map((log) => {
                const parts = splitTitleSubtitle(log.name);
                return (
                  <article
                    key={log.id}
                    data-gl-glass="card"
                    className="frosted-card flex items-center gap-3.5 px-4 py-3.5 opacity-80"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#9EE838]/15 text-[#9EE838]">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-5 w-5"
                      >
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="num text-[11px] font-medium text-[var(--text-muted)]">
                        {log.scheduledTime ? `${log.scheduledTime} · ` : ''}
                        {log.kcal} kcal
                        {log.templateId === undefined ? ' · Avulsa' : ''}
                      </div>
                      <h3 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-white">
                        {parts.title}
                      </h3>
                      {parts.subtitle && (
                        <p className="truncate text-[12px] text-[var(--text-muted)]">
                          {parts.subtitle}
                        </p>
                      )}
                      <div className="num mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <MiniWheatIcon />
                          {log.carbsG}g
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MiniFatIcon />
                          {log.fatG}g
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MiniProteinIcon />
                          {log.proteinG}g
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-gl-glass="circle"
                      onClick={() => {
                        if (log.id !== undefined) {
                          void deleteMealLog(log.id);
                        }
                      }}
                      aria-label={`Remover registro ${log.name}`}
                      className="liquid-circle flex h-[46px] w-[46px] shrink-0 items-center justify-center text-white/80 hover:text-white"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        className="h-4 w-4"
                      >
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </article>
                );
              })
            )}
          </section>
        </>
      )}

      {subTab === 'plan' && (
        <section className="flex flex-col gap-3.5">
          <div
            data-gl-glass="card"
            className="frosted-card flex flex-col gap-2 p-4"
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-medium text-[var(--text-muted)]">
                Total do plano diário
              </span>
              <span className="num text-[18px] font-bold text-white">
                {planTotals.kcal} / {effectiveGoals.kcalTarget} kcal
              </span>
            </div>
            <div className="num flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <MiniWheatIcon /> {planTotals.carbsG}g C
              </span>
              <span className="inline-flex items-center gap-1">
                <MiniFatIcon /> {planTotals.fatG}g G
              </span>
              <span className="inline-flex items-center gap-1">
                <MiniProteinIcon /> {planTotals.proteinG}g P
              </span>
            </div>
          </div>

          <button
            type="button"
            data-gl-glass="pill"
            onClick={openCreatePlanModal}
            className="liquid-pill flex min-h-[50px] w-full items-center justify-center gap-2 px-5 text-[14px] font-semibold text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              className="h-4 w-4"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>Nova Refeição no Plano</span>
          </button>

          {activeTemplates.length === 0 ? (
            <div
              data-gl-glass="card"
              className="frosted-card p-4 text-sm text-[var(--text-muted)]"
            >
              Nenhuma refeição cadastrada no plano ainda.
            </div>
          ) : (
            activeTemplates.map((tpl) => {
              const badgeText = tpl.scheduledTime
                ? tpl.scheduledTime
                : tpl.name.trim().charAt(0).toUpperCase();
              const parts = splitTitleSubtitle(tpl.name);
              return (
                <button
                  key={tpl.id}
                  type="button"
                  data-gl-glass="card"
                  onClick={() => openEditPlanModal(tpl)}
                  className="frosted-card flex w-full items-center gap-3.5 px-4 py-3.5 text-left"
                >
                  <div className="num flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-white/[0.07] text-[12px] font-bold text-white/90">
                    {badgeText}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="num text-[11px] font-medium text-[var(--text-muted)]">
                      {tpl.kcal} kcal
                    </div>
                    <h3 className="truncate text-[15px] font-semibold text-white">
                      {parts.title}
                    </h3>
                    {parts.subtitle && (
                      <p className="truncate text-[12px] text-[var(--text-muted)]">
                        {parts.subtitle}
                      </p>
                    )}
                    <div className="num mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <MiniWheatIcon /> {tpl.carbsG}g
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MiniFatIcon /> {tpl.fatG}g
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MiniProteinIcon /> {tpl.proteinG}g
                      </span>
                    </div>
                    {tpl.extraFields && Object.keys(tpl.extraFields).length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {Object.entries(tpl.extraFields).map(([key, val]) => (
                          <span
                            key={key}
                            className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                          >
                            <strong className="text-white">{key}:</strong> {val}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-white/40"
                  >
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              );
            })
          )}
        </section>
      )}

      {subTab === 'goals' && (
        <form
          onSubmit={(e) => void handleSaveGoals(e)}
          className="flex flex-col gap-3.5"
        >
          <div
            data-gl-glass="card"
            className="frosted-card flex flex-col gap-3.5 p-4"
          >
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="diet-goal-kcal"
                className="text-xs font-semibold text-[var(--text-muted)]"
              >
                Meta diária de calorias (kcal)
              </label>
              <input
                id="diet-goal-kcal"
                type="number"
                inputMode="numeric"
                min={1}
                value={kcalInput}
                onChange={(e) => setKcalInput(e.target.value)}
                className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3.5 text-sm font-semibold text-white outline-none focus:border-white/40"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="diet-goal-carbs"
                  className="text-xs font-semibold text-[var(--text-muted)]"
                >
                  Carbos (g)
                </label>
                <input
                  id="diet-goal-carbs"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={carbsInput}
                  onChange={(e) => setCarbsInput(e.target.value)}
                  className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm font-semibold text-white outline-none focus:border-white/40"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="diet-goal-fat"
                  className="text-xs font-semibold text-[var(--text-muted)]"
                >
                  Gordura (g)
                </label>
                <input
                  id="diet-goal-fat"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={fatInput}
                  onChange={(e) => setFatInput(e.target.value)}
                  className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm font-semibold text-white outline-none focus:border-white/40"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="diet-goal-protein"
                  className="text-xs font-semibold text-[var(--text-muted)]"
                >
                  Proteína (g)
                </label>
                <input
                  id="diet-goal-protein"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={proteinInput}
                  onChange={(e) => setProteinInput(e.target.value)}
                  className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm font-semibold text-white outline-none focus:border-white/40"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 text-xs text-[var(--text-muted)]">
              <span className="num">
                Estimativa pelos macros: {macroEstimatedKcal} kcal
              </span>
              <button
                type="button"
                onClick={() => setKcalInput(String(macroEstimatedKcal))}
                className="font-semibold text-white/85 underline-offset-2 hover:underline"
              >
                Usar estimativa
              </button>
            </div>

            <div className="flex flex-col gap-1.5 border-t border-white/10 pt-3">
              <label
                htmlFor="diet-goal-water"
                className="text-xs font-semibold text-[var(--text-muted)]"
              >
                Meta diária de água (ml)
              </label>
              <input
                id="diet-goal-water"
                type="number"
                inputMode="numeric"
                min={250}
                step={250}
                value={waterInput}
                onChange={(e) => setWaterInput(e.target.value)}
                className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3.5 text-sm font-semibold text-white outline-none focus:border-white/40"
              />
            </div>
          </div>

          <button
            type="submit"
            data-gl-glass="pill"
            className="liquid-pill min-h-[50px] w-full px-5 text-[14px] font-semibold text-white"
          >
            {goalsSavedMsg ? 'Metas salvas' : 'Salvar metas'}
          </button>
        </form>
      )}

      <BottomSheet
        open={quickOpen}
        title="Registrar refeição"
        onClose={() => setQuickOpen(false)}
      >
        <MealFormFields
          form={quickForm}
          setForm={setQuickForm}
          error={quickError}
          includeTime={false}
          submitLabel="Registrar agora"
          onSubmit={handleSaveQuickMeal}
        />
      </BottomSheet>

      <BottomSheet
        open={planSheetOpen}
        title={
          editingTemplate ? 'Editar refeição do plano' : 'Nova refeição no plano'
        }
        onClose={() => setPlanSheetOpen(false)}
      >
        <MealFormFields
          form={planForm}
          setForm={setPlanForm}
          error={planError}
          includeTime
          submitLabel={editingTemplate ? 'Salvar alterações' : 'Salvar no plano'}
          onSubmit={handleSavePlanMeal}
          onDelete={
            editingTemplate?.id !== undefined
              ? () => {
                  if (editingTemplate.id !== undefined) {
                    void archiveMealTemplate(editingTemplate.id);
                  }
                  setPlanSheetOpen(false);
                }
              : undefined
          }
        />
      </BottomSheet>
    </div>
  );
}

interface MealFormFieldsProps {
  form: MealFormState;
  setForm: React.Dispatch<React.SetStateAction<MealFormState>>;
  error: string | null;
  includeTime: boolean;
  submitLabel: string;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onDelete?: () => void;
}

function MealFormFields({
  form,
  setForm,
  error,
  includeTime,
  submitLabel,
  onSubmit,
  onDelete,
}: MealFormFieldsProps) {
  const estimated = estimateKcalFromMacros(
    parseNonNegInt(form.carbsG),
    parseNonNegInt(form.fatG),
    parseNonNegInt(form.proteinG)
  );

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      className="flex flex-col gap-3.5"
    >
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-[var(--text-muted)]">
          Nome da refeição
        </label>
        <input
          type="text"
          placeholder="Ex.: Frango com Arroz"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          className="min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3.5 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40"
        />
      </div>

      <div className={includeTime ? 'grid grid-cols-2 gap-2.5' : 'flex flex-col'}>
        {includeTime && (
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-[var(--text-muted)]">
              Horário (opcional)
            </label>
            <input
              type="text"
              placeholder="12:30"
              value={form.scheduledTime}
              onChange={(e) =>
                setForm((f) => ({ ...f, scheduledTime: e.target.value }))
              }
              className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3.5 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40"
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-[var(--text-muted)]">
              Calorias (kcal)
            </label>
            {estimated > 0 && (
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({ ...f, kcal: String(estimated) }))
                }
                className="num text-[11px] font-semibold text-white/75 hover:text-white"
              >
                Usar {estimated}
              </button>
            )}
          </div>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder={estimated > 0 ? String(estimated) : '530'}
            value={form.kcal}
            onChange={(e) => setForm((f) => ({ ...f, kcal: e.target.value }))}
            className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3.5 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-[var(--text-muted)]">
            Carbos (g)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="64"
            value={form.carbsG}
            onChange={(e) => setForm((f) => ({ ...f, carbsG: e.target.value }))}
            className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-[var(--text-muted)]">
            Gordura (g)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="12"
            value={form.fatG}
            onChange={(e) => setForm((f) => ({ ...f, fatG: e.target.value }))}
            className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-[var(--text-muted)]">
            Proteína (g)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="44"
            value={form.proteinG}
            onChange={(e) =>
              setForm((f) => ({ ...f, proteinG: e.target.value }))
            }
            className="num min-h-[46px] rounded-xl border border-white/15 bg-white/[0.06] px-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-white/40"
          />
        </div>
      </div>

      {error && (
        <p className="m-0 text-xs font-medium text-[var(--danger)]">{error}</p>
      )}

      <button
        type="submit"
        className="mt-1 min-h-[50px] w-full rounded-full border border-white/35 bg-white/15 px-5 text-sm font-semibold text-white"
      >
        {submitLabel}
      </button>

      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="min-h-[46px] w-full rounded-full border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-5 text-sm font-semibold text-[var(--danger)]"
        >
          Remover do plano
        </button>
      )}
    </form>
  );
}
