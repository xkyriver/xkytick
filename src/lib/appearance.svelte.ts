// Light, dark or like the device: the parent's choice, kept on this device.
// app.css has the colours of each. The child's screens have their own themes
// and always follow the device.

export const APPEARANCES = ['auto', 'light', 'dark'] as const
export type Appearance = (typeof APPEARANCES)[number]

const KEY = 'xkytick.appearance'

function stored(): Appearance {
  try {
    const v = localStorage.getItem(KEY)
    if (APPEARANCES.includes(v as Appearance)) return v as Appearance
  } catch {
    // Storage not available: the choice lasts until the app closes.
  }
  return 'auto'
}

export const appearance = $state<{ choice: Appearance }>({ choice: stored() })

export function chooseAppearance(choice: Appearance): void {
  appearance.choice = choice
  try {
    localStorage.setItem(KEY, choice)
  } catch {
    // see above
  }
}

export function showAppearance(choice: Appearance): void {
  if (choice === 'auto') delete document.documentElement.dataset.appearance
  else document.documentElement.dataset.appearance = choice
}
