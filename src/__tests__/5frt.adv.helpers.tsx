/* Shared state/harness for 5frt.adv.* tests. Not a test file (no .test suffix). */
import React from 'react';

export const api: Record<string, jest.Mock> = {};
const defaults: Record<string, () => any> = {
  getUserProfile: () => undefined,
  getQuestion: () => JSON.stringify({ questionId: 'q-new', question: 'What is your dream job?' }),
  postAnswer: () => ({ success: true }),
  uploadAudio: () => ({ success: true }),
  getAnsweredQuestions: () => [],
  skipQuestion: () => ({ success: true }),
  triggerMatchForMe: () => ({ message: 'ok' }),
  getMatches: () => [],
  checkWalletBalance: () => ({ balance: 10 }),
  getWalletBalance: () => 10,
  getOutOfCreditPreview: () => null,
  getSkipped: () => [],
  getMatchCount: () => 0,
  getGuideProgress: () => ({}),
  getChatConversations: () => [],
};

export function resetApi() {
  for (const k of Object.keys(api)) delete api[k];
  for (const [k, v] of Object.entries(defaults)) {
    api[k] = jest.fn().mockImplementation(async () => v());
  }
}

/** Proxy used as the createApiClient() result: any unknown fn resolves {}. */
export const apiProxy: any = new Proxy(
  {},
  {
    get(_t, prop: string) {
      if (typeof prop !== 'string') return undefined;
      if (!api[prop]) api[prop] = jest.fn().mockResolvedValue({});
      return (...a: any[]) => api[prop](...a);
    },
  }
);

export const router: any = {
  pathname: '/profile',
  query: {} as Record<string, any>,
  asPath: '/profile',
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  events: { on: jest.fn(), off: jest.fn(), emit: jest.fn() },
  isReady: true,
  prefetch: jest.fn().mockResolvedValue(undefined),
};

export function resetRouter(pathname: string, query: Record<string, any> = {}) {
  router.pathname = pathname;
  router.query = query;
  const qs = Object.keys(query).length
    ? '?' + new URLSearchParams(query as any).toString()
    : '';
  router.asPath = pathname + qs;
  router.push = jest.fn();
  router.replace = jest.fn();
  router.isReady = true;
  (global as any).__searchParams = new URLSearchParams(qs);
}

export const toast = jest.fn();

export const resume = {
  summary: 'Experienced engineer',
  skills: ['TypeScript'],
  experience: [],
  education: [],
  projects: [],
  achievements: [],
  certifications: [],
  volunteerExperience: [],
  interests: [],
  languages: [],
};

export const makeUser = (o: any = {}) => ({
  id: 'user-1',
  name: 'Test User',
  email: 'test@example.com',
  phone: null,
  currentLocation: 'London',
  createdAt: new Date('2026-01-01'),
  isVerified: true,
  resume,
  preferences: {
    jobTypes: [],
    industries: [],
    location: [],
    minSalary: 0,
    remoteOnly: false,
    matchingEnabled: true,
    minScore: 60,
  },
  socialLinks: {},
  answeredQuestionsCount: 0,
  ...o,
});

export const row = (o: any = {}) => ({
  id: 'a1',
  question: 'Q one?',
  category: 'general',
  answer: 'Answer one',
  mode: 'text',
  ...o,
});

export const Q = (questionId: string | null, question: string) =>
  JSON.stringify({ questionId, question });

export const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};
