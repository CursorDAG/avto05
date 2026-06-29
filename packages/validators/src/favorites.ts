import { z } from "zod";
import { PageOf } from "./common.js";
import { ListingListItem } from "./listings.js";

export const FavoriteListResponse = PageOf(ListingListItem).openapi("FavoriteListResponse");

export const FavoriteToggleResponse = z
  .object({ favorited: z.boolean(), favoritesCount: z.number().int().nonnegative() })
  .openapi("FavoriteToggleResponse");
