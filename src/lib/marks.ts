import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Sprite, SpriteMaterial, type Vector3 } from 'three'
import { smooth } from './math'
import { canvas } from './paint'

const STEPS: [number, string, string][] = [
  [1, '1 km', 'boven de Burj Khalifa'],
  [10, '10 km', 'hier vliegen vliegtuigen'],
  [39, '39 km', 'hier sprong Baumgartner'],
  [100, '100 km', 'hier begint de ruimte'],
]

/** Hoogtestrepen naast de baan. Ze verschijnen als de raket erlangs komt. */
export class Marks extends Group {
  private list = STEPS.map(([km, big, small]) => {
    const map = canvas(512, 150, (c) => {
      c.fillStyle = '#f6f7f7'
      c.fillRect(0, 0, 512, 150)
      c.fillStyle = km === 100 ? '#f0561d' : '#15181c'
      c.fillRect(0, 0, 18, 150)
      c.fillStyle = '#15181c'
      c.textBaseline = 'middle'
      c.font = "700 62px 'B612', sans-serif"
      c.fillText(big, 42, 52)
      c.font = "400 34px 'B612', sans-serif"
      c.fillText(small, 42, 112)
    })
    const s = new Sprite(new SpriteMaterial({ map, transparent: true, opacity: 0, depthWrite: false }))
    s.scale.set(48, 14, 1)
    s.center.set(0, 0.5)
    s.renderOrder = 8
    const line = new Mesh(new PlaneGeometry(20, 0.7), new MeshBasicMaterial({ color: km === 100 ? 0xf0561d : 0xf6f7f7, transparent: true, opacity: 0, depthWrite: false }))
    line.renderOrder = 8
    this.add(s, line)
    return { km, s, line, age: -1 }
  })

  constructor() {
    super()
    this.reset()
  }

  reset() {
    for (const m of this.list) {
      m.age = -1
      m.s.visible = m.line.visible = false
    }
  }

  step(dt: number, km: number, at: Vector3) {
    for (const m of this.list) {
      if (m.age < 0 && km >= m.km) {
        m.age = 0
        m.line.position.set(at.x + 22, at.y, at.z)
        m.s.position.set(at.x + 32, at.y, at.z)
        m.line.visible = m.s.visible = true
      }
      if (m.age < 0) continue
      m.age += dt
      const a = smooth(0, 0.4, m.age) * (1 - smooth(m.km === 100 ? 11 : 6, m.km === 100 ? 13 : 8, m.age))
      m.s.material.opacity = m.line.material.opacity = a
      m.line.visible = m.s.visible = a > 0
    }
  }
}
