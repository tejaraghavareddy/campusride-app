import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

export const PAGE_SIZE = 8;

/** Client-side pagination for the admin tables. */
export function TablePagination({
  page,
  pageCount,
  total,
  from,
  to,
  onPageChange,
  label = "rows",
}: {
  page: number;
  pageCount: number;
  total: number;
  from: number;
  to: number;
  onPageChange: (page: number) => void;
  label?: string;
}) {
  if (total === 0) return null;

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-hairline px-4 py-3 sm:flex-row sm:px-5">
      <p className="text-[12px] text-ink-muted">
        Showing <span className="font-semibold tabular text-ink-soft">{from}</span>–
        <span className="font-semibold tabular text-ink-soft">{to}</span> of{" "}
        <span className="font-semibold tabular text-ink-soft">{total}</span> {label}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-lg border border-hairline p-1.5 text-ink-muted transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
        </button>
        {Array.from({ length: pageCount }, (_, index) => index + 1)
          .filter(
            (number) =>
              pageCount <= 7 || number === 1 || number === pageCount || Math.abs(number - page) <= 1,
          )
          .map((number, index, list) => (
            <span key={number} className="flex items-center">
              {index > 0 && number - list[index - 1] > 1 ? (
                <span className="px-1 text-[11px] text-ink-muted">…</span>
              ) : null}
              <button
                type="button"
                onClick={() => onPageChange(number)}
                aria-current={number === page ? "page" : undefined}
                className={cn(
                  "min-w-8 rounded-lg px-2 py-1.5 text-[12px] font-semibold tabular transition-colors",
                  number === page
                    ? "bg-brand-600 text-white"
                    : "text-ink-soft hover:bg-canvas hover:text-ink",
                )}
              >
                {number}
              </button>
            </span>
          ))}
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
          className="rounded-lg border border-hairline p-1.5 text-ink-muted transition-colors hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** Slices a filtered list and reports the range for the footer. */
export function paginate<T>(rows: T[], page: number, pageSize = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = (current - 1) * pageSize;
  return {
    page: current,
    pageCount,
    rows: rows.slice(start, start + pageSize),
    from: rows.length === 0 ? 0 : start + 1,
    to: Math.min(start + pageSize, rows.length),
  };
}
