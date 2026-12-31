<script lang="ts" module>
  // Our own drawings, part of the build: they work offline and need no request.
  const files = import.meta.glob<string>('./guardians/*.svg', { query: '?raw', import: 'default', eager: true })
</script>

<script lang="ts">
  import { GUARDIANS, type GuardianId } from '../../lib/guardians'

  /** Decorative: the name is always written next to it. */
  let { id, size = '2rem', round = false }: { id: GuardianId; size?: string; round?: boolean } = $props()
  const sky = $derived(GUARDIANS[id].sky)
</script>

<span class={{ guardian: true, round }} style="width: {size}; height: {size}; background: linear-gradient({sky[0]}, {sky[1]})" aria-hidden="true">{@html files[`./guardians/${id}.svg`]}</span>

<style>
  .guardian {
    display: inline-block;
    flex: none;
    overflow: hidden;
    border-radius: 16px;
    vertical-align: middle;
  }
  .round {
    border-radius: 50%;
  }
  .guardian :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
  /* Small: closer to the face. */
  .round :global(svg) {
    transform: scale(1.12) translateY(4%);
  }
</style>
