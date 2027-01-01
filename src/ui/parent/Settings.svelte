<script lang="ts">
  // Settings: a short list saying how each thing is, and one screen for each
  // (#/settings/devices…), so only one subject is in sight and Back works.
  import { tick, type Component } from 'svelte'
  import { app } from '../../lib/store.svelte'
  import { go, route } from '../../lib/router.svelte'
  import { t } from '../../lib/i18n/index.svelte'
  import { dateTime, duration, fullDate, weekdays } from '../../lib/format'
  import { get } from '../../lib/api'
  import { permission } from '../../lib/device'
  import { NEWS } from '../../lib/news'
  import { update } from '../../lib/update.svelte'
  import type { ParentState } from '../../lib/protocol'
  import { act, feedback } from './act.svelte'
  import Feedback from './Feedback.svelte'
  import ExchangeSettings from './ExchangeSettings.svelte'
  import AlertsSetup from '../shared/AlertsSetup.svelte'
  import Language from '../shared/Language.svelte'
  import About from './settings/About.svelte'
  import Account from './settings/Account.svelte'
  import Appearance from './settings/Appearance.svelte'
  import Children from './settings/Children.svelte'
  import Data from './settings/Data.svelte'
  import Devices from './settings/Devices.svelte'
  import News from './settings/News.svelte'
  import Points from './settings/Points.svelte'
  import Registrations from './settings/Registrations.svelte'
  import Reminders from './settings/Reminders.svelte'
  import Report from './settings/Report.svelte'
  import Row from './settings/Row.svelte'
  import SignOut from './settings/SignOut.svelte'
  import { resetModes } from './settings/modes'

  const SCREENS: Record<string, Component> = { children: Children, devices: Devices, points: Points, exchange: ExchangeSettings, reminders: Reminders, alerts: AlertsSetup, data: Data, report: Report, news: News, about: About }
  /** Screens that only some families have. */
  const EXTRA: Record<string, Component> = { ...(app.me?.hosted ? { account: Account } : {}), ...(app.me?.owner ? { registrations: Registrations } : {}) }

  const s = $derived(app.state as ParentState)
  const childName = (id: string | null) => s.children.find((c) => c.id === id)?.nickname ?? ''
  const page = $derived(route.path.slice('/settings/'.length))
  const Screen = $derived((Object.hasOwn(SCREENS, page) && SCREENS[page]) || (Object.hasOwn(EXTRA, page) && EXTRA[page]) || null)

  // Each screen starts at its top; coming back returns to the line it was opened from.
  let last = ''
  $effect(() => {
    const now = page
    if (now === last) return
    const from = last
    last = now
    feedback.message = null
    void tick().then(() => {
      window.scrollTo(0, 0)
      document.getElementById(now ? 'set-back' : `set-${from}`)?.focus()
    })
  })

  // What each line says
  const pending = $derived(s.devices.filter((d) => d.role === 'child' && !d.confirmed))
  const confirmed = $derived(s.devices.filter((d) => d.confirmed).length)
  const exchange = $derived(s.settings.exchange)
  const reminders = $derived([s.settings.warn120 && '2\u00a0min', s.settings.warn30 && '30\u00a0s'].filter(Boolean).join(' · '))
  const push = $derived(permission() === 'granted' && s.devices.find((d) => d.current)?.push === 'on')

  // Asked each time the list appears: it may have just been changed in its own screen.
  let open = $state<boolean | null>(null)
  $effect(() => {
    if (page || !app.me?.owner) return
    get<{ open: boolean }>('/api/registrations/settings').then((r) => (open = r.open), () => (open = null))
  })

  const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['Europe/Lisbon']
</script>

<div class="settings">
  {#if Screen}
    <a class="button back" id="set-back" href="#/settings" onclick={(e) => { e.preventDefault(); go('/settings') }}>‹ {t('Settings')}</a>
  {:else}
    <h1>{t('Settings')}</h1>
  {/if}
  <Feedback />

  <!-- Waiting for the parent: in sight on every screen of the settings. -->
  {#each pending as d (d.id)}
    <section class="card banner">
      <p>{t('Device “{label}” wants to be paired with {name} ({when}).', { label: d.label, name: childName(d.childId), when: dateTime(d.createdAt, s.settings.zone) })}</p>
      <div class="row">
        <button class="primary" onclick={() => act({ type: 'confirmDevice', deviceId: d.id }, t('Device confirmed.'))}>{t('Confirm')}</button>
        <button class="danger" onclick={() => act({ type: 'revokeDevice', deviceId: d.id })}>{t('Refuse')}</button>
      </div>
    </section>
  {/each}

  {#if Screen}
    <Screen />
  {:else}
    <h2 id="g-family">{t('Family')}</h2>
    <section class="group" aria-labelledby="g-family">
      <Row icon="🧒" label={t('Children')} value={s.children.map((c) => c.nickname).join(', ') || t('No profiles yet')} warn={!s.children.length} to="children" />
      <Row icon="📱" label={t('Devices')} value={pending.length ? t('Waiting for your confirmation') : confirmed === 1 ? t('1 device') : t('{n} devices', { n: confirmed })} warn={pending.length > 0} to="devices" />
    </section>

    <h2 id="g-rules">{t('Points and tasks')}</h2>
    <section class="group" aria-labelledby="g-rules">
      <Row icon="⭐" label={t('Points over time')} value={resetModes().find(([m]) => m === s.settings.policy.mode)?.[1]} to="points" />
      <Row icon="🎁" label={t('Exchange points for time')} value={exchange.enabled ? `${t('1 point = {time}', { time: duration(exchange.minutesPerPoint) })} · ${exchange.days.length === 7 ? t('every day') : weekdays(exchange.days)}` : t('Turned off')} to="exchange" />
      <Row icon="⏰" label={t('Reminders for the child')} value={reminders || t('Only start and end')} to="reminders" />
      <Row icon="🌍" label={t('Time zone')} control="zone">
        <select id="zone" value={s.settings.zone} onchange={(e) => act({ type: 'setSettings', zone: e.currentTarget.value }, t('Saved.'))}>
          {#each zones as z (z)}<option value={z}>{z}</option>{/each}
        </select>
      </Row>
    </section>

    <h2 id="g-device">{t('This device')}</h2>
    <section class="group" aria-labelledby="g-device">
      <Row icon="🌓" label={t('Appearance')} control="appearance"><Appearance /></Row>
      <Row icon="💬" label={t('Language')} control="lang"><Language /></Row>
      <Row icon="🔔" label={t('Alerts and sound')} value={push ? t('Alerts allowed') : permission() === 'denied' ? t('Alerts blocked') : t('Alerts off')} warn={!push} to="alerts" />
    </section>

    <h2 id="g-data">{t('Data and account')}</h2>
    <section class="group" aria-labelledby="g-data">
      <Row icon="💾" label={t('Data')} value={t('Export and check balances')} to="data" />
      {#if app.me?.hosted}<Row icon="👤" label={t('Account')} value={t('Privacy and erasing the account')} to="account" />{/if}
      {#if app.me?.owner}<Row icon="🏡" label={t('New families')} value={open === null ? t('Who can register') : open ? t('Registrations open') : t('Registrations closed')} to="registrations" />{/if}
    </section>

    <h2 id="g-help">{t('Help')}</h2>
    <section class="group" aria-labelledby="g-help">
      <Row icon="✉️" label={t('Report a problem')} value={t('By email')} to="report" />
      <Row icon="🎉" label={t('What’s new')} value={fullDate(NEWS[0].date)} to="news" />
      <Row icon="🚀" label={t('About')} value={update.ready ? t('Update available') : t('Version {version}', { version: __APP_VERSION__ })} warn={update.ready} to="about" />
    </section>
    <SignOut />
  {/if}
</div>

<style>
  .settings {
    max-width: 42rem;
    margin: 0 auto;
  }
  h1 {
    margin-bottom: 0.8rem;
  }
  .back {
    margin-bottom: 1rem;
  }
  h2 {
    margin: 0 0.25rem 0.35rem;
    font-size: 0.95rem;
    color: var(--muted);
  }
  .group {
    margin-bottom: 1.1rem;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
</style>
