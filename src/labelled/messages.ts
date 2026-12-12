/** The words labelled rows show and announce. Pass any subset to override (another language, another tone). */
export interface LabelledMessages {
  /** The row menu button's name; `{title}` is the row's title. */
  actionsFor: string;
  /** The row menu's close button. */
  close: string;
  /** The section of the host's own actions in the row menu. */
  actions: string;
  /** The section of free labels in the row menu. */
  labels: string;
  /** The row that opens the "new label" field, and the field's own name. */
  newLabel: string;
  /** The name of the choice beside it: the free labels, or a family that takes its own. */
  labelGroup: string;
  /** The button beside the "new label" field. */
  add: string;
  /** The filter chips' group name. */
  show: string;
  /** Why typed text cannot be a label. */
  labelEmpty: string;
  labelTooLong: string;
  labelReserved: string;
  labelNotAllowed: string;
  /** Announced when a change could not be saved and was taken back. */
  saveFailed: string;
  /** Announced after undo. */
  undone: string;
  /** Announced when there is nothing to undo. */
  nothingToUndo: string;
  /** Announced after a label with no family was taken off; `{name}` is the label's name. */
  removed: string;
  /** One change to several items; `{count}` and `{text}` (what one of them would have said). */
  many: string;
  /** The swipe button that opens the row's menu. */
  more: string;
  /** The swipe button that takes a family off, when the family names no word of its own. */
  remove: string;
}

export const DEFAULT_LABELLED_MESSAGES: LabelledMessages = Object.freeze({
  actionsFor: 'Actions for {title}',
  close: 'Close',
  actions: 'Actions',
  labels: 'Labels',
  newLabel: 'New label',
  labelGroup: 'Group',
  add: 'Add',
  show: 'Show',
  labelEmpty: 'Type a name first.',
  labelTooLong: 'That name is too long.',
  labelReserved: 'That name is already used.',
  labelNotAllowed: 'New labels are not allowed here.',
  saveFailed: 'Could not save. The change was taken back.',
  undone: 'Undone',
  nothingToUndo: 'Nothing to undo',
  removed: '{name} removed',
  many: '{count} items: {text}',
  more: 'More',
  remove: 'Remove',
});

/** Fill `{name}` slots in a message. */
export function fillMessage(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}
