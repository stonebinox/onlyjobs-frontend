import { useEffect, useState } from "react";

import { EmailVerificationBanner } from "@/components/Dashboard/EmailVerificationBanner";
import { useAuth } from "@/contexts/AuthContext";
import { createApiClient } from "@/lib/apiClient";
import { User } from "@/types/User";

const RETRY_DELAYS_MS = [2000, 5000];

// Loads the signed-in user's profile and shows the resend banner while they are unverified.
export const UnverifiedEmailBanner = () => {
  const auth = useAuth();
  const isReady = auth?.isReady;
  const isLoggedIn = auth?.isLoggedIn;
  const userId = auth?.userId;
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    setUser(null);
    if (!isReady || !isLoggedIn) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async (attempt: number) => {
      try {
        const profile = await createApiClient().getUserProfile();
        if (cancelled) return;
        if (profile && !("error" in profile)) {
          setUser(profile as User);
          return;
        }
      } catch {
        // the banner is best-effort and must not break the page
        if (cancelled) return;
      }
      if (attempt < RETRY_DELAYS_MS.length) {
        timer = setTimeout(() => load(attempt + 1), RETRY_DELAYS_MS[attempt]);
      }
    };
    load(0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isReady, isLoggedIn, userId]);

  if (!user || user.isVerified) return null;

  return <EmailVerificationBanner isVerified={false} email={user.email} />;
};
