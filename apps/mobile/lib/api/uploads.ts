import { apiFetch } from "../api";

export type PresignedUpload = {
  uploadUrl: string;
  fileKey: string;
  fields?: Record<string, string>;
  expiresAt: string;
};

export type PresignInput = {
  listingId: string;
  contentType: string;
  contentLength: number;
};

export type UploadInput = {
  uri: string;
  uploadUrl: string;
  contentType: string;
  fields?: Record<string, string>;
};

export type ConfirmInput = {
  listingId: string;
  fileKey: string;
  sortOrder?: number;
};

export class UploadHttpError extends Error {
  status: number;
  body: string;
  constructor(status: number, body: string) {
    super(`Upload failed: HTTP ${status}`);
    this.name = "UploadHttpError";
    this.status = status;
    this.body = body;
  }
}

export const uploadsApi = {
  async getPresignedUploadUrl(input: PresignInput): Promise<PresignedUpload> {
    return apiFetch<PresignedUpload>(
      "POST",
      `/listings/${encodeURIComponent(input.listingId)}/photos/upload-url`,
      { contentType: input.contentType, contentLength: input.contentLength },
    );
  },

  async uploadPhoto(input: UploadInput): Promise<void> {
    const { uploadUrl, uri, contentType, fields } = input;

    if (fields && Object.keys(fields).length > 0) {
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) {
        form.append(key, value);
      }
      const filename = inferFilename(uri, contentType);
      form.append("file", {
        uri,
        type: contentType,
        name: filename,
      } as unknown as Blob);

      const res = await fetch(uploadUrl, { method: "POST", body: form });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new UploadHttpError(res.status, body);
      }
      return;
    }

    const blob = await uriToBlob(uri);
    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: blob,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new UploadHttpError(res.status, body);
    }
  },

  async confirmUpload(input: ConfirmInput): Promise<{ id: string }> {
    return apiFetch<{ id: string }>(
      "POST",
      `/listings/${encodeURIComponent(input.listingId)}/photos`,
      { fileKey: input.fileKey, sortOrder: input.sortOrder ?? 0 },
    );
  },
};

function inferFilename(uri: string, contentType: string): string {
  const fromUri = uri.split("/").pop()?.split("?")[0];
  if (fromUri && fromUri.includes(".")) return fromUri;
  const ext = contentType.split("/")[1] ?? "jpg";
  return `photo.${ext}`;
}

async function uriToBlob(uri: string): Promise<Blob> {
  const res = await fetch(uri);
  return res.blob();
}
