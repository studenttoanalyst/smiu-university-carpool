import { asc, desc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Place } from "@smiu/contract";
import { place, placeSuggestion } from "./schema";
import type {
  PlaceSuggestionRecord,
  PlaceSuggestionRepository,
} from "./service";

type DrizzleRunner = NodePgDatabase<Record<string, never>>;

export interface PlaceRepository {
  listPlaces(): Promise<Place[]>;
  seedIfEmpty(places: ReadonlyArray<Place>): Promise<number>;
  insertPlace(input: Omit<Place, "id"> & { id?: string }): Promise<Place>;
  updatePlace(
    id: string,
    patch: Partial<Omit<Place, "id">>,
  ): Promise<Place | null>;
  deletePlace(id: string): Promise<boolean>;
}

function rowToPlace(row: typeof place.$inferSelect): Place {
  const item: Place = {
    id: row.id,
    name: row.name,
    aliases: row.aliases ?? [],
    type: row.type,
    lat: row.lat,
    lng: row.lng,
  };
  if (row.nearbyArea !== null) item.nearbyArea = row.nearbyArea;
  return item;
}

export function createDrizzlePlaceRepository(
  db: DrizzleRunner,
): PlaceRepository {
  return {
    async listPlaces() {
      const rows = await db.select().from(place).orderBy(asc(place.name));
      return rows.map(rowToPlace);
    },

    async seedIfEmpty(places) {
      const existing = await db
        .select({ id: place.id })
        .from(place)
        .limit(1);
      if (existing.length > 0 || places.length === 0) return 0;
      await db
        .insert(place)
        .values(
          places.map((p) => ({
            id: p.id,
            name: p.name,
            aliases: p.aliases ?? [],
            type: p.type,
            nearbyArea: p.nearbyArea ?? null,
            lat: p.lat,
            lng: p.lng,
          })),
        )
        .onConflictDoNothing({ target: place.id });
      return places.length;
    },

    async insertPlace(input) {
      const now = new Date();
      const rows = await db
        .insert(place)
        .values({
          ...(input.id ? { id: input.id } : {}),
          name: input.name,
          aliases: input.aliases ?? [],
          type: input.type,
          nearbyArea: input.nearbyArea ?? null,
          lat: input.lat,
          lng: input.lng,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return rowToPlace(rows[0]!);
    },

    async updatePlace(id, patch) {
      const rows = await db
        .update(place)
        .set({
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.aliases !== undefined ? { aliases: patch.aliases } : {}),
          ...(patch.type !== undefined ? { type: patch.type } : {}),
          ...(patch.nearbyArea !== undefined
            ? { nearbyArea: patch.nearbyArea }
            : {}),
          ...(patch.lat !== undefined ? { lat: patch.lat } : {}),
          ...(patch.lng !== undefined ? { lng: patch.lng } : {}),
          updatedAt: new Date(),
        })
        .where(eq(place.id, id))
        .returning();
      return rows[0] ? rowToPlace(rows[0]) : null;
    },

    async deletePlace(id) {
      const rows = await db
        .delete(place)
        .where(eq(place.id, id))
        .returning({ id: place.id });
      return rows.length > 0;
    },
  };
}

export function createDrizzlePlaceSuggestionRepository(
  db: DrizzleRunner,
): PlaceSuggestionRepository {
  return {
    async insertSuggestion(input) {
      const rows = await db
        .insert(placeSuggestion)
        .values({
          name: input.name,
          nearbyArea: input.nearbyArea ?? null,
          suggestedByUserId: input.suggestedByUserId ?? null,
          status: "pending",
          createdAt: input.createdAt,
        })
        .returning();
      return { ...rows[0]! } as PlaceSuggestionRecord;
    },

    async findSuggestionById(id) {
      const rows = await db
        .select()
        .from(placeSuggestion)
        .where(eq(placeSuggestion.id, id))
        .limit(1);
      return rows[0] ? ({ ...rows[0] } as PlaceSuggestionRecord) : null;
    },

    async listSuggestions(status) {
      const rows = status
        ? await db
            .select()
            .from(placeSuggestion)
            .where(eq(placeSuggestion.status, status))
            .orderBy(desc(placeSuggestion.createdAt))
        : await db
            .select()
            .from(placeSuggestion)
            .orderBy(desc(placeSuggestion.createdAt));
      return rows.map((row) => ({ ...row }) as PlaceSuggestionRecord);
    },

    async decideSuggestion(id, decision, reason, decidedAt) {
      const rows = await db
        .update(placeSuggestion)
        .set({
          status: decision,
          decisionReason: reason ?? null,
          decidedAt,
        })
        .where(eq(placeSuggestion.id, id))
        .returning();
      return rows[0] ? ({ ...rows[0] } as PlaceSuggestionRecord) : null;
    },
  };
}
