import { Star } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { formatDateTime } from "@/lib/format";
import type { Profile, Review } from "@/lib/types/database";

export interface ReviewWithReviewer extends Review {
  reviewer: Profile;
}

interface ReviewsListProps {
  reviews: ReviewWithReviewer[];
}

export function ReviewsList({ reviews }: ReviewsListProps) {
  return (
    <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-5">
      <h2 className="text-lg font-semibold">
        Reviews ({reviews.length})
      </h2>

      {reviews.length === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">
          No reviews yet. Complete a booking to leave the first review.
        </p>
      ) : (
        <div className="divide-y divide-[var(--color-border)]">
          {reviews.map((item) => (
            <article key={item.id} className="py-5 first:pt-0 last:pb-0 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={item.reviewer.display_name}
                    src={item.reviewer.avatar_url}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {item.reviewer.display_name}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {formatDateTime(item.created_at)}
                    </p>
                  </div>
                </div>

                <div
                  className="inline-flex items-center gap-0.5 shrink-0"
                  aria-label={`${item.rating} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Star
                      key={value}
                      className={`h-3.5 w-3.5 ${
                        value <= item.rating
                          ? "fill-amber-400 text-amber-400"
                          : "text-stone-300"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {item.comment && (
                <p className="text-sm text-[var(--color-foreground)] whitespace-pre-line leading-relaxed">
                  {item.comment}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
