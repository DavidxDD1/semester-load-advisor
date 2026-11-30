import type { CalendarItem } from '@semester/rules';

const prefix = 'semester-load-advisor:v1:';

export function readItems(): CalendarItem[] {
  const items: CalendarItem[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) {
      const raw = localStorage.getItem(key);
      if (raw !== null) items.push(JSON.parse(raw) as CalendarItem);
    }
  }
  return items;
}

export function saveItem(item: CalendarItem): void {
  localStorage.setItem(prefix + item.id, JSON.stringify(item));
}
