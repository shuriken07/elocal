"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface StartChatButtonProps {
  otherUserId: string;
  bookingId?: string | null;
  label?: string;
  className?: string;
}

export function StartChatButton({
  otherUserId,
  bookingId = null,
  label = "Chat with local",
  className,
}: StartChatButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: conversationId, error: rpcError } = await supabase.rpc(
        "get_or_create_conversation",
        {
          p_other_user_id: otherUserId,
          p_booking_id: bookingId,
        }
      );

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      if (conversationId) {
        router.push(`/messages/${conversationId}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open chat.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={loading}
        onClick={handleClick}
        className={
          className ??
          "w-full inline-flex items-center justify-center gap-2 rounded-full border border-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-[var(--color-brand)] hover:bg-[var(--color-brand-soft)] transition-colors disabled:opacity-50"
        }
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        {loading ? "Opening chat…" : label}
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
