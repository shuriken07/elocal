import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { ProfileEditor } from "@/components/ProfileEditor";
import { VerificationRequestCard } from "@/components/VerificationRequestCard";
import type {
  LocalProfile,
  Profile,
  VerificationRequest,
} from "@/lib/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profile",
};

export default async function ProfilePage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="mt-3 text-sm text-[var(--color-muted)]">
          Add your Supabase credentials to <code>.env.local</code> and apply{" "}
          <code>supabase/migrations/0001_initial_schema.sql</code> to edit your
          profile.
        </p>
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/profile");
  }

  const [
    { data: profileData },
    { data: localData },
    { data: latestRequestData },
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("local_profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("verification_requests")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const profile = profileData as Profile | null;
  const localProfile = localData as LocalProfile | null;
  const latestRequest = (latestRequestData ?? null) as VerificationRequest | null;

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-900">
          Your auth account exists, but no row was found in{" "}
          <code>public.profiles</code>. Make sure{" "}
          <code>supabase/migrations/0001_initial_schema.sql</code> has been
          applied in your Supabase SQL Editor.
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar
            name={profile.display_name}
            src={profile.avatar_url}
            size="xl"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight">
                {profile.display_name}
              </h1>
              {profile.is_verified ? (
                <VerifiedBadge />
              ) : (
                <span className="rounded-full bg-[var(--color-surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-muted)]">
                  Unverified
                </span>
              )}
            </div>
            <p className="text-sm text-[var(--color-muted)]">{user.email}</p>
          </div>
        </div>

        {localProfile && (
          <Link
            href={`/locals/${user.id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm font-medium hover:border-[var(--color-brand)] transition-colors self-start"
          >
            View public profile
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>

      <ProfileEditor
        userId={user.id}
        initialProfile={profile}
        initialLocal={localProfile}
      />

      <VerificationRequestCard
        userId={user.id}
        isVerified={profile.is_verified}
        verifiedAt={profile.verified_at}
        latestRequest={latestRequest}
      />
    </div>
  );
}
