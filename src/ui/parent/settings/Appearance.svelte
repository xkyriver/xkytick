<script lang="ts">
  import { APPEARANCES, appearance, chooseAppearance, type Appearance } from '../../../lib/appearance.svelte'
  import { t } from '../../../lib/i18n/index.svelte'

  const names: Record<Appearance, () => string> = { auto: () => t('Like the device'), light: () => t('Light'), dark: () => t('Dark') }
</script>

<select id="appearance" value={appearance.choice} onchange={(e) => chooseAppearance(e.currentTarget.value as Appearance)}>
  {#each APPEARANCES as a (a)}<option value={a}>{names[a]()}</option>{/each}
</select>
