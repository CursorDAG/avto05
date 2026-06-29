import type { BrandDto, ModelDto, RegionDto } from "@avto05/types";

import { apiFetch } from "../api";

export const catalogApi = {
  brands(): Promise<{ items: BrandDto[] }> {
    return apiFetch<{ items: BrandDto[] }>("GET", "/catalog/brands", undefined, { auth: false });
  },

  models(brandId: string): Promise<{ items: ModelDto[] }> {
    return apiFetch<{ items: ModelDto[] }>(
      "GET",
      `/catalog/brands/${encodeURIComponent(brandId)}/models`,
      undefined,
      { auth: false },
    );
  },

  regions(): Promise<{ items: RegionDto[] }> {
    return apiFetch<{ items: RegionDto[] }>("GET", "/catalog/regions", undefined, { auth: false });
  },
};
