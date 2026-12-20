// The child the parent is looking at, remembered on this device.
const KEY = 'xkytick.child'

function initial(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

let current = $state<string | null>(initial())

export const selection = {
  get childId(): string | null {
    return current
  },
  set childId(v: string | null) {
    current = v
    try {
      if (v) localStorage.setItem(KEY, v)
    } catch {
      // ignore
    }
  },
}
