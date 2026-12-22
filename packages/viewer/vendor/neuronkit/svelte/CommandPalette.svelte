<script>
  // <CommandPalette groups={[{ label, items: [{ label, action, hint?, kbd?, keywords? }] }]} onrun={(action) => …} />
  // Ctrl/⌘ + hotkey opens it (default K); bind:open to open it from code.
  import { nk } from "./nk.js";
  let { groups = [], hotkey = "k", placeholder = "Type a command or search", open = $bindable(false), onrun } = $props();
  let el;
  $effect(() => { if (!el) return; if (open && !el.open) el.showModal(); else if (!open && el.open) el.close(); });
</script>
<dialog bind:this={el} class="nk-command" data-hotkey={hotkey} aria-label="Commands" onclose={() => (open = false)} use:nk={{ onconfirm: (a) => onrun?.(a) }}>
  <label class="nk-command-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input {placeholder} aria-label="Command"></label>
  <div class="nk-command-list">
    {#each groups as g}
      <div class="nk-command-group">{g.label}</div>
      {#each g.items as item}
        <button class="nk-command-item" type="button" data-action={item.action ?? item.label} data-keywords={item.keywords}><span>{item.label}</span>{#if item.hint}<small>{item.hint}</small>{/if}{#if item.kbd}<kbd class="nk-kbd">{item.kbd}</kbd>{/if}</button>
      {/each}
    {/each}
  </div>
  <div class="nk-command-foot"><span><kbd class="nk-kbd">↑</kbd><kbd class="nk-kbd">↓</kbd>move</span><span><kbd class="nk-kbd">↵</kbd>run</span><span><kbd class="nk-kbd">Esc</kbd>close</span></div>
</dialog>
