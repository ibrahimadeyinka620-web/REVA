import { AlertCircle, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';

export function TableLoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      className="divide-y divide-[#EDF2EF]"
      role="status"
      aria-live="polite"
      aria-label="Loading patient records"
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-4 px-5 py-4 animate-pulse"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="h-9 w-9 rounded-full bg-[#E6EFEA] shrink-0" />
            <div className="space-y-2 flex-1 max-w-[260px]">
              <div className="h-3.5 w-3/4 rounded bg-[#E6EFEA]" />
              <div className="h-3 w-1/2 rounded bg-[#EDF2EF]" />
            </div>
          </div>
          <div className="hidden md:block h-3.5 w-28 rounded bg-[#E6EFEA]" />
          <div className="hidden sm:block h-3.5 w-20 rounded bg-[#EDF2EF]" />
          <div className="h-7 w-20 rounded-lg bg-[#E6EFEA] shrink-0" />
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#ECF8F2] text-[#145C50]">
        <SearchX className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="text-base font-semibold text-[#172623]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#50635E]">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

interface ErrorStateProps {
  title: string;
  description: string;
  onRetry?: () => void;
}

export function ErrorState({ title, description, onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center px-6 py-12 text-center"
    >
      <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#FEECEB] text-[#B42318]">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </span>
      <h3 className="text-base font-semibold text-[#172623]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#50635E]">{description}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 min-h-[42px] rounded-xl bg-[#145C50] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0F463D] whitespace-nowrap"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
