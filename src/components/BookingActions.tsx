"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getAllowedBookingActions } from "@/lib/booking";
import type { BookingStatus } from "@/lib/types/database";

interface BookingActionsProps {
  bookingId: string;
  status: BookingStatus;
  role: "traveller" | "local";
}

export function BookingActions({
  bookingId,
  status,
  role,
}: BookingActionsProps) {
  const router = useRouter();
  const [busyStatus, setBusyStatus] = useState<BookingStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const actions = getAllowedBookingActions(status, role);
  if (actions.length === 0) {
    return null;
  }

  async function updateStatus(nextStatus: BookingStatus) {
    setError(null);
    setBusyStatus(nextStatus);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("bookings")
        .update({ status: nextStatus })
        .eq("id", bookingId);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update booking."
      );
    } finally {
      setBusyStatus(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2.5">
        {actions.map((action) => {
          const style =
            action.variant === "primary"
              ? "bg-[var(--color-brand)] text-white hover:bg-[var(--color-brand-hover)]"
              : action.variant === "danger"
                ? "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                : "border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-brand)]";

          return (
            <button
              key={action.nextStatus}
              type="button"
              disabled={busyStatus !== null}
              onClick={() => updateStatus(action.nextStatus)}
              className={`rounded-full px-5 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${style}`}
            >
              {busyStatus === action.nextStatus ? "Updating…" : action.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}
    </div>
  );
}
