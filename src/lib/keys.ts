/**
 * Idempotency keys for writes. A resend of the same request (same operation,
 * same arguments) reuses the key; a changed request gets a new key.
 */
export class IdempotencyKeys {
  private signature: string | null = null;
  private key: string | null = null;

  /** Returns the key for this request, creating one when the request has changed. */
  keyFor(request: unknown): string {
    const signature = JSON.stringify(request);
    if (this.key === null || this.signature !== signature) {
      this.signature = signature;
      this.key = crypto.randomUUID();
    }
    return this.key;
  }

  /** Forgets the key after the write is known to be done. */
  clear(): void {
    this.signature = null;
    this.key = null;
  }

  /** A new key for the same request (used when the server says the key cannot be used). */
  renew(request: unknown): string {
    this.signature = JSON.stringify(request);
    this.key = crypto.randomUUID();
    return this.key;
  }
}
