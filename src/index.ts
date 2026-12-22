/**
 * @zodal/ui-vanilla: zodal renderers as plain DOM element factories.
 *
 * `createVanillaRegistry()` holds every renderer; the arrays (`cellRenderers`,
 * `formRenderers`, `filterRenderers`, content renderers) are exported for
 * selective use, and the tag widgets' factories for custom settings.
 */

export { createVanillaRegistry } from './registry.js';
export type { VanillaRenderer } from './registry.js';
export { cellRenderers } from './renderers/cell-renderers.js';
export { formRenderers } from './renderers/form-renderers.js';
export { filterRenderers } from './renderers/filter-renderers.js';
export { optionsFormRenderers } from './renderers/options-form-renderers.js';
export type { OptionsFieldProps } from './renderers/options-form-renderers.js';
export { formFieldAffordance } from '@zodal/ui';
export { optionsFieldAffordance } from './options-form-types.js';
export type { OptionsFormField } from './options-form-types.js';
export { contentCellRenderers, contentFormRenderers } from './renderers/content-renderers.js';
export { renderCollectionView, renderListItem, renderGridCard, itemId, loadFeedbackOf, VIEW_LOAD_CSS } from './renderers/view-renderers.js';
export type { ItemViewProps, CollectionViewProps, ValueRenderer, ViewLoadStatus, ReorderOptions } from './renderers/view-renderers.js';
export { groupItems, groupId } from '@zodal/ui';
export type { ItemGroup, GroupItemsOptions, ViewConfig, ViewFieldConfig, ViewGroupConfig, ViewOperationConfig } from '@zodal/ui';
export { wirePress, installFeedbackStyles, FEEDBACK_CSS } from './press.js';
export type { PressOptions } from './press.js';
export { FEEDBACK_MS, feedbackFor, createActionFeedback, isCommandFailure, createOperationStatus, operationKey } from './action-feedback.js';
export type { OperationStatusSource } from './action-feedback.js';
export type { FeedbackLevel, ActionStatus, ActionFeedbackState, ActionFeedbackOptions, ActionFeedback, FeedbackClock } from './action-feedback.js';

// The copy control (the `copyable` affordance)
export { copyButton, copyField, copyText, installCopyStyles, COPY_CSS, COPIED_MS } from './copy.js';
export type { CopyButtonOptions, CopyFieldOptions, CopyOutcome } from './copy.js';
export {
  attachFieldHistory,
  destroyFieldHistory,
  createFieldHistoryState,
  historyIcon,
  historyLine,
  relativeTime,
  installHistoryStyles,
  HISTORY_CSS,
  HISTORY_FILTER_THRESHOLD,
  HISTORY_UNDO_MS,
  HISTORY_TOUCH_TARGET_PX,
} from './field-history.js';
export type { FieldHistoryOptions, FieldHistoryHandle, FieldHistoryState } from './field-history.js';
export { fieldHistoryOf, DEFAULT_HISTORY_MAX } from './history-types.js';
export type { FieldHistoryStore, HistoryEntry, HistoryReason, ResolvedFieldHistory } from './history-types.js';
export {
  createTagInput,
  createChipFilter,
  createChipCell,
  tagInput,
  chipFilter,
  chipFilterAll,
  toContainsAllFilter,
  fromContainsAllFilter,
  DEFAULT_ALL_OF_CAPTION,
  chipCell,
} from './renderers/tag-renderers.js';
export type { ChipFilterMatch } from './renderers/tag-renderers.js';
export {
  DEFAULT_TAG_MESSAGES,
  DEFAULT_TAG_SETTINGS,
  resolveTagSettings,
  toContainsFilter,
  fromContainsFilter,
  createSuggestionController,
} from '@zodal/ui';
export type {
  TagMessages,
  TagSettings,
  TagValue,
  TagOption,
  SuggestionState,
  SuggestionController,
} from '@zodal/ui';
export type {
  CellProps,
  FormFieldProps,
  FilterFieldProps,
  FieldBinding,
  BoundFieldProps,
  FieldRenderContext,
} from './types.js';

// Labelled rows: swipe a row to archive or save it, the same from a visible menu and from keys
// (the label logic itself, its constants and the headless controller: import them from '@zodal/ui/logic')
export { createLabelledRows, announcePolitely, DEFAULT_LABELLED_KEYS } from './labelled/labelled-rows.js';
export type {
  LabelledRows,
  LabelledRowsOptions,
  LabelledChange,
  LabelledKeys,
  LabelVia,
  UndoOffer,
  WrapRowOptions,
  FilterOptions,
} from './labelled/labelled-rows.js';
export { createSwipeRow, closeOpenSwipeRow } from './labelled/swipe-row.js';
export type { SwipeRowAction, SwipeRowHandle, SwipeRowOptions, SwipeVia } from './labelled/swipe-row.js';
export { openLabelSheet } from './labelled/label-sheet.js';
export type { LabelSheetHandle, LabelSheetOptions, RowAction, RowActionHandle } from './labelled/label-sheet.js';
export { copyAction } from './labelled/copy-action.js';
export type { CopyActionOptions } from './labelled/copy-action.js';
export { LABELLED_CSS, SHEET_WIDE_PX, installLabelledStyles } from './labelled/styles.js';
export { DEFAULT_LABELLED_MESSAGES } from './labelled/messages.js';
export type { LabelledMessages } from './labelled/messages.js';
