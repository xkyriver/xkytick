<script lang="ts">
  // What the app is, its version, who makes it, and the links. The part about
  // xkyriver is the same in every XKYRIVER app: only the language changes.
  import { fullDate } from '../../../lib/format'
  import { i18n, t } from '../../../lib/i18n/index.svelte'
  import { applyUpdate, update } from '../../../lib/update.svelte'

  const pt = $derived(i18n.lang === 'pt-PT' ? '/pt' : '')
  const made = $derived(t('Made by {name} on xion').split('{name}'))
  const where = $derived(t('Small, free apps with no tracking. Find them all at {site}.').split('{site}'))
  const facts = $derived([
    ['⛩️', t('Anime enthusiast')],
    ['🎨', t('2D & 3D artist')],
    ['♾️', t('Systems & DevOps engineer')],
    ['🛠️', t('Jack of all trades')],
    ['📍', 'Xion'],
  ])
</script>

<section class="card about" aria-labelledby="about-h">
  <div class="part">
    <h2 id="about-h">{t('About')}</h2>
    <p>{t('XkyTick helps families with short timed tasks. The child watches the clock and says when it is done; you review it and give the points.')}</p>
    <p><strong>{t('Version {version}', { version: __APP_VERSION__ })}</strong> <span class="small muted">· {fullDate(__APP_DATE__)} · {__APP_BUILD__}</span></p>
    {#if update.ready}<p class="ready">{t('A new version is available.')} <button class="primary" onclick={applyUpdate}>{t('Update')}</button></p>{/if}
  </div>
  <img class="about-banner" src="/about/xkyriver.webp" alt="xkyriver" width="960" height="355" loading="lazy" />
  <div class="part">
    <h3>{made[0]}<span class="name">xkyriver</span>{made[1]}</h3>
    <ul>{#each facts as [icon, text] (icon)}<li><span class="icon" aria-hidden="true">{icon}</span>{text}</li>{/each}</ul>
    <p class="small muted">{where[0]}<a href="https://xkyriver.com{pt}/" target="_blank" rel="noreferrer">xkyriver.com</a>{where[1]}</p>
  </div>
  <nav class="part links small" aria-label={t('Links')}>
    <a href="{pt}/privacy/" target="_blank" rel="noreferrer">{t('Privacy')}</a>
    <a href="{pt}/terms/" target="_blank" rel="noreferrer">{t('Terms')}</a>
    <a href="https://github.com/xkyriver/xkytick" target="_blank" rel="noreferrer">{t('Source code')}</a>
    <a href="mailto:privacy@xkytick.xkyriver.com">privacy@xkytick.xkyriver.com</a>
  </nav>
</section>

<style>
  .about {
    padding: 0;
    overflow: hidden;
  }
  .part {
    padding: 1rem;
  }
  .part > :last-child {
    margin-bottom: 0;
  }
  .ready {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
  }
  .about-banner {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 5 / 2;
    object-fit: cover;
    object-position: 48% 12%;
  }
  h3 {
    margin: 0;
  }
  .name {
    color: var(--brand);
  }
  ul {
    display: grid;
    gap: 0.25rem;
    margin: 0.6rem 0 0.75rem;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    gap: 0.5rem;
  }
  .icon {
    flex: 0 0 1.5rem;
    text-align: center;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
    padding-block: 0.4rem;
    border-top: 1px solid var(--line);
  }
  .links a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
</style>
