"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Upload } from "lucide-react";
import {
  COMMON_LANGUAGES,
  LOCAL_SPECIALTIES,
  SUPPORTED_CURRENCIES,
} from "@/config/site";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/Avatar";
import type { LocalProfile, Profile } from "@/lib/types/database";

const profileSchema = z.object({
  display_name: z.string().trim().min(1, "Display name is required.").max(80),
  home_city: z.string().trim().max(100).optional(),
  bio: z.string().trim().max(1000).optional(),
  languages: z.array(z.string()),
});

const localSchema = z.object({
  city: z.string().trim().min(1, "City is required.").max(100),
  country: z.string().trim().min(1, "Country is required.").max(100),
  headline: z.string().trim().min(1, "Headline is required.").max(120),
  description: z.string().trim().max(2000).optional(),
  hourlyRate: z.coerce
    .number()
    .min(0, "Hourly rate cannot be negative.")
    .max(10000, "Hourly rate is too high."),
  currency: z.string().length(3),
  specialties: z.array(z.string()),
  is_active: z.boolean(),
});

interface ProfileEditorProps {
  userId: string;
  initialProfile: Profile;
  initialLocal: LocalProfile | null;
}

export function ProfileEditor({
  userId,
  initialProfile,
  initialLocal,
}: ProfileEditorProps) {
  const router = useRouter();

  // Basic profile state
  const [displayName, setDisplayName] = useState(initialProfile.display_name);
  const [avatarUrl, setAvatarUrl] = useState(initialProfile.avatar_url ?? "");
  const [homeCity, setHomeCity] = useState(initialProfile.home_city ?? "");
  const [bio, setBio] = useState(initialProfile.bio ?? "");
  const [languages, setLanguages] = useState<string[]>(
    initialProfile.languages ?? []
  );
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Local listing state
  const [city, setCity] = useState(initialLocal?.city ?? "");
  const [country, setCountry] = useState(initialLocal?.country ?? "");
  const [headline, setHeadline] = useState(initialLocal?.headline ?? "");
  const [description, setDescription] = useState(
    initialLocal?.description ?? ""
  );
  const [hourlyRate, setHourlyRate] = useState(
    initialLocal ? String(initialLocal.hourly_rate_cents / 100) : "25"
  );
  const [currency, setCurrency] = useState(initialLocal?.currency ?? "USD");
  const [specialties, setSpecialties] = useState<string[]>(
    initialLocal?.specialties ?? []
  );
  const [isActive, setIsActive] = useState(initialLocal?.is_active ?? true);
  const [hasLocalListing, setHasLocalListing] = useState(Boolean(initialLocal));
  const [localSaving, setLocalSaving] = useState(false);
  const [localMsg, setLocalMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  function toggleItem(
    list: string[],
    setList: (next: string[]) => void,
    item: string
  ) {
    setList(
      list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
    );
  }

  async function handleAvatarUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setProfileMsg({ type: "err", text: "Please select an image file." });
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setProfileMsg({ type: "err", text: "Image must be 3 MB or smaller." });
      return;
    }

    setUploadingAvatar(true);
    setProfileMsg(null);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop()?.toLowerCase() || "png";
      const filePath = `${userId}/avatar-${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, { upsert: true });

      if (uploadError) {
        setProfileMsg({ type: "err", text: uploadError.message });
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("avatars").getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", userId);

      if (updateError) {
        setProfileMsg({ type: "err", text: updateError.message });
        return;
      }

      setAvatarUrl(publicUrl);
      setProfileMsg({ type: "ok", text: "Avatar updated." });
      router.refresh();
    } catch (err) {
      setProfileMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Upload failed.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileMsg(null);

    const parsed = profileSchema.safeParse({
      display_name: displayName,
      home_city: homeCity,
      bio,
      languages,
    });

    if (!parsed.success) {
      setProfileMsg({
        type: "err",
        text: parsed.error.issues[0]?.message ?? "Invalid profile input.",
      });
      return;
    }

    setProfileSaving(true);
    try {
      const supabase = createClient();
      // Only permitted columns are updated; is_verified/verified_at are blocked by DB privileges & trigger.
      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: parsed.data.display_name,
          home_city: parsed.data.home_city || null,
          bio: parsed.data.bio || null,
          languages: parsed.data.languages,
        })
        .eq("id", userId);

      if (error) {
        setProfileMsg({ type: "err", text: error.message });
        return;
      }

      setProfileMsg({ type: "ok", text: "Profile saved." });
      router.refresh();
    } catch (err) {
      setProfileMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Could not save profile.",
      });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleSaveLocal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalMsg(null);

    const parsed = localSchema.safeParse({
      city,
      country,
      headline,
      description,
      hourlyRate,
      currency,
      specialties,
      is_active: isActive,
    });

    if (!parsed.success) {
      setLocalMsg({
        type: "err",
        text: parsed.error.issues[0]?.message ?? "Invalid listing input.",
      });
      return;
    }

    setLocalSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        user_id: userId,
        city: parsed.data.city,
        country: parsed.data.country,
        headline: parsed.data.headline,
        description: parsed.data.description || null,
        hourly_rate_cents: Math.round(parsed.data.hourlyRate * 100),
        currency: parsed.data.currency,
        specialties: parsed.data.specialties,
        is_active: parsed.data.is_active,
      };

      const { error } = await supabase
        .from("local_profiles")
        .upsert(payload, { onConflict: "user_id" });

      if (error) {
        setLocalMsg({ type: "err", text: error.message });
        return;
      }

      setHasLocalListing(true);
      setLocalMsg({
        type: "ok",
        text: parsed.data.is_active
          ? "Local listing saved and visible in search."
          : "Local listing saved (hidden from search).",
      });
      router.refresh();
    } catch (err) {
      setLocalMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Could not save listing.",
      });
    } finally {
      setLocalSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Basic Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Your profile</h2>
            <p className="text-sm text-[var(--color-muted)]">
              Shown to locals you message and travellers who view your listing.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Avatar name={displayName || "User"} src={avatarUrl || null} size="lg" />
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--color-surface-muted)] transition-colors">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {uploadingAvatar ? "Uploading…" : "Upload photo"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploadingAvatar}
                onChange={handleAvatarUpload}
              />
            </label>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="display_name"
              className="block text-sm font-medium mb-1.5"
            >
              Display name
            </label>
            <input
              id="display_name"
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
            />
          </div>
          <div>
            <label
              htmlFor="home_city"
              className="block text-sm font-medium mb-1.5"
            >
              Home city
            </label>
            <input
              id="home_city"
              type="text"
              maxLength={100}
              value={homeCity}
              onChange={(e) => setHomeCity(e.target.value)}
              placeholder="e.g. Lisbon"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
            />
          </div>
        </div>

        <div>
          <label htmlFor="bio" className="block text-sm font-medium mb-1.5">
            About you
          </label>
          <textarea
            id="bio"
            rows={3}
            maxLength={1000}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your interests, travel style, or favorite neighborhoods…"
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
          />
        </div>

        <div>
          <span className="block text-sm font-medium mb-2">Languages</span>
          <div className="flex flex-wrap gap-2">
            {COMMON_LANGUAGES.map((lang) => {
              const selected = languages.includes(lang);
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => toggleItem(languages, setLanguages, lang)}
                  className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                    selected
                      ? "bg-[var(--color-brand)] text-white border-[var(--color-brand)]"
                      : "bg-[var(--color-background)] text-[var(--color-foreground)] border-[var(--color-border)] hover:border-[var(--color-brand)]"
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </div>

        {profileMsg && (
          <div
            role={profileMsg.type === "err" ? "alert" : "status"}
            className={`rounded-xl border p-3 text-sm ${
              profileMsg.type === "err"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {profileMsg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={profileSaving}
          className="rounded-full bg-[var(--color-brand)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] transition-colors disabled:opacity-50"
        >
          {profileSaving ? "Saving…" : "Save profile"}
        </button>
      </form>

      {/* Local Host Listing Form */}
      <form
        onSubmit={handleSaveLocal}
        className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">
              {hasLocalListing ? "Your local guide listing" : "Become a local"}
            </h2>
            <p className="text-sm text-[var(--color-muted)]">
              Show travellers around your city and accept booking requests.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--color-brand)]"
            />
            Visible in search
          </label>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="city" className="block text-sm font-medium mb-1.5">
              City
            </label>
            <input
              id="city"
              type="text"
              required
              maxLength={100}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Kyoto"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
            />
          </div>
          <div>
            <label
              htmlFor="country"
              className="block text-sm font-medium mb-1.5"
            >
              Country
            </label>
            <input
              id="country"
              type="text"
              required
              maxLength={100}
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="e.g. Japan"
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="headline"
            className="block text-sm font-medium mb-1.5"
          >
            Headline
          </label>
          <input
            id="headline"
            type="text"
            required
            maxLength={120}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Street food walks & hidden alleys around old town"
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
          />
        </div>

        <div>
          <label
            htmlFor="description"
            className="block text-sm font-medium mb-1.5"
          >
            Experience description
          </label>
          <textarea
            id="description"
            rows={4}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what a typical hangout or walking tour looks like…"
            className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4 max-w-md">
          <div>
            <label
              htmlFor="hourly_rate"
              className="block text-sm font-medium mb-1.5"
            >
              Hourly rate
            </label>
            <input
              id="hourly_rate"
              type="number"
              min="0"
              step="0.5"
              required
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
            />
          </div>
          <div>
            <label
              htmlFor="currency"
              className="block text-sm font-medium mb-1.5"
            >
              Currency
            </label>
            <select
              id="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="block text-sm font-medium mb-2">Specialties</span>
          <div className="flex flex-wrap gap-2">
            {LOCAL_SPECIALTIES.map((spec) => {
              const selected = specialties.includes(spec);
              return (
                <button
                  key={spec}
                  type="button"
                  onClick={() =>
                    toggleItem(specialties, setSpecialties, spec)
                  }
                  className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                    selected
                      ? "bg-[var(--color-brand)] text-white border-[var(--color-brand)]"
                      : "bg-[var(--color-background)] text-[var(--color-foreground)] border-[var(--color-border)] hover:border-[var(--color-brand)]"
                  }`}
                >
                  {spec}
                </button>
              );
            })}
          </div>
        </div>

        {localMsg && (
          <div
            role={localMsg.type === "err" ? "alert" : "status"}
            className={`rounded-xl border p-3 text-sm ${
              localMsg.type === "err"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {localMsg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={localSaving}
          className="rounded-full bg-[var(--color-brand)] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] transition-colors disabled:opacity-50"
        >
          {localSaving
            ? "Saving…"
            : hasLocalListing
              ? "Update local listing"
              : "Publish local listing"}
        </button>
      </form>
    </div>
  );
}
