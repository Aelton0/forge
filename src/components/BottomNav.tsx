import { CalendarRange, Dumbbell, Home, TrendingUp } from 'lucide-react';

export type AppTab = 'today' | 'workouts' | 'evolution' | 'routine';

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'today', label: 'Hoje', icon: Home },
  { id: 'workouts', label: 'Treino', icon: Dumbbell },
  { id: 'evolution', label: 'Evolução', icon: TrendingUp },
  { id: 'routine', label: 'Rotina', icon: CalendarRange },
];

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed bottom-0 inset-x-0 z-30 border-t border-zinc-800/80 bg-[#0B0D10]/95 backdrop-blur-md pb-safe"
    >
      <div className="mx-auto flex max-w-lg items-center justify-around px-2 pt-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? 'text-amber-400'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
