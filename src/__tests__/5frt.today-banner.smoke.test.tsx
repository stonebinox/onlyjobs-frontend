import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";

const mockPush = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
  usePathname: () => "/today",
  useSearchParams: () => new URLSearchParams(""),
}));
jest.mock("next/router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), query: {} }),
}));
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ children, href }: any) => React.createElement("a", { href }, children),
}));
jest.mock("@/components/Layout/DashboardLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@/components/SEO", () => ({ SEO: () => null }));
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isLoggedIn: true, isReady: true, userId: "u1", token: "t" }),
}));
jest.mock("@/hooks/useApplyReturnPrompt", () => ({
  useApplyReturnPrompt: () => ({ registerPending: jest.fn(), prompt: null }),
}));
jest.mock("@/lib/metaPixel", () => ({ trackPixelCustomEvent: jest.fn() }));

const mockGetUserProfile = jest.fn();

jest.mock("@/lib/apiClient", () => ({
  __esModule: true,
  createApiClient: () =>
    new Proxy(
      {
        getUserProfile: (...a: any[]) => mockGetUserProfile(...a),
        getMatches: jest.fn().mockResolvedValue([]),
        checkWalletBalance: jest.fn().mockResolvedValue({ balance: 10 }),
        getOutOfCreditPreview: jest.fn().mockResolvedValue({ shouldShow: false }),
      } as Record<string, any>,
      { get: (t, p: string) => t[p] ?? jest.fn().mockResolvedValue([]) }
    ),
}));

import TodayPage from "@/pages/today";

const user = (answeredQuestionsCount: number | undefined) => ({
  id: "u1",
  name: "T",
  email: "t@example.com",
  phone: null,
  currentLocation: "London",
  resume: null,
  preferences: null,
  isVerified: true,
  answeredQuestionsCount,
});

const renderToday = () =>
  render(
    <ChakraProvider>
      <TodayPage />
    </ChakraProvider>
  );

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
    }),
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
});

describe("today Q&A banner and empty-state link", () => {
  it("shows the banner for 0 answers and navigates to /profile?qna=open", async () => {
    mockGetUserProfile.mockResolvedValue(user(0));
    renderToday();

    fireEvent.click(await screen.findByText("Start Q&A"));
    expect(mockPush).toHaveBeenCalledWith("/profile?qna=open");
  });

  it("dismissal hides the banner and persists in localStorage", async () => {
    mockGetUserProfile.mockResolvedValue(user(0));
    renderToday();

    fireEvent.click(await screen.findByText("Dismiss"));
    await waitFor(() =>
      expect(screen.queryByText("Start Q&A")).not.toBeInTheDocument()
    );
    expect(localStorage.getItem("onlyjobs_qna_banner_dismissed:u1")).toBe("1");
  });

  it("does not show the banner when the user has answers", async () => {
    mockGetUserProfile.mockResolvedValue(user(2));
    renderToday();

    await screen.findByText(/No new matches right now/);
    expect(screen.queryByText("Start Q&A")).not.toBeInTheDocument();
  });

  it("empty state links Q&A to /profile?qna=open", async () => {
    mockGetUserProfile.mockResolvedValue(user(2));
    renderToday();

    const text = await screen.findByText(/No new matches right now/);
    const link = text.querySelector("a[href='/profile?qna=open']");
    expect(link).not.toBeNull();
  });
});
