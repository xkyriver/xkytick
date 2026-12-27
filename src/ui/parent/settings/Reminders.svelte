<script lang="ts">
  import { app } from '../../../lib/store.svelte'
  import { t } from '../../../lib/i18n/index.svelte'
  import type { ParentState } from '../../../lib/protocol'
  import { act } from '../act.svelte'

  const s = $derived(app.state as ParentState)
</script>

<section class="card" aria-labelledby="rem-h">
  <h2 id="rem-h">{t('Reminders for the child')}</h2>
  <label class="opt"><input type="checkbox" checked={s.settings.warn120} onchange={(e) => act({ type: 'setSettings', warn120: (e.currentTarget as HTMLInputElement).checked })} /> {t('2 minutes left')}</label>
  <label class="opt"><input type="checkbox" checked={s.settings.warn30} onchange={(e) => act({ type: 'setSettings', warn30: (e.currentTarget as HTMLInputElement).checked })} /> {t('30 seconds left')}</label>
  <p class="small muted">{t('Only reminders shorter than the task are sent. Start and end are always sent.')}</p>
</section>

<style>
  .opt {
    font-weight: 400;
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-height: 44px;
    margin: 0;
  }
  .opt input {
    width: auto;
    min-height: auto;
  }
</style>
