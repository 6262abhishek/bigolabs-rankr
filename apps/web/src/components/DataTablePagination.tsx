'use client';

export function useTabState(defaultTab: string, validTabs: string[]) {
  // Helper for reading initial ?tab= safely on client hydration
  if (typeof window !== 'undefined') {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t && validTabs.includes(t)) return t;
  }
  return defaultTab;
}

export function DataTablePagination({
  total,
  page,
  pageSize,
  onPageChange,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;

  return (
    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
      <span>
        Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium disabled:opacity-40 dark:border-slate-800"
        >
          Prev
        </button>
        <span className="px-2 font-semibold">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium disabled:opacity-40 dark:border-slate-800"
        >
          Next
        </button>
      </div>
    </div>
  );
}
