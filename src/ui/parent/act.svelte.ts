// Runs a parent command and turns refusals into a message. A conflict means
// another session changed the same thing first: the screen shows the current
// state and nothing is applied twice.

import { ApiError, command } from '../../lib/api'
import { refresh } from '../../lib/store.svelte'
import { t } from '../../lib/i18n/index.svelte'
import type { Command } from '../../lib/protocol'

export const feedback = $state<{ message: string | null; kind: 'ok' | 'error' }>({ message: null, kind: 'ok' })

export function errorText(e: unknown): string {
  if (!(e instanceof ApiError)) return t('Something went wrong. Try again.')
  switch (e.code) {
    case 'offline':
      return t('No connection: nothing was changed. Try again when the connection returns.')
    case 'wrongChild':
      return t('This entry belongs to another child. Nothing was changed.')
    case 'entryChanged':
      return t('This entry was changed elsewhere in the meantime. The form now shows the current values: check them and save again.')
    case 'conflict':
    case 'wrongState':
      return t('This task was changed elsewhere in the meantime. The screen now shows the current state.')
    case 'childBusy':
      return t('The child already has a task running, paused or waiting for review.')
    case 'timeNonexistent':
      return t('That time does not exist on that day (clock change). Choose another time.')
    case 'timeInPast':
      return t('That time has already passed.')
    case 'timeInvalid':
      return t('Invalid date or time.')
    case 'updateRequired':
      return t('This app is out of date. Reload the page and try again.')
    case 'pointsChanged':
      return t('The points changed while saving. Review the new amount and confirm again.')
    case 'timeBasisRequired':
      return t('Choose which time to use before deciding.')
    case 'durationInvalid':
      return t('The duration must be between 10 seconds and 24 hours.')
    case 'valueInvalid':
      return t('Invalid number of points.')
    case 'shelfChanged':
      return t('The order was changed on another device in the meantime. The list now shows it: make your changes again.')
    case 'nameInvalid':
    case 'noteInvalid':
      return t('Choose from the list. If it does not show, reload the page.')
    case 'guardianTaken':
      return t('Another child already has this guardian. Choose another one.')
    case 'minutesInvalid':
      return t('Each point must be worth 1 to 240 minutes.')
    case 'daysRequired':
      return t('Choose at least one day.')
    case 'noChange':
      return t('Nothing changed.')
    case 'alreadyVoided':
      return t('This entry was already deleted.')
    case 'notManualMode':
      return t('Manual reset is only available in the manual mode.')
    case 'tooMany':
      return t('You reached the limit of {max}. Remove one you no longer use.', { max: Number(e.params?.max) })
    case 'dailyLimit':
      return t('Your family reached the limit of changes for today. It starts again tomorrow.')
    case 'tooManyRequests':
      return t('Too many attempts from this connection. Try again later.')
    case 'noSubscription':
      return t('Turn alerts on for this device first.')
    case 'forbidden':
      return t('Not allowed.')
    case 'notFound':
      return t('Not found. It may have been removed.')
    default:
      return t('Something went wrong ({code}). Try again.', { code: e.code })
  }
}

/** The refusal of the last `act()` that failed, for screens that react to a specific code. */
export const lastRefusal: { error: ApiError | null } = { error: null }

export async function act(cmd: Command, okMessage?: string): Promise<Record<string, unknown> | null> {
  lastRefusal.error = null
  try {
    const r = await command(cmd)
    feedback.message = okMessage ?? null
    feedback.kind = 'ok'
    await refresh()
    return r
  } catch (e) {
    lastRefusal.error = e instanceof ApiError ? e : null
    feedback.message = errorText(e)
    feedback.kind = 'error'
    await refresh()
    return null
  }
}
