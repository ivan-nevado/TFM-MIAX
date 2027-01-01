// The labels of every time axis: whole years ("1995") or months with their year ("mar 2008"), never both on one axis.
// How many there are depends on the months on screen and on the pixels they take.
import { month } from "./format.ts";

export interface Mark { i: number; x: number; t: string }
const MONTHS = [1, 2, 3, 6], YEARS = [1, 2, 5, 10, 20]; // steps on the calendar: 5 falls on 1995, 2000, 2005
const WIDE = { month: 52, year: 29 }, AIR = { month: 8, year: 5 };

/** ``at``: pixel of each point; labels are centred on it and kept between ``lo`` and ``hi``. */
export function timeMarks(months: number[], at: (i: number) => number, lo: number, hi: number): Mark[] {
  const n = months.length;
  if (!n || hi <= lo) return [];
  const count = (m: number) => Math.floor(m / 100) * 12 + (m % 100), yearly = n > 1 && (count(months[n - 1]) - count(months[0])) / (n - 1) >= 12;
  const place = (ids: number[], long: boolean) => { const half = (long ? WIDE.month : WIDE.year) / 2; return ids.map((i) => ({ i, x: Math.max(lo + half, Math.min(hi - half, at(i))), t: long ? month(months[i]) : String(Math.floor(months[i] / 100)) })); };
  const clear = (v: Mark[], long: boolean) => v.every((m, k) => !k || m.x - v[k - 1].x >= (long ? WIDE.month + AIR.month : WIDE.year + AIR.year));
  const ids = months.map((_, i) => i);
  if (!yearly && n <= 37) for (const s of MONTHS) {
    const v = place(ids.filter((i) => ((months[i] % 100) - 1) % s === 0), true);
    if (v.length <= 8 && (v.length > 1 || n === 1) && clear(v, true)) return v;
  }
  // the first month of each year; a first year that starts late has no label of its own
  const starts = ids.filter((i) => (i ? Math.floor(months[i] / 100) !== Math.floor(months[i - 1] / 100) : yearly || months[0] % 100 <= 2));
  for (const s of YEARS) {
    const v = place(starts.filter((i) => Math.floor(months[i] / 100) % s === 0), false);
    if (v.length > 1 && v.length <= (yearly && s === 1 ? 12 : 8) && clear(v, false)) return v;
  }
  const ends = place(n > 1 ? [0, n - 1] : [0], !yearly);
  return clear(ends, !yearly) ? ends : ends.slice(0, 1);
}
