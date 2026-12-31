<script lang="ts">
  import { app, refresh } from '../../../lib/store.svelte'
  import { t } from '../../../lib/i18n/index.svelte'
  import { ApiError, get, post } from '../../../lib/api'
  import type { ParentState } from '../../../lib/protocol'

  const s = $derived(app.state as ParentState)

  let restoreMsg = $state<string | null>(null)
  async function restore(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      await post('/api/import', JSON.parse(await file.text()))
      restoreMsg = t('Copy restored. Pair the devices again.')
      await refresh()
    } catch (err) {
      const code = err instanceof ApiError ? err.code : ''
      restoreMsg =
        code === 'notEmpty'
          ? t('Restoring only works on an installation without profiles.')
          : code === 'tooLarge'
            ? t('This copy is too large to be restored here.')
            : code === 'importNewer'
              ? t('This copy comes from a newer version of XkyTick. Update this installation first.')
              : t('This file is not a valid XkyTick copy, or its balances do not match. Nothing was restored.')
    }
  }

  let verify = $state<string | null>(null)
  async function checkLedger() {
    const r = await get<{ childId: string; ok: boolean }[]>('/api/verify')
    verify = r.every((x) => x.ok) ? t('All balances match the sum of their movements.') : t('A balance does not match. Keep the export and report it.')
  }
</script>

<section class="card" aria-labelledby="data-h">
  <h2 id="data-h">{t('Data')}</h2>
  <div class="row">
    <a class="button" href="/api/export" download="xkytick-export.json">{t('Export the family data')}</a>
    <button onclick={checkLedger}>{t('Check balances')}</button>
  </div>
  {#if verify}<p class="small" role="status">{verify}</p>{/if}
  <p class="small muted">{t('The export has no sessions, devices or alert subscriptions.')}</p>
  {#if app.me?.family}
    <p class="small muted">{t('If data is ever lost by mistake, ask for help within 30 days, in Report a problem, with this family code:')} <code class="wrap">{app.me.family}</code></p>
  {/if}
  {#if s.children.length === 0}
    <label for="restore">{t('Restore a copy into this empty installation')}</label>
    <input id="restore" type="file" accept="application/json,.json" onchange={restore} />
  {/if}
  {#if restoreMsg}<p class="small" role="status">{restoreMsg}</p>{/if}
</section>

<style>
  .wrap {
    overflow-wrap: anywhere;
  }
</style>
