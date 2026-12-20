<script lang="ts">
  import { refresh, signOut } from '../lib/store.svelte'
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'

  onMount(() => {
    const id = setInterval(refresh, 4000)
    return () => clearInterval(id)
  })
</script>

<main class="page" style="max-width: 520px">
  <div class="card stack">
    <h1>{t('Almost there')}</h1>
    <p>{t('The parent must confirm this device on their screen.')}</p>
    <p class="muted small">{t('This screen updates by itself.')}</p>
    <button class="link" onclick={signOut}>{t('Cancel pairing')}</button>
  </div>
</main>
