import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, ShieldX } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import {
  AdminVerificationTable,
  type AdminRequestRow,
} from "@/components/AdminVerificationTable";
import type { Profile, VerificationRequest } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin verification",
};

interface RawRequestRow extends VerificationRequest {
  applicant: Profile;
}

export default async function AdminVerificationPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 text-sm text-[var(--color-muted)]">
        Configure Supabase in <code>.env.local</code> to access admin
        verification.
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin/verification");
  }

  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <ShieldX className="h-12 w-12 text-red-600 mx-auto" />
        <h1 className="text-2xl font-bold">Admin access required</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Your account is not listed in <code>public.admin_users</code>. Only
          admins can review and approve local verification requests.
        </p>
        <Link
          href="/profile"
          className="inline-block rounded-full border border-[var(--color-border)] px-5 py-2 text-sm font-medium hover:border-[var(--color-brand)]"
        >
          Back to profile
        </Link>
      </div>
    );
  }

  const { data, error } = await supabase
    .from("verification_requests")
    .select(
      "id, user_id, note, proof_path, status, reviewed_by, review_note, created_at, reviewed_at, applicant:profiles!verification_requests_user_id_fkey(*)"
    )
    .order("created_at", { ascending: false });

  const rawRows = (data ?? []) as unknown as RawRequestRow[];

  const rows: AdminRequestRow[] = await Promise.all(
    rawRows.map(async (row) => {
      let signedProofUrl: string | null = null;
      if (row.proof_path) {
        const { data: signed } = await supabase.storage
          .from("verification-docs")
          .createSignedUrl(row.proof_path, 300);
        signedProofUrl = signed?.signedUrl ?? null;
      }
      return { ...row, signedProofUrl };
    })
  );

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 space-y-6">
      <div className="flex items-start gap-3">
        <ShieldCheck className="h-7 w-7 text-[var(--color-brand)] shrink-0 mt-0.5" />
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Admin verification queue
          </h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Approve or reject local verification requests. Approvals atomically
            grant the verified badge via a server-side admin RPC.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error.message}
        </div>
      )}

      <AdminVerificationTable requests={rows} />
    </div>
  );
}
