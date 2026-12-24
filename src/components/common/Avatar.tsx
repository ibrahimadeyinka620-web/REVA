import { useState } from 'react';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
}

function getInitials(name: string): string {
  const parts = name
    .replace(/^Dr\.\s+/i, '')
    .trim()
    .split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({ name, src, size = 'md' }: AvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-14 w-14 text-base'
        : 'h-11 w-11 text-sm';

  if (src && !imageFailed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImageFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover object-top bg-[#DDF3E9] ring-1 ring-[#DDE6E1]`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full bg-[#DDF3E9] font-semibold text-[#145C50] ring-1 ring-[#C6E5D6]`}
      aria-label={name}
    >
      {getInitials(name)}
    </span>
  );
}
