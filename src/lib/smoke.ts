import {
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector3, DataTexture, RGBAFormat, UnsignedByteType,
  LinearFilter, LinearMipmapLinearFilter, type Camera,
} from 'three'
import { clamp, rng, smooth } from './math'

let atlas: DataTexture | undefined
/** Vier wolkjes van bolletjes: richting van het oppervlak in rood en groen, dichtheid in alfa. */
function puffs() {
  if (atlas) return atlas
  const S = 128, W = S * 2, d = new Uint8Array(W * W * 4), r = rng(5)
  for (let k = 0; k < 4; k++) {
    const balls = Array.from({ length: 34 }, () => {
      const a = r() * 6.283, l = Math.sqrt(r()) * 0.56, s = 0.13 + r() * 0.24 * (1 - l * 0.8)
      return [Math.cos(a) * l, Math.sin(a) * l, s, r() * 0.25]
    })
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1
      let top = -1, nx = 0, ny = 0, a = 0
      for (const [bx, by, s, lift] of balls) {
        const dx = u - bx, dy = v - by, q = dx * dx + dy * dy, ss = s * s
        a += Math.exp(-q / (ss * 0.55)) * 0.55
        if (q < ss) {
          const z = Math.sqrt(ss - q) + lift
          if (z > top) {
            top = z
            nx = dx / s
            ny = dy / s
          }
        }
      }
      const i = ((y + (k >> 1) * S) * W + x + (k & 1) * S) * 4
      const rim = smooth(1, 0.62, Math.hypot(u, v))
      d[i] = 127 + 127 * (nx * 0.65 + u * 0.35)
      d[i + 1] = 127 + 127 * (ny * 0.65 + v * 0.35)
      d[i + 2] = 255
      d[i + 3] = 255 * clamp(a) * rim
    }
  }
  atlas = new DataTexture(d, W, W, RGBAFormat, UnsignedByteType)
  atlas.magFilter = LinearFilter
  atlas.minFilter = LinearMipmapLinearFilter
  atlas.generateMipmaps = true
  atlas.needsUpdate = true
  return atlas
}

export interface Puff {
  p: Vector3; v: Vector3
  /** Grootte in meters bij het begin en aan het eind. */
  s0: number; s1: number
  life: number; age: number
  color: Color; alpha: number
  /** Hoeveel een wolk de vlam weerkaatst. */
  glow: number
  rot: number; spin: number; drag: number; rise: number; kind: number
}
const MAX = 1000

/** Rook, stoom en wolken: beschenen wolkjes die altijd naar de kijker staan. */
export class Smoke extends Mesh<InstancedBufferGeometry, ShaderMaterial> {
  list: Puff[] = []
  private r = rng(21)
  private a: InstancedBufferAttribute
  private b: InstancedBufferAttribute
  private c: InstancedBufferAttribute
  /** Wind in meters per seconde. */
  wind = new Vector3(1.1, 0, -0.5)
  readonly fire = { pos: new Vector3(), power: 0 }

  constructor(sun: Vector3) {
    const g = new InstancedBufferGeometry()
    const q = new PlaneGeometry(1, 1)
    g.index = q.index
    g.setAttribute('position', q.attributes.position)
    g.setAttribute('uv', q.attributes.uv)
    const attr = (n: number) => new InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(DynamicDrawUsage) as InstancedBufferAttribute
    const a = attr(4), b = attr(4), c = attr(4)
    g.setAttribute('a', a)
    g.setAttribute('b', b)
    g.setAttribute('c', c)
    g.instanceCount = 0
    super(g, new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: puffs() }, sun: { value: sun.clone().normalize() }, light: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 a, b, c; varying vec2 u; varying vec4 col; varying float glow, ang; varying vec3 L;
        uniform vec3 sun;
        void main() {
          float k = length(modelMatrix[0].xyz), s = sin(b.x), co = cos(b.x);
          vec4 mv = modelViewMatrix * vec4(a.xyz, 1.0);
          mv.xy += mat2(co, s, -s, co) * position.xy * a.w * k;
          float cell = b.z; u = (uv + vec2(mod(cell, 2.0), floor(cell / 2.0))) * 0.5;
          ang = b.x; col = vec4(c.rgb, b.y); glow = b.w;
          L = normalize((modelViewMatrix * vec4(sun, 0.0)).xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform float light; varying vec2 u; varying vec4 col; varying float glow, ang; varying vec3 L;
        void main() {
          vec4 t = texture2D(map, u);
          float al = t.a * col.a; if (al < 0.004) discard;
          vec2 n = t.rg * 2.0 - 1.0; n = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * n;
          vec3 N = normalize(vec3(n, sqrt(max(0.05, 1.0 - dot(n, n)))));
          float d = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
          vec3 c = col.rgb * mix(vec3(0.40, 0.44, 0.52), vec3(1.0, 0.98, 0.94), d) * light;
          c += vec3(1.0, 0.42, 0.10) * glow * (0.55 + 0.45 * (1.0 - N.z)) * 1.1;
          gl_FragColor = vec4(c, al);
          #include <colorspace_fragment>
        }`,
    }))
    this.a = a
    this.b = b
    this.c = c
    this.frustumCulled = false
    this.renderOrder = 4
  }

  puff(p: Vector3, v: Vector3, o: Partial<Pick<Puff, 's0' | 's1' | 'life' | 'alpha' | 'drag' | 'rise' | 'glow'>> & { color?: number } = {}) {
    if (this.list.length >= MAX) return
    const r = this.r
    this.list.push({
      p: p.clone(), v: v.clone(), s0: o.s0 ?? 4, s1: o.s1 ?? 14, life: (o.life ?? 6) * (0.75 + r() * 0.5), age: 0, color: new Color(o.color ?? 0xffffff), alpha: o.alpha ?? 0.6,
      glow: o.glow ?? 0, rot: r() * 6.28, spin: (r() - 0.5) * 0.5, drag: o.drag ?? 1, rise: o.rise ?? 0.6, kind: Math.floor(r() * 4),
    })
  }

  random = () => this.r()

  step(dt: number) {
    const keep: Puff[] = []
    for (const f of this.list) {
      f.age += dt
      if (f.age >= f.life) continue
      const k = Math.exp(-f.drag * dt)
      f.v.multiplyScalar(k)
      f.p.addScaledVector(f.v, dt).addScaledVector(this.wind, dt * Math.min(1, f.age * 0.4))
      f.p.y += f.rise * dt
      f.rot += f.spin * dt
      keep.push(f)
    }
    this.list = keep
  }

  /** Van achter naar voren zetten, anders snijden de wolken door elkaar. */
  sort(camera: Camera) {
    const eye = this.worldToLocal(camera.getWorldPosition(new Vector3()))
    const near = this.list.map((f) => ({ f, d: f.p.distanceToSquared(eye) })).sort((x, y) => y.d - x.d)
    near.forEach(({ f }, i) => {
      const t = f.age / f.life, size = f.s0 + (f.s1 - f.s0) * (1 - (1 - t) ** 2.2)
      const lit = f.glow * Math.exp(-f.age * 1.6) + this.fire.power * Math.exp(-f.p.distanceTo(this.fire.pos) / 13) * 0.8
      this.a.setXYZW(i, f.p.x, f.p.y, f.p.z, size)
      this.b.setXYZW(i, f.rot, f.alpha * smooth(0, 0.06, t) * (1 - smooth(0.45, 1, t)), f.kind, lit)
      this.c.setXYZW(i, f.color.r, f.color.g, f.color.b, 1)
    })
    this.geometry.instanceCount = near.length
    for (const q of [this.a, this.b, this.c]) {
      q.clearUpdateRanges()
      q.addUpdateRange(0, near.length * 4)
      q.needsUpdate = true
    }
  }
}
