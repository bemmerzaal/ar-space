import {
  ACESFilmicToneMapping, CircleGeometry, DataTexture, DirectionalLight, EquirectangularReflectionMapping, FloatType, Group, LinearFilter, Mesh, PCFShadowMap,
  PMREMGenerator, RGBAFormat, ShadowMaterial, SRGBColorSpace, Vector3, type Camera, type Scene, type Texture, type WebGLRenderer,
} from 'three'
import type { Flight } from './flight'
import { clamp, lerp } from './lib/math'
import { Space } from './lib/space'
import { RADIUS } from './pads'
import { flight, SUN } from './rockets'

/** Hemel om te weerspiegelen: helder boven, een lichte horizon en een donkere grond. Zo krijgt staal tekening. */
function heaven() {
  const W = 128, H = 64, d = new Float32Array(W * H * 4)
  const stops: [number, number[]][] = [[0, [0.2, 0.19, 0.17]], [0.46, [0.42, 0.39, 0.34]], [0.52, [1.35, 1.32, 1.25]], [0.64, [0.8, 0.9, 1.02]], [1, [0.62, 0.76, 1]]]
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1)
    let i = 0
    while (i < stops.length - 2 && v > stops[i + 1][0]) i++
    const f = clamp((v - stops[i][0]) / (stops[i + 1][0] - stops[i][0]))
    for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) {
      // Aan één kant wat lichter, dat geeft de ronde rompen vorm
      const side = 1 + 0.35 * Math.cos((x / W) * Math.PI * 2 - 0.8)
      d[(y * W + x) * 4 + c] = c === 3 ? 1 : lerp(stops[i][1][c], stops[i + 1][1][c], f) * side
    }
  }
  const t = new DataTexture(d, W, H, RGBAFormat, FloatType)
  t.mapping = EquirectangularReflectionMapping
  t.minFilter = t.magFilter = LinearFilter
  t.needsUpdate = true
  return t
}

/** Toont een raket met zijn platform, in de kijker en in AR met dezelfde code. */
export class Stage {
  readonly anchor = new Group()
  readonly space: Space
  current?: Flight
  time = 0
  /** Alles staat stil. Plaats en grootte blijven gewoon werken. */
  paused = false
  private wanted = ''
  private sun = new DirectionalLight(0xfff1dd, 2.9)
  private catcher = new Mesh(new CircleGeometry(RADIUS * 2.4, 48).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.32 }))
  private env: Texture
  private grow = 1
  private warm = new WeakSet<Flight>()
  private size = 1

  constructor(readonly renderer: WebGLRenderer, readonly scene: Scene, private camera: Camera, whole: boolean) {
    renderer.outputColorSpace = SRGBColorSpace
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.95
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
    const p = new PMREMGenerator(renderer)
    this.env = p.fromEquirectangular(heaven()).texture
    p.dispose()
    scene.environment = this.env
    scene.environmentIntensity = 0.85
    this.space = new Space(whole)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.radius = 2.5
    this.catcher.receiveShadow = true
    this.catcher.renderOrder = -2
    this.catcher.position.y = -2.62
    this.anchor.add(this.sun, this.sun.target, this.catcher)
    scene.add(this.anchor, this.space)
  }

  async show(id: string) {
    this.wanted = id
    const f = flight(id)
    f.reset()
    if (!this.warm.has(f)) {
      // De grafische kaart eerst laten opwarmen, anders hapert het begin
      const vlam = Object.values(f.vehicle.parts).flatMap((p) => p.plumes)
      vlam.forEach((p) => (p.visible = true))
      this.space.visible = true
      await Promise.race([this.renderer.compileAsync(this.space, this.camera, this.scene), new Promise((ok) => setTimeout(ok, 2000))]).catch(() => {})
      await Promise.race([this.renderer.compileAsync(f.group, this.camera, this.scene), new Promise((ok) => setTimeout(ok, 5000))]).catch(() => {})
      vlam.forEach((p) => (p.visible = false))
      this.space.visible = false
      this.warm.add(f)
    }
    if (this.wanted !== id) return
    if (this.current && this.current !== f) this.anchor.remove(this.current.group)
    this.current = f
    this.anchor.add(f.group)
    this.sun.position.copy(SUN).normalize().multiplyScalar(RADIUS * 2.8)
    this.grow = 0
    this.setSize(this.size)
  }

  /** Schaal ten opzichte van echte meters. */
  setSize(s: number) {
    this.size = s
    const r = RADIUS * s * 1.2, c = this.sun.shadow.camera
    c.left = c.bottom = -r
    c.right = c.top = r
    c.near = r * 0.05
    c.far = RADIUS * s * 5.5
    c.updateProjectionMatrix()
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.16 * s
  }

  update(dt: number) {
    const f = this.current
    if (!f) return
    dt = Math.min(dt, 0.05)
    this.grow = Math.min(1, this.grow + dt * 2.6)
    this.anchor.scale.setScalar(this.size * (0.86 + 0.14 * (1 - (1 - this.grow) ** 3)))
    this.anchor.updateMatrixWorld()
    if (!this.paused) {
      this.time += dt
      f.unit = this.anchor.scale.x
      f.update(dt, this.camera, this.time)
    }
    this.space.set(f.space, this.time)
  }

  /** Waar de raket nu is, in de ruimte van de camera-scène. */
  focus(into: Vector3, landing = false) {
    const f = this.current
    return f ? this.anchor.localToWorld(into.copy((landing && f.landing) || f.focus)) : undefined
  }

  dispose() {
    this.env.dispose()
    if (this.current) this.anchor.remove(this.current.group)
    this.scene.remove(this.anchor, this.space)
  }
}
