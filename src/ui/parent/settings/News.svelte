<script lang="ts">
  import { fullDate } from '../../../lib/format'
  import { i18n, t } from '../../../lib/i18n/index.svelte'
  import { NEWS } from '../../../lib/news'
</script>

<section class="card" aria-labelledby="news-h">
  <h2 id="news-h">{t('What’s new')}</h2>
  {#each NEWS as r (r.version)}
    <h3>{r.version} <span class="small muted">· {fullDate(r.date)}</span></h3>
    <ul>{#each r.news[i18n.lang] as line (line)}<li>{line}</li>{/each}</ul>
  {/each}
</section>

<style>
  h3 {
    margin: 0.9rem 0 0.2rem;
  }
  ul {
    margin: 0;
    padding-left: 1.2rem;
  }
</style>
