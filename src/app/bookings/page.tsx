import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Calendar, Users } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { BOOKING_STATUS_META } from "@/lib/booking";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Booking, Profile } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bookings",
};

interface BookingRow extends Booking {
  traveller: Profile;
  local: Profile;
}

interface BookingsPageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function BookingsPage({
  searchParams,
}: BookingsPageProps) {
  const params = await searchParams;
  const tab = params.tab === "hosting" ? "hosting" : "travelling";

  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 text-sm text-[var(--color-muted)]">
        Configure Supabase in <code>.env.local</code> to view your bookings.
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/bookings");
  }

  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, traveller_id, local_id, start_at, end_at, party_size, notes, total_price_cents, currency, status, created_at, updated_at, traveller:profiles!bookings_traveller_id_fkey(*), local:profiles!bookings_local_id_fkey(*)"
    )
    .order("created_at", { ascending: false });

  const allBookings = (data ?? []) as unknown as BookingRow[];
  const travelling = allBookings.filter((b) => b.traveller_id === user.id);
  const hosting = allBookings.filter((b) => b.local_id === user.id);
  const shown = tab === "hosting" ? hosting : travelling;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Bookings</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Only you and the other participant can see each booking.
        </p>
      </div>

      <div className="inline-flex rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
        <Link
          href="/bookings?tab=travelling"
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === "travelling"
              ? "bg-[var(--color-brand)] text-white"
              : "text-[var(--color-muted)] hover:text-[var(--color-foreground)]"
          }`}
        >
          Travelling ({travelling.length})
        </Link>
        <Link
          href="/bookings?tab=hosting"
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
            tab === "hosting"
              ? "bg-[var(--color-brand)] text-white"
              : "text-[var(--color-muted)] hover:text-[var(--color-foreground)]"
          }`}
        >
          Hosting ({hosting.length})
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error.message}
        </div>
      )}

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center space-y-2">
          <p className="font-semibold">
            {tab === "hosting"
              ? "No booking requests yet"
              : "You haven't booked any locals yet"}
          </p>
          <p className="text-sm text-[var(--color-muted)]">
            {tab === "hosting" ? (
              <>
                Make sure your local listing is active in your{" "}
                <Link
                  href="/profile"
                  className="text-[var(--color-brand)] underline"
                >
                  profile
                </Link>
                .
              </>
            ) : (
              <>
                Explore{" "}
                <Link
                  href="/search"
                  className="text-[var(--color-brand)] underline"
                >
                  locals near your destination
                </Link>
                .
              </>
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {shown.map((booking) => {
            const other =
              tab === "hosting" ? booking.traveller : booking.local;
            const meta = BOOKING_STATUS_META[booking.status];

            return (
              <Link
                key={booking.id}
                href={`/bookings/${booking.id}`}
                className="block rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 hover:border-[var(--color-brand)] transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Avatar
                      name={other.display_name}
                      src={other.avatar_url}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-semibold truncate">
                          {other.display_name}
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-muted)] inline-flex items-center gap-1.5 flex-wrap">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{formatDateTime(booking.start_at)}</span>
                        <span>·</span>
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {booking.party_size}{" "}
                          {booking.party_size === 1 ? "person" : "people"}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="font-semibold">
                      {formatMoney(booking.total_price_cents, booking.currency)}
                    </p>
                    <p className="text-xs text-[var(--color-brand)] font-medium mt-0.5">
                      View details →
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
