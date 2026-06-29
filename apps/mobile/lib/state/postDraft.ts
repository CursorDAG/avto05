import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

import type { SelectedPhoto } from "../photos";

export type DraftPhotoStatus = "pending" | "uploading" | "done" | "failed";

export type DraftPhoto = SelectedPhoto & {
  localId: string;
  status: DraftPhotoStatus;
  fileKey?: string;
  remoteId?: string;
  error?: string;
};

export type PostDraftBasics = {
  brandId?: string;
  brandName?: string;
  modelId?: string;
  modelName?: string;
  year?: number;
};

export type PostDraftDetails = {
  mileage?: number;
  bodyType?: string;
  fuelType?: string;
  transmission?: string;
  drive?: string;
  engineVolume?: number;
  enginePower?: number;
  color?: string;
  condition?: string;
};

export type PostDraftDescription = {
  title?: string;
  description?: string;
  price?: number;
  currency?: string;
  isNegotiable?: boolean;
  isExchange?: boolean;
  contactPhone?: string;
  regionId?: string;
  regionName?: string;
  cityId?: string;
  cityName?: string;
};

export type PostDraft = PostDraftBasics &
  PostDraftDetails &
  PostDraftDescription & {
    photos: DraftPhoto[];
    listingId?: string;
  };

const STORAGE_KEY = "avto05.postDraft.v1";

const initialState: PostDraft = {
  photos: [],
  currency: "RUB",
  isNegotiable: false,
  isExchange: false,
};

let state: PostDraft = initialState;
const listeners = new Set<() => void>();
let hydrated = false;
let hydratePromise: Promise<void> | null = null;

function notify() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PostDraft {
  return state;
}

async function persist(): Promise<void> {
  try {
    const persistable: PostDraft = {
      ...state,
      photos: state.photos.map((p) => ({ ...p, status: p.status === "uploading" ? "pending" : p.status })),
    };
    await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(persistable));
  } catch {
    // Persist best-effort: SecureStore может вернуть ошибку на больших объёмах.
  }
}

export async function hydratePostDraft(): Promise<void> {
  if (hydrated) return;
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    try {
      const raw = await SecureStore.getItemAsync(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PostDraft>;
        state = {
          ...initialState,
          ...parsed,
          photos: Array.isArray(parsed.photos) ? parsed.photos : [],
        };
        notify();
      }
    } catch {
      // ignored
    } finally {
      hydrated = true;
    }
  })();
  return hydratePromise;
}

function update(mut: (draft: PostDraft) => PostDraft) {
  state = mut(state);
  notify();
  void persist();
}

export const postDraft = {
  getState(): PostDraft {
    return state;
  },

  setBasics(basics: Partial<PostDraftBasics>) {
    update((draft) => ({ ...draft, ...basics }));
  },

  setDetails(details: Partial<PostDraftDetails>) {
    update((draft) => ({ ...draft, ...details }));
  },

  setDescription(description: Partial<PostDraftDescription>) {
    update((draft) => ({ ...draft, ...description }));
  },

  setListingId(listingId: string | undefined) {
    update((draft) => ({ ...draft, listingId }));
  },

  addPhotos(photos: DraftPhoto[]) {
    update((draft) => ({
      ...draft,
      photos: [...draft.photos, ...photos].slice(0, 30),
    }));
  },

  removePhoto(localId: string) {
    update((draft) => ({
      ...draft,
      photos: draft.photos.filter((p) => p.localId !== localId),
    }));
  },

  reorderPhotos(orderedLocalIds: string[]) {
    update((draft) => {
      const map = new Map(draft.photos.map((p) => [p.localId, p]));
      const next: DraftPhoto[] = [];
      for (const id of orderedLocalIds) {
        const found = map.get(id);
        if (found) {
          next.push(found);
          map.delete(id);
        }
      }
      for (const leftover of map.values()) next.push(leftover);
      return { ...draft, photos: next };
    });
  },

  updatePhoto(localId: string, patch: Partial<DraftPhoto>) {
    update((draft) => ({
      ...draft,
      photos: draft.photos.map((p) => (p.localId === localId ? { ...p, ...patch } : p)),
    }));
  },

  reset() {
    state = initialState;
    notify();
    void SecureStore.deleteItemAsync(STORAGE_KEY).catch(() => undefined);
  },

  subscribe,
};

export function usePostDraft<T>(selector: (state: PostDraft) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(getSnapshot()),
    () => selector(initialState),
  );
}

export function makeLocalId(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
