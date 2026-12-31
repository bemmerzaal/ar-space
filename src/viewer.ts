import { BackSide, Color, Mesh, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { skyOf } from './rockets'
import { Stage } from './stage'

/** Gewone 3D-weergave, voor het startscherm en voor apparaten zonder AR. De camera vliegt mee. */
export class Viewer {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(35, 1, 1, 4000)
  readonly controls: OrbitControls
  readonly stage: Stage
  private sky: ShaderMaterial
  private last = 0
  private running = false
  private bare = false
  private at = new Vector3()
  private cut = false
  private back = new Vector3()

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.maxPolarAngle = Math.PI * 0.62
    this.controls.enablePan = false
    this.controls.autoRotateSpeed = 0.35
    this.controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches
    this.controls.addEventListener('start', () => (this.controls.autoRotate = false))
    this.sky = new ShaderMaterial({
      side: BackSide, depthWrite: false,
      uniforms: { top: { value: new Color() }, horizon: { value: new Color() }, ground: { value: new Color() } },
      vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, horizon, ground;
        void main() { float h = normalize(d).y; vec3 c = mix(horizon, top, smoothstep(0.0, 0.5, h)); c = mix(c, ground, smoothstep(0.0, -0.35, h));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    const dome = new Mesh(new SphereGeometry(1, 32, 24), this.sky)
    dome.renderOrder = -30
    dome.frustumCulled = false
    this.scene.add(dome)
    this.stage = new Stage(this.renderer, this.scene, this.camera, true)
    new ResizeObserver(() => this.resize()).observe(canvas)
    this.resize()
  }

  async show(id: string) {
    await this.stage.show(id)
    const s = skyOf(id)
    this.sky.uniforms.top.value = s.top
    this.sky.uniforms.horizon.value = s.horizon
    this.sky.uniforms.ground.value = s.ground
    this.frame()
  }

  /** Camera terug naar het platform. */
  frame() {
    const f = this.stage.current
    if (!f) return
    const h = f.pad.mount + f.vehicle.height, tall = Math.max(h, 74)
    this.at.copy(f.focus)
    this.controls.target.set(0, tall * 0.44, 0)
    // Staand scherm: verder weg, zodat ook de breedte past
    const far = Math.max(tall * 2.15, this.camera.aspect < 1 ? (128 / this.camera.aspect) * 1.12 : 0)
    this.camera.position.copy(this.controls.target).add(new Vector3(0.42, 0.2, 1).normalize().multiplyScalar(far))
    this.controls.minDistance = 25
    this.controls.maxDistance = 700
    this.controls.update()
  }

  /** Zonder paneel staat het beeld in het midden. */
  setBare(on: boolean) {
    this.bare = on
    this.resize()
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // Onderin staat het paneel: schuif het beeld iets omhoog
    const wide = w >= 800
    if (this.bare) this.camera.clearViewOffset()
    else this.camera.setViewOffset(w, h, wide ? -Math.min(236, w * 0.2) : 0, wide ? 0 : h * 0.13, w, h)
    this.camera.updateProjectionMatrix()
  }

  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    const tick = (now: number) => {
      if (!this.running) return
      requestAnimationFrame(tick)
      this.step((now - this.last) / 1000)
      this.last = now
    }
    requestAnimationFrame(tick)
  }

  step(dt: number) {
    this.advance(dt)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  advance(dt: number) {
    this.stage.update(dt)
    const f = this.stage.current
    // Landt er iets, dan schakelt het beeld even naar het platform en daarna terug naar het schip
    const cut = !!f?.landing
    if (f && cut !== this.cut) {
      this.cut = cut
      if (cut) {
        this.back.copy(this.camera.position).sub(this.controls.target)
        this.frame()
      } else {
        this.at.copy(f.focus)
        this.controls.target.copy(f.focus)
        this.camera.position.copy(f.focus).add(this.back)
      }
    }
    if (cut) this.stage.space.set(0, 0)
    else if (f && !this.stage.paused) {
      // Schuif doel en camera evenveel op als de raket, dan blijft de kijkhoek van de gebruiker staan
      const move = f.focus.clone().sub(this.at)
      this.at.copy(f.focus)
      if (move.length() < 60) {
        this.controls.target.add(move)
        this.camera.position.add(move)
      }
      if (f.phase !== 'klaar' && f.phase !== 'aftellen') this.controls.target.lerp(f.focus, 1 - Math.exp(-dt * 0.25))
    }
  }

  stop() {
    this.running = false
  }
}
