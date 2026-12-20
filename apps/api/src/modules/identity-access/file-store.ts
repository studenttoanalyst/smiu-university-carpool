import { randomUUID } from "node:crypto";

export const CARD_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CARD_IMAGE_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
] as const;

export interface StoredFile {
  bytes: Buffer;
  contentType: string;
}

/**
 * Private file storage adapter for student-card images (ADR-11).
 * Files are saved under random names outside any publicly served path.
 */
export interface FileStore {
  save(input: { bytes: Buffer; contentType: string }): Promise<string>;
  read(path: string): Promise<StoredFile | null>;
  delete(path: string): Promise<void>;
}

function extensionFor(contentType: string): string {
  return contentType === "image/png" ? "png" : "jpg";
}

export function validateCardImage(input: {
  bytes: Buffer;
  contentType: string;
}): void {
  if (!(CARD_IMAGE_CONTENT_TYPES as ReadonlyArray<string>).includes(input.contentType)) {
    throw new Error("UNSUPPORTED_CARD_TYPE");
  }
  if (input.bytes.length <= 0) {
    throw new Error("EMPTY_CARD_IMAGE");
  }
  if (input.bytes.length > CARD_IMAGE_MAX_BYTES) {
    throw new Error("CARD_IMAGE_TOO_LARGE");
  }
}

export class InMemoryFileStore implements FileStore {
  private readonly files = new Map<string, StoredFile>();

  async save(input: { bytes: Buffer; contentType: string }): Promise<string> {
    const path = `cards/${randomUUID()}.${extensionFor(input.contentType)}`;
    this.files.set(path, {
      bytes: Buffer.from(input.bytes),
      contentType: input.contentType,
    });
    return path;
  }

  async read(path: string): Promise<StoredFile | null> {
    const row = this.files.get(path);
    if (!row) return null;
    return { bytes: Buffer.from(row.bytes), contentType: row.contentType };
  }

  async delete(path: string): Promise<void> {
    this.files.delete(path);
  }

  has(path: string): boolean {
    return this.files.has(path);
  }
}
