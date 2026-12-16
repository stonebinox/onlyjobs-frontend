import { getMetaClickPayload } from "@/utils/metaClick";

export interface OutOfCreditPreviewCandidate {
  title: string;
  company: string;
  location: string[];
  salary: { min?: number; max?: number; currency?: string; estimated?: boolean };
  postedDate: string;
}

export interface OutOfCreditPreviewResponse {
  shouldShow: boolean;
  reason: string;
  walletBalance: number;
  dailyMatchCost: number;
  onDemandMatchCost: number;
  count: number;
  candidates: OutOfCreditPreviewCandidate[];
}

const getHeaders = () => {
  const token = localStorage.getItem("onlyjobs_token");
  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

const authFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
  const headers = getHeaders();
  const response = await fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers || {}),
    },
  });

  if (response.status === 401) {
    localStorage.removeItem("onlyjobs_token");
    localStorage.removeItem("onlyjobs_user_id");
    window.dispatchEvent(new Event("auth:expired"));
    throw new Error("Session expired");
  }

  return response;
};

const readErrorMessage = async (response: Response): Promise<string | undefined> => {
  try {
    const body = await response.json();
    return typeof body?.message === "string" && body.message ? body.message : undefined;
  } catch {
    return undefined;
  }
};

export const createApiClient = () => {
  const authenticateUser = async (email: string, password: string) => {
    try {
      const body: Record<string, unknown> = { email, password };
      try {
        const { buildAttributionPayload } = await import("@/utils/attribution");
        const attribution = buildAttributionPayload();
        if (attribution !== undefined) {
          body.attribution = attribution;
        }
      } catch {
        // attribution assembly must never abort the request
      }
      const metaClick = getMetaClickPayload();
      if (metaClick) body.metaClick = metaClick;
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/auth`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Authentication failed");
      }

      return await response.json();
    } catch (error) {
      console.error("Authentication error:", error);
      return { error: (error as Error).message };
    }
  };

  const getUserName = async (userId: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/username`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch user name");
      }

      return await response.json();
    } catch (error) {
      console.error("Fetch user name error:", error);
      return { error: (error as Error).message };
    }
  };

  const getPublicStats = async (): Promise<{ jobCount: number; userCount: number } | null> => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/jobs/stats`);
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  };

  const getAvailableJobsCount = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/jobs/available-count`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch job count");
      }

      const data = await response.json();

      return data.count;
    } catch (error) {
      console.error("Fetch job count error:", error);
      return { error: (error as Error).message };
    }
  };

  const getActiveUserCount = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/active-count`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch active user count"
        );
      }

      const data = await response.json();

      return data.activeUserCount;
    } catch (error) {
      console.error("Fetch active user count error:", error);
      return { error: (error as Error).message };
    }
  };

  const uploadCV = async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/cv`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("onlyjobs_token")}`,
          },
          body: formData,
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to upload CV");
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error("CV upload error:", error);
      return { error: (error as Error).message };
    }
  };

  const getMatchCount = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/count`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch match count");
      }

      const data = await response.json();

      return data.matchCount;
    } catch (error) {
      console.error("Fetch match count error:", error);
      return { error: (error as Error).message };
    }
  };

  const getMatches = async (minScore: number = 0) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches?minMatchScore=${minScore}`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch matches");
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error("Fetch matches error:", error);
      return { error: (error as Error).message };
    }
  };

  const reportActivation = async (): Promise<
    { activated?: boolean; metaEventId?: string } | { error: string }
  > => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/activation`,
        { method: "POST" }
      );
      if (!response.ok) throw new Error("Failed to report activation");
      return await response.json();
    } catch (error) {
      return { error: (error as Error).message };
    }
  };

  const markMatchClick = async (matchId: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/click`,
        {
          method: "POST",
          body: JSON.stringify({ matchId }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to mark match as clicked");
      }

      return await response.json();
    } catch (error) {
      console.error("Mark match click error:", error);
      return { error: (error as Error).message };
    }
  };

  const markMatchAsSkipped = async (
    matchId: string,
    reason?: string,
    details?: string
  ) => {
    try {
      const body: {
        matchId: string;
        reason?: string;
        details?: string;
      } = { matchId };

      // Include reason/details if provided
      if (reason) {
        body.reason = reason;
        if (details) {
          body.details = details;
        }
      }

      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/skip`,
        {
          method: "POST",
          body: JSON.stringify(body),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to mark match as skipped");
      }

      return await response.json();
    } catch (error) {
      console.error("Mark match skip error:", error);
      return { error: (error as Error).message };
    }
  };

  const markMatchApplied = async (
    matchId: string,
    applied: boolean,
    reason?: string,
    details?: string
  ) => {
    try {
      const body: {
        matchId: string;
        applied: boolean;
        reason?: string;
        details?: string;
      } = { matchId, applied };

      // Only include reason/details when not applied
      if (!applied && reason) {
        body.reason = reason;
        if (details) {
          body.details = details;
        }
      }

      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/applied`,
        {
          method: "POST",
          body: JSON.stringify(body),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to mark match applied status"
        );
      }

      return await response.json();
    } catch (error) {
      console.error("Mark match applied error:", error);
      return { error: (error as Error).message };
    }
  };

  const getQuestion = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/question`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const message = await readErrorMessage(response);
        if (message === undefined) return null;
        throw new Error(message);
      }

      const data = await response.json();

      return data.question;
    } catch (error) {
      console.error("Fetch question error:", error);
      return { error: (error as Error).message };
    }
  };

  const postAnswer = async (
    answer: string,
    questionId: string,
    mode: "text" | "voice" = "text"
  ) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/answer`,
        {
          method: "POST",
          body: JSON.stringify({
            answer: {
              answer,
              questionId,
              mode,
            },
          }),
        }
      );

      if (!response.ok) {
        throw new Error(
          (await readErrorMessage(response)) || "Failed to post answer"
        );
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error("Post answer error:", error);
      return { error: (error as Error).message };
    }
  };

  const uploadAudio = async (file: File, questionId: string) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("questionId", questionId);

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/answer-audio`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("onlyjobs_token")}`,
          },
          body: formData,
        }
      );

      if (!response.ok) {
        throw new Error(
          (await readErrorMessage(response)) || "Failed to upload audio"
        );
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error("Audio upload error:", error);
      return { error: (error as Error).message };
    }
  };

  const getAnsweredQuestions = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/answers`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        throw new Error(
          (await readErrorMessage(response)) ||
            "Failed to fetch answered questions"
        );
      }

      const data = await response.json();

      return data.answeredQuestions;
    } catch (error) {
      console.error("Fetch answered questions error:", error);
      return { error: (error as Error).message };
    }
  };

  const skipQuestion = async (questionId: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/skip-question`,
        {
          method: "POST",
          body: JSON.stringify({ questionId }),
        }
      );

      if (!response.ok) {
        throw new Error(
          (await readErrorMessage(response)) || "Failed to skip question"
        );
      }

      return await response.json();
    } catch (error) {
      console.error("Skip question error:", error);
      return { error: (error as Error).message };
    }
  };

  const createAnswer = async (
    question: string,
    jobResultId?: string,
    customInstructions?: string,
    regenerate?: boolean,
    unseenContentNotes?: string
  ) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/create-answer`,
        {
          method: "POST",
          body: JSON.stringify({
            question,
            jobResultId,
            customInstructions,
            regenerate,
            unseenContentNotes,
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create answer");
      }

      return await response.json();
    } catch (error) {
      console.error("Create answer error:", error);
      return { error: (error as Error).message };
    }
  };

  const getMatchQnAHistory = async (matchRecordId: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/match-qna/${matchRecordId}`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch Q&A history");
      }

      return await response.json();
    } catch (error) {
      console.error("Get Q&A history error:", error);
      return { error: (error as Error).message };
    }
  };

  const getUserProfile = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/profile`,
        {
          method: "GET",
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch user profile");
      }
      const data = await response.json();
      return data.user;
    } catch (error) {
      console.error("Fetch user profile error:", error);
      return { error: (error as Error).message };
    }
  };

  const updateUserEmail = async (email: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/update-email`,
        {
          method: "PUT",
          body: JSON.stringify({ email }),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update email");
      }
      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Update email error:", error);
      return { error: (error as Error).message };
    }
  };

  const updatePassword = async (
    currentPassword: string,
    newPassword: string
  ) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/password`,
        {
          method: "PUT",
          body: JSON.stringify({ oldPassword: currentPassword, newPassword }),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update password");
      }
      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Update password error:", error);
      return { error: (error as Error).message };
    }
  };

  const updateMinMatchScore = async (minScore: number) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/update-mini-score`,
        {
          method: "PUT",
          body: JSON.stringify({ minScore }),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to update minimum match score"
        );
      }
      const data = await response.json();
      return data;
    } catch (error) {
      console.error("Update minimum match score error:", error);
      return { error: (error as Error).message };
    }
  };

  const requestEmailChange = async (newEmail: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/email-change/request`,
        {
          method: "POST",
          body: JSON.stringify({ newEmail }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to request email change");
      }

      return await response.json();
    } catch (error) {
      console.error("Request email change error:", error);
      return { error: (error as Error).message };
    }
  };

  const verifyEmailChange = async (token: string, signal?: AbortSignal) => {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/email-change/verify`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ token }),
          signal,
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to verify email change");
      }

      return await response.json();
    } catch (error) {
      console.error("Verify email change error:", error);
      return { error: (error as Error).message };
    }
  };

  const resendVerificationEmail = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/resend-verification`,
        {
          method: "POST",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.error || "Failed to resend verification email");
      }

      return await response.json();
    } catch (error) {
      console.error("Resend verification email error:", error);
      return { error: (error as Error).message };
    }
  };

  const verifyInitialEmail = async (token: string, signal?: AbortSignal) => {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/verify-email`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ token }),
          signal,
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to verify email");
      }

      return await response.json();
    } catch (error) {
      console.error("Verify initial email error:", error);
      return { error: (error as Error).message };
    }
  };

  const factoryResetUserAccount = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/factory-reset`,
        {
          method: "POST",
          body: JSON.stringify({}),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to factory reset user account"
        );
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error("Factory reset user account error:", error);
      return { error: (error as Error).message };
    }
  };

  const deleteUserAccount = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/delete`,
        {
          method: "DELETE",
          body: JSON.stringify({}),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to delete user account");
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error("Delete user account error:", error);
      return { error: (error as Error).message };
    }
  };

  const updateUserProfile = async (
    resume?: Partial<{
      summary: string;
      skills: string[];
      experience: string[];
      education: string[];
      projects: string[];
      certifications: string[];
      languages: string[];
      achievements: string[];
      volunteerExperience: string[];
      interests: string[];
    }>,
    name?: string,
    phone?: string,
    socialLinks?: {
      linkedin?: string;
      github?: string;
      portfolio?: string;
      twitter?: string;
      website?: string;
    },
    currentLocation?: string | null
  ) => {
    try {
      const body: any = {};
      if (resume) {
        body.resume = resume;
      }
      if (name !== undefined) {
        body.name = name;
      }
      if (phone !== undefined) {
        body.phone = phone;
      }
      if (socialLinks !== undefined) {
        body.socialLinks = socialLinks;
      }
      if (currentLocation !== undefined) {
        body.currentLocation = currentLocation;
      }

      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/profile`,
        {
          method: "PUT",
          body: JSON.stringify(body),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update user profile");
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error("Update user profile error:", error);
      return { error: (error as Error).message };
    }
  };

  const updatePreferences = async (preferences: Partial<{
    jobTypes: string[];
    industries: string[];
    location: string[];
    remoteOnly: boolean;
    minSalary: number;
    minScore: number;
    matchingEnabled: boolean;
  }>) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/preferences`,
        {
          method: "PUT",
          body: JSON.stringify(preferences),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update preferences");
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error("Update preferences error:", error);
      return { error: (error as Error).message };
    }
  };

  const searchSkills = async (query: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/skills/search?q=${encodeURIComponent(query)}`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to search skills");
      }

      const data = await response.json();

      return data.skills || [];
    } catch (error) {
      console.error("Search skills error:", error);
      return [];
    }
  };

  const getWalletBalance = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/wallet/balance`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch wallet balance");
      }

      const data = await response.json();
      return data.balance;
    } catch (error) {
      console.error("Fetch wallet balance error:", error);
      return { error: (error as Error).message };
    }
  };

  const createPaymentOrder = async (amount: number) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/wallet/create-order`,
        {
          method: "POST",
          body: JSON.stringify({ amount, metaClick: getMetaClickPayload() }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create payment order");
      }

      return await response.json();
    } catch (error) {
      console.error("Create payment order error:", error);
      return { error: (error as Error).message };
    }
  };

  const verifyPayment = async (
    orderId: string,
    paymentId: string,
    signature: string
  ) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/wallet/verify-payment`,
        {
          method: "POST",
          body: JSON.stringify({ orderId, paymentId, signature }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to verify payment");
      }

      return await response.json();
    } catch (error) {
      console.error("Verify payment error:", error);
      return { error: (error as Error).message };
    }
  };

  const recordFailureAttempt = async (
    orderId: string,
    error: { errorCode?: string; errorDescription?: string; errorReason?: string }
  ) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/wallet/record-failure-attempt`,
        {
          method: "POST",
          body: JSON.stringify({ orderId, ...error }),
          keepalive: true,
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to record failure attempt");
      }

      return await response.json();
    } catch (error) {
      console.error("Record failure attempt error:", error);
      return { error: (error as Error).message };
    }
  };

  const getTransactions = async (page: number = 1, limit: number = 20) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/wallet/transactions?page=${page}&limit=${limit}`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch transaction history"
        );
      }

      return await response.json();
    } catch (error) {
      console.error("Fetch transactions error:", error);
      return { error: (error as Error).message };
    }
  };

  const checkWalletBalance = async () => {
    try {
      const balance = await getWalletBalance();
      if (typeof balance === "object" && "error" in balance) {
        return { error: balance.error };
      }
      return { balance: balance as number, hasSufficientBalance: balance >= 0.3 };
    } catch (error) {
      console.error("Check wallet balance error:", error);
      return { error: (error as Error).message };
    }
  };

  const getGuideProgress = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/guide-progress`,
        {
          method: "GET",
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch guide progress");
      }

      const data = await response.json();
      return data.guideProgress || {};
    } catch (error) {
      console.error("Get guide progress error:", error);
      return { error: (error as Error).message };
    }
  };

  const updateGuideProgress = async (
    pageId: string,
    completed?: boolean,
    skipped?: boolean
  ) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/guide-progress`,
        {
          method: "PUT",
          body: JSON.stringify({ pageId, completed, skipped }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update guide progress");
      }

      return await response.json();
    } catch (error) {
      console.error("Update guide progress error:", error);
      return { error: (error as Error).message };
    }
  };

  const resetGuideProgress = async (pageId?: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/guide-progress/reset`,
        {
          method: "POST",
          body: JSON.stringify({ pageId }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to reset guide progress");
      }

      return await response.json();
    } catch (error) {
      console.error("Reset guide progress error:", error);
      return { error: (error as Error).message };
    }
  };

  const requestPasswordReset = async (email: string) => {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/forgot-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to request password reset");
      }

      return await response.json();
    } catch (error) {
      console.error("Request password reset error:", error);
      return { error: (error as Error).message };
    }
  };

  const resetPassword = async (token: string, newPassword: string) => {
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/users/reset-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ token, newPassword }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to reset password");
      }

      return await response.json();
    } catch (error) {
      console.error("Reset password error:", error);
      return { error: (error as Error).message };
    }
  };

  const sendChatMessage = async (message: string, conversationId?: string): Promise<
    { reply: string; conversationId: string } | { error: string }
  > => {
    const response = await authFetch(`${process.env.NEXT_PUBLIC_API_URL}/chat`, {
      method: "POST",
      body: JSON.stringify({ message, conversationId }),
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || errorData.message || "Chat failed");
    }
    return response.json();
  };

  const createOrGetJobConversation = async (matchId: string): Promise<
    | { conversationId: string; messages: Array<{ role: "user" | "assistant"; content: string }> }
    | { error: string }
  > => {
    const response = await authFetch(`${process.env.NEXT_PUBLIC_API_URL}/chat/conversations`, {
      method: "POST",
      body: JSON.stringify({ contextType: "job", contextMatchId: matchId }),
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || errorData.message || "Failed to load job conversation");
    }
    return response.json();
  };

  const getChatConversations = async () => {
    const response = await authFetch(`${process.env.NEXT_PUBLIC_API_URL}/chat/conversations`);
    if (!response.ok) throw new Error("Failed to fetch conversations");
    return response.json();
  };

  const getChatConversation = async (id: string) => {
    const response = await authFetch(`${process.env.NEXT_PUBLIC_API_URL}/chat/conversations/${id}`);
    if (!response.ok) throw new Error("Failed to fetch conversation");
    return response.json();
  };

  const getChatMemory = async () => {
    const response = await authFetch(`${process.env.NEXT_PUBLIC_API_URL}/chat/memory`);
    if (!response.ok) throw new Error("Failed to fetch memory");
    return response.json();
  };

  const deleteChatMemory = async () => {
    const response = await authFetch(`${process.env.NEXT_PUBLIC_API_URL}/chat/memory`, {
      method: "DELETE",
    });
    if (!response.ok) throw new Error("Failed to delete memory");
    return response.json();
  };

  const recordApplicationOutcome = async (matchId: string, outcome: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/${matchId}/outcome`,
        {
          method: "POST",
          body: JSON.stringify({ outcome }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to record application outcome");
      }

      return await response.json();
    } catch (error) {
      console.error("Record application outcome error:", error);
      return { error: (error as Error).message };
    }
  };

  const getAllJobs = async (page: number = 1, source?: string) => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (source) params.set("source", source);
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/jobs?${params.toString()}`,
        { method: "GET" }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch jobs");
      }
      return await response.json(); // { jobs, total, page, pages, sources }
    } catch (error) {
      console.error("Fetch all jobs error:", error);
      return { error: (error as Error).message };
    }
  };

  const matchJobOnDemand = async (jobId: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/jobs/${jobId}/match`,
        { method: "POST" }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || errorData.message || "Failed to match job");
      }
      return await response.json(); // { success, match }
    } catch (error) {
      console.error("Match job on-demand error:", error);
      throw error;
    }
  };

  const getTracker = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/tracker`,
        { method: "GET" }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch tracker");
      }
      return await response.json();
    } catch (error) {
      console.error("Get tracker error:", error);
      return { error: (error as Error).message };
    }
  };

  const getOutOfCreditPreview = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/out-of-credit-preview`,
        { method: "GET" }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch preview");
      }
      return (await response.json()) as OutOfCreditPreviewResponse;
    } catch (error) {
      console.error("Get out-of-credit preview error:", error);
      return { error: (error as Error).message };
    }
  };

  const touchSession = async () => {
    try {
      await fetch(`${process.env.NEXT_PUBLIC_API_URL}/users/session/touch`, {
        method: "POST",
        headers: getHeaders(),
      });
    } catch {
      // Fire-and-forget: don't block dashboard if touch fails
    }
  };

  const revokeBlock = async (matchId: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/revoke-block`,
        {
          method: "POST",
          body: JSON.stringify({ matchId }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to revoke block");
      }

      return await response.json();
    } catch (error) {
      console.error("Revoke block error:", error);
      return { error: (error as Error).message };
    }
  };

  const unskipMatch = async (matchId: string) => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/unskip`,
        {
          method: "POST",
          body: JSON.stringify({ matchId }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to unskip match");
      }

      return await response.json();
    } catch (error) {
      console.error("Unskip match error:", error);
      return { error: (error as Error).message };
    }
  };

  const getVisited = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/visited`,
        { method: "GET" }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch visited matches");
      }

      return await response.json();
    } catch (error) {
      console.error("Get visited error:", error);
      return { error: (error as Error).message };
    }
  };

  const getSkipped = async () => {
    try {
      const response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/skipped`,
        { method: "GET" }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch skipped matches");
      }

      return await response.json();
    } catch (error) {
      console.error("Get skipped error:", error);
      return { error: (error as Error).message };
    }
  };

  const triggerMatchForMe = async (): Promise<{
    ok: boolean;
    status: number;
    message?: string;
    reason?: string;
    retryAfterMinutes?: number;
    walletBalance?: number;
    required?: number;
    error?: string;
  }> => {
    let response: Response;
    try {
      response = await authFetch(
        `${process.env.NEXT_PUBLIC_API_URL}/matches/trigger-for-me`,
        { method: "POST" }
      );
    } catch {
      return { ok: false, status: 0, error: "Service unavailable" };
    }
    let data: Record<string, unknown>;
    try {
      data = await response.json();
    } catch {
      return { ok: false, status: 0, error: "Service unavailable" };
    }
    const fields = {
      message: data.message as string | undefined,
      reason: data.reason as string | undefined,
      retryAfterMinutes: data.retryAfterMinutes as number | undefined,
      walletBalance: data.walletBalance as number | undefined,
      required: data.required as number | undefined,
    };
    if (response.status === 202) return { ok: true, status: 202, ...fields };
    return { ok: false, status: response.status, ...fields };
  };

  return {
    authenticateUser,
    getUserName,
    getAvailableJobsCount,
    getActiveUserCount,
    uploadCV,
    getMatchCount,
    getMatches,
    markMatchClick,
    markMatchAsSkipped,
    markMatchApplied,
    getQuestion,
    postAnswer,
    uploadAudio,
    getAnsweredQuestions,
    skipQuestion,
    createAnswer,
    getMatchQnAHistory,
    getUserProfile,
    updateUserEmail,
    updatePassword,
    updateMinMatchScore,
    updatePreferences,
    requestEmailChange,
    verifyEmailChange,
    resendVerificationEmail,
    verifyInitialEmail,
    factoryResetUserAccount,
    deleteUserAccount,
    updateUserProfile,
    searchSkills,
    getWalletBalance,
    createPaymentOrder,
    verifyPayment,
    reportActivation,
    recordFailureAttempt,
    getTransactions,
    checkWalletBalance,
    getGuideProgress,
    updateGuideProgress,
    resetGuideProgress,
    requestPasswordReset,
    resetPassword,
    recordApplicationOutcome,
    sendChatMessage,
    createOrGetJobConversation,
    getChatConversations,
    getChatConversation,
    getChatMemory,
    deleteChatMemory,
    triggerMatchForMe,
    touchSession,
    getPublicStats,
    getAllJobs,
    matchJobOnDemand,
    getOutOfCreditPreview,
    getTracker,
    unskipMatch,
    revokeBlock,
    getSkipped,
    getVisited,
  };
};
