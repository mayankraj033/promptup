'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  Code2,
  Github,
  GraduationCap,
  KeyRound,
  Lightbulb,
  Mail,
  MessageSquare,
  Plus,
  Split,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import ModelIcon from '@/components/playground/ModelIcon';
import Results from '@/components/playground/Results';
import Waves from '@/components/playground/Waves';
import { examples, models, runModel, sampleComparison, type Comparison } from '@/lib/playground';
import { repoUrl } from '@/lib/project';
import s from './playground.module.css';

const presets = [GraduationCap, Code2, Lightbulb, Mail];
const storage = 'promptup:saved-prompts';
type Panel = 'OpenRouter key' | 'Choose models' | 'Saved prompts';

export default function Playground() {
  const [prompt, setPrompt] = useState(examples[0].prompt);
  const [selected, setSelected] = useState(models.slice(0, 3));
  const [comparison, setComparison] = useState<Comparison>(() => sampleComparison(0));
  const [run, setRun] = useState(0);
  const [blind, setBlind] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [key, setKey] = useState('');
  const [panel, setPanel] = useState<Panel>('Saved prompts');
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const request = useRef<AbortController | null>(null);
  const busy = comparison.results.some((r) => !r.text && !r.error);
  const value = prompt.trim();
  const bookmarked = saved.includes(value);

  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem(storage) || '[]');
      if (Array.isArray(list)) setSaved(list.filter((item) => typeof item === 'string'));
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
    return () => request.current?.abort();
  }, []);

  function toggleSave(text: string) {
    const next = saved.includes(text) ? saved.filter((p) => p !== text) : [text, ...saved];
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      setSaved(next);
      setNotice('');
    } catch {
      setNotice('Browser storage is unavailable. Copy your prompt before leaving.');
    }
  }

  function open(title: Panel) {
    dialog.current?.querySelector('form')?.reset();
    setPanel(title);
    dialog.current?.showModal();
  }

  function loadPrompt(text: string) {
    dialog.current?.close();
    setPrompt(text);
    const index = examples.findIndex((example) => example.prompt === text);
    if (index >= 0) {
      setComparison(sampleComparison(index));
      setRun((n) => n + 1);
    }
    editor.current?.focus();
  }

  function compare() {
    if (busy || !value) return;
    if (!key) {
      open('OpenRouter key');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setRun((n) => n + 1);
    setComparison({ sample: false, prompt: value, results: selected.map((model) => ({ model })) });
    selected.forEach(async (model) => {
      const result = await runModel(model, value, key, controller.signal);
      if (controller !== request.current) return;
      setComparison((current) => ({
        ...current,
        results: current.results.map((r) => (r.model.id === model.id ? result : r)),
      }));
    });
  }

  function stop() {
    request.current?.abort();
    request.current = null;
    setComparison((current) => ({
      ...current,
      results: current.results.map((r) =>
        r.text || r.error ? r : { ...r, error: 'Request stopped.' },
      ),
    }));
  }

  return (
    <div className={s.page}>
      <div className={s.waves}>
        <Waves />
      </div>
      <header className={s.header}>
        <nav>
          <Link href="/" className={s.logo}>
            <Image src="/brand.svg" alt="" width={34} height={34} priority />
            PromptUp
          </Link>
          <div className={s.tabs}>
            <Link href="/" aria-current="page">
              <Split size={16} />
              Compare
            </Link>
            <Link href="/chat" prefetch={false}>
              <MessageSquare size={16} />
              Chat
            </Link>
            <button onClick={() => open('Saved prompts')}>
              <Bookmark size={16} />
              Saved{saved.length ? ' (' + saved.length + ')' : ''}
            </button>
          </div>
          <div className={s.actions}>
            <a href={repoUrl} className={s.icon} title="View source on GitHub" aria-label="GitHub">
              <Github size={20} />
            </a>
            <button onClick={() => open('OpenRouter key')} className={s.key}>
              <KeyRound size={16} />
              {key ? 'Key active' : 'API key'}
            </button>
          </div>
        </nav>
      </header>
      <main>
        <section className={s.hero}>
          <h1>
            One prompt. <span>Multiple answers.</span>
          </h1>
          <p>Compare AI models side by side and pick the best response.</p>
          <div className={s.composer}>
            <div className={s.write}>
              <textarea
                ref={editor}
                value={prompt}
                rows={2}
                maxLength={8000}
                aria-label="Prompt"
                placeholder="Ask anything…"
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    compare();
                  }
                }}
              />
              <button
                className={s.icon}
                disabled={!value}
                aria-label={bookmarked ? 'Unsave prompt' : 'Save prompt'}
                title={bookmarked ? 'Unsave prompt' : 'Save prompt'}
                aria-pressed={bookmarked}
                onClick={() => toggleSave(value)}
              >
                <Bookmark size={20} fill={bookmarked ? 'currentColor' : 'none'} />
              </button>
            </div>
            <div className={s.controls}>
              <div className={s.choices}>
                {selected.map((m) => (
                  <button
                    key={m.id}
                    disabled={busy}
                    title="Choose models"
                    onClick={() => open('Choose models')}
                  >
                    <ModelIcon model={m} size={17} />
                    {m.name}
                    <ChevronDown size={14} />
                  </button>
                ))}
                {selected.length < 3 && (
                  <button
                    disabled={busy}
                    aria-label="Add model"
                    onClick={() => open('Choose models')}
                  >
                    <Plus size={16} />
                  </button>
                )}
              </div>
              <button
                className={s.primary}
                disabled={!value && !busy}
                onClick={busy ? stop : compare}
                title={busy ? 'Stop waiting' : 'Compare (⌘ or Ctrl + Enter)'}
              >
                {busy ? (
                  <>
                    Stop <Square size={15} />
                  </>
                ) : (
                  <>
                    Compare <ArrowUpRight size={18} />
                  </>
                )}
              </button>
            </div>
          </div>
          {notice && <p role="alert">{notice}</p>}
          <div className={s.presets}>
            {examples.map((ex, i) => {
              const Icon = presets[i];
              return (
                <button
                  key={ex.label}
                  disabled={busy}
                  aria-pressed={ex.prompt === prompt && comparison.sample}
                  onClick={() => loadPrompt(ex.prompt)}
                >
                  <Icon size={16} />
                  {ex.label}
                </button>
              );
            })}
          </div>
        </section>
        <Results
          key={run}
          comparison={comparison}
          edited={value !== comparison.prompt}
          blind={blind}
          setBlind={setBlind}
        />
      </main>
      <footer className={s.footer}>
        <Link href="/about">About PromptUp</Link>
        <Link href="/compare">
          Multi-turn comparisons <ArrowUpRight size={14} />
        </Link>
      </footer>
      <dialog
        ref={dialog}
        aria-labelledby="dialog-title"
        className={s.dialog}
        onClose={(e) => e.currentTarget.querySelector('form')?.reset()}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        <div>
          <div className={s.bar}>
            <h2 id="dialog-title">{panel}</h2>
            <button aria-label="Close" className={s.icon} onClick={() => dialog.current?.close()}>
              <X size={19} />
            </button>
          </div>
          {panel === 'OpenRouter key' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const next = String(new FormData(e.currentTarget).get('apiKey') || '').trim();
                if (!next) return;
                setKey(next);
                e.currentTarget.reset();
                dialog.current?.close();
              }}
            >
              <p>
                The playground keeps this key in memory until you leave or reload. Compare sends the
                key and your prompt through this server to OpenRouter once per model. Provider
                charges may apply.
              </p>
              <input
                name="apiKey"
                type="password"
                aria-label="OpenRouter API key"
                autoComplete="off"
                placeholder={key ? 'Enter a replacement key' : 'Enter your OpenRouter API key'}
                required
                pattern=".*\S.*"
              />
              <div className={s.bar}>
                {key ? (
                  <button
                    type="button"
                    onClick={() => {
                      setKey('');
                      dialog.current?.close();
                    }}
                  >
                    Clear key
                  </button>
                ) : (
                  <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
                    Get a key ↗
                  </a>
                )}
                <button className={s.primary} type="submit">
                  Use key <Check size={16} />
                </button>
              </div>
            </form>
          )}
          {panel === 'Choose models' && (
            <>
              <p>Select two or three models for your next live comparison.</p>
              {models.map((m) => {
                const active = selected.includes(m);
                return (
                  <button
                    key={m.id}
                    className={s.option}
                    aria-pressed={active}
                    disabled={active ? selected.length <= 2 : selected.length >= 3}
                    onClick={() =>
                      setSelected(active ? selected.filter((x) => x !== m) : [...selected, m])
                    }
                  >
                    <ModelIcon model={m} />
                    {m.name}
                    {active && <Check size={18} />}
                  </button>
                );
              })}
              <button className={s.primary} onClick={() => dialog.current?.close()}>
                Done
              </button>
            </>
          )}
          {panel === 'Saved prompts' && (
            <>
              <p>
                {saved.length
                  ? 'Saved in this browser. Select a prompt to load it.'
                  : 'Use the bookmark in the editor to save a prompt in this browser.'}
              </p>
              {saved.map((text) => (
                <div key={text} className={s.row}>
                  <button disabled={busy} onClick={() => loadPrompt(text)}>
                    {text}
                  </button>
                  <button
                    className={s.icon}
                    aria-label="Remove saved prompt"
                    onClick={() => toggleSave(text)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
