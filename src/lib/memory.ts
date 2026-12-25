import type { Book } from '../api/shapes';

/**
 * Books the page has seen in this session. The read side is another database
 * that can lag behind the primary, so an answer never replaces a newer version
 * that is already known. `null` marks a deleted book.
 */
export class BookMemory {
  private readonly books = new Map<string, Book | null>();

  /** Stores the book unless a newer version is known; returns the newest one. */
  remember(book: Book): Book {
    const known = this.books.get(book.id);
    if (known !== undefined && known !== null && known.version > book.version) {
      return known;
    }
    if (known === null) {
      return book;
    }
    this.books.set(book.id, book);
    return book;
  }

  forget(id: string): void {
    this.books.set(id, null);
  }

  /** undefined: not known; null: deleted in this session; otherwise the newest known book. */
  get(id: string): Book | null | undefined {
    return this.books.get(id);
  }

  /** The book to show for a value read from the API: the known newer version, or nothing if deleted. */
  newest(book: Book): Book | null {
    const known = this.books.get(book.id);
    if (known === null) {
      return null;
    }
    if (known !== undefined && known.version > book.version) {
      return known;
    }
    return book;
  }
}
