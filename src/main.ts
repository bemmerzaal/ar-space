import QRCode from 'qrcode'
import { Vector3, type PerspectiveCamera } from 'three'
import { ArSession, loadEngine, SIZE, type ArStatus } from './ar'
import { Sound } from './audio'
import type { Phase } from './flight'
import { loading } from './loading'
import { flight, ROCKETS } from './rockets'
import { Viewer } from './viewer'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const body = document.body
const params = new URLSearchParams(location.search)

let current = ROCKETS.some((r) => r.id === params.get('raket')) ? params.get('raket')! : ROCKETS[0].id
let ar: ArSession | undefined
const viewer = new Viewer($<HTMLCanvasElement>('view'))
const stage = () => ar?.stage ?? viewer.stage
const sound = new Sound()
let soundChosen = false
function setSound(on: boolean) {
  sound.toggle(on)
  $('sound').setAttribute('aria-pressed', String(on))
}

// --- Keuzes ---
const list = $('rockets')
for (const r of ROCKETS) {
  const b = document.createElement('button')
  b.type = 'button'
  b.dataset.id = r.id
  b.textContent = r.title
  b.addEventListener('click', () => void choose(r.id))
  list.append(b)
}

function mark() {
  for (const b of list.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === current))
  const on = list.querySelector<HTMLElement>('[aria-pressed=true]')
  if (on) list.scrollTo({ left: on.offsetLeft - list.offsetLeft - 48 })
  const r = ROCKETS.find((q) => q.id === current)!
  $('blurb').textContent = r.blurb
  $('facts').textContent = `${r.height}, ${r.year}`
}

const isEngine = (path: string) => path.startsWith('xr/')
const build = (id: string) => loading(ROCKETS.find((r) => r.id === id)!.title, 'Naar het platform rijden', () => false)

async function choose(id: string) {
  current = id
  mark()
  setPaused(false)
  sound.hush()
  const wait = build(id)
  // Eerst het kaartje laten zien, want het bouwen houdt de telefoon even bezet
  await new Promise((ok) => setTimeout(ok, 30))
  try {
    if (current !== id) return
    if (ar) await ar.show(id)
    else await viewer.show(id)
    hook(id)
  } catch (e) {
    console.error(e)
    say('Deze raket kon niet laden. Kies hem opnieuw.')
  } finally {
    wait.end()
  }
}

/** Meldingen, geluid en knoppen aan de vlucht koppelen. */
function hook(id: string) {
  const f = flight(id)
  f.onText = (text) => say(text, 7000)
  f.onSound = (name, volume) => sound.cue(name, volume)
  f.onPhase = phase
  phase(f.phase)
}

function phase(p: Phase) {
  body.dataset.phase = p
  $('meter').hidden = p === 'klaar'
  $('launch').textContent = p === 'klaar' ? 'Lanceer' : p === 'baan' ? 'Terug naar het platform' : 'Stop'
  if (p === 'vlucht') navigator.vibrate?.([400, 60, 700, 60, 900])
}

$('launch').addEventListener('click', () => {
  const f = stage().current
  if (!f) return
  setPaused(false)
  if (f.phase === 'klaar') {
    if (!soundChosen) setSound(true)
    f.launch()
  } else {
    sound.hush()
    f.reset()
    say('')
    if (!ar) viewer.frame()
  }
})

// --- Meldingen ---
let hideAt = 0
function say(text: string, ms = 0) {
  const h = $('hint')
  h.textContent = text
  h.hidden = !text
  clearTimeout(hideAt)
  if (ms) hideAt = window.setTimeout(() => (h.hidden = true), ms)
}

// --- Meter en pijl ---
const whole = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 })
const one = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const clockText = (t: number) => {
  const a = Math.abs(t < 0 ? Math.floor(t) : Math.floor(t))
  return `T${t < 0 ? '−' : '+'}${a < 60 && t < 0 ? a : `${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`}`
}
const put = (id: string, text: string) => {
  const e = $(id)
  if (e.textContent !== text) e.textContent = text
}
const spot = new Vector3()
function arrow() {
  const f = stage().current, el = $('arrow')
  const camera: PerspectiveCamera | undefined = ar ? ar.view : viewer.camera
  const away = f && camera && ar && ar.isPlaced && (ar.lifeSize || f.phase !== 'klaar') && stage().focus(spot, true)
  if (!away) return void (el.hidden = true)
  camera.updateMatrixWorld()
  spot.applyMatrix4(camera.matrixWorldInverse)
  const behind = spot.z > 0
  const dx = spot.x, dy = spot.y
  spot.applyMatrix4(camera.projectionMatrix)
  if (!behind && Math.abs(spot.x) < 0.96 && Math.abs(spot.y) < 0.96) return void (el.hidden = true)
  const a = Math.atan2(-dy, dx), w = innerWidth / 2 - 52, h = innerHeight / 2 - 150
  const k = Math.min(w / Math.max(0.001, Math.abs(Math.cos(a))), h / Math.max(0.001, Math.abs(Math.sin(a))))
  el.style.transform = `translate(${innerWidth / 2 + Math.cos(a) * k}px, ${innerHeight / 2 + Math.sin(a) * k}px) rotate(${a}rad)`
  el.hidden = false
}
function hud() {
  requestAnimationFrame(hud)
  const f = stage().current
  sound.update(f)
  arrow()
  if (!f || f.phase === 'klaar') return
  put('m-t', clockText(f.T))
  put('m-h', f.km < 1 ? `${whole.format(f.km * 1000)} m` : f.km < 10 ? `${one.format(f.km)} km` : `${whole.format(f.km)} km`)
  put('m-v', `${whole.format(f.v < 1000 ? f.v : Math.round(f.v / 10) * 10)} km/u`)
}

// --- Pauze ---
/** Alleen de vlucht staat stil. De AR-motor volgt je gewoon, zodat je om de raket heen kunt lopen. */
function setPaused(on: boolean) {
  stage().paused = on
  sound.pause(on)
  const b = $('pause')
  if (on) b.dataset.paused = ''
  else delete b.dataset.paused
  b.querySelector('span')!.textContent = on ? 'Speel af' : 'Pauzeer'
}

let arWait: ReturnType<typeof loading> | undefined
function status(s: ArStatus, detail?: string) {
  if (s === 'bouwen') arWait = build(current)
  if (s === 'gebouwd' || s === 'fout') arWait?.end()
  if (s === 'gebouwd') hook(current)
  if (s === 'camera') say('Geef toegang tot je camera.')
  if (s === 'zoeken') say('Richt op de vloer en tik waar het platform moet komen. Of scan de poster.')
  if (s !== 'bouwen' && s !== 'gebouwd') {
    $('sizer').hidden = s !== 'geplaatst'
    if (s === 'geplaatst') body.dataset.placed = ''
    else delete body.dataset.placed
  }
  if (s === 'geplaatst') say('Sleep om te verplaatsen, draai met twee vingers. Klaar? Lanceer en volg hem met je telefoon.', 7000)
  if (s === 'fout') {
    setClean(false)
    say(detail ?? 'AR werkt hier niet.')
  }
}

// --- Alleen beeld ---
let cleanTip = 0
function setClean(on: boolean) {
  if (on === 'clean' in body.dataset) return
  clearTimeout(cleanTip)
  viewer.setBare(on)
  if (on) {
    body.dataset.clean = 'tip'
    cleanTip = window.setTimeout(() => (body.dataset.clean = ''), 2600)
    // Op Android en computers verdwijnt ook de adresbalk; Safari op iPhone kan dit niet
    void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {})
  } else {
    delete body.dataset.clean
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }
}
$('clean').addEventListener('click', () => setClean(true))
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) setClean(false)
})
document.addEventListener('keydown', () => setClean(false))
// Eén korte tik haalt de knoppen terug; slepen en knijpen blijven gewoon werken
let tap: { id: number; x: number; y: number; t: number } | undefined
document.addEventListener('pointerdown', (e) => {
  tap = e.isPrimary && 'clean' in body.dataset ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp } : undefined
}, true)
document.addEventListener('pointerup', (e) => {
  if (tap?.id === e.pointerId && e.timeStamp - tap.t < 400 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) setClean(false)
}, true)

// --- Grootte ---
// De schuif loopt in verhoudingen: naar links even ver kleiner als naar rechts groter, met 100% in het midden
const slider = $<HTMLInputElement>('size')
const span = Math.log(SIZE.max)
const toScale = (v: number) => (Math.abs(v) < 4 ? 1 : Math.exp((v / 100) * span))
function showSize(scale: number) {
  const text = `${Math.round(scale * 100)}%`
  if (document.activeElement !== slider || Math.abs(toScale(+slider.value) - scale) > 0.02 * scale) slider.value = String(Math.round((Math.log(scale) / span) * 100))
  slider.setAttribute('aria-valuetext', text)
  $('percent').textContent = text
}
slider.addEventListener('input', () => ar?.setScale(toScale(+slider.value)))

// --- AR ---
const mobile = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))
const testAr = params.has('artest')
if (!mobile && !testAr) {
  $('start').hidden = true
  $('handoff').hidden = false
  const link = new URL(location.href)
  link.hash = ''
  void QRCode.toCanvas($<HTMLCanvasElement>('qr'), link.href, { width: 264, margin: 2, color: { dark: '#15181c', light: '#ffffff' } })
}

async function startAr() {
  // Deze tik is het moment waarop iOS geluid toestaat
  if (!soundChosen) setSound(true)
  const canvas = document.createElement('canvas')
  canvas.id = 'ar'
  canvas.setAttribute('aria-label', 'Camerabeeld met de gekozen raket')
  $('view').after(canvas)
  viewer.stage.current?.reset()
  viewer.stop()
  body.dataset.mode = 'ar'
  $('life').setAttribute('aria-pressed', 'false')
  say('')
  const wait = loading('AR starten', 'AR-motor ophalen', isEngine, 'Camera klaarzetten')
  ar = new ArSession(canvas, current, status, showSize)
  if (testAr) (window as unknown as { ar: ArSession }).ar = ar
  try {
    await ar.start(testAr)
    wait.end()
  } catch (e) {
    wait.end()
    stopAr()
    say(e instanceof Error ? e.message : 'AR kon niet starten.', 7000)
  }
}

function stopAr() {
  arWait?.end()
  setPaused(false)
  ar?.stop()
  ar = undefined
  $('ar')?.remove()
  body.dataset.mode = 'home'
  delete body.dataset.placed
  setClean(false)
  $('sizer').hidden = true
  showSize(1)
  say('')
  viewer.start()
  void choose(current)
}

$('start').addEventListener('click', () => void startAr())
$('close').addEventListener('click', stopAr)
$('again').addEventListener('click', () => {
  stage().current?.reset()
  sound.hush()
  setPaused(false)
  ar?.reset()
  $('life').setAttribute('aria-pressed', 'false')
})
$('pause').addEventListener('click', () => {
  const on = !stage().paused
  setPaused(on)
  say(on ? (ar ? 'Alles staat stil. Loop er gerust omheen.' : 'Alles staat stil. Sleep om te draaien.') : '', 3000)
})
$('life').addEventListener('click', (e) => {
  if (!ar?.isPlaced) return
  const on = !ar.lifeSize
  ar.setLifeSize(on)
  ;(e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(on))
  say(on ? 'Ware grootte, 260 meter verderop. Dit werkt het best buiten.' : 'Terug op tafelformaat.', 4500)
})
$('sound').addEventListener('click', () => {
  soundChosen = true
  setSound(!sound.on)
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) viewer.stop()
  else if (!ar) viewer.start()
})

const boot = loading('Aftellen', 'Geluid ophalen', (p) => p.startsWith('sound/'), 'Raket oprichten')
sound.fetch()
// De hoogtestrepen worden getekend met het lettertype van de app
void Promise.all([document.fonts.load("700 20px 'B612'"), document.fonts.load("400 20px 'B612'")]).catch(() => {}).then(async () => {
  mark()
  await new Promise((ok) => setTimeout(ok, 30))
  await viewer.show(current)
  hook(current)
  boot.end()
  viewer.start()
  hud()
  ;(window as unknown as { started: boolean }).started = true
  // Alvast klaarzetten, zodat AR na de tik meteen start
  if (mobile) setTimeout(() => void loadEngine().catch(() => {}), 1500)
}).catch((e) => {
  console.error(e)
  ;(window as unknown as { bootFailed: () => void }).bootFailed()
})
if (params.has('debug')) Object.assign(window, { viewer, sound, choose })
