import { t } from '../../../lib/i18n/index.svelte'
import type { ResetMode } from '../../../lib/protocol'

export const resetModes = (): [ResetMode, string][] => [
  ['permanent', t('Keep accumulating (never reset)')],
  ['manual', t('Reset only when I choose')],
  ['daily', t('Reset every day at midnight')],
  ['weekly', t('Reset every week')],
  ['monthly', t('Reset on the 1st of each month')],
]
