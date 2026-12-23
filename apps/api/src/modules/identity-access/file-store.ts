import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import sharp from "sharp";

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
  listAllPaths(): Promise<string[]>;
}

function extensionFor(contentType: string): string {
  return contentType === "image/png" ? "png" : "jpg";
}

function contentTypeForPath(path: string): string {
  return path.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
}

export function validateCardImage(input: {
  bytes: Buffer;
  contentType: string;
}): void {
  if (
    !(CARD_IMAGE_CONTENT_TYPES as ReadonlyArray<string>).includes(
      input.contentType,
    )
  ) {
    throw new Error("UNSUPPORTED_CARD_TYPE");
  }
  if (input.bytes.length <= 0) {
    throw new Error("EMPTY_CARD_IMAGE");
  }
  if (input.bytes.length > CARD_IMAGE_MAX_BYTES) {
    throw new Error("CARD_IMAGE_TOO_LARGE");
  }
}

/**
 * Re-encode student card image via sharp without .withMetadata(), stripping all
 * EXIF, GPS, and camera metadata before saving to private storage (ADR-11).
 */
export async function stripCardImageMetadata(input: {
  bytes: Buffer;
  contentType: string;
}): Promise<Buffer> {
  const pipeline = sharp(input.bytes, { failOn: "error" }).rotate();
  if (input.contentType === "image/png") {
    return pipeline.png({ compressionLevel: 9 }).toBuffer();
  }
  return pipeline.jpeg({ quality: 90 }).toBuffer();
}

export class DiskFileStore implements FileStore {
  private readonly rootDir: string;

  constructor(rootDir = process.env.PRIVATE_STORAGE_DIR ?? resolve(process.cwd(), ".private-storage")) {
    this.rootDir = resolve(rootDir);
  }

  private resolveSafePath(relativePath: string): string {
    const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
    const target = resolve(this.rootDir, normalized);
    if (
      target !== this.rootDir &&
      !target.startsWith(`${this.rootDir}${sep}`)
    ) {
      throw new Error("INVALID_STORAGE_PATH");
    }
    return target;
  }

  async save(input: { bytes: Buffer; contentType: string }): Promise<string> {
    validateCardImage(input);
    const cleaned = await stripCardImageMetadata(input);
    const relPath = `cards/${randomUUID()}.${extensionFor(input.contentType)}`;
    const fullPath = this.resolveSafePath(relPath);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, cleaned);
    return relPath;
  }

  async read(path: string): Promise<StoredFile | null> {
    try {
      const fullPath = this.resolveSafePath(path);
      const bytes = await readFile(fullPath);
      return { bytes, contentType: contentTypeForPath(path) };
    } catch {
      return null;
    }
  }

  async delete(path: string): Promise<void> {
    try {
      const fullPath = this.resolveSafePath(path);
      await rm(fullPath, { force: true });
    } catch {
      // ignore invalid/missing paths on delete
    }
  }

  async listAllPaths(): Promise<string[]> {
    const cardsDir = join(this.rootDir, "cards");
    try {
      const entries = await readdir(cardsDir, { withFileTypes: true });
      return entries
        .filter((e) => e.isFile())
        .map((e) => relative(this.rootDir, join(cardsDir, e.name)).replace(/\\/g, "/"));
    } catch {
      return [];
    }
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

  async listAllPaths(): Promise<string[]> {
    return [...this.files.keys()];
  }

  has(path: string): boolean {
    return this.files.has(path);
  }
}
