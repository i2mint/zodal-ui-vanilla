/**
 * Field input history: the types come from `@zodal/ui` and the cap from `@zodal/core`; what is
 * here is how a form field config's history settings are read. Design: i2mint/zodal
 * `docs/research/field-input-history.md`.
 */

import { DEFAULT_HISTORY_MAX } from '@zodal/core';
import type { ResolvedFieldHistory } from '@zodal/ui';

export type { FieldHistoryStore, HistoryEntry, HistoryReason, ResolvedFieldHistory } from '@zodal/ui';
export { DEFAULT_HISTORY_MAX };

/** The history settings a form field config carries, read structurally (absent: no history). */
export function fieldHistoryOf(config: object): ResolvedFieldHistory | undefined {
  const history = (config as { history?: unknown }).history;
  if (!history || typeof history !== 'object') return undefined;
  const { max, scope } = history as Partial<ResolvedFieldHistory>;
  return typeof scope === 'string' && scope !== '' ? { scope, max: typeof max === 'number' ? max : DEFAULT_HISTORY_MAX } : undefined;
}
