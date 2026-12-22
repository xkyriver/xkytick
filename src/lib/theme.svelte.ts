// The look the child chose, kept on this device. It changes only colours and
// drawings: times, points and rules look and work the same in every theme.

export const THEMES = ['space', 'sea', 'forest', 'dinos', 'plain'] as const
export type Theme = (typeof THEMES)[number]

const KEY = 'xkytick.theme'

function stored(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    if (THEMES.includes(v as Theme)) return v as Theme
  } catch {
    // Storage not available: the choice lasts until the app closes.
  }
  return 'space'
}

export const look = $state<{ theme: Theme }>({ theme: stored() })

export function chooseTheme(theme: Theme): void {
  look.theme = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // see above
  }
}
