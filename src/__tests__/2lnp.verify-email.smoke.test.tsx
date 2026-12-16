import React from "react";
import { render, screen } from "@testing-library/react";
import { ChakraProvider } from "@chakra-ui/react";

jest.mock("next/router", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/components/Footer", () => ({ Footer: () => null }));
jest.mock("@/components/SEO", () => ({ SEO: () => null }));
jest.mock("@/utils/analytics", () => ({ setUserPersonProperties: jest.fn() }));
jest.mock("@/lib/apiClient", () => ({
  createApiClient: () => ({
    verifyInitialEmail: jest.fn().mockResolvedValue({ error: "Invalid or expired verification link" }),
    verifyEmailChange: jest.fn().mockResolvedValue({ error: "Invalid or expired verification link" }),
    getUserProfile: jest.fn().mockResolvedValue({ isVerified: false }),
    resendVerificationEmail: jest.fn(),
  }),
}));

import VerifyEmailPage from "@/pages/verify-email";

describe("2lnp verify-email smoke", () => {
  it("offers a new link to a signed-in unverified user after both verify calls fail", async () => {
    window.history.replaceState({}, "", "/verify-email?token=abc");
    localStorage.setItem("onlyjobs_token", "jwt");

    render(
      <ChakraProvider>
        <VerifyEmailPage />
      </ChakraProvider>
    );

    expect(await screen.findByRole("button", { name: "Send me a new link" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Go to Login" })).toBeNull();
  });
});
