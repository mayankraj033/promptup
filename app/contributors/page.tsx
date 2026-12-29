import Link from 'next/link';
import { repoUrl } from '@/lib/project';

export const metadata = { title: 'Contributors' };

export default function Contributors() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl px-6 py-16 text-zinc-300 space-y-6 leading-7">
      <Link href="/" className="text-violet-300">
        ← PromptUp
      </Link>
      <h1 className="text-4xl font-semibold text-white tracking-tight">Contributors</h1>
      <p>
        PromptUp is maintained by{' '}
        <a className="underline" href="https://github.com/mayankraj033">
          Mayank Raj
        </a>
        . Thanks to Niladri Hazra and the{' '}
        <a
          className="underline"
          href="https://github.com/NiladriHazra/Open-Fiesta/graphs/contributors"
        >
          Open Fiesta contributors
        </a>{' '}
        for the original chat application.
      </p>
      <nav className="flex gap-5 text-violet-300">
        <a href={repoUrl + '/graphs/contributors'}>All contributors ↗</a>
        <a href={repoUrl + '/issues'}>Report an issue ↗</a>
      </nav>
    </main>
  );
}
