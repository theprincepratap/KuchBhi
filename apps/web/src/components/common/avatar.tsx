import { cn } from '@kuchbhi/ui';
import { avatarById } from '@/lib/avatars';

export function Avatar({
  id,
  className,
  emojiClassName = 'text-5xl',
  label,
}: {
  id: string;
  className?: string;
  emojiClassName?: string;
  label?: string;
}) {
  const a = avatarById(id);
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        'grid aspect-square place-items-center rounded-lg leading-none select-none',
        className,
      )}
      style={{ backgroundImage: `linear-gradient(135deg, ${a.from}, ${a.to})` }}
    >
      <span className={emojiClassName}>{a.emoji}</span>
    </span>
  );
}
