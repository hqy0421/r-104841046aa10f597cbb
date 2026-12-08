import {
  axisToNative, nativeToAxis, requireAxis, requireRule, yearIndexFor,
} from "../chronology/dates.mjs";
import { auditInscription } from "../inscriptions/audit.mjs";
import { calendars, periodsFor } from "../rules/catalog.mjs";

export class Reading {
  constructor(calendar = calendars[0].id, axis = 0) {
    this.calendar = requireRule(calendar).id;
    this.axis = requireAxis(axis);
    this.audit = null;
  }

  get date() {
    return axisToNative(this.axis, this.calendar);
  }

  get comparisons() {
    return calendars.map(rule => axisToNative(this.axis, rule.id));
  }

  switchCalendar(id) {
    this.calendar = requireRule(id).id;
  }

  seekAxis(day) {
    this.axis = requireAxis(day);
  }

  step(delta) {
    this.seekAxis(this.axis + delta);
  }

  seekDate(era, year, period, day) {
    this.seekAxis(nativeToAxis({ calendar: this.calendar, era, year, period, day }));
  }

  periods(era, year) {
    const rule = requireRule(this.calendar);
    return periodsFor(rule, yearIndexFor(rule, era, year));
  }

  selectPeriod(period, day = 1) {
    const { era, year } = this.date;
    this.seekDate(era, year, period, day);
  }

  inspect(inscription) {
    this.audit = auditInscription(inscription);
    return this.audit;
  }

  openInscription() {
    if (this.audit?.axis == null) return false;
    this.seekAxis(this.audit.axis);
    this.switchCalendar(this.audit.date.calendar);
    return true;
  }
}
