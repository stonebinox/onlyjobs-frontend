import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { render, screen } from "@testing-library/react";
import { AnsweredQuestions } from "@/components/Dashboard/AnsweredQuestions";

const rows = [
  { id: "old", question: "Old Q", answer: "a", category: "c", mode: "text" as const, stale: true },
  { id: "new", question: "New Q", answer: "b", category: "c", mode: "text" as const },
];

describe("AnsweredQuestions stale badge", () => {
  it("flags only stale rows with 'Older question'", () => {
    render(
      <ChakraProvider>
        <AnsweredQuestions answeredQuestions={rows} changeCurrentQuestion={jest.fn()} />
      </ChakraProvider>
    );
    expect(screen.getAllByText("Older question")).toHaveLength(1);
    const oldRow = screen.getByText("Old Q").closest("button")!;
    const newRow = screen.getByText("New Q").closest("button")!;
    expect(oldRow).toHaveTextContent("Older question");
    expect(newRow).not.toHaveTextContent("Older question");
  });
});
