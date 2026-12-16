import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  Badge,
  Box,
  Button,
  Card,
  CardBody,
  Container,
  Flex,
  Heading,
  HStack,
  Spinner,
  Text,
  VStack,
  useColorModeValue,
} from "@chakra-ui/react";
import { FiCheckCircle, FiXCircle } from "react-icons/fi";

import { createApiClient } from "@/lib/apiClient";
import { setUserPersonProperties } from "@/utils/analytics";
import { Footer } from "@/components/Footer";
import { SEO } from "@/components/SEO";

const VERIFY_TIMEOUT_MS = 15_000;

const VerifyEmailPage = () => {
  const router = useRouter();
  const { verifyEmailChange, verifyInitialEmail, getUserProfile, resendVerificationEmail } =
    createApiClient();
  const [status, setStatus] = useState<"loading" | "pending" | "success" | "error">(
    "loading"
  );
  const [message, setMessage] = useState<string>("");
  const [isEmailChange, setIsEmailChange] = useState<boolean>(false);
  // Resolved on every error path; null keeps the generic error state
  const [recovery, setRecovery] = useState<
    "checking" | "signed-out" | "verified" | "unverified" | null
  >(null);
  const [isResending, setIsResending] = useState(false);
  const [resendResult, setResendResult] = useState<string>("");
  const cardBg = useColorModeValue("white", "gray.800");
  const textColor = useColorModeValue("gray.700", "gray.200");
  const bgColor = useColorModeValue("gray.50", "gray.900");

  const hasRun = useRef(false);

  const hasSession = () => {
    try {
      return !!localStorage.getItem("onlyjobs_token");
    } catch {
      return false;
    }
  };

  const resolveRecovery = async () => {
    if (!hasSession()) {
      setRecovery("signed-out");
      return;
    }
    setRecovery("checking");
    try {
      const profile = await getUserProfile();
      if (profile && !("error" in profile)) {
        setRecovery(profile.isVerified ? "verified" : "unverified");
        return;
      }
    } catch {
      // fall through
    }
    // A 401 clears the stored token, which means the visitor is signed out
    setRecovery(hasSession() ? null : "signed-out");
  };

  const showError = (errorMessage: string) => {
    setStatus("error");
    setMessage(errorMessage);
    void resolveRecovery();
  };

  useEffect(() => {
    if (hasRun.current) return;
    hasRun.current = true;

    const token = new URLSearchParams(window.location.search).get("token");

    if (!token) {
      showError("Verification token is missing from the URL.");
      return;
    }

    const controller = new AbortController();
    const TIMEOUT_MSG =
      "Verification timed out — the link may be invalid or the server is slow. Please try again or request a new verification link.";

    // A pending call may never settle, so the timer itself shows the error;
    // once aborted, any late settlement is ignored.
    const timeoutId = setTimeout(() => {
      controller.abort();
      showError(TIMEOUT_MSG);
    }, VERIFY_TIMEOUT_MS);

    const doVerify = async () => {
      setStatus("pending");
      setMessage("Verifying your email...");

      try {
        const initialResponse = await verifyInitialEmail(token, controller.signal);

        if (controller.signal.aborted) return;

        if (!initialResponse.error) {
          clearTimeout(timeoutId);
          setStatus("success");
          setMessage("Your email has been verified successfully! You can now receive job matches.");
          setIsEmailChange(false);
          try {
            if (localStorage.getItem("onlyjobs_token")) {
              const freshUser = await getUserProfile();
              if (freshUser && !("error" in freshUser)) {
                setUserPersonProperties(freshUser);
              }
            }
          } catch {
            // best-effort — must not break verification success
          }
          return;
        }

        const changeResponse = await verifyEmailChange(token, controller.signal);
        clearTimeout(timeoutId);

        if (controller.signal.aborted) return;

        if (changeResponse.error) {
          showError(changeResponse.error);
        } else {
          setStatus("success");
          setMessage("Your email has been updated successfully. Please sign in with your new email.");
          setIsEmailChange(true);
        }
      } catch (err: unknown) {
        clearTimeout(timeoutId);
        if (controller.signal.aborted) return;
        void err;
        showError("An unexpected error occurred during verification. Please try again or request a new verification link.");
      }
    };

    doVerify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoToLogin = () => {
    if (recovery === "signed-out") {
      try {
        sessionStorage.setItem("onlyjobs_returnTo", "/today");
      } catch {
        // the query param below is enough
      }
      router.push(`/?returnTo=${encodeURIComponent("/today")}`);
      return;
    }
    router.push("/");
  };

  const handleResend = async () => {
    setIsResending(true);
    setResendResult("");
    try {
      const response = await resendVerificationEmail();
      setResendResult(
        response.error || response.message || "Verification email sent. Please check your inbox."
      );
    } catch {
      setResendResult("Failed to resend verification email. Please try again later.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <>
      <SEO
        title="Verify Email"
        description="Verify your email address for OnlyJobs"
        noindex
      />
      <Box minH="100vh" bg={bgColor}>
      {/* Simple header */}
      <Box
        bg={useColorModeValue("brand.900", "brand.900")}
        px={4}
        color="white"
      >
        <Container maxW="container.xl">
          <Flex h={16} alignItems={"center"} justifyContent={"space-between"}>
            <HStack spacing={2}>
              <Heading size="md">OnlyJobs</Heading>
              <Badge colorScheme="orange" fontSize="0.7em" px={2} py={0.5}>
                BETA
              </Badge>
            </HStack>
          </Flex>
        </Container>
      </Box>

      {/* Main content */}
      <Container maxW="container.sm" py={20}>
        <VStack spacing={6} align="center" justify="center">
          <Card bg={cardBg} shadow="md" w="100%">
            <CardBody py={8} px={6}>
              <VStack spacing={5} align="center" textAlign="center">
                <Heading size="md">
                  {isEmailChange ? "Email Change Verification" : "Email Verification"}
                </Heading>

                {status === "loading" && (
                  <>
                    <Spinner size="lg" color="blue.500" />
                    <Text color={textColor}>Loading...</Text>
                  </>
                )}

                {status === "pending" && (
                  <>
                    <Spinner size="lg" color="blue.500" />
                    <Text color={textColor}>{message}</Text>
                  </>
                )}

                {status === "success" && (
                  <>
                    <Box color="green.500">
                      <FiCheckCircle size={48} />
                    </Box>
                    <Text color={textColor}>{message}</Text>
                    <Button colorScheme="blue" onClick={handleGoToLogin}>
                      {isEmailChange ? "Sign In with New Email" : "Go to Login"}
                    </Button>
                  </>
                )}

                {status === "error" && (
                  <>
                    <Box color="red.500">
                      <FiXCircle size={48} />
                    </Box>
                    {recovery === "verified" ? (
                      <>
                        <Text color={textColor}>
                          Your email is already verified. If you were changing your email address, this link is no longer valid - request a new change in Settings.
                        </Text>
                        <Button colorScheme="blue" onClick={() => router.push("/settings")}>
                          Go to Settings
                        </Button>
                      </>
                    ) : (
                      <>
                        <Text color={textColor}>{message}</Text>
                        {recovery === "checking" ? (
                          <Spinner size="md" color="blue.500" />
                        ) : recovery === "unverified" ? (
                          <>
                            <Text fontSize="sm" color="gray.500">
                              The link may have expired or already been used. We can email you a new one.
                            </Text>
                            <Button colorScheme="blue" onClick={handleResend} isLoading={isResending}>
                              Send me a new link
                            </Button>
                            {resendResult && (
                              <Text fontSize="sm" color={textColor} role="status">
                                {resendResult}
                              </Text>
                            )}
                          </>
                        ) : (
                          <>
                            <Text fontSize="sm" color="gray.500">
                              The link may have expired or already been used. You can request a new verification email after signing in.
                            </Text>
                            <Button colorScheme="blue" onClick={handleGoToLogin}>
                              Go to Login
                            </Button>
                          </>
                        )}
                      </>
                    )}
                  </>
                )}
              </VStack>
            </CardBody>
          </Card>
        </VStack>
      </Container>

        <Footer />
      </Box>
    </>
  );
};

export default VerifyEmailPage;
