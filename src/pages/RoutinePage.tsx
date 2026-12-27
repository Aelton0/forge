import {
  Download,
  Lock,
  Settings,
  ShoppingCart,
  Upload,
  Utensils,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { AnvilIcon } from '../components/AnvilIcon';
import { downloadBackupJson, importBackupJson } from '../db/backup';
import { db } from '../db/database';
import { DAY_SCHEDULE } from '../domain/program';
import type { AppSettings } from '../domain/types';

interface RoutinePageProps {
  settings: AppSettings;
  weekNumber: number;
}

export function RoutinePage({ settings, weekNumber }: RoutinePageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);

  async function updateSettings(patch: Partial<AppSettings>) {
    await db.settings.put({
      ...settings,
      ...patch,
      id: 'default',
    });
  }

  async function handleExport() {
    await downloadBackupJson();
    setBackupStatus('Backup JSON exportado.');
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackupJson(text);
      setBackupStatus(
        `Importado: ${res.sessionsCount} treinos e ${res.checkInsCount} check-ins.`
      );
    } catch (err) {
      setBackupStatus(
        err instanceof Error ? err.message : 'Erro ao importar backup.'
      );
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-5 pb-24">
      <header className="flex items-center gap-2.5 pt-safe">
        <AnvilIcon className="h-6 w-6 text-amber-400" />
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Rotina & Ajustes</h1>
          <p className="text-xs text-zinc-400">
            Metas diárias, semana integrada e backup offline
          </p>
        </div>
      </header>

      {/* Nutrition Targets */}
      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4">
        <div className="flex items-center gap-2">
          <Utensils className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold text-zinc-100">
            Metas Nutricionais (Fase 1)
          </h2>
        </div>
        <div className="mt-3 grid grid-cols-5 gap-1.5 text-center tabular-nums">
          <div className="rounded-xl bg-zinc-900 py-2">
            <p className="text-xs font-bold text-zinc-100">
              {settings.targetCalories}
            </p>
            <p className="text-[10px] text-zinc-400">kcal</p>
          </div>
          <div className="rounded-xl bg-zinc-900 py-2">
            <p className="text-xs font-bold text-amber-400">
              {settings.targetProteinG}g
            </p>
            <p className="text-[10px] text-zinc-400">Prot</p>
          </div>
          <div className="rounded-xl bg-zinc-900 py-2">
            <p className="text-xs font-bold text-zinc-100">
              {settings.targetCarbsG}g
            </p>
            <p className="text-[10px] text-zinc-400">Carb</p>
          </div>
          <div className="rounded-xl bg-zinc-900 py-2">
            <p className="text-xs font-bold text-zinc-100">
              {settings.targetFatG}g
            </p>
            <p className="text-[10px] text-zinc-400">Gord</p>
          </div>
          <div className="rounded-xl bg-zinc-900 py-2">
            <p className="text-xs font-bold text-sky-400">
              {settings.targetWaterL.toFixed(1)}L
            </p>
            <p className="text-[10px] text-zinc-400">Água</p>
          </div>
        </div>
      </section>

      {/* Integrated Weekly Routine */}
      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4">
        <h2 className="text-sm font-bold text-zinc-100">
          Rotina Semanal Integrada
        </h2>
        <div className="mt-3 space-y-2">
          {DAY_SCHEDULE.map((day) => (
            <div
              key={day.dayIndex}
              className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400">
                  {day.dayName}
                </span>
                <span className="text-[11px] text-zinc-400">
                  Pré-treino: {day.preWorkoutTime}
                </span>
              </div>
              <p className="mt-0.5 text-sm font-semibold text-zinc-100">
                {day.activity}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">{day.notes}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Phase 2 & 3 Roadmap */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5 opacity-80">
          <div className="flex items-center justify-between text-zinc-400">
            <Utensils className="h-4 w-4" />
            <Lock className="h-3.5 w-3.5" />
          </div>
          <p className="mt-2 text-xs font-bold text-zinc-200">
            Fase 2: Dieta & Trocas
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            5 refeições + substituições + água
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3.5 opacity-80">
          <div className="flex items-center justify-between text-zinc-400">
            <ShoppingCart className="h-4 w-4" />
            <Lock className="h-3.5 w-3.5" />
          </div>
          <p className="mt-2 text-xs font-bold text-zinc-200">
            Fase 3: Cardio & Compras
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Passos 12 sem + modo mercado
          </p>
        </div>
      </section>

      {/* Settings */}
      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold text-zinc-100">
            Configurações do Ciclo
          </h2>
        </div>

        <label className="block text-xs text-zinc-400">
          Início do ciclo (Semana 1)
          <input
            type="date"
            value={settings.cycleStartDate}
            onChange={(e) =>
              updateSettings({ cycleStartDate: e.target.value })
            }
            className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
          />
        </label>

        <label className="block text-xs text-zinc-400">
          Semana ativa (atual: Sem {weekNumber})
          <select
            value={settings.manualWeekOverride ?? ''}
            onChange={(e) =>
              updateSettings({
                manualWeekOverride:
                  e.target.value === '' ? null : Number(e.target.value),
              })
            }
            className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
          >
            <option value="">Automático pela data</option>
            {Array.from({ length: 16 }, (_, i) => i + 1).map((wk) => (
              <option key={wk} value={wk}>
                Fixar Semana {wk}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-zinc-300">Som no fim do descanso</span>
          <input
            type="checkbox"
            checked={settings.soundEnabled}
            onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
            className="h-4 w-4 accent-amber-500"
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-300">
            Vibração no fim do descanso
          </span>
          <input
            type="checkbox"
            checked={settings.vibrationEnabled}
            onChange={(e) =>
              updateSettings({ vibrationEnabled: e.target.checked })
            }
            className="h-4 w-4 accent-amber-500"
          />
        </div>
      </section>

      {/* Backup */}
      <section className="rounded-3xl border border-zinc-800 bg-[#14171C] p-4">
        <h2 className="text-sm font-bold text-zinc-100">
          Backup Local (JSON)
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Seus dados ficam salvos offline no navegador. Exporte periodicamente
          para guardar uma cópia segura.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 py-2.5 text-xs font-semibold text-zinc-100"
          >
            <Download className="h-4 w-4 text-amber-400" />
            Exportar
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 py-2.5 text-xs font-semibold text-zinc-100"
          >
            <Upload className="h-4 w-4 text-amber-400" />
            Importar
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleImport}
          className="hidden"
        />

        {backupStatus && (
          <p className="mt-2.5 text-xs font-medium text-emerald-400">
            {backupStatus}
          </p>
        )}
      </section>
    </div>
  );
}
