// Interface language per device: European Portuguese ("tu") or US English.
// Strings are written in English in the code and looked up in PT by that same
// text, so a missing translation shows English instead of a key. Tasks,
// notes and guardians carry both languages themselves (catalogue.ts, guardians.ts).

import type { Lang } from '../protocol'
import { PT } from './pt'

const KEY = 'xkytick.lang'

function saved(): Lang | null {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'en-US' || v === 'pt-PT') return v
  } catch {
    // no storage
  }
  return null
}

export function detectLang(): Lang {
  return saved() ?? (typeof navigator !== 'undefined' && /^pt/i.test(navigator.language ?? '') ? 'pt-PT' : 'en-US')
}

export const i18n = $state<{ lang: Lang }>({ lang: detectLang() })

export function setLang(lang: Lang): void {
  i18n.lang = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // no storage
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lang
}

function fill(s: string, params?: Record<string, string | number>): string {
  if (!params) return s
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
}

/** Translates an English source string. */
export function t(s: string, params?: Record<string, string | number>): string {
  return fill(i18n.lang === 'pt-PT' ? (PT[s] ?? s) : s, params)
}

/** Singular or plural by count; both forms are source strings. */
export function plural(n: number, one: string, many: string, params?: Record<string, string | number>): string {
  return t(n === 1 ? one : many, { n, ...params })
}

export const locale = () => i18n.lang
