import type { Flight } from './flight'
import { track } from './lib/progress'

const base = import.meta.env.BASE_URL
const LOOPS = ['pad', 'roar', 'crackle'] as const
const CUES = ['boom', 'clunk', 'liftoff', 'tower', 'maxq', 'throttle', 'meco', 'sep', 'boosters', 'fairing', 'orbit', 'landed', 'both', 'caught', 'decollage', 'kosmos', 'count-en', 'count-fr', 'count-ru']

interface Channel { gain: GainNode; tone: BiquadFilterNode; roar: GainNode; crackle: GainNode }

/**
 * Motorgeluid dat meebeweegt met de vlucht, en losse geluiden en radiostemmen op het juiste moment.
 * Hoe ijler de lucht, hoe doffer en zachter: in de ruimte hoor je alleen de radio nog.
 */
export class Sound {
  private ctx?: AudioContext
  private out?: GainNode
  private pad?: GainNode
  private up?: Channel
  private down?: Channel
  private buffers = new Map<string, Promise<AudioBuffer>>()
  private raw = new Map<string, Promise<ArrayBuffer>>()
  private live = new Set<AudioBufferSourceNode>()
  on = false
  private paused = false

  constructor() {
    // iOS onderbreekt het geluid bij een telefoontje of als de camera start
    const wake = () => {
      if (this.on && !this.paused && !document.hidden && this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
    }
    document.addEventListener('pointerup', wake)
    document.addEventListener('visibilitychange', () => (document.hidden ? void this.ctx?.suspend() : wake()))
  }

  /** Bestanden alvast ophalen; uitpakken kan pas na een tik. */
  fetch() {
    for (const n of [...LOOPS, ...CUES]) void this.get(n).catch(() => {})
  }

  private get(name: string) {
    let p = this.raw.get(name)
    if (!p) {
      p = track(`sound/${name}.mp3`, async () => {
        const r = await fetch(`${base}sound/${name}.mp3`)
        if (!r.ok) throw new Error(`Geluid ${name} ontbreekt`)
        return r.arrayBuffer()
      })
      this.raw.set(name, p)
      p.catch(() => this.raw.delete(name))
    }
    return p
  }

  private load(name: string) {
    let b = this.buffers.get(name)
    if (!b) {
      b = this.get(name).then((d) => this.ctx!.decodeAudioData(d.slice(0)))
      this.buffers.set(name, b)
      b.catch(() => this.buffers.delete(name))
    }
    return b
  }

  /** Aanzetten moet vanuit een tik gebeuren, anders blijft het op iOS stil. */
  toggle(on = !this.on) {
    this.on = on
    if (on && !this.ctx) this.build()
    if (!this.ctx || !this.out) return
    if (on && !this.paused) void this.ctx.resume()
    this.out.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.08)
  }

  private build() {
    // Als film of muziek afspelen: dan klinkt het ook als de iPhone op stil staat
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    const c = (this.ctx = new AudioContext())
    const press = c.createDynamicsCompressor()
    press.threshold.value = -14
    press.ratio.value = 8
    this.out = c.createGain()
    this.out.connect(press).connect(c.destination)
    this.pad = c.createGain()
    this.pad.gain.value = 0
    this.pad.connect(this.out)
    this.loop('pad', this.pad)
    const channel = (rate: number): Channel => {
      const gain = c.createGain(), tone = c.createBiquadFilter(), roar = c.createGain(), crackle = c.createGain()
      gain.gain.value = roar.gain.value = crackle.gain.value = 0
      tone.type = 'lowpass'
      // Telefoonspeakers halen de diepe bas niet; een bult rond 180 Hz maakt het toch zwaar
      const body = c.createBiquadFilter()
      body.type = 'peaking'
      body.frequency.value = 180
      body.gain.value = 5
      roar.connect(tone)
      crackle.connect(tone)
      tone.connect(body).connect(gain).connect(this.out!)
      this.loop('roar', roar, rate)
      this.loop('crackle', crackle, rate * 0.94)
      return { gain, tone, roar, crackle }
    }
    this.up = channel(1)
    this.down = channel(1.18)
    CUES.forEach((n) => void this.load(n).catch(() => {}))
  }

  private loop(name: string, to: AudioNode, rate = 1) {
    void this.load(name).then((b) => {
      const s = this.ctx!.createBufferSource()
      s.buffer = b
      s.loop = true
      // Het stukje stilte dat mp3 toevoegt overslaan
      s.loopStart = 0.06
      s.loopEnd = b.duration - 0.06
      s.playbackRate.value = rate
      s.connect(to)
      s.start(0, 0.06)
    }).catch(() => {})
  }

  pause(on: boolean) {
    if (on === this.paused) return
    this.paused = on
    if (on) void this.ctx?.suspend()
    else if (this.on && !document.hidden) void this.ctx?.resume()
  }

  cue(name: string, volume = 1, offset = 0) {
    if (!this.on || !this.ctx || !this.out) return
    const asked = this.ctx.currentTime
    void this.load(name).then((b) => {
      const c = this.ctx!, late = c.currentTime - asked
      if (late > 1.5) return
      const s = c.createBufferSource(), g = c.createGain()
      s.buffer = b
      g.gain.value = volume
      s.connect(g).connect(this.out!)
      s.start(0, offset + late)
      this.live.add(s)
      s.onended = () => this.live.delete(s)
    }).catch(() => {})
  }

  /** Alles wat nog klinkt stoppen, bijvoorbeeld bij opnieuw beginnen. */
  hush() {
    this.live.forEach((s) => s.stop())
    this.live.clear()
  }

  update(f?: Flight) {
    const { ctx, up, down } = this
    if (!ctx || !up || !down || !this.pad) return
    const t = ctx.currentTime
    const set = (p: AudioParam, v: number, slow = 0.12) => p.setTargetAtTime(v, t, slow)
    const n = f?.noise ?? { up: 0, solid: 0, down: 0, downKm: 0 }
    set(this.pad.gain, f && f.s < 1 ? 0.5 * (1 - n.up) : 0, 0.4)
    const channel = (c: Channel, power: number, solid: number, km: number, loud: number) => {
      const air = Math.exp(-km / 26)
      set(c.gain.gain, loud * power * (0.07 + 0.93 * air), 0.18)
      set(c.tone.frequency, 260 + 9000 * air ** 1.6)
      set(c.roar.gain, 0.85 - solid * 0.35)
      set(c.crackle.gain, 0.22 + solid * 0.7)
    }
    channel(up, n.up, n.solid, f?.km ?? 0, 0.95)
    channel(down, n.down, 0, n.downKm, 0.6)
  }
}
