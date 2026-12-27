import { useEffect, useRef } from "react";

// A band of silk drawn with WebGL: a mesh along a curve, twisted, coloured with the brand palette.
const VERT = `
attribute vec2 a; uniform float time, asp, phase, wide, shift; uniform vec2 p0, p1, p2, p3; varying vec2 v; varying float turn;
void main() {
  float t = a.x, k = 1. - t;
  vec2 q0 = p0, q1 = p1 + vec2(sin(time * .23 + phase), cos(time * .19 + phase)) * .035, q2 = p2 + vec2(cos(time * .17 + phase), sin(time * .21 + phase)) * .045, q3 = p3;
  vec2 c = k*k*k*q0 + 3.*k*k*t*q1 + 3.*k*t*t*q2 + t*t*t*q3;
  vec2 d = 3.*k*k*(q1-q0) + 6.*k*t*(q2-q1) + 3.*t*t*(q3-q2);
  c.x *= asp; d.x *= asp;
  vec2 n = normalize(vec2(-d.y, d.x));
  turn = t * 2.7 + phase + sin(time * .16 + phase) * .22;
  float w = wide * (.35 + .65 * t) * cos(turn) + wide * .12;
  c += n * (a.y * w + shift);
  v = vec2(t, a.y * .5 + .5);
  gl_Position = vec4(c.x / asp * 2. - 1., c.y * 2. - 1., 0., 1.);
}`;
const FRAG = `
precision highp float; varying vec2 v; varying float turn; uniform float phase, alpha;
vec3 tone(float u) {
  vec3 pink = vec3(.965,.643,.925), violet = vec3(.329,.2,1.), blue = vec3(.263,.475,1.), cyan = vec3(.11,.776,1.), mint = vec3(.592,.984,.82);
  u = clamp(u, 0., 1.) * 4.;
  vec3 c = mix(mint, cyan, smoothstep(0., 1., u)); c = mix(c, blue, smoothstep(1., 2., u)); c = mix(c, violet, smoothstep(2., 3., u)); return mix(c, pink, smoothstep(3., 4., u));
}
void main() {
  float s = v.y, t = v.x;
  vec3 c = tone(s * .8 + .34 * sin(t * 4.2 + phase * 1.7 + 1.1) + .1);
  float sheen = pow(.5 + .5 * sin(turn * 1.6 + s * 3.4), 3.);
  c = mix(c, vec3(1.), sheen * .42);
  float x = s * 64., line = smoothstep(.5, .12, abs(fract(x) - .5) / max(1., fwidth(x) * 1.2));
  float loose = smoothstep(.62, .95, s);                       // one edge comes apart into threads
  float body = mix(1., line * .75, loose) * smoothstep(0., .03, s) * smoothstep(1., .985, s);
  c = mix(c, c * (.94 + .1 * line), .8);
  float a = body * alpha * smoothstep(0., .12, t);
  gl_FragColor = vec4(c * a, a);
}`;

type P = [number, number];
export interface Band { points: [P, P, P, P]; phase: number; wide: number; shift?: number; alpha?: number }
/** Rises from the bottom to the top right, behind whatever sits on it. */
export const RISING: Band[] = [
  { points: [[0.3, -0.35], [0.62, 0.2], [0.62, 0.75], [1.1, 1.25]], phase: 0.5, wide: 0.36, alpha: 0.6, shift: 0.12 },
  { points: [[0.32, -0.3], [0.62, 0.18], [0.84, 0.45], [1.15, 0.95]], phase: -0.25, wide: 0.32, alpha: 0.95 },
];

export function Ribbon({ bands = RISING, className = "" }: { bands?: Band[]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!, gl = el.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return; // the page reads the same without it
    gl.getExtension("OES_standard_derivatives");
    const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, `#extension GL_OES_standard_derivatives : enable\n${FRAG}`));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const N = 220, mesh = new Float32Array(N * 4 + 4);
    for (let i = 0; i <= N; i++) mesh.set([i / N, -1, i / N, 1], i * 4);
    // across the band the position is linear, so two vertices per step are enough
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const U = { time: u("time"), asp: u("asp"), phase: u("phase"), wide: u("wide"), shift: u("shift"), alpha: u("alpha"), p: ["p0", "p1", "p2", "p3"].map(u) };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const draw = (ms: number) => {
      gl.viewport(0, 0, el.width, el.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(U.time, ms / 1000);
      gl.uniform1f(U.asp, el.width / el.height);
      for (const b of bands) {
        gl.uniform1f(U.phase, b.phase); gl.uniform1f(U.wide, b.wide); gl.uniform1f(U.shift, b.shift ?? 0); gl.uniform1f(U.alpha, b.alpha ?? 1);
        b.points.forEach((p, i) => gl.uniform2f(U.p[i], p[0], p[1]));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (N + 1) * 2);
      }
    };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id = 0, seen = true;
    const loop = (ms: number) => { draw(ms); id = seen && !still ? requestAnimationFrame(loop) : 0; };
    const size = new ResizeObserver(() => {
      const k = Math.min(2, devicePixelRatio || 1);
      el.width = Math.max(1, Math.round(el.clientWidth * k)); el.height = Math.max(1, Math.round(el.clientHeight * k));
      draw(performance.now());
    });
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !id) id = requestAnimationFrame(loop); });
    size.observe(el); view.observe(el);
    return () => { cancelAnimationFrame(id); id = 0; seen = false; size.disconnect(); view.disconnect(); };
  }, [bands]);
  return <canvas ref={ref} className={`ribbon ${className}`} aria-hidden="true" />;
}
