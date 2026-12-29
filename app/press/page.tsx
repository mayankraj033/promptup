import Link from 'next/link';
import Image from 'next/image';
import { repoUrl } from '@/lib/project';

export const metadata = { title: 'Press kit' };

export default function Press() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl px-6 py-16 text-zinc-300 space-y-6 leading-7">
      <Link href="/" className="text-violet-300">
        ← PromptUp
      </Link>
      <Image src="/brand.svg" alt="" width={56} height={56} />
      <h1 className="text-4xl font-semibold text-white tracking-tight">PromptUp press kit</h1>
      <p>
        PromptUp is an open-source app for comparing AI responses. Users can send one prompt to
        multiple models, judge responses without seeing model names and export the comparison as
        Markdown.
      </p>
      <nav className="flex flex-wrap gap-5 text-violet-300">
        <a download href="/brand.svg">
          Logo (SVG)
        </a>
        <a download href="/og.png">
          Preview (PNG)
        </a>
        <a href={repoUrl}>Source code ↗</a>
      </nav>
    </main>
  );
}
