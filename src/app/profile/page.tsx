import type { Metadata } from "next";

export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import type { Profile } from "@/lib/types/database";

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
          <code>supabase/migrations/0001_initial_schema.sql</code> to sign in.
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

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const profile = profileData as Profile | null;
  const displayName =
    profile?.display_name ??
    (user.user_metadata?.display_name as string | undefined) ??
    user.email ??
    "Traveller";

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <Avatar name={displayName} src={profile?.avatar_url} size="xl" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight">
                {displayName}
              </h1>
              {profile?.is_verified && <VerifiedBadge />}
            </div>
            <p className="text-sm text-[var(--color-muted)]">{user.email}</p>
            <p className="mt-1 text-xs font-mono text-[var(--color-muted)]">
              User ID: {user.id}
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4 text-sm text-[var(--color-muted)]">
          Signed in successfully. Your profile row is{" "}
          {profile ? (
            <span className="font-medium text-emerald-700">active</span>
          ) : (
            <span className="font-medium text-amber-700">
              pending database migration
            </span>
          )}{" "}
          (verification status:{" "}
          <span className="font-medium text-[var(--color-foreground)]">
            {profile?.is_verified ? "Verified" : "Unverified"}
          </span>
          ). Profile editing and local listing setup come next in Stage 2.
        </div>
      </div>
    </div>
  );
}
