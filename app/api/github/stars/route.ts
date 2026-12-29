import { NextResponse } from 'next/server';

import { repoName, repoOwner } from '@/lib/project';
export async function GET() {
  try {
    const owner = repoOwner;
    const repo = repoName;

    const token = process.env.GITHUB_TOKEN;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers,
      // Cache for 5 minutes at the edge if possible
      next: { revalidate: 300 },
    });

    if (!res.ok) {
      return NextResponse.json({ ok: false, status: res.status }, { status: 200 });
    }

    const data = await res.json();
    const stars = typeof data?.stargazers_count === 'number' ? data.stargazers_count : null;
    return NextResponse.json({ ok: true, stars }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
