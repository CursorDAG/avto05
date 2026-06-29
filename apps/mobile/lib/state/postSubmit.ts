import { ApiError, apiFetch } from "../api";
import { listingsApi } from "../api/listings";
import { uploadsApi } from "../api/uploads";

import {
  postDraft,
  type DraftPhoto,
  type PostDraft,
} from "./postDraft";

export type SubmitProgress = {
  uploaded: number;
  total: number;
  failed: number;
};

export type SubmitOptions = {
  concurrency?: number;
  onProgress?: (progress: SubmitProgress) => void;
};

export type SubmitResult = {
  shortId: string;
  listingId: string;
};

export class SubmitError extends Error {
  step: "create" | "upload" | "submit";
  override cause?: unknown;
  constructor(step: SubmitError["step"], message: string, cause?: unknown) {
    super(message);
    this.name = "SubmitError";
    this.step = step;
    this.cause = cause;
  }
}

function buildCreatePayload(draft: PostDraft, categoryId: string): Record<string, unknown> {
  const body: Record<string, unknown> = { categoryId };
  if (draft.title) body.title = draft.title;
  if (draft.description) body.description = draft.description;
  if (draft.price !== undefined) body.price = draft.price;
  if (draft.currency) body.currency = draft.currency;
  if (draft.isNegotiable !== undefined) body.isNegotiable = draft.isNegotiable;
  if (draft.isExchange !== undefined) body.isExchange = draft.isExchange;
  if (draft.brandId) body.brandId = draft.brandId;
  if (draft.modelId) body.modelId = draft.modelId;
  if (draft.year !== undefined) body.year = draft.year;
  if (draft.mileage !== undefined) body.mileage = draft.mileage;
  if (draft.bodyType) body.bodyType = draft.bodyType;
  if (draft.fuelType) body.fuelType = draft.fuelType;
  if (draft.transmission) body.transmission = draft.transmission;
  if (draft.drive) body.drive = draft.drive;
  if (draft.engineVolume !== undefined) body.engineVolume = draft.engineVolume;
  if (draft.enginePower !== undefined) body.enginePower = draft.enginePower;
  if (draft.color) body.color = draft.color;
  if (draft.condition) body.condition = draft.condition;
  if (draft.regionId) body.regionId = draft.regionId;
  if (draft.cityId) body.cityId = draft.cityId;
  if (draft.contactPhone) body.contactPhone = draft.contactPhone;
  return body;
}

async function uploadOne(listingId: string, photo: DraftPhoto, sortOrder: number): Promise<void> {
  postDraft.updatePhoto(photo.localId, { status: "uploading", error: undefined });
  try {
    const presigned = await uploadsApi.getPresignedUploadUrl({
      listingId,
      contentType: photo.mimeType,
      contentLength: photo.sizeBytes,
    });
    await uploadsApi.uploadPhoto({
      uri: photo.uri,
      uploadUrl: presigned.uploadUrl,
      contentType: photo.mimeType,
      fields: presigned.fields,
    });
    const confirmed = await uploadsApi.confirmUpload({
      listingId,
      fileKey: presigned.fileKey,
      sortOrder,
    });
    postDraft.updatePhoto(photo.localId, {
      status: "done",
      fileKey: presigned.fileKey,
      remoteId: confirmed.id,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "upload failed";
    postDraft.updatePhoto(photo.localId, { status: "failed", error: message });
    throw err;
  }
}

async function runQueue(
  listingId: string,
  photos: DraftPhoto[],
  concurrency: number,
  onProgress?: (p: SubmitProgress) => void,
): Promise<{ uploaded: number; failed: number }> {
  const queue = photos
    .map((photo, sortOrder) => ({ photo, sortOrder }))
    .filter((item) => item.photo.status !== "done");

  let cursor = 0;
  let uploaded = photos.filter((p) => p.status === "done").length;
  let failed = 0;
  const total = photos.length;

  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (cursor < queue.length) {
      const idx = cursor++;
      const item = queue[idx];
      if (!item) break;
      try {
        await uploadOne(listingId, item.photo, item.sortOrder);
        uploaded += 1;
      } catch {
        failed += 1;
      }
      onProgress?.({ uploaded, total, failed });
    }
  });
  await Promise.all(workers);
  return { uploaded, failed };
}

export async function submitDraft(
  categoryId: string,
  options: SubmitOptions = {},
): Promise<SubmitResult> {
  const { concurrency = 3, onProgress } = options;
  const draft = postDraft.getState();

  let listingId = draft.listingId;
  if (!listingId) {
    try {
      const created = await apiFetch<{ id: string; shortId: string }>(
        "POST",
        "/listings",
        buildCreatePayload(draft, categoryId),
      );
      listingId = created.id;
      postDraft.setListingId(listingId);
    } catch (err) {
      throw new SubmitError("create", "Не удалось создать черновик", err);
    }
  }

  onProgress?.({ uploaded: 0, total: draft.photos.length, failed: 0 });
  const { failed } = await runQueue(listingId, postDraft.getState().photos, concurrency, onProgress);
  if (failed > 0) {
    throw new SubmitError("upload", `Не удалось загрузить ${failed} фото`);
  }

  try {
    await apiFetch<{ id: string; status: string }>(
      "POST",
      `/listings/${encodeURIComponent(listingId)}/submit`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      throw new SubmitError("submit", "Требуется подтверждение телефона", err);
    }
    throw new SubmitError("submit", "Не удалось отправить на модерацию", err);
  }

  const fetched = await listingsApi.byShortId(listingId).catch(() => null);
  const shortId = fetched?.shortId ?? listingId;
  return { shortId, listingId };
}
