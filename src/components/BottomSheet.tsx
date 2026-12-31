import { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const sheet = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="sheet-backdrop-in fixed inset-0 z-50 mx-auto flex max-w-[430px] items-end justify-center bg-black/70 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-slide-up max-h-[88dvh] w-full overflow-y-auto rounded-t-[28px] border-t border-white/15 px-[18px] pt-4 pb-[max(24px,env(safe-area-inset-bottom))] shadow-[0_-16px_40px_rgba(0,0,0,0.65)]"
        style={{
          background:
            'linear-gradient(175deg, rgba(26, 33, 28, 0.97) 0%, rgba(11, 15, 12, 0.99) 100%)',
        }}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/25" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-bold tracking-[-0.02em] text-white">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-full px-3 text-xs font-semibold text-white/65 hover:text-white"
          >
            Fechar
          </button>
        </div>
        {children}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return sheet;
  return createPortal(sheet, document.body);
}
