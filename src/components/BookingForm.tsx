"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatMoney } from "@/lib/format";

interface BookingFormProps {
  travellerId: string;
  localId: string;
  hourlyRateCents: number;
  currency: string;
  isActive: boolean;
}

function defaultStartLocal(): string {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:00`;
}

function defaultEndLocal(): string {
  const date = new Date(Date.now() + 26 * 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:00`;
}

export function BookingForm({
  travellerId,
  localId,
  hourlyRateCents,
  currency,
  isActive,
}: BookingFormProps) {
  const router = useRouter();
  const [startAt, setStartAt] = useState(defaultStartLocal);
  const [endAt, setEndAt] = useState(defaultEndLocal);
  const [partySize, setPartySize] = useState(1);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimate = useMemo(() => {
    const startMs = new Date(startAt).getTime();
    const endMs = new Date(endAt).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      return null;
    }
    const hours = (endMs - startMs) / 3600000;
    return {
      hours,
      cents: Math.round(hours * hourlyRateCents),
    };
  }, [startAt, endAt, hourlyRateCents]);

  if (!isActive) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        This local is not currently accepting new booking requests.
      </div>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const startDate = new Date(startAt);
    const endDate = new Date(endAt);
    if (
      !Number.isFinite(startDate.getTime()) ||
      !Number.isFinite(endDate.getTime())
    ) {
      setError("Pick valid start and end times.");
      return;
    }
    if (endDate <= startDate) {
      setError("End time must be after start time.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      // DB trigger computes authoritative total_price_cents & currency and forces status='pending'.
      const { data, error: insertError } = await supabase
        .from("bookings")
        .insert({
          traveller_id: travellerId,
          local_id: localId,
          start_at: startDate.toISOString(),
          end_at: endDate.toISOString(),
          party_size: partySize,
          notes: notes.trim() || null,
        })
        .select("id")
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      router.push(`/bookings/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create booking."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-[var(--color-border)]">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)] inline-flex items-center gap-1.5">
        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
        Request a booking
      </p>

      <div>
        <label htmlFor="booking-start" className="block text-xs font-medium mb-1">
          Start
        </label>
        <input
          id="booking-start"
          type="datetime-local"
          required
          value={startAt}
          onChange={(e) => setStartAt(e.target.value)}
          className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
        />
      </div>

      <div>
        <label htmlFor="booking-end" className="block text-xs font-medium mb-1">
          End
        </label>
        <input
          id="booking-end"
          type="datetime-local"
          required
          value={endAt}
          onChange={(e) => setEndAt(e.target.value)}
          className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
        />
      </div>

      <div>
        <label htmlFor="booking-party" className="block text-xs font-medium mb-1">
          Travellers
        </label>
        <input
          id="booking-party"
          type="number"
          min={1}
          max={20}
          required
          value={partySize}
          onChange={(e) => setPartySize(Number(e.target.value) || 1)}
          className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
        />
      </div>

      <div>
        <label htmlFor="booking-notes" className="block text-xs font-medium mb-1">
          Notes (optional)
        </label>
        <textarea
          id="booking-notes"
          rows={2}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="What would you like to see or eat?"
          className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm outline-none focus:border-[var(--color-brand)]"
        />
      </div>

      {estimate && (
        <div className="flex items-center justify-between rounded-xl bg-[var(--color-surface-muted)] px-3 py-2 text-sm">
          <span className="text-[var(--color-muted)]">
            Est. ({estimate.hours.toFixed(1)}h)
          </span>
          <span className="font-semibold">
            {formatMoney(estimate.cents, currency)}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700"
        >
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brand-hover)] transition-colors disabled:opacity-50"
      >
        {loading ? "Sending request…" : "Send booking request"}
      </button>
      <p className="text-[11px] text-[var(--color-muted)] text-center">
        Final total is verified by the server from the local&apos;s hourly rate.
      </p>
    </form>
  );
}
