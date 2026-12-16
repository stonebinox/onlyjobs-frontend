/**
 * onlyjobs-2lnp — adversarial black-box tests for /verify-email (F-a..F-e).
 */
import React from "react";
import { render, screen, waitFor, act, fireEvent, cleanup } from "@testing-library/react";
import { ChakraProvider } from "@chakra-ui/react";

const mockVerifyInitial = jest.fn();
const mockVerifyChange = jest.fn();
const mockProfile = jest.fn();
const mockResend = jest.fn();
const mockApi = {
  verifyInitialEmail: (...a: any[]) => mockVerifyInitial(...a),
  verifyEmailChange: (...a: any[]) => mockVerifyChange(...a),
  getUserProfile: (...a: any[]) => mockProfile(...a),
  resendVerificationEmail: (...a: any[]) => mockResend(...a),
};
jest.mock("@/lib/apiClient", () => ({
  __esModule: true,
  createApiClient: () => mockApi,
}));

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRouter = {
  push: mockPush,
  replace: mockReplace,
  prefetch: jest.fn(() => Promise.resolve()),
  query: { token: "tok123" },
  isReady: true,
  pathname: "/verify-email",
  asPath: "/verify-email?token=tok123",
  events: { on: jest.fn(), off: jest.fn(), emit: jest.fn() },
};
jest.mock("next/router", () => ({
  __esModule: true,
  useRouter: () => mockRouter,
  default: mockRouter,
}));
jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => "/verify-email",
  useSearchParams: () => new URLSearchParams("token=tok123"),
}));
jest.mock("next/head", () => ({ __esModule: true, default: () => null }));
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => {
    const token = window.localStorage.getItem("onlyjobs_token");
    return { isReady: true, isLoggedIn: !!token, token, user: null, logout: jest.fn(), login: jest.fn() };
  },
}));
jest.mock("@/utils/analytics", () => new Proxy({ __esModule: true } as any, {
  get: (t: any, k: string) => (k in t ? t[k] : (t[k] = jest.fn())),
}));

import VerifyEmailPage from "@/pages/verify-email";

const FAIL = { error: "Invalid or expired verification link" };
const body = () => document.body.textContent || "";
const RESEND_BTN = /send me a new link/i;
const renderPage = () =>
  render(
    <ChakraProvider>
      <VerifyEmailPage />
    </ChakraProvider>
  );
const settle = async (ms = 250) => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
};

beforeEach(() => {
  [mockVerifyInitial, mockVerifyChange, mockProfile, mockResend, mockPush, mockReplace].forEach((m) => m.mockReset());
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/verify-email?token=tok123");
});
afterEach(cleanup);
// Fail any test during which React logs an act() warning.
let actWarnings: string[] = [];
let consoleErrorSpy: jest.SpyInstance;
beforeEach(() => {
  actWarnings = [];
  const original = console.error.bind(console);
  consoleErrorSpy = jest.spyOn(console, "error").mockImplementation((...args: any[]) => {
    const text = require("util").format(...args);
    if (/not wrapped in act|overlapping act\(\)|not configured to support act/.test(text)) actWarnings.push(text);
    else original(...args);
  });
});
afterEach(() => {
  cleanup();
  consoleErrorSpy.mockRestore();
  expect(actWarnings).toEqual([]);
});


const bothFail = () => {
  mockVerifyInitial.mockResolvedValue(FAIL);
  mockVerifyChange.mockResolvedValue(FAIL);
};

describe("call ordering", () => {
  it("verifyEmailChange is not called while verifyInitialEmail is still in flight, and is called after it fails", async () => {
    let resolve!: (v: any) => void;
    mockVerifyInitial.mockReturnValue(new Promise((r) => (resolve = r)));
    mockVerifyChange.mockResolvedValue({ message: "ok" });
    renderPage();
    await settle();
    expect(mockVerifyInitial).toHaveBeenCalled();
    expect(mockVerifyInitial.mock.calls[0][0]).toBe("tok123");
    expect(mockVerifyChange).not.toHaveBeenCalled();
    await act(async () => resolve(FAIL));
    await waitFor(() => expect(mockVerifyChange).toHaveBeenCalled());
    expect(mockVerifyChange.mock.calls[0][0]).toBe("tok123");
  });
});

describe("F-a both fail, signed in, already verified", () => {
  beforeEach(() => {
    bothFail();
    localStorage.setItem("onlyjobs_token", "jwt");
    mockProfile.mockResolvedValue({ isVerified: true, email: "a@b.test" });
  });

  it("says already verified", async () => {
    renderPage();
    await waitFor(() => expect(body()).toMatch(/already verified/i));
    expect(mockProfile).toHaveBeenCalled();
  });

  it("makes no success claim", async () => {
    renderPage();
    await waitFor(() => expect(body()).toMatch(/already verified/i));
    await settle();
    expect(body()).not.toMatch(/verified successfully|successfully verified/i);
  });

  it("shows no resend button and never resends", async () => {
    renderPage();
    await waitFor(() => expect(body()).toMatch(/already verified/i));
    await settle();
    expect(screen.queryByRole("button", { name: RESEND_BTN })).toBeNull();
    expect(mockResend).not.toHaveBeenCalled();
  });
});

describe("F-b both fail, signed in, unverified", () => {
  beforeEach(() => {
    bothFail();
    localStorage.setItem("onlyjobs_token", "jwt");
    mockProfile.mockResolvedValue({ isVerified: false, email: "a@b.test" });
  });

  it("shows the button, and does not resend before it is clicked", async () => {
    renderPage();
    await screen.findByRole("button", { name: RESEND_BTN });
    await settle();
    expect(mockResend).not.toHaveBeenCalled();
    expect(body()).not.toMatch(/already verified|verified successfully/i);
  });

  it("click calls resend exactly once and shows the success message it returned", async () => {
    mockResend.mockResolvedValue({ message: "Fresh link dispatched zq81" });
    renderPage();
    const btn = await screen.findByRole("button", { name: RESEND_BTN });
    await settle();
    const result = /Fresh link dispatched zq81|(link|email) (has been |was )?sent|check your (inbox|email)/i;
    expect(body()).not.toMatch(result);
    fireEvent.click(btn);
    await waitFor(() => expect(body()).toMatch(result));
    await settle();
    expect(mockResend).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["rate limit", "Too many verification emails requested. Try again in 10 minutes."],
    ["send failure", "Could not send the verification email qx77"],
  ])("click shows the returned error string (%s) and no sent claim", async (_n, msg) => {
    mockResend.mockResolvedValue({ error: msg });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: RESEND_BTN }));
    await waitFor(() => expect(body()).toContain(msg));
    expect(mockResend).toHaveBeenCalledTimes(1);
    expect(body().replace(msg, "")).not.toMatch(/(link|email) (has been |was )?sent|check your inbox for/i);
  });

  it("a second click while the first is in flight does not fire a second request", async () => {
    let resolve!: (v: any) => void;
    mockResend.mockReturnValue(new Promise((r) => (resolve = r)));
    renderPage();
    const btn = await screen.findByRole("button", { name: RESEND_BTN });
    fireEvent.click(btn);
    await settle(100);
    fireEvent.click(btn);
    await settle(100);
    expect(mockResend).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ message: "ok" }));
  });
});

describe("F-c both fail, no onlyjobs_token", () => {
  beforeEach(bothFail);

  const findLogin = async () => {
    let el: HTMLElement | undefined;
    await waitFor(() => {
      const name = /log ?in|sign ?in/i;
      el = [...screen.queryAllByRole("button", { name }), ...screen.queryAllByRole("link", { name })][0];
      expect(el).toBeDefined();
    });
    return el!;
  };

  it("shows a login control, no resend button, and never calls profile or resend", async () => {
    renderPage();
    await findLogin();
    await settle();
    expect(screen.queryByRole("button", { name: RESEND_BTN })).toBeNull();
    expect(mockProfile).not.toHaveBeenCalled();
    expect(mockResend).not.toHaveBeenCalled();
    expect(body()).not.toMatch(/already verified|verified successfully/i);
  });

  it("clicking login goes to / with returnTo /today", async () => {
    renderPage();
    const el = await findLogin();
    fireEvent.click(el);
    await settle();

    const targets: any[] = [...mockPush.mock.calls, ...mockReplace.mock.calls].map((c) => c[0]);
    const href = el.closest("a")?.getAttribute("href");
    if (href) targets.push(href);
    const norm = targets.map((t) =>
      typeof t === "string"
        ? new URL(t, "http://localhost")
        : new URL((t.pathname || "/") + "?" + new URLSearchParams(t.query || {}).toString(), "http://localhost")
    );
    const home = norm.filter((u) => u.pathname === "/");
    expect(home.length).toBeGreaterThan(0);
    const ok = home.some((u) => u.searchParams.get("returnTo") === "/today") ||
      sessionStorage.getItem("onlyjobs_returnTo") === "/today";
    expect({ ok, targets: targets.map(String), stored: sessionStorage.getItem("onlyjobs_returnTo") }).toMatchObject({ ok: true });
  });
});

describe("F-d initial fails, email-change succeeds", () => {
  beforeEach(() => {
    mockVerifyInitial.mockResolvedValue(FAIL);
    mockVerifyChange.mockResolvedValue({ message: "Email updated" });
  });

  it.each([
    ["signed out", false],
    ["signed in (profile says verified)", true],
  ])("shows email-change success copy, not the already-verified branch: %s", async (_n, signedIn) => {
    if (signedIn) localStorage.setItem("onlyjobs_token", "jwt");
    mockProfile.mockResolvedValue({ isVerified: true });
    renderPage();
    await waitFor(() =>
      expect(body()).toMatch(/email( address)? (has been |was |is )?(successfully )?(updated|changed)|new email( address)?/i)
    );
    await settle();
    expect(body()).not.toMatch(/already verified/i);
    expect(screen.queryByRole("button", { name: RESEND_BTN })).toBeNull();
    expect(mockResend).not.toHaveBeenCalled();
  });
});

describe("F-e initial succeeds", () => {
  it.each([
    ["signed out", false],
    ["signed in", true],
  ])("shows success and never calls verifyEmailChange: %s", async (_n, signedIn) => {
    if (signedIn) localStorage.setItem("onlyjobs_token", "jwt");
    mockProfile.mockResolvedValue({ isVerified: true });
    mockVerifyInitial.mockResolvedValue({ message: "Email verified successfully" });
    renderPage();
    await waitFor(() => expect(body()).toMatch(/verified/i));
    await waitFor(() => expect(body()).toMatch(/success|you're all set|all set|is now verified|has been verified/i));
    await settle();
    expect(mockVerifyChange).not.toHaveBeenCalled();
    expect(body()).not.toMatch(/already verified|invalid or expired/i);
    expect(screen.queryByRole("button", { name: RESEND_BTN })).toBeNull();
  });
});
