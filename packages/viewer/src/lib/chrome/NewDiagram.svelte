<script lang="ts">
  // A new diagram is a file in the project, so it asks for a file name and a title and nothing else.
  import { Dialog } from 'neuronkit/svelte';
  import { dg } from '../stores/diagram.svelte';
  import { ui } from '../stores/ui.svelte';

  let name = $state(''), title = $state('');
  const slug = $derived(name.trim().replace(/[^a-zA-Z0-9_-]/g, '-'));
  const taken = $derived(!!slug && dg.list.some((d) => d.name === slug));
  async function create() {
    if (!slug || taken) return;
    await dg.create(slug, title.trim() || slug);
    ui.creating = false; name = ''; title = '';
  }
</script>

<Dialog bind:open={ui.creating} title="New diagram" description="It is saved as a file in the project, next to the others.">
  <div class="form">
    <div class="nk-field" class:has-error={taken}>
      <label class="nk-field-label" for="n-name">File name<span class="nk-field-hint">{slug ? `${slug}.dgv.json` : 'letters, numbers, - and _'}</span></label>
      <input id="n-name" class="mono" placeholder="shop-platform" bind:value={name} onkeydown={(e) => e.key === 'Enter' && create()} />
      {#if taken}<p class="nk-field-error">A diagram called {slug} already exists.</p>{/if}
    </div>
    <div class="nk-field">
      <label class="nk-field-label" for="n-title">Title</label>
      <input id="n-title" placeholder="Shop platform" bind:value={title} onkeydown={(e) => e.key === 'Enter' && create()} />
    </div>
  </div>
  {#snippet actions()}
    <button class="nk-button" data-dialog-close type="button">Cancel</button>
    <button class="nk-button is-primary" type="button" onclick={create} disabled={!slug || taken}>Create</button>
  {/snippet}
</Dialog>

<style>
  .form { display: grid; gap: 14px; }
</style>
