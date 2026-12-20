import type { Place } from "@smiu/contract";
import { errorMessage, type ApiClientContract } from "../api/client";
import { BaseStore } from "./store";

export interface PlacesState {
  query: string;
  results: Place[];
  loading: boolean;
  error: string | null;
  selected: Place[];
}

/**
 * Places search picker state. The query is sent to GET /places where the API
 * matches names and aliases case/punctuation-insensitively (ADR-15).
 */
export class PlacesStore extends BaseStore<PlacesState> {
  private readonly client: Pick<ApiClientContract, "searchPlaces">;
  private requestSeq = 0;

  constructor(client: Pick<ApiClientContract, "searchPlaces">) {
    super({
      query: "",
      results: [],
      loading: false,
      error: null,
      selected: [],
    });
    this.client = client;
  }

  setQuery = (query: string): void => {
    this.patchState({ query, error: null });
  };

  search = async (query?: string): Promise<Place[]> => {
    const q = (query ?? this.state.query).trim();
    const seq = ++this.requestSeq;
    this.patchState({ loading: true, error: null });
    try {
      const results = await this.client.searchPlaces(
        q.length > 0 ? { q } : {},
      );
      if (seq === this.requestSeq) {
        this.patchState({ results, loading: false });
      }
      return results;
    } catch (error) {
      if (seq === this.requestSeq) {
        this.patchState({
          loading: false,
          error: errorMessage(error),
          results: [],
        });
      }
      return [];
    }
  };

  select = (place: Place, max = 5): boolean => {
    if (this.state.selected.some((item) => item.id === place.id)) {
      return false;
    }
    if (this.state.selected.length >= max) {
      this.patchState({
        error: `You can select up to ${max} places.`,
      });
      return false;
    }
    this.patchState({
      selected: [...this.state.selected, place],
      error: null,
    });
    return true;
  };

  removeSelected = (placeId: string): void => {
    this.patchState({
      selected: this.state.selected.filter((item) => item.id !== placeId),
    });
  };

  clearSelection = (): void => {
    this.patchState({ selected: [] });
  };

  clear = (): void => {
    this.requestSeq += 1;
    this.patchState({
      query: "",
      results: [],
      loading: false,
      error: null,
      selected: [],
    });
  };
}
