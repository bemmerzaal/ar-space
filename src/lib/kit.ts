import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Euler, Float32BufferAttribute, Group, LatheGeometry, Matrix4, Mesh, Quaternion, Vector2, Vector3,
  type Material,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type V3 = [number, number, number]
const UP = new Vector3(0, 1, 0)

/** Verzamelt losse vormen en voegt ze per materiaal samen, zodat een hele toren in één keer getekend wordt. */
export class Kit {
  private bins = new Map<Material, BufferGeometry[]>()
  private base = new Matrix4()

  /** Alles wat in `f` wordt toegevoegd, staat ten opzichte van dit punt. */
  at(pos: V3, yaw: number, f: () => void) {
    const old = this.base.clone()
    this.base.multiply(new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromAxisAngle(UP, yaw), new Vector3(1, 1, 1)))
    f()
    this.base.copy(old)
    return this
  }

  add(geo: BufferGeometry, mat: Material, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()])
    geo.applyMatrix4(new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(1, 1, 1)).premultiply(this.base))
    const bin = this.bins.get(mat)
    if (bin) bin.push(geo)
    else this.bins.set(mat, [geo])
    return this
  }

  box(mat: Material, w: number, h: number, d: number, pos: V3, rot?: V3) {
    return this.add(new BoxGeometry(w, h, d), mat, pos, rot)
  }

  /** Rechte of taps toelopende buis van hoogte y0 tot y1. De naad van de textuur zit achteraan. */
  tube(mat: Material, r0: number, r1: number, y0: number, y1: number, x = 0, z = 0, seg = 40, open = true) {
    return this.add(new CylinderGeometry(r1, r0, y1 - y0, seg, 1, open).rotateY(Math.PI), mat, [x, (y0 + y1) / 2, z])
  }

  /** Omwentelingsvorm: lijst van [straal, hoogte], van onder naar boven. */
  lathe(mat: Material, pts: [number, number][], x = 0, z = 0, seg = 40) {
    return this.add(new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg).rotateY(Math.PI), mat, [x, 0, z])
  }

  /** Neuskegel met een gebogen vorm. */
  nose(mat: Material, r: number, y0: number, y1: number, x = 0, z = 0, tip = 0, bend = 0.55) {
    const pts: [number, number][] = []
    for (let i = 0; i <= 14; i++) {
      const k = i / 14
      pts.push([Math.max(0.001, tip + (r - tip) * Math.pow(Math.max(0, 1 - k ** (1 / bend)), bend)), y0 + (y1 - y0) * k])
    }
    return this.lathe(mat, pts, x, z)
  }

  beam(mat: Material, a: V3, b: V3, w: number, d = w) {
    const p = new Vector3(...a), q = new Vector3(...b), v = q.clone().sub(p), l = v.length()
    const g = new BoxGeometry(w, l, d)
    g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, v.normalize()))
    return this.add(g, mat, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  }

  rod(mat: Material, a: V3, b: V3, r: number, seg = 8) {
    const p = new Vector3(...a), v = new Vector3(...b).sub(p), l = v.length()
    const g = new CylinderGeometry(r, r, l, seg)
    g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, v.normalize()))
    return this.add(g, mat, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
  }

  /** Vakwerktoren met staanders, ringen en schoren. `w1` maakt hem bovenin smaller. */
  truss(mat: Material, o: { x?: number; z?: number; w: number; d?: number; w1?: number; y0: number; y1: number; step: number; r: number; floor?: Material; cross?: boolean }) {
    const { x = 0, z = 0, w, d = w, w1 = w, y0, y1, step, r, floor, cross = true } = o
    const n = Math.max(1, Math.round((y1 - y0) / step))
    const corner = (i: number, c: number): V3 => {
      const k = i / n, f = (w + (w1 - w) * k) / w
      return [x + (c === 0 || c === 3 ? -1 : 1) * (w / 2) * f, y0 + (y1 - y0) * k, z + (c < 2 ? 1 : -1) * (d / 2) * f]
    }
    for (let c = 0; c < 4; c++) this.beam(mat, corner(0, c), corner(n, c), r * 1.7)
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 4; c++) {
        const e = (c + 1) % 4
        this.beam(mat, corner(i + 1, c), corner(i + 1, e), r)
        this.beam(mat, corner(i, c), corner(i + 1, e), r * 0.75)
        if (cross) this.beam(mat, corner(i, e), corner(i + 1, c), r * 0.75)
      }
      if (floor) this.box(floor, w * 0.94, r * 0.5, d * 0.94, [x, corner(i + 1, 0)[1], z])
    }
    return this
  }

  /** Ligger van vakwerk tussen twee punten, voor zwenkarmen en bruggen. */
  bridge(mat: Material, a: V3, b: V3, h: number, r: number, wide = h * 0.6) {
    const p = new Vector3(...a), v = new Vector3(...b).sub(p), l = v.length()
    const side = new Vector3().crossVectors(v, UP).normalize().multiplyScalar(wide / 2)
    const n = Math.max(2, Math.round(l / h))
    const q = (i: number, s: number, up: number): V3 => {
      const c = p.clone().addScaledVector(v, i / n).addScaledVector(side, s)
      return [c.x, c.y + up * h, c.z]
    }
    for (const s of [-1, 1]) {
      this.beam(mat, q(0, s, 0), q(n, s, 0), r)
      this.beam(mat, q(0, s, 1), q(n, s, 1), r)
      for (let i = 0; i < n; i++) {
        this.beam(mat, q(i, s, i % 2), q(i + 1, s, (i + 1) % 2), r * 0.7)
        this.beam(mat, q(i, s, 0), q(i, s, 1), r * 0.7)
      }
    }
    for (let i = 0; i <= n; i++) this.beam(mat, q(i, -1, 0), q(i, 1, 0), r * 0.7)
    return this
  }

  /** Straalpijp met de uitgang op hoogte y. */
  bell(mat: Material, x: number, y: number, z: number, r: number, h: number, seg = 20) {
    const pts: [number, number][] = []
    for (let i = 0; i <= 7; i++) {
      const k = i / 7
      pts.push([r * (0.3 + 0.7 * Math.sqrt(1 - k)), y + h * k])
    }
    pts.push([r * 0.42, y + h * 1.12], [r * 0.42, y + h * 1.35])
    return this.lathe(mat, pts, x, z, seg)
  }

  /** Dikke plaat uit een omtrek in het xy-vlak: vinnen, vleugels en kleppen. */
  plate(mat: Material, pts: [number, number][], thick: number, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    const v: number[] = [], n: number[] = [], uv: number[] = [], idx: number[] = []
    const c: [number, number] = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
    let area = 0
    pts.forEach((p, i) => (area += p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1]))
    const loop = area > 0 ? pts : [...pts].reverse()
    const tri = (a: V3, b: V3, d: V3) => {
      const e = new Vector3(...b).sub(new Vector3(...a)).cross(new Vector3(...d).sub(new Vector3(...a))).normalize()
      for (const p of [a, b, d]) {
        idx.push(v.length / 3)
        v.push(...p)
        n.push(e.x, e.y, e.z)
        uv.push(p[0], p[1])
      }
    }
    const t = thick / 2
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length]
      // De randen zijn dunner dan het midden, zodat het licht erover verloopt
      const e = t * 0.35
      tri([c[0], c[1], t], [p[0], p[1], e], [q[0], q[1], e])
      tri([c[0], c[1], -t], [q[0], q[1], -e], [p[0], p[1], -e])
      tri([p[0], p[1], e], [p[0], p[1], -e], [q[0], q[1], -e])
      tri([p[0], p[1], e], [q[0], q[1], -e], [q[0], q[1], e])
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(v, 3))
    g.setAttribute('normal', new Float32BufferAttribute(n, 3))
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    return this.add(g, mat, pos, rot)
  }

  /** Romp uit doorsneden: op hoogte y een afgeronde rechthoek van w bij d, met midden z. */
  loft(mat: Material, secs: { y: number; w: number; d: number; z?: number; n?: number }[], seg = 36) {
    const v: number[] = [], uv: number[] = [], idx: number[] = []
    secs.forEach((s, j) => {
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2 + Math.PI, e = 2 / (s.n ?? 2.6)
        const c = Math.sin(a), q = Math.cos(a)
        v.push(Math.sign(c) * Math.abs(c) ** e * s.w / 2, s.y, (s.z ?? 0) + Math.sign(q) * Math.abs(q) ** e * s.d / 2)
        uv.push(i / seg, (s.y - secs[0].y) / (secs[secs.length - 1].y - secs[0].y))
        if (j && i < seg) {
          const k = j * (seg + 1) + i, b = k - seg - 1
          idx.push(b, b + 1, k, b + 1, k + 1, k)
        }
      }
    })
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(v, 3))
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    return this.add(g, mat)
  }

  build(into = new Group()) {
    for (const [mat, list] of this.bins) {
      const m = new Mesh(mergeGeometries(list), mat)
      m.castShadow = m.receiveShadow = true
      into.add(m)
    }
    this.bins.clear()
    return into
  }
}
