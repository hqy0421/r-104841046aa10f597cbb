function period(key, name, days) {
  return Object.freeze({ key, name, days, intercalary: false });
}

function intercalary(key, name, days) {
  return Object.freeze({ key, name, days, intercalary: true });
}

function calendar(rule) {
  return Object.freeze({
    ...rule,
    eras: Object.freeze(rule.eras.map(Object.freeze)),
    months: Object.freeze(rule.months),
    leap: Object.freeze({ ...rule.leap, residues: Object.freeze(rule.leap.residues) }),
  });
}

export const calendars = Object.freeze([
  calendar({
    id: "shore", name: "潮汐历", epoch: 0,
    eras: [{ id: "before", name: "立标前" }, { id: "beacon", name: "灯标纪" }],
    months: [
      period("swell", "起潮", 30), period("foam", "白沫", 28),
      period("shell", "拾贝", 31), period("reef", "露礁", 29),
      period("gull", "归鸥", 30), period("ebb", "落潮", 25),
    ],
    leap: { cycle: 4, residues: [3], after: "foam", period: intercalary("drift", "浮汐", 7) },
    note: "每四年插入一次浮汐。浮汐紧随白沫，拾贝的名称和期内日期不受影响。",
  }),
  calendar({
    id: "prism", name: "棱镜历", epoch: -18,
    eras: [{ id: "dim", name: "初透前" }, { id: "clear", name: "透光纪" }],
    months: [
      period("red", "赤棱", 33), period("gold", "金棱", 27),
      period("green", "翠棱", 34), period("blue", "蓝棱", 38), period("violet", "紫棱", 44),
    ],
    leap: { cycle: 5, residues: [1, 4], extend: "violet", extraDays: 2 },
    note: "五年一轮。轮中第 2、5 年的紫棱有 46 日，其他年份的紫棱有 44 日。",
  }),
  calendar({
    id: "lantern", name: "巡灯历", epoch: 27,
    eras: [{ id: "ember", name: "巡灯前" }, { id: "route", name: "巡灯纪" }],
    months: [
      period("east", "东灯", 42), period("south", "南灯", 43),
      period("west", "西灯", 44), period("north", "北灯", 46),
    ],
    leap: { cycle: 3, residues: [0], after: "north", period: intercalary("watch", "守灯", 3) },
    note: "三年一轮。每轮第一个年末在北灯之后留出三日守灯。",
  }),
]);

const byId = new Map(calendars.map(rule => [rule.id, rule]));

export function ruleFor(id) {
  return byId.get(id);
}

export function modulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

export function periodsFor(rule, yearIndex) {
  if (!rule.leap.residues.includes(modulo(yearIndex, rule.leap.cycle))) return rule.months;
  const leap = rule.leap;
  if (leap.extend) {
    return rule.months.map(month => month.key === leap.extend
      ? { ...month, days: month.days + leap.extraDays }
      : month);
  }
  const insertion = rule.months.findIndex(month => month.key === leap.after) + 1;
  return [...rule.months.slice(0, insertion), leap.period, ...rule.months.slice(insertion)];
}
