import type { ResolvedPrescription } from '../domain/exerciseMeta';

interface ExerciseDetailsCardProps {
  prescription: ResolvedPrescription;
  onEditDetails?: () => void;
  compact?: boolean;
}

export function ExerciseDetailsCard({
  prescription,
  onEditDetails,
  compact = false,
}: ExerciseDetailsCardProps) {
  const extraEntries = Object.entries(prescription.extraFields);
  const hasAnyMeta = Boolean(
    prescription.muscleGroupLabel ||
      prescription.secondaryMuscleLabels.length > 0 ||
      prescription.equipmentLabel ||
      prescription.technique !== 'normal' ||
      prescription.targetRepRange ||
      prescription.targetRir ||
      prescription.tempo ||
      prescription.executionNotes ||
      prescription.workoutNotes ||
      extraEntries.length > 0,
  );

  if (!hasAnyMeta) {
    if (!onEditDetails) return null;
    return (
      <button
        type="button"
        onClick={onEditDetails}
        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-3.5 py-2.5 text-left text-xs text-[var(--text-muted)] hover:border-white/25 hover:text-white"
      >
        <span>Sem agrupamento, técnica ou dicas configuradas.</span>
        <span className="shrink-0 font-semibold text-white">Configurar</span>
      </button>
    );
  }

  return (
    <div className={`flex flex-col ${compact ? 'gap-2.5' : 'gap-3'}`}>
      {(prescription.muscleGroupLabel ||
        prescription.secondaryMuscleLabels.length > 0 ||
        prescription.equipmentLabel) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {prescription.muscleGroupLabel && (
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white">
              {prescription.muscleGroupLabel}
            </span>
          )}
          {prescription.secondaryMuscleLabels.map((label) => (
            <span
              key={label}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]"
            >
              +{label}
            </span>
          ))}
          {prescription.equipmentLabel && (
            <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
              {prescription.equipmentLabel}
            </span>
          )}
        </div>
      )}

      {(prescription.targetRepRange ||
        prescription.targetRir ||
        prescription.tempo) && (
        <div className="num flex flex-wrap items-center gap-2 text-[12px]">
          {prescription.targetRepRange && (
            <span className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-1 font-semibold text-white">
              Alvo: {prescription.targetRepRange} reps
            </span>
          )}
          {prescription.targetRir && (
            <span className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-1 font-semibold text-[var(--text-secondary)]">
              RIR {prescription.targetRir}
            </span>
          )}
          {prescription.tempo && (
            <span className="rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-1 font-medium text-[var(--text-muted)]">
              Cadência {prescription.tempo}
            </span>
          )}
        </div>
      )}

      {prescription.technique !== 'normal' && (
        <div className="rounded-2xl border border-[#9EE838]/30 bg-[#9EE838]/[0.08] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold tracking-[0.06em] text-[#9EE838] uppercase">
              Técnica: {prescription.techniqueLabel}
            </span>
            {prescription.techniqueIsOverridden && (
              <span className="rounded-full bg-[#9EE838]/15 px-2 py-0.5 text-[10px] font-semibold text-[#9EE838]">
                neste treino
              </span>
            )}
          </div>
          <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
            {prescription.techniqueDescription}
          </p>
        </div>
      )}

      {prescription.executionNotes && (
        <div className="rounded-2xl border border-white/10 bg-black/25 px-3.5 py-2.5">
          <div className="text-[10px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Dicas de execução
          </div>
          <p className="mt-1 mb-0 text-[12px] leading-relaxed whitespace-pre-line text-[var(--text-secondary)]">
            {prescription.executionNotes}
          </p>
        </div>
      )}

      {prescription.workoutNotes && (
        <div className="rounded-2xl border border-white/15 bg-white/[0.05] px-3.5 py-2.5">
          <div className="text-[10px] font-semibold tracking-[0.06em] text-white/75 uppercase">
            Nota neste treino
          </div>
          <p className="mt-1 mb-0 text-[12px] leading-relaxed whitespace-pre-line text-white">
            {prescription.workoutNotes}
          </p>
        </div>
      )}

      {extraEntries.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
          <div className="text-[10px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Campos extras do plano
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {extraEntries.map(([key, value]) => (
              <span
                key={key}
                className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-1 text-[11px] text-[var(--text-secondary)]"
              >
                <strong className="font-semibold text-white">{key}:</strong>{' '}
                {value}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
