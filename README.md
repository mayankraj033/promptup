# PromptUp

Send the same prompt to multiple AI models. Read their answers side by side, hide the model names, and choose the response you prefer.

[![PromptUp comparison playground](docs/playground.png)](docs/playground.png)

## Try it locally

Use Node.js 22 and npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No account, database or API key is needed for the built-in examples.

1. Choose **Write code**, **Explain a concept**, **Brainstorm** or **Draft an email**. The sample answers illustrate the interface and are not attributed model outputs.
2. Turn on **Blind mode** to shuffle the cards and hide model names. Choose **Prefer this** to reveal the names.
3. Bookmark a prompt to reuse it in this browser, or download the comparison as Markdown.

For live answers, select two or three models, enter an [OpenRouter key](https://openrouter.ai/keys) under **API key**, and click **Compare**. Each model receives a separate request. Provider charges and model availability vary. Use Ctrl+Enter or ⌘+Enter to submit from the editor.

## How it works

| Route | Purpose |
| --- | --- |
| `/` | Single-turn comparisons, local prompt bookmarks, blind review and Markdown export |
| `/chat` | A single-model conversation with projects and history |
| `/compare` | Multi-turn conversations with up to five models |
| `/shared/[encodedData]` | Read a shared conversation |

The playground uses Next.js App Router, React and TypeScript. [The comparison logic](lib/playground.ts) starts independent requests through the [OpenRouter route](app/api/openrouter/route.ts). The UI keeps each result attached to its model, so a slow or failed request does not block reading other answers.

### Data and configuration

- The playground keeps its key in memory for the current page. It sends the key and prompt through the app server to OpenRouter. Bookmarks use browser local storage. Removing a bookmark deletes that local copy.
- Authenticated chat and multi-turn comparisons have separate settings and can persist keys on the device. Use a trusted browser and keep sensitive content out of shared links.
- For sign-in and history, copy `env.example` to `.env.local`, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and apply [the schema](docs/supabase.sql) in a Supabase project. Configure Google or GitHub sign-in and allow the app’s `/auth/callback` redirect URL.
- Set `APP_URL` to your public origin before building a deployment. The other chat providers are optional. Keep private keys out of Git and out of `NEXT_PUBLIC_*` values. Review provider access and usage limits before enabling server-funded requests.

## Development

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check application types |
| `npm run test:playground` | Test comparisons, error handling, shuffling and exports with mocked responses |
| `npm test -- --runInBand` | Run the full suite, including the older offline and PWA tests |
| `npm run build` | Build the production app and service worker |
| `docker compose up --build promptup` | Start the container on port 3000 |

## Credits

Maintained by [Mayank Raj](https://github.com/mayankraj033). PromptUp builds on [Open Fiesta](https://github.com/NiladriHazra/Open-Fiesta) by Niladri Hazra and contributors. The original [MIT license](LICENSE) is preserved. Model icons come from [Lobe Icons](https://github.com/lobehub/lobe-icons). Inter is bundled through [Fontsource](https://fontsource.org/fonts/inter).
