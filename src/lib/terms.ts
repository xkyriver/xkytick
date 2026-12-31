import type { Lang } from './protocol'

// The date of the terms and the privacy policy (public pages /terms/ and
// /privacy/, and /pt/…). Raise it when either changes in a way that matters: it
// is kept with each family as what its parent accepted.
export const TERMS_VERSION = '2026-12-31'

export interface TermsChange {
  /** The day it starts to apply, as TERMS_VERSION will be written from then on. */
  version: string
  /** What changes, in a sentence or two. */
  text: Record<Lang, string>
}

/**
 * A change that matters, told to every parent in the app before it applies: the
 * privacy policy and the terms promise it. Publish it here first, with the new
 * text on the public pages and its date; when that day comes, set TERMS_VERSION
 * to the same date. It stays until each parent has read it. Null: nothing to tell.
 */
export const TERMS_CHANGE: TermsChange | null = null
