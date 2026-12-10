/**
 * onlyjobs-la0f R11 - while a chat message is pending, the floating chat widget and the per-job chat
 * both show "Looking through your profile..." and it disappears when the reply arrives.
 * Only the public module paths are known (no props/DOM contract was supplied), so the harness drives
 * the UI generically: find a textbox, type, submit, and observe text.
 */
import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";

jest.mock("next/router", () => ({
  useRouter: () => ({ push: jest.fn(), pathname: "/", query: {}, asPath: "/", replace: jest.fn(), events: { on: jest.fn(), off: jest.fn() } }),
}));

const STATUS = "Looking through your profile...";
let resolveChat: (v: any) => void;

beforeAll(() => {
  if (!window.matchMedia)
    (window as any).matchMedia = (q: string) => ({ matches: false, media: q, onchange: null, addListener: jest.fn(), removeListener: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn() });
  (Element.prototype as any).scrollIntoView = jest.fn();
});

beforeEach(() => {
  localStorage.setItem("onlyjobs_token", "tok");
  (global as any).fetch = jest.fn((url: string, init?: any) => {
    const method = (init?.method || "GET").toUpperCase();
    if (process.env.LA0F_DEBUG) console.log("FETCH", method, url, init?.body);
    if (method === "POST" && /\/chat$/.test(String(url).split("?")[0])) {
      return new Promise((res) => {
        resolveChat = () =>
          res({ ok: true, status: 200, json: async () => ({ reply: "REPLY-ARRIVED", conversationId: "c1" }), text: async () => "" });
      });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => ({ _id: "c1", id: "c1", conversationId: "c1", conversations: [], messages: [], conversation: { _id: "c1", id: "c1", messages: [] } }), text: async () => "" });
  });
});

async function driveAndCheck(el: React.ReactElement) {
  render(<ChakraProvider>{el}</ChakraProvider>);
  // open launcher if there is one
  const launcher = screen.queryAllByRole("button").find((b) => /chat|ask|assistant|open/i.test(b.getAttribute("aria-label") || b.textContent || ""));
  if (launcher && !screen.queryByRole("textbox")) fireEvent.click(launcher);
  const box = await waitFor(() => screen.getAllByRole("textbox")[0]);
  fireEvent.change(box, { target: { value: "hello there" } });
  fireEvent.keyDown(box, { key: "Enter", code: "Enter", charCode: 13 });
  const send = screen.queryAllByRole("button").find((b) => /send/i.test(b.getAttribute("aria-label") || b.textContent || ""));
  if (send && !(global as any).fetch.mock.calls.some((c: any[]) => /\/chat$/.test(String(c[0])) && (c[1]?.method || "").toUpperCase() === "POST")) fireEvent.click(send);
  await waitFor(() => expect(screen.getByText(STATUS)).toBeInTheDocument());
  await act(async () => {
    resolveChat(null);
  });
  await waitFor(() => expect(screen.queryByText(STATUS)).not.toBeInTheDocument());
}

describe("R11 status line", () => {
  it("floating ChatWidget shows the status line while pending and removes it when the reply arrives", async () => {
    const mod = require("../components/Chat/ChatWidget");
    const C = mod.default || mod.ChatWidget;
    await driveAndCheck(<C />);
  });

  it("per-job JobChatSection shows the status line while pending and removes it when the reply arrives", async () => {
    const mod = require("../components/Dashboard/JobChatSection");
    const C = mod.default || mod.JobChatSection;
    await driveAndCheck(<C matchId="m1" jobId="j1" jobTitle="Engineer" company="Acme" />);
  });
});
