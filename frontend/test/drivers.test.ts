import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { EXAMPLE, nearby, readCross, reading, split, splitOf } from "../src/lib/drivers.ts";
import { CROSS } from "../src/views/crossMonths.ts";

const near = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const file = readFileSync(new URL("../src/views/crossMonths.bin", import.meta.url));
const c = readCross(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, CROSS);
const show = { x: (v: number) => v.toFixed(2), dx: (v: number) => v.toFixed(2), dp: (v: number) => (v * 100).toFixed(0), p: (v: number) => (v * 100).toFixed(0) };
const say = (s: ReturnType<typeof splitOf>, from = 201001, to = 201912, n: [number, number] = [3000, 3000], apart = 119, leads = true) => reading(s, "P/VC", from, to, n, apart, leads, show);

test("the numbers written in the example are the ones the formula gives", () => {
  near(EXAMPLE.firms.turns, 0.45, 0.005); near(EXAMPLE.valuation.turns, 0.55, 0.005); near(EXAMPLE.turns, 1);
  // and here the plain average of both ways gives the same
  near((2.4 - 2 + (3 - 2.5)) / 2, 0.45); near((2.5 - 2 + (3 - 2.4)) / 2, 0.55);
});

test("any two months of any multiple: the effects add up, in logs, turns and percent, and keep their signs", () => {
  assert.equal(c.months.length, 360); assert.equal(c.months[0], 199001); assert.equal(c.months[359], 201912);
  for (let t = 0; t < 3; t++) for (let s = 0; s < 360; s += 7) for (let e = s; e < 360; e += 11) {
    const x = split(c, t, s, e), back = split(c, t, e, s);
    near(x.firms.log + x.valuation.log, x.log); near(x.firms.turns + x.valuation.turns, x.end - x.start); near(x.firms.points + x.valuation.points, x.points);
    near(x.firms.log, -back.firms.log); near(x.valuation.turns, -back.valuation.turns);
    assert.ok(x.firms.turns * x.firms.log >= 0 && x.valuation.turns * x.valuation.log >= 0);
    if (x.share != null) { assert.ok(x.share > 0 && x.share < 1); near(x.share, x.valuation.turns / x.turns, 1e-6); }
    if (s === e) assert.deepEqual([x.log, x.firms.turns, x.valuation.turns], [0, 0, 0]);
  }
});

test("the multiple of the model is close to the one of the market", () => {
  for (let t = 0; t < 3; t++) c.months.forEach((_, i) => near(c.g(t, i, i), c.observed[t][i], 0.1));
});

test("the conclusion talks about the period and the effect on screen", () => {
  const up = say(splitOf(0.5, 0.55, 0.8, 0.85));
  assert.match(up.title, /sube sobre todo por el efecto valoración/); assert.match(up.text, /enero de 2010 y diciembre de 2019/); assert.match(up.text, /el 86 del cambio es efecto valoración/);
  assert.deepEqual(up.warnings, []);
  assert.match(say(splitOf(0.5, 0.2, 0.45, 0.15)).title, /baja sobre todo por el efecto fundamentales/);
  assert.match(say(splitOf(0.5, 0.7, 0.7, 0.9)).title, /por los dos efectos, en partes parecidas/);
  assert.match(say(splitOf(0.5, 0.4, 0.9, 0.8)).title, /sube por el efecto valoración, aunque el efecto fundamentales va en contra/);
  assert.match(say(splitOf(0.5, 0.51, 0.9, 0.91)).title, /casi por completo por el efecto valoración/);
  assert.match(say(splitOf(0.5, 0.2, 0.8, 0.51)).title, /se compensan/);
  assert.match(say(splitOf(0.5, 0.51, 0.52, 0.53)).title, /apenas cambia en este periodo/);
});

test("the first month matters when the market moved around it", () => {
  const at = (m: number) => c.months.indexOf(m), x = nearby(c, 0, at(201001), at(201912))!;
  assert.deepEqual([x.from, x.to], [200907, 201007]); assert.equal(x.leads, false);
  const s = split(c, 0, at(201001), at(201912)); assert.ok(x.valuation[0] <= s.valuation.points && s.valuation.points <= x.valuation[1]);
  assert.equal(nearby(c, 0, 0, 359)!.from, 199001); assert.equal(nearby(c, 0, 100, 110), null);
  assert.match(say(splitOf(0.5, 0.55, 0.8, 0.85), 201001, 201912, [3000, 3000], 119, false).warnings[0], /mes de partida importa/);
});

test("it warns when the split is weak", () => {
  assert.match(say(splitOf(0.5, 0.6, 0.9, 0.8)).warnings[0], /solo orientativo/);
  assert.match(say(splitOf(0.5, 0.55, 0.8, 0.85), 201001, 201003, [3000, 3000], 2).warnings[0], /periodo es corto/);
  assert.match(say(splitOf(0.5, 0.55, 0.8, 0.85), 199001, 201912, [501, 3000]).warnings[0], /enero de 1990 la muestra solo tiene 501/);
});
