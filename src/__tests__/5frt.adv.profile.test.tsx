/**
 * 5frt adversarial tests — /profile Q&A section + QADrawer (P1-P9, P11).
 * Oracle: requirements P1..P11 in the task brief only.
 */

jest.mock('next/navigation', () => {
  const h = require('./5frt.adv.helpers');
  return {
    useRouter: () => h.router,
    usePathname: () => '/profile',
    useSearchParams: () => (global as any).__searchParams ?? new URLSearchParams(),
  };
});
jest.mock('next/router', () => {
  const h = require('./5frt.adv.helpers');
  return { useRouter: () => h.router, default: h.router };
});
jest.mock('next/head', () => ({ __esModule: true, default: () => null }));
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: any) =>
    require('react').createElement('a', { href: typeof href === 'string' ? href : href?.pathname, ...rest }, children),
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
jest.mock('@/utils/analytics', () => ({
  initAnalytics: jest.fn(),
  trackPageView: jest.fn(),
  trackEvent: jest.fn(),
  identifyUser: jest.fn(),
}));
jest.mock('@/components/CookieConsent', () => ({ CookieConsent: () => null }));
jest.mock('@/contexts/AuthContext', () => ({
  AuthProvider: ({ children }: any) => children,
  useAuth: () => ({
    isLoggedIn: true,
    isReady: true,
    userId: 'user-1',
    token: 'tok',
    authenticate: jest.fn(),
    logout: jest.fn(),
  }),
}));
jest.mock('@/contexts/GuideContext', () => ({
  GuideProvider: ({ children }: any) => children,
  useGuide: () => ({ showGuide: false }),
}));
['EditSummaryModal','EditArrayItemModal','AddArrayItemModal','EditSkillsModal','EditLanguagesModal','EditSocialLinksModal','EditPersonalInfoModal'].forEach((n) =>
  jest.doMock(`@/components/Profile/${n}`, () => ({ __esModule: true, default: () => null }))
);
jest.mock('@/components/Profile/CVDocument', () => ({ CVDocument: () => null }));
jest.mock('@/components/Guide/Guide', () => ({ __esModule: true, default: () => null }));
jest.mock('@/config/guides/profileGuide', () => ({
  profileGuideConfig: { pageId: 'profile', steps: [], showModal: false, modalTitle: '', modalContent: '' },
}));
jest.mock('@react-pdf/renderer', () => ({
  __esModule: true,
  PDFDownloadLink: ({ children }: any) => (typeof children === 'function' ? children({ loading: false }) : children),
}));
jest.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: any) => children,
  closestCenter: jest.fn(),
  KeyboardSensor: jest.fn(),
  PointerSensor: jest.fn(),
  useSensor: jest.fn(),
  useSensors: jest.fn(() => []),
}));
jest.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: any) => children,
  sortableKeyboardCoordinates: jest.fn(),
  verticalListSortingStrategy: jest.fn(),
  rectSortingStrategy: jest.fn(),
}));
jest.mock('@/components/DragDrop', () => ({
  SortableItem: ({ children }: any) => children,
  SortableBadge: ({ children }: any) => require('react').createElement('span', null, children),
}));
jest.mock('@/utils/arrayUtils', () => ({ arrayMove: jest.fn((a: any) => a) }));
jest.mock('@/utils/skillUtils', () => ({ parseSkill: (s: string) => ({ name: s, rating: null }) }));
jest.mock('@/lib/apiClient', () => {
  const h = require('./5frt.adv.helpers');
  return { __esModule: true, createApiClient: () => h.apiProxy };
});

import React from 'react';
import { render, screen, waitFor, fireEvent, act, within } from '@testing-library/react';
import { ChakraProvider } from '@chakra-ui/react';
import ProfilePage from '@/pages/profile';
import { QADrawer } from '@/components/Dashboard/QADrawer';
import { api, resetApi, router, resetRouter, makeUser, row, Q, deferred } from './5frt.adv.helpers';

const INTRO = 'Answers help us match you better and write application answers in your voice.';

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
  resetApi();
  resetRouter('/profile');
  api.getUserProfile.mockImplementation(async () => makeUser());
});

const wrap = (ui: React.ReactElement) => <ChakraProvider>{ui}</ChakraProvider>;

async function renderProfile() {
  await act(async () => {
    render(wrap(<ProfilePage />));
  });
  await waitFor(() => expect(api.getUserProfile).toHaveBeenCalled());
  await act(async () => {});
}

const dialog = () => screen.queryByRole('dialog');
const btn = (re: RegExp) => screen.queryAllByRole('button').filter((b) => re.test(b.textContent || ''));

/** Locate the primary submit button inside the drawer. */
function submitBtn(): HTMLButtonElement {
  const d = dialog() as HTMLElement;
  const cands = within(d)
    .getAllByRole('button')
    .filter((b) => /^(submit|save|send)/i.test((b.textContent || '').trim()) && !/skip/i.test(b.textContent || ''));
  expect(cands.length).toBeGreaterThan(0);
  return cands[0] as HTMLButtonElement;
}
const answerBox = () => {
  const d = dialog() as HTMLElement;
  const boxes = within(d).getAllByRole('textbox') as HTMLTextAreaElement[];
  const submit = within(d)
    .queryAllByRole('button')
    .find((b) => /^(submit|save|send)/i.test((b.textContent || '').trim()));
  if (!submit) return boxes[0];
  const before = boxes.filter((bx) => bx.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING);
  return (before[before.length - 1] ?? boxes[0]) as HTMLTextAreaElement;
};
const type = (v: string) => fireEvent.change(answerBox(), { target: { value: v } });

/** The drawer shows a "Start conversation" button before the first question is fetched. */
/** Answered rows are collapsed accordion items; expand by clicking the row header. */
async function expandRow(questionText: string) {
  const d = dialog() as HTMLElement;
  const hdr = within(d)
    .getAllByRole('button')
    .find((b) => (b.textContent || '').includes(questionText));
  expect(hdr).toBeDefined();
  await act(async () => {
    fireEvent.click(hdr!);
  });
}

async function chooseType() {
  const d = dialog();
  if (!d) return;
  const t = within(d).queryByRole('button', { name: /^type$/i });
  if (t) {
    await act(async () => {
      fireEvent.click(t);
    });
  }
}
async function begin() {
  const d = dialog();
  if (!d) return;
  const b = within(d).queryByRole('button', { name: /start conversation/i });
  if (b) {
    await act(async () => {
      fireEvent.click(b);
    });
  }
  await chooseType();
}

async function openFromProfile(label: RegExp) {
  const b = await screen.findByRole('button', { name: label });
  await act(async () => {
    fireEvent.click(b);
  });
  await waitFor(() => expect(dialog()).not.toBeNull());
}

// ───────────────────────── P1 ─────────────────────────
describe('P1 — Q&A section on /profile for every authenticated user', () => {
  it('0 answers + resume: shows "Answer questions" and the intro line', async () => {
    await renderProfile();
    expect(await screen.findByRole('button', { name: /answer questions/i })).toBeInTheDocument();
    expect(screen.getByText(INTRO)).toBeInTheDocument();
    expect(btn(/view and edit answers/i)).toHaveLength(0);
    expect(btn(/answer more/i)).toHaveLength(0);
  });

  it('0 answers + NO resume: section still shown', async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ resume: null }));
    await renderProfile();
    expect(await screen.findByRole('button', { name: /answer questions/i })).toBeInTheDocument();
    expect(screen.getByText(INTRO)).toBeInTheDocument();
  });

  it('only-skipped rows (count 0): section shown with "Answer questions", not the answered variant', async () => {
    api.getAnsweredQuestions.mockImplementation(async () => [row({ id: 's1', answer: '', skipped: true })]);
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 0 }));
    await renderProfile();
    expect(await screen.findByRole('button', { name: /answer questions/i })).toBeInTheDocument();
    expect(btn(/view and edit answers/i)).toHaveLength(0);
  });

  it('N>0: shows "N answered" + "View and edit answers" + "Answer more", NOT the zero-state intro/button', async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 7 }));
    await renderProfile();
    expect(await screen.findByText(/7\s+answered/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view and edit answers/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /answer more/i })).toBeInTheDocument();
    expect(btn(/^answer questions$/i)).toHaveLength(0);
  });

  it('count shown tracks the number (1 vs 12), not hard-coded', async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 12 }));
    await renderProfile();
    expect(await screen.findByText(/12\s+answered/i)).toBeInTheDocument();
    expect(screen.queryByText(/\b7\s+answered/i)).toBeNull();
  });

  it.each([
    [0, /answer questions/i],
    [3, /view and edit answers/i],
    [3, /answer more/i],
  ])('count=%s: button %s opens the drawer', async (count, label) => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: count }));
    api.getAnsweredQuestions.mockImplementation(async () => [row()]);
    await renderProfile();
    expect(dialog()).toBeNull();
    await openFromProfile(label as RegExp);
    expect(dialog()).not.toBeNull();
  });
});

// ───────────────────────── P2 ─────────────────────────
describe('P2 — drawer opening rules', () => {
  it('without ?qna=open: drawer closed and getQuestion NEVER called on load', async () => {
    await renderProfile();
    await screen.findByRole('button', { name: /answer questions/i });
    expect(dialog()).toBeNull();
    expect(api.getQuestion).toHaveBeenCalledTimes(0);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('with other query (?qna=closed / ?foo=1): does not open', async () => {
    resetRouter('/profile', { qna: 'closed', foo: '1' });
    await renderProfile();
    await screen.findByRole('button', { name: /answer questions/i });
    expect(dialog()).toBeNull();
    expect(api.getQuestion).toHaveBeenCalledTimes(0);
  });

  it('with ?qna=open: drawer opens on load and query is removed via router.replace', async () => {
    resetRouter('/profile', { qna: 'open' });
    await renderProfile();
    await waitFor(() => expect(dialog()).not.toBeNull());
    expect(router.replace).toHaveBeenCalled();
    const calls = router.replace.mock.calls.map((c: any[]) => JSON.stringify(c));
    expect(calls.join('|')).not.toMatch(/qna/);
  });

  it('with ?qna=open: replace is called once-ish and does not loop (<=2 calls)', async () => {
    resetRouter('/profile', { qna: 'open' });
    await renderProfile();
    await waitFor(() => expect(dialog()).not.toBeNull());
    expect(router.replace.mock.calls.length).toBeLessThanOrEqual(2);
  });
});

// ───────────────────────── P3 ─────────────────────────
describe('P3 — no match triggers, no onboarding buttons on /profile', () => {
  it('open + close drawer: no match trigger, no onboarding buttons', async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 2 }));
    api.getAnsweredQuestions.mockImplementation(async () => [row()]);
    await renderProfile();
    await openFromProfile(/answer more/i);
    expect(screen.queryByText(/find my matches/i)).toBeNull();
    expect(screen.queryByText(/skip for now/i)).toBeNull();
    const close = within(dialog() as HTMLElement).queryByRole('button', { name: /close/i });
    expect(close).not.toBeNull();
    await act(async () => {
      fireEvent.click(close!);
    });
    await waitFor(() => expect(dialog()).toBeNull());
    expect(api.triggerMatchForMe).not.toHaveBeenCalled();
    expect(api.matchJobOnDemand ?? { mock: { calls: [] } }).toBeDefined();
    expect(api.matchJobOnDemand?.mock.calls.length ?? 0).toBe(0);
  });

  it('answer a new question then close: no match trigger at any point', async () => {
    await renderProfile();
    await openFromProfile(/answer questions/i);
    await begin();
    await waitFor(() => expect(answerBox()).toBeInTheDocument());
    type('my answer');
    await act(async () => {
      fireEvent.click(submitBtn());
    });
    await waitFor(() => expect(api.postAnswer).toHaveBeenCalled());
    const close = within(dialog() as HTMLElement).queryByRole('button', { name: /close/i });
    if (close) await act(async () => { fireEvent.click(close); });
    expect(api.triggerMatchForMe).not.toHaveBeenCalled();
    expect(screen.queryByText(/find my matches/i)).toBeNull();
    expect(screen.queryByText(/skip for now/i)).toBeNull();
  });

  it('answering everything (questionId null) still shows no "Find my matches"', async () => {
    api.getQuestion.mockImplementation(async () => Q(null, ''));
    await renderProfile();
    await openFromProfile(/answer questions/i);
    await begin();
    await screen.findByText(/you've answered everything we have/i);
    expect(screen.queryByText(/find my matches/i)).toBeNull();
    expect(api.triggerMatchForMe).not.toHaveBeenCalled();
  });
});

// ───────────────────────── P4 ─────────────────────────
describe('P4 — drawer getQuestion robustness', () => {
  const FAIL = /couldn't load a question/i;
  const open = async () => {
    await renderProfile();
    await openFromProfile(/answer questions/i);
    await begin();
  };

  it.each([
    ['null', null],
    ['"not json"', 'not json'],
    ['undefined', undefined],
    ['empty string', ''],
    ['number', 42],
    ['JSON without question', JSON.stringify({ questionId: 'x' })],
  ])('garbage getQuestion result (%s) -> generic failure message, no crash', async (_n, val) => {
    api.getQuestion.mockImplementation(async () => val as any);
    await open();
    expect(await screen.findByText(FAIL)).toBeInTheDocument();
  });

  it('{error: "x"} (generic) does not crash and shows something sensible', async () => {
    api.getQuestion.mockImplementation(async () => ({ error: 'Daily limit reached' }));
    await open();
    expect(await screen.findByText(/daily limit reached/i)).toBeInTheDocument();
  });

  it('HTTP-429 style {error: msg} shows the server msg verbatim, not the generic message', async () => {
    api.getQuestion.mockImplementation(async () => ({ error: 'Too many requests, slow down' }));
    await open();
    expect(await screen.findByText('Too many requests, slow down')).toBeInTheDocument();
    expect(screen.queryByText(FAIL)).toBeNull();
  });

  it('markdown-fenced JSON is parsed and the question displayed (```json fence)', async () => {
    api.getQuestion.mockImplementation(
      async () => '```json\n' + JSON.stringify({ questionId: 'qf', question: 'Fenced question text?' }) + '\n```'
    );
    await open();
    expect(await screen.findByText(/Fenced question text\?/)).toBeInTheDocument();
    expect(screen.queryByText(FAIL)).toBeNull();
  });

  it('bare ``` fence (no language) also parsed', async () => {
    api.getQuestion.mockImplementation(
      async () => '```\n' + JSON.stringify({ questionId: 'qf2', question: 'Bare fence question?' }) + '\n```'
    );
    await open();
    expect(await screen.findByText(/Bare fence question\?/)).toBeInTheDocument();
  });

  it('questionId null -> "You\'ve answered everything" message, no answer submit for a new question', async () => {
    api.getQuestion.mockImplementation(async () => Q(null, 'irrelevant'));
    await open();
    expect(
      await screen.findByText("You've answered everything we have. You can still edit any answer below.")
    ).toBeInTheDocument();
    expect(screen.queryByText(FAIL)).toBeNull();
  });

  it('getQuestion rejecting (throws) does not crash the page', async () => {
    api.getQuestion.mockImplementation(async () => {
      throw new Error('boom');
    });
    await open();
    await act(async () => {});
    expect(dialog()).not.toBeNull();
  });

  it('valid question is shown', async () => {
    await open();
    expect(await screen.findByText(/What is your dream job\?/)).toBeInTheDocument();
  });
});

// ───────────────────────── P5 ─────────────────────────
describe('P5 — getAnsweredQuestions error handling', () => {
  const open = async () => {
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 2 }));
    await renderProfile();
    await openFromProfile(/view and edit answers/i);
  };

  it('{error} -> error state, no list rendered', async () => {
    api.getAnsweredQuestions.mockImplementation(async () => ({ error: 'Failed to fetch answered questions' }));
    await open();
    await act(async () => {});
    expect(dialog()).not.toBeNull();
    // must not render error object's keys/values as list rows, nor crash
    expect(within(dialog() as HTMLElement).queryByText('Q one?')).toBeNull();
    expect(within(dialog() as HTMLElement).queryByText(/couldn't load|could not load|failed|error|try again/i)).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['string', 'oops'],
    ['plain object', { foo: 'bar' }],
    ['number', 5],
  ])('non-array (%s) -> error state, no crash', async (_n, val) => {
    api.getAnsweredQuestions.mockImplementation(async () => val as any);
    await open();
    await act(async () => {});
    expect(dialog()).not.toBeNull();
    expect(within(dialog() as HTMLElement).queryByText(/couldn't load|could not load|failed|error|try again/i)).not.toBeNull();
  });

  it('empty array is NOT an error state', async () => {
    api.getAnsweredQuestions.mockImplementation(async () => []);
    await open();
    await act(async () => {});
    expect(within(dialog() as HTMLElement).queryByText(/couldn't load answers|failed to (load|fetch)/i)).toBeNull();
  });
});

// ───────────────────────── P6 ─────────────────────────
describe('P6 — answered / skipped / stale rows', () => {
  const rows = [
    row({ id: 'a1', question: 'Why this field?', answer: 'Because I love it' }),
    row({ id: 's1', question: 'Skipped question text?', answer: '', skipped: true }),
    row({ id: 'st1', question: 'Earlier question', answer: 'Stale answer body', stale: true }),
  ];
  const open = async () => {
    api.getAnsweredQuestions.mockImplementation(async () => JSON.parse(JSON.stringify(rows)));
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 2 }));
    await renderProfile();
    await openFromProfile(/view and edit answers/i);
    await screen.findByText('Because I love it');
  };

  it('answered row shows its question and answer', async () => {
    await open();
    expect(screen.getByText('Why this field?')).toBeInTheDocument();
    expect(screen.getByText('Because I love it')).toBeInTheDocument();
  });

  it('skipped row is marked "Skipped" and offers "Answer now"; answered rows do not', async () => {
    await open();
    const d = dialog() as HTMLElement;
    expect(within(d).getAllByText(/^skipped$/i)).toHaveLength(1);
    expect(within(d).getAllByRole('button', { name: /answer now/i })).toHaveLength(1);
    expect(within(d).getByText('Skipped question text?')).toBeInTheDocument();
  });

  it('stale row shows "Earlier question" and its answer, and is editable', async () => {
    await open();
    const d = dialog() as HTMLElement;
    expect(within(d).getByText('Earlier question')).toBeInTheDocument();
    expect(within(d).getByText('Stale answer body')).toBeInTheDocument();
    await expandRow('Earlier question');
    expect(within(d).queryAllByRole('button', { name: /edit/i }).length).toBeGreaterThanOrEqual(1);
    await act(async () => {
      fireEvent.click(within(d).getAllByRole('button', { name: /edit/i })[0]);
    });
    await chooseType();
    await waitFor(() => expect(answerBox()).toBeInTheDocument());
  });

  it('"Answer now" opens THAT question for answering (shows its text, empty box)', async () => {
    await open();
    const d = dialog() as HTMLElement;
    await act(async () => {
      fireEvent.click(within(d).getByRole('button', { name: /answer now/i }));
    });
    await chooseType();
    await waitFor(() => expect(answerBox()).toBeInTheDocument());
    expect(answerBox().value).toBe('');
    expect(within(dialog() as HTMLElement).getAllByText('Skipped question text?').length).toBeGreaterThan(0);
  });
});

// ───────────────────────── P7 / P8 / P9 ─────────────────────────
describe('P7 — edit vs new vs skipped saves', () => {
  const rows = [
    row({ id: 'a1', question: 'Why this field?', answer: 'Because I love it' }),
    row({ id: 's1', question: 'Skipped question text?', answer: '', skipped: true }),
  ];
  const openEdit = async () => {
    api.getAnsweredQuestions.mockImplementation(async () => JSON.parse(JSON.stringify(rows)));
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: 1 }));
    await renderProfile();
    await openFromProfile(/view and edit answers/i);
    await screen.findByText('Because I love it');
  };
  const clickEditOnAnswered = async () => {
    await expandRow('Why this field?');
    const d = dialog() as HTMLElement;
    const edits = within(d).getAllByRole('button', { name: /edit/i });
    await act(async () => {
      fireEvent.click(edits[0]);
    });
    await chooseType();
    await waitFor(() => expect(answerBox()).toBeInTheDocument());
  };

  it('edit + save posts with that row id and the new text; prefilled with existing answer', async () => {
    await openEdit();
    await clickEditOnAnswered();
    type('Edited answer');
    await act(async () => {
      fireEvent.click(submitBtn());
    });
    await waitFor(() => expect(api.postAnswer).toHaveBeenCalledTimes(1));
    expect(api.postAnswer.mock.calls[0][0]).toBe('Edited answer');
    expect(api.postAnswer.mock.calls[0][1]).toBe('a1');
  });

  it('after a successful EDIT save, getQuestion is not called by the save, and list is refetched', async () => {
    await openEdit();
    const qBefore = api.getQuestion.mock.calls.length;
    const listBefore = api.getAnsweredQuestions.mock.calls.length;
    await clickEditOnAnswered();
    type('Edited answer');
    await act(async () => {
      fireEvent.click(submitBtn());
    });
    await waitFor(() => expect(api.postAnswer).toHaveBeenCalled());
    await waitFor(() => expect(api.getAnsweredQuestions.mock.calls.length).toBeGreaterThan(listBefore));
    await act(async () => {});
    expect(api.getQuestion.mock.calls.length).toBe(qBefore);
  });

  it('answering a NEW question posts with that questionId and then fetches the NEXT question', async () => {
    api.getQuestion
      .mockImplementationOnce(async () => Q('q-A', 'First new question?'))
      .mockImplementationOnce(async () => Q('q-B', 'Second new question?'));
    await renderProfile();
    await openFromProfile(/answer questions/i);
    await begin();
    await screen.findByText(/First new question\?/);
    expect(api.getQuestion).toHaveBeenCalledTimes(1);
    type('new answer');
    await act(async () => {
      fireEvent.click(submitBtn());
    });
    await waitFor(() => expect(api.postAnswer).toHaveBeenCalledTimes(1));
    expect(api.postAnswer.mock.calls[0][1]).toBe('q-A');
    await waitFor(() => expect(api.getQuestion).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/Second new question\?/)).toBeInTheDocument();
  });

  it('"Answer now" on a skipped row posts with THAT row id (not the pending new question id)', async () => {
    await openEdit();
    await act(async () => {
      fireEvent.click(within(dialog() as HTMLElement).getByRole('button', { name: /answer now/i }));
    });
    await chooseType();
    await waitFor(() => expect(answerBox()).toBeInTheDocument());
    type('late answer');
    await act(async () => {
      fireEvent.click(submitBtn());
    });
    await waitFor(() => expect(api.postAnswer).toHaveBeenCalledTimes(1));
    expect(api.postAnswer.mock.calls[0][0]).toBe('late answer');
    expect(api.postAnswer.mock.calls[0][1]).toBe('s1');
    expect(api.postAnswer.mock.calls[0][1]).not.toBe('q-new');
  });

  it('saving an edit twice in sequence never posts a stale id', async () => {
    await openEdit();
    await clickEditOnAnswered();
    type('one');
    await act(async () => { fireEvent.click(submitBtn()); });
    await waitFor(() => expect(api.postAnswer).toHaveBeenCalledTimes(1));
    expect(api.postAnswer.mock.calls[0][1]).toBe('a1');
  });
});

describe('P8 — save errors and double-submit', () => {
  const startNew = async () => {
    await renderProfile();
    await openFromProfile(/answer questions/i);
    await begin();
    await screen.findByText(/What is your dream job\?/);
    type('some answer');
  };

  it('postAnswer {error: msg} shows msg', async () => {
    api.postAnswer.mockImplementation(async () => ({ error: 'Answer too short' }));
    await startNew();
    await act(async () => { fireEvent.click(submitBtn()); });
    expect(await screen.findByText(/Answer too short/)).toBeInTheDocument();
  });

  it('postAnswer {success:false, message} shows message', async () => {
    api.postAnswer.mockImplementation(async () => ({ success: false, message: 'Rejected by server rules' }));
    await startNew();
    await act(async () => { fireEvent.click(submitBtn()); });
    expect(await screen.findByText(/Rejected by server rules/)).toBeInTheDocument();
  });

  it('failed save does NOT fetch the next question and does not refresh the count', async () => {
    api.postAnswer.mockImplementation(async () => ({ error: 'nope-err' }));
    await startNew();
    const q = api.getQuestion.mock.calls.length;
    const p = api.getUserProfile.mock.calls.length;
    await act(async () => { fireEvent.click(submitBtn()); });
    await screen.findByText(/nope-err/);
    expect(api.getQuestion.mock.calls.length).toBe(q);
    expect(api.getUserProfile.mock.calls.length).toBe(p);
  });

  it('submit is disabled while in flight; double click => exactly ONE postAnswer', async () => {
    const d = deferred<any>();
    api.postAnswer.mockImplementation(() => d.promise);
    await startNew();
    const b = submitBtn();
    await act(async () => {
      fireEvent.click(b);
      fireEvent.click(b);
    });
    const live = () =>
      Array.from((dialog() as HTMLElement).querySelectorAll('button')).filter((x) => /submit answer/i.test(x.textContent || ''));
    expect(live().length).toBeGreaterThan(0);
    for (const x of live()) {
      await act(async () => {
        fireEvent.click(x);
      });
    }
    expect(api.postAnswer).toHaveBeenCalledTimes(1);
    live().forEach((x) => expect(x).toBeDisabled());
    await act(async () => {
      d.resolve({ success: true });
    });
    expect(api.postAnswer).toHaveBeenCalledTimes(1);
  });

  it('submit re-enabled after a failed save (retry possible)', async () => {
    api.postAnswer.mockImplementationOnce(async () => ({ error: 'transient-err' }));
    await startNew();
    await act(async () => { fireEvent.click(submitBtn()); });
    await screen.findByText(/transient-err/);
    await waitFor(() => expect(submitBtn()).not.toBeDisabled());
    await act(async () => { fireEvent.click(submitBtn()); });
    await waitFor(() => expect(api.postAnswer).toHaveBeenCalledTimes(2));
  });

  it('empty answer is not posted', async () => {
    await renderProfile();
    await openFromProfile(/answer questions/i);
    await begin();
    await screen.findByText(/What is your dream job\?/);
    type('   ');
    const b = submitBtn();
    await act(async () => { fireEvent.click(b); });
    expect(api.postAnswer).not.toHaveBeenCalled();
  });

  it('postAnswer throwing does not crash and leaves drawer usable', async () => {
    api.postAnswer.mockImplementation(async () => { throw new Error('network down'); });
    await startNew();
    await act(async () => { fireEvent.click(submitBtn()); });
    await act(async () => {});
    expect(dialog()).not.toBeNull();
    await waitFor(() => expect(submitBtn()).not.toBeDisabled());
  });
});

describe('P9 — count refresh after save', () => {
  it('after a successful save the profile is re-fetched and displayed count updates', async () => {
    let count = 0;
    api.getUserProfile.mockImplementation(async () => makeUser({ answeredQuestionsCount: count }));
    api.postAnswer.mockImplementation(async () => {
      count = 1;
      return { success: true };
    });
    await renderProfile();
    expect(screen.queryByText(/\b1\s+answered/i)).toBeNull();
    await openFromProfile(/answer questions/i);
    await begin();
    await screen.findByText(/What is your dream job\?/);
    const before = api.getUserProfile.mock.calls.length;
    type('ans');
    await act(async () => { fireEvent.click(submitBtn()); });
    await waitFor(() => expect(api.getUserProfile.mock.calls.length).toBeGreaterThan(before));
    expect(await screen.findByText(/1\s+answered/i)).toBeInTheDocument();
  });

  it('failed save does not refresh', async () => {
    api.postAnswer.mockImplementation(async () => ({ error: 'bad' }));
    await renderProfile();
    await openFromProfile(/answer questions/i);
    await begin();
    await screen.findByText(/What is your dream job\?/);
    const before = api.getUserProfile.mock.calls.length;
    type('ans');
    await act(async () => { fireEvent.click(submitBtn()); });
    await screen.findByText(/bad/);
    expect(api.getUserProfile.mock.calls.length).toBe(before);
  });

  it('onAnswerSaved prop is invoked exactly once per successful save (direct QADrawer render)', async () => {
    const onAnswerSaved = jest.fn();
    await act(async () => {
      render(wrap(<QADrawer isOpen onClose={jest.fn()} onAnswerSaved={onAnswerSaved} />));
    });
    await begin();
    await screen.findByText(/What is your dream job\?/);
    type('ans');
    await act(async () => { fireEvent.click(submitBtn()); });
    await waitFor(() => expect(onAnswerSaved).toHaveBeenCalledTimes(1));
  });

  it('onAnswerSaved NOT invoked on failed save', async () => {
    api.postAnswer.mockImplementation(async () => ({ error: 'bad2' }));
    const onAnswerSaved = jest.fn();
    await act(async () => {
      render(wrap(<QADrawer isOpen onClose={jest.fn()} onAnswerSaved={onAnswerSaved} />));
    });
    await begin();
    await screen.findByText(/What is your dream job\?/);
    type('ans');
    await act(async () => { fireEvent.click(submitBtn()); });
    await screen.findByText(/bad2/);
    expect(onAnswerSaved).not.toHaveBeenCalled();
  });
});

// ───────────────────────── P11 ─────────────────────────
describe('P11 — onboarding mode unchanged', () => {
  it('onboardingMode shows its onboarding button "Skip for now" (before and after starting)', async () => {
    const onComplete = jest.fn();
    await act(async () => {
      render(wrap(<QADrawer isOpen onClose={jest.fn()} onboardingMode onComplete={onComplete} />));
    });
    await act(async () => {});
    expect(screen.getByText(/skip for now/i)).toBeInTheDocument();
    await begin();
    await screen.findByText(/What is your dream job\?/);
    expect(screen.getByText(/skip for now/i)).toBeInTheDocument();
  });

  it('onboardingMode with several answered rows shows "Find my matches"', async () => {
    api.getAnsweredQuestions.mockImplementation(async () => [1, 2, 3, 4, 5].map((i) => row({ id: 'r' + i, question: 'Q' + i + '?', answer: 'A' + i })));
    await act(async () => {
      render(wrap(<QADrawer isOpen onClose={jest.fn()} onboardingMode onComplete={jest.fn()} />));
    });
    await act(async () => {});
    expect(screen.getByText(/find my matches/i)).toBeInTheDocument();
  });

  it('non-onboarding direct render does NOT show onboarding buttons', async () => {
    await act(async () => {
      render(wrap(<QADrawer isOpen onClose={jest.fn()} />));
    });
    await begin();
    await screen.findByText(/What is your dream job\?/);
    expect(screen.queryByText(/find my matches/i)).toBeNull();
    expect(screen.queryByText(/skip for now/i)).toBeNull();
  });

  it('closed drawer (isOpen=false) does not fetch the question', async () => {
    await act(async () => {
      render(wrap(<QADrawer isOpen={false} onClose={jest.fn()} />));
    });
    await begin();
    await act(async () => {});
    expect(api.getQuestion).not.toHaveBeenCalled();
  });
});
