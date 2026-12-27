<script lang="ts">
  // The language of this device. The label, for `lang`, comes from the screen around it.
  import { command } from '../../lib/api'
  import { refresh } from '../../lib/store.svelte'
  import { i18n, setLang } from '../../lib/i18n/index.svelte'
  import { LANGS, type Lang } from '../../lib/protocol'

  async function changeLang(l: Lang) {
    setLang(l)
    await command({ type: 'setLang', lang: l }).catch(() => undefined)
    await refresh()
  }
</script>

<select id="lang" value={i18n.lang} onchange={(e) => changeLang((e.currentTarget as HTMLSelectElement).value as Lang)}>
  {#each LANGS as l (l)}<option value={l}>{l === 'pt-PT' ? 'Português (Portugal)' : 'English (US)'}</option>{/each}
</select>
