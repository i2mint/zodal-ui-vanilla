/**
 * Resolving the renderer of an options-form field (`@zodal/ui`'s `toOptionsFormConfig`: a
 * provider's or a component's settings, not a record).
 */

import type { ResolvedFieldAffordance } from '@zodal/core';
import type { OptionsFormField } from '@zodal/ui';

export type { OptionsFormField };

/**
 * The field affordance to resolve an options-form field's renderer with:
 * `registry.resolve(optionsFieldAffordance(f), { mode: 'form' })`. Its `editWidget` is the
 * field's widget type, so `'fieldset'`, `'password'` and `'code'` reach their renderers; a
 * `secret` field is always a `'password'` and a `suppliedInCode` one always a `'code'`, whatever
 * its `type`, so neither can resolve to an input that shows or edits the value.
 */
export function optionsFieldAffordance(field: OptionsFormField): ResolvedFieldAffordance {
  return {
    zodType: field.zodType,
    editWidget: field.suppliedInCode ? 'code' : field.secret ? 'password' : field.type,
    title: field.label,
    editable: !field.disabled,
    hidden: field.hidden,
  } as ResolvedFieldAffordance;
}
