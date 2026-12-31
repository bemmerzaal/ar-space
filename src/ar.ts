import * as THREE from 'three'
import { track } from './lib/progress'
import { RADIUS } from './pads'
import { Stage } from './stage'

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window { XR8?: any; THREE?: unknown }
}

const base = import.meta.env.BASE_URL
let engine: Promise<any> | undefined

async function pull(url: string, seen: (bytes: number) => void) {
  const r = (await fetch(url)).body!.getReader()
  for (let n = 0; ; ) {
    const { done, value } = await r.read()
    if (done) return
    seen((n += value.length))
  }
}

/** De AR-motor is groot, dus die laden we pas als iemand AR kiest. */
export function loadEngine() {
  // Eerst zelf ophalen, want een script-tag vertelt niet hoe ver hij is; daarna komt hij uit de cache
  engine ??= Promise.all(['xr/xr.js', 'xr/xr-slam.js'].map((f) => track(f, (seen) => pull(base + f, seen)).catch(() => {}))).then(() => new Promise((ok, fail) => {
    // De motor verwacht three.js op window. Namespace-objecten zijn bevroren, vandaar de kopie.
    window.THREE = { ...THREE }
    const s = document.createElement('script')
    s.src = `${base}xr/xr.js`
    s.async = true
    s.dataset.preloadChunks = 'slam'
    s.onerror = () => {
      engine = undefined
      fail(new Error('De AR-motor kon niet laden. Controleer je verbinding.'))
    }
    window.addEventListener('xrloaded', () => ok(window.XR8), { once: true })
    document.head.append(s)
  }))
  return engine
}

export type ArStatus = 'camera' | 'bouwen' | 'gebouwd' | 'zoeken' | 'geplaatst' | 'fout'

/** Grenzen van de grootteschuif; 1 is de beginmaat. Knijpen houdt dezelfde grenzen aan. */
export const SIZE = { min: 0.2, max: 5 }

interface Found { name: string; position: THREE.Vector3Like; rotation: THREE.QuaternionLike; scale: number; scaledWidth: number; scaledHeight: number }

export class ArSession {
  stage?: Stage
  lifeSize = false
  private XR8: any
  private scene?: THREE.Scene
  private camera?: THREE.PerspectiveCamera
  private placed: 'nee' | 'poster' | 'tik' = 'nee'
  /** `radius` is de straal op tafel. Die hangt niet af van welke raket er staat. */
  private goal = { pos: new THREE.Vector3(), yaw: 0, radius: 0.2 }
  private radius = 0.2
  /** Laatste metingen van de poster; één uitschieter mag de grootte niet veranderen. */
  private widths: number[] = []
  private sizeSet = false
  private shown?: unknown
  /** Plek op ware grootte: ver weg, in de richting waarin je keek. */
  private far = new THREE.Vector3()
  private farYaw = 0
  private user = { scale: 1, yaw: 0, shift: new THREE.Vector3() }
  private last = 0
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch?: { d: number; a: number; scale: number; yaw: number; zoom: boolean }
  private moved = 0
  private abort = new AbortController()

  constructor(
    readonly canvas: HTMLCanvasElement,
    private sceneId: string,
    private onStatus: (s: ArStatus, detail?: string) => void,
    private onSize: (scale: number) => void = () => {},
  ) {}

  /** Moet vanuit een tik worden aangeroepen: iOS geeft anders geen bewegingssensor vrij. */
  async start(allowDesktop = false) {
    const motion = (window as any).DeviceMotionEvent
    const asked = motion?.requestPermission ? motion.requestPermission().catch(() => 'denied') : 'granted'
    const XR8 = (this.XR8 = await loadEngine())
    if ((await asked) !== 'granted' && !allowDesktop) throw new Error('Zonder toegang tot beweging kan AR niet. Sta het toe en probeer opnieuw.')
    const target = await (await fetch(`${base}target/poster.json`)).json()
    target.imagePath = new URL(`${base}target/${target.resources.luminanceImage}`, location.href).href
    XR8.XrController.configure({ disableWorldTracking: false, imageTargetData: [target] })
    this.fit()
    addEventListener('resize', () => this.fit(), { signal: this.abort.signal })
    XR8.addCameraPipelineModules([
      XR8.GlTextureRenderer.pipelineModule(),
      XR8.Threejs.pipelineModule(),
      XR8.XrController.pipelineModule(),
      this.module(),
    ])
    this.gestures()
    this.onStatus('camera')
    XR8.run({ canvas: this.canvas, allowedDevices: allowDesktop ? XR8.XrConfig.device().ANY : XR8.XrConfig.device().MOBILE })
  }

  private fit() {
    const k = Math.min(devicePixelRatio, 2)
    this.canvas.width = Math.round(innerWidth * k)
    this.canvas.height = Math.round(innerHeight * k)
  }

  /** Op ware grootte staat de raket honderden meters verderop, dus de camera moet ver kunnen kijken. */
  private reach() {
    const { camera } = this
    if (!camera) return
    camera.near = 0.08
    camera.far = 4000
    this.XR8.XrController.updateCameraProjectionMatrix({
      cam: { pixelRectWidth: this.canvas.width, pixelRectHeight: this.canvas.height, nearClipPlane: camera.near, farClipPlane: camera.far },
      origin: camera.position, facing: camera.quaternion,
    })
  }

  private module() {
    const seen = (e: { detail: Found }) => this.onImage(e.detail)
    return {
      name: 'aftellen',
      onStart: () => {
        const { scene, camera, renderer } = this.XR8.Threejs.xrScene()
        this.scene = scene
        this.camera = camera
        camera.position.set(0, 1.4, 0)
        this.reach()
        this.stage = new Stage(renderer, scene, camera, false)
        this.stage.anchor.visible = false
        this.onStatus('bouwen')
        void this.stage.show(this.sceneId).then(() => this.onStatus('gebouwd'), (e) => this.onStatus('fout', String(e?.message ?? e)))
        this.last = performance.now()
      },
      onUpdate: () => {
        const now = performance.now()
        const dt = (now - this.last) / 1000
        this.last = now
        if (!this.stage) return
        this.follow(Math.min(1, dt * 7), Math.min(1, dt * 12))
        if (this.placed !== 'nee') this.stage.update(dt)
      },
      onCameraStatusChange: ({ status }: { status: string }) => {
        if (status === 'hasVideo') this.onStatus(this.placed === 'nee' ? 'zoeken' : 'geplaatst')
        if (status === 'failed') this.onStatus('fout', 'Geen toegang tot de camera. Sta de camera toe in je browserinstellingen.')
      },
      onException: (e: unknown) => {
        console.error(e)
        this.onStatus('fout', 'AR stopte onverwacht. Laad de pagina opnieuw.')
      },
      listeners: [
        { event: 'reality.imagefound', process: seen },
        { event: 'reality.imageupdated', process: seen },
      ],
    }
  }

  private onImage(d: Found) {
    if (this.placed === 'tik') return
    const w = this.stage?.current
    if (!w) return
    const q = new THREE.Quaternion().copy(d.rotation as THREE.Quaternion)
    const pos = new THREE.Vector3().copy(d.position)
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
    const width = d.scaledWidth * d.scale, h = d.scaledHeight * d.scale
    this.widths.push(width)
    if (this.widths.length > 45) this.widths.shift()
    const mid = [...this.widths].sort((a, b) => a - b)[this.widths.length >> 1] * 0.95
    // Zodra iemand zelf de grootte kiest, blijft die staan
    if (this.placed === 'nee') this.goal.radius = mid
    else if (!this.sizeSet && Math.abs(mid / this.goal.radius - 1) > 0.03) this.goal.radius += (mid - this.goal.radius) * 0.1
    if (normal.y > 0.55) {
      // Poster ligt plat: het platform staat er middenop
      this.goal.pos.copy(pos)
      this.goal.yaw = Math.atan2(-up.x, -up.z)
    } else {
      // Poster hangt of staat op een scherm: het platform komt er als een plank uit
      const flat = new THREE.Vector3(normal.x, 0, normal.z).normalize()
      this.goal.pos.copy(pos).addScaledVector(up, -h * 0.42).addScaledVector(flat, width * 1.2)
      this.goal.yaw = Math.atan2(flat.x, flat.z)
    }
    if (this.placed === 'nee') this.settle('poster')
  }

  private settle(how: 'poster' | 'tik') {
    this.placed = how
    this.shown = undefined
    this.follow(1, 1)
    this.stage!.anchor.visible = true
    this.onStatus('geplaatst')
  }

  private follow(k: number, kSize: number) {
    const s = this.stage
    if (!s || this.placed === 'nee' || !s.current) return
    const want = (this.lifeSize ? RADIUS : this.goal.radius) * this.user.scale
    // Een andere raket staat er meteen op maat; verder verloopt de grootte vloeiend
    if (this.shown !== s.current) kSize = 1
    this.shown = s.current
    this.radius *= (want / this.radius) ** kSize
    const size = this.radius / RADIUS
    const a = s.anchor
    const to = (this.lifeSize ? this.far : this.goal.pos).clone().add(this.user.shift)
    // De plak grond is 2,6 meter dik en staat op tafel; op ware grootte ligt hij gelijk met de grond
    if (!this.lifeSize) to.y += 2.6 * size
    a.position.lerp(to, k)
    const yaw = (this.lifeSize ? this.farYaw : this.goal.yaw) + this.user.yaw
    a.rotation.y += Math.atan2(Math.sin(yaw - a.rotation.y), Math.cos(yaw - a.rotation.y)) * k
    s.setSize(size)
  }

  /** Punt op de vloer onder een schermpositie. */
  private floor(x: number, y: number, level: number) {
    if (!this.camera) return null
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.camera)
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -level), new THREE.Vector3())
  }

  private gestures() {
    const { canvas } = this
    const o = { signal: this.abort.signal }
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId)
      // De eerste vinger van een nieuw gebaar: wis vingers die iOS nooit heeft afgemeld
      if (e.isPrimary) this.pointers.clear()
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this.moved = 0
      this.pinch = undefined
    }, o)
    canvas.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId)
      if (!p) return
      const before = { ...p }
      p.x = e.clientX
      p.y = e.clientY
      this.moved += Math.hypot(p.x - before.x, p.y - before.y)
      if (this.placed === 'nee') return
      const [a, b] = [...this.pointers.values()]
      if (b) {
        const d = Math.max(60, Math.hypot(a.x - b.x, a.y - b.y)), ang = Math.atan2(b.y - a.y, b.x - a.x)
        this.pinch ??= { d, a: ang, scale: this.user.scale, yaw: this.user.yaw, zoom: false }
        // Draaien met twee vingers verandert de afstand altijd een beetje; dat telt nog niet als knijpen
        if (!this.pinch.zoom && Math.abs(Math.log(d / this.pinch.d)) > 0.12) {
          this.pinch.zoom = true
          this.pinch.d = d
        }
        if (this.pinch.zoom) this.setScale((this.pinch.scale * d) / this.pinch.d)
        this.user.yaw = this.pinch.yaw - (ang - this.pinch.a)
      } else if (this.moved > 8) {
        const y = this.stage!.anchor.position.y
        const f0 = this.floor(before.x, before.y, y), f1 = this.floor(p.x, p.y, y)
        if (f0 && f1 && f0.distanceTo(f1) < 3) this.user.shift.add(f1.sub(f0).setY(0))
      }
    }, o)
    const up = (e: PointerEvent) => {
      const tap = this.moved < 8 && this.pointers.size === 1 && e.type === 'pointerup'
      this.pointers.delete(e.pointerId)
      this.pinch = undefined
      if (tap && this.placed === 'nee' && this.stage?.current) {
        const p = this.floor(e.clientX, e.clientY, 0)
        if (!p || !this.camera || p.distanceTo(this.camera.position) > 8) return
        this.goal.pos.copy(p)
        this.goal.radius = 0.55
        this.goal.yaw = Math.atan2(this.camera.position.x - p.x, this.camera.position.z - p.z)
        this.settle('tik')
      }
    }
    canvas.addEventListener('pointerup', up, o)
    canvas.addEventListener('pointercancel', up, o)
  }

  async show(id: string) {
    this.sceneId = id
    if (!this.stage) return
    await this.stage.show(id)
  }

  setScale(scale: number) {
    this.user.scale = THREE.MathUtils.clamp(scale, SIZE.min, SIZE.max)
    this.sizeSet = true
    this.onSize(this.user.scale)
  }

  setLifeSize(on: boolean) {
    this.lifeSize = on
    if (on && this.camera) {
      const d = this.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
      this.far.copy(this.camera.position).addScaledVector(d, 260).setY(0)
      this.farYaw = Math.atan2(-d.x, -d.z)
    }
    this.shown = undefined
    this.follow(1, 1)
    this.user.scale = 1
    this.onSize(1)
    this.user.shift.set(0, 0, 0)
  }

  /** Opnieuw zoeken naar de poster of een plek op de vloer. */
  reset() {
    this.placed = 'nee'
    this.user = { scale: 1, yaw: 0, shift: new THREE.Vector3() }
    this.lifeSize = false
    this.widths = []
    this.sizeSet = false
    this.onSize(1)
    if (this.stage) this.stage.anchor.visible = false
    this.XR8?.XrController.recenter()
    this.onStatus('zoeken')
  }

  stop() {
    this.abort.abort()
    this.stage?.dispose()
    this.XR8?.stop()
    this.XR8?.clearCameraPipelineModules()
    this.scene = undefined
  }
  get isPlaced() {
    return this.placed !== 'nee'
  }
  get view() {
    return this.camera
  }
  get debug() {
    return { placed: this.placed, goal: this.goal, radius: this.radius, user: this.user, camera: this.camera, scene: this.scene }
  }
}
