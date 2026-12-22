/**
 * Filter widget renderers.
 * Plain DOM elements with native event listeners.
 */

import { PRIORITY, optionRaw } from '@zodal/ui';
import type { RendererEntry } from '@zodal/ui';
import { el } from '../dom.js';
import { fromDateInputValue, toDateInputValue } from './form-renderers.js';
import type { FilterFieldProps } from '../types.js';
import { chipFilter, chipFilterAll } from './tag-renderers.js';

function textFilter({ field, config }: FilterFieldProps): HTMLElement {
  return el('input', {
    type: 'text',
    value: String(field.value ?? ''),
    placeholder: `Filter ${config.label}...`,
    class: 'zodal-filter zodal-filter-text',
    onInput: (e: Event) => field.onChange((e.target as HTMLInputElement).value),
  });
}

/**
 * Writes the option's own value back (a number for a numeric choice), and shows the option that
 * holds the value. "All" is no filter: it writes `undefined`, also when an option's value is `''`.
 * An active filter no option holds (several values, an expression, a stale value) shows blank,
 * never as "All", so "All" can still be picked to clear it.
 */
function selectFilter({ field, config }: FilterFieldProps): HTMLElement {
  const options = config.options ?? [];
  const select = el('select', {
    class: 'zodal-filter zodal-filter-select',
    onChange: (e: Event) => {
      const option = options[(e.target as HTMLSelectElement).selectedIndex - 1];
      field.onChange(option && optionRaw(option));
    },
  },
    el('option', { value: '' }, `All ${config.label}`),
    ...options.map(opt =>
      el('option', { value: opt.value }, opt.label)
    ),
  ) as HTMLSelectElement;
  // A one-value list (a saved multi-select filter) shows as that value, an empty one as no filter.
  const value: unknown = Array.isArray(field.value) && field.value.length <= 1 ? field.value[0] : field.value;
  let held = options.findIndex(opt => optionRaw(opt) === value);
  // A filter saved as the option's string ('1' for 1) still shows its option.
  if (held < 0 && ['string', 'number', 'bigint', 'boolean'].includes(typeof value)) held = options.findIndex(opt => opt.value === String(value));
  const none = value === undefined || value === null || value === '';
  if (held < 0 && !none) {
    // A blank option rather than no selection: with none, iOS may fire no `change` when "All" is picked.
    select.append(el('option', { value: '', disabled: true, hidden: true }));
    held = options.length;
  }
  select.selectedIndex = held + 1;
  return select;
}

function rangeFilter({ field, config }: FilterFieldProps): HTMLElement {
  const [min, max] = Array.isArray(field.value) ? field.value : [undefined, undefined];
  if (config.zodType === 'date') return dateRangeFilter({ field, config });
  return el('div', { style: { display: 'flex', gap: '4px' }, class: 'zodal-filter zodal-filter-range' },
    el('input', {
      type: 'number',
      value: min ?? '',
      placeholder: 'Min',
      min: config.bounds?.min,
      max: config.bounds?.max,
      class: 'zodal-input',
      onInput: (e: Event) => {
        const v = (e.target as HTMLInputElement).value;
        field.onChange([v ? Number(v) : undefined, max]);
      },
    }),
    el('input', {
      type: 'number',
      value: max ?? '',
      placeholder: 'Max',
      min: config.bounds?.min,
      max: config.bounds?.max,
      class: 'zodal-input',
      onInput: (e: Event) => {
        const v = (e.target as HTMLInputElement).value;
        field.onChange([min, v ? Number(v) : undefined]);
      },
    }),
  );
}

/** A date range: two date inputs, written back as Dates (UTC midnight), never numbers (i2mint/zodal#105). */
function dateRangeFilter({ field, config }: FilterFieldProps): HTMLElement {
  const value: [unknown, unknown] = Array.isArray(field.value) ? [field.value[0], field.value[1]] : [undefined, undefined];
  const b = config.bounds as { min?: unknown; max?: unknown } | undefined;
  const input = (i: 0 | 1, label: string) =>
    el('input', {
      type: 'date',
      'aria-label': `${config.label} ${label}`,
      value: toDateInputValue(value[i]),
      min: toDateInputValue(b?.min) || undefined,
      max: toDateInputValue(b?.max) || undefined,
      class: 'zodal-input',
      onInput: (e: Event) => {
        value[i] = fromDateInputValue((e.target as HTMLInputElement).value);
        field.onChange([value[0], value[1]]);
      },
    });
  return el('div', { style: { display: 'flex', gap: '4px' }, class: 'zodal-filter zodal-filter-range' }, input(0, 'from'), input(1, 'to'));
}

function booleanFilter({ field, config }: FilterFieldProps): HTMLElement {
  const select = el('select', {
    class: 'zodal-filter zodal-filter-boolean',
    onChange: (e: Event) => {
      const v = (e.target as HTMLSelectElement).value;
      field.onChange(v === 'true' ? true : v === 'false' ? false : undefined);
    },
  },
    el('option', { value: '' }, 'All'),
    el('option', { value: 'true' }, 'Yes'),
    el('option', { value: 'false' }, 'No'),
  );
  // Set initial value
  (select as HTMLSelectElement).value = field.value === true ? 'true' : field.value === false ? 'false' : '';
  return select;
}

/** Scalar types a text filter can match against; anything else (object, set, array) gets no filter. */
const TEXT_FILTERABLE_TYPES = ['string', 'number', 'int', 'float', 'bigint', 'enum', 'literal', 'date'];

export type FilterRenderer = (props: FilterFieldProps) => HTMLElement;

export const filterRenderers: RendererEntry<FilterRenderer>[] = [
  {
    tester: (field, ctx) => ctx.mode === 'filter' && TEXT_FILTERABLE_TYPES.includes(field.zodType) ? PRIORITY.FALLBACK : -1,
    renderer: textFilter,
    name: 'TextFilter (fallback)',
  },
  {
    tester: (field, ctx) => ctx.mode === 'filter' && (field as any).filterable === 'search' ? PRIORITY.DEFAULT : -1,
    renderer: textFilter,
    name: 'TextFilter',
  },
  {
    tester: (field, ctx) => ctx.mode === 'filter' && (field as any).filterable === 'select' ? PRIORITY.DEFAULT : -1,
    renderer: selectFilter,
    name: 'SelectFilter',
  },
  {
    tester: (field, ctx) => ctx.mode === 'filter' && (field as any).filterable === 'multiSelect' ? PRIORITY.DEFAULT : -1,
    renderer: selectFilter,
    name: 'MultiSelectFilter',
  },
  {
    tester: (field, ctx) => ctx.mode === 'filter' && (field as any).filterable === 'range' ? PRIORITY.DEFAULT : -1,
    renderer: rangeFilter,
    name: 'RangeFilter',
  },
  {
    tester: (field, ctx) => ctx.mode === 'filter' && field.zodType === 'boolean' ? PRIORITY.DEFAULT : -1,
    renderer: booleanFilter,
    name: 'BooleanFilter',
  },
  {
    // `contains` on an array is element membership; on a string it is a substring
    // match, which stays with the text filter.
    tester: (field, ctx) =>
      ctx.mode === 'filter' && (field as any).filterable === 'contains' && field.zodType === 'array' ? PRIORITY.DEFAULT : -1,
    renderer: chipFilter,
    name: 'ChipFilter',
  },
  {
    // `containsAll` on an array: the same chips, combined with AND.
    tester: (field, ctx) =>
      ctx.mode === 'filter' && (field as any).filterable === 'containsAll' && field.zodType === 'array' ? PRIORITY.DEFAULT : -1,
    renderer: chipFilterAll,
    name: 'ChipFilterAll',
  },
];
