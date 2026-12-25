import { isRealDate } from './dates';

export type BookFormValues = {
  title: string;
  author: string;
  isbn: string;
  note: string;
  borrowerName: string;
  dueOn: string;
};

export type FieldName = keyof BookFormValues;
export type FieldErrors = Partial<Record<FieldName, string>>;

/** Limits from docs/books-app.md (section 3.1), counted in code points. */
export const LIMITS: Record<FieldName, number> = {
  title: 200,
  author: 200,
  isbn: 20,
  note: 1000,
  borrowerName: 100,
  dueOn: 10,
};

export const LABELS: Record<FieldName, string> = {
  title: '書名',
  author: '著者',
  isbn: 'ISBN',
  note: 'メモ',
  borrowerName: '借り手',
  dueOn: '返却日',
};

export const emptyValues = (): BookFormValues => ({
  title: '',
  author: '',
  isbn: '',
  note: '',
  borrowerName: '',
  dueOn: '',
});

export const codePointLength = (text: string): number => Array.from(text).length;

/** Trimmed text; an empty optional field is sent as null. */
export const optionalText = (text: string): string | null => {
  const trimmed = text.trim();
  return trimmed === '' ? null : trimmed;
};

/** Field errors for one form. Lending fields must be both filled or both empty. */
export const validateValues = (values: BookFormValues): FieldErrors => {
  const errors: FieldErrors = {};
  if (values.title.trim() === '') {
    errors.title = '書名を入力してください。';
  }
  for (const field of ['title', 'author', 'isbn', 'note', 'borrowerName'] as const) {
    if (codePointLength(values[field].trim()) > LIMITS[field]) {
      errors[field] = `${LABELS[field]}は${LIMITS[field]}文字以内で入力してください。`;
    }
  }
  const borrower = values.borrowerName.trim();
  const due = values.dueOn.trim();
  if (borrower === '' && due === '') {
    return errors;
  }
  if (borrower === '' || due === '') {
    const message = '借り手と返却日は両方入力するか、両方空にしてください。';
    if (borrower === '') {
      errors.borrowerName = message;
    }
    if (due === '') {
      errors.dueOn = message;
    }
    return errors;
  }
  if (!isRealDate(due)) {
    errors.dueOn = '返却日は存在する日付（YYYY-MM-DD）で入力してください。';
  }
  return errors;
};

export const hasErrors = (errors: FieldErrors): boolean => Object.values(errors).some((message) => message !== undefined);
