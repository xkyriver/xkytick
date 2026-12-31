<script lang="ts">
  // Reporting a problem by email. What is typed stays on this screen until the
  // parent sends it from their own mail: our server never sees it.
  import { isStandalone, permission } from '../../../lib/device'
  import { i18n, t } from '../../../lib/i18n/index.svelte'
  import { compose, details, gmail, mailto, SUPPORT } from '../../../lib/report'
  import { app } from '../../../lib/store.svelte'

  const subject = `XkyTick ${__APP_VERSION__}: ${t('problem')}`
  const technical = details({
    version: `${__APP_VERSION__} (${__APP_BUILD__})`,
    userAgent: navigator.userAgent,
    language: i18n.lang,
    installed: isStandalone(),
    online: app.online,
    live: app.live,
    alerts: permission(),
  })
  // A phone has its own mail program ready; on a computer Gmail is the safer guess.
  const phone = matchMedia('(pointer: coarse)').matches

  let message = $state('')
  let include = $state(true)
  let said = $state('')
  const body = $derived(compose(message, include ? technical : null))

  async function copy(): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(body)
      said = t('Report copied.')
      return true
    } catch {
      said = t('The report could not be copied. Select the text and copy it yourself.')
      return false
    }
  }

  async function email(address: typeof gmail) {
    said = ''
    let url = address(subject, body)
    if (!url) {
      // Too long to be handed over: it is pasted instead.
      if (!(await copy())) return
      said = t('The report is long, so it was copied. Paste it into the email.')
      url = address(subject, t('(Paste the report here.)'))!
    }
    if (address === gmail) window.open(url, '_blank', 'noopener')
    else location.href = url
  }
</script>

<section class="card stack" aria-labelledby="report-h">
  <h2 id="report-h">{t('Report a problem')}</h2>
  <p>{t('The report goes by email, from your own address, so we can answer you. We get nothing until you send it.')}</p>
  <label for="report-message">{t('What happened, and what were you doing?')}</label>
  <textarea id="report-message" rows="5" maxlength="4000" bind:value={message} aria-describedby="report-names"></textarea>
  <p class="small muted" id="report-names">{t('Please do not write children’s names.')}</p>
  <label class="check"><input type="checkbox" bind:checked={include} /> <span>{t('Include technical details')}</span></label>
  {#if include}
    <details class="small">
      <summary>{t('See exactly what goes')}</summary>
      <pre>{technical}</pre>
    </details>
  {/if}
  <div class="row">
    <button class={{ primary: phone }} disabled={!message.trim()} onclick={() => email(mailto)}>{t('Open the email app')}</button>
    <button class={{ primary: !phone }} disabled={!message.trim()} onclick={() => email(gmail)}>{t('Open in Gmail')}</button>
    <button class="link" disabled={!message.trim()} onclick={copy}>{t('Copy report')}</button>
  </div>
  {#if said}<p class="banner" role="status">{said}</p>{/if}
  <p class="small muted">{t('If nothing opens, copy the report and send it to {address}.', { address: SUPPORT })}</p>
</section>

<style>
  textarea {
    display: block;
    width: 100%;
    resize: vertical;
  }
  .check {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    min-height: 44px;
    margin: 0;
    font-weight: 500;
  }
  .check input {
    flex: none;
    width: 1.4rem;
    height: 1.4rem;
    min-height: 0;
    margin: 0;
  }
  summary {
    padding: 0.7rem 0;
    cursor: pointer;
  }
  pre {
    margin: 0 0 0.5rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
