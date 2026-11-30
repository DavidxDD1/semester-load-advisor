/** Civil dates and minute-precision datetimes in Asia/Shanghai. */
export interface Interval {
  start: string;
  end: string;
}

interface ItemBase {
  id: string;
  title: string;
  confirmed: boolean;
  status: 'active' | 'ignored';
  notificationText?: string;
}

export type CalendarItem = ItemBase & (
  | { type: 'course' | 'internship_shift'; interval: Interval }
  | { type: 'deadline'; subtype: 'homework'; date: string; estimatedHours?: number }
  | { type: 'deadline'; subtype: 'exam' | 'activity'; date: string; estimatedHours?: number; interval?: Interval }
  | { type: 'project_milestone'; date: string; estimatedHours: number }
);

export function isMovable(item: CalendarItem): boolean {
  return item.type === 'project_milestone' || (item.type === 'deadline' && item.subtype !== 'exam');
}

export interface HardConflict extends Interval {
  itemIds: [string, string];
}

function participates(item: CalendarItem): boolean {
  return item.confirmed && item.status !== 'ignored';
}

function occupancy(item: CalendarItem): Interval | undefined {
  return 'interval' in item ? item.interval : undefined;
}

export function findHardConflicts(items: readonly CalendarItem[]): HardConflict[] {
  const occupied = items.filter(participates).flatMap(item => {
    const interval = occupancy(item);
    return interval ? [{ id: item.id, ...interval }] : [];
  }).sort((a, b) => a.start.localeCompare(b.start));
  const conflicts: HardConflict[] = [];
  for (const [index, first] of occupied.entries()) {
    for (let j = index + 1; j < occupied.length; j++) {
      const second = occupied[j];
      if (second.start >= first.end) break;
      conflicts.push({
        itemIds: [first.id, second.id],
        start: second.start,
        end: first.end < second.end ? first.end : second.end
      });
    }
  }
  return conflicts;
}

export interface RuleConfig {
  dayHours: number;
  dayDeadlines: number;
  weekOverloadDays: number;
  weekHours: number;
  defaultHours: Record<'homework' | 'exam' | 'activity', number>;
}

export const defaultConfig: RuleConfig = {
  dayHours: 10, dayDeadlines: 3, weekOverloadDays: 2, weekHours: 50,
  defaultHours: { homework: 4, exam: 8, activity: 2 }
};

const hourMs = 3_600_000;
const dayMs = 24 * hourMs;

export function addDays(date: string, offset: number): string {
  return new Date(Date.parse(date + 'T00:00Z') + offset * dayMs).toISOString().slice(0, 10);
}

interface Contribution {
  itemId: string;
  hours: number;
}

function contribution(item: CalendarItem, date: string, config: RuleConfig): Contribution | undefined {
  if ('date' in item) {
    if (item.date !== date) return;
    const hours = item.type === 'project_milestone'
      ? item.estimatedHours
      : item.estimatedHours ?? config.defaultHours[item.subtype];
    return { itemId: item.id, hours };
  }
  const dayStart = Date.parse(date + 'T00:00+08:00');
  const from = Math.max(Date.parse(item.interval.start + '+08:00'), dayStart);
  const to = Math.min(Date.parse(item.interval.end + '+08:00'), dayStart + dayMs);
  if (to > from) return { itemId: item.id, hours: (to - from) / hourMs };
}

function sumHours(values: readonly number[]): number {
  return Number(values.reduce((sum, hours) => sum + hours, 0).toFixed(9));
}

export function assessDay(items: readonly CalendarItem[], date: string, config: RuleConfig) {
  const active = items.filter(participates);
  const contributions = active.flatMap(item => contribution(item, date, config) ?? []);
  const hours = sumHours(contributions.map(entry => entry.hours));
  const byHours = hours > config.dayHours;
  const deadlineIds = active.filter(item => item.type === 'deadline' && item.date === date).map(item => item.id);
  const byCount = deadlineIds.length >= config.dayDeadlines;
  return { date, contributions, hours, deadlineIds, byCount, byHours, overloaded: byHours || byCount };
}

export function loadHoursOnDate(items: readonly CalendarItem[], date: string, config: RuleConfig): number {
  return assessDay(items, date, config).hours;
}

export function isOverloadDay(items: readonly CalendarItem[], date: string, config: RuleConfig): boolean {
  return assessDay(items, date, config).overloaded;
}

export function mondayOf(date: string): string {
  const weekday = new Date(date + 'T00:00Z').getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

export function assessWeek(items: readonly CalendarItem[], date: string, config: RuleConfig) {
  const monday = mondayOf(date);
  const days = Array.from({ length: 7 }, (_, i) => assessDay(items, addDays(monday, i), config));
  const overloadDays = days.filter(day => day.overloaded);
  const byDays = overloadDays.length >= config.weekOverloadDays;
  const hours = sumHours(days.map(day => day.hours));
  const byHours = hours > config.weekHours;
  return { monday, days, hours, overloadDays, byDays, byHours, overloaded: byDays || byHours };
}

export function isOverloadWeek(items: readonly CalendarItem[], date: string, config: RuleConfig): boolean {
  return assessWeek(items, date, config).overloaded;
}
