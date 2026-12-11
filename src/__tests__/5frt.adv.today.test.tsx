/** 5frt adversarial tests — /today Q&A banner + empty-state link (P10), NoQnABanner contract. */

jest.mock('next/router', () => ({ useRouter: () => require('./5frt.adv.helpers').router }));
jest.mock('next/navigation', () => ({
  useRouter: () => require('./5frt.adv.helpers').router,
  usePathname: () => '/today',
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('next/head', () => ({ __esModule: true, default: () => null }));
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, onClick, ...rest }: any) =>
    require('react').createElement('a', { href: typeof href === 'string' ? href : href?.pathname + (href?.search ?? ''), onClick }, children),
}));
jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ src, alt }: any) => require('react').createElement('img', { src, alt }),
}));
jest.mock('@/theme/theme', () => ({ __esModule: true, default: {} }));
jest.mock('@/components/Layout/DashboardLayout', () => ({
  __esModule: true,
  default: ({ children }: any) => require('react').createElement(require('react').Fragment, null, children),
}));
jest.mock('@/components/SEO', () => ({ __esModule: true, SEO: () => null }));
jest.mock('@/components/Dashboard/OutOfCreditPreview', () => ({ __esModule: true, OutOfCreditPreview: () => null }));
jest.mock('@/components/Dashboard/GenerateAnswer', () => ({ __esModule: true, GenerateAnswer: () => null }));
jest.mock('@/utils/analytics', () => ({
  initAnalytics: jest.fn(),
  trackPageView: jest.fn(),
  trackEvent: jest.fn(),
  identifyUser: jest.fn(),
}));
jest.mock('@/contexts/AuthContext', () => ({
  AuthProvider: ({ children }: any) => children,
  useAuth: () => ({ isReady: true, isLoggedIn: true, userId: 'user-1', token: 'tok' }),
}));
jest.mock('@/lib/apiClient', () => {
  const h = require('./5frt.adv.helpers');
  return { __esModule: true, createApiClient: () => h.apiProxy };
});

import React from 'react';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import { ChakraProvider } from '@chakra-ui/react';
import TodayPage from '@/pages/today';
import { NoQnABanner } from '@/components/Dashboard/NoQnABanner';
import { api, resetApi, router, resetRouter, makeUser } from './5frt.adv.helpers';

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    (((q: string) => ({ matches: false, media: q, addEventListener: jest.fn(), removeEventListener: jest.fn(), addListener: jest.fn(), removeListener: jest.fn(), onchange: null, dispatchEvent: jest.fn() })) as any);
  (window as any).scrollTo = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

beforeEach(() => {
  localStorage.clear();
  resetApi();
  resetRouter('/today');
  api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 0 }));
  jest.spyOn(window, 'open').mockImplementation(() => null);
});

const wrap = () => (
  <ChakraProvider>
    <TodayPage />
  </ChakraProvider>
);

async function renderToday() {
  let r: any;
  await act(async () => {
    r = render(wrap());
  });
  await waitFor(() => expect(api.getUserProfile).toHaveBeenCalled());
  await act(async () => {
    await new Promise((res) => setTimeout(res, 50));
  });
  return r;
}

const bannerStart = () => screen.queryAllByRole('button', { name: /start q&a/i });
const bannerDismiss = () => screen.queryAllByRole('button', { name: /^dismiss$/i });
const qnaHrefs = () =>
  Array.from(document.querySelectorAll('a')).filter((a) => /\/profile\?qna=open/.test(a.getAttribute('href') || ''));

describe('P10 — /today Q&A banner', () => {
  it('answeredQuestionsCount === 0 -> banner shown', async () => {
    await renderToday();
    expect(bannerStart().length).toBe(1);
    expect(bannerDismiss().length).toBe(1);
  });

  it('answeredQuestionsCount > 0 -> banner NOT shown', async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 4 }));
    await renderToday();
    expect(bannerStart()).toHaveLength(0);
    expect(bannerDismiss()).toHaveLength(0);
  });

  it('boundary: count 1 -> not shown', async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 1 }));
    await renderToday();
    expect(bannerStart()).toHaveLength(0);
  });

  it('start action navigates to /profile?qna=open', async () => {
    await renderToday();
    await act(async () => {
      fireEvent.click(bannerStart()[0]);
    });
    const pushed = router.push.mock.calls.map((c: any[]) => (typeof c[0] === 'string' ? c[0] : JSON.stringify(c[0])));
    expect(pushed.some((u: string) => u.includes('/profile?qna=open') || (u.includes('/profile') && u.includes('qna')))).toBe(true);
    // must not have navigated to onboarding or opened a drawer on /today
    expect(pushed.some((u: string) => /onboarding/.test(u))).toBe(false);
  });

  it('start action exactly one navigation', async () => {
    await renderToday();
    await act(async () => {
      fireEvent.click(bannerStart()[0]);
    });
    expect(router.push.mock.calls.length).toBe(1);
  });

  it('dismiss hides banner and does not navigate', async () => {
    await renderToday();
    await act(async () => {
      fireEvent.click(bannerDismiss()[0]);
    });
    expect(bannerStart()).toHaveLength(0);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('dismissal persists in localStorage and survives a remount (fresh render)', async () => {
    const r = await renderToday();
    await act(async () => {
      fireEvent.click(bannerDismiss()[0]);
    });
    expect(bannerStart()).toHaveLength(0);
    const keys = Object.keys(localStorage).filter((k) => !/token/i.test(k));
    expect(keys.length).toBeGreaterThan(0);
    r.unmount();
    await renderToday();
    expect(bannerStart()).toHaveLength(0);
  });

  it('without dismissing, a remount shows the banner again (dismissal is not spuriously persisted)', async () => {
    const r = await renderToday();
    expect(bannerStart()).toHaveLength(1);
    r.unmount();
    await renderToday();
    expect(bannerStart()).toHaveLength(1);
  });

  it('getUserProfile returning {error} does not crash and shows no banner claiming zero answers', async () => {
    api.getUserProfile.mockImplementation(async () => ({ error: 'nope' }));
    await renderToday();
    expect(bannerStart()).toHaveLength(0);
  });

  it('profile missing answeredQuestionsCount (undefined) does not crash', async () => {
    api.getUserProfile.mockImplementation(async () => {
      const u: any = makeUser();
      delete u.answeredQuestionsCount;
      return u;
    });
    await renderToday();
    expect(document.body).toBeTruthy();
  });

  it('banner never calls match-trigger APIs', async () => {
    await renderToday();
    await act(async () => {
      fireEvent.click(bannerStart()[0]);
    });
    expect(api.triggerMatchForMe).not.toHaveBeenCalled();
  });
});

describe('P10 — empty state "no new matches" links Q&A to /profile?qna=open', () => {
  it('with no matches and answered>0 (banner absent), a link to /profile?qna=open exists', async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 5 }));
    api.getMatches.mockImplementation(async () => []);
    await renderToday();
    expect(bannerStart()).toHaveLength(0);
    const links = qnaHrefs();
    expect(links.length).toBeGreaterThanOrEqual(1);
    expect(links[0].textContent || '').toMatch(/q&a|question|answer/i);
  });

  it('no stale link to the old inline /dashboard Q&A path', async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 5 }));
    await renderToday();
    const bad = Array.from(document.querySelectorAll('a')).filter((a) => /dashboard.*qna|qna.*dashboard/i.test(a.getAttribute('href') || ''));
    expect(bad).toHaveLength(0);
  });
});

describe('NoQnABanner contract', () => {
  const r = (props: any = {}) =>
    render(
      <ChakraProvider>
        <NoQnABanner answeredQuestionsCount={0} onStartQnA={jest.fn()} onDismiss={jest.fn()} {...props} />
      </ChakraProvider>
    );

  it('Start calls onStartQnA once and not onDismiss', () => {
    const onStartQnA = jest.fn();
    const onDismiss = jest.fn();
    r({ onStartQnA, onDismiss });
    fireEvent.click(screen.getByRole('button', { name: /start q&a/i }));
    expect(onStartQnA).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('Dismiss calls onDismiss once and not onStartQnA', () => {
    const onStartQnA = jest.fn();
    const onDismiss = jest.fn();
    r({ onStartQnA, onDismiss });
    fireEvent.click(screen.getByRole('button', { name: /^dismiss$/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onStartQnA).not.toHaveBeenCalled();
  });
});
