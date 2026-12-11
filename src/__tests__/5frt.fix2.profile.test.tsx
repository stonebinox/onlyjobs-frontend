import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";

const mockReplace = jest.fn();
let mockSearch = "";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => "/profile",
  useSearchParams: () => new URLSearchParams(mockSearch),
}));
jest.mock("next/router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), query: {} }),
}));
jest.mock("next/head", () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@/components/Layout/DashboardLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@/components/Guide/Guide", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/Dashboard/GenerateAnswer", () => ({ GenerateAnswer: () => null }));
jest.mock("@/utils/analytics", () => ({ setUserPersonProperties: jest.fn() }));
jest.mock("@/components/Profile/CVDocument", () => ({ CVDocument: () => null }));
jest.mock("@react-pdf/renderer", () => ({ PDFDownloadLink: () => null }));

const mockGetUserProfile = jest.fn();
const mockGetQuestion = jest.fn();
const mockGetAnsweredQuestions = jest.fn();
const mockTriggerMatchForMe = jest.fn();

jest.mock("@/lib/apiClient", () => ({
  __esModule: true,
  createApiClient: () => ({
    getUserProfile: mockGetUserProfile,
    updateUserProfile: jest.fn(),
    uploadCV: jest.fn(),
    getQuestion: mockGetQuestion,
    postAnswer: jest.fn(),
    uploadAudio: jest.fn(),
    skipQuestion: jest.fn(),
    getAnsweredQuestions: mockGetAnsweredQuestions,
    triggerMatchForMe: mockTriggerMatchForMe,
  }),
}));

import ProfilePage from "@/pages/profile";

const baseUser = {
  id: "u1",
  name: "Test User",
  email: "t@example.com",
  phone: null,
  resume: null,
  preferences: null,
};

const renderProfile = () =>
  render(
    <ChakraProvider>
      <ProfilePage />
    </ChakraProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockSearch = "";
  mockGetQuestion.mockResolvedValue(null);
  mockGetAnsweredQuestions.mockResolvedValue([]);
});

describe("profile Q&A card skipped count", () => {
  it("shows answered and skipped counts together", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 3, skippedQuestionsCount: 2 });
    renderProfile();
    expect(await screen.findByText("3 answered, 2 skipped")).toBeInTheDocument();
  });

  it("keeps answered-only copy when nothing is skipped", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 3, skippedQuestionsCount: 0 });
    renderProfile();
    expect(await screen.findByText("3 answered")).toBeInTheDocument();
    expect(screen.queryByText(/skipped/)).not.toBeInTheDocument();
  });

  it("with 0 answered and 2 skipped shows the default line plus '2 skipped'", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 0, skippedQuestionsCount: 2 });
    renderProfile();
    expect(await screen.findByText(/Answers help us match you better/)).toBeInTheDocument();
    expect(screen.getByText("2 skipped")).toBeInTheDocument();
  });

  it("zero answered and zero skipped shows no skipped text", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 0, skippedQuestionsCount: 0 });
    renderProfile();
    await screen.findByText(/Answers help us match you better/);
    expect(screen.queryByText(/skipped/)).not.toBeInTheDocument();
  });
});
