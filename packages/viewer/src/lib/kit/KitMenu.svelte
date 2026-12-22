<script lang="ts">
  // A NeuronKit menu: the popover list the kit's [data-menu] triggers open.
  // The kit's own Menu wrapper has no check marks or headings, and a view
  // menu is mostly "which one of these is on", so this adds both.
  import { nk } from 'neuronkit/svelte';
  import Icon from './Icon.svelte';

  type Item = { label?: string; action?: string; desc?: string; kbd?: string; icon?: string; checked?: boolean; danger?: boolean; disabled?: boolean; separator?: boolean; heading?: string };
  let { id, items, onselect }: { id: string; items: Item[]; onselect: (action: string) => void } = $props();
</script>

<div class="nk-menu" {id} popover="auto" use:nk={{ onconfirm: (a) => onselect(a) }}>
  {#each items as it}
    {#if it.separator}<div class="nk-menu-sep"></div>
    {:else if it.heading}<div class="nk-menu-label">{it.heading}</div>
    {:else}
      <button class="nk-menu-item" class:is-two-line={!!it.desc} class:is-danger={it.danger} type="button" data-action={it.action} disabled={it.disabled} role="menuitem">
        {#if it.icon}<Icon name={it.icon} />{/if}
        {#if it.desc}<span class="nk-menu-item-text"><span class="nk-menu-item-label">{it.label}</span><span class="nk-menu-item-desc">{it.desc}</span></span>
        {:else}<span>{it.label}</span>{/if}
        {#if it.checked}<span class="nk-menu-item-check"><Icon name="check" /></span>{/if}
        {#if it.kbd}<kbd class="nk-kbd">{it.kbd}</kbd>{/if}
      </button>
    {/if}
  {/each}
</div>
