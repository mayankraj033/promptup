import { callOpenRouter } from '@/lib/client';
import {
  asMarkdown,
  examples,
  models,
  runModel,
  sampleComparison,
  shuffled,
} from '@/lib/playground';

jest.mock('@/lib/client', () => ({ callOpenRouter: jest.fn() }));
const invoke = jest.mocked(callOpenRouter);
const signal = new AbortController().signal;

beforeEach(() => {
  invoke.mockReset();
});

it('shows illustrative samples without a network call', () => {
  examples.forEach((example, index) => {
    const comparison = sampleComparison(index);
    expect(comparison.prompt).toBe(example.prompt);
    expect(comparison.results).toHaveLength(3);
    expect(asMarkdown(comparison)).toContain('Illustrative examples');
  });
  expect(invoke).not.toHaveBeenCalled();
});

it('shuffles without changing the original answer order or dropping a model', () => {
  const ids = models.map((m) => m.id);
  const order = shuffled(ids);
  expect(order).not.toBe(ids);
  expect(ids).toEqual(models.map((m) => m.id));
  expect(new Set(order)).toEqual(new Set(ids));
});

it('keeps models and preferences attached to their text even if the first reply arrives last', async () => {
  let resolveFirst!: (value: { text: string }) => void;
  invoke
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    )
    .mockResolvedValueOnce({ text: 'Second answer' });
  const first = runModel(models[0], 'Hello', 'test-token', signal);
  const second = await runModel(models[1], 'Hello', 'test-token', signal);
  expect(invoke).toHaveBeenNthCalledWith(2, {
    model: models[1].id,
    apiKey: 'test-token',
    messages: [{ role: 'user', content: 'Hello' }],
    signal,
  });
  resolveFirst({ text: 'First answer' });
  const report = asMarkdown(
    { prompt: 'Hello', sample: false, results: [await first, second] },
    models[1].id,
  );
  expect(report).toContain(models[1].name + ' (preferred)\n\nSecond answer');
  expect(report).toContain(models[0].name + '\n\nFirst answer');
  expect(report).not.toContain('test-token');
});

it.each([401, 402, 404, 429, 503])(
  'handles provider status %i as an error, not an answer',
  async (code) => {
    invoke.mockResolvedValueOnce({ text: 'internal details', code });
    const result = await runModel(models[0], 'Hi', 'test-token', signal);
    expect(result.error).toBeTruthy();
    expect(result.text).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain('internal details');
  },
);

it('handles stopped requests', async () => {
  invoke.mockRejectedValueOnce(new Error('aborted'));
  const controller = new AbortController();
  controller.abort();
  const result = await runModel(models[0], 'Hi', 'test-token', controller.signal);
  expect(result.error).toMatch(/stopped/);
});
