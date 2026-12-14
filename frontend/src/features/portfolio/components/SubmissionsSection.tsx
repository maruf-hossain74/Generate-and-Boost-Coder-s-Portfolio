import { useEffect, useMemo, useState } from "react";
import type { PortfolioSubmission } from "@/lib/api/types";
import { formatRelativeTime } from "@/features/portfolio/lib/format";
import { platformColor, platformLabel } from "@/features/portfolio/lib/meta";

interface SubmissionsSectionProps {
  submissions: PortfolioSubmission[];
  /** Highlighted platform from the Platforms table; null = all platforms. */
  platform?: string | null;
  /** Dims the card while the secondary fetch is in flight. */
  loading?: boolean;
}

/** Rows visible before the first "Show more". */
const INITIAL_ROWS = 5;
/** Rows per page once expanded. */
const PAGE_SIZE = 20;
/** Ten pages of twenty — mirrors the API cap. */
const MAX_PAGES = 10;

function isAccepted(verdict: string): boolean {
  const value = verdict.trim().toLowerCase();
  return (
    value === "accepted" ||
    value === "solved" ||
    value === "passed" ||
    value === "ac" ||
    value === "ok"
  );
}

function verdictClasses(verdict: string): string {
  if (!verdict) return "bg-surface text-text-muted";
  if (isAccepted(verdict)) return "bg-accent-green/10 text-accent-green";
  return "bg-accent-orange/10 text-accent-orange";
}

function SubmissionRow({ submission }: { submission: PortfolioSubmission }) {
  return (
    <li className="py-2.5 first:pt-0 last:pb-0">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: platformColor(submission.platform) }}
        />
        <a
          href={submission.problemUrl}
          target="_blank"
          rel="noreferrer noopener"
          title={submission.problemName}
          className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-text-primary transition-colors hover:text-accent-cyan"
        >
          {submission.problemName}
        </a>
        {submission.verdict && (
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${verdictClasses(
              submission.verdict
            )}`}
          >
            {submission.verdict}
          </span>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 pl-[18px] text-[11px] text-text-muted">
        <span>{platformLabel(submission.platform)}</span>
        {submission.language && (
          <>
            <span aria-hidden="true">·</span>
            <span className="max-w-[160px] truncate">{submission.language}</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>{formatRelativeTime(submission.submittedAt)}</span>
      </div>
    </li>
  );
}

export function SubmissionsSection({ submissions, platform, loading }: SubmissionsSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(1);

  // A newer payload (another portfolio, or a fresh sync) starts collapsed.
  useEffect(() => {
    setExpanded(false);
    setPage(1);
  }, [submissions]);

  const capped = useMemo(
    () => submissions.slice(0, MAX_PAGES * PAGE_SIZE),
    [submissions]
  );

  const pageCount = Math.max(1, Math.ceil(capped.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);

  const visible = expanded
    ? capped.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
    : capped.slice(0, INITIAL_ROWS);

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-text-primary">
          Submissions
        </h2>
        <p className="text-[13px] text-text-muted">
          {platform
            ? `latest problems solved on ${platformLabel(platform)}`
            : "latest problems solved across platforms"}
        </p>
      </div>

      <div
        className={`rounded-2xl border border-border bg-surface p-5 transition-opacity ${
          loading ? "opacity-50" : "opacity-100"
        }`}
      >
        {capped.length === 0 ? (
          <p className="py-2 text-[13px] text-text-muted">
            {platform
              ? `No recent solved problems recorded for ${platformLabel(platform)}.`
              : "No recent solved problems recorded yet."}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((submission) => (
              <SubmissionRow key={submission.id} submission={submission} />
            ))}
          </ul>
        )}

        {capped.length > INITIAL_ROWS && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <span className="text-[11.5px] text-text-muted">
              {expanded
                ? `${capped.length} recent submissions`
                : `Showing ${INITIAL_ROWS} of ${capped.length} recent submissions`}
            </span>

            {expanded ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {Array.from({ length: pageCount }, (_, index) => {
                  const pageNumber = index + 1;
                  const active = pageNumber === currentPage;
                  return (
                    <button
                      key={pageNumber}
                      type="button"
                      onClick={() => setPage(pageNumber)}
                      aria-label={`Page ${pageNumber}`}
                      aria-current={active ? "page" : undefined}
                      className={`h-6 w-6 rounded-[5px] border text-[11px] font-semibold transition-colors ${
                        active
                          ? "border-accent-cyan bg-accent-cyan/10 text-accent-cyan"
                          : "border-border text-text-secondary hover:border-accent-cyan hover:text-text-primary"
                      }`}
                    >
                      {pageNumber}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    setPage(1);
                  }}
                  className="ml-1 text-[11.5px] font-semibold text-text-muted transition-colors hover:text-text-primary"
                >
                  Show less
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setExpanded(true);
                  setPage(1);
                }}
                className="rounded-md border border-border px-3 py-1 text-[11.5px] font-semibold text-text-secondary transition-colors hover:border-accent-cyan hover:text-text-primary"
              >
                Show more
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
