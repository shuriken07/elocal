import Link from "next/link";
import { Compass, ShieldCheck } from "lucide-react";
import { siteConfig } from "@/config/site";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { SignOutButton } from "./SignOutButton";

export async function Navbar() {
  let userEmail: string | null = null;
  let isAdmin = false;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        userEmail = user.email ?? null;
        const { data: adminFlag } = await supabase.rpc("is_admin");
        isAdmin = Boolean(adminFlag);
      }
    } catch {
      userEmail = null;
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-bold text-lg tracking-tight text-[var(--color-brand)]"
        >
          <Compass className="h-5 w-5" aria-hidden="true" />
          <span>{siteConfig.name}</span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--color-muted)]">
          {siteConfig.nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="hover:text-[var(--color-foreground)] transition-colors"
            >
              {item.label}
            </Link>
          ))}
          {isAdmin && (
            <Link
              href="/admin/verification"
              className="inline-flex items-center gap-1 text-[var(--color-brand)] hover:text-[var(--color-brand-hover)] transition-colors"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-3 text-sm">
          {userEmail ? (
            <>
              <Link
                href="/profile"
                className="font-medium text-[var(--color-foreground)] hover:text-[var(--color-brand)] transition-colors"
              >
                Profile
              </Link>
              <SignOutButton />
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="font-medium text-[var(--color-muted)] hover:text-[var(--color-foreground)] transition-colors"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="rounded-full bg-[var(--color-brand)] px-4 py-2 font-medium text-white hover:bg-[var(--color-brand-hover)] transition-colors"
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
