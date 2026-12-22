<script>
  // <Menu label="Session actions" items={[{ label, action, desc?, kbd?, danger?, disabled?, separator? }]} onselect={(action) => …}>
  //   {#snippet trigger()}⋯{/snippet}
  // </Menu>
  // context makes it a right-click menu on the children instead of a button.
  // Only this menu's own items select: a kit control among the children may
  // confirm things of its own.
  import { nk, nkId } from "./nk.js";
  let { items = [], label = "Menu", heading, context = false, trigger, children, onselect } = $props();
  const id = nkId("menu");
</script>
<div style="display:contents" use:nk={{ onconfirm: (a, e) => { if (e.target.closest?.(".nk-menu")?.id === id) onselect?.(a); } }}>
  {#if context}
    <div data-context-menu={id}>{@render children?.()}</div>
  {:else}
    <button class="nk-icon-button" type="button" data-menu={id} aria-label={label}>{@render trigger?.()}</button>
  {/if}
  <div class="nk-menu" {id} popover="auto">
    {#if heading}<div class="nk-menu-label">{heading}</div>{/if}
    {#each items as item}
      {#if item.separator}<div class="nk-menu-sep"></div>
      {:else}
        <button class="nk-menu-item" class:is-danger={item.danger} class:is-two-line={item.desc} type="button" data-action={item.action ?? item.label} disabled={item.disabled}>
          {#if item.desc}<span class="nk-menu-item-text"><span class="nk-menu-item-label">{item.label}</span><span class="nk-menu-item-desc">{item.desc}</span></span>
          {:else}<span>{item.label}</span>{/if}
          {#if item.kbd}<kbd class="nk-kbd">{item.kbd}</kbd>{/if}
        </button>
      {/if}
    {/each}
  </div>
</div>
