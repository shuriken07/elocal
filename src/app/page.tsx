import Link from "next/link";

export const dynamic = "force-dynamic";
import { MapPin, MessageCircle, ShieldCheck, Star } from "lucide-react";
import { siteConfig } from "@/config/site";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { formatMoney } from "@/lib/format";
import type { LocalWithProfile } from "@/lib/types/database";

export default async function HomePage() {
  let featuredLocals: LocalWithProfile[] = [];
  const configured = isSupabaseConfigured();

  if (configured) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("local_profiles")
        .select(
          "user_id, city, city_slug, country, headline, description, hourly_rate_cents, currency, specialties, is_active, rating_avg, review_count, created_at, updated_at, profile:profiles!inner(id, display_name, avatar_url, bio, home_city, languages, is_verified, verified_at, created_at, updated_at)"
        )
        .eq("is_active", true)
        .order("rating_avg", { ascending: false })
        .limit(6);

      if (data) {
        featuredLocals = data as unknown as LocalWithProfile[];
      }
    } catch {
      featuredLocals = [];
    }
  }

  return (
    <div>
      <section className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-20 sm:py-24">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-brand-soft)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-brand)]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Real people, real cities
            </p>
            <h1 className="mt-5 text-4xl sm:text-5xl font-bold tracking-tight text-[var(--color-foreground)]">
              {siteConfig.tagline}
            </h1>
            <p className="mt-4 text-lg text-[var(--color-muted)]">
              {siteConfig.description}
            </p>

            <form
              action="/search"
              method="GET"
              className="mt-8 flex flex-col sm:flex-row gap-3 max-w-xl"
            >
              <input
                type="text"
                name="city"
                placeholder="Search a city (e.g. Kyoto, Lisbon, Mumbai)…"
                className="flex-1 rounded-full border border-[var(--color-border)] bg-[var(--color-background)] px-5 py-3 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
              />
              <button
                type="submit"
                className="rounded-full bg-[var(--color-brand)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] transition-colors"
              >
                Find locals
              </button>
            </form>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <div className="grid sm:grid-cols-3 gap-6">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <MapPin className="h-6 w-6 text-[var(--color-brand)]" />
            <h2 className="mt-3 font-semibold text-base">Find your city guide</h2>
            <p className="mt-1.5 text-sm text-[var(--color-muted)]">
              Filter by city, language, specialty, and verified status to match
              your travel style.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <MessageCircle className="h-6 w-6 text-[var(--color-brand)]" />
            <h2 className="mt-3 font-semibold text-base">Chat before you book</h2>
            <p className="mt-1.5 text-sm text-[var(--color-muted)]">
              Message locals directly in real time to plan routes, ask
              questions, and confirm details.
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <ShieldCheck className="h-6 w-6 text-[var(--color-brand)]" />
            <h2 className="mt-3 font-semibold text-base">
              Verified &amp; private by design
            </h2>
            <p className="mt-1.5 text-sm text-[var(--color-muted)]">
              Bookings and messages are locked down with Row Level Security.
              Only admins can grant verified badges.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 pb-20">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold tracking-tight">Featured locals</h2>
          <Link
            href="/search"
            className="text-sm font-medium text-[var(--color-brand)] hover:underline"
          >
            Browse all →
          </Link>
        </div>

        {!configured ? (
          <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-sm text-[var(--color-muted)]">
            Connect your Supabase project in <code>.env.local</code> and apply{" "}
            <code>supabase/migrations/0001_initial_schema.sql</code> to see live
            locals here.
          </div>
        ) : featuredLocals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-sm text-[var(--color-muted)]">
            No locals listed yet. Sign up and create a local listing from your{" "}
            <Link href="/profile" className="underline text-[var(--color-brand)]">
              profile
            </Link>
            .
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredLocals.map((local) => (
              <Link
                key={local.user_id}
                href={`/locals/${local.user_id}`}
                className="group rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 hover:border-[var(--color-brand)] transition-colors"
              >
                <div className="flex items-start gap-3">
                  <Avatar
                    name={local.profile.display_name}
                    src={local.profile.avatar_url}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold truncate">
                        {local.profile.display_name}
                      </h3>
                      {local.profile.is_verified && <VerifiedBadge />}
                    </div>
                    <p className="text-sm text-[var(--color-muted)]">
                      {local.city}, {local.country}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-sm text-[var(--color-foreground)] line-clamp-2">
                  {local.headline}
                </p>
                <div className="mt-4 flex items-center justify-between text-sm">
                  <span className="font-semibold">
                    {formatMoney(local.hourly_rate_cents, local.currency)}/hr
                  </span>
                  <span className="inline-flex items-center gap-1 text-[var(--color-muted)]">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {local.review_count > 0
                      ? `${Number(local.rating_avg).toFixed(1)} (${local.review_count})`
                      : "New"}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
