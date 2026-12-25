import type { BookFormValues, FieldName } from './validate';

export type Merged = {
  values: BookFormValues;
  /** Fields changed on both sides, with the latest saved value. The typed value stays in `values`. */
  conflicts: Partial<Record<FieldName, string>>;
};

/**
 * Brings a newer version of the book into the form. A field the user has not
 * changed takes the latest value, so saving does not undo another person's
 * change. A field the user has changed keeps the typed text.
 */
export const mergeLatest = (baseline: BookFormValues, typed: BookFormValues, latest: BookFormValues): Merged => {
  const values = { ...latest };
  const conflicts: Merged['conflicts'] = {};
  for (const field of Object.keys(latest) as FieldName[]) {
    const mine = typed[field].trim();
    const base = baseline[field].trim();
    const theirs = latest[field].trim();
    if (mine === base) {
      continue;
    }
    values[field] = typed[field];
    if (theirs !== base && theirs !== mine) {
      conflicts[field] = latest[field];
    }
  }
  return { values, conflicts };
};
