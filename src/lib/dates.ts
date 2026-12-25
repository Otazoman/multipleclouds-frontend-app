/** Calendar date in the YYYY-MM-DD form used by the API. */
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a date that exists (2027-02-30 is refused). */
export const isRealDate = (text: string): boolean => {
  const match = DATE_PATTERN.exec(text);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

/** Today in the browser's local time zone, as YYYY-MM-DD. */
export const localToday = (now: Date = new Date()): string => {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** A lent-out book whose return date is before today. Same-day is not overdue. */
export const isOverdue = (book: { borrowerName: string | null; dueOn: string | null }, today: string): boolean =>
  book.borrowerName !== null && book.dueOn !== null && book.dueOn < today;
