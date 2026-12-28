import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  createWorkoutTemplate,
  db,
  deleteWorkoutTemplate,
  updateWorkoutTemplate,
} from '../db/database';
import type { Exercise, Session, WorkoutItem, WorkoutTemplate } from '../domain/types';

interface WorkoutsPageProps {
  onGoToExercises: () => void;
  activeSession?: Session;
  onStartWorkout: (tpl: WorkoutTemplate) => void;
  onResumeSession: () => void;
}

export function WorkoutsPage({
  onGoToExercises,
  activeSession,
  onStartWorkout,
  onResumeSession,
}: WorkoutsPageProps) {
  const templates = useLiveQuery(
    () => db.workoutTemplates.toArray(),
    [],
    [] as WorkoutTemplate[]
  );
  const exercises = useLiveQuery(
    () => db.exercises.filter((e) => !e.archived).toArray(),
    [],
    [] as Exercise[]
  );

  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [items, setItems] = useState<WorkoutItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const exerciseMap = new Map(exercises.map((e) => [e.id!, e]));

  function openNew() {
    setEditingId(null);
    setName('');
    setItems([]);
    setErrorMsg(null);
    setIsEditing(true);
  }

  function openEdit(tpl: WorkoutTemplate) {
    setEditingId(tpl.id ?? null);
    setName(tpl.name);
    setItems(tpl.items.map((item) => ({ ...item })));
    setErrorMsg(null);
    setIsEditing(true);
  }

  function addExerciseToWorkout(exerciseId: number) {
    setItems((prev) => [...prev, { exerciseId, targetSets: 3 }]);
  }

  function updateItemSets(index: number, delta: number) {
    setItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { ...item, targetSets: Math.max(1, Math.min(20, item.targetSets + delta)) }
          : item
      )
    );
  }

  function moveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [removed] = next.splice(index, 1);
      next.splice(target, 0, removed);
      return next;
    });
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Informe o nome do treino.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Adicione pelo menos um exercício ao treino.');
      return;
    }

    if (editingId !== null) {
      await updateWorkoutTemplate(editingId, { name: trimmed, items });
    } else {
      await createWorkoutTemplate({ name: trimmed, items });
    }
    setIsEditing(false);
    setEditingId(null);
  }

  if (isEditing) {
    return (
      <form
        onSubmit={handleSave}
        className="flex flex-col gap-4 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--surface-card)',
          borderColor: 'var(--outline-var)',
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {editingId !== null ? 'Editar treino' : 'Novo treino'}
          </h2>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="min-h-[48px] rounded-xl px-3 text-sm font-semibold"
            style={{ color: 'var(--on-surface-var)' }}
          >
            Cancelar
          </button>
        </div>

        <label className="flex flex-col gap-1.5 text-sm">
          <span style={{ color: 'var(--on-surface-var)' }}>Nome do treino</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Treino A · Força"
            className="min-h-[48px] rounded-xl border px-3 text-base outline-none"
            style={{
              backgroundColor: 'var(--surface-low)',
              borderColor: 'var(--outline)',
              color: 'var(--on-surface)',
            }}
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">
            Exercícios no treino (<span className="num">{items.length}</span>)
          </span>
          {items.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--on-surface-var)' }}>
              Toque em um exercício abaixo para incluir no treino.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {items.map((item, idx) => {
                const ex = exerciseMap.get(item.exerciseId);
                return (
                  <div
                    key={`${item.exerciseId}-${idx}`}
                    className="flex flex-col gap-2 rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--surface-low)',
                      borderColor: 'var(--outline-var)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">
                        <span className="num">{String(idx + 1).padStart(2, '0')}</span> ·{' '}
                        {ex?.name ?? 'Exercício'}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="min-h-[48px] rounded-lg px-2.5 text-xs font-semibold"
                        style={{ color: 'var(--error)' }}
                      >
                        Remover
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateItemSets(idx, -1)}
                          aria-label="Diminuir séries"
                          className="num min-h-[48px] min-w-[48px] rounded-xl border text-base font-semibold"
                          style={{ borderColor: 'var(--outline)' }}
                        >
                          −
                        </button>
                        <span className="text-sm">
                          <span className="num font-semibold">{item.targetSets}</span> séries
                        </span>
                        <button
                          type="button"
                          onClick={() => updateItemSets(idx, 1)}
                          aria-label="Aumentar séries"
                          className="num min-h-[48px] min-w-[48px] rounded-xl border text-base font-semibold"
                          style={{ borderColor: 'var(--outline)' }}
                        >
                          +
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Subir exercício"
                          className="min-h-[48px] min-w-[48px] rounded-xl border text-sm font-semibold disabled:opacity-40"
                          style={{ borderColor: 'var(--outline)' }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === items.length - 1}
                          aria-label="Descer exercício"
                          className="min-h-[48px] min-w-[48px] rounded-xl border text-sm font-semibold disabled:opacity-40"
                          style={{ borderColor: 'var(--outline)' }}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Adicionar exercício</span>
          <div className="flex flex-wrap gap-2">
            {exercises.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => ex.id !== undefined && addExerciseToWorkout(ex.id)}
                className="min-h-[48px] rounded-xl border px-3 text-sm font-semibold"
                style={{
                  borderColor: 'var(--outline)',
                  backgroundColor: 'var(--surface-low)',
                  color: 'var(--on-surface)',
                }}
              >
                + {ex.name}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <p className="text-sm font-medium" style={{ color: 'var(--error)' }}>
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          className="min-h-[56px] w-full rounded-[14px] px-4 text-[15px] font-semibold"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--on-primary)',
          }}
        >
          Salvar treino
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Treinos</h2>
        <span className="num text-xs" style={{ color: 'var(--on-surface-var)' }}>
          {templates.length}
        </span>
      </div>

      {templates.length === 0 ? (
        <div
          className="flex flex-col gap-3 rounded-2xl border p-4 text-sm"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--outline-var)',
            color: 'var(--on-surface-var)',
          }}
        >
          <p>
            Nenhum treino montado ainda.{' '}
            {exercises.length === 0
              ? 'Cadastre seus exercícios primeiro para montar o treino.'
              : 'Crie seu primeiro treino abaixo.'}
          </p>
          {exercises.length === 0 && (
            <button
              type="button"
              onClick={onGoToExercises}
              className="min-h-[48px] rounded-xl border px-4 text-sm font-semibold"
              style={{ borderColor: 'var(--outline)', color: 'var(--on-surface)' }}
            >
              Ir para Exercícios
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {activeSession && (
            <section
              className="flex items-center justify-between gap-3 rounded-2xl border p-4"
              style={{
                backgroundColor: 'var(--tertiary-container)',
                borderColor: 'var(--tertiary)',
                color: 'var(--on-tertiary-container)',
              }}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wide">
                  Treino em andamento
                </div>
                <div className="truncate text-base font-semibold">
                  {activeSession.name}
                </div>
              </div>
              <button
                type="button"
                onClick={onResumeSession}
                className="min-h-[48px] shrink-0 rounded-xl border px-4 text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--outline)',
                  color: 'var(--on-surface)',
                }}
              >
                Retomar
              </button>
            </section>
          )}

          {templates.map((tpl) => {
            const totalSets = tpl.items.reduce((acc, item) => acc + item.targetSets, 0);
            return (
              <article
                key={tpl.id}
                className="flex flex-col gap-3 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--surface-card)',
                  borderColor: 'var(--outline-var)',
                }}
              >
                <div>
                  <h3 className="text-base font-semibold">{tpl.name}</h3>
                  <p className="mt-1 text-xs" style={{ color: 'var(--on-surface-var)' }}>
                    <span className="num">{tpl.items.length}</span>{' '}
                    {tpl.items.length === 1 ? 'exercício' : 'exercícios'} ·{' '}
                    <span className="num">{totalSets}</span>{' '}
                    {totalSets === 1 ? 'série total' : 'séries totais'}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2">
                  {confirmDeleteId === tpl.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[48px] rounded-xl px-3 text-sm font-semibold"
                        style={{ color: 'var(--on-surface-var)' }}
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (tpl.id !== undefined) await deleteWorkoutTemplate(tpl.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[48px] rounded-xl border px-3 text-sm font-semibold"
                        style={{ borderColor: 'var(--error)', color: 'var(--error)' }}
                      >
                        Confirmar excluir
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(tpl.id ?? null)}
                        className="min-h-[48px] rounded-xl px-3 text-sm font-semibold"
                        style={{ color: 'var(--on-surface-var)' }}
                      >
                        Excluir
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(tpl)}
                        className="min-h-[48px] rounded-xl border px-4 text-sm font-semibold"
                        style={{ borderColor: 'var(--outline)', color: 'var(--on-surface)' }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(activeSession)}
                        onClick={() => onStartWorkout(tpl)}
                        className="min-h-[48px] rounded-xl border px-4 text-sm font-semibold disabled:opacity-50"
                        style={{
                          backgroundColor: 'var(--primary-container)',
                          borderColor: 'var(--primary)',
                          color: 'var(--on-primary-container)',
                        }}
                      >
                        Iniciar
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {exercises.length > 0 && (
        <button
          type="button"
          onClick={openNew}
          className="min-h-[56px] w-full rounded-[14px] px-4 text-[15px] font-semibold"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--on-primary)',
          }}
        >
          + Novo treino
        </button>
      )}
    </div>
  );
}
