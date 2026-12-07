import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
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

const Q = 'please visit xyz.com/some-slug and tell us what you think';
const REF = 'xyz.com/some-slug';
const WARNING = /The answer shown was drafted without the link being read and shouldn['’]t be submitted as-is\./;
const blocked = (reference = REF) => ({
  success: false, code: 'UNSEEN_CONTENT', kind: 'link', reference,
  message: 'I cannot open links.',
});
const ok = (answer: string) => ({ success: true, answer });

beforeEach(() => {
  mockCreateAnswer.mockReset();
  mockHistory.mockReset();
  mockHistory.mockResolvedValue({ success: true, qnaHistory: [] });
});

async function setup(props: { jobResultId?: string } = { jobResultId: 'm1' }) {
  const utils = render(<ChakraProvider><GenerateAnswer {...props} /></ChakraProvider>);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return utils;
}
const questionBox = () => screen.getByPlaceholderText('Paste your question here');
const ask = (q: string) => fireEvent.change(questionBox(), { target: { value: q } });
async function click(name: RegExp, index = 0) {
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name })[index]);
    await new Promise((r) => setTimeout(r, 30));
  });
}
const generate = () => click(/^(generate|generate answer)$/i);
const regenerate = (i = 0) => click(/regenerate/i, i);
const notesBox = (ref = REF) => screen.getByRole('textbox', { name: `Your take on ${ref}` }) as HTMLTextAreaElement;
const notice = () => screen.getByTestId('unseen-content-notice');
const copyButtons = () => screen.queryAllByRole('button', { name: /^copy$/i }) as HTMLButtonElement[];
const lastCall = () => mockCreateAnswer.mock.calls[mockCreateAnswer.mock.calls.length - 1];

describe('Generate blocked', () => {
  it.each([['with jobResultId', { jobResultId: 'm1' }], ['without jobResultId', {}]])(
    'shows the notice and a focused notes textarea (%s)', async (_n, props) => {
      mockCreateAnswer.mockResolvedValue(blocked());
      await setup(props);
      ask(Q);
      await generate();
      expect(notice()).toHaveAttribute('role', 'alert');
      expect(notice().textContent).toContain(REF);
      expect(notice().textContent).not.toMatch(/[–—]/);
      expect(notice().textContent).not.toMatch(WARNING);
      const box = notesBox();
      expect(box.tagName).toBe('TEXTAREA');
      expect(box).toHaveAttribute('maxlength', '1000');
      await waitFor(() => expect(box).toHaveFocus());
      expect(lastCall()[4] || '').toBe('');
    });

  it('works with the sentinel-style reference', async () => {
    mockCreateAnswer.mockResolvedValue(blocked('the content it mentions'));
    await setup();
    ask('What did our founder say?');
    await generate();
    expect(notice().textContent).toContain('the content it mentions');
    await waitFor(() => expect(notesBox('the content it mentions')).toHaveFocus());
  });

  it('refocuses the textarea on a second block', async () => {
    mockCreateAnswer.mockResolvedValue(blocked());
    await setup();
    ask(Q);
    await generate();
    act(() => { notesBox().blur(); });
    expect(notesBox()).not.toHaveFocus();
    await generate();
    await waitFor(() => expect(notesBox()).toHaveFocus());
  });

  it('sends typed notes on the next Generate, then clears the notice on success', async () => {
    mockCreateAnswer.mockResolvedValueOnce(blocked()).mockResolvedValueOnce(ok('NOTED_ANSWER'));
    await setup();
    ask(Q);
    await generate();
    fireEvent.change(notesBox(), { target: { value: 'They argue for small teams' } });
    await generate();
    expect(lastCall()[0]).toBe(Q);
    expect(lastCall()[1]).toBe('m1');
    expect(lastCall()[4]).toBe('They argue for small teams');
    expect(screen.getByText('NOTED_ANSWER')).toBeInTheDocument();
    expect(screen.queryByTestId('unseen-content-notice')).toBeNull();
    expect(copyButtons()[0]).not.toBeDisabled();
  });

  it('does not send notes for a different question', async () => {
    mockCreateAnswer.mockResolvedValueOnce(blocked()).mockResolvedValue(ok('OTHER'));
    await setup();
    ask(Q);
    await generate();
    fireEvent.change(notesBox(), { target: { value: 'private take on the slug' } });
    ask('What is your experience with React?');
    await generate();
    expect(lastCall()[4] || '').toBe('');
    expect(copyButtons()[0]).not.toBeDisabled();
  });

  it('does not carry notes into another blocked question', async () => {
    mockCreateAnswer.mockResolvedValueOnce(blocked()).mockResolvedValue(blocked('b.io/y'));
    await setup();
    ask(Q);
    await generate();
    fireEvent.change(notesBox(), { target: { value: 'take A' } });
    ask('Please read b.io/y');
    await generate();
    expect(lastCall()[4] || '').toBe('');
    expect(notesBox('b.io/y').value).toBe('');
  });
});

describe('Regenerate blocked', () => {
  async function answeredThenBlocked() {
    mockCreateAnswer.mockResolvedValueOnce(ok('PRIOR_ANSWER')).mockResolvedValueOnce(blocked());
    await setup();
    ask(Q);
    await generate();
    expect(copyButtons()[0]).not.toBeDisabled();
    await regenerate();
  }

  it('keeps the prior answer, warns, disables Copy, focuses notes', async () => {
    await answeredThenBlocked();
    expect(lastCall()[3]).toBe(true);
    expect(screen.getByText('PRIOR_ANSWER')).toBeInTheDocument();
    expect(notice().textContent).toMatch(WARNING);
    expect(notice().textContent).not.toMatch(/[–—]/);
    expect(copyButtons()).toHaveLength(1);
    expect(copyButtons()[0]).toBeDisabled();
    await waitFor(() => expect(notesBox()).toHaveFocus());
  });

  it('Regenerate with notes sends them and re-enables Copy', async () => {
    await answeredThenBlocked();
    mockCreateAnswer.mockResolvedValueOnce(ok('FRESH_ANSWER'));
    fireEvent.change(notesBox(), { target: { value: 'my take' } });
    await regenerate();
    expect(lastCall()[3]).toBe(true);
    expect(lastCall()[4]).toBe('my take');
    expect(screen.getByText('FRESH_ANSWER')).toBeInTheDocument();
    expect(screen.queryByTestId('unseen-content-notice')).toBeNull();
    expect(copyButtons()[0]).not.toBeDisabled();
  });

  // The component shows one answer card at a time (observed in the rendered DOM).
  it('a different question afterwards gets a working Copy and no stale warning', async () => {
    await answeredThenBlocked();
    mockCreateAnswer.mockResolvedValueOnce(ok('UNRELATED'));
    ask('Why Acme?');
    await generate();
    expect(screen.getByText('UNRELATED')).toBeInTheDocument();
    expect(screen.queryByText(WARNING)).toBeNull();
    expect(copyButtons()[0]).not.toBeDisabled();
  });

  it('Generate blocked for another question leaves the shown answer copyable, without the warning', async () => {
    mockCreateAnswer.mockResolvedValueOnce(ok('SAFE_ANSWER')).mockResolvedValueOnce(blocked());
    await setup();
    ask('Why Acme?');
    await generate();
    ask(Q);
    await generate();
    expect(notice().textContent).not.toMatch(WARNING);
    if (screen.queryByText('SAFE_ANSWER')) expect(copyButtons()[0]).not.toBeDisabled();
  });

  it('Generate (not Regenerate) blocked for the question whose answer is shown disables Copy', async () => {
    mockCreateAnswer.mockResolvedValueOnce(ok('PRIOR_ANSWER')).mockResolvedValueOnce(blocked());
    await setup();
    ask(Q);
    await generate();
    ask(Q);
    await generate();
    expect(screen.getByText('PRIOR_ANSWER')).toBeInTheDocument();
    expect(notice().textContent).toMatch(WARNING);
    expect(copyButtons()[0]).toBeDisabled();
  });
});
