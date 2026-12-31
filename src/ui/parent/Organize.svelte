<script lang="ts">
  // Order and groups of the Today screen's list. Nothing changes until Save.
  // Dragging by the handle works with a finger or a mouse; tapping a name opens
  // buttons that do the same, for who cannot drag or uses a screen reader.
  import { tick } from 'svelte'
  import { app } from '../../lib/store.svelte'
  import { i18n, t } from '../../lib/i18n/index.svelte'
  import { SHELF_GROUPS } from '../../lib/catalogue'
  import type { ParentState } from '../../lib/protocol'
  import { arrange, blockSize, dissolve, fromRows, groupOf, intoGroup, moveRow, places, step, toRows, type Row } from '../../lib/shelf'
  import { act, lastRefusal } from './act.svelte'

  let { onClose }: { onClose: () => void } = $props()
  const s = $derived(app.state as ParentState)

  // A copy taken when the screen opens: a live update does not move rows under the finger.
  const start = () => ({ rev: s.settings.shelf?.rev ?? 0, rows: toRows(arrange($state.snapshot(s.settings.shelf), s)) })
  let draft = $state(start())
  const rows = $derived(draft.rows)
  let selected = $state<string | null>(null)
  let busy = $state(false)
  let list: HTMLUListElement

  const label = (r: Row) => (r.kind === 'group' ? r.name || t('New group') : r.entry.kind === 'task' ? `${r.entry.task.icon} ${r.entry.task.name}` : `▸ ${r.entry.routine.name}`)
  const groups = $derived(rows.flatMap((r) => (r.kind === 'group' ? [r] : [])))

  async function put(next: Row[] | null, focus?: HTMLElement) {
    if (!next) return
    draft.rows = next
    // Moving a row in the page drops the focus: give it back to the same button.
    await tick()
    focus?.focus()
  }

  async function addGroup() {
    const key = crypto.randomUUID()
    draft.rows.push({ key, kind: 'group', name: '' })
    await tick()
    list.querySelector<HTMLSelectElement>(`[data-row="${key}"] select`)?.focus()
  }

  // ── Dragging ──
  let drag = $state<{ from: number; to: number; y: number } | null>(null)
  let frame = 0
  function aim() {
    if (!drag) return
    const all = [...list.querySelectorAll<HTMLElement>('[data-row]')].map((e) => e.getBoundingClientRect())
    const gap = (i: number) => (i < all.length ? all[i].top : all[all.length - 1].bottom)
    const { from, y } = drag
    drag.to = places(rows, from).reduce((best, i) => (Math.abs(gap(i) - y) < Math.abs(gap(best) - y) ? i : best))
  }
  /** Near the top or bottom of the screen the page scrolls along. */
  function scroll() {
    if (!drag) return
    const edge = innerHeight * 0.2
    const by = drag.y < edge ? drag.y - edge : drag.y > innerHeight - edge ? drag.y - innerHeight + edge : 0
    if (by) {
      window.scrollBy(0, by / 10)
      aim()
    }
    frame = requestAnimationFrame(scroll)
  }
  function grab(e: PointerEvent, from: number) {
    if (e.button !== 0 || drag) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    selected = null
    drag = { from, to: from, y: e.clientY }
    frame = requestAnimationFrame(scroll)
  }
  function follow(e: PointerEvent) {
    if (!drag) return
    drag.y = e.clientY
    aim()
  }
  function drop(keep: boolean) {
    if (!drag) return
    cancelAnimationFrame(frame)
    const { from, to } = drag
    drag = null
    if (keep) void put(moveRow(rows, from, to))
  }
  $effect(() => () => cancelAnimationFrame(frame))
  const held = (i: number) => !!drag && i >= drag.from && i < drag.from + blockSize(rows, drag.from)

  const unnamed = $derived(groups.some((g) => !g.name.trim()))
  async function save() {
    busy = true
    if (await act({ type: 'setShelf', rev: draft.rev, ...fromRows($state.snapshot(draft.rows) as Row[]) }, t('Saved.'))) onClose()
    // Changed on another device: start again from what is there now.
    else if (lastRefusal.error?.code === 'shelfChanged') {
      draft = start()
      selected = null
    }
    busy = false
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && drop(false)} />

<p class="small muted">{t('Drag by ⠿, or tap a name for more options. What is outside groups stays at the top, always in sight.')}</p>
<ul bind:this={list} class={{ dragging: !!drag }}>
  {#each rows as r, i (r.key)}
    <li data-row={r.key} class={{ group: r.kind === 'group', inside: r.kind === 'entry' && groupOf(rows, i) !== null, held: held(i), target: drag?.to === i, last: i === rows.length - 1 && drag?.to === rows.length }}>
      <div class="line">
        <button class="handle" aria-label={t('Drag {name}', { name: label(r) })} tabindex="-1" onpointerdown={(e) => grab(e, i)} onpointermove={follow} onpointerup={() => drop(true)} onpointercancel={() => drop(false)}>⠿</button>
        {#if r.kind === 'group'}
          <select aria-label={t('Group name')} bind:value={() => SHELF_GROUPS.id(r.name) ?? '', (id) => (r.name = SHELF_GROUPS.name(id, i18n.lang))}>
            <option value="" disabled>{t('Group name')}</option>
            {#each SHELF_GROUPS.ids as x (x)}<option value={x}>{SHELF_GROUPS.name(x, i18n.lang)}</option>{/each}
          </select>
          <button class="more" aria-expanded={selected === r.key} aria-label={t('Options for {name}', { name: label(r) })} onclick={() => (selected = selected === r.key ? null : r.key)}>⋯</button>
        {:else}
          <button class="name" aria-expanded={selected === r.key} onclick={() => (selected = selected === r.key ? null : r.key)}>{label(r)}</button>
        {/if}
      </div>
      {#if selected === r.key}
        <div class="tools">
          <button aria-label={t('Move up')} disabled={!step(rows, i, -1)} onclick={(e) => put(step(rows, i, -1), e.currentTarget)}>↑</button>
          <button aria-label={t('Move down')} disabled={!step(rows, i, 1)} onclick={(e) => put(step(rows, i, 1), e.currentTarget)}>↓</button>
          {#if r.kind === 'group'}
            <button onclick={() => put(dissolve(rows, i))}>{t('Undo group')}</button>
          {:else if groups.length}
            <select aria-label={t('Group')} value={groupOf(rows, i) ?? ''} onchange={(e) => put(intoGroup(rows, i, e.currentTarget.value || null), e.currentTarget)}>
              <option value="">{t('No group')}</option>
              {#each groups as g (g.key)}<option value={g.key}>{g.name || t('New group')}</option>{/each}
            </select>
          {/if}
        </div>
      {/if}
    </li>
  {/each}
</ul>
{#if drag}<div class="ghost" style="top: {drag.y}px" aria-hidden="true">{label(rows[drag.from])}</div>{/if}
<button class="add" onclick={addGroup}>＋ {t('New group')}</button>
{#if unnamed}<p class="small muted">{t('Give every group a name to save.')}</p>{/if}
<div class="actions">
  <button class="primary" disabled={busy || unnamed} onclick={save}>{t('Save')}</button>
  <button onclick={onClose}>{t('Cancel')}</button>
</div>

<style>
  ul {
    list-style: none;
    margin: 0 0 0.6rem;
    padding: 0;
  }
  li {
    position: relative;
    padding: 0.15rem 0;
    border-bottom: 1px solid var(--line);
  }
  .group {
    margin-top: 0.6rem;
    border-bottom: 2px solid var(--brand);
  }
  .inside {
    margin-left: 1.1rem;
  }
  .held {
    opacity: 0.35;
  }
  .target::before,
  .last::after {
    content: '';
    position: absolute;
    inset: -2px 0 auto;
    height: 4px;
    border-radius: 2px;
    background: var(--brand);
  }
  .last::after {
    inset: auto 0 -2px;
  }
  .line,
  .tools,
  .actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .handle {
    flex: 0 0 44px;
    padding: 0;
    border: none;
    background: none;
    color: var(--muted);
    font-size: 1.4rem;
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .dragging,
  .dragging .handle {
    cursor: grabbing;
    user-select: none;
    -webkit-user-select: none;
  }
  .name {
    flex: 1;
    min-width: 0;
    justify-content: flex-start;
    text-align: left;
    border: none;
    background: none;
    padding: 0.4rem 0;
    overflow-wrap: anywhere;
  }
  .group select {
    flex: 1;
    min-width: 0;
    font-weight: 700;
  }
  .more {
    flex: 0 0 44px;
    padding: 0;
  }
  .tools {
    padding: 0.2rem 0 0.4rem 48px;
  }
  .tools button {
    min-width: 44px;
  }
  .tools select {
    flex: 1;
    min-width: 0;
  }
  .add {
    width: 100%;
    margin-bottom: 0.6rem;
  }
  .actions {
    position: sticky;
    bottom: 0;
    padding: 0.5rem 0 calc(0.5rem + var(--safe-bottom));
    background: var(--card);
    border-top: 1px solid var(--line);
  }
  .actions button {
    flex: 1;
  }
  .ghost {
    position: fixed;
    left: 50%;
    transform: translate(-50%, -50%);
    z-index: 20;
    max-width: 80vw;
    padding: 0.6rem 1rem;
    border-radius: 10px;
    background: var(--brand);
    color: var(--brand-ink);
    font-weight: 600;
    pointer-events: none;
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.3);
  }
</style>
