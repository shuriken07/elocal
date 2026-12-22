"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CheckCheck, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/format";
import type { Message } from "@/lib/types/database";

interface ChatThreadProps {
  conversationId: string;
  currentUserId: string;
  otherDisplayName: string;
  initialMessages: Message[];
}

export function ChatThread({
  conversationId,
  currentUserId,
  otherDisplayName,
  initialMessages,
}: ChatThreadProps) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Mark existing unread incoming messages as read on mount.
  useEffect(() => {
    const unreadIds = initialMessages
      .filter((m) => m.sender_id !== currentUserId && !m.read_at)
      .map((m) => m.id);

    if (unreadIds.length === 0) return;

    const supabase = createClient();
    const now = new Date().toISOString();
    supabase
      .from("messages")
      .update({ read_at: now })
      .in("id", unreadIds)
      .then(({ error: updateError }) => {
        if (!updateError) {
          setMessages((prev) =>
            prev.map((m) =>
              unreadIds.includes(m.id) ? { ...m, read_at: now } : m
            )
          );
        }
      });
  }, [conversationId, currentUserId, initialMessages]);

  // Subscribe to realtime INSERT and UPDATE (read receipts) for this conversation.
  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`chat:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as Message;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );

          if (incoming.sender_id !== currentUserId && !incoming.read_at) {
            const readAt = new Date().toISOString();
            supabase
              .from("messages")
              .update({ read_at: readAt })
              .eq("id", incoming.id)
              .then(({ error: readErr }) => {
                if (!readErr) {
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === incoming.id ? { ...m, read_at: readAt } : m
                    )
                  );
                }
              });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const updated = payload.new as Message;
          setMessages((prev) =>
            prev.map((m) => (m.id === updated.id ? updated : m))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, currentUserId]);

  async function handleSend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;

    setError(null);
    setSending(true);
    try {
      const supabase = createClient();
      const { data, error: insertError } = await supabase
        .from("messages")
        .insert({
          conversation_id: conversationId,
          sender_id: currentUserId,
          body: text,
        })
        .select("*")
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      const created = data as Message;
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden h-[62vh] min-h-[420px]">
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 bg-[var(--color-background)]/50">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-[var(--color-muted)] text-center px-4">
            Say hello to {otherDisplayName} and start planning your time
            together.
          </div>
        ) : (
          messages.map((msg) => {
            const mine = msg.sender_id === currentUserId;
            return (
              <div
                key={msg.id}
                className={`flex ${mine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    mine
                      ? "bg-[var(--color-brand)] text-white rounded-br-sm"
                      : "bg-[var(--color-surface)] text-[var(--color-foreground)] border border-[var(--color-border)] rounded-bl-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                  <div
                    className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                      mine ? "text-white/75" : "text-[var(--color-muted)]"
                    }`}
                  >
                    <span>{formatDateTime(msg.created_at)}</span>
                    {mine &&
                      (msg.read_at ? (
                        <CheckCheck className="h-3 w-3" aria-label="Read" />
                      ) : (
                        <Check className="h-3 w-3" aria-label="Sent" />
                      ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleSend}
        className="border-t border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:p-4 space-y-2"
      >
        {error && (
          <p role="alert" className="text-xs text-red-700 px-1">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            rows={1}
            maxLength={2000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={`Message ${otherDisplayName}…`}
            className="flex-1 resize-none rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2.5 text-sm outline-none focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand)]/20"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label="Send message"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-brand)] text-white hover:bg-[var(--color-brand-hover)] transition-colors disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
