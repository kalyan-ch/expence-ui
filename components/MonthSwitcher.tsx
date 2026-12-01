import { formatMonth, shiftMonth } from '../lib/format';

const arrowClass = 'rounded px-2 py-1 text-xl hover:bg-black/5 dark:hover:bg-white/10';

/** ‹ Nov 2026 ›, as the page's heading. */
export function MonthSwitcher({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <button onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month" className={arrowClass}>
        ‹
      </button>
      <h1 className="min-w-36 text-center text-2xl font-semibold">{formatMonth(month)}</h1>
      <button onClick={() => onChange(shiftMonth(month, 1))} aria-label="Next month" className={arrowClass}>
        ›
      </button>
    </div>
  );
}
