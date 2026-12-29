import { callOpenRouter } from './client';

// Keep the provider ID next to the name people see in the picker.
export const models = [
  { name: 'GPT-5 mini', id: 'openai/gpt-5-mini', icon: 'openai' },
  { name: 'Claude Sonnet 4.5', id: 'anthropic/claude-sonnet-4.5', icon: 'claude' },
  { name: 'Gemini 2.5 Flash', id: 'google/gemini-2.5-flash', icon: 'gemini' },
  { name: 'DeepSeek V3.2', id: 'deepseek/deepseek-v3.2', icon: 'deepseek' },
  { name: 'Llama 3.3 70B', id: 'meta-llama/llama-3.3-70b-instruct', icon: 'meta' },
  { name: 'GPT-OSS 120B', id: 'openai/gpt-oss-120b', icon: 'openai' },
];

export type Model = (typeof models)[number];
export type Result = { model: Model; text?: string; error?: string; ms?: number };
export type Comparison = { prompt: string; sample: boolean; results: Result[] };

export const examples = [
  {
    label: 'Explain a concept',
    prompt: 'Explain recursion using a real-world analogy.',
    answers: [
      'Imagine opening a set of **Russian nesting dolls**. Each doll holds a smaller version of itself. You repeat the same action until you reach the smallest, solid doll.\n\nThat last doll is the **base case**. It tells you when to stop.',
      'You’re at the back of a queue. To find your position, you ask the person ahead, “What number are you?” They ask the same question, all the way to the front.\n\nThe first person says **one**. Each person adds one and passes the answer back.',
      'Think of searching a **folder** for a photo. You check each file. If you find a subfolder, you search it using exactly the same steps.\n\nEvery search ends when you find the photo or run out of files and folders to check.',
    ],
  },
  {
    label: 'Write code',
    prompt: 'Show me a short way to reverse a string in Java, and explain how it works.',
    answers: [
      'Use **StringBuilder** for a one-line solution.\n\n```java\nString result = new StringBuilder(text)\n    .reverse().toString();\n```\n\nThe builder reverses its characters, then returns a new string.',
      'Wrap the operation in a reusable method.\n\n```java\nString reverse(String s) {\n    return new StringBuilder(s)\n        .reverse().toString();\n}\n```\n\nCalling `reverse("cat")` returns `"tac"`. The original string stays the same.',
      'To see the algorithm, walk backward through the text one code point at a time.\n\n```java\nvar out = new StringBuilder();\nfor (int i = text.length(); i > 0;) {\n    int c = text.codePointBefore(i);\n    out.appendCodePoint(c);\n    i -= Character.charCount(c);\n}\nString result = out.toString();\n```',
    ],
  },
  {
    label: 'Brainstorm',
    prompt: 'Suggest one weekend project that would make life on campus easier.',
    answers: [
      '**Quiet Spot**\n\nA campus map where students mark the noise level at study tables. Reports expire after 30 minutes. Start with one library floor and three buttons for quiet, busy and full.',
      '**Lunch Line**\n\nLet students tap a button when they join the canteen queue and again when they get their food. Show the median wait for the past hour so people can plan their break.',
      '**Borrow Board**\n\nBuild a board for short loans of chargers, calculators and lab coats. Start with a searchable list and a “returned” button. Automatically hide listings at the end of the day.',
    ],
  },
  {
    label: 'Draft an email',
    prompt: 'Write a short thank-you email after a software engineering interview.',
    answers: [
      '**Subject — Thank you for your time**\n\nHi [Name],\n\nThanks for walking me through how the team reviews code. I enjoyed our conversation and would love to contribute to the next release.\n\nBest,\n[Your name]',
      '**Subject — Enjoyed our conversation**\n\nHi [Name],\n\nI’ve been thinking about the design problem we discussed today. Thanks for giving me room to explore different approaches. I’d be excited to tackle more problems like that with your team.\n\n[Your name]',
      '**Subject — Software engineering interview**\n\nHello [Name],\n\nThank you for meeting with me today. Learning about [project] made me especially interested in the role. Please let me know if I can share any additional work samples.\n\nRegards,\n[Your name]',
    ],
  },
];

export function sampleComparison(index: number): Comparison {
  const example = examples[index];
  return {
    prompt: example.prompt,
    sample: true,
    results: example.answers.map((text, i) => ({ text, model: models[i] })),
  };
}

export function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export async function runModel(
  model: Model,
  prompt: string,
  apiKey: string,
  signal: AbortSignal,
): Promise<Result> {
  const start = performance.now();
  try {
    const data = await callOpenRouter({
      model: model.id,
      apiKey,
      messages: [{ role: 'user', content: prompt }],
      signal,
    });
    const code = Number(data?.code);
    if (data?.error || code >= 400 || typeof data?.text !== 'string' || !data.text.trim()) {
      const errors: Record<number, string> = {
        401: 'Check your OpenRouter key and try again.',
        402: 'Insufficient OpenRouter credit. Choose another model or check your balance.',
        404: 'This model is unavailable. Try another model.',
        429: 'Rate limit reached. Wait a moment before retrying.',
      };
      return {
        model,
        error: errors[code] || 'No answer received. Check your key or try another model.',
      };
    }
    return { model, text: data.text.trim(), ms: Math.round(performance.now() - start) };
  } catch {
    return {
      model,
      error: signal.aborted ? 'Request stopped.' : 'Connection failed. Please try again.',
    };
  }
}

export function asMarkdown(comparison: Comparison, favorite?: string) {
  const label = comparison.sample ? 'Illustrative examples (not model outputs)' : 'Live comparison';
  const sections = comparison.results.map(({ model, text, error }) => {
    const heading = model.name + (model.id === favorite ? ' (preferred)' : '');
    return '## ' + heading + '\n\n' + (text || error || 'Pending');
  });
  return ['# PromptUp', label, comparison.prompt, ...sections].join('\n\n') + '\n';
}
