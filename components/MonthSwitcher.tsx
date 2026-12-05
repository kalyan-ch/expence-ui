'use client';

import { formatMonth, shiftMonth } from '../lib/format';
import { useMonthParam } from '../lib/hooks/useMonthParam';
import { useToday } from '../lib/hooks/useToday';

const arrowClass = 'flex h-full w-10 items-center justify-center rounded-[9px] text-muted hover:bg-raised hover:text-fg';
const chevron = (d: string) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

/** ‹ Nov 2026 › */
export function MonthSwitcher({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  return (
    <div className="flex h-10 items-center justify-between rounded-[10px] border border-line bg-surface text-[13px]">
      <button onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month" className={arrowClass}>
        {chevron('M15 18l-6-6 6-6')}
      </button>
      <span aria-live="polite" className="min-w-20 text-center font-semibold">
        {formatMonth(month)}
      </span>
      <button onClick={() => onChange(shiftMonth(month, 1))} aria-label="Next month" className={arrowClass}>
        {chevron('M9 18l6-6-6-6')}
      </button>
    </div>
  );
}

/** The app-wide month, kept in `?month=`; every page reads the same one. */
export function GlobalMonth() {
  const today = useToday();
  return today ? <Live today={today} /> : <div className="h-10" />;
}

function Live({ today }: { today: string }) {
  const [month, setMonth] = useMonthParam(today);
  return <MonthSwitcher month={month} onChange={setMonth} />;
}
