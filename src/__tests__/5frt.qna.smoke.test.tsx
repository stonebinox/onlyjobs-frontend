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

describe("profile Q&A card", () => {
  it("shows the card for a user with no resume and 0 answers, and opens the drawer", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 0 });
    renderProfile();

    const button = await screen.findByText("Answer questions");
    expect(
      screen.getByText(/Answers help us match you better/)
    ).toBeInTheDocument();
    expect(mockGetQuestion).not.toHaveBeenCalled();

    fireEvent.click(button);

    expect(await screen.findByText("Start conversation")).toBeInTheDocument();
    expect(screen.queryByText("Find my matches")).not.toBeInTheDocument();
  });

  it("shows count and both buttons when answers exist", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 3 });
    renderProfile();

    expect(await screen.findByText("3 answered")).toBeInTheDocument();
    expect(screen.getByText("View and edit answers")).toBeInTheDocument();
    expect(screen.getByText("Answer more")).toBeInTheDocument();
  });

  it("opens the drawer on ?qna=open, strips the query, and closing triggers no match call", async () => {
    mockSearch = "qna=open";
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 0 });
    renderProfile();

    expect(await screen.findByText("Start conversation")).toBeInTheDocument();
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/profile", undefined, { shallow: true })
    );

    fireEvent.click(screen.getByLabelText("Close"));
    await waitFor(() =>
      expect(screen.queryByText("Start conversation")).not.toBeInTheDocument()
    );
    expect(mockTriggerMatchForMe).not.toHaveBeenCalled();
  });

  it("renders skipped rows as Skipped with an Answer now action", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 0 });
    mockGetAnsweredQuestions.mockResolvedValue([
      { id: "q1", questionId: "q1", question: "Why us?", category: "c", answer: "", mode: "text", skipped: true, stale: false },
    ]);
    renderProfile();

    fireEvent.click(await screen.findByText("Answer questions"));

    expect(await screen.findByText("Skipped")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Answer now"));
    expect(await screen.findByText("QUESTION")).toBeInTheDocument();
  });

  it("shows an error, not a list, when answers come back as an error object", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 0 });
    mockGetAnsweredQuestions.mockResolvedValue({ error: "boom" });
    renderProfile();

    fireEvent.click(await screen.findByText("Answer questions"));

    expect(
      await screen.findByText("Couldn't load your answers - please try again.")
    ).toBeInTheDocument();
  });

  it("shows the completion state when no questions are left", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 0 });
    mockGetQuestion.mockResolvedValue(JSON.stringify({ questionId: null }));
    renderProfile();

    fireEvent.click(await screen.findByText("Answer questions"));
    fireEvent.click(await screen.findByText("Start conversation"));

    expect(
      await screen.findByText(/You've answered everything we have/)
    ).toBeInTheDocument();
  });

  it("shows a visible error for a 429-style error object from getQuestion", async () => {
    mockGetUserProfile.mockResolvedValue({ ...baseUser, answeredQuestionsCount: 0 });
    mockGetQuestion.mockResolvedValue({ error: "Too many requests, slow down." });
    renderProfile();

    fireEvent.click(await screen.findByText("Answer questions"));
    fireEvent.click(await screen.findByText("Start conversation"));

    expect(await screen.findByText("Too many requests, slow down.")).toBeInTheDocument();
  });
});
