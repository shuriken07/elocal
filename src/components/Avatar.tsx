import { siteConfig } from "@/config/site";

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-base",
  xl: "h-20 w-20 text-xl",
};

export function Avatar({ name, src, size = "md" }: AvatarProps) {
  const cls = SIZE_CLASSES[size];
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || siteConfig.name[0].toUpperCase();

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        className={`${cls} rounded-full object-cover ring-1 ring-[var(--color-border)] shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${cls} rounded-full bg-[var(--color-brand-soft)] text-[var(--color-brand)] font-semibold flex items-center justify-center ring-1 ring-[var(--color-border)] shrink-0`}
    >
      {letters}
    </div>
  );
}
