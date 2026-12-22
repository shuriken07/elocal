import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { formatRelativeTime } from "@/lib/format";
import type { Conversation, Message, Profile } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Messages",
};

interface ConversationRow extends Conversation {
  traveller: Profile;
  local: Profile;
}

export default async function MessagesInboxPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 text-sm text-[var(--color-muted)]">
        Configure Supabase in <code>.env.local</code> to view your messages.
      </div>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/messages");
  }

  const { data, error } = await supabase
    .from("conversations")
    .select(
      "id, traveller_id, local_id, booking_id, last_message_at, created_at, traveller:profiles!conversations_traveller_id_fkey(*), local:profiles!conversations_local_id_fkey(*)"
    )
    .order("last_message_at", { ascending: false });

  const conversations = (data ?? []) as unknown as ConversationRow[];

  const lastMessages = new Map<string, Message>();
  const unreadCounts = new Map<string, number>();

  if (conversations.length > 0) {
    const convIds = conversations.map((c) => c.id);
    const { data: messageRows } = await supabase
      .from("messages")
      .select("id, conversation_id, sender_id, body, read_at, created_at")
      .in("conversation_id", convIds)
      .order("created_at", { ascending: false });

    for (const row of (messageRows ?? []) as Message[]) {
      if (!lastMessages.has(row.conversation_id)) {
        lastMessages.set(row.conversation_id, row);
      }
      if (row.sender_id !== user.id && !row.read_at) {
        unreadCounts.set(
          row.conversation_id,
          (unreadCounts.get(row.conversation_id) ?? 0) + 1
        );
      }
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-10 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Messages</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Private 1:1 chats protected by Row Level Security.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error.message}
        </div>
      )}

      {conversations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center space-y-2">
          <MessageCircle className="h-8 w-8 text-[var(--color-muted)] mx-auto" />
          <p className="font-semibold">No conversations yet</p>
          <p className="text-sm text-[var(--color-muted)]">
            Find a local in{" "}
            <Link href="/search" className="text-[var(--color-brand)] underline">
              search
            </Link>{" "}
            and click <strong>Chat with local</strong> to start messaging.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
          {conversations.map((conv) => {
            const other =
              conv.traveller_id === user.id ? conv.local : conv.traveller;
            const lastMsg = lastMessages.get(conv.id);
            const unread = unreadCounts.get(conv.id) ?? 0;

            return (
              <Link
                key={conv.id}
                href={`/messages/${conv.id}`}
                className="flex items-center gap-4 p-4 sm:p-5 hover:bg-[var(--color-surface-muted)]/60 transition-colors"
              >
                <Avatar
                  name={other.display_name}
                  src={other.avatar_url}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold truncate">
                        {other.display_name}
                      </span>
                      {other.is_verified && <VerifiedBadge />}
                    </div>
                    <span className="text-xs text-[var(--color-muted)] shrink-0">
                      {formatRelativeTime(conv.last_message_at)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p
                      className={`text-sm truncate ${
                        unread > 0
                          ? "font-semibold text-[var(--color-foreground)]"
                          : "text-[var(--color-muted)]"
                      }`}
                    >
                      {lastMsg
                        ? `${lastMsg.sender_id === user.id ? "You: " : ""}${lastMsg.body}`
                        : "No messages yet"}
                    </p>
                    {unread > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-brand)] px-1.5 text-[11px] font-semibold text-white shrink-0">
                        {unread}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
