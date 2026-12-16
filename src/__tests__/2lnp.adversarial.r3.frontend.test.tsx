/**
 * Independent adversarial tests for onlyjobs-2lnp (round 3).
 * Oracle: the task contract only. No implementation body was opened.
 *
 * Part 1: /verify-email, every error path x every visitor state.
 * Part 2: resend banner on /today, REAL DashboardLayout + REAL api client,
 *         only global fetch is mocked at the network seam.
 */
import "@testing-library/jest-dom";
import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

process.env.NEXT_PUBLIC_API_URL = "http://api.test.local";

let mockPath = "/verify-email";
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRouter = {
  push: (...a: any[]) => {
    mockPush(...a);
    return Promise.resolve(true);
  },
  replace: (...a: any[]) => {
    mockReplace(...a);
    return Promise.resolve(true);
  },
  prefetch: () => Promise.resolve(),
  back: () => undefined,
  events: { on: () => undefined, off: () => undefined, emit: () => undefined },
  isReady: true,
  get query() {
    return Object.fromEntries(new URLSearchParams(window.location.search));
  },
  get pathname() {
    return mockPath;
  },
  get asPath() {
    return mockPath + (window.location.search || "");
  },
};

jest.mock("next/router", () => ({
  __esModule: true,
  useRouter: () => mockRouter,
  default: mockRouter,
}));
jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPath,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
jest.mock("next/head", () => ({ __esModule: true, default: () => null }));
jest.mock("next/link", () => {
  const R = require("react");
  return {
    __esModule: true,
    default: R.forwardRef(({ children, href, onClick, passHref, legacyBehavior, ...rest }: any, ref: any) =>
      R.createElement(
        "a",
        {
          ...rest,
          ref,
          href: typeof href === "string" ? href : JSON.stringify(href),
          onClick: (e: any) => {
            onClick?.(e);
            e.preventDefault();
            mockPush(href);
          },
        },
        children
      )
    ),
  };
});
jest.mock("next/image", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/SEO", () => ({ __esModule: true, SEO: () => null, default: () => null }));
jest.mock("@/contexts/AuthContext", () => ({
  AuthProvider: ({ children }: any) => children,
  useAuth: () => {
    const token = localStorage.getItem("onlyjobs_token");
    return {
      isLoggedIn: !!token,
      isReady: true,
      userId: token ? "u1" : null,
      token,
      authenticate: jest.fn(),
      logout: jest.fn(),
    };
  },
}));
jest.mock("@/contexts/GuideContext", () => ({
  GuideProvider: ({ children }: any) => children,
  useGuide: () => ({ showGuide: false }),
}));
jest.mock("@/hooks/useApplyReturnPrompt", () => ({
  useApplyReturnPrompt: () => ({ registerPending: () => undefined, prompt: null }),
}));
jest.mock("@/lib/metaPixel", () => ({
  trackPixelCustomEvent: () => undefined,
  trackPixelEvent: () => undefined,
}));

// Part 1 swaps in stub methods; Part 2 leaves this null => the REAL client is used.
let mockApiOverride: Record<string, any> | null = null;
jest.mock("@/lib/apiClient", () => {
  const actual = jest.requireActual("@/lib/apiClient");
  return {
    ...actual,
    __esModule: true,
    createApiClient: (...a: any[]) => mockApiOverride ?? actual.createApiClient(...a),
  };
});

import VerifyEmailPage from "@/pages/verify-email";
import TodayPage from "@/pages/today";

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }),
  });
  (global as any).IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  (global as any).ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.scrollTo = (() => undefined) as any;
});

const realLocation = window.location;
let locationNavs: string[] = [];

function setLocation(path: string, search: string) {
  let href = `http://localhost${path}${search}`;
  const loc: any = {
    origin: "http://localhost",
    protocol: "http:",
    host: "localhost",
    hostname: "localhost",
    port: "",
    pathname: path,
    search,
    hash: "",
    assign: (u: string) => locationNavs.push(String(u)),
    replace: (u: string) => locationNavs.push(String(u)),
    reload: () => undefined,
    toString: () => href,
  };
  Object.defineProperty(loc, "href", {
    get: () => href,
    set: (u: string) => {
      locationNavs.push(String(u));
      href = String(u);
    },
  });
  delete (window as any).location;
  (window as any).location = loc;
}

afterEach(() => {
  cleanup();
  jest.useRealTimers();
  (window as any).location = realLocation;
  mockApiOverride = null;
  delete (global as any).fetch;
});

beforeEach(() => {
  jest.clearAllMocks();
  locationNavs = [];
  localStorage.clear();
  sessionStorage.clear();
});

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

type Visitor = "signed out" | "signed in + unverified" | "signed in + verified";
type ErrorPath = {
  name: string;
  search: string;
  initial: (signal?: AbortSignal) => Promise<any>;
  change: (signal?: AbortSignal) => Promise<any>;
  timeout?: boolean;
};

const fails = async () => ({ error: "Invalid or expired token" });
const hangs = () => new Promise<any>(() => undefined);
const abortAware = (signal?: AbortSignal) =>
  new Promise<any>((_res, rej) => {
    signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
  });
const abortResolvesError = (signal?: AbortSignal) =>
  new Promise<any>((res) => {
    signal?.addEventListener("abort", () => res({ error: "The operation was aborted" }));
  });

const paths: ErrorPath[] = [
  { name: "(1a) no query string at all", search: "", initial: fails, change: fails },
  { name: "(1b) query string without token", search: "?utm_source=email", initial: fails, change: fails },
  { name: "(1c) empty token value", search: "?token=", initial: fails, change: fails },
  { name: "(2) both verify calls fail", search: "?token=bad", initial: fails, change: fails },
  { name: "(3a) initial never resolves, ignores abort", search: "?token=slow", initial: hangs, change: hangs, timeout: true },
  { name: "(3b) initial rejects on abort", search: "?token=slow", initial: abortAware, change: abortAware, timeout: true },
  { name: "(3c) initial resolves {error} on abort", search: "?token=slow", initial: abortResolvesError, change: abortResolvesError, timeout: true },
  { name: "(3d) initial fails, change never resolves", search: "?token=slow", initial: fails, change: hangs, timeout: true },
  {
    name: "(4a) initial throws, change fails",
    search: "?token=boom",
    initial: async () => {
      throw new Error("network down");
    },
    change: fails,
  },
  {
    name: "(4b) both throw",
    search: "?token=boom",
    initial: async () => {
      throw new TypeError("Failed to fetch");
    },
    change: async () => {
      throw new TypeError("Failed to fetch");
    },
  },
  {
    name: "(4c) initial fails, change throws",
    search: "?token=boom",
    initial: fails,
    change: async () => {
      throw new Error("network down");
    },
  },
];

function stubApi(p: ErrorPath, visitor: Visitor, resendResult: any) {
  const api = {
    verifyInitialEmail: jest.fn((_t: string, s?: AbortSignal) => p.initial(s)),
    verifyEmailChange: jest.fn((_t: string, s?: AbortSignal) => p.change(s)),
    getUserProfile: jest.fn(async () => ({
      id: "u1",
      email: "t@example.com",
      name: "T",
      isVerified: visitor === "signed in + verified",
    })),
    resendVerificationEmail: jest.fn(async () => resendResult),
  };
  mockApiOverride = api;
  return api;
}

async function reachErrorState(p: ErrorPath, visitor: Visitor) {
  if (visitor !== "signed out") localStorage.setItem("onlyjobs_token", "jwt");
  setLocation("/verify-email", p.search);
  mockPath = "/verify-email";
  if (p.timeout) jest.useFakeTimers();
  render(
    <ChakraProvider>
      <VerifyEmailPage />
    </ChakraProvider>
  );
  if (p.timeout) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(15_100);
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(500);
    });
    jest.useRealTimers();
  } else {
    // Let the verify calls and the async recovery lookup settle inside act.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
  }
}

function navigationTargets(): URL[] {
  const raw: any[] = [
    ...mockPush.mock.calls.map((c) => c[0]),
    ...mockReplace.mock.calls.map((c) => c[0]),
    ...locationNavs,
  ];
  return raw.map((t) => {
    if (typeof t === "string") return new URL(t, "http://localhost");
    const u = new URL(t.pathname ?? "/", "http://localhost");
    Object.entries(t.query ?? {}).forEach(([k, v]) => u.searchParams.set(k, String(v)));
    return u;
  });
}

const RESEND = { name: /send me a new link/i };

describe.each(paths)("verify-email error path $name", (p) => {
  it("signed out: login button -> / with returnTo /today, no resend/profile calls", async () => {
    const api = stubApi(p, "signed out", { message: "nope" });
    await reachErrorState(p, "signed out");

    const login = await waitFor(() => {
      const re = { name: /log ?in|sign ?in/i };
      const el = screen.queryAllByRole("button", re)[0] ?? screen.queryAllByRole("link", re)[0];
      if (!el) throw new Error("no login button in: " + document.body.textContent);
      return el;
    });
    expect(screen.queryByRole("button", RESEND)).toBeNull();
    expect(document.body.textContent).not.toMatch(/verified successfully/i);

    mockPush.mockClear();
    mockReplace.mockClear();
    locationNavs = [];
    fireEvent.click(login);

    await waitFor(() => {
      const home = navigationTargets().filter(
        (u) => u.origin === "http://localhost" && u.pathname === "/"
      );
      expect(home.length).toBeGreaterThan(0);
      expect(
        home.some(
          (u) =>
            u.searchParams.get("returnTo") === "/today" ||
            sessionStorage.getItem("onlyjobs_returnTo") === "/today"
        )
      ).toBe(true);
    });
    expect(api.getUserProfile).not.toHaveBeenCalled();
    expect(api.resendVerificationEmail).not.toHaveBeenCalled();
  });

  it("signed in + unverified: resend button calls once and shows a success result", async () => {
    const msg = "Fresh link dispatched marker-8841";
    const api = stubApi(p, "signed in + unverified", { message: msg });
    await reachErrorState(p, "signed in + unverified");

    const btn = await screen.findByRole("button", RESEND);
    expect(api.resendVerificationEmail).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toMatch(/already verified|verified successfully/i);
    const success = /marker-8841|(email|link) (has been )?sent/i;
    expect(document.body.textContent).not.toMatch(success);

    fireEvent.click(btn);
    await waitFor(() => expect(document.body.textContent).toMatch(success));
    expect(api.resendVerificationEmail).toHaveBeenCalledTimes(1);
  });

  it("signed in + unverified: a failed resend shows the failure text", async () => {
    const api = stubApi(p, "signed in + unverified", { error: "Resend refused marker-5521" });
    await reachErrorState(p, "signed in + unverified");

    fireEvent.click(await screen.findByRole("button", RESEND));
    await waitFor(() => expect(document.body.textContent).toMatch(/marker-5521/));
    expect(api.resendVerificationEmail).toHaveBeenCalledTimes(1);
  });

  it('signed in + verified: says "already verified", no resend button, no success claim', async () => {
    const api = stubApi(p, "signed in + verified", { message: "nope" });
    await reachErrorState(p, "signed in + verified");

    await waitFor(() => expect(document.body.textContent).toMatch(/already verified/i));
    expect(screen.queryByRole("button", RESEND)).toBeNull();
    expect(document.body.textContent).not.toMatch(/verified successfully/i);
    expect(api.resendVerificationEmail).not.toHaveBeenCalled();
  });
});

describe("verify-email timeout boundary", () => {
  it("does not offer any error-state action well before 15s", async () => {
    stubApi(paths.find((x) => x.name.startsWith("(3b)"))!, "signed out", {});
    setLocation("/verify-email", "?token=slow");
    jest.useFakeTimers();
    render(
      <ChakraProvider>
        <VerifyEmailPage />
      </ChakraProvider>
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(14_000);
    });
    expect(screen.queryByRole("button", { name: /log ?in|sign ?in/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /log ?in|sign ?in/i })).toBeNull();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1_200);
    });
    jest.useRealTimers();
    await waitFor(() =>
      expect(
        screen.queryAllByRole("button", { name: /log ?in|sign ?in/i }).length +
          screen.queryAllByRole("link", { name: /log ?in|sign ?in/i }).length
      ).toBeGreaterThan(0)
    );
  });
});

describe("resend banner on /today with the real api client", () => {
  function installFetch(status: number, body: object) {
    const resendCalls: { url: string; method: string }[] = [];
    const respond = (s: number, b: any) => {
      const r: any = {
        ok: s >= 200 && s < 300,
        status: s,
        statusText: String(s),
        headers: {
          get: (k: string) => (k.toLowerCase() === "content-type" ? "application/json" : null),
        },
        json: async () => b,
        text: async () => JSON.stringify(b),
      };
      r.clone = () => r;
      return r;
    };
    (global as any).fetch = jest.fn(async (input: any, init?: any) => {
      const url = typeof input === "string" ? input : String(input.url ?? input);
      const method = String(init?.method ?? "GET").toUpperCase();
      if (/\/users\/resend-verification(\?|$)/.test(url)) {
        resendCalls.push({ url, method });
        return respond(status, body);
      }
      const user = {
        id: "u1",
        _id: "u1",
        name: "T",
        email: "t@example.com",
        phone: null,
        currentLocation: "London",
        resume: null,
        preferences: null,
        isVerified: false,
        answeredQuestionsCount: 2,
      };
      return respond(200, { ...user, user, data: user });
    });
    return resendCalls;
  }

  const cases: [string, number, object, RegExp][] = [
    ["(a) 429 {message}", 429, { message: "Too many requests text" }, /Too many requests text/],
    [
      "(b) 500 {message}",
      500,
      { message: "Failed to send verification email. Please try again later." },
      /Failed to send verification email\. Please try again later\./,
    ],
    ["(c) 429 legacy {error}", 429, { error: "Legacy error text" }, /Legacy error text/],
    [
      "(d) 200 success",
      200,
      { message: "Verification email sent. Please check your inbox." },
      /(verification )?(email|link) (has been )?sent/i,
    ],
  ];

  it.each(cases)("%s", async (_name, status, body, expected) => {
    const calls = installFetch(status, body);
    localStorage.setItem("onlyjobs_token", "jwt");
    mockPath = "/today";
    setLocation("/today", "");
    render(
      <ChakraProvider>
        <TodayPage />
      </ChakraProvider>
    );

    const btn = await waitFor(
      () => {
        const found = screen.queryAllByRole("button", { name: /resend|send/i });
        if (found.length === 0) throw new Error("no resend button in: " + document.body.textContent);
        return found[0];
      },
      { timeout: 4000 }
    );
    expect(calls).toHaveLength(0);
    if (status === 200) expect(document.body.textContent).not.toMatch(expected);

    fireEvent.click(btn);

    await waitFor(() => expect(document.body.textContent).toMatch(expected), { timeout: 4000 });
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("POST");
  }, 15000);
});
