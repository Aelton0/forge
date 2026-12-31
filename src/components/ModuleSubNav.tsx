export interface SubNavItem<T extends string> {
  id: T;
  label: string;
}

interface ModuleSubNavProps<T extends string> {
  items: ReadonlyArray<SubNavItem<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel: string;
}

export function ModuleSubNav<T extends string>({
  items,
  activeId,
  onSelect,
  ariaLabel,
}: ModuleSubNavProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="grid grid-cols-3 gap-2"
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(item.id)}
            data-gl-glass={active ? 'pill' : undefined}
            className={
              active
                ? 'liquid-pill min-h-[40px] px-3 text-[13px] font-semibold text-white'
                : 'min-h-[40px] rounded-full px-3 text-[13px] font-medium text-[var(--text-muted)] transition-colors hover:text-white'
            }
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
