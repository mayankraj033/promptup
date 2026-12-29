import { useState } from 'react';
import { Check, Copy, Download, EyeOff, LoaderCircle, Trophy } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import ModelIcon from './ModelIcon';
import { asMarkdown, shuffled, type Comparison } from '@/lib/playground';
import s from '@/app/playground.module.css';

function CopyButton({ text }: { text: string }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied');
    } catch {
      setStatus('Select text to copy');
    }
    setTimeout(() => setStatus(''), 2200);
  }
  return (
    <button className={s.icon} aria-label="Copy response" title="Copy response" onClick={copy}>
      {status ? <span role="status">{status}</span> : <Copy size={16} />}
    </button>
  );
}

export default function Results({
  comparison,
  edited,
  blind,
  setBlind,
}: {
  comparison: Comparison;
  edited: boolean;
  blind: boolean;
  setBlind: (value: boolean) => void;
}) {
  const { results, sample, prompt } = comparison;
  const [favorite, setFavorite] = useState('');
  const [order, setOrder] = useState(() => {
    const indices = results.map((_, i) => i);
    return blind ? shuffled(indices) : indices;
  });
  const pending = results.some((r) => !r.text && !r.error);

  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([asMarkdown(comparison, favorite)], { type: 'text/markdown' }),
    );
    link.download = sample ? 'promptup-example.md' : 'promptup-comparison.md';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function switchBlind() {
    if (!blind) {
      setOrder(shuffled(order));
      setFavorite('');
    }
    setBlind(!blind);
  }

  return (
    <section className={s.results} aria-labelledby="result-title">
      <div className={s.bar}>
        <h2 id="result-title">{sample ? 'Sample responses' : 'Responses'}</h2>
        <div className={s.actions}>
          <button
            className={s.blind}
            role="switch"
            aria-checked={blind}
            onClick={switchBlind}
            title="Shuffle responses and hide model names"
          >
            <EyeOff size={16} /> Blind mode <span className={s.switch} />
          </button>
          <button
            className={s.icon}
            disabled={pending || blind}
            title={blind ? 'Reveal models to export' : 'Export Markdown'}
            aria-label="Export Markdown"
            onClick={download}
          >
            <Download size={17} />
          </button>
        </div>
      </div>
      {edited && <p className={s.notice}>Showing results for “{prompt}”</p>}
      <div className={s.grid} aria-live="polite">
        {order.map((i, position) => {
          const { model, text, error, ms } = results[i];
          const chosen = favorite === model.id;
          const label = blind ? 'Answer ' + String.fromCharCode(65 + position) : model.name;
          return (
            <article
              key={model.id}
              className={s.card}
              data-model={blind ? '' : model.icon}
              data-chosen={chosen}
            >
              <header>
                <h3>
                  {blind ? <EyeOff size={21} /> : <ModelIcon model={model} size={24} />} {label}
                </h3>
                {text && <CopyButton text={text} />}
              </header>
              <div className={s.answer}>
                {text ? (
                  <ReactMarkdown
                    skipHtml
                    components={{ img: () => null, a: ({ children }) => <>{children}</> }}
                  >
                    {text}
                  </ReactMarkdown>
                ) : error ? (
                  <p role="alert">{error}</p>
                ) : (
                  <span className={s.waiting}>
                    <LoaderCircle size={16} /> Waiting for an answer…
                  </span>
                )}
              </div>
              {text && (
                <footer>
                  <span>
                    {text.split(/\s+/).length} words
                    {ms !== undefined && !blind ? ' · ' + (ms / 1000).toFixed(1) + 's' : ''}
                  </span>
                  <button
                    disabled={pending}
                    aria-pressed={chosen}
                    onClick={() => {
                      setFavorite(chosen ? '' : model.id);
                      setBlind(false);
                    }}
                  >
                    {chosen ? <Check size={15} /> : <Trophy size={14} />}{' '}
                    {chosen ? 'Preferred' : 'Prefer this'}
                  </button>
                </footer>
              )}
            </article>
          );
        })}
      </div>
      <p className={s.note}>
        {sample
          ? 'Illustrative examples only. Use Compare for live model responses.'
          : 'Responses can contain errors. Check important details.'}
      </p>
    </section>
  );
}
