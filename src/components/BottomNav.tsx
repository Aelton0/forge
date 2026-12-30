import {
  NavChartIcon,
  NavDumbbellIcon,
  NavHomeIcon,
  NavSettingsIcon,
} from './ForgeIcons';

export type AppTab = 'workouts' | 'exercises' | 'history' | 'settings';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: ReadonlyArray<{
  id: AppTab;
  label: string;
  Icon: typeof NavHomeIcon;
}> = [
  { id: 'workouts', label: 'Treinos', Icon: NavHomeIcon },
  { id: 'exercises', label: 'Exercícios', Icon: NavDumbbellIcon },
  { id: 'history', label: 'Histórico', Icon: NavChartIcon },
  { id: 'settings', label: 'Ajustes', Icon: NavSettingsIcon },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      data-gl-glass="nav"
      className="frosted-nav fixed right-0 bottom-0 left-0 z-20 mx-auto max-w-[430px] px-3 pt-2.5 pb-[max(18px,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-4">
        {TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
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
