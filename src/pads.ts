import { CircleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, IcosahedronGeometry, SphereGeometry } from 'three'
import { deg, type Pad } from './flight'
import { Kit, type V3 } from './lib/kit'
import { lerp, rng, smooth, TAU } from './lib/math'
import { canvas, M } from './lib/paint'

export const RADIUS = 60
type Paint = (c: CanvasRenderingContext2D, r: () => number) => void

/** Ronde plak landschap. Het doek is 120 bij 120 meter, met (0,0) in het midden en z naar beneden. */
function ground(base: string, spots: [string, number, number, number][], paint: Paint, edge: number) {
  const r = rng(9), S = 1024
  const map = canvas(S, S, (c) => {
    c.fillStyle = base
    c.fillRect(0, 0, S, S)
    for (const [color, n, size, alpha] of spots) {
      c.fillStyle = color
      for (let i = 0; i < n; i++) {
        c.globalAlpha = alpha * (0.4 + r() * 0.6)
        c.beginPath()
        c.ellipse(r() * S, r() * S, size * (0.3 + r()), size * (0.2 + r() * 0.6), r() * 3, 0, TAU)
        c.fill()
      }
    }
    c.globalAlpha = 1
    c.translate(S / 2, S / 2)
    c.scale(S / 120, S / 120)
    paint(c, r)
    c.setTransform(1, 0, 0, 1, 0, 0)
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'
      c.fillRect(r() * S, r() * S, 2, 2)
    }
  })
  const g = new Group()
  const top = new Mesh(new CircleGeometry(RADIUS, 96).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map, roughness: 0.95 }))
  const side = new Mesh(new CylinderGeometry(RADIUS, RADIUS * 0.985, 2.6, 96, 1, true), new MeshStandardMaterial({ color: edge, roughness: 1 }))
  side.position.y = -1.3
  top.receiveShadow = true
  g.add(top, side)
  return g
}
const box = (c: CanvasRenderingContext2D, color: string, x: number, z: number, w: number, d: number) => {
  c.fillStyle = color
  c.fillRect(x - w / 2, z - d / 2, w, d)
}
const disc = (c: CanvasRenderingContext2D, color: string, x: number, z: number, r: number, line = 0) => {
  c.beginPath()
  c.arc(x, z, r, 0, TAU)
  if (line) {
    c.lineWidth = line
    c.strokeStyle = color
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}
const scorch = (c: CanvasRenderingContext2D, x: number, z: number, r: number, a: number) => {
  const g = c.createRadialGradient(x, z, 0, x, z, r)
  g.addColorStop(0, `rgba(30,26,24,${a})`)
  g.addColorStop(1, 'rgba(30,26,24,0)')
  c.fillStyle = g
  c.fillRect(x - r, z - r, r * 2, r * 2)
}

function bushes(k: Kit, n: number, seed: number, size: number, free: (x: number, z: number) => boolean) {
  const r = rng(seed)
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 58, x = Math.cos(a) * d, z = Math.sin(a) * d
    if (!free(x, z)) continue
    const s = size * (0.5 + r())
    k.add(new IcosahedronGeometry(s, 1).scale(1, 0.65 + r() * 0.3, 1), M.leaf, [x, s * 0.4, z], [r(), r() * 6, 0])
  }
}

function sphereTank(k: Kit, x: number, z: number, r: number) {
  k.add(new SphereGeometry(r, 28, 18), M.white, [x, r * 1.35, z])
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    k.rod(M.grey, [x + Math.sin(a) * r * 0.9, 0, z + Math.cos(a) * r * 0.9], [x + Math.sin(a) * r * 0.95, r * 1.3, z + Math.cos(a) * r * 0.95], 0.18, 6)
  }
}
const masts = (k: Kit, at: [number, number][], h: number) => at.forEach(([x, z]) => {
  k.truss(M.tower, { x, z, w: 3, w1: 0.6, y0: 0, y1: h * 0.8, step: 5, r: 0.12, cross: false })
  k.rod(M.white, [x, h * 0.8, z], [x, h, z], 0.22)
})

/** Verhoogd platform van lanceercomplex 39 met een vlammengoot. */
function hill39(k: Kit, top: number) {
  k.loft(M.concrete, [{ y: 0, w: 30, d: 62, n: 30 }, { y: top, w: 19, d: 40, n: 30 }], 48)
  k.box(M.concreteDark, 9, 0.2, 41, [0, top + 0.05, 0])
  // Donkere mond van de goot, voor en achter
  for (const s of [-1, 1]) k.box(M.soot, 9, 13.4, 0.6, [0, top * 0.5, s * 25.5], [s * -0.885, 0, 0]).box(M.concreteDark, 1, 13.6, 1.4, [-5, top * 0.5, s * 25.6], [s * -0.885, 0, 0]).box(M.concreteDark, 1, 13.6, 1.4, [5, top * 0.5, s * 25.6], [s * -0.885, 0, 0])
}

/** Zwenkarm: draait om de toren weg zodra de raket loskomt. */
function swing(g: Group, at: V3, build: (k: Kit) => void) {
  const arm = new Group(), k = new Kit()
  build(k)
  k.build(arm)
  arm.position.set(...at)
  g.add(arm)
  return arm
}

const FLORIDA: [string, number, number, number][] = [['#5f7148', 260, 60, 0.35], ['#8a8c5e', 200, 44, 0.3], ['#44583a', 220, 30, 0.35], ['#a89f7c', 90, 30, 0.35]]

export function padSaturn(): Pad {
  const group = new Group(), k = new Kit()
  group.add(ground('#718055', FLORIDA, (c) => {
    box(c, '#b3ab97', 0, 34, 15, 60)
    for (const x of [-4.6, 4.6]) box(c, '#8f8876', x, 34, 3.6, 60)
    disc(c, '#a5a196', 0, 0, 37)
    scorch(c, 0, 34, 22, 0.55)
    scorch(c, 0, -34, 22, 0.55)
  }, 0x6b5a41))
  hill39(k, 9)
  // Mobiel lanceerplatform op poten
  for (const x of [-15, 15]) for (const z of [-12, 0, 12]) k.box(M.tower, 2, 6, 2, [x * 0.85, 12, z])
  k.box(M.grey, 41, 7.6, 12, [-3, 18.8, 12.5]).box(M.grey, 41, 7.6, 12, [-3, 18.8, -12.5]).box(M.grey, 11, 7.6, 14, [12, 18.8, 0]).box(M.grey, 17, 7.6, 14, [-15, 18.8, 0])
  k.box(M.towerDark, 41.4, 0.5, 37.4, [-3, 15.4, 0]).box(M.soot, 13.2, 0.1, 13.2, [0, 22.55, 0])
  const y = 22.6
  // Rode dienstttoren met hijskraan
  k.truss(M.red, { x: -18.5, z: 0, w: 12, y0: y, y1: y + 104, step: 6.1, r: 0.36, floor: M.rust })
  k.box(M.rust, 3, 104, 3, [-20, y + 52, -1])
  k.box(M.red, 5, 4, 5, [-18.5, y + 107, 0]).bridge(M.red, [-27, y + 109, 0], [2, y + 109, 0], 2.6, 0.26)
  k.rod(M.red, [-18.5, y + 109, 0], [-18.5, y + 121, 0], 0.2)
  k.beam(M.red, [-18.5, y + 116, 0], [0, y + 111.6, 0], 0.2)
  for (const [x, z] of [[-6.4, -6.4], [6.4, -6.4], [-6.4, 6.4], [6.4, 6.4]]) k.box(M.towerDark, 1.8, 4.6, 1.8, [x * 0.86, y + 2.3, z * 0.86])
  sphereTank(k, -42, -26, 6.5)
  sphereTank(k, 42, -28, 5)
  k.rod(M.white, [-42, 1, -20], [-14, 1, -14], 0.4)
  masts(k, [[36, 26]], 26)
  bushes(k, 90, 4, 1.5, (x, z) => Math.hypot(x, z) > 40 && Math.abs(x) > 9)
  k.build(group)
  const arms = [12, 27, 41, 48, 60, 69, 80, 90, 98.5].map((h, i) => swing(group, [-12.6, y + h, i % 2 ? 2 : -2], (q) => {
    const reach = h > 88 ? 10.4 : h > 68 ? 8.8 : 7.3
    q.bridge(i === 8 ? M.white : M.red, [0, 0, 0], [reach, 0, 0], 2, 0.2, 1.6)
    if (i === 8) q.box(M.white, 2.6, 2.8, 2.6, [reach + 0.2, 1, i % 2 ? -2 : 2])
  }))
  return {
    group, mount: y + 0.6, vents: [[0, 5, 30], [0, 5, -30], [0, 5, 30], [0, 5, -30], [14, 20, 10], [-12, 20, 14]],
    update(f) {
      arms.forEach((a, i) => (a.rotation.y = (i % 2 ? -1 : 1) * deg(118) * smooth(i > 6 ? -6 : -0.6, i > 6 ? 0 : 3.2, f.s)))
    },
  }
}

export function padShuttle(): Pad {
  const group = new Group(), k = new Kit()
  group.add(ground('#718055', FLORIDA, (c) => {
    box(c, '#b3ab97', 0, 34, 15, 60)
    for (const x of [-4.6, 4.6]) box(c, '#8f8876', x, 34, 3.6, 60)
    disc(c, '#a5a196', 0, 0, 37)
    scorch(c, 0, 34, 24, 0.5)
    scorch(c, 0, -34, 24, 0.5)
  }, 0x6b5a41))
  hill39(k, 9)
  for (const x of [-13, 13]) for (const z of [-13, 0, 13]) k.box(M.tower, 1.8, 4, 1.8, [x, 11, z])
  k.box(M.grey, 34, 7.6, 14, [0, 16.8, -12]).box(M.grey, 34, 7.6, 10, [0, 16.8, 14]).box(M.grey, 7.4, 7.6, 14, [-13.3, 16.8, 2]).box(M.grey, 7.4, 7.6, 14, [13.3, 16.8, 2])
  k.box(M.towerDark, 34.4, 0.5, 38, [0, 13.4, 0])
  const y = 20.6
  // Vaste dienstttoren met bliksemafleider
  k.truss(M.tower, { x: -24, z: -4, w: 11, y0: 9, y1: y + 62, step: 6.1, r: 0.32, floor: M.towerDark })
  k.box(M.tower, 3, 60, 3, [-25, y + 24, -4])
  k.rod(M.white, [-24, y + 62, -4], [-24, y + 86, -4], 0.75, 12)
  // Watertoren die het platform vlak voor de start onderspuit
  k.rod(M.white, [40, 0, -24], [40, 24, -24], 2, 20).add(new SphereGeometry(6, 28, 18), M.white, [40, 29, -24])
  k.rod(M.white, [40, 1, -24], [18, 12, -8], 0.6)
  sphereTank(k, -42, -28, 6)
  bushes(k, 90, 7, 1.5, (x, z) => Math.hypot(x, z) > 40 && Math.abs(x) > 9)
  k.build(group)
  const access = swing(group, [-18.4, y + 33, -1], (q) => {
    q.bridge(M.tower, [0, 0, 0], [14.5, 0, 6], 2.2, 0.2, 1.8).box(M.white, 2.6, 2.8, 2.6, [15, 1.1, 6.4])
  })
  const beanie = swing(group, [-18.4, y + 54, -4], (q) => q.bridge(M.tower, [0, 0, 0], [17.6, 0, 1.6], 1.8, 0.18, 1.5).lathe(M.white, [[2, 2.2], [2.2, 3], [1.4, 4.6], [0.1, 5]], 18, 1.6, 20))
  // Draaiende dienstbrug, al weggedraaid van de Shuttle
  const rss = swing(group, [-18, 9, 3], (q) => q.truss(M.tower, { x: 0, z: 21, w: 11, d: 14, y0: 14, y1: 50, step: 6, r: 0.28, floor: M.towerDark }).box(M.grey, 9, 30, 11, [0, 33, 21]).truss(M.tower, { x: 0, z: 27, w: 3, y0: 0, y1: 14, step: 4, r: 0.25 }).bridge(M.tower, [0, 46, 2], [0, 46, 14], 3, 0.26))
  rss.rotation.y = deg(-62)
  return {
    group, mount: y + 0.4, vents: [[0, 5, 30], [0, 5, -30], [0, 5, -30], [0, 5, 30], [10, 18, 14]],
    update(f) {
      access.rotation.y = deg(72) * smooth(-10.5, -4, f.s)
      beanie.rotation.y = deg(70) * smooth(-10.5, -3, f.s)
    },
  }
}

const LZ = (c: CanvasRenderingContext2D, x: number, z: number) => {
  disc(c, '#6f6e6a', x, z, 13.5)
  disc(c, '#e8e4d8', x, z, 12.4, 0.7)
  disc(c, '#e8e4d8', x, z, 6, 0.5)
  c.strokeStyle = '#e8e4d8'
  c.lineWidth = 1.1
  c.beginPath()
  c.moveTo(x - 4.4, z - 4.4)
  c.lineTo(x + 4.4, z + 4.4)
  c.moveTo(x + 4.4, z - 4.4)
  c.bezierCurveTo(x + 1, z - 1.6, x - 2.6, z + 2, x - 4.4, z + 4.4)
  c.stroke()
  scorch(c, x, z, 11, 0.45)
}

export const LANDING = { one: [38, 0.4, 16] as V3, two: [-37, 0.4, 24] as V3 }

export function padFalcon(heavy: boolean): Pad {
  const group = new Group(), k = new Kit()
  group.add(ground('#75835a', FLORIDA, (c) => {
    box(c, '#b3ab97', 0, -36, 15, 50)
    disc(c, '#a5a196', 0, -4, 27)
    scorch(c, 0, 24, 20, 0.55)
    LZ(c, LANDING.one[0], LANDING.one[2])
    if (heavy) LZ(c, LANDING.two[0], LANDING.two[2])
  }, 0x6b5a41))
  const top = 9
  k.loft(M.concrete, [{ y: 0, w: 34, d: 44, n: 30, z: -4 }, { y: top, w: 24, d: 30, n: 30, z: -4 }], 48)
  k.box(M.soot, 8, 11, 0.6, [0, top * 0.5, 14.5], [-0.66, 0, 0]).box(M.concreteDark, 1, 11.2, 1.4, [-4.5, top * 0.5, 14.6], [-0.66, 0, 0]).box(M.concreteDark, 1, 11.2, 1.4, [4.5, top * 0.5, 14.6], [-0.66, 0, 0])
  // Lanceertafel met opening, en de reactieframe eronder
  k.box(M.towerDark, 14, 2.4, 3.4, [0, top + 2.6, 5.2]).box(M.towerDark, 14, 2.4, 3.4, [0, top + 2.6, -5.2]).box(M.towerDark, heavy ? 3 : 5, 2.4, 8, [heavy ? 8 : 5, top + 2.6, 0]).box(M.towerDark, heavy ? 3 : 5, 2.4, 8, [heavy ? -8 : -5, top + 2.6, 0])
  for (const x of [-6, 6]) for (const z of [-5, 5]) k.box(M.tower, 1.6, 2, 1.6, [x, top + 0.8, z])
  const y = top + 4
  // Slanke zwarte toren van 39A
  k.truss(M.towerDark, { x: -22, z: -8, w: 9, y0: 2, y1: y + 74, step: 6.1, r: 0.3, floor: M.black })
  k.box(M.black, 8.4, 74, 0.3, [-22, y + 37, -12.2]).box(M.black, 0.3, 74, 8.4, [-26.2, y + 37, -8])
  k.rod(M.white, [-22, y + 74, -8], [-22, y + 94, -8], 0.7, 12)
  // Hangar
  k.box(M.white, 20, 8, 15, [0, 4, -47]).box(M.black, 20.2, 1.2, 15.2, [0, 8, -47])
  sphereTank(k, -40, -24, 5.4)
  for (const x of [22, 26.5, 31]) k.rod(M.white, [x, 2.4, -38], [x, 2.4, -24], 1.8, 18)
  bushes(k, 100, 12, 1.5, (x, z) => Math.hypot(x, z + 4) > 30 && Math.hypot(x - 38, z - 16) > 16 && (!heavy || Math.hypot(x + 37, z - 24) > 16) && !(z < -20 && Math.abs(x) < 34))
  k.build(group)
  // Opbouwarm die naar achteren wegklapt
  const strong = swing(group, [0, top + 2, -5.4], (q) => {
    q.truss(M.white, { w: 3.4, d: 2.2, w1: 2, y0: 0, y1: heavy ? 52 : 50, step: 4.4, r: 0.2, z: -1.2 })
    for (const h of heavy ? [44] : [46]) q.box(M.white, 4.6, 0.7, 2.4, [0, h, 1.4])
  })
  const crew = heavy ? undefined : swing(group, [-17.6, y + 60.4, -5], (q) => q.box(M.white, 15.4, 2.8, 2.4, [7.6, 1.4, 2.4], [0, -0.3, 0]).box(M.black, 15.5, 1, 2.45, [7.6, 1.5, 2.4], [0, -0.3, 0]).box(M.white, 3, 3.2, 3, [15, 1.4, 4.8]))
  return {
    group, mount: y, vents: [[0, 4, 19], [0, 4, 19], [0, 4, 19], [9, 9, 4], [-9, 9, 4]],
    update(f) {
      strong.rotation.x = -deg(1.6) * smooth(-9, -6, f.s) - deg(36) * smooth(-0.2, 3.4, f.s)
      if (crew) crew.rotation.y = deg(95) * smooth(-10.6, -4.5, f.s)
    },
  }
}

export const CATCH = 24
export function padStarship(): Pad {
  const group = new Group(), k = new Kit()
  group.add(ground('#b3a582', [['#c7bb98', 240, 60, 0.4], ['#8f8a66', 160, 34, 0.35], ['#97a07c', 90, 26, 0.3]], (c, r) => {
    // Wadden en zee achterin
    c.fillStyle = '#5b7a80'
    c.beginPath()
    c.moveTo(-60, -60)
    c.lineTo(60, -60)
    c.lineTo(60, -34)
    for (let x = 60; x >= -60; x -= 6) c.lineTo(x, -37 + Math.sin(x * 0.12) * 4 + r() * 2)
    c.fill()
    c.strokeStyle = 'rgba(240,240,230,0.6)'
    c.lineWidth = 0.8
    c.stroke()
    box(c, '#a19f98', 0, 6, 66, 50)
    box(c, '#77756f', 0, 45, 11, 34)
    scorch(c, 0, 6, 30, 0.5)
  }, 0x8a7a58))
  // Lanceertafel boven een stalen plaat met waterkoeling
  const top = 20
  k.box(M.concreteDark, 22, 1.4, 22, [0, 0.7, 0]).box(M.steel, 17, 0.5, 17, [0, 1.6, 0])
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU
    k.rod(M.white, [Math.sin(a) * 9, 0, Math.cos(a) * 9], [Math.sin(a) * 7.2, top - 2, Math.cos(a) * 7.2], 1.1, 14)
  }
  k.lathe(M.towerDark, [[5, top - 3.4], [8.6, top - 3.4], [8.8, top - 0.4], [5.6, top], [5, top - 0.6], [5, top - 3.4]], 0, 0, 32)
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU
    k.box(M.steel, 0.5, 1, 0.8, [Math.sin(a) * 5.1, top + 0.3, Math.cos(a) * 5.1], [0, a, 0])
  }
  // Mechazilla
  const tx = -21, H = 146
  k.truss(M.towerDark, { x: tx, z: 0, w: 12, y0: 0, y1: H, step: 9.1, r: 0.55, floor: M.black })
  k.box(M.black, 4, H - 4, 4, [tx - 1, H / 2, 0]).box(M.towerDark, 9, 5, 9, [tx, H + 2, 0]).rod(M.white, [tx, H + 4, 0], [tx, H + 14, 0], 0.35)
  for (const z of [-4.9, 4.9]) k.box(M.steel, 1.1, H - 12, 1.1, [tx + 6.6, H / 2 + 4, z])
  // Tankpark
  for (const [x, z, h] of [[30, -20, 17], [40, -18, 17], [30, -9, 17], [41, -7, 14], [47, 3, 12]]) k.rod(M.white, [x, 0, z], [x, h, z], 3.7, 24).add(new SphereGeometry(3.7, 24, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.4, 1), M.white, [x, h, z])
  k.rod(M.steel, [30, 1, -14], [8, 1, -4], 0.4).rod(M.steel, [30, 2, -12], [8, 2, -2], 0.4)
  k.box(M.concrete, 24, 3.2, 0.8, [34, 1.6, 6])
  masts(k, [[-44, 24], [44, 26]], 24)
  bushes(k, 40, 31, 0.8, (x, z) => (Math.abs(x) > 36 || z > 34) && z > -28 && Math.abs(x) > 8)
  k.build(group)
  // De vangarmen: twee balken aan een slede
  const cart = new Group(), ck = new Kit()
  ck.box(M.black, 4, 9, 13, [tx + 8, 0, 0])
  ck.build(cart)
  const arm = (s: number) => {
    const a = new Group(), q = new Kit()
    q.bridge(M.black, [0, -2, 0], [21, -1.2, 0], 4, 0.5, 2.2).box(M.steel, 17, 0.7, 1.1, [12, 3.2, -s * 0.9])
    q.build(a)
    a.position.set(tx + 9.6, 0, s * 6)
    cart.add(a)
    return a
  }
  const arms = [arm(1), arm(-1)]
  group.add(cart)
  const quick = swing(group, [tx + 6, top + 74, -3], (q) => q.bridge(M.towerDark, [0, 0, 0], [10.2, 0, 2.4], 3, 0.32, 2))
  return {
    group, mount: top, vents: [[13, 3, 4], [4, 3, 13], [-9, 3, 13], [13, 3, -9], [2, 3, -13], [9, 3, 12]],
    update(f) {
      // Tijdens de start wijd open op vanghoogte, bij de vangst dicht
      const open = 0.14 + 0.62 * smooth(-10, -5, f.s) * (1 - smooth(75.2, 77.6, f.s))
      cart.position.y = lerp(top + 92, top + CATCH + 56.6, smooth(-10, 26, f.s))
      arms[0].rotation.y = -open + 0.13
      arms[1].rotation.y = open - 0.13
      quick.rotation.y = deg(80) * smooth(-3, 1.4, f.s)
    },
  }
}

export function padVostok(): Pad {
  const group = new Group(), k = new Kit()
  group.add(ground('#b8a176', [['#c9b48a', 260, 60, 0.4], ['#9b8658', 200, 40, 0.35], ['#8b8a58', 160, 18, 0.35]], (c) => {
    // De beroemde vlammenkuil van Bajkonoer
    c.fillStyle = 'rgba(74,65,54,0)'
    c.beginPath()
    c.moveTo(-15, 6)
    c.lineTo(15, 6)
    c.lineTo(34, 60)
    c.lineTo(-34, 60)
    c.fill()
    const g = c.createLinearGradient(0, 6, 0, 56)
    g.addColorStop(0, 'rgba(22,18,15,0.96)')
    g.addColorStop(0.5, 'rgba(70,58,44,0.8)')
    g.addColorStop(1, 'rgba(130,108,76,0)')
    c.fillStyle = g
    c.fill()
    box(c, '#a8a296', 0, -14, 44, 42)
    c.strokeStyle = '#5b5348'
    c.lineWidth = 0.5
    for (const x of [-2.2, 2.2]) {
      c.beginPath()
      c.moveTo(x, -60)
      c.lineTo(x, -4)
      c.stroke()
    }
  }, 0x8a7147))
  const y = 13
  // Betonnen platform dat boven de kuil uitsteekt
  k.loft(M.concrete, [{ y: 0, w: 46, d: 40, z: -18, n: 24 }, { y: y - 4, w: 36, d: 32, z: -17, n: 24 }], 48)
  for (const x of [-12.5, 12.5]) k.box(M.concrete, 8, 2.6, 24, [x * 0.98, y - 2.8, 0])
  k.box(M.concrete, 32, 2.6, 7, [0, y - 2.8, -9.4]).box(M.concrete, 32, 2.6, 4, [0, y - 2.8, 10])
  k.box(M.soot, 20, 8, 1, [0, 4.6, 3], [0.45, 0, 0])
  for (const x of [-14, 14]) k.box(M.concrete, 2.4, y - 4, 2.4, [x, (y - 4) / 2, 9])
  k.lathe(M.towerDark, [[5.4, y - 1.6], [7.4, y - 1.6], [7.4, y - 0.4], [5.4, y - 0.4], [5.4, y - 1.6]])
  masts(k, [[-34, 8], [34, 8], [-32, -34], [32, -34]], 40)
  // Spoorwagons met brandstof
  for (const z of [-36, -46]) {
    k.rod(M.olive, [0, 3, z - 4], [0, 3, z + 4], 1.6, 18).box(M.towerDark, 2.6, 0.7, 9, [0, 1.1, z])
  }
  k.box(M.white, 14, 5, 8, [-38, 2.5, -14]).box(M.rust, 14.4, 0.6, 8.4, [-38, 5.2, -14])
  bushes(k, 70, 17, 0.6, (x, z) => Math.abs(x) > 26 || (z < -44 && Math.abs(x) > 6))
  k.build(group)
  // Vier draagarmen die als een tulp openklappen
  const petals = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * TAU, turn = new Group(), arm = new Group(), q = new Kit()
    q.truss(M.tower, { w: 2.4, d: 1.8, w1: 0.8, y0: 0, y1: 17, step: 2.8, r: 0.18 }).box(M.yellow, 1.6, 0.7, 2.2, [0, 17, -0.6]).box(M.towerDark, 3, 3, 3.4, [0, -1.8, 1])
    q.build(arm)
    arm.position.z = 7
    turn.rotation.y = a
    turn.position.y = y - 0.4
    turn.add(arm)
    group.add(turn)
    return arm
  })
  // Onderhoudstorens die al voor de start wegklappen
  const towers = [-1, 1].map((s) => {
    const t = swing(group, [s * 8.6, y - 1, -4], (q) => {
      q.truss(M.tower, { x: s * 1.6, w: 3.4, w1: 2.4, y0: 0, y1: 31, step: 4.4, r: 0.2, floor: M.olive })
      for (const h of [12, 20, 28]) q.box(M.olive, 4.4, 0.3, 4, [-s * 1.4, h, 2])
    })
    t.userData.s = s
    return t
  })
  return {
    group, mount: y, vents: [[0, 4, 14], [0, 3, 24], [0, 4, 16], [0, 3, 30]],
    update(f) {
      petals.forEach((p) => (p.rotation.x = -deg(14.5) + deg(52) * smooth(0.3, 3, f.s)))
      towers.forEach((t) => (t.rotation.z = -t.userData.s * deg(58) * smooth(-10.6, -3.5, f.s)))
    },
  }
}

export function padAriane(): Pad {
  const group = new Group(), k = new Kit()
  group.add(ground('#4f6f3c', [['#3d5c31', 300, 50, 0.45], ['#6b8748', 200, 34, 0.35]], (c) => {
    disc(c, '#a7a297', 0, 0, 32)
    box(c, '#a7a297', 0, -40, 14, 50)
    for (const x of [-3, 3]) box(c, '#6e6a62', x, -40, 0.7, 50)
    for (const x of [-22, 22]) box(c, '#3f3b36', x, 8, 26, 9)
    scorch(c, -30, 8, 20, 0.6)
    scorch(c, 30, 8, 20, 0.6)
  }, 0x7a4b30))
  // Lanceertafel op rails met de vaste mast
  const y = 9
  k.box(M.grey, 26, 5.6, 7, [0, 5.6, -8]).box(M.grey, 26, 5.6, 5, [0, 5.6, 7]).box(M.grey, 4, 5.6, 10, [-11, 5.6, 0]).box(M.grey, 4, 5.6, 10, [11, 5.6, 0]).box(M.towerDark, 26.4, 0.6, 21.4, [0, 2.9, -0.8])
  k.truss(M.white, { x: 0, z: -9.4, w: 5, y0: y, y1: y + 47, step: 5.2, r: 0.26, floor: M.grey })
  k.box(M.white, 4.4, 47, 0.3, [0, y + 23.5, -11.8])
  // Uitlaten van de vlammengoten
  for (const s of [-1, 1]) {
    k.loft(M.concrete, [{ y: 0, w: 14, d: 15, n: 24, z: 8 }, { y: 5, w: 11, d: 12, n: 24, z: 8 }], 40).at([s * 27, 0, 0], 0, () => k.box(M.concrete, 16, 5, 1.6, [0, 2.5, 1.6]).box(M.concrete, 16, 5, 1.6, [0, 2.5, 14.4]).box(M.soot, 16, 0.3, 11, [0, 0.4, 8]))
  }
  masts(k, [[-32, -30], [32, -30], [-30, 34], [30, 34]], 66)
  // Watertoren
  k.rod(M.white, [42, 0, -10], [42, 34, -10], 1.7, 18).lathe(M.white, [[1.7, 32], [6, 37], [6, 42], [0.1, 44]], 42, -10)
  bushes(k, 330, 23, 2.6, (x, z) => Math.hypot(x, z) > 35 && Math.abs(x) > (z < 0 ? 10 : 0) && Math.hypot(x - 42, z + 10) > 7)
  k.build(group)
  const arms = [25, 32].map((h, i) => swing(group, [i ? 2 : -2, y + h, -6.8], (q) => q.bridge(M.white, [0, 0, 0], [0, 0, 4], 1.5, 0.16, 1.3)))
  return {
    group, mount: y + 0.4, vents: [[30, 3, 8], [-30, 3, 8], [30, 3, 8], [-30, 3, 8], [0, 4, 12]],
    update(f) {
      arms.forEach((a, i) => (a.rotation.y = (i ? 1 : -1) * deg(80) * smooth(6.2, 9, f.s)))
    },
  }
}
