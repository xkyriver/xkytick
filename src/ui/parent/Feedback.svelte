<script lang="ts">
  import { onDestroy } from 'svelte'
  import { feedback } from './act.svelte'
  import { t } from '../../lib/i18n/index.svelte'

  // A confirmation leaves by itself; a problem stays until it is closed.
  // Neither follows the parent to another screen.
  const CONFIRMATION_MS = 6000
  $effect(() => {
    if (!feedback.message || feedback.kind !== 'ok') return
    const timer = setTimeout(() => (feedback.message = null), CONFIRMATION_MS)
    return () => clearTimeout(timer)
  })
  onDestroy(() => (feedback.message = null))
</script>

{#if feedback.message}
  <div class="banner spread small" role={feedback.kind === 'error' ? 'alert' : 'status'} style={feedback.kind === 'ok' ? 'background: var(--green-bg)' : ''}>
    <span>{feedback.message}</span>
    <button class="link" onclick={() => (feedback.message = null)}>{t('Close')}</button>
  </div>
{/if}
