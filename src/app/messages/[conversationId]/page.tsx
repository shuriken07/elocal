import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Calendar } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { ChatThread } from "@/components/ChatThread";
import type { Conversation, Message, Profile } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chat",
};

interface ConversationDetailRow extends Conversation {
  traveller: Profile;
  local: Profile;
}

interface ConversationPageProps {
  params: Promise<{ conversationId: string }>;
}

export default async function ConversationPage({
  params,
}: ConversationPageProps) {
  const { conversationId } = await params;

  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 text-sm text-[var(--color-muted)]">
        Configure Supabase in <code>.env.local</code> to open chat threads.
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/messages/${conversationId}`);
  }

  // RLS ensures non-participants receive null (rendered as 404).
  const { data: convData } = await supabase
    .from("conversations")
    .select(
      "id, traveller_id, local_id, booking_id, last_message_at, created_at, traveller:profiles!conversations_traveller_id_fkey(*), local:profiles!conversations_local_id_fkey(*)"
    )
    .eq("id", conversationId)
    .maybeSingle();

  const conv = convData as unknown as ConversationDetailRow | null;
  if (!conv) {
    notFound();
  }

  const other = conv.traveller_id === user.id ? conv.local : conv.traveller;

  const { data: messageData } = await supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  const initialMessages = (messageData ?? []) as Message[];

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/messages"
            className="text-sm font-medium text-[var(--color-muted)] hover:text-[var(--color-foreground)] mr-1"
          >
            ←
          </Link>
          <Avatar name={other.display_name} src={other.avatar_url} size="md" />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href={`/locals/${other.id}`}
                className="font-semibold hover:text-[var(--color-brand)] transition-colors"
              >
                {other.display_name}
              </Link>
              {other.is_verified && <VerifiedBadge />}
            </div>
            <p className="text-xs text-[var(--color-muted)]">
              Direct conversation
            </p>
          </div>
        </div>

        {conv.booking_id && (
          <Link
            href={`/bookings/${conv.booking_id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-medium hover:border-[var(--color-brand)] transition-colors self-start"
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            View linked booking
          </Link>
        )}
      </div>

      <ChatThread
        conversationId={conv.id}
        currentUserId={user.id}
        otherDisplayName={other.display_name}
        initialMessages={initialMessages}
      />
    </div>
  );
}
