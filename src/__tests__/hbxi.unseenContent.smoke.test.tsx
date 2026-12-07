import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ChakraProvider } from "@chakra-ui/react";
import { GenerateAnswer } from "@/components/Dashboard/GenerateAnswer";

const mockCreateAnswer = jest.fn();
const mockHistory = jest.fn();
jest.mock("@/lib/apiClient", () => ({
  createApiClient: () => ({
    createAnswer: (...args: unknown[]) => mockCreateAnswer(...args),
    getMatchQnAHistory: (...args: unknown[]) => mockHistory(...args),
  }),
}));

describe("hbxi smoke: GenerateAnswer", () => {
  it("shows the notice, focuses the notes box and sends the notes", async () => {
    mockCreateAnswer
      .mockResolvedValueOnce({ success: false, code: "UNSEEN_CONTENT", reference: "https://a.io/x" })
      .mockResolvedValueOnce({ success: true, answer: "Done" });
    render(
      <ChakraProvider>
        <GenerateAnswer />
      </ChakraProvider>
    );
    fireEvent.change(screen.getByPlaceholderText("Paste your question here"), {
      target: { value: "Summarize https://a.io/x" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    const notes = await screen.findByLabelText("Your take on https://a.io/x");
    await waitFor(() => expect(notes).toHaveFocus());
    expect(screen.getByTestId("unseen-content-notice")).toBeInTheDocument();

    fireEvent.change(notes, { target: { value: "It is about caching" } });
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    expect(await screen.findByText("Done")).toBeInTheDocument();
    expect(mockCreateAnswer.mock.calls[1][4]).toBe("It is about caching");
    expect(screen.queryByTestId("unseen-content-notice")).not.toBeInTheDocument();
  });

  it("cautions on flagged history items only", async () => {
    const item = { answer: "a", createdAt: "", updatedAt: "" };
    mockHistory.mockResolvedValue({
      success: true,
      qnaHistory: [
        { ...item, _id: "qna-0", question: "Summarize https://a.io/x", unseenContent: true },
        { ...item, _id: "qna-1", question: "Why us?", unseenContent: false },
      ],
    });
    render(
      <ChakraProvider>
        <GenerateAnswer jobResultId="m1" />
      </ChakraProvider>
    );

    await screen.findByText("Previous Q&A (2)");
    const cautions = screen.getAllByTestId("qa-history-unseen-caution");
    expect(cautions).toHaveLength(1);
    expect(cautions[0]).toHaveTextContent(
      "This question points to content the assistant couldn't open. Check this answer against it before you submit."
    );
  });
});
