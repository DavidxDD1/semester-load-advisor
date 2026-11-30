import assert from 'node:assert/strict';
import test from 'node:test';
import { assessDay, assessWeek, defaultConfig, isMovable } from '../src/index.ts';

const base = { confirmed: true, status: 'active', title: '测试事项' };

test('跨周日午夜的实习班次按上海日期拆分时长', () => {
  const shift = { ...base, id: '夜班', type: 'internship_shift',
    interval: { start: '2026-12-06T22:30', end: '2026-12-07T02:00' } };
  assert.equal(assessWeek([shift], '2026-12-06', defaultConfig).hours, 1.5);
  assert.equal(assessWeek([shift], '2026-12-07', defaultConfig).hours, 2);
});

test('配置默认值、手动零小时与里程碑估时分别生效，报告可追溯到事项', () => {
  const date = '2026-12-06';
  const exam = { ...base, type: 'deadline', subtype: 'exam', date, id: '考试' };
  const homework = { ...base, type: 'deadline', subtype: 'homework', date, id: '免做', estimatedHours: 0 };
  const project = { ...base, type: 'project_milestone', date, id: '项目', estimatedHours: 3.5 };
  const config = { ...defaultConfig, dayHours: 6, dayDeadlines: 2, defaultHours: { ...defaultConfig.defaultHours, exam: 2.5 } };
  const day = assessDay([exam, homework, project], date, config);
  assert.deepEqual(day.contributions, [{ itemId: '考试', hours: 2.5 }, { itemId: '免做', hours: 0 }, { itemId: '项目', hours: 3.5 }]);
  assert.deepEqual(day.deadlineIds, ['考试', '免做']);
  assert.equal(day.hours, 6);
  assert.equal(day.byHours, false);
  assert.equal(day.byCount, true);
  assert.equal(isMovable(project), true);
});
