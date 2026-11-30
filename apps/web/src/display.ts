import type { CalendarItem, Interval } from '@semester/rules';

export const kinds = {
  course: '课程', internship_shift: '实习班次', homework: '作业',
  exam: '考试', activity: '活动', project_milestone: '项目里程碑'
};
export type Kind = keyof typeof kinds;

export function kindOf(item: CalendarItem): Kind {
  return item.type === 'deadline' ? item.subtype : item.type;
}

export function intervalOf(item: CalendarItem): Interval | undefined {
  return 'interval' in item ? item.interval : undefined;
}

export function dateOf(item: CalendarItem): string {
  return 'date' in item ? item.date : item.interval.start.slice(0, 10);
}

export function escapeText(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function monthDay(date: string): string {
  return Number(date.slice(5, 7)) + '月' + Number(date.slice(8, 10)) + '日';
}

export function spanText(interval: Interval): string {
  const { start, end } = interval;
  const until = start.slice(0, 10) === end.slice(0, 10) ? '' : end.slice(0, 10) + ' ';
  return start.slice(0, 10) + ' ' + start.slice(11) + ' – ' + until + end.slice(11);
}

export const hoursText = (hours: number) => hours.toLocaleString('zh-CN', { maximumFractionDigits: 3 });

export function todayInShanghai(): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}
