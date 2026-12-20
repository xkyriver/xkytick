<script lang="ts">
  import { feedback } from './act.svelte'
  import { t } from '../../lib/i18n/index.svelte'
</script>

{#if feedback.message}
  <div class="banner spread small" role={feedback.kind === 'error' ? 'alert' : 'status'} style={feedback.kind === 'ok' ? 'background: var(--green-bg)' : ''}>
    <span>{feedback.message}</span>
    <button class="link" onclick={() => (feedback.message = null)}>{t('Close')}</button>
  </div>
{/if}
