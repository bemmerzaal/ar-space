import { Color, Group, Matrix4, MathUtils, Object3D, PointLight, Quaternion, Vector3, type Camera } from 'three'
import { Kit } from './lib/kit'
import { clamp, lerp, mono, smooth, TAU, toKm, toView } from './lib/math'
import { flicker, Plume, type Fuel } from './lib/plume'
import { Smoke } from './lib/smoke'
import { Marks } from './lib/marks'
import type { V3 } from './lib/kit'

/** Een deel van de raket dat los kan komen. */
export class Part extends Group {
  readonly kit = new Kit()
  readonly plumes: Plume[] = []
  /** Beweegbare onderdelen: poten, roosters, kleppen. */
  readonly moving: Record<string, Object3D[]> = {}

  engines(at: V3[], r: number, fuel: Fuel, length: number, spread: number, dir?: V3) {
    const p = new Plume(at, r, fuel, length, spread, dir)
    this.plumes.push(p)
    this.add(p)
    return p
  }
  mover(name: string, o: Object3D) {
    ;(this.moving[name] ??= []).push(o)
    this.add(o)
    return o
  }
}

export interface Key { s: number; T: number; km: number; v: number }
export interface Beat {
  s: number
  text?: string
  say?: string
  volume?: number
  do?: (l: Flight) => void
}
export interface Mission {
  count: 'count-en' | 'count-fr' | 'count-ru'
  /** Seconden waarop de motoren aangaan, ten opzichte van T. */
  ignite: number
  /** Loskomen van het platform. */
  lift: number
  keys: Key[]
  beats: Beat[]
  /** Rol om de lengteas: van seconde, tot seconde, hoek in graden. */
  roll?: [number, number, number]
  /** Vanaf hier is de missie geslaagd en draait het laatste deel rondjes. */
  end: number
  /** Wat er na afloop staat. */
  done: string
}
export interface Vehicle {
  parts: Record<string, Part>
  height: number
  /** Punt dat de baan volgt: het hart van het deel dat in de ruimte komt. */
  pivot: number
  /** Het laatste deel is klein; hiermee blijft het zichtbaar. */
  grow: { from: number; to: number; k: number }
  smoke: { color: number; trail: number; pad: number }
}
export interface Pad {
  group: Group
  /** Hoogte waarop de raket staat. */
  mount: number
  /** Waar de vlammen naar buiten komen. */
  vents: V3[]
  update(f: Flight, dt: number): void
}
export type Phase = 'klaar' | 'aftellen' | 'vlucht' | 'baan'

interface Drift { kind: 'drift'; s: number; v: Vector3; turn: Vector3; life: number }
interface Land { kind: 'land'; s: number; dur: number; to: Vector3; from: Vector3; q0: Quaternion; k0: number; burns: [number, number, number][]; plume: number; dust: boolean; onDown?: () => void; down: boolean }
interface Loose { part: Part; p: Vector3; m: Drift | Land; hub: Group }

const R = 150
const Y = new Vector3(0, 1, 0)
const TURN = 0.1
/** Hoek langs de baan. Eerst recht omhoog, daarna steeds sneller opzij tot een rondje in de ruimte. */
const angle = (s: number) => {
  const a = 9, b = 58, t = clamp((s - a) / (b - a))
  return TURN * ((b - a) * (t ** 3 - t ** 4 / 2) + Math.max(0, s - b))
}

/** Speelt één lancering af: aftellen, stijgen, trappen afstoten, landen en in een baan komen. */
export class Flight {
  readonly group = new Group()
  /** Het deel dat naar de ruimte gaat, met alles wat er nog aan vastzit. */
  readonly ship = new Group()
  private stack = new Group()
  readonly smoke: Smoke
  readonly marks = new Marks()
  readonly light = new PointLight(0xffa050, 0, 260, 1.5)
  /** Schaal waarop alles staat. Licht rekent in echte meters en moet dus mee krimpen. */
  unit = 1
  phase: Phase = 'klaar'
  /** Seconden vanaf T. */
  s = -99
  km = 0
  v = 0
  T = 0
  private beat = 0
  private loose: Loose[] = []
  private y: (s: number) => number
  private t: (s: number) => number
  private speed: (s: number) => number
  private home: Map<Object3D, { p: Vector3; q: Quaternion; k: Vector3; parent: Object3D }> = new Map()
  private owed = 0
  private padOwed = 0
  private lastTrail = new Vector3()
  private tilt = 0
  private look = new Vector3()
  onText: (text: string) => void = () => {}
  onSound: (name: string, volume: number) => void = () => {}
  onPhase: (p: Phase) => void = () => {}
  /** Wat er te horen is: het stijgende deel en wat er terugkomt. */
  readonly noise = { up: 0, solid: 0, down: 0, downKm: 0 }

  constructor(readonly vehicle: Vehicle, readonly pad: Pad, readonly mission: Mission, sun: Vector3) {
    this.smoke = new Smoke(sun)
    const k = mission.keys
    this.y = mono(k.map((q) => q.s), k.map((q) => toView(q.km)))
    this.t = mono(k.map((q) => q.s), k.map((q) => q.T))
    this.speed = mono(k.map((q) => q.s), k.map((q) => q.v))
    this.ship.add(this.stack)
    this.stack.position.y = -vehicle.pivot
    for (const p of Object.values(vehicle.parts)) {
      p.kit.build(p)
      this.stack.add(p)
    }
    this.group.add(pad.group, this.ship, this.smoke, this.light, this.marks)
    this.ship.traverse((o) => this.home.set(o, { p: o.position.clone(), q: o.quaternion.clone(), k: o.scale.clone(), parent: o.parent! }))
    this.reset()
  }

  part(name: string) {
    return this.vehicle.parts[name]
  }

  reset() {
    this.loose.forEach((l) => l.hub.removeFromParent())
    this.loose = []
    for (const [o, h] of this.home) {
      if (o !== this.ship && o.parent !== h.parent) h.parent.add(o)
      o.position.copy(h.p)
      o.quaternion.copy(h.q)
      o.scale.copy(h.k)
      if (o instanceof Part) {
        o.visible = true
        o.plumes.forEach((p) => {
          p.want = p.power = 0
          p.visible = false
        })
      }
    }
    this.smoke.list = []
    this.marks.reset()
    this.phase = 'klaar'
    this.s = -99
    this.beat = 0
    this.km = this.v = this.T = this.tilt = 0
    this.noise.up = this.noise.solid = this.noise.down = 0
    this.place()
    this.onPhase(this.phase)
  }

  launch() {
    if (this.phase !== 'klaar') this.reset()
    this.s = -10.8
    this.phase = 'aftellen'
    this.onPhase(this.phase)
    this.onText('Klaar voor lancering. Doe een stap terug.')
  }

  /** Motoren van een deel aan of uit. */
  burn(part: string, power: number, plume?: number) {
    this.part(part).plumes.forEach((p, i) => {
      if (plume === undefined || i === plume) p.want = power
    })
  }

  private free(name: string) {
    const part = this.part(name)
    const hub = new Group()
    // Het deel draait om zijn eigen midden, niet om zijn voet
    const mid = (part.userData.mid as V3 | undefined) ?? [0, 0, 0]
    this.ship.updateMatrix()
    const m = new Matrix4().copy(this.ship.matrix)
    const p = new Vector3(...mid).add(this.stack.position).applyMatrix4(m)
    hub.position.copy(p)
    hub.quaternion.copy(this.ship.quaternion)
    hub.scale.copy(this.ship.scale)
    hub.add(part)
    part.position.set(-mid[0], -mid[1], -mid[2])
    this.group.add(hub)
    return { part, hub, p, mid }
  }

  /** Laat een deel wegvallen. `v` en `turn` staan in de richting van de raket: x opzij, y vooruit, z naar voren. */
  drop(name: string, v: V3, turn: V3 = [0, 0, 0.1], life = 14) {
    const { part, hub, p } = this.free(name)
    const q = this.ship.quaternion
    this.loose.push({ part, hub, p, m: { kind: 'drift', s: 0, v: new Vector3(...v).applyQuaternion(q).add(this.pace()), turn: new Vector3(...turn), life } })
  }

  /** Laat een deel terugvliegen en rechtop landen. `burns`: [van, tot, kracht], als deel van de duur. */
  land(name: string, to: V3, dur: number, burns: [number, number, number][], o: { plume?: number; dust?: boolean; onDown?: () => void } = {}) {
    const { part, hub, p, mid } = this.free(name)
    const target = new Vector3(...to).add(new Vector3(0, mid[1], 0))
    this.loose.push({ part, hub, p, m: { kind: 'land', s: 0, dur, to: target, from: p.clone(), q0: hub.quaternion.clone(), k0: hub.scale.x, burns, plume: o.plume ?? 0, dust: o.dust ?? true, onDown: o.onDown, down: false } })
  }

  sayText(text: string) {
    this.onText(text)
  }

  /** Punt om te volgen: eerst het onderste deel met de vlam, later het schip zelf. */
  get focus() {
    const { height, pivot } = this.vehicle
    const down = (height * 0.36 - pivot) * (1 - smooth(20, 45, this.s))
    return this.look.set(0, down, 0).applyQuaternion(this.ship.quaternion).add(this.ship.position)
  }

  /** 0 op de grond, 1 in de ruimte. */
  get space() {
    return smooth(38, 105, this.km)
  }

  /** Snelheid van het schip in beeld, in meters per seconde. */
  private pace() {
    const d = 0.1, s = this.s, a = angle(s), b = angle(s + d)
    return new Vector3(R * (Math.sin(b) - Math.sin(a)), this.y(s + d) - this.y(s), R * (Math.cos(b) - Math.cos(a))).divideScalar(d)
  }

  /** Een landing die nu de aandacht verdient, tot even na het neerkomen. */
  get landing() {
    for (const l of this.loose) if (l.m.kind === 'land' && l.m.s > l.m.dur * 0.72 && l.m.s < l.m.dur + 4) return l.p.copy(l.hub.position)
    return undefined
  }

  private place() {
    const { vehicle: h, pad, mission } = this
    const f = Math.max(0, this.s - mission.lift)
    const s = this.s < mission.lift ? -1 : this.s
    const up = s < 0 ? 0 : this.y(s)
    const a = f > 0 ? angle(this.s) : 0
    this.ship.position.set(R * Math.sin(a), pad.mount + h.pivot + up, -R * (1 - Math.cos(a)))
    this.ship.scale.setScalar(lerp(1, h.grow.k, smooth(h.grow.from, h.grow.to, this.s)))
    this.km = s < 0 ? 0 : toKm(up)
    this.v = s < 0 ? 0 : this.speed(s)
    const e = mission.keys[mission.keys.length - 1]
    this.T = this.s < 0 ? this.s : this.s > e.s ? e.T + (this.s - e.s) * 10 : this.t(this.s)
    // De neus volgt de baan
    const d = 0.05, vy = s < 0 ? 1 : (this.y(s + d) - up) / d, vh = f > 0 ? (R * (angle(this.s + d) - a)) / d : 0
    const want = f <= 0 ? 0 : Math.atan2(vh, Math.max(0, vy) + 0.001)
    this.tilt = f <= 0 ? 0 : want
    const dir = new Vector3(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(Math.sin(this.tilt)).addScaledVector(Y, Math.cos(this.tilt)).normalize()
    const spin = mission.roll, turn = spin ? smooth(spin[0], spin[1], this.s) * MathUtils.degToRad(spin[2]) : 0
    const z = new Vector3(Math.sin(a), 0, Math.cos(a)), x = new Vector3().crossVectors(dir, z)
    this.ship.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, dir, z)).multiply(new Quaternion().setFromAxisAngle(Y, turn))
  }

  update(dt: number, camera?: Camera, time = 0) {
    flicker.value = time
    if (this.phase !== 'klaar') {
      const { mission } = this
      if (this.s < -10 && this.s + dt >= -10) this.onSound(mission.count, 1)
      this.s += dt
      if (this.phase === 'aftellen' && this.s >= mission.lift) this.go('vlucht')
      if (this.phase === 'vlucht' && this.s >= mission.end) {
        this.go('baan')
        this.onText(mission.done)
      }
      while (this.beat < mission.beats.length && mission.beats[this.beat].s <= this.s) {
        const b = mission.beats[this.beat++]
        if (b.text) this.onText(b.text)
        if (b.say) this.onSound(b.say, b.volume ?? 1)
        b.do?.(this)
      }
    }
    this.place()
    this.marks.step(dt, this.phase === 'klaar' ? 0 : this.km, this.ship.position)
    const vac = smooth(12, 75, this.km)
    this.noise.up = this.noise.solid = 0
    for (const p of Object.values(this.vehicle.parts)) {
      if (p.parent !== this.stack) continue
      for (const f of p.plumes) {
        f.step(dt, vac)
        this.noise.up = Math.max(this.noise.up, f.power)
        if (f.fuel === 'vast') this.noise.solid = Math.max(this.noise.solid, f.power)
      }
    }
    this.noise.down = 0
    this.loose = this.loose.filter((l) => this.fall(l, dt))
    this.emit(dt)
    this.pad.update(this, dt)
    this.smoke.step(dt)
    if (camera) this.smoke.sort(camera)
  }

  private go(p: Phase) {
    this.phase = p
    this.onPhase(p)
  }

  private fall(l: Loose, dt: number): boolean {
    const { m, hub, part } = l
    m.s += dt
    if (m.kind === 'drift') {
      l.p.addScaledVector(m.v, dt)
      // Zwaartekracht zoals je hem op deze schaal ziet
      m.v.y -= 2.4 * dt
      hub.position.copy(l.p)
      const w = m.turn.length()
      if (w) hub.quaternion.multiply(new Quaternion().setFromAxisAngle(m.turn.clone().normalize(), w * dt))
      const gone = smooth(m.life - 2.5, m.life, m.s)
      hub.scale.multiplyScalar(1 - gone * dt * 3)
      part.plumes.forEach((p) => {
        p.want = 0
        p.step(dt, 1)
      })
      if (m.s < m.life) return true
      hub.visible = false
      hub.removeFromParent()
      this.stack.add(part)
      part.visible = false
      return false
    }
    const u = clamp(m.s / m.dur)
    // Eerst nog even omhoog, dan een lange val en een zachte landing
    const hump = 26 * Math.sin(clamp(u / 0.34) * Math.PI) * (1 - u)
    const w = clamp((u - 0.1) / 0.9), a = 0.28, b = 0.74, end = 0.035
    const area = a / 2 + (b - a) + ((1 - b) * (1 + end)) / 2
    const run = w < a ? (w * w) / (2 * a) : w < b ? a / 2 + (w - a) : a / 2 + (b - a) + (w - b) - ((1 - end) * (w - b) ** 2) / (2 * (1 - b))
    const drop = run / area
    const y = lerp(m.from.y, m.to.y, drop) + hump, h = smooth(0.06, 0.8, u)
    const x = lerp(m.from.x, m.to.x, h), z = lerp(m.from.z, m.to.z, h)
    const lean = clamp((x - hub.position.x) / Math.max(dt, 0.001) / 40, -0.3, 0.3) * (1 - smooth(0.7, 0.9, u))
    hub.position.set(x, y, z)
    hub.scale.setScalar(lerp(m.k0, 1, smooth(0, 0.3, u)))
    // Omdraaien: van de vliegrichting via plat naar rechtop met de motoren omlaag
    const upright = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), lean * 0.8)
    hub.quaternion.copy(m.q0).slerp(upright, smooth(0.02, 0.36, u))
    let p = 0
    for (const [from, to, k] of m.burns) if (u >= from && u < to) p = k
    if (u >= 1) p = 0
    const km = toKm(Math.max(0, y - m.to.y))
    part.plumes.forEach((f, i) => {
      f.want = i === m.plume ? p : 0
      f.step(dt, smooth(12, 75, km))
    })
    const f = part.plumes[m.plume]
    this.noise.down = Math.max(this.noise.down, f?.power ?? 0)
    this.noise.downKm = km
    for (const o of part.moving.legs ?? []) o.rotation.x = lerp(o.userData.shut ?? 0, o.userData.open ?? 0, smooth(0.9, 0.965, u))
    for (const o of part.moving.fins ?? []) o.rotation.x = lerp(o.userData.shut ?? 0, o.userData.open ?? 0, smooth(0.12, 0.25, u))
    if (m.dust && f?.power > 0.1 && y - m.to.y < 46) {
      const r = this.smoke.random
      for (let i = 0; i < 2; i++) {
        const q = r() * TAU, v = 16 + r() * 12
        if (r() < dt * 26) this.smoke.puff(new Vector3(m.to.x + Math.cos(q) * 3, 1.5, m.to.z + Math.sin(q) * 3), new Vector3(Math.cos(q) * v, 1, Math.sin(q) * v), { s0: 3, s1: 12, life: 3.4, alpha: 0.4, drag: 1.5, color: 0xe6dfd2, glow: 0.35 })
      }
    }
    if (u >= 1 && !m.down) {
      m.down = true
      hub.quaternion.identity()
      m.onDown?.()
    }
    return true
  }

  /** Rook van motoren, stoom op het platform en damp uit de tanks. */
  private emit(dt: number) {
    const { smoke, vehicle: h, pad } = this
    const r = smoke.random
    let low: Vector3 | undefined, power = 0
    this.ship.updateMatrixWorld()
    const inv = this.group.matrixWorld.clone().invert()
    for (const p of Object.values(h.parts)) {
      if (p.parent !== this.stack) continue
      for (const f of p.plumes) {
        if (f.power <= 0.05) continue
        const c = f.at.reduce((s, q) => s.add(new Vector3(...q)), new Vector3()).divideScalar(f.at.length)
        const w = c.applyMatrix4(p.matrixWorld).applyMatrix4(inv)
        if (!low || w.y < low.y) low = w
        power = Math.max(power, f.power)
      }
    }
    const down = Y.clone().negate().applyQuaternion(this.ship.quaternion)
    const k = this.ship.scale.x
    // Gloed op platform en rook
    const near = power * (1 - smooth(20, 260, this.ship.position.y - pad.mount - h.pivot))
    this.light.intensity = this.unit ** 1.5 * near * 3000 * (0.9 + 0.1 * Math.sin(flicker.value * 43))
    if (low) this.light.position.copy(low).addScaledVector(down, 7)
    this.light.distance = 260 * this.unit
    smoke.fire.power = near
    smoke.fire.pos.copy(this.light.position)

    if (this.phase === 'klaar' || this.phase === 'aftellen') {
      // Verdampende koude brandstof
      if (r() < dt * 5) {
        const a = r() * TAU, y = pad.mount + h.height * (0.15 + r() * 0.5)
        smoke.puff(new Vector3(Math.cos(a) * 4, y, Math.sin(a) * 4), new Vector3(Math.cos(a) * 1.6, -2.4, Math.sin(a) * 1.6), { s0: 1.4, s1: 7, life: 3.6, alpha: 0.2, drag: 0.5, rise: -0.6 })
      }
    }
    if (!low) return
    const height = low.y - pad.mount
    // De uitlaat slaat op het platform en rolt door de vlammengoot naar buiten
    const hit = power * (1 - smooth(30, 120, height)) * h.smoke.pad
    this.padOwed += hit * dt * 62
    while (this.padOwed > 1) {
      this.padOwed--
      const vent = pad.vents[Math.floor(r() * pad.vents.length)]
      const out = new Vector3(vent[0], 0, vent[2]).normalize(), speed = 15 + r() * 23
      const v = out.multiplyScalar(speed).add(new Vector3((r() - 0.5) * 14, 1 + r() * 7, (r() - 0.5) * 14))
      smoke.puff(new Vector3(vent[0] + (r() - 0.5) * 6, vent[1] + r() * 3, vent[2] + (r() - 0.5) * 6), v, { s0: 6, s1: 22 + r() * 14, life: 8.5, alpha: 0.72, drag: 0.85, rise: 1.6, glow: 0.7, color: r() < 0.5 ? 0xffffff : h.smoke.color })
    }
    // Rookspoor: hoe meer rook de brandstof geeft, hoe dichter
    const tail = low.clone().addScaledVector(down, 9 * k)
    const gone = tail.distanceTo(this.lastTrail)
    if (gone > 40) this.lastTrail.copy(tail)
    else if (height > 6) {
      this.owed += gone * h.smoke.trail * power * (1 - smooth(25, 65, this.km))
      while (this.owed > 1) {
        this.owed--
        const p = tail.clone().lerp(this.lastTrail, r())
        smoke.puff(p.add(new Vector3((r() - 0.5) * 3, (r() - 0.5) * 3, (r() - 0.5) * 3)), down.clone().multiplyScalar(7), { s0: 4.5, s1: 15 + r() * 7, life: 9, alpha: 0.62 * (1 - smooth(12, 60, this.km) * 0.7), drag: 1.4, rise: 0.3, glow: 0.5, color: h.smoke.color })
      }
      this.lastTrail.copy(tail)
    }
  }
}

export const deg = MathUtils.degToRad
export const SKY = { top: new Color(0x7ea4c4), horizon: new Color(0xdfe5e6), ground: new Color(0xa9a79c) }
