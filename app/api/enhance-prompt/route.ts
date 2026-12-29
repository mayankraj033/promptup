import { NextRequest } from 'next/server';
import { ENHANCEMENT_SYSTEM_PROMPT } from '@/lib/prompts/enhancers';

export async function POST(req: NextRequest) {
  try {
    const { prompt } = await req.json();

    if (!prompt || typeof prompt !== 'string') {
      return new Response(JSON.stringify({ error: 'Missing or invalid prompt' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Prepare messages for enhancement
    const messages = [
      { role: 'system', content: ENHANCEMENT_SYSTEM_PROMPT },
      { role: 'user', content: `Please enhance this prompt: "${prompt}"` },
    ];

    const apiKey = process.env.OPEN_PROVIDER_API_KEY;
    if (!apiKey) {
      return Response.json({ error: 'Prompt enhancement is not configured.' }, { status: 503 });
    }

    function enhance(model: string) {
      return fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'PromptUp/1.0',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ messages, model, stream: false, max_tokens: 1000 }),
      });
    }

    const primary = await enhance('openai').catch(() => null);
    const response = primary?.ok ? primary : await enhance('llamascout');
    if (!response.ok) {
      return Response.json({ error: 'Prompt provider unavailable.' }, { status: 502 });
    }
    const responseText = await response.text();
    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      // If not JSON, treat as plain text response
      data = { text: responseText };
    }

    if (data.error) {
      throw new Error(data.error);
    }

    // Extract the enhanced prompt from the response using the same logic as open-provider
    let enhancedPrompt = '';

    if (typeof data === 'string') {
      enhancedPrompt = data;
    } else if (data && typeof data.text === 'string') {
      enhancedPrompt = data.text;
    } else if (data && typeof data.content === 'string') {
      enhancedPrompt = data.content;
    } else if (data && Array.isArray(data.choices)) {
      const choices = data.choices;
      const all = choices
        .map((c: { message?: { content?: string } }) =>
          typeof c?.message?.content === 'string' ? c.message.content : '',
        )
        .filter(Boolean);
      enhancedPrompt = all.join('\n\n') || '';
    }

    if (!enhancedPrompt || enhancedPrompt.trim() === '') {
      throw new Error('No enhanced prompt received');
    }

    return new Response(
      JSON.stringify({
        enhancedPrompt: enhancedPrompt.trim(),
      }),
      {
        headers: { 'Content-Type': 'application/json' },
      },
    );
  } catch {
    return new Response(
      JSON.stringify({
        error: 'Failed to enhance prompt. Please try again.',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }
}
