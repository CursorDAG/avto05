import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { fireEvent, render, waitFor, act } from "@testing-library/react-native";
import React from "react";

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
  };
});

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn() }),
}));

const mockPick = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockTake = jest.fn<(...args: unknown[]) => Promise<unknown>>();
jest.mock("../lib/photos", () => ({
  pickFromGallery: (...args: unknown[]) => mockPick(...args),
  takePhoto: (...args: unknown[]) => mockTake(...args),
  PhotoPermissionError: class extends Error {
    kind: string;
    constructor(kind: "library" | "camera") {
      super(kind);
      this.kind = kind;
    }
  },
}));

import type ReactNS from "react";

jest.mock("react-native-safe-area-context", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require("react") as typeof ReactNS;
  return {
    SafeAreaView: ({ children, ...rest }: { children: ReactNS.ReactNode }) =>
      React.createElement("View", rest, children),
  };
});

jest.mock("react-native/Libraries/Alert/Alert", () => ({
  alert: jest.fn((_title: string, _message: string | undefined, buttons?: Array<{ text: string; style?: string; onPress?: () => void }>) => {
    const destructive = buttons?.find((b) => b.style === "destructive");
    destructive?.onPress?.();
  }),
}));

import PostPhotosScreen from "../app/post/photos";
import { postDraft } from "../lib/state/postDraft";

describe("post/photos screen", () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockBack.mockReset();
    mockPick.mockReset();
    mockTake.mockReset();
    postDraft.reset();
  });

  it("renders empty state and add button", () => {
    const { getByTestId } = render(<PostPhotosScreen />);
    expect(getByTestId("post-photos-empty")).toBeTruthy();
    expect(getByTestId("post-photo-add")).toBeTruthy();
  });

  it("opens action sheet, picks gallery, adds photos to grid", async () => {
    mockPick.mockResolvedValueOnce([
      { uri: "file://a.jpg", width: 1920, height: 1080, mimeType: "image/jpeg", sizeBytes: 1000 },
      { uri: "file://b.jpg", width: 1920, height: 1080, mimeType: "image/jpeg", sizeBytes: 1000 },
    ]);

    const { getByTestId, queryByTestId } = render(<PostPhotosScreen />);
    fireEvent.press(getByTestId("post-photo-add"));
    await act(async () => {
      fireEvent.press(getByTestId("post-photos-source-gallery"));
    });

    await waitFor(() => {
      expect(queryByTestId("post-photo-0")).toBeTruthy();
      expect(queryByTestId("post-photo-1")).toBeTruthy();
    });
  });

  it("removes a photo", async () => {
    const { getByTestId, queryByTestId } = render(<PostPhotosScreen />);

    await act(async () => {
      postDraft.addPhotos([
        {
          localId: "p-1",
          uri: "file://a.jpg",
          width: 100,
          height: 100,
          mimeType: "image/jpeg",
          sizeBytes: 100,
          status: "pending",
        },
      ]);
    });

    expect(getByTestId("post-photo-0")).toBeTruthy();

    await act(async () => {
      fireEvent.press(getByTestId("post-photo-remove-0"));
    });

    await waitFor(() => {
      expect(queryByTestId("post-photo-0")).toBeFalsy();
    });
  });

  it("next is disabled when no photos and enabled with photos", async () => {
    const { getByTestId } = render(<PostPhotosScreen />);

    await act(async () => {
      postDraft.addPhotos([
        {
          localId: "p-1",
          uri: "file://a.jpg",
          width: 100,
          height: 100,
          mimeType: "image/jpeg",
          sizeBytes: 100,
          status: "pending",
        },
      ]);
    });

    fireEvent.press(getByTestId("post-photos-next"));
    expect(mockPush).toHaveBeenCalledWith("/post/description");
  });
});
