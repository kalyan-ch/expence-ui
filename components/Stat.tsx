/** A headline number in a tile: label, value, and an optional line under it. */
export function Stat({ label, children, note, tone = '' }: { label: string; children: React.ReactNode; note?: React.ReactNode; tone?: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface px-6 py-5">
      <span className="text-[13px] text-muted">{label}</span>
      <span className={`text-[28px] font-semibold leading-tight tracking-tight ${tone}`}>{children}</span>
      {note && <span className="text-[13px] text-muted">{note}</span>}
    </div>
  );
}
