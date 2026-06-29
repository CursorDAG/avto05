'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useChatSocket } from './useChatSocket';

import { ApiError } from '@/lib/api/client';
import {
  conversationsApi,
  type ChatMessageItem,
  type ConversationListItem,
} from '@/lib/api/conversations';

interface Props {
  conversationId: string;
}

function clientMessageId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const PII_REGEX = /(\+?\d[\d\s\-().]{6,}\d|\b[\w.+-]+@[\w.-]+\.\w{2,}\b|@[a-z0-9_]{4,})/i;

export function ChatView({ conversationId }: Props) {
  const [conv, setConv] = useState<ConversationListItem | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>('SPAM');
  const [reportComment, setReportComment] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const piiHint = useMemo(() => {
    if (messages.length > 0) return null;
    return PII_REGEX.test(draft) ? 'piiWarning' : null;
  }, [draft, messages.length]);

  const reload = useCallback(async () => {
    try {
      const [c, m] = await Promise.all([
        conversationsApi.getOne(conversationId),
        conversationsApi.listMessages(conversationId),
      ]);
      setConv(c);
      setMessages([...m.items].reverse());
      await conversationsApi.markRead(conversationId).catch(() => undefined);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError('Войдите, чтобы продолжить.');
        return;
      }
      if (err instanceof ApiError && err.status === 404) {
        setError('Диалог не найден.');
        return;
      }
      setError('Не удалось открыть диалог.');
    }
  }, [conversationId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const socket = useChatSocket({
    onMessageNew: (payload) => {
      const m = payload as ChatMessageItem;
      if (m.conversationId !== conversationId) return;
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      conversationsApi.markRead(conversationId).catch(() => undefined);
    },
    onMessageRead: (payload) => {
      const p = payload as { conversationId: string; readerId: string; readAt: string };
      if (p.conversationId !== conversationId) return;
      setMessages((prev) =>
        prev.map((m) => (m.readAt ? m : { ...m, readAt: p.readAt })),
      );
    },
  });

  useEffect(() => {
    if (!socket.connected) return;
    socket.joinConversation(conversationId);
    return () => {
      socket.leaveConversation(conversationId);
    };
  }, [socket, conversationId]);

  async function handleSend(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const created = await conversationsApi.send(conversationId, {
        body,
        clientMessageId: clientMessageId(),
      });
      setMessages((prev) =>
        prev.some((x) => x.id === created.id) ? prev : [...prev, created],
      );
      setDraft('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError(err.problem.title);
      } else if (err instanceof ApiError) {
        setError(err.problem.title);
      } else {
        setError('Не удалось отправить.');
      }
    } finally {
      setSending(false);
    }
  }

  async function submitReport(): Promise<void> {
    try {
      await conversationsApi.report(conversationId, {
        reason: reportReason,
        comment: reportComment.trim() || undefined,
      });
      setReportOpen(false);
      setReportComment('');
      setError('Жалоба отправлена. Спасибо.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError('Жалоба уже подана и рассматривается.');
      } else {
        setError('Не удалось отправить жалобу.');
      }
    }
  }

  if (error && !conv) {
    return <div className="container-content py-12 text-sm text-danger">{error}</div>;
  }
  if (!conv) {
    return <div className="container-content py-12 text-neutral-500">Загрузка…</div>;
  }

  return (
    <div className="container-content flex h-[calc(100vh-160px)] flex-col gap-3 py-6">
      <header className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-neutral-900">
            {conv.counterpartName}
          </div>
          <div className="truncate text-xs text-neutral-500">{conv.listingTitle}</div>
        </div>
        <button
          type="button"
          onClick={() => setReportOpen((v) => !v)}
          className="text-xs text-neutral-500 hover:text-danger"
        >
          Пожаловаться
        </button>
      </header>

      {reportOpen ? (
        <div className="rounded-lg border border-neutral-200 bg-white p-4 text-sm">
          <div className="font-medium text-neutral-900">Причина жалобы</div>
          <select
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="mt-2 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2"
          >
            <option value="SPAM">Спам</option>
            <option value="FRAUD">Мошенничество</option>
            <option value="INSULT">Оскорбления</option>
            <option value="PII_REQUEST">Запрос личных данных</option>
            <option value="OFFTOP">Не по теме</option>
            <option value="OTHER">Другое</option>
          </select>
          <textarea
            value={reportComment}
            onChange={(e) => setReportComment(e.target.value)}
            rows={3}
            placeholder="Комментарий (необязательно)"
            className="mt-2 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2"
          />
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={submitReport}
              className="rounded-md bg-brand-red-500 px-4 py-2 text-sm font-medium text-white"
            >
              Отправить
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="rounded-md border border-neutral-300 px-4 py-2 text-sm"
            >
              Отмена
            </button>
          </div>
        </div>
      ) : null}

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto rounded-lg border border-neutral-200 bg-white p-4"
      >
        {messages.length === 0 ? (
          <div className="text-sm text-neutral-500">Сообщений пока нет.</div>
        ) : (
          <ul className="flex flex-col gap-3">
            {messages.map((m) => {
              const mine = m.authorId !== conv.buyerId
                ? m.authorId === conv.sellerId
                  ? false
                  : true
                : true;
              const isMine = m.authorId === conv.buyerId
                ? mine && conv.buyerId !== conv.sellerId
                : false;
              const align = isMine ? 'items-end' : 'items-start';
              const bubble = isMine
                ? 'bg-brand-red-500 text-white'
                : 'bg-neutral-100 text-neutral-900';
              return (
                <li key={m.id} className={`flex flex-col ${align}`}>
                  <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${bubble}`}>
                    {m.body}
                    {m.flaggedPii ? (
                      <div className="mt-1 text-xs italic opacity-80">
                        Контактные данные. Используйте чат для безопасности.
                      </div>
                    ) : null}
                  </div>
                  <div className="mt-1 text-[10px] text-neutral-500">
                    {new Date(m.createdAt).toLocaleString('ru-RU')}
                    {m.readAt && isMine ? ' · прочитано' : ''}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="flex items-end gap-2 rounded-lg border border-neutral-200 bg-white p-2"
      >
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={2}
          maxLength={4000}
          placeholder="Сообщение"
          className="flex-1 resize-none rounded-md border border-neutral-200 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-red-500"
        />
        <button
          type="submit"
          disabled={sending || draft.trim().length === 0}
          className="rounded-md bg-brand-red-500 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {sending ? '…' : 'Отправить'}
        </button>
      </form>
      {piiHint ? (
        <div className="rounded-md bg-warning/10 px-3 py-2 text-xs text-warning">
          В первом сообщении лучше не указывать телефон и почту — для безопасности
          общайтесь через чат, площадка скрывает контакты до договорённости.
        </div>
      ) : null}
      {error ? <div className="text-xs text-danger">{error}</div> : null}
    </div>
  );
}
