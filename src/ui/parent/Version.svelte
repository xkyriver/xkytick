<script lang="ts">
  import { applyUpdate, update } from '../../lib/update.svelte'
  import { t } from '../../lib/i18n/index.svelte'
</script>

<section class="card" aria-labelledby="ver-h">
  <h2 id="ver-h">{t('Version')}</h2>
  <p>XkyTick {__APP_VERSION__} <span class="small muted">({__APP_BUILD__})</span></p>
  {#if update.ready}<button onclick={applyUpdate}>{t('Update')}</button>{/if}
</section>
