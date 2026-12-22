<script>
  // <Dialog bind:open title="Restart ledger-api?" description="…">body{#snippet actions()}…{/snippet}</Dialog>
  // side="right" | "left" | "bottom" makes it a drawer. A button with
  // data-dialog-close closes it (its value becomes the return value).
  import { nk } from "./nk.js";
  let { open = $bindable(false), title, description, side, tone, children, actions, onclose } = $props();
  let el;
  $effect(() => {
    if (!el) return;
    if (open && !el.open) {
      el.returnValue = "";
      el.showModal();
    } else if (!open && el.open) el.close("");
  });
</script>
<dialog bind:this={el} class={side ? "nk-drawer" : "nk-dialog"} data-side={side} aria-label={title} use:nk onclose={() => { open = false; onclose?.(el.returnValue); }}>
  {#if side}
    <button class="nk-drawer-grip" type="button" aria-label="Close" use:nk></button>
    <div class="nk-drawer-head"><span class="nk-drawer-title">{title}</span><button class="nk-icon-button" type="button" data-dialog-close aria-label="Close">✕</button></div>
    {@render children?.()}
  {:else}
    <div class="nk-dialog-head" data-tone={tone}>
      <div><h2 class="nk-dialog-title">{title}</h2>{#if description}<p class="nk-dialog-desc">{description}</p>{/if}</div>
    </div>
    <div class="nk-dialog-body">{@render children?.()}</div>
    {#if actions}<div class="nk-dialog-actions">{@render actions()}</div>{/if}
  {/if}
</dialog>
