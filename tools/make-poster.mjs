// Maakt de poster: de raketten zelf op schaal, een QR-code, de print-pdf en het AR-doel.
// Start eerst `npm run dev`, dan: node tools/make-poster.mjs https://jouw-adres.nl/   (nodig: playwright)
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
const need = createRequire(import.meta.url)
const { chromium } = need('playwright'), QRCode = need('qrcode')
const url = process.argv[2] ?? 'https://bemmerzaal.github.io/ar-space/', dev = process.env.DEV ?? 'http://localhost:5173/'
const pub = new URL('../public/', import.meta.url).pathname
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const app = await b.newPage({ viewport: { width: 800, height: 900 } })
await app.goto(dev + '?debug')
await app.waitForFunction(() => window.started, null, { timeout: 90000 })
const PX = 9.4
const shots = await app.evaluate(async (PX) => {
  viewer.stop()
  const out = []
  for (const id of ['vostok', 'saturn5', 'shuttle', 'ariane5', 'falcon9', 'falconheavy', 'starship']) {
    await viewer.stage.show(id)
    const f = viewer.stage.current, w = id === 'shuttle' ? 28 : 24, h = f.vehicle.height + 2
    viewer.stage.update(0.5)
    f.pad.group.visible = false
    f.smoke.visible = false
    const hide = viewer.scene.children.filter((c) => c.isMesh)
    hide.forEach((c) => (c.visible = false))
    const y0 = f.pad.mount - 1
    // Een heel verre camera met een smalle hoek geeft een bijna recht aanzicht
    const c = viewer.camera, d = 3000
    viewer.renderer.setPixelRatio(1)
    viewer.renderer.setSize(Math.round(w * PX), Math.round(h * PX), false)
    c.clearViewOffset()
    c.aspect = w / h
    c.fov = (2 * Math.atan(h / 2 / d) * 180) / Math.PI
    c.near = 2900
    c.far = 3200
    c.updateProjectionMatrix()
    c.position.set(d * 0.25, y0 + h / 2, d * 0.968)
    c.lookAt(0, y0 + h / 2, 0)
    viewer.renderer.setClearColor(0xffffff, 1)
    viewer.renderer.render(viewer.scene, c)
    const el = viewer.renderer.domElement, x = document.createElement('canvas')
    x.width = el.width
    x.height = el.height
    const g = x.getContext('2d')
    g.drawImage(el, 0, 0)
    // Wit rondom doorzichtig maken, vanaf de randen
    const im = g.getImageData(0, 0, x.width, x.height), p = im.data, W = x.width, H = x.height, todo = [], seen = new Uint8Array(W * H)
    const white = (i) => p[i * 4] > 252 && p[i * 4 + 1] > 252 && p[i * 4 + 2] > 252
    for (let i = 0; i < W; i++) todo.push(i, (H - 1) * W + i)
    for (let i = 0; i < H; i++) todo.push(i * W, i * W + W - 1)
    while (todo.length) {
      const i = todo.pop()
      if (i < 0 || i >= W * H || seen[i] || !white(i)) continue
      seen[i] = 1
      p[i * 4 + 3] = 0
      if (i % W) todo.push(i - 1)
      if (i % W < W - 1) todo.push(i + 1)
      todo.push(i - W, i + W)
    }
    g.putImageData(im, 0, 0)
    f.pad.group.visible = f.smoke.visible = true
    hide.forEach((c) => (c.visible = true))
    out.push({ id, src: x.toDataURL(), w: W, h: H })
  }
  return out
}, PX)

// Grillige zwart-witte blokken: het rolpatroon van raketten, maar nergens hetzelfde, zodat de camera houvast heeft
let a = 77
const r = () => ((a = (a * 16807) % 2147483647) / 2147483647)
let blocks = ''
const split = (x, y, w, h, n) => {
  if (n && (w > 210 || h > 210 || r() < 0.72)) {
    const k = 0.32 + r() * 0.36
    if (w > h * (0.7 + r() * 0.6)) return split(x, y, w * k, h, n - 1), split(x + w * k, y, w * (1 - k), h, n - 1)
    return split(x, y, w, h * k, n - 1), split(x, y + h * k, w, h * (1 - k), n - 1)
  }
  const c = r()
  blocks += `<rect x="${x}" y="${y}" width="${w + 0.5}" height="${h + 0.5}" fill="${c < 0.42 ? '#15181c' : c < 0.8 ? '#f6f7f7' : c < 0.93 ? '#c6cbcf' : '#f0561d'}"/>`
}
split(0, 1500, 1800, 900, 9)
const names = { vostok: 'Vostok', saturn5: 'Saturn V', shuttle: 'Shuttle', ariane5: 'Ariane 5', falcon9: 'Falcon 9', falconheavy: 'Heavy', starship: 'Starship' }
const base = 1460
const at = [170, 395, 650, 890, 1105, 1330, 1575]
const ticks = Array.from({ length: 13 }, (_, i) => `<path d="M0 ${base - i * 10 * PX}h${i % 5 ? 28 : 1800}" stroke="${i % 5 ? '#15181c' : '#c6cbcf'}" stroke-width="${i % 5 ? 4 : 3}"/>${i && i % 5 === 0 ? `<text x="14" y="${base - i * 10 * PX - 12}" font-size="30">${i * 10} m</text>` : ''}`).join('')
const qr = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules, cell = Math.floor(600 / (qr.size + 6)), S = cell * (qr.size + 6), qx = 900 - S / 2, qy = 1950 - S / 2
let code = `<rect x="${qx}" y="${qy}" width="${S}" height="${S}" fill="#fff"/>`
for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) if (qr.get(y, x)) code += `<rect x="${qx + (x + 3) * cell}" y="${qy + (y + 3) * cell}" width="${cell}" height="${cell}" fill="#15181c"/>`
const svg = `<svg xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" viewBox="0 0 1800 2400" font-family="B612" fill="#15181c"><rect width="1800" height="2400" fill="#f6f7f7"/>
  <text x="70" y="190" font-size="170" font-weight="700" letter-spacing="-5">Aftellen</text>
  <text x="980" y="112" font-size="50">Scan de code. Houd je</text><text x="980" y="180" font-size="50">telefoon boven de poster.</text>
  ${ticks}${blocks}
  ${shots.map((s, i) => `<image href="${s.src}" x="${at[i] - s.w / 2}" y="${base - s.h + PX}" width="${s.w}" height="${s.h}"/>`).join('')}
  <rect y="${base}" width="1800" height="58" fill="#15181c"/>
  ${shots.map((s, i) => `<text x="${at[i]}" y="${base + 41}" font-size="34" font-weight="700" fill="#f6f7f7" text-anchor="middle">${names[s.id]}</text>`).join('')}
  ${code}</svg>`
await app.evaluate((svg) => {
  document.documentElement.innerHTML = document.head.outerHTML + `<body style="margin:0;background:#fff;overflow:visible">${svg}</body>`
  document.querySelectorAll('style').forEach((s) => !s.textContent.includes('@font-face') && s.remove())
  const s = document.createElement('style')
  s.textContent = '@page{size:A4;margin:0} html,body{height:auto!important;overflow:visible!important} svg{display:block;width:100%}'
  document.head.append(s)
}, svg)
await app.setViewportSize({ width: 1800, height: 2400 })
await app.evaluate(() => document.fonts.ready)
await app.waitForTimeout(500)
await app.screenshot({ path: pub + 'poster.png' })
await app.pdf({ path: pub + 'poster.pdf', width: '210mm', height: '280mm', printBackground: true, pageRanges: '1' })
mkdirSync(pub + 'target', { recursive: true })
await app.setViewportSize({ width: 480, height: 640 })
await app.evaluate(() => (document.body.style.filter = 'grayscale(1)'))
await app.screenshot({ path: pub + 'target/poster_luminance.jpg', type: 'jpeg', quality: 92 })
const now = Date.now(), img = 'poster_luminance.jpg'
writeFileSync(pub + 'target/poster.json', JSON.stringify({
  imagePath: 'target/' + img, metadata: null, name: 'poster', type: 'PLANAR',
  properties: { top: 0, left: 0, width: 1800, height: 2400, isRotated: false, originalWidth: 1800, originalHeight: 2400 },
  resources: { originalImage: img, croppedImage: img, thumbnailImage: img, luminanceImage: img }, created: now, updated: now,
}, null, 2))
await b.close()
console.log('Poster gemaakt voor', url)
