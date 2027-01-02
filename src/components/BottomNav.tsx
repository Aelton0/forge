import {
  NavChartIcon,
  NavDietIcon,
  NavDumbbellIcon,
  NavSettingsIcon,
} from './ForgeIcons';

export type AppModule = 'panel' | 'workouts' | 'diet' | 'settings';

interface BottomNavProps {
  activeModule: AppModule;
  onSelectModule: (mod: AppModule) => void;
}

const MODULES: ReadonlyArray<{
  id: AppModule;
  label: string;
  Icon: typeof NavDumbbellIcon;
}> = [
  { id: 'panel', label: 'Painel', Icon: NavChartIcon },
  { id: 'workouts', label: 'Treino', Icon: NavDumbbellIcon },
  { id: 'diet', label: 'Dieta', Icon: NavDietIcon },
  { id: 'settings', label: 'Ajustes', Icon: NavSettingsIcon },
];

export function BottomNav({ activeModule, onSelectModule }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="frosted-nav fixed right-0 bottom-0 left-0 z-20 mx-auto max-w-[430px] px-3 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-4">
        {MODULES.map(({ id, label, Icon }) => {
          const active = activeModule === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectModule(id)}
              aria-current={active ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-1 py-1 transition-colors"
              style={{
                color: active
                  ? 'var(--text-primary)'
                  : 'var(--text-muted)',
              }}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] font-medium">{label}</span>
              <span
                className="mt-0.5 h-1 w-1 rounded-full transition-opacity"
                style={{
                  backgroundColor: active ? '#ffffff' : 'transparent',
                  boxShadow: active ? '0 0 8px rgba(255,255,255,0.85)' : 'none',
                }}
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
