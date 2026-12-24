import { Info } from 'lucide-react';

interface DemoNoticeProps {
  title?: string;
  message: string;
  variant?: 'soft' | 'neutral';
}

export function DemoNotice({ title, message, variant = 'soft' }: DemoNoticeProps) {
  const surface =
    variant === 'soft'
      ? 'bg-[#ECF8F2] border-[#C6E5D6] text-[#12453C]'
      : 'bg-[#F0F4F2] border-[#DDE6E1] text-[#3E524D]';

  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-[13.5px] leading-relaxed ${surface}`}
    >
      <Info
        className={`mt-0.5 h-4 w-4 shrink-0 ${variant === 'soft' ? 'text-[#145C50]' : 'text-[#50635E]'}`}
        aria-hidden="true"
      />
      <div className="min-w-0">
        {title ? <span className="font-semibold text-[#172623] mr-1.5">{title}</span> : null}
        <span>{message}</span>
      </div>
    </div>
  );
}
