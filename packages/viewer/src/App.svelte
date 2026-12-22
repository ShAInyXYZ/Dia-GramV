<script lang="ts">
  import { onMount } from 'svelte';
  import { SvelteFlowProvider } from '@xyflow/svelte';
  import Shell from './lib/chrome/Shell.svelte';
  import { dg } from './lib/stores/diagram.svelte';
  import { ui } from './lib/stores/ui.svelte';
  import { api } from './lib/api';

  onMount(() => {
    (async () => {
      try { dg.dir = (await api.health()).dir; } catch { dg.error = 'dgv serve is not running — start it with npm run serve'; }
      await dg.refreshList();
      const fromHash = location.hash.replace(/^#\/?/, '');
      if (fromHash && dg.list.some((d) => d.name === fromHash)) dg.open(fromHash);
      else if (dg.list.length) dg.open(dg.list[0].name);
    })();
    const off = api.events((name) => dg.onDiskChange(name));
    const onHash = () => { const n = location.hash.replace(/^#\/?/, ''); if (n && n !== dg.name) dg.open(n); };
    window.addEventListener('hashchange', onHash);
    window.onbeforeunload = () => (dg.dirty ? 'unsaved changes' : undefined);
    return () => { off(); window.removeEventListener('hashchange', onHash); };
  });
  // A selection opens the panel on its inspector; nothing else opens it by itself.
  $effect(() => { if (dg.selected) { ui.sideOpen = true; ui.tab = 'inspect'; } });
</script>

<SvelteFlowProvider>
  <Shell />
</SvelteFlowProvider>
