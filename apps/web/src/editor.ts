import { defaultConfig, type CalendarItem } from '@semester/rules';
import { dateOf, intervalOf, kindOf, kinds, type Kind } from './display';

interface EditorOptions {
  date: string;
  item?: CalendarItem;
  notification?: boolean;
  onSave: (item: CalendarItem) => void;
}

export function openEditor({ date, item, notification = false, onSave }: EditorOptions) {
  const dialog = document.querySelector<HTMLDialogElement>('#editor')!;
  const hasSource = notification || item?.notificationText !== undefined;
  const heading = item ? '编辑事项' : notification ? '新建通知草稿' : '添加事项';
  dialog.innerHTML = `<form>
    <div class="dialog-head"><h2 id="editor-title">${heading}</h2><button type="button" data-close aria-label="关闭">×</button></div>
    <div class="fields">
      ${hasSource ? '<label>通知原文<textarea name="source" rows="3" required placeholder="在这里粘贴通知内容"></textarea></label>' : ''}
      ${notification ? '<p class="hint">请根据原文填写事项。草稿经确认后才计入负荷。</p>' : ''}
      <label>事项类型<select name="kind">${Object.entries(kinds).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}</select></label>
      <label>事项名称<input name="title" required maxlength="160" placeholder="例如：数据结构期末考试"></label>
      <div class="field-pair">
        <label data-due><span data-date-label>截止日期</span><input type="date" name="date" required max="9999-12-31"></label>
        <label data-estimate><span data-hours-label>预计小时数</span><input type="number" name="hours" min="0" step="any"></label>
      </div>
      <label data-optional class="check"><input type="checkbox" name="timed">填写占用时段（用于检查冲突）</label>
      <div class="field-pair" data-interval>
        <label>开始时间<input type="datetime-local" name="start" required max="9999-12-31T23:59"></label>
        <label>结束时间<input type="datetime-local" name="end" required max="9999-12-31T23:59"></label>
      </div>
      ${notification ? '' : '<label>确认状态<select name="confirmed"><option value="yes">已确认</option><option value="no">待确认</option></select></label>'}
      <p class="form-error" role="alert"></p>
    </div>
    <div class="form-actions"><button type="button" class="secondary" data-close>取消</button><button class="primary">${notification ? '保存草稿' : '保存事项'}</button></div>
  </form>`;
  const form = dialog.querySelector('form')!;
  const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const type = input('kind');
  type.value = item ? kindOf(item) : notification ? 'homework' : 'course';
  input('title').value = item?.title ?? '';
  input('date').value = item ? dateOf(item) : date;
  input('hours').value = item && 'estimatedHours' in item ? String(item.estimatedHours ?? '') : '';
  if (hasSource) input('source').value = item?.notificationText ?? '';
  if (!notification) input('confirmed').value = item?.confirmed === false ? 'no' : 'yes';
  const interval = item && intervalOf(item);
  input('start').value = interval?.start ?? input('date').value + 'T09:00';
  input('end').value = interval?.end ?? input('date').value + 'T10:00';
  input('timed').checked = Boolean(interval);

  function enable(section: string, enabled: boolean) {
    const el = form.querySelector<HTMLElement>('[data-' + section + ']')!;
    el.hidden = !enabled;
    el.querySelectorAll('input').forEach(field => { field.disabled = !enabled; });
  }
  function syncFields() {
    const k = type.value as Kind;
    const fixed = k === 'course' || k === 'internship_shift';
    const optional = k === 'activity' || k === 'exam';
    enable('due', !fixed);
    enable('estimate', !fixed);
    enable('optional', optional);
    enable('interval', fixed || (optional && input('timed').checked));
    input('hours').required = k === 'project_milestone';
    input('hours').placeholder = k in defaultConfig.defaultHours
      ? '默认 ' + defaultConfig.defaultHours[k as keyof typeof defaultConfig.defaultHours] + ' 小时' : '请填写';
    form.querySelector('[data-date-label]')!.textContent = k === 'exam' ? '考试日期' : '截止日期';
    form.querySelector('[data-hours-label]')!.textContent = k === 'exam' ? '复习小时数' : '预计小时数';
    input('start').setCustomValidity('');
    input('end').setCustomValidity('');
  }
  let previousDate = input('date').value;
  input('date').onchange = () => {
    const date = input('date').value;
    if (!date) return;
    for (const name of ['start', 'end']) {
      const field = input(name);
      if (field.value.slice(0, 10) === previousDate) field.value = date + field.value.slice(10);
    }
    previousDate = date;
  };
  type.onchange = syncFields;
  input('timed').onchange = syncFields;
  form.oninput = () => {
    for (const name of ['start', 'end', 'title', ...(hasSource ? ['source'] : [])]) input(name).setCustomValidity('');
  };
  form.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(button => {
    button.onclick = () => dialog.close();
  });
  form.onsubmit = event => {
    event.preventDefault();
    const title = input('title').value.trim();
    const source = hasSource ? input('source').value.trim() : undefined;
    if (!title) input('title').setCustomValidity('请输入事项名称。');
    if (hasSource && !source) input('source').setCustomValidity('请粘贴通知原文。');
    const interval = input('start').disabled ? undefined : { start: input('start').value, end: input('end').value };
    if (interval && interval.end <= interval.start) input('end').setCustomValidity('结束时间须晚于开始时间。');
    if (type.value === 'exam' && interval && interval.start.slice(0, 10) !== input('date').value) {
      input('start').setCustomValidity('考试开始时间须在考试日期当天。');
    }
    if (!form.reportValidity()) return;
    const base = {
      id: item?.id ?? crypto.randomUUID(), title,
      status: item?.status ?? 'active', confirmed: !notification && input('confirmed').value === 'yes',
      ...(source ? { notificationText: source } : {})
    };
    const k = type.value as Kind;
    const date = input('date').value;
    const hours = input('hours').value === '' ? undefined : input('hours').valueAsNumber;
    let next: CalendarItem;
    if (k === 'course' || k === 'internship_shift') next = { ...base, type: k, interval: interval! };
    else if (k === 'project_milestone') next = { ...base, type: k, date, estimatedHours: hours! };
    else next = { ...base, type: 'deadline', subtype: k, date, estimatedHours: hours, ...(interval ? { interval } : {}) };
    try {
      onSave(next);
      dialog.close();
    } catch {
      form.querySelector('.form-error')!.textContent = '保存失败，请检查浏览器存储权限或可用空间。';
    }
  };
  syncFields();
  dialog.showModal();
  input(hasSource ? 'source' : 'title').focus();
}
