<div align="center">
  <img src="assets/banner.svg?v=4" width="880" alt="Dia-GramV — plan the architecture before you write the code"/>

  <p><strong>A typed, linted model of the system you are building — one file your coding agent reads and writes through MCP, and you edit on a canvas.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/MCP-stdio-79D7B5?style=flat-square&labelColor=161616" alt="MCP over stdio"/>
    <img src="https://img.shields.io/badge/Node-20.19%2B-79D7B5?style=flat-square&labelColor=161616&logo=node.js&logoColor=FAFAFA" alt="Node 20.19+"/>
    <img src="https://img.shields.io/badge/Svelte-5-79D7B5?style=flat-square&labelColor=161616&logo=svelte&logoColor=FAFAFA" alt="Svelte 5"/>
    <img src="https://img.shields.io/badge/status-early-79D7B5?style=flat-square&labelColor=161616" alt="early"/>
    <img src="https://img.shields.io/badge/license-MIT-79D7B5?style=flat-square&labelColor=161616" alt="MIT"/>
  </p>

  <p>Works with any MCP client. The skill and hooks are for Claude Code.<br/>Diagrams are JSON files in your repo. Runs on your machine — no accounts, no cloud, no telemetry.</p>

  <p>
    <a href="#whats-new"><strong>What's new</strong></a> ·
    <a href="#thirty-seconds"><strong>30 seconds ↓</strong></a> ·
    <a href="#why-it-matters-when-an-ai-writes-the-code"><strong>Why</strong></a> ·
    <a href="#what-it-does--four-cases"><strong>Four cases</strong></a> ·
    <a href="#the-viewer"><strong>Viewer</strong></a> ·
    <a href="#reference"><strong>Reference</strong></a>
  </p>
</div>

<div align="center">
  <img src="assets/viewer.png" width="880" alt="The viewer: a shop platform — clients, edge, services, data and providers as frames; machined cards with their kind, tech and build status; wires routed around them carrying their protocol; a toolbar over the canvas and a search in the bar"/>
  <br/><sub><a href="examples/shop-platform.dgv.json"><code>examples/shop-platform.dgv.json</code></a> — 17 components, 21 connections, 7 kB · <a href="assets/shop-platform.svg">the same file as an SVG export</a></sub>
</div>

---

## Thirty seconds

```bash
git clone https://github.com/ShAInyXYZ/Dia-GramV.git && cd Dia-GramV
npm install && npm run build
node packages/mcp/bin/dgv.mjs doctor                        # checks Node + the build, prints the lines below with your path
claude mcp add dgv -s user -- node "$PWD/packages/mcp/bin/dgv.mjs" mcp
ln -s "$PWD/skill" ~/.claude/skills/dgv                     # optional: teaches the agent the workflow
```

Then, in any project, tell the agent:

> *Map this system in DGV before we start.*

It reads the catalog, writes `dgv/<name>.dgv.json`, gets a lint report back on every write, repairs what it broke, lays the diagram out and opens it at http://127.0.0.1:7710. From then on the file is the map: every later session reads it before it reads code.

Needs Node 20.19+ or 22.12+. `npm install` fetches everything (~100 MB, nothing global); `npm run build` compiles the viewer once. Skip the build if you only want the MCP tools — everything works without it except `dgv_open`.

## What's new

### v0.4.0 · 2026-12-22 — cards you can read, wires you can follow

Every node kind has its own outline and its own glyph, ports are real rows on the card, and the wires are laid out together so that none of them runs under a card. Your files stay as they are; only the drawing changed.

<div align="center">
  <img src="assets/kinds.svg" width="880" alt="The sixteen node kinds as the canvas draws them, each with its outline, glyph and meaning, and the six wire kinds with their dashes"/>
</div>

<details>
<summary><b>The details</b> — cards, wires, zooming out, and what was fixed</summary>
<br/>

**Cards.** A tile with the kind's glyph, the name, then the kind and its technology on one line. The outline says the kind too: a UI has a window bar, a database is a drum, a queue is a pipe, a module has studs, a model has pins, a third party is dashed because you do not own it. Each declared port is a row at the foot of the card, on the side its wire comes from, with a socket you can drag from or drop on.

**Wires.** They used to be routed one at a time. Now they are worked out together: a wire bound to a port ends on that port's row, wires that share a corridor run side by side, and labels keep off the cards and off each other. This stepped style is the new default for a diagram that does not name one; `L` still switches to curved or straight.

**Zoomed out.** Below about 60 % the small print could not be read anyway, so a card shows its glyph and a large name, frames print their titles bigger and wires get heavier. A large map stays legible on one screen.

**Layout.** Automatic layout leaves room for wires and their labels, and puts a group under the one it talks to.

**Exports.** The canvas and the SVG export share the same code for cards, wires and labels, so `dgv export --format svg` gives you the picture on screen.

**Fixed.**

- A file without positions opened as a pile of cards. It is laid out when it is read, and the file itself is left alone.
- Switching diagrams kept the old zoom, so the next one could open off screen.
- A second wire between the same two cards was silently refused. A request one way and its events are now two wires.
- Undo skipped a wire you had just drawn.
- An exported picture could crop a label at its edge.
- Icons in a panel could appear late, because the server told the browser not to keep them.
- Small text in the panels was too faint, in the light theme above all.

</details>

### v0.3.0 · 2026-10-04 — a new face: NeuronKit, and a mark

The viewer is rebuilt on NeuronKit ([vendored here](packages/viewer/vendor/neuronkit/VENDORED.md)), Shiny-Studio's instrument-panel UI kit, and DGV has its own mark: a **D** with the diagram cut out of it as a **V** — two cards routed, bevel and all, into one port.

<div align="center">
  <img src="assets/icon.svg" width="112" alt="The Dia-GramV icon: a mint D whose counter is a V — two node cards joined by bevelled wires into one port — on a charcoal tile"/>
  <br/><sub><a href="assets/mark.svg"><code>assets/mark.svg</code></a> (the glyph, transparent) · <a href="assets/icon.svg"><code>assets/icon.svg</code></a> (the tile)</sub>
</div>

Nothing about the file or the tools changed — every diagram, every MCP call and every export works as before. What changed is how it looks and how it feels to work in.

<details>
<summary><b>The details</b> — what is different, what is new, how the kit is wired in</summary>
<br/>

**The look.** Charcoal faces, one accent (Mint), square lamps, machined edges and continuous corners, one typeface for names and one for labels and numbers. Colour is signal: a card's *kind* is told by its silhouette and its printed label (the label takes a desaturated ink by role, the way the kit tells data types apart — always with a shape); colour on the card itself only says state — a lamp for the build status, a ring when it is open, a tint when it has a problem. Light and dark come from the same tokens (**View → Appearance**).

**The shape of the screen.** One header, one rail, the canvas, one panel — the kit's workbench.

- **The bar** says which diagram this is, whether it is saved, and — before you open anything — what is wrong with it: `1 error · 2 warnings`, or `No problems`. Search, history and the exports (picture, file, C4) sit at its end.
- **The key** is the rail: the kinds on this canvas with their glyphs and counts, the link kinds, the build status. Point at an entry to spotlight it, press it to hold the spotlight. `Ctrl+B` puts the rail away.
- **The toolbar** floats over the canvas: undo and redo, add a frame or a node, lay out, fit, fold. **View** holds the wire style, colour by kind or status, and the theme. Select two cards and a second bar offers align and spread.
- **The panel** has three tabs — **Inspect**, **Problems**, **History** — and opens on a selection; it never opens to interrupt. Drag its edge to size it.
- **`Ctrl+K`** opens the command palette: every action, and every card, frame and wire by name — it flies the canvas to what you pick. It also adds a node of any kind at the centre of the view.

**Smaller things that came with it.** Cards snap onto a dot grid; a wire dragged from a card's socket shows where it will land; the flag note closes when the canvas is resized under it, as it does when you pan; toasts say the two things that happen without you (the file changed on disk and was reloaded; a save failed); an empty project says what to do.

**Everything that is drawn is the same drawing.** The SVG snapshot, `dgv export --format svg`, the banner and the figures in this README use the viewer's faces, lamps and inks, so a picture of a diagram looks like the diagram.

**How the kit is wired in.** NeuronKit is not on npm, so `packages/viewer/vendor/neuronkit/` carries the part the viewer imports — tokens, components, icons, fonts and the Svelte wrappers — with the kit's Apache-2.0 LICENSE and NOTICE beside it; `vite.config.ts` maps `neuronkit` onto it, so the code reads as the kit's own docs do. `npm run kit -w @dgv/viewer` re-copies it from a checkout next to this repo (`NEURONKIT_DIR` points elsewhere). NeuronKit and its mark are Shiny-Studio OÜ's; DGV is *built with* it, not named after it.

</details>

### v0.2.1 · 2026-09-14 — C4 / Structurizr export

`dgv_export format=structurizr` (`dgv export --format structurizr` on the CLI, **Export → The C4 model** in the viewer) writes the diagram as Structurizr DSL, the source format of the C4 model. A team that documents in C4 keeps C4 as the document and generates it from the DGV working model, instead of maintaining two drawings by hand. Asked for in [#2](https://github.com/ShAInyXYZ/Dia-GramV/issues/2).

<details>
<summary><b>The details</b> — the example, the mapping, import, how it was verified</summary>
<br/>

The file this README opens with, `examples/shop-platform.dgv.json`, as a C4 container diagram. Nothing was drawn: the DSL came out of `dgv export`, the picture out of Structurizr's own tooling.

<div align="center">
  <img src="assets/c4-shop-platform.svg" width="880" alt="C4 container view of the shop platform, rendered by Structurizr from the DSL that dgv export produced: five dashed group boundaries (Clients, Edge, Services, Data), each DGV node as a container with its technology, Stripe and the email provider as external systems, every wire a relationship with its label and protocol"/>
  <br/><sub>The same seventeen components and twenty-one connections as the DGV canvas at the top of this page, each kind in the catalog's colour. Frames became the boundaries; databases are cylinders, the queue a pipe, the bucket a folder; sync calls are solid, async dashed, data access dotted; Stripe and the email provider sit outside the system, as C4 draws them.</sub>
</div>

```sh
node packages/mcp/bin/dgv.mjs export examples/shop-platform.dgv.json --format structurizr > shop.dsl
structurizr.sh validate -workspace shop.dsl                                       # Structurizr CLI: parses clean
structurizr.sh export -workspace shop.dsl -format plantuml/structurizr -output c4  # then PlantUML (+ Graphviz) for the picture
```

What the DSL looks like, for one boundary and one wire:

```
group "Edge" {
  gateway = container "API gateway" "TLS · rate limit · auth" "Envoy" {
    tags "infra"
    properties {
      "dgv.id" "gateway"
      "dgv.status" "done"
      "dgv.ports" "https:https/in"
    }
  }
}
…
web -> gateway "browse, checkout" "https" "sync"
```

**The mapping.** Lossy on purpose and one-way: C4 groups by containment, DGV by boundary and role.

| DGV | Structurizr | note |
|---|---|---|
| diagram | `softwareSystem` | title and description carried over |
| frame | `group` | a boundary holding several deployables is not a container |
| node | `container` | `technology` = tech, `description` = sublabel, the kind as a tag — and a style per tag: the catalog's shape and colour, so a database is a yellow cylinder in C4 as it is a cylinder on the canvas |
| `module` node | `component` | inside the one container that imports it — or, when several do, a synthetic container named after its frame; a component must live in a container |
| `external` node | separate `softwareSystem` | tagged `External`, outside the system |
| edge | relationship | description = label, technology = protocol, the kind as a tag; sync solid, async dashed, data dotted |
| ports, status, flags, path | `properties` | C4 has no slot for them; nothing is dropped silently |

The import edge from a container to its own component is not emitted: containment already says it, and Structurizr refuses a parent-to-child relationship. Duplicate relationships collapse to one; an id that collides with a DSL keyword gets a trailing underscore; quotes, backslashes and newlines in labels are escaped.

**Import.** There is no `dgv_import` yet, and you do not need one to start: give the agent the `workspace.dsl` (or the compiled `workspace.json`) and say *map this into DGV*. The mapping is the table above read right to left, and the skill spells it out: containers become nodes with the kind read from tags and technology (`Database` → db, `Web Browser` → ui, `Message Bus` → queue, otherwise service), components become `module` nodes, groups become frames, relationships become edges with protocol = technology. Lint will then report `contract/unspecified` wherever C4 had no protocol, which is the honest outcome: the linter names what the C4 model never said. A deterministic importer from `workspace.json` comes when someone brings a real workspace to test on.

**Verified.** Every example, this repo's own diagram, and a hostile document (quotes, a backslash, a newline, an id colliding with a keyword, a parent-to-child import, a duplicate relationship, an empty frame) parse with `structurizr-cli` v2025.11.09; a deliberately broken file fails, so a silent pass is a real pass. Regression test in `packages/core/test/core.test.js`.
</details>

### v0.2 · 2026-08-28 — flags and history

The agent can now **flag** an architecture problem on the exact node, wire or frame it is about — a ⚑ bubble on the canvas with what is wrong, why, and the fix — and every change to the diagram, by the agent or by you, lands in a **history** you open from the bottom of the canvas. Three new MCP tools: `dgv_flag`, `dgv_resolve`, `dgv_history`.

<details>
<summary><b>The details</b> — what it looks like, how to use it, where it lives, every new command</summary>
<br/>

Lint says whether the graph is **valid**. It cannot say whether the design is **right**. Reviewing a real project through its diagram, the agent found six structural problems — a process that was a dead end for settings (every change was a restart), plugins loaded three times across the map, a spawned child with no death-pact. Lint had surfaced two of them as patterns (`kind/import-across-programs`, `graph/shared-store`); the other four only exist once you read the code. In all six, the judgement — is this a problem, why, what fixes it — had nowhere to go but a chat message that scrolls away. Now it has two places: a flag on the element, and a record of what changed.

<table>
<tr>
<td width="50%" valign="top"><img src="assets/flags-history.png" alt="The payments adapter carries a ⚑; its open note says what is wrong, why, and the fix, with a Resolve button. The History tab beside it lists eleven changes grouped by element"/><br/><sub><b>Flags.</b> The agent pinned a judgement on <code>payments</code>: the webhook key has no home, and the fix. The ⚑ keeps pulsing until it is opened; <b>resolve</b> when it is done. <b>History.</b> The History tab (<code>H</code>) lists what changed, per element or as a timeline.</sub></td>
<td width="50%" valign="top"><img src="assets/flag-raise.png" alt="The panel on a node, scrolled to its flags: the form to raise a new one — title, kind, fix — above a flag the agent raised, with its note and fix"/><br/><sub><b>Yours too.</b> Every flag is in the inspector with its note; <b>Raise a flag</b> adds one by hand when you spot what the agent missed — it shows up in the agent's next <code>dgv_read</code> as <code>⚑</code>. Expand an element in the History tab to see each change, who made it and when.</sub></td>
</tr>
</table>

**How you use it.** After the map exists, ask for a review rather than a fix:

> *Read the diagram, then audit the architecture for incoherences lint can't see. Verify each against the code. Pin every real one on its element with what's wrong, why, and the fix. Don't fix anything yet.*

Open the viewer: every flag is a ⚑ on its card, filled and ringing until read. Click one to read the note; **resolve** the ones you disagree with (the history keeps the fact that it was raised), leave the rest. Then: *"fix the open flags on chainx, resolve each as you go"* — and the History tab shows `3` when the agent's writes land, with a mark on every card it touched. Layout moves are not recorded; architecture is.

**Where it lives.** Flags sit on the element in the file (`"flags": [ { "id", "kind", "title", "note", "fix", "by", "at" } ]`) and lint reports each one — `flag/issue` counts as a warning, `flag/idea` and `flag/question` as info — so the Problems tab, the count in the bar and the report `dgv_apply` returns all carry them. `ack` never silences a flag; only resolving does. History is computed by the server on every save, by diffing the file on disk against the one being written, and kept in the file as `history` (the last 300 changes). Nobody has to remember to log anything, and a save from the browser records the same way as one from the agent. Existing diagrams need nothing — the fields are optional and appear on the first save.

**Every new command.**

| where | command | does |
|---|---|---|
| MCP | `dgv_flag` | `name`, `on` (node / edge / frame id), `title`, `note`, `fix`, `kind` issue · idea · question. Raises one flag; returns the open count |
| MCP | `dgv_resolve` | `name`, `on`, optional `flag` id — needed only when the element carries several; the error names them |
| MCP | `dgv_history` | `name`, optional `on`, `limit`. Newest first: `{ at, by, node\|edge\|frame, change }` |
| MCP | `dgv_apply` | unchanged, plus: accepts `flags` on any element (replaced wholesale — prefer the two above) and returns `recorded`, the history entries the write produced |
| MCP | `dgv_read` | unchanged, plus: `⚑` under flagged elements, `## flags: N open`, and `## recent changes` at the end — the session-start hook prints the same |
| CLI | `dgv history <name> [--on id] [--limit n]` | the history in the terminal |
| viewer | `H` | open / close the history |
| viewer | click a ⚑ | read the note; **resolve** removes the flag |
| viewer | inspector → **Raise a flag** | raise a flag by hand on the selected element |

</details>

## What it is

**One file.** `dgv/<name>.dgv.json` holds frames (boundaries), nodes (components) and edges (connections). Every node has a **kind** from a fixed catalog — `ui`, `service`, `api`, `db`, `queue`, `bridge`, `external`… — and can declare **ports**. Every edge names the port it lands on and the **protocol** it speaks. Plain JSON, in your repository, next to the code it describes.

**Two ways in.** The **MCP server** is the agent's: it creates, changes and reads the file, and on every write gets a lint report — a stable code, the element, and concrete fixes. The **viewer** is yours: a Svelte Flow canvas where every kind has its own card and wires carry their protocol, with an inspector for every field and the same lint live in a panel. When the agent changes the file, the page reloads.

<div align="center">
  <img src="assets/how-it-fits.svg" width="760" alt="The agent reaches the file through MCP; you reach it through the viewer; nothing else holds state"/>
</div>

## Why it matters when an AI writes the code

The drawing is the least important part. What matters is that the model of the system is a file a program can read, check and change.

**If you vibecode**, the system grows faster than you can keep it in your head, and the shape you *think* it has drifts from the shape it has. DGV gives that shape a place to live, and a linter that objects when it stops making sense.

**If you develop with an AI beside you**, the diagram is where you state intent the code cannot express yet — *the worker consumes the queue; the API never writes to the bucket directly* — once, in a form every later session inherits.

**If you are the agent**, this is the difference between grepping and knowing. In an unfamiliar repository you rebuild the picture by opening files. `dgv_read` hands you the picture. Its complete output for the notes app below, verbatim:

```
# Notes app
frames 3 · nodes 6 · edges 5 · updated 2026-08-27

## frame browser: Browser
- web [ui] Notes UI — SvelteKit
## frame server: Server · one process
- api [api] HTTP API — /api/notes ports: rest:http/in
- jobs [worker] Job runner — thumbnails, exports
## frame data: Data
- pg [db] Postgres — notes, users ports: sql:sql/in
- redis [queue] Job queue — Redis lists ports: jobs:redis/in
- s3 [storage] Object store — uploads ports: put:s3/in

## edges
- web-api: web → api [sync http] fetch ports ·→rest
- api-pg: api → pg [data sql] ports ·→sql
- api-redis: api → redis [async redis] enqueue ports ·→jobs
- jobs-redis: jobs → redis [async redis] consume ports ·→jobs
- jobs-s3: jobs → s3 [data s3] ports ·→put
```

An agent that can read `api → pg [data sql] ·→sql` does not invent a REST endpoint on the database. Two hundred tokens replace a tour of the tree.

## What it does — four cases

### 1 · Plan before you build, and be told when the plan cannot work

The agent describes a small notes app in one `dgv_apply`. Two ordinary mistakes are in it: the object store's port is called `put` on the node and `upload` on the edge, and a database is calling back into the API.

```jsonc
dgv_apply({ name: "notes-app",
  nodes: [ { id: "s3", kind: "storage", label: "Object store", frame: "data",
             ports: [ { id: "put", protocol: "s3", dir: "in" } ] }, … ],
  edges: [ { id: "jobs-s3", source: "jobs", target: "s3", kind: "data", protocol: "s3", targetPort: "upload" },
           { id: "pg-api",  source: "pg",   target: "api", kind: "sync", protocol: "http", label: "notify on change" }, … ] })
```

The write goes through, and the report comes back in the same turn:

```jsonc
{ "ok": false, "lint": { "error": 1, "warning": 2, "info": 0 },
  "diagnostics": [
    { "code": "port/undeclared", "severity": "error",
      "message": "edge \"jobs-s3\" uses target port \"upload\" but node \"s3\" does not declare it",
      "subject": { "type": "edge", "id": "jobs-s3", "field": "targetPort" },
      "fixes": [ "add port {id:\"upload\"} to node \"s3\"", "point the edge at one of: put" ] },
    { "code": "kind/store-initiates", "severity": "warning",
      "message": "\"pg\" is a db; stores do not initiate sync calls to \"api\"",
      "subject": { "type": "edge", "id": "pg-api" },
      "fixes": [ "reverse the edge and mark it kind:\"data\"",
                 "if it is a trigger/CDC stream, add a worker or queue between them" ] }, … ] }
```

The same report in the viewer — the failing wire is red, and every entry jumps to its element:

<div align="center">
  <img src="assets/lint.png" width="880" alt="The problems panel: 1 error, 2 warnings, each with its code, message and fix; the failing wire drawn in red"/>
</div>

The first mistake is a typo that would have become a bug. The second is an architecture an agent would have implemented without a second thought. Both come back as an id, a code and a fix, so the plan is repaired before any code exists:

```jsonc
dgv_apply({ name: "notes-app",
            edges: [ { id: "jobs-s3", targetPort: "put" } ],       // partial: id + the field that changes
            remove: { edges: [ "pg-api" ] } })
→ { "ok": true, "lint": { "error": 0, "warning": 0, "info": 0 } }
```

<div align="center">
  <img src="assets/notes-app.svg" width="760" alt="The repaired notes app, exported as SVG"/>
  <br/><sub>the repaired file, exported with <code>dgv_export format:"svg"</code> — <a href="examples/notes-app.dgv.json">source</a> · <a href="examples/notes-app-broken.dgv.json">the version with the two mistakes</a>, to see the lint yourself</sub>
</div>

### 2 · Map a system you already have

Point the agent at a repository — *map Cerveau's architecture in DGV, from the code* — and it reads entrypoints, listeners, clients and config, then writes what it found. The local AI harness below is 13 components in four boundaries: a panel and a phone driving a Go core, a llama.cpp server, Typesense for memory, a Python embedding sidecar.

<div align="center">
  <img src="assets/local-ai-harness.svg" width="880" alt="A local AI harness: panel and phone, Go core, model serving, memory stores"/>
  <br/><sub><a href="examples/local-ai-harness.dgv.json"><code>examples/local-ai-harness.dgv.json</code></a></sub>
</div>

At full size — Cerveau itself, 35 components across 7 boundaries, every call bound to a declared port:

<div align="center">
  <img src="assets/architecture.svg" width="880" alt="Cerveau's architecture: 35 components across 7 boundaries"/>
  <br/><sub>drawn by an earlier version, before the new cards</sub>
</div>

Press `S` and every frame folds into one node, with the wires that crossed it merged into a single labelled link. Same file; there is no second overview diagram to keep in step with the first:

<div align="center">
  <img src="assets/folded.png" width="760" alt="The shop platform folded: 5 groups, the links between them merged and counted"/>
</div>

### 3 · Track the build on the same diagram

A node can carry a `status` — `todo` `wip` `done` `blocked` `failed` `update`. Press `2` and the canvas colours by status instead of kind; the file is now the build board. An agent picks up where the last session stopped by reading what is still `todo`, and a `note` on a blocked node says why:

<div align="center">
  <img src="assets/status.png" width="880" alt="The shop platform coloured by status: work in progress ringed in blue, the blocked payments bridge in amber, everything finished left quiet with a green lamp"/>
</div>

### 4 · Know when it stops being true

Lint says the plan is coherent. It cannot say the plan is *true* — that the code on disk is still the code the diagram describes. Give a node a `path` (a file, a directory, a glob, a list) and `dgv_drift` walks the project — `git ls-files`, so `.gitignore` is respected — and reports a `path` that matches nothing (`drift/missing`), a directory of code that belongs to no node (`drift/unclaimed`), and two nodes claiming the same file (`drift/shared`).

This repository keeps its own architecture that way, every node with a `path`:

<div align="center">
  <img src="assets/dia-gramv.svg" width="880" alt="DGV's own architecture, drift-checked: Claude Code and the hooks; the MCP server, CLI, HTTP/SSE server and core in one Node process; the viewer and the NeuronKit it is built on; the diagram files"/>
</div>

The first time drift ran on it, it found something:

```
$ node packages/mcp/bin/dgv.mjs drift dia-gramv
warning drift/unclaimed  packages/mcp/ — 1 of 5 files belong to no node
        fix: add a node with this path | widen an existing node's path to cover it | add it to meta.driftIgnore if it is not part of the system
```

`packages/mcp/package.json`, claimed by nobody, because the MCP node's `path` was one file. Widened, and clean.

Two optional Claude Code hooks close the loop ([`hooks/`](hooks/README.md); `doctor` prints the settings block with your path):

- **SessionStart** prints the outline of every diagram in `./dgv` into context, with its drift summary — the first thing the agent knows is the shape of the system and whether the map is stale.
- **Stop** runs drift after each turn and, only when there is something to say, leaves one line: `DGV · app: 1 node path no longer exists (old)`. It never blocks.

## The viewer

`node packages/mcp/bin/dgv.mjs serve` → http://127.0.0.1:7710 — or `dgv_open` from the agent.

<table>
<tr>
<td width="33%" valign="top"><img src="assets/quick-add.png" alt="Quick-add popover: type to filter the kinds, each with its glyph and meaning"/><br/><sub><b>Add where you point.</b> Double-click the canvas or press <code>A</code>: pick a kind, it lands under the cursor, inside whatever frame is there.</sub></td>
<td width="33%" valign="top"><img src="assets/edge-editor.png" alt="Inline editor on a selected wire: kind, protocol, label, from/to port"/><br/><sub><b>The wire is the contract.</b> Click one: kind, protocol, what happens, which port. Drop a new wire on a port's row and it binds to that port.</sub></td>
<td width="33%" valign="top"><img src="assets/key.png" alt="The key, in the rail: kinds grouped by role with their glyphs and counts, then the link kinds"/><br/><sub><b>A key that filters.</b> It is the rail on the left. Hover an entry to spotlight that kind on the canvas; click to pin it.</sub></td>
</tr>
</table>

**Flags.** Lint catches what a rule can catch. The agent (or you) catches the rest — a process that is a dead end for settings, plugins loaded three times across the map, a child process with no death-pact — and pins it on the element with `dgv_flag`. On the canvas it is a ⚑ bubble on the card, the frame label or the wire, filled and ringing until you open it; the note says what is wrong, why, and the concrete fix, with a **resolve** button. Open flags sit in the problems list too (`flag/issue` counts as a warning), and in the outline every session starts with.

**History.** The **History** tab — `H`, or the clock in the bar, which carries a dot when something new landed — shows what changed: per element (`chainx · 4 changes · 2m ago`, click to see them and jump to the card) or as a timeline. Every save that changes the *architecture* lands there, whether it came from `dgv_apply` (`agent`) or from this page (`you`): a status flipped, a port added, a node renamed, a flag raised or resolved. Dragging cards around does not count. It is computed on the server by diffing the file on every write, kept in the file (capped), and readable from the agent with `dgv_history`. Cards changed since you last looked carry a small accent mark.

Drag a node into a frame and it joins it; frames grow to fit. `Ctrl+Z` undoes. `Ctrl+S` saves — and if the agent changed the file while you had unsaved edits, the page says so and lets you choose. `L` cycles the wire style: stepped around the cards, curved, straight. `Shift+S` saves what is on screen as a self-contained SVG, which is how every diagram in this README was made. **Export** in the bar downloads that picture, the file, or the C4 model as Structurizr DSL — the same export as `dgv_export format=structurizr`.

**Find anything.** `Ctrl+K` opens the command palette: type a card's name, a kind, a technology or a protocol and it flies the canvas there and opens it; type an action (`fold`, `light`, `C4`) and it runs. The panel's **Problems** tab lists the linter's findings worst first — press one to go to the element.

<details>
<summary>Every shortcut</summary>

| | |
|---|---|
| `A` / double-click | add a node, choosing its kind |
| drag from a card's edge socket | connect; drop on a port's row to bind the edge to that port |
| `G` | wrap the selection in a new frame |
| `1` / `2` | colour by kind / by status |
| `L` | wire style: stepped, curved, straight |
| `S` | fold every frame into one node; again to unfold. Hover a single frame to fold just that one |
| `Shift+S` | save what is on screen as SVG |
| `H` | the change history |
| `Ctrl+K` | the command palette: find a card, add a node, run any action |
| `Ctrl+B` | put the key away, or bring it back |
| `F` fit · `I` inspector · `P` problems · `Esc` close · `Del` delete · `Ctrl+S` save · `Ctrl+Z` undo |

The folded view keeps its own arrangement per diagram in your browser, never in the file.
</details>

## Reference

<details>
<summary><b>MCP tools</b></summary>

| tool | does |
|---|---|
| `dgv_catalog` | the node kinds (shape and meaning), edge kinds, protocols and statuses — read once per session |
| `dgv_list` | the diagrams in the directory, with counts |
| `dgv_read` | one diagram: `mode: "summary"` (the outline above, default) or `mode: "json"` |
| `dgv_create` | a new, empty diagram |
| `dgv_apply` | upsert frames, nodes and edges by id; remove by id; places new nodes; **returns the lint report**. Partial: to change one field on an existing element, send its id and that field |
| `dgv_lint` | the diagnostics: `code`, `severity`, `subject`, `fixes` |
| `dgv_drift` | does the diagram still describe the code? every `path` must exist, every directory of code must belong to a node |
| `dgv_flag` | pin an architecture judgement on a node, edge or frame — `title`, `note` (why), `fix` (the change); `kind` issue / idea / question. Shown as a bubble in the viewer, listed by lint until resolved |
| `dgv_resolve` | remove a flag once it is fixed; the history keeps both ends |
| `dgv_history` | who changed what: every architecture change per element, `agent` or `viewer`, newest first |
| `dgv_layout` | dagre layout, `TB` or `LR`; overwrites positions |
| `dgv_open` | starts the viewer if it is not running and opens the diagram |
| `dgv_export` | `markdown` (tables), `mermaid`, `structurizr` (the C4 model as Structurizr DSL, for teams documenting in C4), `summary` (the outline), or `svg` |

Diagrams go to `./dgv` under the directory the agent was started in; `DGV_DIR` puts them elsewhere.
</details>

<details>
<summary><b>What the linter checks</b></summary>

Shape first (`schema/invalid`), then references (`ref/missing-node`, `ref/missing-frame`, `ref/duplicate-id`), then the rules below. Errors block `ok`; warnings and info are advice.

**Errors** — fix before moving on.

| code | fires when |
|---|---|
| `port/undeclared` | an edge names a port the node does not declare |
| `port/protocol-mismatch` | the edge's protocol is not the port's protocol |
| `port/direction` | an edge enters an `out` port, or leaves an `in` port |
| `graph/import-cycle` | modules import each other in a loop |
| `frame/nested` | a frame has a `parent` — frames do not nest; one level keeps folding, layout and the file simple |

**Warnings** — the plan probably has a hole.

| code | fires when |
|---|---|
| `port/unbound` | the target declares ports and a call edge names none |
| `contract/unspecified` | an edge between different kinds has neither a protocol nor a label |
| `kind/store-initiates` | a database, cache or bucket is the *source* of a call |
| `kind/import-across-programs` | an import crosses a frame boundary — two processes cannot share one |
| `kind/api-unused` | an API that nothing calls |
| `kind/bridge-one-sided` | a bridge touching fewer than two other nodes |
| `graph/orphan` | a node with no edges |
| `layout/overlap`, `layout/outside-frame` | cards overlap, or sit outside their frame — `dgv_layout` fixes both |

**Info** — worth a look, silent in the counts: `kind/store-access`, `kind/module-loose`, `kind/external-inside`, `graph/shared-store`, `layout/unplaced`.

**Flags** — not rules but judgements, raised with `dgv_flag`: `flag/issue` is a warning, `flag/idea` and `flag/question` are info. They are never acknowledged away; they are resolved.

A warning that is intentional gets `ack: "<reason>"` on its element: it becomes info with the reason attached, and the reason travels with the file. Errors cannot be acknowledged.
</details>

<details>
<summary><b>Compared to C4 / Structurizr</b></summary>

C4 is the common convention for drawing architecture at four zoom levels (context, container, component, code); Structurizr is its tooling, with a text DSL, an open JSON workspace and an MCP server. DGV isn't a replacement for it. C4 is a documentation standard for people; DGV is a working model for the build, and the two fit together: keep C4 as the document, let the agent work in DGV, and generate the C4 view from it with `dgv_export format=structurizr`.

What is actually different, kept to what matters for an agent:

- **What a write is.** Structurizr's MCP write replaces the workspace DSL on a Structurizr server. `dgv_apply` upserts one element by id in a local file and returns the lint report for the whole model in the same call, with a stable code, the subject and the fixes. Patch one thing, be told what it broke; no server, no account. Structurizr's diagram editor moves boxes; DGV's canvas edits the model.
- **What lint can reason about.** C4 describes an element with free-text `technology` and `tags`. DGV's catalog is closed and every kind has a role, so "a database initiates a sync call", "a bridge with one side", "an import across a process boundary", "an edge into a port that speaks another protocol" are errors here and valid models there.
- **What the file is for.** `path` on every node so `dgv_drift` can say the diagram no longer matches the tree, `status`, flags, history. None of that belongs in a documentation standard.

The export mapping, lossy on purpose and one-way: the diagram becomes a `softwareSystem`; a frame a `group` (a boundary holding several deployables is not a container); every node a `container` with `technology` = tech and the kind as a tag; a `module` a `component` of the one container that imports it, or of a synthetic container named after its frame when several do; an `external` a separate software system tagged External; an edge a relationship with description = label and technology = protocol. Ports, status and flags travel as `properties`. The output is validated against the Structurizr CLI on every example. There is no deterministic importer yet; hand the agent a `workspace.dsl` or `workspace.json` and it maps it into DGV with `dgv_apply` (the skill spells the mapping out).
</details>

<details>
<summary><b>The file format and the catalog</b></summary>

```jsonc
{ "dgv": 1,
  "meta":   { "title": "Notes app", "description": "…", "colorBy": "kind", "edgeStyle": "routed" },
  "frames": [ { "id": "server", "label": "Server · one process", "tone": "amber",
                "position": { "x": 480, "y": 60 }, "size": { "width": 380, "height": 300 } } ],
  "nodes":  [ { "id": "api", "kind": "api", "label": "HTTP API", "sublabel": "/api/notes",
                "frame": "server", "status": "done", "path": "src/api", "position": { "x": 520, "y": 120 },
                "ports": [ { "id": "rest", "protocol": "http", "dir": "in" } ] } ],
  "edges":  [ { "id": "web-api", "source": "web", "target": "api",
                "kind": "sync", "protocol": "http", "targetPort": "rest", "label": "fetch",
                "flags": [ { "id": "f1", "kind": "issue", "title": "no death-pact on the child", "fix": "PR_SET_PDEATHSIG", "by": "agent", "at": "2026-08-28T12:15:00Z" } ] } ],
  "history": [ { "at": "2026-08-28T12:15:00Z", "by": "agent", "type": "edge", "id": "web-api", "op": "flag", "flag": { "id": "f1", "kind": "issue", "title": "no death-pact on the child" } } ] }
```

`flags` may sit on any frame, node or edge; `history` is written by the store on every save (never by hand) and holds the last 300 architecture changes.

<div align="center">
  <img src="assets/kinds.svg" width="880" alt="Every node kind with its outline and glyph, and every wire kind with its dash — drawn from the catalog"/>
</div>

`kind` is required on a node. On an edge it is inferred from the protocol when omitted — `data` for `sql` `redis` `s3` `fs` `smb`, `async` for `kafka` `nats` `amqp` `mqtt` `sse` `ws`, otherwise `sync`. Positions are saved, so an arrangement you made stays made. The full catalog — every kind, protocol and lint code — is in [`skill/references/format.md`](skill/references/format.md).
</details>

<details>
<summary><b>CLI, for use without an agent</b></summary>

```bash
node packages/mcp/bin/dgv.mjs serve  [--dir d] [--port p] [--no-open]      # viewer, default http://127.0.0.1:7710
node packages/mcp/bin/dgv.mjs lint   <name|file> [--json]
node packages/mcp/bin/dgv.mjs layout <name|file> [--direction TB|LR]
node packages/mcp/bin/dgv.mjs export <name|file> [--format markdown|mermaid|structurizr|summary|svg]
node packages/mcp/bin/dgv.mjs drift  <name|file> [--root dir] [--json]
node packages/mcp/bin/dgv.mjs history <name|file> [--on id] [--limit n]
node packages/mcp/bin/dgv.mjs list | catalog | doctor | open <name>
```
</details>

<details>
<summary><b>Packages</b></summary>

| path | what |
|---|---|
| `packages/core` | plain ESM, no DOM: catalog, schema, lint, dagre layout, card and wire drawing, fold, exports, drift, history, file store |
| `packages/mcp` | the `dgv` CLI, the MCP server, and the local HTTP/SSE server behind the viewer |
| `packages/viewer` | Svelte 5 + Svelte Flow on NeuronKit (vendored under `vendor/neuronkit`): shaped nodes, frames, folding, inspector, live problems, flag bubbles, change history, command palette |
| `skill/` | a Claude Code skill (`SKILL.md`) that teaches the workflow |
| `hooks/` | SessionStart and Stop hooks for Claude Code |
| `dgv/` | this repository's own diagram, drift-checked |
| `examples/` | [`notes-app`](examples/notes-app.dgv.json) · [`notes-app-broken`](examples/notes-app-broken.dgv.json) · [`shop-platform`](examples/shop-platform.dgv.json) · [`local-ai-harness`](examples/local-ai-harness.dgv.json) |

`npm test` — schema, lint rules, patch semantics, layout containment, folding, exports, drift, the drawing (no wire under a card, no label on one, for every example), and the HTTP server.
</details>

## Limits

DGV does not parse your source. Lint can tell you the plan is coherent; drift can tell you every node still points at code that exists and every directory of code has a node. Neither can tell you that the *calls* the diagram draws are the calls the code makes — that is still read by a person, or by the agent, and the file living in the repo is what makes that reading reviewable.

Not here: collaboration or hosting, sequence and lifecycle diagrams, discovery of a repository's structure. The format is versioned (`dgv: 1`) so those can be added without breaking existing files.

## Where it came from

[Cerveau](https://github.com/ShAInyXYZ/Cerveau) is a local-first agentic coding harness. Its docs folder held a private draft called `arch-viewer`: a Svelte Flow canvas reading a `Diagram.json` of its architecture — 99 nodes, 127 edges, nodes with a kind, edges with a label. Nothing but a browser could read it, so the agent doing the building never saw it. DGV keeps the canvas, the frames and the layout, and puts a contract underneath: a catalog, ports and protocols, declared membership, a linter, and an MCP so the agent reads and writes the same file. [archify](https://github.com/tt-a1i/archify) supplied the idea of a typed intermediate representation with repairable diagnostics.

MIT © Mounir Belahbib
