import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { formatShortDatePtBr } from '../domain/historyLogic';
import { normalizeExactKey } from '../domain/sheetsSyncLogic';
import {
  isValidSheetsWebAppUrl,
  pullFromGoogleSheets,
} from '../services/sheetsSync';

interface ControlPanelPageProps {
  hasActiveSession: boolean;
  onGoToSettings: () => void;
}

const WEEKDAY_NAMES_PT = [
  'domingo',
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
] as const;

export function ControlPanelPage({
  hasActiveSession,
  onGoToSettings,
}: ControlPanelPageProps) {
  const appMeta = useLiveQuery(() => db.appMeta.get('default'), [], undefined);
  const [pulling, setPulling] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'error';
    message: string;
  } | null>(null);

  const isConfigured =
    isValidSheetsWebAppUrl(appMeta?.sheetsWebAppUrl) &&
    Boolean(appMeta?.sheetsSyncToken?.trim());
  const panel = appMeta?.controlPanel;

  const todayWeekdayKey = WEEKDAY_NAMES_PT[new Date().getDay()] ?? '';
  const todayRoutine = panel?.weeklyRoutine.find((row) =>
    normalizeExactKey(row.day).startsWith(todayWeekdayKey),
  );

  async function handleRefresh() {
    if (pulling || hasActiveSession) return;
    setPulling(true);
    setFeedback(null);
    try {
      const outcome = await pullFromGoogleSheets();
      if (outcome.ok) {
        if (!outcome.hasControlPanel) {
          setFeedback({
            kind: 'error',
            message:
              'A planilha respondeu sem os dados do Painel de Controle. Cole o Code.gs atualizado no Apps Script e publique uma Nova versão em Implantar → Gerenciar implantações.',
          });
        } else {
          setFeedback({
            kind: 'ok',
            message: 'Painel atualizado com os dados da planilha.',
          });
        }
      } else {
        setFeedback({ kind: 'error', message: outcome.error });
      }
    } finally {
      setPulling(false);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-bold tracking-[-0.02em] text-white">
            Painel de Controle
          </h1>
          <p className="mt-0.5 mb-0 text-[11px] text-[var(--text-muted)]">
            Espelho 1:1 da aba Resumo & Metas (somente leitura)
          </p>
        </div>

        {isConfigured && Boolean(panel) && (
          <button
            type="button"
            data-gl-glass="pill"
            disabled={pulling || hasActiveSession}
            onClick={() => void handleRefresh()}
            className="liquid-pill min-h-[38px] shrink-0 px-3.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            {pulling ? 'Atualizando...' : 'Atualizar'}
          </button>
        )}
      </div>

      {feedback && (
        <p
          className={`m-0 text-xs font-medium ${
            feedback.kind === 'error'
              ? 'text-[var(--danger)]'
              : 'text-[#9EE838]'
          }`}
        >
          {feedback.message}
        </p>
      )}

      {!panel ? (
        <section
          data-gl-glass="card"
          className="frosted-card flex flex-col gap-3 p-[18px]"
        >
          <p className="m-0 text-sm leading-relaxed text-[var(--text-secondary)]">
            Aqui você acompanha os indicadores da aba{' '}
            <strong className="text-white">Resumo & Metas</strong> da sua
            planilha (evolução corporal, metas, consistência, rotina semanal e
            critérios de ajuste).
          </p>
          {isConfigured ? (
            <button
              type="button"
              data-gl-glass="pill"
              disabled={pulling || hasActiveSession}
              onClick={() => void handleRefresh()}
              className="liquid-pill min-h-[48px] w-full text-sm font-semibold text-white disabled:opacity-50"
            >
              {pulling ? 'Puxando da planilha...' : 'Puxar da planilha'}
            </button>
          ) : (
            <button
              type="button"
              data-gl-glass="pill"
              onClick={onGoToSettings}
              className="liquid-pill min-h-[48px] w-full text-sm font-semibold text-white"
            >
              Configurar em Ajustes
            </button>
          )}
        </section>
      ) : (
        <>
          <section data-gl-glass="card" className="frosted-card p-[18px]">
            <div className="flex flex-wrap items-center gap-2">
              {panel.currentWeek !== undefined && (
                <span className="num rounded-full border border-[#9EE838]/35 bg-[#9EE838]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#9EE838]">
                  Semana {panel.currentWeek}
                </span>
              )}
              {panel.currentPhase && (
                <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  {panel.currentPhase}
                </span>
              )}
              {appMeta?.sheetsSyncDirty && (
                <span className="rounded-full border border-[#F5B749]/35 bg-[#F5B749]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#F5B749]">
                  Envio pendente
                </span>
              )}
              <span className="num ml-auto text-[11px] text-[var(--text-muted)]">
                {formatShortDatePtBr(panel.syncedAt)}
              </span>
            </div>
            {panel.title && (
              <div className="mt-2.5 text-[14px] font-bold text-white">
                {panel.title}
              </div>
            )}
            {panel.subtitle && (
              <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                {panel.subtitle}
              </p>
            )}
          </section>

          {todayRoutine && (
            <section
              data-gl-glass="card"
              className="frosted-card border-[#9EE838]/30 bg-[#9EE838]/[0.05] p-[18px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-[0.06em] text-[#9EE838] uppercase">
                  Foco de Hoje
                </span>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {todayRoutine.day}
                </span>
              </div>
              <div className="mt-1.5 text-[15px] font-bold text-white">
                {todayRoutine.workout}
              </div>
              {(todayRoutine.suggestedTime || todayRoutine.preWorkoutMeal) && (
                <div className="num mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                  {todayRoutine.suggestedTime && (
                    <span>Horário: {todayRoutine.suggestedTime}</span>
                  )}
                  {todayRoutine.preWorkoutMeal && (
                    <span>Pré-treino: {todayRoutine.preWorkoutMeal}</span>
                  )}
                </div>
              )}
              {todayRoutine.notes && (
                <p className="mt-1.5 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                  {todayRoutine.notes}
                </p>
              )}
            </section>
          )}

          {panel.sections.map((section) => (
            <section
              key={section.title}
              data-gl-glass="card"
              className="frosted-card p-[18px]"
            >
              <div className="mb-2.5 text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
                {section.title}
              </div>
              <div className="flex flex-col divide-y divide-white/8">
                {section.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0"
                  >
                    <span className="text-[13px] text-[var(--text-secondary)]">
                      {item.label}
                    </span>
                    <span className="num text-right text-[13px] font-semibold text-white">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {panel.weeklyRoutine.length > 0 && (
            <section data-gl-glass="card" className="frosted-card p-[18px]">
              <div className="mb-3 text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
                Rotina Semanal Integrada
              </div>
              <div className="flex flex-col gap-2.5">
                {panel.weeklyRoutine.map((row) => {
                  const isToday = normalizeExactKey(row.day).startsWith(
                    todayWeekdayKey,
                  );
                  const extraEntries = row.extraFields
                    ? Object.entries(row.extraFields)
                    : [];

                  return (
                    <div
                      key={row.day}
                      className={`rounded-2xl border p-3 ${
                        isToday
                          ? 'border-[#9EE838]/35 bg-[#9EE838]/[0.06]'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-bold text-white">
                          {row.day}
                        </span>
                        {isToday && (
                          <span className="rounded-full bg-[#9EE838]/20 px-2 py-0.5 text-[10px] font-bold tracking-[0.06em] text-[#9EE838]">
                            HOJE
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[13px] font-semibold text-[var(--text-primary)]">
                        {row.workout}
                      </div>
                      {(row.suggestedTime || row.preWorkoutMeal) && (
                        <div className="num mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                          {row.suggestedTime && (
                            <span>Horário: {row.suggestedTime}</span>
                          )}
                          {row.preWorkoutMeal && (
                            <span>Pré-treino: {row.preWorkoutMeal}</span>
                          )}
                        </div>
                      )}
                      {row.notes && (
                        <p className="mt-1.5 mb-0 text-[11px] leading-snug text-[var(--text-secondary)]">
                          {row.notes}
                        </p>
                      )}
                      {extraEntries.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {extraEntries.map(([k, v]) => (
                            <span
                              key={k}
                              className="rounded-lg border border-white/10 bg-black/25 px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                            >
                              <strong className="text-white">{k}:</strong> {v}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {panel.criteria.length > 0 && (
            <section data-gl-glass="card" className="frosted-card p-[18px]">
              <div className="mb-3 text-[11px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
                Critérios de Reavaliação & Segurança
              </div>
              <div className="flex flex-col gap-2.5">
                {panel.criteria.map((crit) => {
                  const isAlert =
                    /atencao|quadril|saude|seguranca|alerta|dor/.test(
                      normalizeExactKey(crit.label),
                    );
                  return (
                    <div
                      key={crit.label}
                      className={`rounded-2xl border p-3 ${
                        isAlert
                          ? 'border-[#F5B749]/40 bg-[#F5B749]/[0.08]'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div
                        className={`text-[12px] font-bold ${
                          isAlert ? 'text-[#F5B749]' : 'text-white'
                        }`}
                      >
                        {crit.label}
                      </div>
                      <p className="mt-1 mb-0 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                        {crit.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
