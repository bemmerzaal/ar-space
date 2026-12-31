import { Color, CustomBlending, DoubleSide, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, AddEquation, Vector3 } from 'three'
import type { V3 } from './kit'

export type Fuel = 'kerosine' | 'waterstof' | 'vast' | 'methaan'
interface Look { core: number; mid: number; edge: number; len: number; diamonds: number; body: number }
const LOOKS: Record<Fuel, Look> = {
  kerosine: { core: 0xffe9b0, mid: 0xff9a2c, edge: 0xd8420c, len: 1, diamonds: 0.25, body: 1 },
  waterstof: { core: 0xe9f3ff, mid: 0x9db8ff, edge: 0xc98a86, len: 0.62, diamonds: 1, body: 0.34 },
  vast: { core: 0xfffaf0, mid: 0xffc263, edge: 0xf57412, len: 0.9, diamonds: 0, body: 1.25 },
  methaan: { core: 0xf3e4ff, mid: 0x9f86ff, edge: 0xff8038, len: 1.05, diamonds: 0.7, body: 0.5 },
}
export const flicker = { value: 0 }

const vertex = /* glsl */ `
  uniform float time, power, vac, len, r0, wide, seed;
  varying float v; varying vec3 n, e; varying vec2 q;
  void main() {
    v = 1.0 - uv.y;
    // In de ijle lucht waaiert de vlam breed uit
    float grow = mix(1.0 + 0.55 * wide * sin(min(v * 2.6, 1.57)) , 1.0 + 7.5 * sqrt(v), vac);
    float tail = mix(1.0 - 0.75 * v * v, 1.0, vac);
    float L = len * (0.35 + 0.65 * power) * mix(1.0, 1.25, vac);
    float wob = sin(v * 17.0 - time * 31.0 + seed) * 0.05 * v + sin(v * 9.0 - time * 19.0 + position.x * 2.0) * 0.05 * v;
    vec3 p = vec3(position.x * r0 * grow * tail * (1.0 + wob), -v * L, position.z * r0 * grow * tail * (1.0 + wob));
    #ifdef USE_INSTANCING
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    #else
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
    #endif
    n = normalize(normalMatrix * vec3(position.x, 0.12, position.z)); e = normalize(-mv.xyz); q = vec2(uv.x, v * L / r0);
    gl_Position = projectionMatrix * mv;
  }`
const fragment = /* glsl */ `
  uniform vec3 core, mid, edge; uniform float time, power, vac, diamonds, body, seed;
  varying float v; varying vec3 n, e; varying vec2 q;
  float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    float face = abs(dot(normalize(n), normalize(e)));
    float t = noise(vec2(q.x * 14.0, q.y * 0.9 - time * 16.0)) * 0.6 + noise(vec2(q.x * 30.0, q.y * 2.1 - time * 27.0)) * 0.4;
    float fall = pow(1.0 - v, mix(1.25, 2.2, vac)) * smoothstep(0.0, 0.015, v);
    float dia = diamonds * (1.0 - vac) * pow(max(0.0, cos(q.y * 1.5 - 0.6)), 6.0) * smoothstep(0.75, 0.1, v);
    float hot = pow(face, 3.0) * (1.0 - smoothstep(0.0, 0.62, v) * 0.75) * (0.75 + 0.4 * t) + dia * 0.8;
    vec3 c = mix(edge, mid, smoothstep(0.05, 0.5, hot)); c = mix(c, core, smoothstep(0.55, 1.05, hot));
    float a = pow(face, mix(1.5, 1.9, vac)) * fall * (0.62 + 0.6 * t) * body + dia * fall * face * 0.7;
    a *= mix(1.0, 0.26, vac) * smoothstep(0.0, 0.12, power);
    if (a < 0.003) discard;
    a = min(a, 1.0);
    // Deels licht erbij, deels bedekkend: zo blijft de vlam ook voor een lichte kamer oranje
    gl_FragColor = vec4(c * a * 0.95, a * 0.72);
    #include <colorspace_fragment>
  }`.replace('; #include', ';\n#include')

const tube = new CylinderGeometry(1, 1, 1, 22, 26, true)

/** Een groep motoren met samen één grote vlam en per motor een korte felle straal. */
export class Plume extends Group {
  power = 0
  want = 0
  private mats: ShaderMaterial[] = []

  /** @param at plek van de motoren @param r straal van één straalpijp @param length lengte van de grote vlam @param spread straal van de grote vlam */
  constructor(readonly at: V3[], r: number, readonly fuel: Fuel, readonly length: number, readonly spread: number, dir?: V3) {
    super()
    const mat = (len: number, r0: number, wide: number, body: number) => {
      const l = LOOKS[fuel]
      const m = new ShaderMaterial({
        transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
        uniforms: {
          time: flicker, power: { value: 0 }, vac: { value: 0 }, len: { value: len * l.len }, r0: { value: r0 }, wide: { value: wide }, seed: { value: this.mats.length * 2.1 },
          core: { value: new Color(l.core) }, mid: { value: new Color(l.mid) }, edge: { value: new Color(l.edge) }, diamonds: { value: l.diamonds }, body: { value: l.body * body },
        },
        vertexShader: vertex, fragmentShader: fragment,
      })
      this.mats.push(m)
      return m
    }
    const mid = at.reduce((s, p) => s.add(new Vector3(...p)), new Vector3()).divideScalar(at.length)
    const big = new Mesh(tube, mat(length, spread, 1, 1))
    big.position.copy(mid)
    const jets = new InstancedMesh(tube, mat(length * 0.34, r * 0.92, 0.1, 1), at.length)
    at.forEach((p, i) => jets.setMatrixAt(i, new Matrix4().makeTranslation(...p)))
    for (const m of [big, jets]) {
      m.frustumCulled = false
      m.renderOrder = 6
      this.add(m)
    }
    if (dir) {
      this.position.copy(mid)
      big.position.set(0, 0, 0)
      at.forEach((p, i) => jets.setMatrixAt(i, new Matrix4().makeTranslation(p[0] - mid.x, p[1] - mid.y, p[2] - mid.z)))
      this.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), new Vector3(...dir).normalize())
    }
    this.visible = false
  }

  /** @param vac 0 aan de grond, 1 in het luchtledige */
  step(dt: number, vac: number) {
    this.power += (this.want - this.power) * Math.min(1, dt * (this.want > this.power ? 3.2 : 7))
    if (this.want === 0 && this.power < 0.02) this.power = 0
    this.visible = this.power > 0
    for (const m of this.mats) {
      m.uniforms.power.value = this.power
      m.uniforms.vac.value = vac
    }
  }

  dispose() {
    this.mats.forEach((m) => m.dispose())
  }
}
