import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Calendar, Star, Users } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { BookingActions } from "@/components/BookingActions";
import { StartChatButton } from "@/components/StartChatButton";
import { ReviewForm } from "@/components/ReviewForm";
import { BOOKING_STATUS_META } from "@/lib/booking";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Booking, Profile, Review } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Booking details",
};

interface BookingDetailRow extends Booking {
  traveller: Profile;
  local: Profile;
}

interface BookingDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function BookingDetailPage({
  params,
}: BookingDetailPageProps) {
  const { id } = await params;

  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12 text-sm text-[var(--color-muted)]">
        Configure Supabase in <code>.env.local</code> to view booking details.
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/bookings/${id}`);
  }

  // RLS ensures non-participants receive null (rendered as 404).
  const { data } = await supabase
    .from("bookings")
    .select(
      "id, traveller_id, local_id, start_at, end_at, party_size, notes, total_price_cents, currency, status, created_at, updated_at, traveller:profiles!bookings_traveller_id_fkey(*), local:profiles!bookings_local_id_fkey(*)"
    )
    .eq("id", id)
    .maybeSingle();

  const booking = data as unknown as BookingDetailRow | null;
  if (!booking) {
    notFound();
  }

  const { data: reviewData } = await supabase
    .from("reviews")
    .select("*")
    .eq("booking_id", booking.id)
    .maybeSingle();

  const existingReview = (reviewData ?? null) as Review | null;

  const role: "traveller" | "local" =
    booking.traveller_id === user.id ? "traveller" : "local";
  const other = role === "traveller" ? booking.local : booking.traveller;
  const meta = BOOKING_STATUS_META[booking.status];

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-6">
      <Link
        href={`/bookings?tab=${role === "local" ? "hosting" : "travelling"}`}
        className="text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-foreground)]"
      >
        ← Back to bookings
      </Link>

      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar
              name={other.display_name}
              src={other.avatar_url}
              size="lg"
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                {role === "traveller" ? "Booking with local" : "Request from traveller"}
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                <Link
                  href={`/locals/${other.id}`}
                  className="text-xl font-bold hover:text-[var(--color-brand)] transition-colors"
                >
                  {other.display_name}
                </Link>
                {other.is_verified && <VerifiedBadge />}
              </div>
            </div>
          </div>

          <span
            className={`self-start rounded-full px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
        </div>

        <dl className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--color-border)] text-sm">
          <div>
            <dt className="text-xs text-[var(--color-muted)] inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Starts
            </dt>
            <dd className="mt-0.5 font-medium">
              {formatDateTime(booking.start_at)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--color-muted)] inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Ends
            </dt>
            <dd className="mt-0.5 font-medium">
              {formatDateTime(booking.end_at)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--color-muted)] inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Party size
            </dt>
            <dd className="mt-0.5 font-medium">
              {booking.party_size}{" "}
              {booking.party_size === 1 ? "traveller" : "travellers"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--color-muted)]">Total</dt>
            <dd className="mt-0.5 text-lg font-bold">
              {formatMoney(booking.total_price_cents, booking.currency)}
            </dd>
          </div>
        </dl>

        {booking.notes && (
          <div className="rounded-xl bg-[var(--color-surface-muted)] p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)] mb-1">
              Notes
            </p>
            <p className="whitespace-pre-line">{booking.notes}</p>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <BookingActions
            bookingId={booking.id}
            status={booking.status}
            role={role}
          />
          <StartChatButton
            otherUserId={other.id}
            bookingId={booking.id}
            label={`Message ${other.display_name.split(" ")[0]}`}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--color-brand)] px-5 py-2 text-sm font-semibold text-[var(--color-brand)] hover:bg-[var(--color-brand-soft)] transition-colors disabled:opacity-50"
          />
        </div>
      </div>

      {booking.status === "completed" && role === "traveller" && (
        <ReviewForm
          bookingId={booking.id}
          reviewerId={user.id}
          revieweeId={booking.local_id}
          revieweeName={booking.local.display_name}
          existingReview={existingReview}
        />
      )}

      {booking.status === "completed" &&
        role === "local" &&
        existingReview && (
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 space-y-2">
            <h2 className="text-base font-semibold">
              Traveller review from {booking.traveller.display_name}
            </h2>
            <div className="inline-flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((v) => (
                <Star
                  key={v}
                  className={`h-4 w-4 ${
                    v <= existingReview.rating
                      ? "fill-amber-400 text-amber-400"
                      : "text-stone-300"
                  }`}
                />
              ))}
            </div>
            {existingReview.comment && (
              <p className="text-sm text-[var(--color-muted)] whitespace-pre-line">
                {existingReview.comment}
              </p>
            )}
          </div>
        )}
    </div>
  );
}
