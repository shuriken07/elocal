"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Star, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Review } from "@/lib/types/database";

interface ReviewFormProps {
  bookingId: string;
  reviewerId: string;
  revieweeId: string;
  revieweeName: string;
  existingReview: Review | null;
}

export function ReviewForm({
  bookingId,
  reviewerId,
  revieweeId,
  revieweeName,
  existingReview,
}: ReviewFormProps) {
  const router = useRouter();
  const [review, setReview] = useState<Review | null>(existingReview);
  const [rating, setRating] = useState<number>(existingReview?.rating ?? 5);
  const [hovered, setHovered] = useState<number>(0);
  const [comment, setComment] = useState<string>(existingReview?.comment ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      const supabase = createClient();

      if (review) {
        const { data, error } = await supabase
          .from("reviews")
          .update({
            rating,
            comment: comment.trim() || null,
          })
          .eq("id", review.id)
          .select("*")
          .single();

        if (error) {
          setMessage({ type: "err", text: error.message });
          return;
        }
        setReview(data as Review);
        setMessage({ type: "ok", text: "Review updated." });
      } else {
        const { data, error } = await supabase
          .from("reviews")
          .insert({
            booking_id: bookingId,
            reviewer_id: reviewerId,
            reviewee_id: revieweeId,
            rating,
            comment: comment.trim() || null,
          })
          .select("*")
          .single();

        if (error) {
          setMessage({ type: "err", text: error.message });
          return;
        }
        setReview(data as Review);
        setMessage({ type: "ok", text: "Thanks! Your review is live." });
      }

      router.refresh();
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Could not save review.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!review) return;
    setMessage(null);
    setDeleting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("reviews")
        .delete()
        .eq("id", review.id);

      if (error) {
        setMessage({ type: "err", text: error.message });
        return;
      }

      setReview(null);
      setRating(5);
      setComment("");
      setMessage({ type: "ok", text: "Review deleted." });
      router.refresh();
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Could not delete review.",
      });
    } finally {
      setDeleting(false);
    }
  }

  const activeStar = hovered || rating;

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 space-y-4"
    >
      <div>
        <h2 className="text-lg font-semibold">
          {review ? "Your review" : `Review ${revieweeName}`}
        </h2>
        <p className="text-sm text-[var(--color-muted)]">
          Reviews are shown publicly on {revieweeName}&apos;s profile and update
          their rating automatically.
        </p>
      </div>

      <div>
        <span className="block text-xs font-medium text-[var(--color-muted)] mb-1.5">
          Rating
        </span>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} star${value === 1 ? "" : "s"}`}
              onMouseEnter={() => setHovered(value)}
              onMouseLeave={() => setHovered(0)}
              onClick={() => setRating(value)}
              className="p-1 focus:outline-none"
            >
              <Star
                className={`h-6 w-6 transition-colors ${
                  value <= activeStar
                    ? "fill-amber-400 text-amber-400"
                    : "text-stone-300"
                }`}
              />
            </button>
          ))}
          <span className="ml-2 text-sm font-medium">{rating} / 5</span>
        </div>
      </div>

      <div>
        <label htmlFor="review-comment" className="block text-sm font-medium mb-1">
          Comment (optional)
        </label>
        <textarea
          id="review-comment"
          rows={3}
          maxLength={1500}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="How was the experience?"
          className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
        />
      </div>

      {message && (
        <div
          role={message.type === "err" ? "alert" : "status"}
          className={`rounded-xl border p-3 text-sm ${
            message.type === "err"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <button
          type="submit"
          disabled={saving || deleting}
          className="rounded-full bg-[var(--color-brand)] px-5 py-2 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] transition-colors disabled:opacity-50"
        >
          {saving
            ? "Saving…"
            : review
              ? "Update review"
              : "Submit review"}
        </button>

        {review && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={saving || deleting}
            className="inline-flex items-center gap-1.5 rounded-full border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {deleting ? "Deleting…" : "Delete"}
          </button>
        )}
      </div>
    </form>
  );
}
