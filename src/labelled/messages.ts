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
  /** The placeholder of the "new label" field; `{family}` is the family's name. */
  newIn: string;
  /** The placeholder of the free "new label" field. */
  newLabel: string;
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
}

export const DEFAULT_LABELLED_MESSAGES: LabelledMessages = Object.freeze({
  actionsFor: 'Actions for {title}',
  close: 'Close',
  actions: 'Actions',
  labels: 'Labels',
  newIn: 'New {family} label',
  newLabel: 'New label',
  add: 'Add',
  show: 'Show',
  labelEmpty: 'Type a name first.',
  labelTooLong: 'That name is too long.',
  labelReserved: 'That name is already used.',
  labelNotAllowed: 'New labels are not allowed here.',
  saveFailed: 'Could not save. The change was taken back.',
  undone: 'Undone',
  nothingToUndo: 'Nothing to undo',
});

/** Fill `{name}` slots in a message. */
export function fillMessage(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}
