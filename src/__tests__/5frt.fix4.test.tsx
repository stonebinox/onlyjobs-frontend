import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { render, screen } from "@testing-library/react";
import { AnsweredQuestions } from "@/components/Dashboard/AnsweredQuestions";

const rows = [
  { id: "s-old", question: "Skipped Old Q", answer: "", category: "c", mode: "text" as const, skipped: true, stale: true },
  { id: "s-new", question: "Skipped New Q", answer: "", category: "c", mode: "text" as const, skipped: true },
];

describe("AnsweredQuestions stale badge on skipped rows", () => {
  it("shows 'Older question' only on stale skipped rows", () => {
    render(
      <ChakraProvider>
        <AnsweredQuestions answeredQuestions={rows} changeCurrentQuestion={jest.fn()} />
      </ChakraProvider>
    );
    expect(screen.getAllByText("Older question")).toHaveLength(1);
    const oldRow = screen.getByText("Skipped Old Q").parentElement!;
    const newRow = screen.getByText("Skipped New Q").parentElement!;
    expect(oldRow).toHaveTextContent("Older question");
    expect(oldRow).toHaveTextContent("Skipped");
    expect(newRow).not.toHaveTextContent("Older question");
  });
});
