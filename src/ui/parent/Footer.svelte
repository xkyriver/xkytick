<script lang="ts">
  // The same line in every XKYRIVER app. Only the word «xkyriver» has the app's colour.
  import { i18n, t } from '../../lib/i18n/index.svelte'

  const legal = $derived(i18n.lang === 'pt-PT' ? '/pt' : '')
</script>

<footer class="page small muted">
  <span>XkyTick v{__APP_VERSION__} by <span class="credit">xkyriver</span> on xion</span>
  <nav aria-label={t('Help and information')}>
    <a href="#/settings/report">{t('Report a problem')}</a>
    <a href="{legal}/privacy/" target="_blank" rel="noreferrer">{t('Privacy')}</a>
    <a href="{legal}/terms/" target="_blank" rel="noreferrer">{t('Terms')}</a>
    <a href="https://github.com/xkyriver/xkytick" target="_blank" rel="noreferrer">{t('Source code')}</a>
  </nav>
</footer>

<style>
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0 1.25rem;
    min-height: 0;
    text-align: center;
  }
  .credit {
    color: var(--brand);
    font-weight: 600;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 1rem;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: inherit;
  }
</style>
