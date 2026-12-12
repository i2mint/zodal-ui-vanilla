<!-- glance: off: a reference page for a component's API; read in parts, not at a glance -->
# Labelled rows with swipe actions

Rows of a list that can be archived, saved or given a label of the user's own, by a swipe, a menu or a key, and never deleted. The logic is `@zodal/ui/logic` (label families, the swipe state machine: no DOM, no Zod); this package draws it.

```ts
import { createLabelledRows } from '@zodal/ui-vanilla';

const rows = createLabelledRows({
  labels: { a: ['saved/pinned'] },                 // what each item holds to start with
  save: (id, labels) => store.setLabels(id, labels), // a rejected promise takes the change back
  onChange: () => redraw(),
  offerUndo: ({ message, undo }) => UndoToast.offerUndo({ message, undo }),
});

for (const item of items) {
  if (!rows.isVisible(item.id)) continue;           // the view showing: main, a family, a label, all
  list.append(rows.wrapRow(item.id, renderRow(item), { title: item.title }));
}
toolbar.append(rows.filter(items.map((i) => i.id)));  // view chips with counts
rows.bindKeys(list, (target) => target.closest('[data-labelled-id]')?.getAttribute('data-labelled-id') ?? null);
```

With no bundler, load `dist/labelled-rows.iife.js` (about 32 KB, no Zod; `@zodal/ui-vanilla/labelled-rows.iife.js`) with a script tag. It defines `ZodalLabelledRows` with the same functions and `ZodalLabelledRows.logic`, the whole of `@zodal/ui/logic`.

## The model in one paragraph

A label is a path: `archive/done` belongs to the family `archive` by its first segment, so an item stores a flat list of its most specific labels and the family is implied. A family has a side (`leading` or `trailing`, the side its swipe reveals), may hide its items from the main view, and may share a slot with others (archived or saved, not both). The default scheme, `TRIAGE_LABEL_SCHEME`, is Archive (Done, Stale, Filed, Noise), Saved (Pinned, Follow up) and the mark Copied, which an app sets itself. Pass your own with `scheme`.

## What a row does

| Gesture or control | Result |
|---|---|
| Full swipe (past 75% of the row), released | The side's family label: Archive or Save. Arms on the way, acts on release; coming back cancels. Speed alone never commits. |
| Partial swipe, released past half the buttons' width | The buttons stay: More, one specific label, the family label. A tap takes one; a tap elsewhere, Escape or a scroll closes. |
| The row's menu button (always shown, 44 px) | A menu with the host's own actions, every family's labels, the free labels, one "New label…" row that becomes a field (with the group it goes to) when pressed, and last, after a divider, the host's actions placed at the end. A sheet from the bottom on a phone; from 640 px a panel under the button, so the row acted on stays in sight. |
| Keys, from a focused row inside the list | `e` the trailing family, `s` the leading one, `l` the menu, `z` undo. Never with a modifier, never from a field. |

The swipe is a shortcut and never the only way (WCAG 2.5.1, 2.5.7): the menu reaches everything, and the revealed buttons are `inert` until the row is open. Touch and pen swipe; a mouse does only with `mouse: true`. A swipe may start on the menu button, which is where a thumb lands. One row is open at a time per document.

## `createLabelledRows(options)`

| Option | Default | |
|---|---|---|
| `scheme` | `TRIAGE_LABEL_SCHEME` | The families, their names and sides |
| `labels` | `{}` | Item id to its labels |
| `save(id, labels, change)` | none | Store the labels. A rejected promise reverts and announces |
| `offerUndo({ message, undo })` | none | Show an undo toast (wire `undo-toast`). The undo key works without it |
| `onChange(changed)` | none | After every change: `{ id, change, via, message }`. Redraw here |
| `rowActions(id)`, `onRowAction(id, action)` | none | The host's own menu actions (copy, open, delete for good). `keepOpen` leaves the menu open for an action that shows its result in place; `placement: 'end'` puts one last, alone after a divider (where a delete belongs) |
| `icons(name)` | words and `…` | Return a node for an icon name (`archive`, `archive-restore`, `bookmark`, `bookmark-minus`, `ellipsis`, `plus`, `x`, `check`, and each label's `icon`) |
| `messages` | English | Every sentence the component says |
| `settings`, `mouse`, `quick`, `keys` | see types | The gesture's numbers, mouse swiping, how many specific labels sit beside the family button, the keys (`null` turns one off) |
| `view`, `viewNames`, `onViewChange`, `announce` | `main` | The filter's view and names; where announcements go (default: one polite live region) |

`wrapRow(id, content, { title, subtitle })`: the title names the menu button ("Actions for …") and heads the menu, so make it what the item says, not where it comes from; two rows from one source then never share a name. The source goes in `subtitle`.

A chip, a toast and a status line use the same words for a label (`labelStatusText`): "Archived", "Archived · Done", "Copied".

It returns `labelsOf`, `setLabels` (silent: fresh data arrived), `apply`, `remove`, `toggle`, `undo`, `view`/`setView`/`isVisible`, `counts`, `views`, `inUse`, `wrapRow`, `moreButton`, `openMenu`, `chips`, `filter`, `bindKeys` and `closeAll` (call before redrawing the list).

The parts are exported too, for a host that composes them itself: `createSwipeRow` (any actions on either side), `openLabelSheet`, `installLabelledStyles`, `LABELLED_CSS`.

## Styling

The stylesheet is added to the page on first use, unless a `<style data-zodal-labelled>` is already there. Every class is inside `:where`, so any class rule of yours wins; the buttons keep their element name outside it, so a reset such as `button { color: inherit }` does not blank them. Theme with custom properties:

| Property | What |
|---|---|
| `--zodal-row-bg`, `--zodal-row-radius` | The row's surface (it must be opaque: the buttons sit under it) |
| `--zodal-swipe-fg`, `--zodal-swipe-leading`, `--zodal-swipe-leading-soft`, `--zodal-swipe-trailing`, `--zodal-swipe-trailing-soft`, `--zodal-swipe-more-bg` | The revealed buttons: text, each side's family button and its other buttons |
| `--zodal-focus`, `--zodal-chip-font`, `--zodal-swipe-action-font`, `--zodal-swipe-action-width` | Focus ring, sizes |
| `--background`, `--foreground`, `--muted`, `--muted-foreground`, `--border`, `--radius`, `--popover`, `--destructive` | The usual tokens, read by the sheet and the chips |

## Licence

MIT. The one-file bundle also contains the label and swipe logic of `@zodal/ui` (Apache-2.0); see `NOTICE`.
