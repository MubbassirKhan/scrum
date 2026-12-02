import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: 'slate' | 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo';
}

const TONE_MAP = {
  slate: 'bg-slate-100 text-slate-700',
  blue: 'bg-blue-50 text-blue-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
  indigo: 'bg-indigo-50 text-indigo-600',
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'blue',
}: StatCardProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500 truncate">
          {title}
        </p>
        <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
          {value}
        </p>
        {subtitle && (
          <p className="mt-1 text-xs text-slate-500 truncate">{subtitle}</p>
        )}
      </div>
      <div className={`p-2.5 rounded-lg shrink-0 ${TONE_MAP[tone]}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
}
