import type { BookingStatus } from "@/lib/types/database";

export const BOOKING_STATUS_META: Record<
  BookingStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: "Pending",
    badgeClass: "bg-amber-100 text-amber-900",
  },
  confirmed: {
    label: "Confirmed",
    badgeClass: "bg-emerald-100 text-emerald-900",
  },
  declined: {
    label: "Declined",
    badgeClass: "bg-red-100 text-red-800",
  },
  cancelled: {
    label: "Cancelled",
    badgeClass: "bg-stone-200 text-stone-700",
  },
  completed: {
    label: "Completed",
    badgeClass: "bg-[var(--color-brand-soft)] text-[var(--color-brand)]",
  },
};

export interface BookingAction {
  nextStatus: BookingStatus;
  label: string;
  variant: "primary" | "secondary" | "danger";
}

export function getAllowedBookingActions(
  status: BookingStatus,
  role: "traveller" | "local"
): BookingAction[] {
  if (role === "traveller") {
    if (status === "pending" || status === "confirmed") {
      return [
        {
          nextStatus: "cancelled",
          label: "Cancel booking",
          variant: "danger",
        },
      ];
    }
    return [];
  }

  if (status === "pending") {
    return [
      { nextStatus: "confirmed", label: "Accept booking", variant: "primary" },
      { nextStatus: "declined", label: "Decline", variant: "danger" },
    ];
  }

  if (status === "confirmed") {
    return [
      {
        nextStatus: "completed",
        label: "Mark completed",
        variant: "primary",
      },
      { nextStatus: "cancelled", label: "Cancel", variant: "danger" },
    ];
  }

  return [];
}
