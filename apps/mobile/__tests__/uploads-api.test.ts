import { describe, expect, it, jest, beforeEach } from "@jest/globals";

process.env.EXPO_PUBLIC_API_BASE_URL = "https://test.api/v1";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    __reset: () => store.clear(),
  };
});

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

import * as SecureStore from "expo-secure-store";
import { uploadsApi, UploadHttpError } from "../lib/api/uploads";

describe("uploadsApi", () => {
  const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    fetchMock.mockReset();
    (SecureStore as unknown as { __reset: () => void }).__reset();
    await SecureStore.setItemAsync("avto05.accessToken", "tok-1");
    (globalThis as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    (globalThis as { fetch: typeof fetch }).fetch = originalFetch;
  });

  function mockJson(body: unknown, status = 200) {
    fetchMock.mockResolvedValueOnce({
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => "application/json" },
      json: async () => body,
      text: async () => JSON.stringify(body),
    } as unknown as Response);
  }

  it("getPresignedUploadUrl POSTs /listings/:id/photos/upload-url", async () => {
    mockJson({
      uploadUrl: "https://s3.test/upload",
      fileKey: "listings/lid/photos/1.jpg",
      expiresAt: "2026-05-03T20:00:00Z",
    });

    const res = await uploadsApi.getPresignedUploadUrl({
      listingId: "lid",
      contentType: "image/jpeg",
      contentLength: 12345,
    });

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit & { headers: Record<string, string>; body: string }];
    expect(url).toBe("https://test.api/v1/listings/lid/photos/upload-url");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer tok-1");
    expect(JSON.parse(init.body)).toEqual({ contentType: "image/jpeg", contentLength: 12345 });
    expect(res.fileKey).toBe("listings/lid/photos/1.jpg");
  });

  it("uploadPhoto PUTs the file when no fields provided", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      blob: async () => new Blob(["x"]),
      text: async () => "",
      headers: { get: () => "application/octet-stream" },
    } as unknown as Response);
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => "",
      headers: { get: () => "application/xml" },
    } as unknown as Response);

    await uploadsApi.uploadPhoto({
      uri: "file://photo.jpg",
      uploadUrl: "https://s3.test/upload",
      contentType: "image/jpeg",
    });

    const [, putInit] = fetchMock.mock.calls[1]! as [string, RequestInit & { headers: Record<string, string> }];
    expect(putInit.method).toBe("PUT");
    expect(putInit.headers["Content-Type"]).toBe("image/jpeg");
  });

  it("uploadPhoto POSTs multipart when fields are provided", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 204,
      text: async () => "",
      headers: { get: () => "application/xml" },
    } as unknown as Response);

    await uploadsApi.uploadPhoto({
      uri: "file://photo.jpg",
      uploadUrl: "https://s3.test/upload",
      contentType: "image/jpeg",
      fields: { key: "listings/lid/photos/1.jpg", policy: "abc" },
    });

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://s3.test/upload");
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
  });

  it("uploadPhoto throws UploadHttpError on non-2xx", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      blob: async () => new Blob(["x"]),
      text: async () => "",
      headers: { get: () => "application/octet-stream" },
    } as unknown as Response);
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 403,
      text: async () => "<Error>denied</Error>",
      headers: { get: () => "application/xml" },
    } as unknown as Response);

    await expect(
      uploadsApi.uploadPhoto({
        uri: "file://photo.jpg",
        uploadUrl: "https://s3.test/upload",
        contentType: "image/jpeg",
      }),
    ).rejects.toBeInstanceOf(UploadHttpError);
  });

  it("confirmUpload POSTs /listings/:id/photos with fileKey", async () => {
    mockJson({ id: "photo-1" });

    const res = await uploadsApi.confirmUpload({
      listingId: "lid",
      fileKey: "listings/lid/photos/1.jpg",
      sortOrder: 2,
    });

    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit & { body: string }];
    expect(url).toBe("https://test.api/v1/listings/lid/photos");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      fileKey: "listings/lid/photos/1.jpg",
      sortOrder: 2,
    });
    expect(res.id).toBe("photo-1");
  });
});
