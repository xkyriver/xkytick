<script lang="ts">
  import { app } from '../../../lib/store.svelte'
  import { t } from '../../../lib/i18n/index.svelte'
  import { clock } from '../../../lib/clock.svelte'
  import { clock as fmt } from '../../../lib/format'
  import { qrSvg } from '../../../lib/qr'
  import type { ParentState } from '../../../lib/protocol'
  import { act } from '../act.svelte'

  const s = $derived(app.state as ParentState)
  const childName = (id: string | null) => s.children.find((c) => c.id === id)?.nickname ?? ''

  // Children
  let newChild = $state<{ nickname: string; avatar: string; opening: number } | null>(null)
  let editChild = $state<{ id: string; nickname: string; avatar: string } | null>(null)

  // Pairing
  let invite = $state<{ childId: string; code: string; expiresAt: number } | null>(null)
  const left = $derived(invite ? Math.max(0, invite.expiresAt - clock.now) : 0)
  async function pairFor(childId: string) {
    const r = await act({ type: 'createInvite', childId })
    if (r) invite = { childId, code: String(r.code), expiresAt: Number(r.expiresAt) }
  }
  // The code is spent as soon as a device uses it: the panel gives way to the confirmation above.
  $effect(() => {
    if (invite && left > 2000 && !s.invites.some((i) => i.childId === invite!.childId)) invite = null
  })
  const pairLink = $derived(invite ? `${location.origin}/app/#/start?code=${invite.code}` : '')
</script>

<section class="card" aria-labelledby="kids-h">
  <div class="spread"><h2 id="kids-h">{t('Children')}</h2><button onclick={() => (newChild = { nickname: '', avatar: '🙂', opening: 0 })}>＋ {t('Add child')}</button></div>
  <p class="small muted">{t('Use a nickname. No email, birth date or other personal data is needed.')}</p>
  {#each s.children as c (c.id)}
    <div class="spread item">
      <span>{c.avatar} <strong>{c.nickname}</strong> <span class="muted small"><span class="star">★</span> {c.balance}</span></span>
      <span class="row">
        <button class="primary" onclick={() => pairFor(c.id)}>{t('Pair a device')}</button>
        <button onclick={() => (editChild = { id: c.id, nickname: c.nickname, avatar: c.avatar })}>{t('Edit')}</button>
        {#if s.settings.policy.mode === 'manual'}<button onclick={() => act({ type: 'resetNow', childId: c.id }, t('Balance reset.'))}>{t('Reset balance now')}</button>{/if}
      </span>
    </div>
  {/each}
  {#if newChild}
    <div class="card">
      <div class="field-row">
        <div style="flex: 0 0 5rem"><label for="nc-a">{t('Avatar')}</label><input id="nc-a" bind:value={newChild.avatar} maxlength="8" /></div>
        <div><label for="nc-n">{t('Nickname')}</label><input id="nc-n" bind:value={newChild.nickname} maxlength="30" /></div>
      </div>
      <label for="nc-o">{t('Starting points')}</label>
      <input id="nc-o" type="number" step="1" bind:value={newChild.opening} />
      <div class="row" style="margin-top: 0.5rem">
        <button class="primary" disabled={!newChild.nickname.trim()} onclick={async () => { const r = await act({ type: 'createChild', nickname: newChild!.nickname, avatar: newChild!.avatar, opening: Math.round(Number(newChild!.opening)) }, t('Profile created.')); if (r) newChild = null }}>{t('Create')}</button>
        <button onclick={() => (newChild = null)}>{t('Cancel')}</button>
      </div>
    </div>
  {/if}
  {#if editChild}
    <div class="card">
      <div class="field-row">
        <div style="flex: 0 0 5rem"><label for="ec-a">{t('Avatar')}</label><input id="ec-a" bind:value={editChild.avatar} maxlength="8" /></div>
        <div><label for="ec-n">{t('Nickname')}</label><input id="ec-n" bind:value={editChild.nickname} maxlength="30" /></div>
      </div>
      <div class="row" style="margin-top: 0.5rem">
        <button class="primary" onclick={async () => { const r = await act({ type: 'updateChild', childId: editChild!.id, nickname: editChild!.nickname, avatar: editChild!.avatar }, t('Saved.')); if (r) editChild = null }}>{t('Save')}</button>
        <button onclick={() => (editChild = null)}>{t('Cancel')}</button>
      </div>
    </div>
  {/if}
</section>
{#if invite}
  <section class="card pair" aria-labelledby="pair-h">
    <h2 id="pair-h">{t('Pair the device of {name}', { name: childName(invite.childId) })}</h2>
    {#if left > 0}
      <ol class="small">
        <li>{t('On the child’s phone, install XkyTick on the Home Screen and open it from the icon.')}</li>
        <li>{t('Choose “Pair this device” and scan this code, or type it.')}</li>
        <li>{t('Confirm the device here when it appears.')}</li>
      </ol>
      <div class="qr" aria-hidden="true">{@html qrSvg(pairLink)}</div>
      <p class="code num" aria-label={t('Code')}>{invite.code.slice(0, 4)} {invite.code.slice(4)}</p>
      <p class="small muted">{t('Valid for {t}, once only.', { t: fmt(left) })}</p>
    {:else}
      <p>{t('The code expired.')} <button onclick={() => pairFor(invite!.childId)}>{t('New code')}</button></p>
    {/if}
    <button class="link" onclick={() => { const i = s.invites.find((x) => x.childId === invite?.childId); if (i) void act({ type: 'cancelInvite', inviteId: i.id }); invite = null }}>{t('Close')}</button>
  </section>
{/if}

<style>
  .item {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }
  .pair {
    text-align: center;
  }
  .pair ol {
    text-align: left;
  }
  .qr {
    width: min(260px, 70vw);
    margin: 0 auto;
    background: #fff;
    padding: 8px;
    border-radius: 12px;
  }
  .code {
    font-size: 2.2rem;
    letter-spacing: 0.15em;
    font-weight: 700;
    margin: 0.5rem 0 0;
  }
</style>
