<script lang="ts">
  import { refresh, signOut, signOutProblem } from '../lib/store.svelte'
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'

  onMount(() => {
    const id = setInterval(refresh, 4000)
    return () => clearInterval(id)
  })
  let problem = $state<string | null>(null)
</script>

<main class="page" style="max-width: 520px">
  <div class="card stack">
    <h1>{t('Almost there')}</h1>
    <p>{t('The parent must confirm this device on their screen.')}</p>
    <p class="muted small">{t('This screen updates by itself.')}</p>
    {#if problem}<p class="banner small" role="alert">{problem}</p>{/if}
    <button class="link" onclick={async () => (problem = signOutProblem(await signOut()))}>{t('Cancel pairing')}</button>
  </div>
</main>
