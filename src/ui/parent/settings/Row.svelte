<script lang="ts">
  // One line of the settings list: a name, what it is set to, and either an
  // arrow to its own screen (`to`) or a control (children, labelled by `control`).
  import type { Snippet } from 'svelte'

  let { icon, label, value = '', warn = false, to, control, children }: { icon: string; label: string; value?: string; warn?: boolean; to?: string; control?: string; children?: Snippet } = $props()
</script>

{#snippet text()}
  <span class="icon" aria-hidden="true">{icon}</span>
  <span class={{ text: true, whole: control }}>
    {#if control}<label for={control}>{label}</label>{:else}<strong>{label}</strong>{/if}
    {#if value}<span class={{ value: true, small: true, warn }}>{#if warn}<span aria-hidden="true">!&nbsp;</span>{/if}{value}</span>{/if}
  </span>
{/snippet}

{#if to}
  <a class="line" href="#/settings/{to}" id="set-{to}">{@render text()}<span class="arrow" aria-hidden="true">›</span></a>
{:else}
  <div class="line">{@render text()}{@render children?.()}</div>
{/if}

<style>
  .line {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: 56px;
    padding: 0.5rem 1rem;
    color: var(--ink);
    text-decoration: none;
  }
  .line + :global(.line) {
    border-top: 1px solid var(--line);
  }
  a.line:focus-visible {
    outline-offset: -3px;
  }
  @media (hover: hover) and (pointer: fine) {
    a.line:hover {
      background: var(--bg);
    }
  }
  .icon {
    flex: 0 0 1.6rem;
    text-align: center;
    font-size: 1.2rem;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.3;
  }
  /* Next to a control the name is never squeezed: the control takes what is left. */
  .whole {
    flex-shrink: 0;
    flex-basis: auto;
  }
  .text strong,
  .text label {
    margin: 0;
    font-weight: 600;
  }
  .value {
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .warn {
    color: var(--yellow);
    font-weight: 600;
  }
  .arrow {
    color: var(--muted);
    font-size: 1.5rem;
  }
  .line :global(select) {
    flex: 0 1 12rem;
    width: 12rem;
    min-width: 0;
    max-width: 60%;
    padding: 0.4rem 0.5rem;
    font-size: 0.95rem;
  }
</style>
