"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, ShieldAlert, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/format";
import type { VerificationRequest } from "@/lib/types/database";

interface VerificationRequestCardProps {
  userId: string;
  isVerified: boolean;
  verifiedAt: string | null;
  latestRequest: VerificationRequest | null;
}

export function VerificationRequestCard({
  userId,
  isVerified,
  verifiedAt,
  latestRequest,
}: VerificationRequestCardProps) {
  const router = useRouter();
  const [request, setRequest] = useState<VerificationRequest | null>(
    latestRequest
  );
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  if (isVerified) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 flex items-start gap-3">
        <BadgeCheck className="h-6 w-6 text-[var(--color-brand)] shrink-0 mt-0.5" />
        <div>
          <h2 className="font-semibold text-[var(--color-foreground)]">
            Your account is verified
          </h2>
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">
            Your verified badge is displayed on your public profile and search
            cards{verifiedAt ? ` (since ${formatDateTime(verifiedAt)})` : ""}.
          </p>
        </div>
      </section>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const supabase = createClient();
      let proofPath: string | null = null;

      if (file) {
        if (file.size > 5 * 1024 * 1024) {
          setFeedback({
            type: "err",
            text: "Proof document must be 5 MB or smaller.",
          });
          return;
        }
        const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
        proofPath = `${userId}/proof-${Date.now()}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from("verification-docs")
          .upload(proofPath, file, { upsert: false });

        if (uploadError) {
          setFeedback({ type: "err", text: uploadError.message });
          return;
        }
      }

      // RLS enforces status='pending' and null reviewer fields.
      const { data, error: insertError } = await supabase
        .from("verification_requests")
        .insert({
          user_id: userId,
          note: note.trim() || null,
          proof_path: proofPath,
        })
        .select("*")
        .single();

      if (insertError) {
        setFeedback({ type: "err", text: insertError.message });
        return;
      }

      setRequest(data as VerificationRequest);
      setNote("");
      setFile(null);
      setFeedback({
        type: "ok",
        text: "Verification request submitted. An admin will review it soon.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not submit request.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWithdraw() {
    if (!request) return;
    setFeedback(null);
    setWithdrawing(true);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("verification_requests")
        .delete()
        .eq("id", request.id);

      if (error) {
        setFeedback({ type: "err", text: error.message });
        return;
      }

      setRequest(null);
      setFeedback({ type: "ok", text: "Pending request withdrawn." });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not withdraw.",
      });
    } finally {
      setWithdrawing(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-4">
      <div className="flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-[var(--color-brand)] shrink-0 mt-0.5" />
        <div>
          <h2 className="text-lg font-semibold">Local verification</h2>
          <p className="text-sm text-[var(--color-muted)]">
            Verified badges can only be granted by an admin after review. You
            cannot verify your own account.
          </p>
        </div>
      </div>

      {request?.status === "pending" ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2 text-sm">
          <p className="font-semibold text-amber-900">
            Request pending review
          </p>
          <p className="text-amber-800/90">
            Submitted {formatDateTime(request.created_at)}.
            {request.note ? ` Note: "${request.note}"` : ""}
          </p>
          {request.proof_path && (
            <p className="text-xs text-amber-900/80">
              Proof document attached privately for admin review.
            </p>
          )}
          <button
            type="button"
            disabled={withdrawing}
            onClick={handleWithdraw}
            className="mt-1 rounded-full border border-amber-400 px-3.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            {withdrawing ? "Withdrawing…" : "Withdraw request"}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {request?.status === "rejected" && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <p className="font-semibold">Previous request was declined</p>
              {request.review_note && (
                <p className="mt-0.5">Admin note: {request.review_note}</p>
              )}
              <p className="mt-1 text-xs">
                You may submit a new request with updated details below.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="verification-note"
              className="block text-sm font-medium mb-1"
            >
              Tell our admins about your local background
            </label>
            <textarea
              id="verification-note"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="How long have you lived in your city? Links or local experience help."
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] px-4 py-2 text-xs font-medium hover:bg-[var(--color-surface-muted)] transition-colors">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {file ? file.name : "Attach proof document (optional)"}
              <input
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            {file && (
              <button
                type="button"
                onClick={() => setFile(null)}
                className="text-xs text-[var(--color-muted)] hover:underline"
              >
                Remove
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-[var(--color-brand)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] transition-colors disabled:opacity-50"
          >
            {submitting ? "Submitting…" : "Request verification"}
          </button>
        </form>
      )}

      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`rounded-xl border p-3 text-sm ${
            feedback.type === "err"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      )}
    </section>
  );
}
