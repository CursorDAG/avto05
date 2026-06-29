import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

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
import SearchScreen from "../app/(tabs)/search";

describe("SearchScreen", () => {
  beforeEach(() => {
    mockPush.mockReset();
  });

  it("submits with query string and shows empty state", async () => {
    const spy = jest.spyOn(listingsApi, "list").mockResolvedValue({
      items: [],
      page: { nextCursor: null, limit: 20 },
    });

    const { getByTestId, findByTestId } = render(<SearchScreen />);

    await waitFor(() => expect(spy).toHaveBeenCalled());

    fireEvent.changeText(getByTestId("search-input"), "BMW X5");
    fireEvent.press(getByTestId("search-submit"));

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy.mock.calls[1]![0]).toMatchObject({ q: "BMW X5", limit: 20 });
    await findByTestId("search-empty");
  });

  it("renders matching results", async () => {
    jest.spyOn(listingsApi, "list").mockResolvedValue({
      items: [
        {
          id: "id-1",
          shortId: "AV1B2C",
          title: "BMW X5",
          price: "1500000.00",
          currency: "RUB",
          year: 2019,
          mileage: 80_000,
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
        } as never,
      ],
      page: { nextCursor: null, limit: 20 },
    });

    const { getByTestId, findByTestId } = render(<SearchScreen />);

    fireEvent.changeText(getByTestId("search-input"), "BMW");
    fireEvent.press(getByTestId("search-submit"));

    const card = await findByTestId("search-card-AV1B2C");
    expect(card).toBeTruthy();
  });
});
