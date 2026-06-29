import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { render, waitFor } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-constants", () => ({
  default: { expoConfig: { extra: { apiBaseUrl: "https://test.api/v1" } } },
}));

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));

import { listingsApi } from "../lib/api/listings";
import HomeScreen from "../app/(tabs)/index";

const sampleItem = {
  id: "id-1",
  shortId: "AV5K9Q",
  title: "BMW X5 3.0d",
  price: "2500000.00",
  currency: "RUB",
  year: 2018,
  mileage: 120_000,
  bodyType: "SUV",
  fuelType: "DIESEL",
  transmission: "AUTOMATIC",
  brandName: "BMW",
  modelName: "X5",
  cityName: "Махачкала",
  regionName: "Дагестан",
  status: "PUBLISHED",
  publishedAt: "2026-04-01T10:00:00.000Z",
  promotionType: null,
  cover: null,
};

describe("HomeScreen feed", () => {
  beforeEach(() => {
    mockPush.mockReset();
  });

  it("renders listing cards from API", async () => {
    const spy = jest.spyOn(listingsApi, "list").mockResolvedValue({
      items: [
        sampleItem as never,
        { ...sampleItem, id: "id-2", shortId: "AV6K9X", title: "Toyota Camry" } as never,
      ],
      page: { nextCursor: null, limit: 20 },
    });

    const { findByTestId, getByTestId } = render(<HomeScreen />);

    await findByTestId("feed-list");
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(getByTestId("feed-card-AV5K9Q")).toBeTruthy();
    expect(getByTestId("feed-card-AV6K9X")).toBeTruthy();
  });

  it("renders empty state when API returns no items", async () => {
    jest.spyOn(listingsApi, "list").mockResolvedValue({
      items: [],
      page: { nextCursor: null, limit: 20 },
    });

    const { findByTestId } = render(<HomeScreen />);

    const empty = await findByTestId("feed-empty");
    expect(empty).toBeTruthy();
  });
});
