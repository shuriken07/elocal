import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Star } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { SearchFilters } from "@/components/SearchFilters";
import { formatMoney } from "@/lib/format";
import type { LocalWithProfile } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Find locals",
};

interface SearchPageProps {
  searchParams: Promise<{
    city?: string;
    specialty?: string;
    language?: string;
    verified?: string;
    maxRate?: string;
    sort?: string;
  }>;
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const params = await searchParams;
  const city = (params.city ?? "").trim();
  const specialty = (params.specialty ?? "").trim();
  const language = (params.language ?? "").trim();
  const verifiedOnly = params.verified === "1";
  const maxRate = (params.maxRate ?? "").trim();
  const sort = params.sort ?? "rating";

  let locals: LocalWithProfile[] = [];
  let queryError: string | null = null;
  const configured = isSupabaseConfigured();

  if (configured) {
    try {
      const supabase = await createClient();
      let query = supabase
        .from("local_profiles")
        .select(
          "user_id, city, city_slug, country, headline, description, hourly_rate_cents, currency, specialties, is_active, rating_avg, review_count, created_at, updated_at, profile:profiles!inner(id, display_name, avatar_url, bio, home_city, languages, is_verified, verified_at, created_at, updated_at)"
        )
        .eq("is_active", true);

      if (city) {
        const safeCity = city.toLowerCase().replace(/[%_,]/g, "");
        if (safeCity) {
          query = query.ilike("city_slug", `%${safeCity}%`);
        }
      }
      if (specialty) {
        query = query.contains("specialties", [specialty]);
      }
      if (language) {
        query = query.contains("profile.languages", [language]);
      }
      if (verifiedOnly) {
        query = query.eq("profile.is_verified", true);
      }
      if (maxRate) {
        const parsedRate = Number(maxRate);
        if (Number.isFinite(parsedRate) && parsedRate >= 0) {
          query = query.lte(
            "hourly_rate_cents",
            Math.round(parsedRate * 100)
          );
        }
      }

      if (sort === "price_asc") {
        query = query.order("hourly_rate_cents", { ascending: true });
      } else if (sort === "price_desc") {
        query = query.order("hourly_rate_cents", { ascending: false });
      } else if (sort === "newest") {
        query = query.order("created_at", { ascending: false });
      } else {
        query = query
          .order("rating_avg", { ascending: false })
          .order("review_count", { ascending: false });
      }

      const { data, error } = await query.limit(50);
      if (error) {
        queryError = error.message;
      } else if (data) {
        locals = data as unknown as LocalWithProfile[];
      }
    } catch (err) {
      queryError =
        err instanceof Error ? err.message : "Failed to load locals.";
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Find locals</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Browse active local guides by city, language, specialty, and rate.
        </p>
      </div>

      <SearchFilters
        initialCity={city}
        initialSpecialty={specialty}
        initialLanguage={language}
        initialVerifiedOnly={verifiedOnly}
        initialMaxRate={maxRate}
        initialSort={sort}
      />

      {!configured ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-sm text-[var(--color-muted)]">
          Connect Supabase in <code>.env.local</code> to search live local
          listings.
        </div>
      ) : queryError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700"
        >
          {queryError}
        </div>
      ) : locals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center space-y-2">
          <p className="font-semibold">No locals match those filters</p>
          <p className="text-sm text-[var(--color-muted)]">
            Try clearing a filter or searching a different city.
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-[var(--color-muted)]">
            Showing <span className="font-semibold text-[var(--color-foreground)]">{locals.length}</span>{" "}
            {locals.length === 1 ? "local" : "locals"}
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {locals.map((local) => (
              <Link
                key={local.user_id}
                href={`/locals/${local.user_id}`}
                className="group rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 hover:border-[var(--color-brand)] transition-colors flex flex-col"
              >
                <div className="flex items-start gap-3">
                  <Avatar
                    name={local.profile.display_name}
                    src={local.profile.avatar_url}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-semibold truncate">
                        {local.profile.display_name}
                      </h2>
                      {local.profile.is_verified && <VerifiedBadge />}
                    </div>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-sm text-[var(--color-muted)]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {local.city}, {local.country}
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-sm text-[var(--color-foreground)] line-clamp-2">
                  {local.headline}
                </p>

                {local.specialties.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {local.specialties.slice(0, 3).map((spec) => (
                      <span
                        key={spec}
                        className="rounded-full bg-[var(--color-surface-muted)] px-2.5 py-0.5 text-xs text-[var(--color-muted)]"
                      >
                        {spec}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-auto pt-4 flex items-center justify-between text-sm">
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
        </>
      )}
    </div>
  );
}
