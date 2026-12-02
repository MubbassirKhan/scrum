import type { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  accent?: 'slate' | 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo';
}

const ACCENT_MAP = {
  slate: 'bg-slate-100 text-slate-700',
  blue: 'bg-blue-50 text-blue-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
  indigo: 'bg-indigo-50 text-indigo-600',
};

export function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'blue',
}: MetricCardProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
          {label}
        </p>
        <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
          {value}
        </p>
        {hint && <p className="mt-0.5 text-xs text-slate-500 truncate">{hint}</p>}
      </div>
      <div className={`p-2 rounded-md shrink-0 ${ACCENT_MAP[accent]}`}>
        <Icon className="w-4 h-4" />
      </div>
    </div>
  );
}
