import { siteConfig } from "@/config/site";

export function Footer() {
  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] mt-auto">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-[var(--color-muted)]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[var(--color-foreground)]">
            {siteConfig.name}
          </span>
          <span>·</span>
          <span>{siteConfig.tagline}</span>
        </div>
        <p>
          © {new Date().getFullYear()} {siteConfig.name}
        </p>
      </div>
    </footer>
  );
}
