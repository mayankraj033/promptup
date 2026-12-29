import Link from 'next/link';
import { repoUrl } from '@/lib/project';

export const metadata = { title: 'About' };

export default function About() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl px-6 py-16 text-zinc-300 space-y-6 leading-7">
      <Link href="/" className="text-violet-300">
        ← PromptUp
      </Link>
      <h1 className="text-4xl font-semibold text-white tracking-tight">About PromptUp</h1>
      <p>
        How much does a model’s name influence which answer you prefer? Compare the same prompt
        across models, switch on blind mode and pick an answer before revealing its source.
      </p>
      <h2 className="text-xl text-white font-medium">Try a comparison</h2>
      <p>
        The examples on the homepage are illustrative. Select a prompt, choose two or three models
        and click Compare to use your own OpenRouter key. Each selected model receives a separate
        request and may incur charges.
      </p>
      <p>
        The homepage keeps the key in memory until you clear it, refresh or leave. Live prompts and
        the key pass through this app’s server to OpenRouter. Only prompts you explicitly save are
        stored by the playground in this browser. Avoid saving sensitive details on shared devices.
      </p>
      <h2 className="text-xl text-white font-medium">Longer conversations</h2>
      <p>
        With Supabase sign-in configured,{' '}
        <Link href="/chat" className="underline">
          Chat
        </Link>{' '}
        and{' '}
        <Link href="/compare" className="underline">
          multi-model threads
        </Link>{' '}
        support follow-up messages and history. These workspaces have separate settings and can
        store keys in your browser.
      </p>
      <h2 className="text-xl text-white font-medium">Credits</h2>
      <p>
        Mayank Raj maintains{' '}
        <a className="underline" href={repoUrl}>
          PromptUp
        </a>
        . It builds on{' '}
        <a className="underline" href="https://github.com/NiladriHazra/Open-Fiesta">
          Open Fiesta
        </a>{' '}
        by Niladri Hazra and contributors, under the MIT license.
      </p>
      <nav className="flex gap-5 text-violet-300">
        <Link href="/contributors">Contributors</Link>
        <Link href="/press">Press kit</Link>
      </nav>
    </main>
  );
}
