import type { TaskStatus } from '../types/models';

export function formatTaskStatus(status: TaskStatus): string {
  return status === 'Blocked' ? 'Hold' : status;
}

export function getTodayISODate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTime12h(isoStr: string | null | undefined): string {
  if (!isoStr) return '—';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function calculateMinutesBetween(
  startIso: string,
  endIso?: string | null
): number {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.floor((end - start) / 60000);
}

export function formatMinutesToDuration(totalMinutes: number): string {
  if (!totalMinutes || totalMinutes <= 0) return '00h 00m';
  const hrs = Math.floor(totalMinutes / 60);
  const mins = Math.round(totalMinutes % 60);
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

/**
 * Formats PostgreSQL interval or calculated timestamps as e.g. "09h 00m"
 */
export function formatCheckinDuration(
  intime: string,
  outtime: string | null,
  pgInterval?: string | null
): string {
  if (!outtime) {
    return `${formatMinutesToDuration(calculateMinutesBetween(intime, null))} (Live)`;
  }
  if (pgInterval) {
    // Handles "HH:MM:SS" or "1 day 02:30:00"
    const dayMatch = pgInterval.match(/(\d+)\s+day/);
    const timeMatch = pgInterval.match(/(\d+):(\d+):(\d+)/);
    if (timeMatch) {
      const days = dayMatch ? Number(dayMatch[1]) : 0;
      const hours = Number(timeMatch[1]) + days * 24;
      const mins = Number(timeMatch[2]);
      return `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
    }
  }
  return formatMinutesToDuration(calculateMinutesBetween(intime, outtime));
}

export function formatAttendanceRange(
  intime: string,
  outtime: string | null,
  pgInterval?: string | null
): string {
  const start = formatTime12h(intime);
  const end = outtime ? formatTime12h(outtime) : 'Active';
  const duration = formatCheckinDuration(intime, outtime, pgInterval);
  return `${start} – ${end} = ${duration}`;
}

export function isTaskOverdue(
  dueDate: string | null | undefined,
  status: string
): boolean {
  if (!dueDate || status === 'Completed') return false;
  return dueDate < getTodayISODate();
}
