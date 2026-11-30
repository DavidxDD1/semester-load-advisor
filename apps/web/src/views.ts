import {
  addDays, assessWeek, defaultConfig as config, findHardConflicts, isMovable, type CalendarItem
} from '@semester/rules';
import { dateOf, escapeText as esc, hoursText as h, intervalOf, kindOf, kinds, monthDay, spanText } from './display';

type Week = ReturnType<typeof assessWeek>;
const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
export type Filter = 'all' | 'active' | 'draft' | 'ignored';
const filters: Record<Filter, string> = { all: '全部', active: '已确认', draft: '待确认', ignored: '已忽略' };

function statusOf(item: CalendarItem): Exclude<Filter, 'all'> {
  return item.status === 'ignored' ? 'ignored' : item.confirmed ? 'active' : 'draft';
}

function toolbar(title: string, sub: string) {
  return `<div class="page-title">
    <div><h1>${title}</h1><p>${sub}</p></div>
    <div class="actions"><button class="secondary" data-action="paste">粘贴通知</button>
    <button class="primary" data-action="add"><b aria-hidden="true">＋</b> 添加事项</button></div>
  </div>`;
}

function row(item: CalendarItem, load?: number) {
  const kind = kindOf(item);
  const state = statusOf(item);
  const interval = intervalOf(item);
  const facts: string[] = [];
  if ('date' in item) {
    facts.push((kind === 'exam' ? '考试日期 ' : '截止 ') + item.date);
    const hours = item.type === 'project_milestone' ? item.estimatedHours : item.estimatedHours ?? config.defaultHours[item.subtype];
    facts.push((kind === 'exam' ? '复习 ' : '预计 ') + h(hours) + ' 小时');
  }
  if (interval) facts.push(spanText(interval));
  facts.push(isMovable(item) ? '可移动' : '固定');
  const action = (name: string, label: string) => `<button class="text-btn" data-action="${name}" data-id="${esc(item.id)}">${label}</button>`;
  return `<article class="item-row">
    <div class="item-content"><div class="item-title"><span class="kind ${kind}">${kinds[kind]}</span>
    <h3>${esc(item.title)}</h3>${state !== 'active' ? `<small class="state">${filters[state]}</small>` : ''}</div>
    <p class="facts">${facts.map(esc).join(' · ')}</p></div>
    <div class="row-end">${load !== undefined ? `<strong>${h(load)} <small>小时</small></strong>` : ''}
    <div class="row-actions">${action('edit', '编辑')}${state === 'draft' ? action('confirm', '确认') : ''}
    ${state === 'ignored' ? action('restore', '恢复') : action('ignore', '忽略')}</div></div>
  </article>`;
}

export function library(items: CalendarItem[], filter: Filter) {
  const shown = items.filter(i => filter === 'all' || statusOf(i) === filter)
    .sort((a, b) => dateOf(a).localeCompare(dateOf(b)) || a.title.localeCompare(b.title, 'zh-CN'));
  return toolbar('事项清单', '管理课程、截止事项、实习与项目里程碑。') + `<section class="panel library">
    <div class="filter-list" aria-label="按状态筛选">${(Object.keys(filters) as Filter[]).map(k => {
      const count = k === 'all' ? items.length : items.filter(i => statusOf(i) === k).length;
      return `<button class="filter" aria-pressed="${k === filter}" data-filter="${k}">${filters[k]} <small>${count}</small></button>`;
    }).join('')}</div>
    ${shown.length ? shown.map(item => row(item)).join('') : `<p class="empty">${filter === 'all' ? '清单还是空的，添加你的第一项安排。' : '此状态下暂无事项。'}</p>`}
  </section>`;
}

function chart(week: Week, selected: string) {
  const ceiling = Math.max(config.dayHours * 1.25, ...week.days.map(d => d.hours * 1.15), 1);
  return `<section class="chart-card" aria-label="每周负荷图">
    <div class="week-total"><span>本周总负荷</span><div><strong>${h(week.hours)}</strong> 小时</div>
      <div class="meter" aria-hidden="true"><i style="width:${Math.min(100, week.hours / config.weekHours * 100)}%"></i></div>
      <small>周负荷阈值 ${h(config.weekHours)} 小时</small>
    </div>
    <div class="plot"><div class="plot-title"><h2>每日负荷</h2><span><i></i>过载日</span></div>
      <div class="columns">${week.days.map((day, i) => `<button class="column ${day.overloaded ? 'over' : ''}"
        data-date="${day.date}" aria-pressed="${day.date === selected}" aria-label="${day.date}，${h(day.hours)} 小时${day.overloaded ? '，过载' : ''}">
        <span class="bar-track"><span class="bar" style="height:${day.hours / ceiling * 100}%"><b>${h(day.hours)}</b></span></span>
        <span class="day-name">${weekdays[i]}</span><small>${Number(day.date.slice(5, 7))}/${Number(day.date.slice(8))}</small>
      </button>`).join('')}</div>
    </div></section>`;
}

function warnings(items: CalendarItem[], week: Week) {
  const sunday = addDays(week.monday, 6);
  const conflicts = findHardConflicts(items).filter(c => c.start < addDays(sunday, 1) + 'T00:00' && c.end > week.monday + 'T00:00');
  const names = new Map(items.map(i => [i.id, esc(i.title)]));
  const notes: string[] = [];
  const note = (title: string, reason: string, basis: string) =>
    `<div class="notice"><strong>${title}</strong><p>${reason}</p><small>${basis}</small></div>`;
  for (const c of conflicts) notes.push(note('硬冲突', c.itemIds.map(id => names.get(id)).join(' 与 '), '重叠时段 ' + spanText(c)));
  for (const d of week.overloadDays) {
    const reasons: string[] = [];
    if (d.byHours) reasons.push(`负荷 ${h(d.hours)} 小时 > ${h(config.dayHours)} 小时`);
    if (d.byCount) reasons.push(`截止事项 ${d.deadlineIds.length} 项 ≥ ${config.dayDeadlines} 项`);
    const basis = d.contributions.map(c => `${names.get(c.itemId)}（${h(c.hours)} 小时）`).join('、');
    notes.push(note(monthDay(d.date) + ' · 日过载', reasons.join('；'), basis));
  }
  if (week.overloaded) {
    const reasons: string[] = [];
    if (week.byHours) reasons.push(`周负荷 ${h(week.hours)} 小时 > ${h(config.weekHours)} 小时`);
    if (week.byDays) reasons.push(`过载 ${week.overloadDays.length} 天 ≥ ${config.weekOverloadDays} 天`);
    notes.push(note('周过载', reasons.join('；'), week.byDays ? '过载日 ' + week.overloadDays.map(d => monthDay(d.date)).join('、') : monthDay(week.monday) + ' 至 ' + monthDay(sunday)));
  }
  return `<section class="panel warning-panel"><div class="panel-head"><h2>负荷提醒</h2><span class="count">${notes.length}</span></div>
    ${notes.length ? notes.join('') : '<p class="clear"><span aria-hidden="true">✓</span> 本周暂无冲突或过载</p>'}
    <details><summary>查看判定规则</summary><p>占用时段重叠即为硬冲突。日负荷超过 ${config.dayHours} 小时，或同日有至少 ${config.dayDeadlines} 项截止事项，判为日过载。</p>
    <p>一周至少 ${config.weekOverloadDays} 天过载，或总负荷超过 ${config.weekHours} 小时，判为周过载。只计算已确认且未忽略的事项。</p></details></section>`;
}

export function overview(items: CalendarItem[], selected: string) {
  const week = assessWeek(items, selected, config);
  const index = week.days.findIndex(d => d.date === selected);
  const day = week.days[index];
  const loads = new Map(day.contributions.map(c => [c.itemId, c.hours]));
  const shown = items.filter(item => {
    if (statusOf(item) !== 'active') return false;
    const slot = intervalOf(item);
    return loads.has(item.id) || (slot && slot.start < addDays(selected, 1) + 'T00:00' && slot.end > selected + 'T00:00');
  }).sort((a, b) => (intervalOf(a)?.start ?? '~').localeCompare(intervalOf(b)?.start ?? '~'));
  return toolbar('每周概览', '查看一周的时间安排与负荷。') + `<div class="week-controls">
    <strong>${week.monday.slice(0, 4)}年${monthDay(week.monday)} — ${monthDay(week.days[6].date)}</strong>
    <div class="week-picker"><button data-action="prev" aria-label="上一周">‹</button><button data-action="today">本周</button><button data-action="next" aria-label="下一周">›</button>
    <input type="date" aria-label="跳转至日期" value="${selected}" max="9999-12-31"></div></div>
    ${chart(week, selected)}
    <div class="detail-grid"><section class="panel"><div class="panel-head"><h2>当日事项</h2><span>${monthDay(selected)} · ${weekdays[index]}</span></div>
    ${shown.length ? shown.map(item => row(item, loads.get(item.id) ?? 0)).join('') : '<div class="empty"><p>这一天还没有已确认的事项。</p><button class="text-btn" data-action="add">＋ 添加事项</button></div>'}
    </section>${warnings(items, week)}</div>`;
}
