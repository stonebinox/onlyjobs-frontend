import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { ChakraProvider } from '@chakra-ui/react';

const mockCreateAnswer = jest.fn();
const mockHistory = jest.fn();
jest.mock('@/lib/apiClient', () => ({
  createApiClient: () => ({
    createAnswer: (...a: any[]) => mockCreateAnswer(...a),
    getMatchQnAHistory: (...a: any[]) => mockHistory(...a),
  }),
}));

import { GenerateAnswer } from '@/components/Dashboard/GenerateAnswer';

const CAUTION = "This question points to content the assistant couldn't open. Check this answer against it before you submit.";
const WARNING = /The answer shown was drafted without the link being read and shouldn['’]t be submitted as-is\./;
const FLAGGED_Q = 'please visit xyz.com/some-slug and tell us what you think';
const item = (id: string, question: string, answer: string, unseenContent: boolean) => ({
  _id: id, question, answer, unseenContent,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
});
const history = (...qnaHistory: ReturnType<typeof item>[]) => ({ success: true, qnaHistory });
const blocked = { success: false, code: 'UNSEEN_CONTENT', kind: 'link', reference: 'xyz.com/some-slug', message: 'm' };

beforeAll(() => { window.scrollTo = jest.fn(); });
beforeEach(() => { mockCreateAnswer.mockReset(); mockHistory.mockReset(); });

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 40)); });
async function setup() {
  render(<ChakraProvider><GenerateAnswer jobResultId="m1" /></ChakraProvider>);
  await tick();
}
async function expand(question: string) {
  const button = screen.getByRole('button', { name: new RegExp(question.slice(0, 20).replace(/[.?]/g, '\\$&')) });
  fireEvent.click(button);
  await tick();
  return document.getElementById(button.getAttribute('aria-controls')!)!;
}
const ask = (q: string) => fireEvent.change(screen.getByPlaceholderText('Paste your question here'), { target: { value: q } });
async function click(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
  await tick();
}

describe('R7: history caution', () => {
  it('renders inside flagged items only', async () => {
    mockHistory.mockResolvedValue(history(
      item('1', FLAGGED_Q, 'A_FLAGGED', true),
      item('2', 'What is your experience with React?', 'A_CLEAN', false),
      item('3', 'Watch the video above', 'A_FLAGGED_TWO', true),
    ));
    await setup();
    expect(mockHistory).toHaveBeenCalledWith('m1');
    const first = await expand(FLAGGED_Q);
    expect(within(first).getByTestId('qa-history-unseen-caution').textContent).toBe(CAUTION);
    const second = await expand('What is your experience with React?');
    expect(second.textContent).toContain('A_CLEAN');
    expect(within(second).queryByTestId('qa-history-unseen-caution')).toBeNull();
    const third = await expand('Watch the video above');
    expect(within(third).getByTestId('qa-history-unseen-caution').textContent).toBe(CAUTION);
    expect(screen.getAllByTestId('qa-history-unseen-caution')).toHaveLength(2);
    expect(CAUTION).not.toMatch(/[–—]/);
  });

  it('follows the server flag, not a client-side guess', async () => {
    mockHistory.mockResolvedValue(history(item('1', FLAGGED_Q, 'A', false)));
    await setup();
    await expand(FLAGGED_Q);
    expect(screen.queryByTestId('qa-history-unseen-caution')).toBeNull();
  });
  // C4: history items have never had a Copy button (history Copy assertions removed).
});

describe('blocked request with R7 history present', () => {
  it('regenerate keeps the prior answer, warns, disables the main Copy', async () => {
    mockHistory
      .mockResolvedValueOnce(history())
      .mockResolvedValue(history(item('1', FLAGGED_Q, 'PRIOR_ANSWER', true)));
    mockCreateAnswer.mockResolvedValueOnce({ success: true, answer: 'PRIOR_ANSWER' }).mockResolvedValueOnce(blocked);
    await setup();
    ask(FLAGGED_Q);
    await click(/^generate$/i);
    await click(/regenerate/i);
    expect(mockCreateAnswer.mock.calls[1][3]).toBe(true);
    expect(screen.getAllByText('PRIOR_ANSWER').length).toBeGreaterThan(0);
    expect(screen.getByTestId('unseen-content-notice').textContent).toMatch(WARNING);
    expect(screen.getByRole('button', { name: /^copy$/i })).toBeDisabled();
  });

  it('asking a history question again after a fresh mount keeps the history answer and shows the notice', async () => {
    mockHistory.mockResolvedValue(history(item('1', FLAGGED_Q, 'PRIOR_ANSWER', true)));
    mockCreateAnswer.mockResolvedValue(blocked);
    await setup();
    ask(FLAGGED_Q);
    await click(/^generate$/i);
    const panel = await expand(FLAGGED_Q);
    expect(panel.textContent).toContain('PRIOR_ANSWER');
    expect(screen.getByTestId('unseen-content-notice')).toBeInTheDocument();
    // no main answer card exists on this path, so there must be no enabled main Copy
    expect(screen.queryAllByRole('button', { name: /^copy$/i }).filter((b) => !panel.contains(b) && !(b as HTMLButtonElement).disabled)).toHaveLength(0);
  });
});
