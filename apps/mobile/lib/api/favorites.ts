import type {
  FavoriteToggleDto,
  ListingListItem,
  PaginationMeta,
} from "@avto05/types";

import { apiFetch } from "../api";

export type FavoritesListResult = {
  items: ListingListItem[];
  page: PaginationMeta;
};

export const favoritesApi = {
  list(cursor?: string, limit?: number): Promise<FavoritesListResult> {
    const usp = new URLSearchParams();
    if (cursor) usp.set("cursor", cursor);
    if (limit !== undefined) usp.set("limit", String(limit));
    const qs = usp.toString();
    return apiFetch<FavoritesListResult>(
      "GET",
      `/me/favorites${qs ? `?${qs}` : ""}`,
    );
  },

  add(listingId: string): Promise<FavoriteToggleDto> {
    return apiFetch<FavoriteToggleDto>(
      "POST",
      `/me/favorites/${encodeURIComponent(listingId)}`,
    );
  },

  remove(listingId: string): Promise<FavoriteToggleDto> {
    return apiFetch<FavoriteToggleDto>(
      "DELETE",
      `/me/favorites/${encodeURIComponent(listingId)}`,
    );
  },
};
