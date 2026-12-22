"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { COMMON_LANGUAGES, LOCAL_SPECIALTIES } from "@/config/site";

interface SearchFiltersProps {
  initialCity: string;
  initialSpecialty: string;
  initialLanguage: string;
  initialVerifiedOnly: boolean;
  initialMaxRate: string;
  initialSort: string;
}

export function SearchFilters({
  initialCity,
  initialSpecialty,
  initialLanguage,
  initialVerifiedOnly,
  initialMaxRate,
  initialSort,
}: SearchFiltersProps) {
  const router = useRouter();
  const [city, setCity] = useState(initialCity);
  const [specialty, setSpecialty] = useState(initialSpecialty);
  const [language, setLanguage] = useState(initialLanguage);
  const [verifiedOnly, setVerifiedOnly] = useState(initialVerifiedOnly);
  const [maxRate, setMaxRate] = useState(initialMaxRate);
  const [sort, setSort] = useState(initialSort || "rating");

  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (city.trim()) params.set("city", city.trim());
    if (specialty) params.set("specialty", specialty);
    if (language) params.set("language", language);
    if (verifiedOnly) params.set("verified", "1");
    if (maxRate.trim()) params.set("maxRate", maxRate.trim());
    if (sort && sort !== "rating") params.set("sort", sort);
    const qs = params.toString();
    router.push(qs ? `/search?${qs}` : "/search");
  }

  function clearFilters() {
    setCity("");
    setSpecialty("");
    setLanguage("");
    setVerifiedOnly(false);
    setMaxRate("");
    setSort("rating");
    router.push("/search");
  }

  const hasFilters = Boolean(
    city || specialty || language || verifiedOnly || maxRate || sort !== "rating"
  );

  return (
    <form
      onSubmit={applyFilters}
      className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
    >
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-[var(--color-muted)] absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Search by city (e.g. Tokyo, Lisbon, Mumbai)…"
            className="w-full rounded-full border border-[var(--color-border)] bg-[var(--color-background)] pl-10 pr-4 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
          />
        </div>
        <button
          type="submit"
          className="rounded-full bg-[var(--color-brand)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] transition-colors"
        >
          Search
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end pt-1">
        <div>
          <label
            htmlFor="filter-specialty"
            className="block text-xs font-medium text-[var(--color-muted)] mb-1"
          >
            Specialty
          </label>
          <select
            id="filter-specialty"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
          >
            <option value="">All specialties</option>
            {LOCAL_SPECIALTIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-language"
            className="block text-xs font-medium text-[var(--color-muted)] mb-1"
          >
            Language
          </label>
          <select
            id="filter-language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
          >
            <option value="">Any language</option>
            {COMMON_LANGUAGES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-max-rate"
            className="block text-xs font-medium text-[var(--color-muted)] mb-1"
          >
            Max hourly rate
          </label>
          <input
            id="filter-max-rate"
            type="number"
            min="0"
            step="5"
            value={maxRate}
            onChange={(e) => setMaxRate(e.target.value)}
            placeholder="No limit"
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
          />
        </div>

        <div>
          <label
            htmlFor="filter-sort"
            className="block text-xs font-medium text-[var(--color-muted)] mb-1"
          >
            Sort by
          </label>
          <select
            id="filter-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
          >
            <option value="rating">Highest rated</option>
            <option value="price_asc">Lowest price</option>
            <option value="price_desc">Highest price</option>
            <option value="newest">Newest</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 pb-2">
          <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--color-brand)]"
            />
            Verified only
          </label>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-foreground)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-[var(--color-muted)] inline-flex items-center gap-1.5">
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        Only active local listings appear in search results.
      </p>
    </form>
  );
}
