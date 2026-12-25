# @zodal/ui-vanilla

zodal UI renderer for vanilla HTML/JS -- no React, no framework dependencies.

Produces plain `HTMLElement` instances from zodal's headless configuration objects.

## Install

```bash
npm install @zodal/ui-vanilla @zodal/core @zodal/ui
```

## Quick Start

```typescript
import { defineCollection } from '@zodal/core';
import { toColumnDefs } from '@zodal/ui';
import { createVanillaRegistry } from '@zodal/ui-vanilla';
import { z } from 'zod';

const schema = z.object({
  name: z.string(),
  age: z.number(),
  active: z.boolean(),
});

const collection = defineCollection(schema);
const columns = toColumnDefs(collection);
const registry = createVanillaRegistry();

// Render a cell
for (const col of columns) {
  const field = collection.fieldAffordances[col.id];
  if (field) {
    const renderCell = registry.resolve(field, { mode: 'cell' });
    const element = renderCell?.({ value: 'Alice', config: col, row: {} });
    if (element) document.body.appendChild(element);
  }
}
```

## Supported Renderers

### Cell Renderers (table display)

| Renderer | Zod Type | Description |
|----------|----------|-------------|
| TextCell | string (+ fallback) | Plain text, optional truncation |
| NumberCell | number, int, float | Formatted numbers |
| CurrencyCell | number + currency meta | USD currency formatting |
| BooleanCell | boolean | Checkmark / cross |
| DateCell | date | Localized date string |
| BadgeCell | enum | Badge with data-variant |
| ArrayCell | array | Chips, the first 3 shown, then a "+N" chip naming the rest |

### Form Renderers (data entry)

| Renderer | Zod Type | Description |
|----------|----------|-------------|
| TextInput | string | Text input with label; a history button when the field has history |
| TextareaInput | string + `editWidget: 'textarea'` | Multi-line text (`description`, `notes`... or declared); a history button when the field has history |
| NumberInput | number, int, float | Number input |
| CheckboxInput | boolean | Checkbox with label |
| SelectInput | enum | Dropdown with options |
| DateInput | date | Date picker |
| ReadOnlyInput | fallback (object, set, bigint, ...) | The value as text, read-only |
| TagInput | array (`type: 'tags'`), or `editWidget: 'tags'` | Chip input: add with Enter or comma, remove with Backspace or a chip's button; options or `context.suggest` |

**Changed in this version:** every free-text string field whose `editWidget` is `'textarea'` (which `@zodal/core` infers for names such as `description`, `notes`, `body`, or that you declare) now renders as a `<textarea>` (`TextareaInput`), with or without history. It used to render as a single-line `TextInput`. This matches zodal-ui-shadcn. To keep the old behaviour for a field, give it another `editWidget`, or register your own renderer above `PRIORITY.LIBRARY`.

### Filter Renderers (filtering)

| Renderer | Filter Type | Description |
|----------|-------------|-------------|
| TextFilter | search (+ fallback for scalar types; object, set and array fields get no filter) | Text search input |
| SelectFilter | select, multiSelect | Dropdown with "All" option |
| RangeFilter | range | Min/Max number inputs |
| BooleanFilter | boolean | All/Yes/No dropdown |
| ChipFilter | `contains` on an array | Toggle chips ("Tags is any of"), or a type-ahead when options are many or absent; emits `arrayContainsAny` |
| ChipFilterAll | `containsAll` on an array | The same chips, "Tags has all of" (override with `createChipFilter(settings, { allOf })`); emits one `arrayContains` per chip under `and` (a single chip is the bare condition); `toContainsAllFilter` / `fromContainsAllFilter` |

## Tag fields

An array field gets chips in all three modes: `TagInput` in forms (`toFormConfig` gives it `type: 'tags'`), `ChipFilter` for its `contains` filter, and `ArrayCell` (chips with "+N") in tables.

```typescript
const schema = z.object({
  title: z.string(),
  tags: z.array(z.string()),                          // open: new tags allowed
  labels: z.array(z.enum(['bug', 'feature', 'docs'])), // closed: only these
});
const collection = defineCollection(schema);
const registry = createVanillaRegistry();

// Where suggestions come from: values already used, a zodal-groups vocabulary, an endpoint.
const suggest = async (query, field, { signal, limit }) => {
  const res = await fetch(`/api/${field}?q=${encodeURIComponent(query)}&limit=${limit}`, { signal });
  return res.json(); // [{ value, label }]
};

for (const config of toFormConfig(collection)) {
  const field = collection.fieldAffordances[config.name];
  const context = { mode: 'form' as const, suggest };
  const render = registry.resolve(field, context);
  form.appendChild(render({ field: { value: item[config.name], onChange: (v) => (item[config.name] = v) }, config, context }));
}
```

- **Keyboard**: Enter or comma adds the draft; Backspace on an empty input removes the last chip; arrow keys move through suggestions, Enter picks one, Escape closes the list; every chip has a remove button in the tab order. Pasting `a, b, c` adds three tags.
- **Vocabulary**: with `allowCreate: false` (a closed vocabulary) only `options` can be added and the first match is highlighted; free text is refused and stays in the input. Otherwise `context.suggest` is asked (debounced, the previous request aborted through its `AbortSignal`, stale results dropped, a loading state shown, at most `limit` results), or `options` are matched locally, or the input takes free text.
- **Values**: duplicates are refused; an option's `raw` is written back, so a numeric vocabulary stays numeric.
- **Accessibility**: ARIA 1.2 combobox (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`) over a `role="listbox"`; a polite live region announces adds, removes and refusals.
- **Typed text is never lost**: a refusal, a failed suggestion request and a blur all leave the draft in place.

The filter emits a ready `FilterExpression` condition, `{ field, operator: 'arrayContainsAny', value: [...] }`, or `undefined` when nothing is selected. It always uses `arrayContainsAny` (OR within the field, said on screen as "is any of"): for one value it equals `arrayContains`, and the value keeps one shape as chips come and go. Combine several fields' conditions with `{ and: [...] }`. `fromContainsFilter(value)` reads a selection back.

Settings (debounce, limit, visible chips, the toggle/type-ahead threshold, every message for i18n) go through the factories:

```typescript
import { PRIORITY } from '@zodal/ui';
import { createTagInput } from '@zodal/ui-vanilla';

registry.register({
  tester: (field, ctx) => ctx.mode === 'form' && field.zodType === 'array' ? PRIORITY.APP : -1,
  renderer: createTagInput({ debounceMs: 300, limit: 8, messages: { added: (l) => `${l} ajouté` } }),
  name: 'TagInput (French)',
});
```

Form and filter renderers take `{ field: { value, onChange }, config, context?, affordance? }`: `@zodal/ui`'s `FieldRenderProps` with `field` kept as the value binding, so existing call sites keep working.

## Collection views: a list or a grid, grouped and collapsible

`renderCollectionView` draws the whole collection from a `ViewConfig` (`toViewConfig(collection, 'list' | 'grid')` in `@zodal/ui`): list rows or grid cards showing each item's image, label, badges and secondary text, bucketed into groups whose headers collapse and expand when the collection declares `groupBy.collapsible`.

```typescript
import { toViewConfig } from '@zodal/ui';
import { renderCollectionView } from '@zodal/ui-vanilla';

const view = toViewConfig(instruments, 'grid');
const draw = () => {
  const { collapsedGroups, expandedGroups } = viewState.get();
  container.replaceChildren(renderCollectionView({
    items, config: view, collapsedGroups, expandedGroups,
    onToggleGroup: (id) => viewState.toggleGroup(id),       // persist the collapse
    onOperation: (op, item) => run(op.name, item),          // edit, delete, declared item operations
    onSelect: (id, selected) => select(id, selected), selectedIds,
    onCollectionOperation: (op, selected) => run(op.name, selected),
  }));
};
```

`renderListItem` and `renderGridCard` draw one item; `renderValue` lets a registry cell renderer draw a field. A group header click toggles the group in place and calls `onToggleGroup`. Classes: `.zodal-view`, `.zodal-group`, `.zodal-group-header`, `.zodal-list-item`, `.zodal-card`, `.zodal-badge`, `.zodal-view-secondary`, `.zodal-view-actions`, `.zodal-view-toolbar`.

`ViewConfig`, `groupItems` and `groupId` are re-exported from `@zodal/ui`; the item views take its `list` and `grid` kinds (a kanban config is a type error). `ViewOperationConfig.variant` is the library's closed set (`default`, `destructive`, `secondary`, `ghost`).

## Labelled rows with swipe actions

Rows that can be archived, saved or labelled, by a swipe, a menu or a key, and never deleted: a full swipe takes the side's label, a partial one shows the choices, and every action is also in the row's menu.

```ts
import { createLabelledRows } from '@zodal/ui-vanilla';

const rows = createLabelledRows({ save: (id, labels) => store.setLabels(id, labels), onChange: () => { rows.closeAll(); redraw(); } });
list.append(rows.wrapRow(item.id, renderRow(item), { title: item.title }));
header.append(rows.filter(ids)); // Inbox · Archive · Saved · All, with counts
```

The default scheme is Archive (Done, Stale, Filed, Noise) and Saved (Pinned, Follow up); pass your own families with `scheme`. With no bundler, load `dist/labelled-rows.iife.js` (about 39 KB, no Zod), which defines `ZodalLabelledRows`. `apply`, `remove` and `toggle` take one id or several (one change, one undo). The options, the keys, the styling properties and the accessibility contract: [docs/labelled-rows.md](docs/labelled-rows.md).

## Feedback on every press (on by default)

Every pressable these renderers draw (operation buttons, collection and selection operations, an item with `onOpen`) acknowledges a press on itself at once and shows that work is going on:

- `data-pressed` on `pointerdown` (CSS `:active` alone does not fire on iOS Safari);
- `data-pending`, `aria-busy="true"` and `aria-disabled="true"` while the callback's promise runs, with repeat presses ignored (the double-tap guard);
- `data-indicator` (a small spinner) once the wait passes 400 ms, kept at least 500 ms so it never flickers;
- `data-status="success" | "error"` when it settles. A zodal command result `{ ok: false }` counts as an error.

To get the pending state, **return the work's promise** from `onOperation`, `onCollectionOperation` and `onOpen`. The view stays pending across rebuilds as long as you pass the same `ViewConfig` object (and a `shareScope` object per pane, if two panes draw the same config). Callbacks may return anything; a promise gets the pending state.

The default look is `FEEDBACK_CSS`: zero-specificity rules, so any rule of yours wins. It includes a reduced-motion variant and `touch-action: manipulation`, and is added to the document once, on first use. To style the attributes entirely yourself, put an empty `<style data-zodal-feedback></style>` in the page.

For your own elements, call `wirePress(element, action, { enterKey?, stopPropagation?, share? })`, or use `createActionFeedback` (the headless machine), `FEEDBACK_MS` (the 100 / 400 / 1000 / 10000 ms limits) and `feedbackFor(expectedMs)`. Why it is the default: i2mint/zodal `docs/adr/0001-feedback-principle.md`.

## Copyable values (`copyable`)

A field with `.meta({ copyable: true })` gets a copy button: beside the value in a table cell, and as a read-only field with the button in a form when it is not editable. For hand-drawn UIs:

```ts
import { copyButton, copyField } from '@zodal/ui-vanilla';
row.append(copyButton(() => link.href, { name: 'Copy link' }));       // icon-only, beside a value on screen
panel.append(copyField(apiUrl, { name: 'API URL', copyName: 'Copy API URL' }));
```

It copies inside the tap (the clipboard API, else `execCommand`; iOS refuses a write that waited), answers on itself (pressed at once, a check and "Copied", announced to screen readers, a short buzz where available), and when every copy path fails it selects the value so the device's own Copy finishes it, saying "Selected". 44px targets under `(pointer: coarse)`.

### Loading, shared operation status, and hand order

```ts
renderCollectionView({
  items, config,
  loadStatus: state.loadStatus,           // @zodal/ui CollectionState: first-load → skeleton rows; refreshing → items kept, dimmed, aria-busy
  loadElapsedMs: Date.now() - startedAt,  // under 400 ms nothing is shown, so a fast load does not flash
  operationStatus: status,                // createOperationStatus(): a run from the palette shows pending on its button, and the button waits
  reorder: { active: reordering, onMove: (id, dir) => setItems(dir === 'up' ? moveUp(items, id) : moveDown(items, id)), moved },
});
```

Reorder is an explicit mode: 44 px Up/Down buttons on each row, disabled (never hidden) at the ends; after the host re-renders with `moved: { id, direction }`, focus follows the moved item and the move is announced ("Moved A to position 2 of 3"). The order operations are `moveUp`/`moveDown`/`removeItem`… in `@zodal/core`.

## Collection forms

Resolve each `toFormConfig` field through `formFieldAffordance`, so a closed choice (an enum, a literal, a union of literals) reaches the select renderer, which writes the option's `raw` value back (numbers stay numbers):

```ts
const render = registry.resolve(formFieldAffordance(collection.fieldAffordances[config.name], config), { mode: 'form' });
```

## Field input history

A text or textarea field whose config has `history` (from the `history` affordance: `fields: { lyrics: { history: true } }`) shows a history button when the render context carries a store, `{ mode: 'form', history }`, passed to the renderer as `context`. The store is `createFieldHistory()` from `@zodal/store`, or anything of the `FieldHistoryStore` shape:

```ts
import { createFieldHistory } from '@zodal/store';
import { createLocalStorageProvider } from '@zodal/store-localstorage';

const history = createFieldHistory({
  provider: createLocalStorageProvider({ storageKey: 'my-app.field-history' }),
});
const ctx = { mode: 'form', history };
const render = registry.resolve(formFieldAffordance(fa, config), ctx);
if (render) form.append(render({ field: { value, onChange }, config, context: ctx }));
```

- The button (lucide's `rotate-ccw-clock`, inline) is hidden while the history is empty, and named "<label> history".
- It opens a native `popover` listing past values: the first line, "+N lines" and a relative time per row, pinned first, a filter above 7 entries, a full-value preview, pin and remove per row (Shift+Delete removes the active row), and "Clear history" with Undo.
- Picking an entry records the current value first (so a pick never loses typing), writes the picked value into the field and calls `field.onChange`, closes the list and returns focus to the field. Alt+ArrowDown on the field opens the list.
- Controls are at least 44 px under a coarse pointer (`minTarget` to change it); on a narrow screen the list is a bottom sheet.
- "Clear history" clears at once; Undo stays offered for 10 seconds, even if the list is closed and reopened. A store failure (a pick, a pin, a clear) is shown in the list, and a refused pick leaves the field as it was.
- The list re-reads on the store's optional `subscribe`, so a `recordUse` on submit shows up at once. Once the button has been in the document and leaves it (a vanilla host re-rendering its form), it stops following the store and removes its listeners. A host that rebuilds its form can do that at once with `destroyFieldHistory(oldForm)`.
- A secret never gets history: a field with `secret`, a `password` input, or a secret-looking name (`apiKey`, `db_password`, `access_token`...) draws no button, whatever its config says.
- After a pick, focus goes to the field before `field.onChange` runs; if the host re-renders on change, focus moves to the new field with the same `id`.

The default look is `HISTORY_CSS` (zero-specificity `.zodal-history-*` rules, added once; an empty `<style data-zodal-history></style>` opts out).

For your own fields: `attachFieldHistory({ history, config, label, field, onChange })` returns `{ element, state, open, close, destroy }` (or `null` without a store or config): put `element` beside the field. `createFieldHistoryState(history, scope, { max })` is the headless part (entries kept current, record/remove/pin/clear/restore, `onChange`). Record what was used with `recordUse(fields, values, { history })` and start over with `startNewItem(...)`, both from `@zodal/ui`. The types (`FieldHistoryStore`, `HistoryEntry`) are `@zodal/ui`'s, re-exported here. Design: [field-input-history.md](https://github.com/i2mint/zodal/blob/main/docs/research/field-input-history.md).

The icon's path data is lucide's `rotate-ccw-clock` (ISC License, Copyright (c) Lucide Icons and Contributors); its notice is kept in `src/field-history.ts` and in the built bundle.

## Options forms (settings, provider options)

`@zodal/ui`'s `toOptionsFormConfig(schema)` describes a settings-like object as form fields, with three widget types beyond a record form's: `'fieldset'` (a nested object, drawn as a `<fieldset>` of its fields), `'password'` (a secret: masked, never prefilled from a stored value) and `'code'` (a function, a client or a structured secret: a "Supplied in code" note, never an input). Resolve each field through `optionsFieldAffordance`:

```ts
import { createVanillaRegistry, optionsFieldAffordance } from '@zodal/ui-vanilla';

const registry = createVanillaRegistry();
for (const f of fields) {
  const render = registry.resolve(optionsFieldAffordance(f), { mode: 'form' });
  if (render) form.append(render({ config: f, field: { value: options[f.name], onChange: (v) => (options[f.name] = v) } }));
}
```

A fieldset draws its children through the `registry` you pass in its props (so your overrides apply inside it), else through `renderField`, else through this package's default registry. A disabled fieldset disables every child, and a secret child that is typed and then emptied keeps the stored secret.

The `OptionsFormField` type is `@zodal/ui`'s, re-exported here. Classes: `.zodal-fieldset`, `.zodal-code-note`.

## Operation icons, overflow menu and theme tokens

Operations are drawn as their labels. Pass `icons: (name) => node | undefined` to a view renderer to draw an operation's declared `icon` as an icon button named by its label (`aria-label`, and a `title` tooltip); a `destructive` operation keeps its visible label next to the icon, so it is never an icon alone. An operation with `placement: 'menu'` goes into a `<details class="zodal-more">` overflow menu.

The new rules read the shadcn/ui token names, with fallbacks: `--background`, `--foreground`, `--border`, `--radius`. Set them once and a shadcn or tweakcn theme applies.

## Styling

All elements use `.zodal-*` CSS class names. Style them however you want:

```css
.zodal-cell { font-family: inherit; }
.zodal-field { margin-bottom: 1rem; }
.zodal-label { display: block; font-weight: 600; margin-bottom: 0.25rem; }
.zodal-input { padding: 0.5rem; border: 1px solid #ccc; border-radius: 4px; }
.zodal-badge { padding: 2px 8px; border-radius: 9999px; font-size: 0.75rem; }
.zodal-help { font-size: 0.875rem; color: #666; margin-top: 0.25rem; }
.zodal-muted { color: #999; }
.zodal-filter { padding: 0.25rem; }
.zodal-filter-range { display: flex; gap: 4px; }
.zodal-chips { display: inline-flex; flex-wrap: wrap; gap: 4px; list-style: none; margin: 0; padding: 0; }
.zodal-chip { padding: 0 8px; border-radius: 9999px; background: #eef; font-size: 0.8rem; }
.zodal-chip-toggle[aria-pressed="true"] { background: #336; color: white; }
.zodal-tags { display: flex; flex-wrap: wrap; gap: 4px; border: 1px solid #ccc; border-radius: 4px; padding: 4px; }
.zodal-tags-input { border: 0; flex: 1; min-width: 8ch; outline: none; }
.zodal-popup { border: 1px solid #ccc; border-radius: 4px; }
.zodal-option[aria-selected="true"] { background: #eef; }
.zodal-tags-combobox[data-loading] .zodal-listbox-status { opacity: 0.7; }
```

## Browser Usage (import maps)

```html
<script type="importmap">
{ "imports": {
  "zod": "https://esm.sh/zod@4",
  "@zodal/core": "https://esm.sh/@zodal/core@0.2",
  "@zodal/ui": "https://esm.sh/@zodal/ui@0.2",
  "@zodal/ui-vanilla": "https://esm.sh/@zodal/ui-vanilla@0.5"
}}
</script>
<script type="module">
  import { createVanillaRegistry } from '@zodal/ui-vanilla';
  const registry = createVanillaRegistry();
  // ...
</script>
```

## Customization

Override any renderer by registering a higher-priority entry:

```typescript
import { createRendererRegistry, PRIORITY } from '@zodal/ui';
import { cellRenderers, formRenderers, filterRenderers } from '@zodal/ui-vanilla';

const registry = createRendererRegistry();
for (const entry of [...cellRenderers, ...formRenderers, ...filterRenderers]) {
  registry.register(entry);
}

// Add a custom renderer at higher priority
registry.register({
  tester: (field, ctx) =>
    ctx.mode === 'cell' && field.zodType === 'string' ? PRIORITY.APP : -1,
  renderer: (props) => {
    const el = document.createElement('strong');
    el.textContent = String(props.value);
    return el;
  },
  name: 'BoldTextCell',
});
```

## Selective Import

Use individual renderer arrays to pick only what you need:

```typescript
import { cellRenderers } from '@zodal/ui-vanilla';
import { createRendererRegistry } from '@zodal/ui';

const registry = createRendererRegistry();
for (const entry of cellRenderers) {
  registry.register(entry);
}
```

## Development

```bash
pnpm install
pnpm build       # Build with tsup
pnpm test        # Run tests
pnpm test:browser # Labelled rows in a real Chromium (once: pnpm exec playwright-core install chromium-headless-shell)
pnpm typecheck   # TypeScript check
```

## Media cells

A content field whose `ContentRef` has an `audio/*` or `video/*` MIME type and a `url` is drawn as an inline player (`preload="none"`, one playing at a time); images are thumbnails, anything else a download link. For a richer player, register a cell renderer above `PRIORITY.LIBRARY`.

## License

MIT


