import React from "react";
import { act, render, screen } from "@testing-library/react";

const mockGetUserProfile = jest.fn();

jest.mock("@/lib/apiClient", () => ({
  createApiClient: () => ({ getUserProfile: mockGetUserProfile }),
}));
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isReady: true, isLoggedIn: true, userId: "u1" }),
}));
jest.mock("@/components/Dashboard/EmailVerificationBanner", () => ({
  EmailVerificationBanner: () => <div>resend banner</div>,
}));

import { UnverifiedEmailBanner } from "@/components/Dashboard/UnverifiedEmailBanner";

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

describe("2lnp banner retry smoke", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockGetUserProfile.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ["returns {error}", () => mockGetUserProfile.mockResolvedValueOnce({ error: "boom" })],
    ["throws", () => mockGetUserProfile.mockRejectedValueOnce(new Error("boom"))],
  ])("shows the banner after the first call %s and the retry finds an unverified user", async (_, fail) => {
    fail();
    mockGetUserProfile.mockResolvedValue({ isVerified: false, email: "a@example.com" });
    render(<UnverifiedEmailBanner />);

    await advance(0);
    expect(mockGetUserProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("resend banner")).toBeNull();

    await advance(2000);
    expect(mockGetUserProfile).toHaveBeenCalledTimes(2);
    expect(screen.getByText("resend banner")).toBeTruthy();
  });

  it("never shows the banner to a verified user, including after a failure", async () => {
    mockGetUserProfile
      .mockResolvedValueOnce({ error: "boom" })
      .mockResolvedValue({ isVerified: true, email: "a@example.com" });
    render(<UnverifiedEmailBanner />);

    await advance(0);
    expect(screen.queryByText("resend banner")).toBeNull();
    await advance(2000);
    expect(mockGetUserProfile).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("resend banner")).toBeNull();
    await advance(10000);
    expect(mockGetUserProfile).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("resend banner")).toBeNull();
  });

  it("stops after two retries", async () => {
    mockGetUserProfile.mockResolvedValue({ error: "boom" });
    render(<UnverifiedEmailBanner />);

    await advance(0);
    await advance(2000);
    await advance(5000);
    expect(mockGetUserProfile).toHaveBeenCalledTimes(3);
    await advance(60000);
    expect(mockGetUserProfile).toHaveBeenCalledTimes(3);
    expect(screen.queryByText("resend banner")).toBeNull();
  });

  it("cancels a pending retry on unmount", async () => {
    mockGetUserProfile.mockResolvedValue({ error: "boom" });
    const { unmount } = render(<UnverifiedEmailBanner />);

    await advance(0);
    unmount();
    await advance(60000);
    expect(mockGetUserProfile).toHaveBeenCalledTimes(1);
  });
});
