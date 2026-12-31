<script lang="ts">
  import { get } from '../../lib/api'
  import Loading from './Loading.svelte'
  import { app } from '../../lib/store.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { dateTime, duration, signed } from '../../lib/format'
  import type { LedgerPage, LedgerRow } from '../../lib/protocol'

  let { childId, zone, editable, onOpen }: { childId: string; zone: string; editable: boolean; onOpen?: (row: LedgerRow) => void } = $props()

  let rows = $state<LedgerRow[]>([])
  let next = $state<number | null>(null)
  let loading = $state(false)
  let failed = $state(false)

  async function load(reset: boolean) {
    loading = true
    failed = false
    try {
      const p = await get<LedgerPage>(`/api/ledger?child=${encodeURIComponent(childId)}${!reset && next ? `&before=${next}` : ''}`)
      rows = reset ? p.rows : [...rows, ...p.rows]
      next = p.next
    } catch {
      failed = true
    } finally {
      loading = false
    }
  }

  // Reload when the family changes (new version) or the child changes.
  $effect(() => {
    void app.state?.version
    void childId
    void load(true)
  })

  /** What a correction, deletion or compensation refers to. */
  const entry = (r: LedgerRow) =>
    r.minutes !== null ? t('Exchange for {time}', { time: duration(r.minutes) }) : r.label === 'manual' ? t('Manual adjustment') : r.label === 'opening' ? t('Opening balance') : r.label

  const label = (r: LedgerRow) => {
    switch (r.kind) {
      case 'opening':
        return t('Opening balance')
      case 'manual':
        return t('Manual adjustment')
      case 'exchange':
        return entry(r)
      case 'reset':
        return t('Period reset')
      case 'compensation':
        return t('Closing compensation ({name})', { name: entry(r) })
      case 'correction':
        return t('Correction: {name}', { name: entry(r) })
      case 'void':
        return t('Deleted: {name}', { name: entry(r) })
      default:
        return r.label
    }
  }
</script>

{#if failed}<p class="banner small">{t('Could not load the history.')}</p>{/if}
<div class="card" style="padding: 0.5rem 0.75rem">
  <table>
    <thead>
      <tr><th>{t('When')}</th><th>{t('What')}</th><th class="n">{t('Points')}</th><th class="n">{t('Balance')}</th></tr>
    </thead>
    <tbody>
      {#each rows as r (r.seq)}
        <tr class={{ voided: r.voided }}>
          <td class="small num">{dateTime(r.at, zone)}</td>
          <td>
            {#if editable && onOpen && (r.origin.startsWith('task:') || r.origin.startsWith('adj:') || (r.kind === 'exchange' && !r.voided))}
              <button class="link" onclick={() => onOpen(r)}>{label(r)}</button>
            {:else}
              {label(r)}
            {/if}
            {#if r.voided && r.kind !== 'void'}<span class="badge warn small">{t('deleted later')}</span>{/if}
            {#if r.note}<div class="small muted">“{r.note}”</div>{/if}
          </td>
          <td class="n {r.delta > 0 ? 'points-pos' : r.delta < 0 ? 'points-neg' : ''}">{signed(r.delta)}</td>
          <td class="n">{r.balanceAfter}</td>
        </tr>
      {:else}
        <tr><td colspan="4" class="muted">{#if loading}<Loading />{:else}{t('Nothing yet.')}{/if}</td></tr>
      {/each}
    </tbody>
  </table>
  {#if next}<p><button onclick={() => load(false)} disabled={loading}>{t('Show older')}</button></p>{/if}
</div>

<style>
  .voided td:not(:last-child) {
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }
</style>
