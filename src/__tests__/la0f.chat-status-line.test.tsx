/**
 * onlyjobs-la0f item 10: while the AI is working, the job chat shows "Looking through your profile..."
 * next to the spinner, and the status line goes away once the reply arrives.
 *
 * Mock harness copied from 78n.jobchat.smoke.test.tsx (Chakra + apiClient mocks).
 */
// ─── Mock control variables ────────────────────────────────────────────────────
let mockCreateOrGetJobConversation: jest.Mock;
let mockSendChatMessage: jest.Mock;

// ─── Mocks ────────────────────────────────────────────────────────────────────

jest.mock("@/lib/apiClient", () => ({
  __esModule: true,
  createApiClient: () => ({
    createOrGetJobConversation: (...args: any[]) =>
      mockCreateOrGetJobConversation(...args),
    sendChatMessage: (...args: any[]) => mockSendChatMessage(...args),
  }),
}));

jest.mock("react-icons/fi", () => ({
  FiSend: () => null,
  FiX: () => null,
}));

// Chakra UI — same comprehensive mock as other smoke tests
jest.mock("@chakra-ui/react", () => {
  const React = require("react");
  const cache: Record<string, any> = {};
  const makeEl = (tag: string) => {
    if (cache[tag]) return cache[tag];
    const C = React.forwardRef(
      (
        {
          children,
          onClick,
          type,
          disabled,
          isDisabled,
          "aria-label": al,
          href,
          role,
          onChange,
          onKeyDown,
          value,
          placeholder,
          dangerouslySetInnerHTML,
          ...rest
        }: any,
        ref: any
      ) =>
        // eslint-disable-next-line react/no-danger-with-children
        React.createElement(
          tag,
          {
            ref,
            onClick,
            type,
            disabled: disabled || isDisabled,
            "aria-label": al,
            href,
            role,
            onChange,
            onKeyDown,
            value,
            placeholder,
            dangerouslySetInnerHTML,
          },
          dangerouslySetInnerHTML ? undefined : children
        )
    );
    C.displayName = tag;
    cache[tag] = C;
    return C;
  };
  const known: Record<string, any> = {
    __esModule: true,
    ChakraProvider: ({ children }: any) =>
      React.createElement(React.Fragment, null, children),
    Box: makeEl("div"),
    Flex: makeEl("div"),
    VStack: makeEl("div"),
    HStack: makeEl("div"),
    Text: makeEl("span"),
    Heading: makeEl("h3"),
    Button: ({ children, onClick, isDisabled, disabled, size, variant, colorScheme, ...rest }: any) =>
      React.createElement(
        "button",
        { onClick, disabled: isDisabled || disabled },
        children
      ),
    IconButton: ({ "aria-label": al, onClick, isDisabled, disabled, children }: any) =>
      React.createElement(
        "button",
        { "aria-label": al, onClick, disabled: isDisabled || disabled },
        children ?? null
      ),
    Input: ({ onChange, onKeyDown, value, placeholder, isDisabled, disabled }: any) =>
      React.createElement("input", {
        onChange,
        onKeyDown,
        value,
        placeholder,
        disabled: isDisabled || disabled,
        "data-testid": "chat-input",
      }),
    Divider: () => React.createElement("hr"),
    Spinner: () =>
      React.createElement("div", { role: "status", "aria-label": "Loading" }),
    Alert: makeEl("div"),
    AlertIcon: () => null,
    AlertTitle: makeEl("span"),
    AlertDescription: makeEl("span"),
    useColorModeValue: (light: any) => light,
    useDisclosure: () => {
      const [isOpen, setIsOpen] = React.useState(false);
      return {
        isOpen,
        onOpen: () => setIsOpen(true),
        onClose: () => setIsOpen(false),
      };
    },
    useToast: () => jest.fn(),
    useBreakpointValue: (vals: any) => {
      if (vals && typeof vals === "object") {
        return vals.base ?? vals.sm ?? vals.md ?? Object.values(vals)[0];
      }
      return vals;
    },
    extendTheme: (t: any) => t,
  };
  return new Proxy(known, {
    get(target, prop) {
      if (prop in target) return Reflect.get(target, prop);
      if (typeof prop === "string") {
        if (prop.startsWith("use")) {
          if (!cache[`hook:${prop}`]) cache[`hook:${prop}`] = () => ({});
          return cache[`hook:${prop}`];
        }
        return makeEl("div");
      }
      return Reflect.get(target, prop);
    },
  });
});

// ─── Imports (after jest.mock declarations) ────────────────────────────────────

import React from "react";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import { JobChatSection } from "@/components/Dashboard/JobChatSection";

// ─── Setup ────────────────────────────────────────────────────────────────────

const CONV_ID = "conv-la0f";

beforeEach(() => {
  mockCreateOrGetJobConversation = jest.fn().mockResolvedValue({ conversationId: CONV_ID, messages: [] });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("JobChatSection status line while waiting for the AI", () => {
  it("shows 'Looking through your profile...' while the reply is pending, and removes it when the reply lands", async () => {
    let resolveSend: (v: unknown) => void = () => {};
    mockSendChatMessage = jest.fn().mockReturnValue(new Promise((res) => { resolveSend = res; }));

    render(<JobChatSection matchId="match-1" />);
    await waitFor(() => expect(mockCreateOrGetJobConversation).toHaveBeenCalled());
    expect(screen.queryByText("Looking through your profile...")).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId("chat-input"), { target: { value: "Do I have healthcare experience?" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    });

    expect(await screen.findByText("Looking through your profile...")).toBeInTheDocument();

    await act(async () => {
      resolveSend({ reply: "Yes - Clinic Bridge.", conversationId: CONV_ID });
    });

    await screen.findByText("Yes - Clinic Bridge.");
    expect(screen.queryByText("Looking through your profile...")).not.toBeInTheDocument();
  });

  it("also clears the status line when the send fails", async () => {
    mockSendChatMessage = jest.fn().mockRejectedValue(new Error("Network error"));

    render(<JobChatSection matchId="match-1" />);
    await waitFor(() => expect(mockCreateOrGetJobConversation).toHaveBeenCalled());

    fireEvent.change(screen.getByTestId("chat-input"), { target: { value: "hello" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    });

    await screen.findByText("Network error");
    expect(screen.queryByText("Looking through your profile...")).not.toBeInTheDocument();
  });
});
