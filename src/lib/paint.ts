import { CanvasTexture, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import { rng } from './math'

const std = (color: number, roughness: number, metalness = 0, extra: object = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...extra })

export const M = {
  white: std(0xe9eaea, 0.5),
  black: std(0x191a1c, 0.6),
  grey: std(0x8f9396, 0.6),
  steel: std(0xb9bec4, 0.32, 0.9),
  dark: std(0x3a3d42, 0.5, 0.6),
  soot: std(0x26262a, 0.75, 0.3, { side: DoubleSide }),
  nozzle: std(0x6d6a68, 0.35, 0.85, { side: DoubleSide }),
  copper: std(0x9a6a4c, 0.35, 0.8, { side: DoubleSide }),
  gold: std(0xd9a441, 0.3, 0.85),
  foam: std(0xb5622c, 0.95),
  red: std(0xa83226, 0.65),
  rust: std(0x8b3a2b, 0.7),
  tower: std(0x5d6268, 0.6, 0.4),
  towerDark: std(0x33373c, 0.55, 0.5),
  olive: std(0x6f7566, 0.6),
  concrete: std(0x9b9890, 0.95),
  concreteDark: std(0x55534e, 0.95),
  yellow: std(0xd6a429, 0.6),
  glass: std(0x0c1218, 0.12, 0.2),
  tile: std(0x17181b, 0.85),
  cherry: std(0x8d1420, 0.3, 0.3),
  leaf: std(0x4c6137, 0.95),
  water: std(0x2f5560, 0.12, 0.1),
}

export type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void

export function canvas(w: number, h: number, draw: Draw) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const c = el.getContext('2d')!
  draw(c, w, h)
  const t = new CanvasTexture(el)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  t.wrapS = RepeatWrapping
  return t
}

const skins = new Map<string, MeshStandardMaterial>()
/**
 * Beschilderde romp. In `draw` is de breedte de omtrek en y=0 de bovenkant; het midden van het doek kijkt naar voren.
 * `m` rekent meters om naar beeldpunten.
 */
export function skin(key: string, round: number, high: number, draw: (c: CanvasRenderingContext2D, p: Painter) => void, o: { roughness?: number; metalness?: number; px?: number } = {}) {
  let s = skins.get(key)
  if (!s) {
    const px = o.px ?? Math.min(30, 1536 / Math.max(round, high))
    const w = Math.round(round * px), h = Math.round(high * px)
    s = new MeshStandardMaterial({ roughness: o.roughness ?? 0.5, metalness: o.metalness ?? 0, map: canvas(w, h, (c) => draw(c, new Painter(c, w, h, px))) })
    skins.set(key, s)
  }
  return s
}

/** Tekent in meters: x is de afstand langs de omtrek vanaf de voorkant, y de hoogte vanaf de onderkant. */
export class Painter {
  private r = rng(11)
  constructor(readonly c: CanvasRenderingContext2D, readonly w: number, readonly h: number, readonly px: number) {}

  fill(color: string) {
    this.c.fillStyle = color
    this.c.fillRect(0, 0, this.w, this.h)
    return this
  }

  rect(color: string, x: number, y: number, w: number, h: number) {
    const { c, px } = this
    c.fillStyle = color
    const X = this.w / 2 + x * px, Y = this.h - (y + h) * px
    for (const o of [-this.w, 0, this.w]) c.fillRect(X + o, Y, w * px, h * px)
    return this
  }

  band(color: string, y: number, h: number) {
    return this.rect(color, -this.w / this.px / 2, y, this.w / this.px, h)
  }

  /** Rolpatroon: om en om zwarte vlakken rondom. */
  checks(color: string, y: number, h: number, n: number, shift = 0) {
    const q = this.w / this.px / (n * 2)
    for (let i = 0; i < n; i++) this.rect(color, (i * 2 + shift - n) * q, y, q, h)
    return this
  }

  /** Letters onder elkaar of, met `turn`, gekanteld langs de romp. (x, y) is het midden. */
  text(s: string, color: string, x: number, y: number, size: number, o: { turn?: boolean; stack?: boolean; weight?: number; font?: string } = {}) {
    const { c, px } = this
    c.save()
    c.translate(this.w / 2 + x * px, this.h - y * px)
    if (o.turn) c.rotate(-Math.PI / 2)
    c.fillStyle = color
    c.font = `${o.weight ?? 700} ${size * px}px ${o.font ?? 'Helvetica, Arial, sans-serif'}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (o.stack) [...s].forEach((l, i) => c.fillText(l, 0, (i - (s.length - 1) / 2) * size * px * 0.98))
    else c.fillText(s, 0, 0)
    c.restore()
    return this
  }

  flag(x: number, y: number, w: number) {
    const h = w * 0.55
    for (let i = 0; i < 7; i++) this.rect(i % 2 ? '#f2f2f2' : '#b3202c', x - w / 2, y - h / 2 + (i * h) / 7, w, h / 7 + 0.02)
    return this.rect('#22356b', x - w / 2, y, w * 0.42, h / 2)
  }

  /** Naden en lichte vlekken, zodat de romp niet van plastic lijkt. */
  panels(step: number, alpha = 0.1, n = 8) {
    const H = this.h / this.px, W = this.w / this.px
    for (let y = step; y < H; y += step) this.band(`rgba(20,24,30,${alpha})`, y, 0.05)
    for (let i = 0; i < n; i++) this.rect(`rgba(20,24,30,${alpha * 0.7})`, (i / n - 0.5) * W, 0, 0.04, H)
    for (let i = 0; i < 90; i++) this.rect(`rgba(${this.r() > 0.5 ? '255,255,255' : '40,44,50'},${this.r() * 0.05})`, (this.r() - 0.5) * W, this.r() * H, W * 0.1 * this.r(), H * 0.06 * this.r())
    return this
  }

  /** Strepen roet, dichter naar de onderkant. */
  sootTo(y: number, alpha: number) {
    const { c, px } = this
    const g = c.createLinearGradient(0, this.h, 0, this.h - y * px)
    g.addColorStop(0, `rgba(28,26,26,${alpha})`)
    g.addColorStop(0.7, `rgba(40,38,38,${alpha * 0.6})`)
    g.addColorStop(1, 'rgba(40,38,38,0)')
    c.fillStyle = g
    c.fillRect(0, this.h - y * px, this.w, y * px)
    for (let i = 0; i < 160; i++) {
      const l = this.r() * y
      this.rect(`rgba(${this.r() > 0.6 ? '225,225,225' : '20,20,20'},${this.r() * 0.13})`, (this.r() - 0.5) * (this.w / px), this.r() * y * 0.8, 0.06 + this.r() * 0.2, l * 0.5)
    }
    return this
  }
}
