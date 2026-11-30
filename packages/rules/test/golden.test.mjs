import assert from 'node:assert/strict';
import test from 'node:test';
import * as rules from '../src/index.ts';

const tue = '2026-12-01';
const base = id => ({ id, title: id, confirmed: true, status: 'active' });
const session = (id, type, date, from, to) => ({
  ...base(id), type, interval: { start: date + 'T' + from, end: date + 'T' + to }
});
const course = session('课程', 'course', tue, '10:00', '12:00');
const shift = session('实习', 'internship_shift', tue, '10:00', '18:00');

test('1. 周二课程和实习的重叠区间，双方时间固定', () => {
  assert.deepEqual(rules.findHardConflicts([course, shift]), [{
    itemIds: ['课程', '实习'], start: tue + 'T10:00', end: tue + 'T12:00'
  }]);
  assert.equal(rules.isMovable(course), false);
  assert.equal(rules.isMovable(shift), false);
});

const due = (id, subtype, date, estimatedHours) => ({
  ...base(id), type: 'deadline', subtype, date, estimatedHours
});
const config = rules.defaultConfig;
const sixHours = session('长课', 'course', tue, '08:00', '14:00');

test('2. 六小时课程加作业正好十小时，再加活动才过载', () => {
  const items = [sixHours, due('作业', 'homework', tue)];
  assert.equal(rules.loadHoursOnDate(items, tue, config), 10);
  assert.equal(rules.isOverloadDay(items, tue, config), false);
  items.push(due('活动', 'activity', tue));
  assert.equal(rules.loadHoursOnDate(items, tue, config), 12);
  assert.equal(rules.isOverloadDay(items, tue, config), true);
});

test('3. 三个活动共六小时也触发截止事项数量规则', () => {
  const items = ['甲', '乙', '丙'].map(id => due(id, 'activity', tue));
  assert.equal(rules.loadHoursOnDate(items, tue, config), 6);
  assert.equal(rules.isOverloadDay(items, tue, config), true);
});

test('4. 一个自然周有两个过载日即过载，前后两周独立', () => {
  const items = [due('周一', 'homework', '2026-11-30', 11), due('周日', 'homework', '2026-12-06', 11)];
  assert.equal(rules.isOverloadWeek(items, tue, config), true);
  assert.equal(rules.isOverloadWeek(items, '2026-12-07', config), false);
  assert.equal(rules.isOverloadWeek(items, '2026-11-29', config), false);
});

test('5. 仅一天过载，全周五十一小时也触发周过载', () => {
  const items = [11, 10, 10, 10, 10].map((hours, i) =>
    due('作业' + i, 'homework', '2026-12-0' + (i + 1), hours));
  assert.equal(rules.isOverloadWeek(items.slice(0, 4), tue, config), false);
  assert.equal(rules.isOverloadWeek(items, tue, config), true);
  assert.equal(rules.isOverloadWeek(items, tue, { ...config, weekHours: 51 }), false);
});

test('6. 考试占时但只计八小时复习，与四小时课程合计十二小时', () => {
  const thu = '2026-12-03';
  const exam = { ...due('考试', 'exam', thu), interval: { start: thu + 'T14:00', end: thu + 'T16:00' } };
  const lecture = session('课程', 'course', thu, '12:00', '16:00');
  assert.equal(rules.loadHoursOnDate([exam, lecture], thu, config), 12);
  assert.equal(rules.isOverloadDay([exam, lecture], thu, config), true);
  assert.equal(rules.findHardConflicts([exam, lecture]).length, 1);
  assert.deepEqual([exam, lecture, due('作业', 'homework', thu)].filter(rules.isMovable).map(i => i.id), ['作业']);
});

test('7. 周五晚活动占时、可移动，负荷采用两小时活动默认值', () => {
  const fri = '2026-12-04';
  const activity = { ...due('活动', 'activity', fri), interval: { start: fri + 'T19:00', end: fri + 'T21:00' } };
  const lecture = session('课程', 'course', fri, '17:00', '19:00');
  assert.deepEqual(rules.findHardConflicts([activity, lecture]), []);
  assert.equal(rules.loadHoursOnDate([activity], fri, config), 2);
  assert.equal(rules.isMovable(activity), true);
  assert.equal(rules.findHardConflicts([activity, session('晚课', 'course', fri, '20:00', '22:00')]).length, 1);
});

test('8. 未确认通知不参与冲突、时长、截止数量或周过载计算', () => {
  const drafts = [shift, ...['甲', '乙', '丙'].map(id => due(id, 'exam', tue, 20))]
    .map(item => ({ ...item, confirmed: false }));
  const items = [course, ...drafts];
  assert.deepEqual(rules.findHardConflicts(items), []);
  assert.equal(rules.loadHoursOnDate(items, tue, config), 2);
  assert.equal(rules.isOverloadDay(items, tue, config), false);
  assert.equal(rules.isOverloadWeek(items, tue, config), false);
});

test('9. 已忽略事项不参与计算；改期后仅新时段生效', () => {
  const ignored = [shift, ...['甲', '乙', '丙'].map(id => due(id, 'exam', tue, 20))]
    .map(item => ({ ...item, status: 'ignored' }));
  const items = [course, ...ignored];
  assert.deepEqual(rules.findHardConflicts(items), []);
  assert.equal(rules.loadHoursOnDate(items, tue, config), 2);
  assert.equal(rules.isOverloadDay(items, tue, config), false);
  assert.equal(rules.isOverloadWeek(items, tue, config), false);
  const wed = '2026-12-02';
  const original = { ...due('讲座', 'activity', tue), interval: course.interval };
  assert.equal(rules.findHardConflicts([course, original]).length, 1);
  const moved = { ...original, date: wed, interval: { start: wed + 'T11:00', end: wed + 'T12:00' } };
  assert.deepEqual(rules.findHardConflicts([course, moved]), []);
  assert.equal(rules.loadHoursOnDate([course, moved], tue, config), 2);
  assert.equal(rules.loadHoursOnDate([course, moved], wed, config), 2);
});
