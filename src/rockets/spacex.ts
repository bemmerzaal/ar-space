import { Group, Mesh, SphereGeometry } from 'three'
import { deg, Part, type Vehicle } from '../flight'
import { Kit, type V3 } from '../lib/kit'
import { TAU } from '../lib/math'
import { M, skin } from '../lib/paint'

const R9 = 1.83
const ring = (n: number, r: number, y: number, x = 0, z = 0, off = 0): V3[] => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * TAU + off
  return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]
})

/** Rooster dat de trap op de terugweg stuurt. Scharniert onderaan. */
function gridFin(w: number, h: number, mat = M.dark) {
  const k = new Kit(), n = 5
  for (let i = 0; i <= n; i++) {
    k.box(mat, 0.07, h, 0.34, [(i / n - 0.5) * w, h / 2, 0])
    k.box(mat, w, 0.07, 0.34, [0, (i / n) * h, 0])
  }
  k.box(mat, w * 0.3, 0.3, 0.5, [0, -0.1, 0])
  return k.build()
}

function legs(p: Part, x = 0) {
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4
    const hinge = new Group(), k = new Kit(), turn = new Group()
    k.plate(M.black, [[-0.95, 0], [0.95, 0], [0.35, 9.6], [-0.35, 9.6]], 0.36)
    k.box(M.grey, 1.1, 0.3, 0.6, [0, 9.6, 0])
    k.build(hinge)
    hinge.userData = { shut: 0, open: deg(118) }
    turn.rotation.y = a
    turn.position.set(x + Math.sin(a) * (R9 + 0.12), 2.6, Math.cos(a) * (R9 + 0.12))
    turn.add(hinge)
    p.add(turn)
    ;(p.moving.legs ??= []).push(hinge)
  }
}

function booster9(p: Part, x: number, o: { nose?: boolean; name: string; sooty: number }) {
  const body = skin('f9-' + o.name, TAU * R9, 38.6, (_, q) => {
    q.fill('#e8e9e9').panels(6.4, 0.07, 4)
    q.sootTo(27, o.sooty)
    q.text(o.name, '#1d2126', 0, 17, 2.9, { turn: true, weight: 800 })
    q.flag(0, 34.4, 1.9)
  })
  p.kit.tube(body, R9, R9, 2.6, 41.2, x)
  // Motorsectie: acht motoren rond een middelste
  p.kit.tube(M.black, R9, R9, 1.3, 2.6, x).tube(M.soot, R9 * 0.98, 0.1, 1.29, 1.3, x)
  const e = [...ring(8, 1.25, 0.1, x), [x, 0, 0] as V3]
  e.forEach(([a, , c]) => p.kit.bell(M.nozzle, a, 0.1, c, 0.46, 1.1, 12))
  p.kit.tube(M.grey, 0.12, 0.12, 3, 40, x + R9 * 0.72, -R9 * 0.72, 6)
  p.engines(e, 0.42, 'kerosine', 48, 1.9)
  p.engines([[x, 0, 0]], 0.5, 'kerosine', 26, 0.75)
  legs(p, x)
  const y = 41.2
  if (o.nose) p.kit.tube(M.black, R9, R9, y, y + 2.6, x).nose(M.white, R9, y + 2.6, y + 8.2, x, 0, 0.1)
  else p.kit.tube(M.black, R9, R9, y, y + 6.5, x)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4
    const fin = gridFin(1.5, 1.9), turn = new Group()
    turn.rotation.y = a
    turn.position.set(x + Math.sin(a) * (R9 + 0.2), y + 0.9, Math.cos(a) * (R9 + 0.2))
    fin.userData = { shut: 0, open: deg(90) }
    turn.add(fin)
    p.add(turn)
    ;(p.moving.fins ??= []).push(fin)
  }
  p.userData.mid = [x, 20, 0]
}

function upper9(p: Part, y: number) {
  const s2 = skin('f9-s2', TAU * R9, 10, (_, q) => q.fill('#ebecec').panels(5, 0.07, 4).text('SPACEX', '#1d2126', 0, 5, 1.7, { turn: true, weight: 800 }))
  p.kit.tube(s2, R9, R9, y, y + 10).lathe(M.dark, [[0.01, y - 0.7], [1.2, y - 0.5], [R9, y]])
  p.kit.bell(M.nozzle, 0, y - 4.2, 0, 1.4, 3.2)
  p.engines([[0, y - 4.2, 0]], 1.3, 'kerosine', 30, 1.4)
}

export function falcon9(): Vehicle {
  const s1 = new Part(), s2 = new Part(), trunk = new Part()
  booster9(s1, 0, { name: 'SPACEX', sooty: 0.62 })
  const y = 47.7
  upper9(s2, y)
  // Dragon: laadruim met zonnecellen aan één kant, daarboven de capsule
  const t = y + 10
  s2.kit.tube(M.white, R9, 2, t, t + 0.5)
  const cells = skin('trunk', TAU * 2, 3.7, (_, q) => {
    q.fill('#eceded').rect('#141a26', 0.2, 0.2, 6, 3.3)
    for (let i = 0; i < 12; i++) q.rect('#39445c', 0.2 + i * 0.5, 0.2, 0.04, 3.3)
  }, { roughness: 0.35 })
  trunk.kit.tube(cells, 2, 2, t + 0.5, t + 4.2, 0, 0, 40)
  for (const a of [0.3, 0.8, 1.3, 1.8]) trunk.kit.box(M.white, 0.12, 3.4, 1.1, [Math.sin(a * Math.PI) * 2.4, t + 2.2, Math.cos(a * Math.PI) * 2.4], [0, a * Math.PI + Math.PI, 0])
  const cap = skin('dragon', TAU * 2, 4.6, (_, q) => {
    q.fill('#f1f2f2').band('#2a2d31', 0, 0.35)
    for (const x of [-4.2, -1.4, 1.4, 4.2]) q.rect('#101418', x - 0.32, 1.5, 0.64, 0.85)
    q.text('DRAGON', '#1d2126', 0, 0.95, 0.5, { weight: 700 }).flag(0, 2.6, 0.7)
  })
  trunk.kit.lathe(cap, [[1.6, t + 4.2], [2, t + 4.45], [1.98, t + 5], [1.62, t + 6.6], [1.18, t + 7.7]], 0, 0, 44)
  trunk.kit.nose(M.white, 1.18, t + 7.7, t + 9, 0, 0, 0, 0.5)
  return { parts: { s1, s2, dragon: trunk }, height: 66, pivot: y + 9, grow: { from: 47, to: 60, k: 2.6 }, smoke: { color: 0xe9e4dc, trail: 0.32, pad: 0.75 } }
}

/** Rode sportwagen met een pop in ruimtepak, zoals die in 2018 echt de ruimte in ging. */
function roadster(k: Kit, y: number) {
  k.at([0, y, 0], 0, () => {
    k.loft(M.cherry, [{ y: -2, w: 1.2, d: 0.35, z: 0.1 }, { y: -1.8, w: 1.75, d: 0.62, z: 0.05 }, { y: -0.6, w: 1.85, d: 0.72, z: 0.08 }, { y: 0.6, w: 1.8, d: 0.62, z: 0 }, { y: 1.7, w: 1.65, d: 0.5, z: -0.05 }, { y: 2, w: 1.1, d: 0.28, z: -0.05 }])
    k.box(M.glass, 1.35, 0.06, 0.55, [0, 0.45, 0.5], [0.9, 0, 0])
    k.box(M.black, 1.2, 1.2, 0.2, [0, -0.35, 0.36])
    for (const x of [-0.85, 0.85]) for (const v of [-1.25, 1.2]) k.rod(M.black, [x - 0.12, v, -0.2], [x + 0.12, v, -0.2], 0.36, 18)
    k.box(M.white, 0.5, 0.35, 0.65, [-0.35, -0.4, 0.55])
    k.add(new SphereGeometry(0.21, 14, 10), M.white, [-0.35, -0.35, 1.02])
    k.add(new SphereGeometry(0.17, 14, 10), M.glass, [-0.35, -0.28, 1.05])
    k.rod(M.white, [-0.35, -0.2, 0.7], [-0.75, 0.2, 0.55], 0.09)
  })
}

export function falconHeavy(): Vehicle {
  const core = new Part(), left = new Part(), right = new Part(), s2 = new Part(), fa = new Part(), fb = new Part()
  booster9(core, 0, { name: 'FALCON HEAVY', sooty: 0.08 })
  booster9(left, -4.1, { name: 'SPACEX', sooty: 0.55, nose: true })
  booster9(right, 4.1, { name: 'SPACEX ', sooty: 0.55, nose: true })
  for (const x of [-2.05, 2.05]) core.kit.box(M.black, 1.2, 0.6, 0.6, [x, 3.4, 0]).box(M.black, 1.2, 0.4, 0.4, [x, 40.5, 0])
  const y = 47.7
  upper9(s2, y)
  const f = y + 9.2
  s2.kit.lathe(M.white, [[R9, f], [1.5, f + 0.8], [0.9, f + 1.8], [0.9, f + 3]])
  roadster(s2.kit, f + 5.2)
  const paint = skin('fairing', TAU * 2.6, 8, (_, q) => q.fill('#eeefef').panels(4, 0.06, 2).text('SPACEX', '#1d2126', 0, 4, 1.5, { turn: true, weight: 800 }).text('SPACEX', '#1d2126', TAU * 1.3, 4, 1.5, { turn: true, weight: 800 }))
  // Twee schalen, voor en achter
  const half = (p: Part, back: boolean) => {
    const g = new Kit()
    g.tube(M.white, R9 + 0.02, 2.6, f, f + 1.6).tube(paint, 2.6, 2.6, f + 1.6, f + 7.4).nose(M.white, 2.6, f + 7.4, f + 13.1, 0, 0, 0.1, 0.55)
    const all = g.build()
    // Halveer door de driehoeken van de andere kant weg te laten
    for (const m of all.children as Mesh[]) {
      const pos = m.geometry.attributes.position, idx = m.geometry.index!.array, keep: number[] = []
      for (let i = 0; i < idx.length; i += 3) {
        const z = pos.getZ(idx[i]) + pos.getZ(idx[i + 1]) + pos.getZ(idx[i + 2])
        if (back ? z < 0 : z >= 0) keep.push(idx[i], idx[i + 1], idx[i + 2])
      }
      m.geometry.setIndex(keep)
      const inside = m.material === M.white ? M.white : paint
      m.material = inside
    }
    p.add(all)
    p.userData.mid = [0, f + 6, back ? -1.5 : 1.5]
  }
  half(fa, false)
  half(fb, true)
  M.white.side = paint.side = 2
  return { parts: { core, left, right, s2, fa, fb }, height: 70, pivot: f + 2, grow: { from: 58, to: 66, k: 3 }, smoke: { color: 0xe9e4dc, trail: 0.55, pad: 1 } }
}

export function starship(): Vehicle {
  const booster = new Part(), ship = new Part()
  const steel = (key: string, high: number, o: { tiles?: boolean; name?: string }) => skin('ship-' + key, TAU * 4.5, high, (_, q) => {
    q.fill('#c3c8cc')
    // Ringen van 1,83 meter met lasnaden
    for (let y = 0; y < high; y += 1.83) q.band(`rgba(${y % 3.66 < 1.83 ? '255,255,255' : '60,70,82'},0.12)`, y, 1.83).band('rgba(40,46,54,0.35)', y, 0.07)
    for (let i = 0; i < 30; i++) q.rect('rgba(50,58,68,0.12)', (i / 30 - 0.5) * TAU * 4.5, 0, 0.1, high)
    if (o.tiles) {
      // Hitteschild over de helft die straks naar de aarde wijst
      const x0 = 2.6, w = TAU * 4.5 * 0.5
      q.rect('#1a1b1e', x0, 0, w, high)
      for (let y = 0; y < high; y += 0.62) q.rect('rgba(120,124,132,0.16)', x0, y, w, 0.05)
      for (let x = 0; x < w; x += 0.62) q.rect('rgba(120,124,132,0.12)', x0 + x, 0, 0.05, high)
    }
    if (o.name) q.text(o.name, '#23272c', -1.6, high * 0.5, 3, { turn: true, weight: 800 })
  }, { roughness: 0.3, metalness: 0.75, px: 24 })
  const R = 4.5
  // Super Heavy: 72 meter, 33 motoren
  booster.kit.tube(steel('booster', 62, {}), R, R, 4, 66).tube(M.dark, R + 0.15, R + 0.05, 1.6, 4).tube(M.soot, R, 0.1, 1.59, 1.6)
  const e = [...ring(20, 3.9, 0), ...ring(10, 2.45, 0), ...ring(3, 0.95, 0)]
  e.forEach(([x, y, z]) => booster.kit.bell(M.nozzle, x, y, z, 0.62, 1.4, 10))
  booster.engines(e, 0.6, 'methaan', 92, 4.4)
  booster.engines(ring(13, 1.9, 0), 0.6, 'methaan', 46, 2.3)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4
    booster.kit.at([Math.sin(a) * (R + 0.35), 0, Math.cos(a) * (R + 0.35)], a, () => booster.kit.box(M.steel, 1.4, 24, 1, [0, 16, 0]).nose(M.steel, 0.7, 28, 31))
  }
  booster.kit.tube(M.steel, 0.4, 0.4, 4, 66, R + 0.3, 0, 10)
  // Open ring waar de vlammen van het schip doorheen ontsnappen
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, b = ((i + (i % 2 ? 1 : -1)) / 24) * TAU
    booster.kit.beam(M.dark, [Math.sin(a) * 4.4, 66, Math.cos(a) * 4.4], [Math.sin(b) * 4.4, 70.6, Math.cos(b) * 4.4], 0.3)
  }
  booster.kit.tube(M.steel, R, R, 65.6, 66.3).tube(M.steel, R, R, 70.4, 72).lathe(M.steel, [[4.3, 65.8], [3, 67.6], [0.01, 68.6]])
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const fin = gridFin(4.2, 5, M.towerDark), turn = new Group()
    turn.rotation.y = a
    turn.position.set(Math.sin(a) * (R + 0.2), 58.5, Math.cos(a) * (R + 0.2))
    fin.rotation.x = Math.PI / 2
    turn.add(fin)
    booster.add(turn)
  }
  booster.userData.mid = [0, 36, 0]
  // Het schip: 52 meter
  const y = 72
  ship.kit.tube(steel('romp', 38, { tiles: true, name: 'STARSHIP' }), R, R, y, y + 38)
  const tip = steel('neus', 14, { tiles: true })
  ship.kit.nose(tip, R, y + 38, y + 52.1, 0, 0, 0.3, 0.6).tube(M.soot, R, 0.1, y + 0.9, y + 0.91)
  const v = [...ring(3, 2.9, y - 0.6), ...ring(3, 1.1, y - 0.2, 0, 0, Math.PI / 3)]
  v.forEach(([x, q, z], i) => ship.kit.bell(M.nozzle, x, q, z, i < 3 ? 1.2 : 0.62, i < 3 ? 2 : 1.3, 14))
  ship.engines(v, 0.9, 'methaan', 62, 3.4)
  // Kleppen, haaks op het hitteschild. De tegels liggen rechts achter
  const heat = 2.6 / 4.5 + Math.PI / 2
  for (const s of [-1, 1]) {
    const a = heat + s * Math.PI / 2
    ship.kit.at([Math.sin(a) * R, y, Math.cos(a) * R], a - Math.PI / 2, () => {
      ship.kit.plate(M.tile, [[-0.3, 1], [4.6, 1], [4.6, 9], [1.6, 15.5], [-0.3, 16.5]], 0.75)
      ship.kit.tube(M.steel, 0.6, 0.6, 0.6, 17, 0, 0, 12)
    })
    const b = heat + s * 1.18
    ship.kit.at([Math.sin(b) * R * 0.93, y + 38, Math.cos(b) * R * 0.93], b - Math.PI / 2, () => ship.kit.plate(M.tile, [[-0.8, 0.5], [2.7, 0.5], [2.4, 4.6], [-1.1, 7.4]], 0.6))
  }
  return { parts: { booster, ship }, height: 124, pivot: y + 24, grow: { from: 60, to: 70, k: 1.15 }, smoke: { color: 0xf0ece6, trail: 0.22, pad: 1.25 } }
}
