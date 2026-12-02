'use client';

import { cn } from '@kuchbhi/ui';
import { Delete } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/**
 * 4-digit PIN entry. Works with a keyboard (type digits), touch (on-screen keys) and a TV
 * remote (arrow/enter across the keypad). `onComplete` resolves true when the PIN was
 * accepted; on false the pad clears and shakes.
 */
export function PinPad({
  onComplete,
  error,
  label = 'PIN',
}: {
  onComplete: (pin: string) => Promise<boolean>;
  error?: string | null;
  label?: string;
}) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  async function update(next: string) {
    if (busy) return;
    const clean = next.replace(/\D/g, '').slice(0, 4);
    setPin(clean);
    if (clean.length < 4) return;
    setBusy(true);
    const ok = await onComplete(clean);
    setBusy(false);
    if (!ok) {
      setPin('');
      setShake((n) => n + 1);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="flex flex-col items-center gap-5">
      <label className="sr-only" htmlFor="pin-input">
        {label}
      </label>
      <input
        ref={inputRef}
        id="pin-input"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={pin}
        disabled={busy}
        onChange={(e) => void update(e.target.value)}
        className="sr-only"
      />
      <button
        key={shake}
        type="button"
        onClick={() => inputRef.current?.focus()}
        className={cn('flex gap-3', shake > 0 && 'animate-[kb-shake_0.4s]')}
        aria-hidden
        tabIndex={-1}
      >
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              'grid size-14 place-items-center rounded-xl border-2 text-2xl transition-colors',
              i < pin.length ? 'border-primary bg-primary/15' : 'border-input',
              i === pin.length && 'border-foreground/60',
            )}
          >
            {i < pin.length ? '•' : ''}
          </span>
        ))}
      </button>
      <p role="alert" className="h-5 text-sm text-destructive">
        {error}
      </p>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <Key key={d} onClick={() => void update(pin + d)} disabled={busy}>
            {d}
          </Key>
        ))}
        <span />
        <Key onClick={() => void update(pin + '0')} disabled={busy}>
          0
        </Key>
        <Key onClick={() => setPin((p) => p.slice(0, -1))} disabled={busy} label="Delete">
          <Delete className="size-5" />
        </Key>
      </div>
    </div>
  );
}

function Key({
  children,
  onClick,
  disabled,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="grid h-12 w-16 place-items-center rounded-lg bg-muted text-lg font-semibold transition-colors hover:bg-secondary/70 active:scale-95 disabled:opacity-50"
    >
      {children}
    </button>
  );
}
