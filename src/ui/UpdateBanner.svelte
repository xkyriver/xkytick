<script lang="ts">
  import { app } from '../lib/store.svelte'
  import { applyUpdate, snoozeUpdate, update } from '../lib/update.svelte'
  import { t } from '../lib/i18n/index.svelte'

  const child = $derived(app.state?.role === 'child')
  // Nothing interrupts a child in the middle of a task: it waits until they are free.
  const busy = $derived(app.state?.role === 'child' && !!app.state.child?.active)
</script>

{#if update.ready && !update.snoozed && !busy}
  <div class="page update">
    <div class="banner spread" role="status">
      <span>{t('A new version is ready. Your data is kept.')}</span>
      <span class="row">
        <button class="primary" onclick={applyUpdate}>{t('Update')}</button>
        {#if !child}<button class="link" onclick={snoozeUpdate}>{t('Later')}</button>{/if}
      </span>
    </div>
  </div>
{/if}

<style>
  .update {
    padding-bottom: 0;
    min-height: 0;
  }
</style>
