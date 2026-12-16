/**
 * onlyjobs-2lnp — adversarial: exactly one resend control on every DashboardLayout page
 * for an unverified user, none for a verified user. Real pages + real DashboardLayout.
 */
import React from "react";
import { render, screen, waitFor, act, cleanup } from "@testing-library/react";
import { ChakraProvider } from "@chakra-ui/react";

let mockUser: any;
const mockFns: Record<string, jest.Mock> = {};
const mockReturns = (name: string): any => {
  switch (name) {
    case "getUserProfile": return { ...mockUser };
    case "getUserName": return { name: "Test" };
    case "getWalletBalance": return 5;
    case "checkWalletBalance": return { balance: 5 };
    case "getMatches": case "getTracker": case "getChatConversations": case "searchSkills": return [];
    case "getAllJobs": return { jobs: [], total: 0 };
    case "getTransactions": return { transactions: [], total: 0 };
    case "getMatchCount": case "getAvailableJobsCount": case "getActiveUserCount": return 0;
    default: return {};
  }
};
const mockApi: any = new Proxy({}, {
  get: (_t, k: any) => {
    if (typeof k !== "string" || k === "then") return undefined;
    return (mockFns[k] ??= jest.fn(async () => mockReturns(k)));
  },
});
jest.mock("@/lib/apiClient", () => ({
  __esModule: true,
  createApiClient: () => mockApi,
}));

let mockPath = "/today";
const mockRouter: any = {
  push: jest.fn(() => Promise.resolve(true)),
  replace: jest.fn(() => Promise.resolve(true)),
  prefetch: jest.fn(() => Promise.resolve()),
  query: {},
  isReady: true,
  get pathname() { return mockPath; },
  get asPath() { return mockPath; },
  get route() { return mockPath; },
  events: { on: jest.fn(), off: jest.fn(), emit: jest.fn() },
};
jest.mock("next/router", () => ({
  __esModule: true,
  useRouter: () => mockRouter,
  default: mockRouter,
  withRouter: (C: any) => C,
}));
jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPath,
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock("next/head", () => ({ __esModule: true, default: () => null }));
let mockAuth: any;
jest.mock("@/contexts/AuthContext", () => ({
  AuthProvider: ({ children }: any) => children,
  useAuth: () => mockAuth,
}));
const mockGuide = {
  resetPageProgress: jest.fn(), guideProgress: {}, isLoading: false,
  markPageCompleted: jest.fn(), markPageSkipped: jest.fn(),
  shouldShowGuide: () => false, isPageCompleted: () => true, startGuide: jest.fn(),
};
jest.mock("@/contexts/GuideContext", () => ({
  GuideProvider: ({ children }: any) => children,
  useGuide: () => mockGuide,
}));
jest.mock("@/components/Guide/Guide", () => ({ __esModule: true, default: () => null, Guide: () => null }));
jest.mock("@/utils/analytics", () => new Proxy({ __esModule: true } as any, {
  get: (t: any, k: string) => (k in t ? t[k] : (t[k] = jest.fn())),
}));
jest.mock("react-joyride", () => ({ __esModule: true, default: () => null, STATUS: {}, EVENTS: {}, ACTIONS: {} }));

jest.mock("@react-pdf/renderer", () => new Proxy({ __esModule: true } as any, {
  get: (t: any, k: string) =>
    k in t ? t[k] : k === "StyleSheet" ? { create: (x: any) => x }
      : k === "Font" ? { register() {}, registerHyphenationCallback() {} }
      : k === "pdf" ? () => ({ toBlob: async () => new Blob() })
      : () => null,
}));

const PAGES: [string, () => React.ComponentType<any>][] = [
  ["/today", () => require("@/pages/today").default],
  ["/browse", () => require("@/pages/browse").default],
  ["/onboarding", () => require("@/pages/onboarding").default],
  ["/profile", () => require("@/pages/profile").default],
  ["/settings", () => require("@/pages/settings").default],
  ["/tracker", () => require("@/pages/tracker").default],
  ["/wallet", () => require("@/pages/wallet").default],
  ["/dashboard/jobs", () => require("@/pages/dashboard/jobs").default],
  ["/dashboard/candidates", () => require("@/pages/dashboard/candidates").default],
];

const RESEND = /re-?send|send (it )?again|send me a new link|send (a )?(new )?verification/i;
const controls = () => [
  ...screen.queryAllByRole("button", { name: RESEND, hidden: true }),
  ...screen.queryAllByRole("link", { name: RESEND, hidden: true }),
];

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false, media: query, onchange: null,
      addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
      dispatchEvent() { return false; },
    }),
  });
  const Obs = class {
    observe() {} unobserve() {} disconnect() {} takeRecords() { return []; }
  };
  (window as any).IntersectionObserver = Obs;
  (window as any).ResizeObserver = Obs;
  window.scrollTo = () => {};
  (global as any).fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
  for (const m of ["log", "warn", "info"] as const) jest.spyOn(console, m).mockImplementation(() => undefined);
});

function setup(path: string, isVerified: boolean) {
  mockPath = path;
  mockUser = {
    id: "u1", _id: "u1", name: "Test User", email: "t@example.test", isVerified,
    createdAt: new Date().toISOString(), currentLocation: "India", answeredQuestionsCount: 0,
    resume: { summary: "Engineer", skills: ["TS"], experience: ["Acme"], education: [], certifications: [], languages: [], projects: [], achievements: [], volunteerExperience: [], interests: [] },
    qna: [],
    preferences: { jobTypes: [], location: [], remoteOnly: false, minSalary: 0, industries: [], minScore: 60, matchingEnabled: true },
  };
  mockAuth = {
    isReady: true, isLoggedIn: true, isLoading: false, userId: "u1", token: "jwt", user: mockUser,
    logout: jest.fn(), login: jest.fn(),
  };
  localStorage.setItem("onlyjobs_token", "jwt");
  localStorage.setItem("onlyjobs_user_id", "u1");
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  Object.values(mockFns).forEach((f) => f.mockClear());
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
  });
});
afterEach(() => {
  cleanup();
  consoleErrorSpy.mockRestore();
  expect(actWarnings).toEqual([]);
});

const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 900));
  });

describe.each(PAGES)("%s", (path, load) => {
  it("unverified user sees exactly ONE resend control", async () => {
    setup(path, false);
    const Page = load();
    render(<ChakraProvider><Page /></ChakraProvider>);
    await waitFor(() => expect(controls().length).toBeGreaterThan(0), { timeout: 4000 });
    await settle(); // let any second, later-loading banner appear
    expect(controls().map((e) => e.outerHTML)).toHaveLength(1);
  }, 15000);

  it("verified user sees no resend control", async () => {
    setup(path, true);
    const Page = load();
    const { container } = render(<ChakraProvider><Page /></ChakraProvider>);
    await settle();
    expect(container.textContent!.length).toBeGreaterThan(0); // the page really rendered
    expect(controls()).toHaveLength(0);
  }, 15000);
});
