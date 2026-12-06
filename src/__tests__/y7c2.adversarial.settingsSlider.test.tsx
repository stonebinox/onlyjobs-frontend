import React from "react";
import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import { ChakraProvider } from "@chakra-ui/react";

const mockApi: Record<string, jest.Mock> = {};
const names = [
  "updateUserEmail", "getUserProfile", "updatePassword", "updateMinMatchScore",
  "updatePreferences", "requestEmailChange", "factoryResetUserAccount",
  "deleteUserAccount", "resetGuideProgress", "updateUserProfile",
];
names.forEach((n) => (mockApi[n] = jest.fn()));

jest.mock("@/lib/apiClient", () => ({ createApiClient: () => mockApi }));
jest.mock("next/router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), pathname: "/settings", query: {}, asPath: "/settings" }),
}));
jest.mock("next/head", () => ({ __esModule: true, default: ({ children }: any) => null }));
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ logout: jest.fn(), isLoggedIn: true, isReady: true, user: null }),
}));
jest.mock("@/contexts/GuideContext", () => ({
  useGuide: () => ({ resetPageProgress: jest.fn(), guideProgress: {} }),
}));
jest.mock("@/utils/analytics", () => ({ setUserPersonProperties: jest.fn() }));
jest.mock("../components/Layout/DashboardLayout", () => ({
  __esModule: true,
  default: ({ children }: any) => <div>{children}</div>,
  DashboardLayout: ({ children }: any) => <div>{children}</div>,
}));
jest.mock("@/components/common/CountrySelect", () => ({ __esModule: true, default: () => <div />, CountrySelect: () => <div />, COUNTRIES: [] }));
jest.mock("@/components/Guide/Guide", () => ({ __esModule: true, default: () => null, Guide: () => null }));

import Settings from "../pages/settings";

const baseUser = (prefs: any) => ({
  id: "u1", email: "a@b.com", name: "T", firstName: "T", lastName: "U",
  preferences: prefs,
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const renderPage = () =>
  render(<ChakraProvider><Settings /></ChakraProvider>);

const thumb = () => screen.getByRole("slider", { name: "match-score-slider" });

beforeEach(() => {
  names.forEach((n) => mockApi[n].mockReset());
  mockApi.updateMinMatchScore.mockResolvedValue({});
  mockApi.updatePreferences.mockResolvedValue({});
});

describe("settings minScore slider", () => {
  it.each([75, 60, 30, 45, 100, 35])("shows stored %i after async load", async (v) => {
    const d = deferred<any>();
    mockApi.getUserProfile.mockReturnValue(d.promise);
    renderPage();
    await act(async () => { d.resolve(baseUser({ minScore: v })); });
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", String(v)));
    expect(screen.getAllByText(`${v}%`).length).toBeGreaterThan(0);
  });

  it("range is 30..100", async () => {
    mockApi.getUserProfile.mockResolvedValue(baseUser({ minScore: 75 }));
    renderPage();
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "75"));
    expect(thumb()).toHaveAttribute("aria-valuemin", "30");
    expect(thumb()).toHaveAttribute("aria-valuemax", "100");
  });

  it.each([
    ["missing minScore", {}],
    ["null minScore", { minScore: null }],
    ["null preferences", null],
  ])("defaults to 60 for %s", async (_n, prefs) => {
    const d = deferred<any>();
    mockApi.getUserProfile.mockReturnValue(d.promise);
    renderPage();
    await act(async () => { d.resolve(baseUser(prefs)); });
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "60"));
    expect(screen.getAllByText("60%").length).toBeGreaterThan(0);
  });

  it("does not flash a wrong value after load for 75 (never 30/0)", async () => {
    mockApi.getUserProfile.mockResolvedValue(baseUser({ minScore: 75 }));
    renderPage();
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "75"));
    // exclude static SliderMark labels (role=presentation), which legitimately read "30%"
    const stray = screen.queryAllByText("30%").filter((e) => !e.classList.contains("chakra-slider__marker"));
    expect(stray.length).toBe(0);
  });

  it("no spurious updateMinMatchScore on load (explicit value)", async () => {
    jest.useFakeTimers();
    try {
      mockApi.getUserProfile.mockResolvedValue(baseUser({ minScore: 75 }));
      renderPage();
      await act(async () => { await Promise.resolve(); });
      await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "75"));
      await act(async () => { jest.advanceTimersByTime(10000); });
      expect(mockApi.updateMinMatchScore).not.toHaveBeenCalled();
    } finally { jest.useRealTimers(); }
  });

  it("keyboard ArrowRight changes value by step 5 and saves", async () => {
    mockApi.getUserProfile.mockResolvedValue(baseUser({ minScore: 75 }));
    renderPage();
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "75"));
    act(() => { thumb().focus(); });
    fireEvent.keyDown(thumb(), { key: "ArrowRight" });
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "80"));
    expect(screen.getAllByText("80%").length).toBeGreaterThan(0);
    await waitFor(() => expect(mockApi.updateMinMatchScore).toHaveBeenCalledWith(80), { timeout: 5000 });
    expect(mockApi.updateMinMatchScore).not.toHaveBeenCalledWith(75);
  });

  it("End key goes to 100 and saves 100", async () => {
    mockApi.getUserProfile.mockResolvedValue(baseUser({ minScore: 45 }));
    renderPage();
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "45"));
    act(() => { thumb().focus(); });
    fireEvent.keyDown(thumb(), { key: "End" });
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "100"));
    await waitFor(() => expect(mockApi.updateMinMatchScore).toHaveBeenCalledWith(100), { timeout: 5000 });
  });

  it("Home key clamps to 30 (floor)", async () => {
    mockApi.getUserProfile.mockResolvedValue(baseUser({ minScore: 75 }));
    renderPage();
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "75"));
    act(() => { thumb().focus(); });
    fireEvent.keyDown(thumb(), { key: "Home" });
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "30"));
  });

  it("save uses the user's moved value, not stale initial, after async load", async () => {
    const d = deferred<any>();
    mockApi.getUserProfile.mockReturnValue(d.promise);
    renderPage();
    await act(async () => { d.resolve(baseUser({ minScore: 30 })); });
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "30"));
    act(() => { thumb().focus(); });
    fireEvent.keyDown(thumb(), { key: "ArrowRight" });
    await waitFor(() => expect(thumb()).toHaveAttribute("aria-valuenow", "35"));
    await waitFor(() => expect(mockApi.updateMinMatchScore).toHaveBeenCalledWith(35), { timeout: 5000 });
  });
});
