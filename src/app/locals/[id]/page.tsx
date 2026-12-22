import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Globe, MapPin, Star } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { BookingForm } from "@/components/BookingForm";
import { StartChatButton } from "@/components/StartChatButton";
import {
  ReviewsList,
  type ReviewWithReviewer,
} from "@/components/ReviewsList";
import { formatMoney } from "@/lib/format";
import type { LocalProfile, Profile } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Local profile",
};

interface LocalProfilePageProps {
  params: Promise<{ id: string }>;
}

export default async function LocalProfilePage({
  params,
}: LocalProfilePageProps) {
  const { id } = await params;

  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 text-sm text-[var(--color-muted)]">
        Configure Supabase in <code>.env.local</code> to view local profiles.
      </div>
    );
  }

  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { data: profileData },
    { data: localData },
    { data: reviewData },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("local_profiles").select("*").eq("user_id", id).maybeSingle(),
    supabase
      .from("reviews")
      .select(
        "id, booking_id, reviewer_id, reviewee_id, rating, comment, created_at, updated_at, reviewer:profiles!reviews_reviewer_id_fkey(*)"
      )
      .eq("reviewee_id", id)
      .order("created_at", { ascending: false }),
  ]);

  const reviews = (reviewData ?? []) as unknown as ReviewWithReviewer[];

  const profile = profileData as Profile | null;
  if (!profile) {
    notFound();
  }

  const local = localData as LocalProfile | null;
  const isOwner = user?.id === profile.id;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10">
      <Link
        href="/search"
        className="text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-foreground)]"
      >
        ← Back to search
      </Link>

      <div className="mt-6 grid lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center gap-5">
              <Avatar
                name={profile.display_name}
                src={profile.avatar_url}
                size="xl"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    {profile.display_name}
                  </h1>
                  {profile.is_verified && <VerifiedBadge />}
                </div>
                {local && (
                  <p className="mt-1 inline-flex items-center gap-1 text-sm text-[var(--color-muted)]">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    {local.city}, {local.country}
                    {!local.is_active && isOwner && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        Hidden from search
                      </span>
                    )}
                  </p>
                )}
                {local && (
                  <div className="mt-2 inline-flex items-center gap-1.5 text-sm">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                    <span className="font-semibold">
                      {local.review_count > 0
                        ? Number(local.rating_avg).toFixed(1)
                        : "New"}
                    </span>
                    {local.review_count > 0 && (
                      <span className="text-[var(--color-muted)]">
                        ({local.review_count}{" "}
                        {local.review_count === 1 ? "review" : "reviews"})
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {local?.headline && (
              <p className="mt-6 text-lg font-medium text-[var(--color-foreground)]">
                {local.headline}
              </p>
            )}

            {(local?.description || profile.bio) && (
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--color-muted)] whitespace-pre-line">
                {local?.description && <p>{local.description}</p>}
                {profile.bio && profile.bio !== local?.description && (
                  <p>{profile.bio}</p>
                )}
              </div>
            )}

            {profile.languages.length > 0 && (
              <div className="mt-6 pt-6 border-t border-[var(--color-border)]">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)] inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  Languages
                </h2>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {profile.languages.map((lang) => (
                    <span
                      key={lang}
                      className="rounded-full bg-[var(--color-surface-muted)] px-3 py-1 text-xs font-medium"
                    >
                      {lang}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {local && local.specialties.length > 0 && (
              <div className="mt-6 pt-6 border-t border-[var(--color-border)]">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
                  Specialties
                </h2>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {local.specialties.map((spec) => (
                    <span
                      key={spec}
                      className="rounded-full bg-[var(--color-brand-soft)] px-3 py-1 text-xs font-medium text-[var(--color-brand)]"
                    >
                      {spec}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {local && <ReviewsList reviews={reviews} />}
        </div>

        <aside className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 space-y-4">
          {local ? (
            <>
              <div>
                <p className="text-2xl font-bold">
                  {formatMoney(local.hourly_rate_cents, local.currency)}
                  <span className="text-sm font-normal text-[var(--color-muted)]">
                    {" "}
                    / hour
                  </span>
                </p>
              </div>
              {isOwner ? (
                <Link
                  href="/profile"
                  className="block w-full text-center rounded-full border border-[var(--color-border)] px-4 py-2.5 text-sm font-semibold hover:border-[var(--color-brand)] transition-colors"
                >
                  Edit your listing
                </Link>
              ) : user ? (
                <div className="space-y-4">
                  <StartChatButton otherUserId={profile.id} />
                  <BookingForm
                    travellerId={user.id}
                    localId={profile.id}
                    hourlyRateCents={local.hourly_rate_cents}
                    currency={local.currency}
                    isActive={local.is_active}
                  />
                </div>
              ) : (
                <Link
                  href={`/login?next=/locals/${profile.id}`}
                  className="block w-full text-center rounded-full bg-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] transition-colors"
                >
                  Log in to book or chat
                </Link>
              )}
            </>
          ) : (
            <p className="text-sm text-[var(--color-muted)]">
              This user hasn&apos;t published a local guide listing yet.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
