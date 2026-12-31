import { Part, type Vehicle } from '../flight'
import { type V3 } from '../lib/kit'
import { TAU } from '../lib/math'
import { M, skin } from '../lib/paint'

export function saturn5(): Vehicle {
  const s1 = new Part(), ring = new Part(), s2 = new Part(), s3 = new Part(), les = new Part()
  const R = 5.03, C = TAU * R
  const low = skin('sic', C, 37, (_, q) => {
    q.fill('#e9eaea').panels(4.5, 0.08, 16)
    q.checks('#17181a', 0, 6.5, 2, 0.5).checks('#17181a', 15.5, 5.5, 2, 1.5).checks('#17181a', 31.5, 5.5, 4)
    for (const x of [0, C / 2]) q.text('USA', '#b1261d', x, 26, 3.1, { stack: true }).text('UNITED', '#b1261d', x + C / 4, 11.2, 1.3, { stack: true })
    q.flag(C / 4, 25, 3).flag(-C / 4, 25, 3)
  })
  s1.kit.tube(low, R, R, 5, 42)
  const f1: V3[] = [[0, 0.3, 0]]
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4, x = Math.sin(a), z = Math.cos(a)
    f1.push([x * 4.6, 0, z * 4.6])
    // Kap over de buitenste motor, met een vin
    s1.kit.lathe(i % 2 ? M.white : M.black, [[2.3, 3.6], [2.25, 5], [1.5, 9], [0.1, 13]], x * 4.4, z * 4.4, 18)
    s1.kit.at([x * 6.4, 0, z * 6.4], a - Math.PI / 2, () => s1.kit.plate(M.white, [[-0.6, 3.4], [2.6, 3.4], [2.6, 5.6], [-0.6, 9]], 0.4))
  }
  f1.forEach(([x, y, z]) => s1.kit.bell(M.nozzle, x, y, z, 1.82, 3.9, 24))
  s1.kit.tube(M.soot, R, 0.1, 4.99, 5)
  s1.engines(f1, 1.7, 'kerosine', 118, 5.6)
  s1.userData.mid = [0, 22, 0]

  ring.kit.tube(skin('tussenring', C, 5.4, (_, q) => q.fill('#e9eaea').checks('#17181a', 0, 5.4, 4, 1).panels(1.8, 0.1, 32)), R, R, 42, 47.4)
  ring.userData.mid = [0, 44.7, 0]
  const mid = skin('sii', C, 19.6, (_, q) => {
    q.fill('#eceded').panels(4.2, 0.07, 12).band('#17181a', 16.8, 0.9)
    for (const x of [0, C / 2]) q.text('USA', '#b1261d', x + C / 4, 9, 3, { stack: true })
    for (const x of [0, C / 2]) q.text('UNITED STATES', '#b1261d', x, 8.5, 1.5, { turn: true })
  })
  s2.kit.tube(mid, R, R, 47.4, 67)
  const cone = skin('siv-ring', TAU * 4.2, 5.8, (_, q) => q.fill('#e9eaea').checks('#17181a', 0, 3.2, 4))
  s2.kit.tube(cone, R, 3.3, 67, 72.8)
  const j2: V3[] = [[0, 44, 0], ...[0, 1, 2, 3].map((i): V3 => [Math.sin(i * TAU / 4) * 2.7, 44, Math.cos(i * TAU / 4) * 2.7])]
  j2.forEach(([x, y, z]) => s2.kit.bell(M.nozzle, x, y, z, 1, 2.4, 16))
  s2.kit.tube(M.soot, R, 0.1, 47.4, 47.5)
  s2.engines(j2, 1, 'waterstof', 70, 4)
  s2.userData.mid = [0, 58, 0]

  const top = skin('sivb', TAU * 3.3, 12.4, (_, q) => {
    q.fill('#eceded').panels(3, 0.07, 10).checks('#17181a', 10.2, 1.3, 1, 0.5).band('#c9cbcc', 11.5, 0.9)
    for (const x of [0, TAU * 1.65]) q.text('USA', '#b1261d', x, 5.6, 2, { stack: true })
  })
  s3.kit.tube(top, 3.3, 3.3, 72.8, 85.2).tube(M.soot, 3.3, 0.1, 72.8, 72.81)
  s3.kit.bell(M.nozzle, 0, 69.4, 0, 1, 2.6)
  s3.engines([[0, 69.4, 0]], 1, 'waterstof', 34, 1.6)
  s3.kit.tube(skin('sla', TAU * 2.7, 8.4, (_, q) => q.fill('#ededec').panels(4.2, 0.12, 4)), 3.3, 1.96, 85.2, 93.6)
  const sm = skin('sm', TAU * 1.96, 5.2, (_, q) => {
    q.fill('#c9cdd1').panels(2.6, 0.12, 6)
    for (const x of [-3.1, 3.1]) q.rect('#f1f2f2', x - 1, 0.5, 2, 4.2)
    q.text('UNITED STATES', '#b1261d', 0, 2.6, 0.55, { turn: true })
  }, { roughness: 0.3, metalness: 0.5 })
  s3.kit.tube(sm, 1.96, 1.96, 93.6, 98.8)
  s3.kit.lathe(M.steel, [[1.96, 98.8], [1.92, 99.2], [0.55, 102.1], [0.4, 102.4]])
  s3.userData.mid = [0, 86, 0]
  // Ontsnappingstoren boven de capsule
  les.kit.lathe(M.white, [[2, 98.9], [1.97, 99.3], [0.62, 102.2], [0.5, 102.4]])
  les.kit.truss(M.white, { w: 1.1, w1: 0.62, y0: 102.2, y1: 105, step: 1, r: 0.09 })
  les.kit.tube(M.white, 0.33, 0.33, 105, 109.4, 0, 0, 14).tube(M.dark, 0.5, 0.33, 105, 105.5, 0, 0, 14).nose(M.white, 0.33, 109.4, 110.6)
  les.engines([[0, 105, 0]], 0.4, 'vast', 9, 0.6)
  les.userData.mid = [0, 104, 0]
  return { parts: { s1, ring, s2, s3, les }, height: 110, pivot: 86, grow: { from: 67, to: 78, k: 1.7 }, smoke: { color: 0xd8cbb8, trail: 0.42, pad: 1.35 } }
}

export function shuttle(): Vehicle {
  const orbiter = new Part(), tank = new Part(), left = new Part(), right = new Part()
  const zt = -2.4
  const foam = skin('foam', TAU * 4.2, 31, (_, q) => {
    q.fill('#b5622c').panels(3.1, 0.06, 6)
    for (let i = 0; i < 60; i++) q.band('rgba(70,30,10,0.05)', 14 + (i % 14) * 0.5, 0.2)
  }, { roughness: 0.95 })
  tank.kit.tube(foam, 4.2, 4.2, 11.5, 42.5, 0, zt).lathe(M.foam, [[0.01, 9.2], [2.6, 9.9], [3.8, 10.8], [4.2, 11.5]], 0, zt)
  tank.kit.lathe(M.foam, [[4.2, 42.5], [4.05, 45.5], [3.5, 48.8], [2.6, 51.8], [1.4, 54.4], [0.5, 55.8], [0.25, 56.2], [0.01, 57]], 0, zt)
  tank.kit.rod(M.foam, [1.6, 12, zt + 3.95], [1.6, 49, zt + 2.6], 0.22)
  tank.userData.mid = [0, 32, zt]
  for (const [p, x] of [[left, -6.25], [right, 6.25]] as const) {
    const paint = skin('srb', TAU * 1.86, 34.5, (_, q) => q.fill('#ecedec').panels(8.6, 0.16, 2).band('#17181a', 31.4, 0.5).text('USA', '#33373c', 0, 24, 1.2, { stack: true }))
    p.kit.tube(paint, 1.86, 1.86, 4.6, 39.1, x, zt).nose(M.white, 1.86, 39.1, 45.5, x, zt, 0.3, 0.75)
    p.kit.lathe(M.white, [[2.6, 1.6], [2.35, 2.6], [1.86, 5]], x, zt).bell(M.soot, x, 0, zt, 1.9, 2.4)
    p.engines([[x, 0, zt]], 1.8, 'vast', 96, 2.6)
    p.userData.mid = [x, 21, zt]
  }
  // Ruimteveer: buik naar de tank, rug naar voren
  const zo = 5.6, k = orbiter.kit
  const hull = skin('orbiter', 18, 33, (c, q) => {
    q.fill('#eef0f0').panels(3.2, 0.06, 0)
    q.rect('#17181b', 5.3, 0, 7.4, 33)
    // Laadruimdeuren
    for (const x of [-2.6, 0, 2.6]) q.rect('rgba(30,34,40,0.4)', x, 8, 0.05, 18)
    for (const y of [8, 12.5, 17, 21.5, 26]) q.rect('rgba(30,34,40,0.3)', -2.6, y, 5.2, 0.06)
    // Ramen
    for (const x of [-1.25, -0.42, 0.42, 1.25]) q.rect('#0d1218', x - 0.33, 28.1, 0.66, 0.75)
    q.text('United States', '#22262b', -4.2, 17, 0.95, { turn: true, weight: 700 }).flag(4.2, 14, 1.6)
    c.globalAlpha = 1
  })
  k.loft(hull, [
    { y: 5, w: 5.4, d: 6, z: zo, n: 4 }, { y: 8, w: 5.4, d: 5.6, z: zo, n: 3.6 }, { y: 27, w: 5.4, d: 5.5, z: zo, n: 3.2 }, { y: 30.5, w: 5.2, d: 5.7, z: zo + 0.1, n: 2.8 },
    { y: 32.6, w: 4.6, d: 4.7, z: zo - 0.3, n: 2.4 }, { y: 35.2, w: 3.6, d: 3.3, z: zo - 0.8, n: 2.2 }, { y: 37, w: 2.2, d: 1.9, z: zo - 1.1, n: 2 }, { y: 37.9, w: 0.7, d: 0.6, z: zo - 1.2, n: 2 }, { y: 38, w: 0.01, d: 0.01, z: zo - 1.2, n: 2 },
  ], 44)
  k.box(M.black, 5.1, 0.3, 5.6, [0, 5, zo])
  for (const s of [-1, 1]) {
    // Dubbele deltavleugel, wit van boven en zwart van onderen
    const wing: [number, number][] = [[0, 6.2], [11.9 * s, 6.2], [11.9 * s, 9.4], [6 * s, 16.5], [2.6 * s, 27], [0, 27]]
    k.plate(M.white, wing, 0.7, [0, 0, zo - 2.05]).plate(M.tile, wing, 0.72, [0, -0.02, zo - 2.42])
    k.loft(M.white, [{ y: 4.4, w: 2, d: 2, z: zo + 2.2, n: 2 }, { y: 7, w: 2.1, d: 2.2, z: zo + 2.4, n: 2 }, { y: 10.4, w: 0.4, d: 0.5, z: zo + 2.3, n: 2 }].map((q) => q)).at([0, 0, 0], 0, () => {})
    k.add(k0(s, zo), M.white)
  }
  // Staartvlak
  k.at([0, 0, zo + 2.4], 0, () => k.plate(M.white, [[0, 6], [0, 12.4], [-7.4, 4.9], [-7.4, 2.4]], 0.5, [0, 0, 0], [0, Math.PI / 2, 0]))
  const ssme: V3[] = [[0, 2.2, zo + 1.5], [-1.35, 2.4, zo - 0.8], [1.35, 2.4, zo - 0.8]]
  ssme.forEach(([x, y, z]) => k.bell(M.nozzle, x, y, z, 1.12, 2.5, 20))
  orbiter.engines(ssme, 1, 'waterstof', 40, 1.9)
  orbiter.userData.mid = [0, 20, zo]
  return { parts: { orbiter, tank, left, right }, height: 57, pivot: 22, grow: { from: 74, to: 84, k: 1.5 }, smoke: { color: 0xf1ece4, trail: 1.7, pad: 1.25 } }
}
import { CylinderGeometry } from 'three'
/** Motorgondel naast het staartvlak. */
const k0 = (s: number, z: number) => new CylinderGeometry(0.35, 1.15, 6, 18).translate(1.75 * s, 7.6, z + 2.3)

export function vostok(): Vehicle {
  const core = new Part(), ship = new Part(), shroud = new Part()
  const parts: Record<string, Part> = { core, ship, shroud }
  const paint = '#7d8474'
  const cone = skin('blok', TAU * 1.34, 14, (_, q) => q.fill(paint).panels(2.6, 0.14, 6).band('#5f6558', 0, 1.4).band('#c9ccc4', 8.4, 0.3), { roughness: 0.6 })
  for (let i = 0; i < 4; i++) {
    const p = new Part(), a = (i / 4) * TAU + Math.PI / 4, x = Math.sin(a), z = Math.cos(a)
    const X = x * 2.55, Z = z * 2.55
    // De zijblokken leunen naar binnen
    p.kit.at([X, 0, Z], a, () => {
      const lean: V3 = [-0.085, 0, 0], g = p.kit
      g.add(cyl(1.34, 0.62, 13.6), cone, [0, 8.5, -0.55], lean).add(cyl(0.62, 0.06, 4), M.olive, [0, 17.25, -1.32], lean)
      g.tube(M.olive, 1.34, 1.34, 0.9, 1.8, 0, 0, 24).tube(M.soot, 1.34, 0.1, 0.89, 0.9)
      for (const u of [-0.5, 0.5]) for (const v of [-0.5, 0.5]) g.bell(M.copper, u, 0, v, 0.36, 0.8, 12)
      g.plate(M.olive, [[0, 0.9], [0.75, 0.9], [0, 3.2]], 0.12, [0, 0, 1.3], [0, -Math.PI / 2, 0])
    })
    const e: V3[] = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([u, v]) => [X + u, 0, Z + v])
    p.engines(e, 0.34, 'kerosine', 40, 1.15)
    p.userData.mid = [X * 0.9, 8, Z * 0.9]
    p.userData.dir = [x, z]
    parts['b' + i] = p
  }
  const body = skin('kern', TAU * 1.3, 17, (_, q) => q.fill(paint).panels(3.4, 0.14, 6).band('#c9ccc4', 12, 0.35).text('ВОСТОК', '#b1261d', 0, 9.6, 0.9, { stack: true }), { roughness: 0.6 })
  core.kit.tube(M.olive, 1.03, 1.03, 1, 11.5).tube(M.olive, 1.03, 1.475, 11.5, 18).tube(body, 1.475, 1.3, 18, 27)
  for (const u of [-0.42, 0.42]) for (const v of [-0.42, 0.42]) core.kit.bell(M.copper, u, 0, v, 0.36, 0.9, 12)
  core.kit.tube(M.soot, 1.03, 0.1, 0.99, 1)
  core.kit.truss(M.olive, { w: 1.7, y0: 27, y1: 28.6, step: 0.8, r: 0.1 })
  core.engines([[0, 0, 0]], 0.9, 'kerosine', 40, 1.1)
  core.userData.mid = [0, 14, 0]
  ship.kit.tube(M.olive, 1.3, 1.3, 28.6, 31.4).tube(M.soot, 1.3, 0.1, 28.6, 28.61).bell(M.copper, 0, 27.6, 0, 0.5, 0.9)
  ship.engines([[0, 27.6, 0]], 0.5, 'kerosine', 13, 0.6)
  // Vostok-capsule: een bol op een dubbele kegel
  ship.kit.lathe(M.steel, [[0.9, 31.4], [1.2, 32.6], [0.7, 33.7]]).add(ball(1.15), M.grey, [0, 34.5, 0])
  for (let i = 0; i < 10; i++) ship.kit.add(ball(0.2), M.gold, [Math.sin(i * TAU / 10) * 1.05, 33.3, Math.cos(i * TAU / 10) * 1.05])
  shroud.kit.tube(skin('kap', TAU * 1.35, 4.4, (_, q) => q.fill('#8b9282').panels(2.2, 0.16, 4).rect('#5a6054', -0.75, 1.5, 1.5, 1.7).text('СССР', '#b1261d', 0, 0.8, 0.8)), 1.35, 1.35, 31.4, 35.8)
  shroud.kit.nose(M.olive, 1.35, 35.8, 38.4, 0, 0, 0.1, 0.65)
  shroud.userData.mid = [0, 35, 0]
  return { parts, height: 38, pivot: 31, grow: { from: 56, to: 68, k: 4 }, smoke: { color: 0xddd3c4, trail: 0.32, pad: 0.75 } }
}
import { SphereGeometry } from 'three'
const ball = (r: number) => new SphereGeometry(r, 24, 16)
const cyl = (r0: number, r1: number, h: number) => new CylinderGeometry(r1, r0, h, 28, 1, true).rotateY(Math.PI)

export function ariane5(): Vehicle {
  const core = new Part(), left = new Part(), right = new Part(), upper = new Part(), fairing = new Part()
  const R = 2.7
  const epc = skin('epc', TAU * R, 24, (_, q) => q.fill('#efefed').panels(4.8, 0.06, 6).text('ariane 5', '#1f3a7a', 0, 13, 2.6, { turn: true, weight: 700 }))
  core.kit.tube(epc, R, R, 6, 30).lathe(M.white, [[1.1, 4], [2.2, 4.8], [R, 6]]).tube(M.dark, R, R, 30, 32.6).bell(M.nozzle, 0, 0, 0, 1.05, 3)
  core.engines([[0, 0, 0]], 1, 'waterstof', 38, 1.3)
  core.userData.mid = [0, 17, 0]
  for (const [p, x] of [[left, -4.4], [right, 4.4]] as const) {
    p.kit.tube(skin('eap', TAU * 1.53, 25, (_, q) => q.fill('#f1f1ef').panels(8.3, 0.16, 2).text('esa', '#1f3a7a', 0, 20, 1.5, { weight: 700 }).text('cnes', '#1f3a7a', 0, 17.6, 1, { weight: 700 })), 1.53, 1.53, 3.6, 28.6, x)
    p.kit.nose(M.white, 1.53, 28.6, 32.4, x, 0, 0.1, 0.7).lathe(M.white, [[1.9, 1.4], [1.7, 3], [1.53, 4]], x).bell(M.soot, x, -0.3, 0, 1.5, 2)
    p.engines([[x, -0.3, 0]], 1.4, 'vast', 82, 2.1)
    p.userData.mid = [x, 16, 0]
  }
  upper.kit.tube(M.white, 2.7, 2.7, 32.6, 36).tube(M.soot, 2.7, 0.1, 32.6, 32.61).bell(M.nozzle, 0, 31.4, 0, 0.5, 1.4)
  upper.engines([[0, 31.4, 0]], 0.5, 'waterstof', 16, 0.8)
  // De James Webb-telescoop, opgevouwen zoals hij in de neus paste
  const t = upper.kit, y = 36.4
  t.lathe(M.dark, [[1.9, 36], [1.2, 37]]).box(M.dark, 2.4, 1.2, 2.2, [0, y + 0.9, 0])
  const hex = (x: number, h: number, z: number, yaw: number) => t.add(new CylinderGeometry(0.72, 0.72, 0.12, 6).rotateX(Math.PI / 2).rotateY(yaw), M.gold, [x, h, z])
  for (const [x, h] of [[0, 0], [0, 1.3], [0, 2.6], [0, 3.9], [1.13, 0.65], [1.13, 1.95], [1.13, 3.25], [-1.13, 0.65], [-1.13, 1.95], [-1.13, 3.25]]) hex(x, y + 2.4 + h, 0.75, 0)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) hex(1.72 * s, y + 3.05 + i * 1.3, 0.1, s * 1.45)
    t.plate(M.steel, [[-1, 0], [1, 0], [0.8, 8], [-0.8, 8]], 0.3, [0, y + 1.3, s * 1.45], [0, 0, 0])
  }
  t.box(M.black, 2.6, 5.6, 0.3, [0, y + 4.4, 0.45])
  fairing.kit.tube(skin('neus5', TAU * R, 9.6, (_, q) => q.fill('#f1f1ef').panels(4.8, 0.05, 2).text('WEBB', '#1f3a7a', 0, 5.6, 1.5, { weight: 700 }).text('NASA  ESA  CSA', '#1f3a7a', 0, 3.8, 0.75)), R, R, 36, 45.6)
  fairing.kit.nose(M.white, R, 45.6, 53, 0, 0, 0.15, 0.6)
  fairing.userData.mid = [0, 44, 0]
  return { parts: { core, left, right, upper, fairing }, height: 53, pivot: 40, grow: { from: 54, to: 66, k: 2.6 }, smoke: { color: 0xf3eee6, trail: 1.35, pad: 1.1 } }
}
