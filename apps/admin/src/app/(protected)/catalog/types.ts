import type {
  AdminBrandItem,
  AdminBrandListResponse,
  AdminGenerationItem,
  AdminGenerationListResponse,
  AdminModelItem,
  AdminModelListResponse,
  AdminTrimItem,
  AdminTrimListResponse,
} from '@avto05/validators';
import type { z } from 'zod';

export type BrandItem = z.infer<typeof AdminBrandItem>;
export type BrandList = z.infer<typeof AdminBrandListResponse>;
export type ModelItem = z.infer<typeof AdminModelItem>;
export type ModelList = z.infer<typeof AdminModelListResponse>;
export type GenerationItem = z.infer<typeof AdminGenerationItem>;
export type GenerationList = z.infer<typeof AdminGenerationListResponse>;
export type TrimItem = z.infer<typeof AdminTrimItem>;
export type TrimList = z.infer<typeof AdminTrimListResponse>;
