import { addDays, type CalendarItem } from '@semester/rules';
import { dateOf, todayInShanghai } from './display';
import { openEditor } from './editor';
import { readItems, saveItem } from './storage';
import { library, overview, type Filter } from './views';
import './style.css';

const app = document.querySelector<HTMLElement>('#app')!;
const toast = document.querySelector<HTMLElement>('#toast')!;
let items: CalendarItem[] = [];
let selected = todayInShanghai();
let filter: Filter = 'all';
let toastTimer: number;
const inLibrary = () => location.hash === '#items';

function announce(message: string) {
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3500);
}

function render() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('nav a')) {
    if (link.hash === (inLibrary() ? '#items' : '#week')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  try {
    items = readItems();
    app.innerHTML = inLibrary() ? library(items, filter) : overview(items, selected);
  } catch {
    app.innerHTML = '<p class="panel empty" role="alert">无法读取本机日程，请检查浏览器存储权限后刷新。</p>';
  }
}

function edit(item?: CalendarItem, notification = false) {
  openEditor({ date: selected, item, notification, onSave(next) {
    saveItem(next);
    selected = dateOf(next);
    if (!next.confirmed || next.status === 'ignored') {
      filter = next.status === 'ignored' ? 'ignored' : 'draft';
      location.hash = 'items';
    } else if (inLibrary()) filter = 'all';
    render();
    announce(next.confirmed ? '事项已保存' : '草稿已保存');
  } });
}

app.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!button) return;
  const { date, action, id } = button.dataset;
  if (date) selected = date;
  if (button.dataset.filter) filter = button.dataset.filter as Filter;
  if (action === 'prev' || action === 'next') selected = addDays(selected, action === 'prev' ? -7 : 7);
  if (action === 'today') selected = todayInShanghai();
  if (action === 'add' || action === 'paste') return edit(undefined, action === 'paste');
  const item = items.find(i => i.id === id);
  if (item && action === 'edit') return edit(item);
  if (item && (action === 'confirm' || action === 'ignore' || action === 'restore')) {
    const next: CalendarItem = action === 'confirm'
      ? { ...item, confirmed: true } : { ...item, status: action === 'ignore' ? 'ignored' : 'active' };
    try {
      saveItem(next);
      selected = dateOf(next);
      announce(action === 'confirm' ? '已确认，负荷已更新' : action === 'ignore' ? '事项已忽略' : '事项已恢复');
    } catch {
      announce('保存失败，请检查浏览器存储权限或可用空间。');
    }
  }
  render();
});

app.addEventListener('change', event => {
  const input = event.target as HTMLInputElement;
  if (input.type === 'date' && input.value && input.validity.valid) {
    selected = input.value;
    render();
  }
});
window.addEventListener('hashchange', render);
window.addEventListener('storage', render);
render();
