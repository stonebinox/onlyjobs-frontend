import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { act, render, screen, waitFor, fireEvent, within } from "@testing-library/react";

let mockSearch = "qna=open";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => "/profile",
  useSearchParams: () => new URLSearchParams(mockSearch),
}));
jest.mock("next/router", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), query: {} }),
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
const mockSkipQuestion = jest.fn();
const mockPostAnswer = jest.fn();

jest.mock("@/lib/apiClient", () => {
  const actual = jest.requireActual("@/lib/apiClient");
  return {
    __esModule: true,
    ...actual,
    createApiClient: () => ({
      getUserProfile: mockGetUserProfile,
      updateUserProfile: jest.fn(),
      uploadCV: jest.fn(),
      getQuestion: mockGetQuestion,
      postAnswer: mockPostAnswer,
      uploadAudio: jest.fn(),
      skipQuestion: mockSkipQuestion,
      getAnsweredQuestions: mockGetAnsweredQuestions,
      triggerMatchForMe: jest.fn(),
    }),
  };
});

import ProfilePage from "@/pages/profile";
import { QADrawer } from "@/components/Dashboard/QADrawer";

const actualApi = jest.requireActual("@/lib/apiClient");

const baseUser = {
  id: "u1",
  name: "Test User",
  email: "t@example.com",
  phone: null,
  resume: null,
  preferences: null,
};

const dialog = () => screen.getByRole("dialog");

const renderProfile = () =>
  render(
    <ChakraProvider>
      <ProfilePage />
    </ChakraProvider>
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockSearch = "qna=open";
});

describe("profile Q&A card skipped count refreshes from the drawer", () => {
  it("skipping a question re-fetches the profile and updates the card's skipped count", async () => {
    mockGetUserProfile
      .mockResolvedValueOnce({ ...baseUser, answeredQuestionsCount: 3, skippedQuestionsCount: 1 })
      .mockResolvedValue({ ...baseUser, answeredQuestionsCount: 3, skippedQuestionsCount: 2 });
    mockGetAnsweredQuestions.mockResolvedValue([]);
    mockGetQuestion
      .mockResolvedValueOnce({ questionId: "q1", question: "First question?" })
      .mockResolvedValue(null);
    mockSkipQuestion.mockResolvedValue({ success: true });

    renderProfile();
    await waitFor(() => expect(dialog()).toBeInTheDocument());
    expect(await screen.findByText("3 answered, 1 skipped")).toBeInTheDocument();
    const callsBefore = mockGetUserProfile.mock.calls.length;

    const start = within(dialog()).queryByRole("button", { name: /start conversation/i });
    if (start) await act(async () => { fireEvent.click(start); });

    await screen.findByText(/First question\?/);
    await act(async () => {
      fireEvent.click(within(dialog()).getByRole("button", { name: /skip question/i }));
    });

    await waitFor(() => expect(mockSkipQuestion).toHaveBeenCalledWith("q1"));
    await waitFor(() => expect(mockGetUserProfile.mock.calls.length).toBeGreaterThan(callsBefore));
    expect(await screen.findByText("3 answered, 2 skipped")).toBeInTheDocument();
  });

  it("answering a skipped row drops the skipped count on the card", async () => {
    mockGetUserProfile
      .mockResolvedValueOnce({ ...baseUser, answeredQuestionsCount: 3, skippedQuestionsCount: 2 })
      .mockResolvedValue({ ...baseUser, answeredQuestionsCount: 4, skippedQuestionsCount: 1 });
    mockGetAnsweredQuestions.mockResolvedValue([
      { id: "s1", question: "Skipped one?", answer: "", category: "c", mode: "text", skipped: true },
    ]);
    mockGetQuestion.mockResolvedValue(null);
    mockPostAnswer.mockResolvedValue({ success: true });

    renderProfile();
    await waitFor(() => expect(dialog()).toBeInTheDocument());
    expect(await screen.findByText("3 answered, 2 skipped")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(await within(dialog()).findByRole("button", { name: /answer now/i }));
    });
    const typeBtn = within(dialog()).queryByRole("button", { name: /^type$/i });
    if (typeBtn) await act(async () => { fireEvent.click(typeBtn); });
    const box = await waitFor(() => within(dialog()).getAllByRole("textbox")[0]);
    fireEvent.change(box, { target: { value: "late answer" } });
    const submit = within(dialog())
      .getAllByRole("button")
      .find((b) => /^(submit|save|send)/i.test((b.textContent || "").trim()))!;
    await act(async () => { fireEvent.click(submit); });

    await waitFor(() => expect(mockPostAnswer).toHaveBeenCalledWith("late answer", "s1", expect.anything()));
    expect(await screen.findByText("4 answered, 1 skipped")).toBeInTheDocument();
  });
});

describe("QADrawer calls onAnswerSaved after a successful skip", () => {
  it("fires onAnswerSaved once on skip success and not on skip failure", async () => {
    const onAnswerSaved = jest.fn();
    mockGetAnsweredQuestions.mockResolvedValue([]);
    mockGetQuestion.mockResolvedValue({ questionId: "q1", question: "Q one?" });
    mockSkipQuestion.mockResolvedValueOnce({ error: "nope" });
    render(
      <ChakraProvider>
        <QADrawer isOpen onClose={jest.fn()} onAnswerSaved={onAnswerSaved} />
      </ChakraProvider>
    );
    const start = await screen.findByRole("button", { name: /start conversation/i });
    await act(async () => { fireEvent.click(start); });
    await screen.findByText(/Q one\?/);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /skip question/i }));
    });
    await waitFor(() => expect(mockSkipQuestion).toHaveBeenCalledTimes(1));
    expect(onAnswerSaved).not.toHaveBeenCalled();

    mockSkipQuestion.mockResolvedValueOnce({ success: true });
    mockGetQuestion.mockResolvedValueOnce({ questionId: "q2", question: "Q two?" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /skip question/i }));
    });
    await waitFor(() => expect(mockSkipQuestion).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onAnswerSaved).toHaveBeenCalledTimes(1));
  });
});

describe("apiClient error-body parsing (real client, mocked fetch)", () => {
  const origFetch = global.fetch;
  beforeEach(() => {
    localStorage.setItem("onlyjobs_token", "t");
    process.env.NEXT_PUBLIC_API_URL = "http://api.test";
  });
  afterEach(() => {
    global.fetch = origFetch;
  });

  const respond = (status: number, body: string, json: boolean) => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status,
      json: async () => {
        if (!json) throw new SyntaxError("Unexpected token < in JSON at position 0");
        return JSON.parse(body);
      },
    }) as unknown as typeof fetch;
  };

  it("getQuestion: non-ok non-JSON body does not leak the parser message", async () => {
    respond(502, "<html>Bad Gateway</html>", false);
    const result = await actualApi.createApiClient().getQuestion();
    expect(JSON.stringify(result ?? null)).not.toMatch(/Unexpected token|JSON/i);
  });

  it("getQuestion non-JSON error renders the drawer's generic message", async () => {
    respond(502, "<html>Bad Gateway</html>", false);
    const real = actualApi.createApiClient();
    mockGetAnsweredQuestions.mockResolvedValue([]);
    mockGetQuestion.mockImplementation(real.getQuestion);
    render(
      <ChakraProvider>
        <QADrawer isOpen onClose={jest.fn()} />
      </ChakraProvider>
    );
    const start = await screen.findByRole("button", { name: /start conversation/i });
    await act(async () => { fireEvent.click(start); });
    expect(await screen.findByText("Couldn't load a question - please try again.")).toBeInTheDocument();
  });

  it("getQuestion: 429 JSON {message} is passed through to the drawer", async () => {
    respond(429, JSON.stringify({ message: "Too many requests, slow down" }), true);
    const real = actualApi.createApiClient();
    mockGetAnsweredQuestions.mockResolvedValue([]);
    mockGetQuestion.mockImplementation(real.getQuestion);
    render(
      <ChakraProvider>
        <QADrawer isOpen onClose={jest.fn()} />
      </ChakraProvider>
    );
    const start = await screen.findByRole("button", { name: /start conversation/i });
    await act(async () => { fireEvent.click(start); });
    expect(await screen.findByText("Too many requests, slow down")).toBeInTheDocument();
  });

  it.each([
    ["postAnswer", (c: any) => c.postAnswer("a", "q1")],
    ["uploadAudio", (c: any) => c.uploadAudio(new File(["x"], "a.webm"), "q1")],
    ["getAnsweredQuestions", (c: any) => c.getAnsweredQuestions()],
    ["skipQuestion", (c: any) => c.skipQuestion("q1")],
  ])("%s: non-JSON error body yields a non-parser message; JSON message passes through", async (_n, call) => {
    respond(500, "<html>oops</html>", false);
    const bad = await call(actualApi.createApiClient());
    expect(typeof bad.error).toBe("string");
    expect(bad.error).not.toMatch(/Unexpected token|JSON/i);

    respond(429, JSON.stringify({ message: "Rate limited" }), true);
    const ok = await call(actualApi.createApiClient());
    expect(ok.error).toBe("Rate limited");
  });
});
