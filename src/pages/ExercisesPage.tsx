import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  archiveExercise,
  createExercise,
  db,
  updateExercise,
} from '../db/database';
import {
  formatDecimalPtBr,
  formatDurationMmSs,
  parseDecimalPtBr,
} from '../domain/format';
import type { Exercise } from '../domain/types';

const LOAD_STEP_PRESETS = [1, 1.25, 2, 2.5, 5];
const REST_PRESETS = [60, 90, 120, 180];

interface ExercisesPageProps {
  onOpenHistory: (exerciseId: number) => void;
}

export function ExercisesPage({ onOpenHistory }: ExercisesPageProps) {
  const exercises = useLiveQuery(
    () => db.exercises.filter((e) => !e.archived).toArray(),
    [],
    [] as Exercise[]
  );

  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [stepInput, setStepInput] = useState('2,5');
  const [restSec, setRestSec] = useState(90);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<number | null>(null);

  function openNew() {
    setEditingId(null);
    setName('');
    setStepInput('2,5');
    setRestSec(90);
    setErrorMsg(null);
    setIsEditing(true);
  }

  function openEdit(ex: Exercise) {
    setEditingId(ex.id ?? null);
    setName(ex.name);
    setStepInput(formatDecimalPtBr(ex.defaultLoadStepKg));
    setRestSec(ex.defaultRestSec);
    setErrorMsg(null);
    setIsEditing(true);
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

    if (editingId !== null) {
      await updateExercise(editingId, {
        name: trimmed,
        defaultLoadStepKg: parsedStep,
        defaultRestSec: restSec,
      });
    } else {
      await createExercise({
        name: trimmed,
        defaultLoadStepKg: parsedStep,
        defaultRestSec: restSec,
      });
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
            {editingId !== null ? 'Editar exercício' : 'Novo exercício'}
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
          <span style={{ color: 'var(--on-surface-var)' }}>Nome do exercício</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Agachamento Livre"
            className="min-h-[48px] rounded-xl border px-3 text-base outline-none"
            style={{
              backgroundColor: 'var(--surface-low)',
              borderColor: 'var(--outline)',
              color: 'var(--on-surface)',
            }}
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-sm" style={{ color: 'var(--on-surface-var)' }}>
            Incremento de carga (<span className="num">kg</span>)
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {LOAD_STEP_PRESETS.map((preset) => {
              const formatted = formatDecimalPtBr(preset);
              const active = parseDecimalPtBr(stepInput) === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setStepInput(formatted)}
                  className="num min-h-[48px] rounded-xl border text-sm font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--primary-container)' : 'transparent',
                    color: active ? 'var(--on-primary-container)' : 'var(--on-surface)',
                    borderColor: active ? 'var(--primary)' : 'var(--outline)',
                  }}
                >
                  {formatted}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            inputMode="decimal"
            value={stepInput}
            onChange={(e) => setStepInput(e.target.value)}
            aria-label="Incremento personalizado em kg"
            className="num min-h-[48px] rounded-xl border px-3 text-base outline-none"
            style={{
              backgroundColor: 'var(--surface-low)',
              borderColor: 'var(--outline)',
              color: 'var(--on-surface)',
            }}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm" style={{ color: 'var(--on-surface-var)' }}>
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
                  className="num min-h-[48px] rounded-xl border text-sm font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--primary-container)' : 'transparent',
                    color: active ? 'var(--on-primary-container)' : 'var(--on-surface)',
                    borderColor: active ? 'var(--primary)' : 'var(--outline)',
                  }}
                >
                  {formatDurationMmSs(sec)}
                </button>
              );
            })}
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
          Salvar exercício
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Exercícios</h2>
        <span className="num text-xs" style={{ color: 'var(--on-surface-var)' }}>
          {exercises.length}
        </span>
      </div>

      {exercises.length === 0 ? (
        <div
          className="rounded-2xl border p-4 text-sm"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--outline-var)',
            color: 'var(--on-surface-var)',
          }}
        >
          Nenhum exercício cadastrado ainda. Comece adicionando os exercícios de musculação que você usa.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {exercises.map((ex) => (
            <article
              key={ex.id}
              className="flex flex-col gap-3 rounded-2xl border p-4"
              style={{
                backgroundColor: 'var(--surface-card)',
                borderColor: 'var(--outline-var)',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold">{ex.name}</h3>
                  <p className="mt-1 text-xs" style={{ color: 'var(--on-surface-var)' }}>
                    Incremento <span className="num">+{formatDecimalPtBr(ex.defaultLoadStepKg)} kg</span> · Descanso{' '}
                    <span className="num">{formatDurationMmSs(ex.defaultRestSec)}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                {confirmArchiveId === ex.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmArchiveId(null)}
                      className="min-h-[48px] rounded-xl px-3 text-sm font-semibold"
                      style={{ color: 'var(--on-surface-var)' }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (ex.id !== undefined) await archiveExercise(ex.id);
                        setConfirmArchiveId(null);
                      }}
                      className="min-h-[48px] rounded-xl border px-3 text-sm font-semibold"
                      style={{ borderColor: 'var(--error)', color: 'var(--error)' }}
                    >
                      Confirmar arquivar
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmArchiveId(ex.id ?? null)}
                      className="min-h-[48px] rounded-xl px-3 text-sm font-semibold"
                      style={{ color: 'var(--on-surface-var)' }}
                    >
                      Arquivar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (ex.id !== undefined) onOpenHistory(ex.id);
                      }}
                      className="min-h-[48px] rounded-xl border px-3 text-sm font-semibold"
                      style={{ borderColor: 'var(--outline)', color: 'var(--on-surface)' }}
                    >
                      Histórico
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(ex)}
                      className="min-h-[48px] rounded-xl border px-4 text-sm font-semibold"
                      style={{ borderColor: 'var(--outline)', color: 'var(--on-surface)' }}
                    >
                      Editar
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={openNew}
        className="min-h-[56px] w-full rounded-[14px] px-4 text-[15px] font-semibold"
        style={{
          backgroundColor: 'var(--primary)',
          color: 'var(--on-primary)',
        }}
      >
        + Novo exercício
      </button>
    </div>
  );
}
