import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { act, render, screen, waitFor, fireEvent } from "@testing-library/react";

const mockGetQuestion = jest.fn();
const mockGetAnsweredQuestions = jest.fn();
const mockPostAnswer = jest.fn();
const mockUploadAudio = jest.fn();
const mockSkipQuestion = jest.fn();

jest.mock("@/components/Dashboard/GenerateAnswer", () => ({ GenerateAnswer: () => null }));
jest.mock("@/lib/apiClient", () => ({
  __esModule: true,
  createApiClient: () => ({
    getQuestion: mockGetQuestion,
    postAnswer: mockPostAnswer,
    uploadAudio: mockUploadAudio,
    getAnsweredQuestions: mockGetAnsweredQuestions,
    skipQuestion: mockSkipQuestion,
  }),
}));

import { QADrawer } from "@/components/Dashboard/QADrawer";

const ui = (isOpen: boolean, props: Record<string, unknown> = {}) => (
  <ChakraProvider>
    <QADrawer isOpen={isOpen} onClose={jest.fn()} {...props} />
  </ChakraProvider>
);

const startAndAskQuestion = async () => {
  const start = await screen.findByRole("button", { name: /start conversation/i });
  await act(async () => { fireEvent.click(start); });
  await screen.findByText(/Dream job\?/);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAnsweredQuestions.mockResolvedValue([]);
  mockGetQuestion.mockResolvedValue({ questionId: "q1", question: "Dream job?" });
});

describe("QADrawer in-flight guard survives close/reopen", () => {
  it("does not allow a second concurrent submit after close + reopen while the first save is pending", async () => {
    let resolveFirst!: (v: { success: boolean }) => void;
    mockPostAnswer.mockImplementationOnce(
      () => new Promise((r) => { resolveFirst = r; })
    );
    mockPostAnswer.mockResolvedValue({ success: true });

    const { rerender } = render(ui(true));
    await startAndAskQuestion();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^type$/i })); });
    fireEvent.change(screen.getByPlaceholderText(/type your answer/i), { target: { value: "first" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /submit answer/i })); });
    expect(mockPostAnswer).toHaveBeenCalledTimes(1);

    // close, then reopen while the save is still pending
    rerender(ui(false));
    rerender(ui(true));
    await startAndAskQuestion();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^type$/i })); });
    fireEvent.change(screen.getByPlaceholderText(/type your answer/i), { target: { value: "second" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /submit answer/i })); });

    expect(mockPostAnswer).toHaveBeenCalledTimes(1);

    // once the first settles the guard is released
    await act(async () => { resolveFirst({ success: false }); });
    await waitFor(() => expect(screen.getByRole("button", { name: /submit answer/i })).toBeEnabled());
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /submit answer/i })); });
    expect(mockPostAnswer).toHaveBeenCalledTimes(2);
  });
});

describe("QADrawer voice submit", () => {
  const origMR = (global as any).MediaRecorder;
  const origMD = (navigator as any).mediaDevices;

  beforeEach(() => {
    class FakeRecorder {
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {}
      stop() {
        this.ondataavailable?.({ data: new Blob(["abc"], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }
    (global as any).MediaRecorder = FakeRecorder;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: jest.fn().mockResolvedValue({ getAudioTracks: () => [{ stop: jest.fn() }] }),
      },
    });
  });
  afterEach(() => {
    (global as any).MediaRecorder = origMR;
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: origMD });
  });

  it("uploads the recording once with the question id, then refreshes the answered list", async () => {
    mockUploadAudio.mockResolvedValue({ success: true });
    const onAnswerSaved = jest.fn();
    render(ui(true, { onAnswerSaved }));
    await startAndAskQuestion();
    const answeredCallsBefore = mockGetAnsweredQuestions.mock.calls.length;

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^speak$/i })); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /recording control/i })); });
    await screen.findByText(/Recording\.\.\./);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /recording control/i })); });
    const submit = screen.getByRole("button", { name: /submit audio/i });
    await waitFor(() => expect(submit).toBeEnabled());
    await act(async () => { fireEvent.click(submit); });

    await waitFor(() => expect(mockUploadAudio).toHaveBeenCalledTimes(1));
    expect(mockUploadAudio.mock.calls[0][1]).toBe("q1");
    expect(mockUploadAudio.mock.calls[0][0]).toBeInstanceOf(File);
    await waitFor(() =>
      expect(mockGetAnsweredQuestions.mock.calls.length).toBeGreaterThan(answeredCallsBefore)
    );
    await waitFor(() => expect(onAnswerSaved).toHaveBeenCalledTimes(1));
  });
});
