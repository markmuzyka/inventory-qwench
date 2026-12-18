// A simple progress bar. Works in server and browser components.
export default function ProgressBar({
  counted,
  total,
  color,
  label,
}: {
  counted: number;
  total: number;
  color: string;
  label?: string;
}) {
  const percent = total === 0 ? 0 : Math.round((counted / total) * 100);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span className="font-semibold text-slate-800">{label ?? 'Counted'}</span>
        <span className="text-slate-600">
          {counted} of {total}
        </span>
      </div>
      <div
        className="h-3 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={counted}
      >
        <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${percent}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
