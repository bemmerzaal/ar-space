declare const __SIZES__: Record<string, number>

/** Houdt bij hoeveel bytes er binnen zijn, zodat de laadbalk echte voortgang toont. */
interface Item { done: number; total: number }
const items = new Map<string, Item>()
const waiting = new Map<Promise<unknown>, string>()
const watchers = new Set<() => void>()
const changed = () => watchers.forEach((w) => w())

/** `path` is het pad vanaf de basis, zoals in `public`. */
export function track<T>(path: string, job: (seen: (bytes: number) => void) => Promise<T>, guess = 200_000): Promise<T> {
  const item = { done: 0, total: __SIZES__[path] ?? guess }
  items.set(path, item)
  const p = job((n) => {
    item.done = Math.min(item.total, n)
    changed()
  })
  const end = () => {
    item.done = item.total
    waiting.delete(p)
    changed()
  }
  waiting.set(p, path)
  p.then(end, end)
  changed()
  return p
}

/** Klaar als de plaatjes die nu onderweg zijn, binnen zijn. Een mislukt plaatje houdt de wereld niet tegen. */
export const pictures = () => Promise.allSettled([...waiting].filter(([, path]) => path.startsWith('tex/')).map(([p]) => p))

/** Volgt alleen wat vanaf nu nog binnen moet komen; het deel loopt nooit terug. Geeft een functie om te stoppen. */
export function watch(only: (path: string) => boolean, on: (part: number) => void) {
  const before = new Map([...items].filter(([, i]) => i.done >= i.total))
  let best = 0
  const check = () => {
    let done = 0, total = 0
    for (const [path, i] of items) if (only(path) && before.get(path) !== i) {
      done += i.done
      total += i.total
    }
    if (total) on((best = Math.max(best, done / total)))
  }
  watchers.add(check)
  check()
  return () => void watchers.delete(check)
}
