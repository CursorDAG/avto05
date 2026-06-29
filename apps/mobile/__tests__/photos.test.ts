import { describe, expect, it, jest, beforeEach } from "@jest/globals";

const mockGetMediaPerm = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockReqMediaPerm = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetCamPerm = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockReqCamPerm = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockLaunchLibrary = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockLaunchCamera = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockManipulate = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock(
  "expo-image-picker",
  () => ({
    MediaTypeOptions: { Images: "Images" },
    getMediaLibraryPermissionsAsync: (...args: unknown[]) => mockGetMediaPerm(...args),
    requestMediaLibraryPermissionsAsync: (...args: unknown[]) => mockReqMediaPerm(...args),
    getCameraPermissionsAsync: (...args: unknown[]) => mockGetCamPerm(...args),
    requestCameraPermissionsAsync: (...args: unknown[]) => mockReqCamPerm(...args),
    launchImageLibraryAsync: (...args: unknown[]) => mockLaunchLibrary(...args),
    launchCameraAsync: (...args: unknown[]) => mockLaunchCamera(...args),
  }),
  { virtual: true },
);

jest.mock(
  "expo-image-manipulator",
  () => ({
    SaveFormat: { JPEG: "jpeg" },
    manipulateAsync: (...args: unknown[]) => mockManipulate(...args),
  }),
  { virtual: true },
);

import { pickFromGallery, takePhoto, PhotoPermissionError } from "../lib/photos";

describe("photos", () => {
  beforeEach(() => {
    mockGetMediaPerm.mockReset();
    mockReqMediaPerm.mockReset();
    mockGetCamPerm.mockReset();
    mockReqCamPerm.mockReset();
    mockLaunchLibrary.mockReset();
    mockLaunchCamera.mockReset();
    mockManipulate.mockReset();
  });

  it("pickFromGallery throws PhotoPermissionError when denied", async () => {
    mockGetMediaPerm.mockResolvedValueOnce({ granted: false, canAskAgain: false });
    await expect(pickFromGallery()).rejects.toBeInstanceOf(PhotoPermissionError);
  });

  it("pickFromGallery returns compressed photos within max", async () => {
    mockGetMediaPerm.mockResolvedValueOnce({ granted: true });
    mockLaunchLibrary.mockResolvedValueOnce({
      canceled: false,
      assets: [
        { uri: "file://a.jpg", width: 4000, height: 3000, fileSize: 1000 },
        { uri: "file://b.jpg", width: 800, height: 600, fileSize: 500 },
      ],
    });
    mockManipulate.mockImplementation(async (...args: unknown[]) => ({
      uri: args[0] as string,
      width: 1920,
      height: 1440,
    }));

    const result = await pickFromGallery({ multiple: true, max: 2 });
    expect(result).toHaveLength(2);
    expect(result[0]?.mimeType).toBe("image/jpeg");
    expect(result[0]?.width).toBe(1920);
    expect(mockManipulate).toHaveBeenCalledTimes(2);
  });

  it("pickFromGallery resizes only when longer side > 1920", async () => {
    mockGetMediaPerm.mockResolvedValueOnce({ granted: true });
    mockLaunchLibrary.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file://small.jpg", width: 800, height: 600, fileSize: 100 }],
    });
    mockManipulate.mockImplementation(async (...args: unknown[]) => ({
      uri: args[0] as string,
      width: 800,
      height: 600,
      _actions: args[1],
    }));

    await pickFromGallery();
    const call = mockManipulate.mock.calls[0] as unknown as [string, unknown[], unknown];
    expect(call[1]).toEqual([]);
  });

  it("pickFromGallery returns [] on cancel", async () => {
    mockGetMediaPerm.mockResolvedValueOnce({ granted: true });
    mockLaunchLibrary.mockResolvedValueOnce({ canceled: true });
    expect(await pickFromGallery()).toEqual([]);
  });

  it("takePhoto throws when camera permission denied", async () => {
    mockGetCamPerm.mockResolvedValueOnce({ granted: false, canAskAgain: false });
    await expect(takePhoto()).rejects.toBeInstanceOf(PhotoPermissionError);
  });

  it("takePhoto returns compressed photo", async () => {
    mockGetCamPerm.mockResolvedValueOnce({ granted: true });
    mockLaunchCamera.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file://shot.jpg", width: 3000, height: 4000, fileSize: 800 }],
    });
    mockManipulate.mockImplementation(async (...args: unknown[]) => ({
      uri: args[0] as string,
      width: 1440,
      height: 1920,
    }));

    const photo = await takePhoto();
    expect(photo).not.toBeNull();
    expect(photo?.uri).toBe("file://shot.jpg");
    expect(photo?.width).toBe(1440);
    expect(photo?.sizeBytes).toBe(800);
  });
});
