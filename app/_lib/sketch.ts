/**
 * Tiny deterministic hand-drawn path generator. Seeded, so the server and the
 * client render identical SVG and hydration never mismatches.
 */

export type Pt = readonly [number, number]

function rng(seed: number) {
  let a = seed * 0x9e3779b1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n: number) => n.toFixed(1)

function stroke(a: Pt, b: Pt, r: () => number, rough: number) {
  const j = () => (r() - 0.5) * 2 * rough
  const mx = (a[0] + b[0]) / 2 + j() * 1.4
  const my = (a[1] + b[1]) / 2 + j() * 1.4
  return `M${f(a[0] + j())} ${f(a[1] + j())}Q${f(mx)} ${f(my)} ${f(b[0] + j())} ${f(b[1] + j())}`
}

/** Open polyline, each segment drawn twice like a pen going over itself. */
export function roughLine(pts: Pt[], seed: number, rough = 1.6, passes = 2) {
  const r = rng(seed)
  let d = ""
  for (let p = 0; p < passes; p++) {
    for (let i = 1; i < pts.length; i++) d += stroke(pts[i - 1], pts[i], r, rough)
  }
  return d
}

export function roughRect(x: number, y: number, w: number, h: number, seed: number, rough = 2.2) {
  return roughLine(
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
      [x, y],
    ],
    seed,
    rough,
  )
}

/** Loose ellipse that overshoots its own start, as a quick pen circle does. */
export function roughEllipse(cx: number, cy: number, rx: number, ry: number, seed: number) {
  const r = rng(seed)
  let d = ""
  for (let p = 0; p < 2; p++) {
    const pts: Pt[] = []
    const start = r() * 0.6 - 2.2
    for (let i = 0; i <= 13; i++) {
      const t = start + (i / 12) * Math.PI * 2
      const k = 1 + (r() - 0.5) * 0.12
      pts.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k])
    }
    d += `M${f(pts[0][0])} ${f(pts[0][1])}`
    for (let i = 1; i < pts.length - 1; i++) {
      const m: Pt = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]
      d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(m[0])} ${f(m[1])}`
    }
  }
  return d
}

/** Closed comic-style starburst. */
export function starburst(cx: number, cy: number, rx: number, ry: number, n: number, seed: number) {
  const r = rng(seed)
  let d = ""
  for (let i = 0; i < n * 2; i++) {
    const t = (i / (n * 2)) * Math.PI * 2
    const k = i % 2 === 0 ? 1 + r() * 0.08 : 0.84 - r() * 0.05
    d += `${i === 0 ? "M" : "L"}${f(cx + Math.cos(t) * rx * k)} ${f(cy + Math.sin(t) * ry * k)}`
  }
  return `${d}Z`
}

/**
 * One smooth pen stroke through every point (Catmull-Rom as cubic beziers).
 * `into` is the last control point: the direction an arrowhead should face.
 */
export function inkSpline(pts: Pt[], seed: number, rough: number): { d: string; into: Pt } {
  const r = rng(seed)
  const j = () => (r() - 0.5) * 2 * rough
  const p = pts.map(([x, y], i): Pt => (i === pts.length - 1 ? [x, y] : [x + j(), y + j()]))
  let d = `M${f(p[0][0])} ${f(p[0][1])}`
  let into = p[0]
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]]
    // Scale each tangent by its own segment, so a long run into a tight curl cannot overshoot.
    const seg = Math.hypot(c[0] - b[0], c[1] - b[1])
    const reach = (from: Pt, to: Pt) => seg / (3 * (Math.hypot(to[0] - from[0], to[1] - from[1]) || 1))
    const k1 = reach(a, c)
    const k2 = reach(b, e)
    const c1: Pt = [b[0] + (c[0] - a[0]) * k1, b[1] + (c[1] - a[1]) * k1]
    into = [c[0] - (e[0] - b[0]) * k2, c[1] - (e[1] - b[1]) * k2]
    d += `C${f(c1[0])} ${f(c1[1])} ${f(into[0])} ${f(into[1])} ${f(c[0])} ${f(c[1])}`
  }
  return { d, into }
}

export function arrowHead(tip: Pt, from: Pt, seed: number, size = 15) {
  const a = Math.atan2(tip[1] - from[1], tip[0] - from[0])
  const wing = (s: number): Pt => [
    tip[0] - Math.cos(a + s) * size,
    tip[1] - Math.sin(a + s) * size,
  ]
  return roughLine([wing(0.48), tip, wing(-0.48)], seed, 0.9)
}

/** Screen position of a voxel-space point. x runs down-right, y down-left, z up. */
export function iso([ox, oy]: Pt, size: number, x: number, y: number, z: number): Pt {
  return [ox + (x - y) * size * 0.87, oy + (x + y) * size * 0.5 - z * size]
}
