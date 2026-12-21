// The tuned GBM in the browser: predictions, exact TreeSHAP (path dependent, as LightGBM's
// pred_contrib) and the split of the multiple in its own units. Checked against Python in test/.

export type Target = "lnm2b" | "lnv2a" | "lnv2s";
export const TARGETS: Target[] = ["lnm2b", "lnv2a", "lnv2s"];

/** Trees as flat arrays (relval.serving.export.compact). */
export interface Trees {
  start: number[]; f: number[]; t: number[]; l: number[]; r: number[]; v: number[]; n: number[];
  d: number[]; m: number[]; cats: Record<string, number[]>;
}

function goLeft(T: Trees, i: number, x: number): boolean {
  const set = T.cats[i];
  if (set) return !Number.isNaN(x) && x >= 0 && set.includes(Math.trunc(x));
  const missing = T.m[i];
  if (Number.isNaN(x)) {
    if (missing === 2) return T.d[i] === 1;
    x = 0;
  }
  if (missing === 1 && Math.abs(x) <= 1e-35) return T.d[i] === 1;
  return x <= T.t[i];
}

export function predict(T: Trees, x: ArrayLike<number>): number {
  let sum = 0;
  for (const s of T.start) {
    let i = s;
    while (T.f[i] >= 0) i = s + (goLeft(T, i, x[T.f[i]]) ? T.l[i] : T.r[i]);
    sum += T.v[i];
  }
  return sum;
}

/** Expected prediction over the training rows (the SHAP base value). */
export function baseValue(T: Trees): number {
  let sum = 0;
  T.start.forEach((s, k) => {
    const end = k + 1 < T.start.length ? T.start[k + 1] : T.f.length;
    let e = 0;
    for (let i = s; i < end; i++) if (T.f[i] < 0) e += T.v[i] * T.n[i];
    sum += e / Math.max(1, T.n[s]);
  });
  return sum;
}

const D = 48; // deeper than any tree here (at most 31 leaves)
const pf = new Int32Array((D * (D + 1)) / 2);
const pz = new Float64Array(pf.length), po = new Float64Array(pf.length), pw = new Float64Array(pf.length);

/** SHAP value of every input. Sums to predict() - baseValue(). */
export function shap(T: Trees, x: ArrayLike<number>, nFeatures: number): Float64Array {
  const phi = new Float64Array(nFeatures);
  const extend = (o: number, depth: number, z: number, one: number, f: number) => {
    pf[o + depth] = f; pz[o + depth] = z; po[o + depth] = one; pw[o + depth] = depth === 0 ? 1 : 0;
    for (let i = depth - 1; i >= 0; i--) {
      pw[o + i + 1] += (one * pw[o + i] * (i + 1)) / (depth + 1);
      pw[o + i] = (z * pw[o + i] * (depth - i)) / (depth + 1);
    }
  };
  const unwind = (o: number, depth: number, k: number) => {
    const one = po[o + k], z = pz[o + k];
    let next = pw[o + depth];
    for (let i = depth - 1; i >= 0; i--) {
      if (one !== 0) {
        const tmp = pw[o + i];
        pw[o + i] = (next * (depth + 1)) / ((i + 1) * one);
        next = tmp - (pw[o + i] * z * (depth - i)) / (depth + 1);
      } else pw[o + i] = (pw[o + i] * (depth + 1)) / (z * (depth - i));
    }
    for (let i = k; i < depth; i++) { pf[o + i] = pf[o + i + 1]; pz[o + i] = pz[o + i + 1]; po[o + i] = po[o + i + 1]; }
  };
  const unwoundSum = (o: number, depth: number, k: number) => {
    const one = po[o + k], z = pz[o + k];
    let next = pw[o + depth], total = 0;
    for (let i = depth - 1; i >= 0; i--) {
      if (one !== 0) {
        const tmp = (next * (depth + 1)) / ((i + 1) * one);
        total += tmp;
        next = pw[o + i] - (tmp * z * (depth - i)) / (depth + 1);
      } else total += (pw[o + i] / z) * ((depth + 1) / (depth - i));
    }
    return total;
  };
  const walk = (s: number, i: number, parent: number, depth: number, z: number, one: number, f: number) => {
    const o = parent + depth; // each level keeps its own copy of the path
    for (let j = 0; j < depth; j++) {
      pf[o + j] = pf[parent + j]; pz[o + j] = pz[parent + j]; po[o + j] = po[parent + j]; pw[o + j] = pw[parent + j];
    }
    extend(o, depth, z, one, f);
    if (T.f[i] < 0) {
      for (let k = 1; k <= depth; k++) phi[pf[o + k]] += unwoundSum(o, depth, k) * (po[o + k] - pz[o + k]) * T.v[i];
      return;
    }
    const left = goLeft(T, i, x[T.f[i]]);
    const hot = s + (left ? T.l[i] : T.r[i]), cold = s + (left ? T.r[i] : T.l[i]);
    let iz = 1, io = 1, d = depth;
    for (let k = 1; k <= depth; k++) {
      if (pf[o + k] === T.f[i]) { iz = pz[o + k]; io = po[o + k]; unwind(o, depth, k); d = depth - 1; break; }
    }
    walk(s, hot, o, d + 1, (iz * T.n[hot]) / T.n[i], io, T.f[i]);
    walk(s, cold, o, d + 1, (iz * T.n[cold]) / T.n[i], 0, T.f[i]);
  };
  for (const s of T.start) if (T.f[s] >= 0) walk(s, s, 0, 0, 1, 1, -1);
  return phi;
}

const gauss = new Map<number, [Float64Array, Float64Array]>();
function legendre(n: number): [Float64Array, Float64Array] {
  const hit = gauss.get(n);
  if (hit) return hit;
  const x = new Float64Array(n), w = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5)), dp = 1;
    for (let it = 0; it < 100; it++) {
      let p0 = 1, p1 = 0;
      for (let j = 0; j < n; j++) { const p2 = p1; p1 = p0; p0 = ((2 * j + 1) * z * p1 - j * p2) / (j + 1); }
      dp = (n * (z * p0 - p1)) / (z * z - 1);
      const step = p0 / dp;
      z -= step;
      if (Math.abs(step) < 1e-15) break;
    }
    x[i] = 0.5 * (z + 1); w[i] = 1 / ((1 - z * z) * dp * dp);
  }
  gauss.set(n, [x, w]);
  return [x, w];
}

/** Contributions in units of the multiple: they add up to exp(base + sum phi) - exp(base).
 * Shapley value of the product of factors exp(phi) (docs/experiments/explainability.md). */
export function inMultiples(phi: ArrayLike<number>, base: number): Float64Array {
  const out = new Float64Array(phi.length);
  const on: number[] = [];
  for (let i = 0; i < phi.length; i++) if (phi[i] !== 0) on.push(i);
  if (!on.length) return out;
  const [t, w] = legendre(Math.ceil(on.length / 2) + 1);
  const a1 = on.map((i) => Math.expm1(phi[i]));
  const acc = new Float64Array(on.length);
  for (let q = 0; q < t.length; q++) {
    let total = 0;
    for (const a of a1) total += Math.log1p(t[q] * a);
    const g = w[q] * Math.exp(total);
    for (let k = 0; k < on.length; k++) acc[k] += g / (1 + t[q] * a1[k]);
  }
  on.forEach((i, k) => { out[i] = Math.exp(base) * a1[k] * acc[k]; });
  return out;
}
