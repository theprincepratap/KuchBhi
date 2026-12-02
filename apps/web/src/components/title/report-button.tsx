'use client';

import { Button, Dialog, FieldError, Label } from '@kuchbhi/ui';
import { Flag, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api-client';

const REASONS = [
  { id: 'BROKEN', label: "Video doesn't play / is broken" },
  { id: 'SUBTITLES', label: 'Subtitles or audio problem' },
  { id: 'WRONG_INFO', label: 'Wrong title, poster or details' },
  { id: 'WRONG_RATING', label: 'Wrong age rating (e.g. not suitable for kids)' },
  { id: 'OTHER', label: 'Something else' },
] as const;

export function ReportButton({ titleId, name }: { titleId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>('BROKEN');
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('busy');
    setError(null);
    try {
      await api('/reports', { method: 'POST', body: { titleId, reason, note: note || undefined } });
      setState('done');
    } catch (err) {
      setError((err as Error).message);
      setState('idle');
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setState('idle');
        }}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <Flag className="size-4" /> Report a problem
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Report a problem"
        description={name}
      >
        {state === 'done' ? (
          <div className="space-y-4">
            <p>Thanks! The admin will take a look.</p>
            <Button className="w-full" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="sr-only">What&apos;s wrong?</legend>
              {REASONS.map((r) => (
                <label
                  key={r.id}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-[:checked]:border-primary"
                >
                  <input
                    type="radio"
                    name="reason"
                    value={r.id}
                    checked={reason === r.id}
                    onChange={() => setReason(r.id)}
                    className="accent-[var(--primary)]"
                  />
                  {r.label}
                </label>
              ))}
            </fieldset>
            <div className="space-y-2">
              <Label htmlFor="report-note">Details (optional)</Label>
              <textarea
                id="report-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                rows={3}
                className="w-full rounded-md border bg-background/60 p-3 text-sm"
              />
            </div>
            <FieldError>{error}</FieldError>
            <Button type="submit" variant="brand" className="w-full" disabled={state === 'busy'}>
              {state === 'busy' && <Loader2 className="animate-spin" />} Send report
            </Button>
          </form>
        )}
      </Dialog>
    </>
  );
}
