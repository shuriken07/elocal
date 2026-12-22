"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { formatDateTime } from "@/lib/format";
import type { Profile, VerificationRequest } from "@/lib/types/database";

export interface AdminRequestRow extends VerificationRequest {
  applicant: Profile;
  signedProofUrl: string | null;
}

interface AdminVerificationTableProps {
  requests: AdminRequestRow[];
}

export function AdminVerificationTable({
  requests,
}: AdminVerificationTableProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visible =
    filter === "all" ? requests : requests.filter((r) => r.status === filter);

  async function decide(requestId: string, decision: "approved" | "rejected") {
    setError(null);
    setBusyId(requestId);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc(
        "review_verification_request",
        {
          p_request_id: requestId,
          p_decision: decision,
          p_review_note: notes[requestId]?.trim() || null,
        }
      );

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleBadge(userId: string, nextVerified: boolean) {
    setError(null);
    setBusyId(userId);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("set_user_verification", {
        p_user_id: userId,
        p_verified: nextVerified,
      });

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  const counts = {
    pending: requests.filter((r) => r.status === "pending").length,
    approved: requests.filter((r) => r.status === "approved").length,
    rejected: requests.filter((r) => r.status === "rejected").length,
    all: requests.length,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(["pending", "approved", "rejected", "all"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize transition-colors ${
              filter === tab
                ? "bg-[var(--color-brand)] text-white"
                : "border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-foreground)]"
            }`}
          >
            {tab} ({counts[tab]})
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center text-sm text-[var(--color-muted)]">
          No {filter === "all" ? "" : `${filter} `}verification requests.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((req) => (
            <article
              key={req.id}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={req.applicant.display_name}
                    src={req.applicant.avatar_url}
                    size="lg"
                  />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href={`/locals/${req.applicant.id}`}
                        className="font-semibold hover:text-[var(--color-brand)]"
                      >
                        {req.applicant.display_name}
                      </Link>
                      {req.applicant.is_verified && <VerifiedBadge />}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          req.status === "pending"
                            ? "bg-amber-100 text-amber-900"
                            : req.status === "approved"
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-red-100 text-red-800"
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-muted)]">
                      Submitted {formatDateTime(req.created_at)}
                      {req.reviewed_at
                        ? ` · Reviewed ${formatDateTime(req.reviewed_at)}`
                        : ""}
                    </p>
                  </div>
                </div>

                {req.signedProofUrl && (
                  <a
                    href={req.signedProofUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] px-3.5 py-1.5 text-xs font-medium hover:border-[var(--color-brand)] self-start"
                  >
                    View proof doc
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>

              {req.note && (
                <div className="rounded-xl bg-[var(--color-surface-muted)] p-3.5 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)] mb-1">
                    Applicant note
                  </p>
                  <p className="whitespace-pre-line">{req.note}</p>
                </div>
              )}

              {req.status === "pending" ? (
                <div className="space-y-3 pt-1">
                  <input
                    type="text"
                    placeholder="Optional admin review note…"
                    value={notes[req.id] ?? ""}
                    onChange={(e) =>
                      setNotes((prev) => ({
                        ...prev,
                        [req.id]: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
                  />
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => decide(req.id, "approved")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brand)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {busyId === req.id ? "Processing…" : "Approve & verify"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => decide(req.id, "rejected")}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-5 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Reject
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-sm">
                  <p className="text-[var(--color-muted)]">
                    {req.review_note
                      ? `Review note: ${req.review_note}`
                      : "No review note."}
                  </p>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() =>
                      toggleBadge(
                        req.applicant.id,
                        !req.applicant.is_verified
                      )
                    }
                    className="text-xs font-semibold text-[var(--color-brand)] hover:underline self-start sm:self-auto"
                  >
                    {req.applicant.is_verified
                      ? "Revoke verified badge"
                      : "Grant verified badge"}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
