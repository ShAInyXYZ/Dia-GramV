<script>
  // <Button variant="primary" onclick={…}>Save</Button> · href makes it a link.
  // tone="ok" and icon="check" make it a dynamic button (tint + icon on hover).
  import { nk } from "./nk.js";
  let { variant = "", class: className, href, type = "button", tone, icon, motion, children, ...rest } = $props();
  const base = $derived(`nk-button${variant ? ` is-${variant}` : ""}`);
  // String classes also work on Svelte versions before array/object class support.
  const cls = $derived(className && typeof className === "object"
    ? [base, className]
    : [base, className].filter(Boolean).join(" "));
</script>
{#if href}<a class={cls} {href} data-tone={tone} data-icon={icon} data-motion={motion} {...rest} use:nk>{@render children?.()}</a>
{:else}<button class={cls} {type} data-tone={tone} data-icon={icon} data-motion={motion} {...rest} use:nk>{@render children?.()}</button>{/if}
