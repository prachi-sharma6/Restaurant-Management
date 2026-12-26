import { type FormEvent, useState } from 'react';
import { inputStyle, primaryButton } from '../components/form';
import { api } from '../lib/api';
import { useAction } from '../orders/useAction';

export interface Advice {
  reply: string;
  dishIds: string[];
  source: 'ai' | 'words';
}

const EXAMPLES = ['Something spicy under ₹300', 'A mild curry for kids', 'A cold drink'];

/** Lets guests say what they feel like, in their own words. */
export function AskMenu({
  token,
  onAdvice,
}: {
  token: string;
  onAdvice: (advice: Advice) => void;
}) {
  const { busy, error, run } = useAction();
  const [question, setQuestion] = useState('');

  const ask = (text: string) =>
    run(async () => {
      const path = `/guest/${token}/suggest`;
      onAdvice(await api<Advice>(path, { method: 'POST', json: { question: text } }));
    });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(question);
  };

  return (
    <section aria-labelledby="ask-title" className="mb-9 rounded-xl bg-saffron-soft p-5">
      <h2 id="ask-title" className="font-display text-2xl font-bold">
        Not sure what to eat?
      </h2>
      <form onSubmit={submit} className="mt-3 flex flex-wrap gap-3">
        <input
          type="text"
          aria-label="What do you feel like eating?"
          placeholder="Tell us what you feel like"
          required
          maxLength={200}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          className={`${inputStyle} min-w-0 flex-1 basis-56`}
        />
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? 'Looking…' : 'Suggest dishes'}
        </button>
      </form>
      <div className="mt-2 flex flex-wrap gap-x-5">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={busy}
            onClick={() => {
              setQuestion(example);
              void ask(example);
            }}
            className="min-h-11 text-left font-semibold underline underline-offset-4 hover:decoration-2"
          >
            {example}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-chili">
          {error}
        </p>
      )}
    </section>
  );
}
