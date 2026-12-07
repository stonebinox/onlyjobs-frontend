import { createApiClient } from '@/lib/apiClient';

// R7 seam: the real client must resolve getMatchQnAHistory to the backend JSON unchanged.
const body = {
  success: true,
  qnaHistory: [{ _id: '1', question: 'q', answer: 'a', createdAt: 'c', updatedAt: 'u', unseenContent: true }],
};

it('getMatchQnAHistory resolves to the response JSON', async () => {
  const fetchMock = jest.fn(async (_url: unknown) => ({
    ok: true, status: 200, headers: { get: () => 'application/json' },
    json: async () => body, text: async () => JSON.stringify(body),
  }));
  (global as any).fetch = fetchMock;
  const client = (createApiClient as any)(async () => 'token');
  await expect(client.getMatchQnAHistory('m1')).resolves.toEqual(body);
  expect(String(fetchMock.mock.calls[0][0])).toContain('/match-qna/m1');
});

describe('createAnswer seam', () => {
  const API = 'http://api.test.local/api';
  const previous = process.env.NEXT_PUBLIC_API_URL;
  afterAll(() => { process.env.NEXT_PUBLIC_API_URL = previous; });

  const setup = (response: unknown) => {
    process.env.NEXT_PUBLIC_API_URL = API;
    const fetchMock = jest.fn(async (_url: unknown, _init?: any) => ({
      ok: true, status: 200, headers: { get: () => 'application/json' },
      json: async () => response, text: async () => JSON.stringify(response),
    }));
    (global as any).fetch = fetchMock;
    let client: any;
    jest.isolateModules(() => {
      client = (require('@/lib/apiClient').createApiClient as any)(async () => 'token');
    });
    return { client, fetchMock };
  };

  const sent = (fetchMock: jest.Mock) => {
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${API}/users/create-answer`);
    expect(init.method).toBe('POST');
    return JSON.parse(init.body);
  };

  it('POSTs all fields including unseenContentNotes', async () => {
    const { client, fetchMock } = setup({ success: true, answer: 'a' });
    await client.createAnswer('Q?', 'job1', 'keep it casual', true, 'my take');
    expect(sent(fetchMock)).toEqual({
      question: 'Q?', jobResultId: 'job1', customInstructions: 'keep it casual',
      regenerate: true, unseenContentNotes: 'my take',
    });
  });

  it('carries notes when the other optionals are omitted', async () => {
    const { client, fetchMock } = setup({ success: true, answer: 'a' });
    await client.createAnswer('Q?', undefined, undefined, undefined, 'only notes');
    const body = sent(fetchMock);
    expect(body.question).toBe('Q?');
    expect(body.unseenContentNotes).toBe('only notes');
  });

  it('leaves unseenContentNotes absent when omitted', async () => {
    const { client, fetchMock } = setup({ success: true, answer: 'a' });
    await client.createAnswer('Q?', 'job1', 'brief', false);
    const body = sent(fetchMock);
    expect(body.unseenContentNotes).toBeUndefined();
    expect(body).toMatchObject({ question: 'Q?', jobResultId: 'job1', customInstructions: 'brief' });
    expect(body.regenerate ?? false).toBe(false);
  });

  it('returns a 200 UNSEEN_CONTENT response intact', async () => {
    const blocked = { success: false, code: 'UNSEEN_CONTENT', kind: 'media', reference: 'this audio', message: 'cannot open it' };
    const { client } = setup(blocked);
    await expect(client.createAnswer('Q?', 'job1')).resolves.toEqual(blocked);
  });
});
