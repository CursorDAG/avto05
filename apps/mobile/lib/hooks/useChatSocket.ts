import { useEffect, useRef, useState } from "react";

import { getAccessToken } from "../auth";
import { useSession } from "../session";
import {
  connectChatSocket,
  disconnectChatSocket,
  type ChatSocketLike,
} from "../socket";

export interface ChatSocketHandlers {
  onMessageNew?: (payload: unknown) => void;
  onMessageRead?: (payload: unknown) => void;
  onConversationUpdated?: (payload: unknown) => void;
  onTyping?: (payload: { conversationId: string; userId: string; isTyping: boolean }) => void;
}

export interface UseChatSocketResult {
  connected: boolean;
  socket: ChatSocketLike | null;
  joinConversation: (id: string) => void;
  leaveConversation: (id: string) => void;
  emitTyping: (conversationId: string, isTyping: boolean) => void;
}

export function useChatSocket(handlers: ChatSocketHandlers = {}): UseChatSocketResult {
  const { isAuthenticated } = useSession();
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const [socket, setSocket] = useState<ChatSocketLike | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!isAuthenticated) {
      disconnectChatSocket();
      setSocket(null);
      setConnected(false);
      return;
    }

    (async () => {
      const token = await getAccessToken();
      if (cancelled || !token) return;
      const s = connectChatSocket(token);
      if (cancelled) return;
      setSocket(s);
      setConnected(s.connected);
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!socket) return;

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onMessageNew = (...args: unknown[]) =>
      handlersRef.current.onMessageNew?.(args[0]);
    const onMessageRead = (...args: unknown[]) =>
      handlersRef.current.onMessageRead?.(args[0]);
    const onConversationUpdated = (...args: unknown[]) =>
      handlersRef.current.onConversationUpdated?.(args[0]);
    const onTyping = (...args: unknown[]) => {
      const payload = args[0] as { conversationId: string; userId: string; isTyping: boolean };
      handlersRef.current.onTyping?.(payload);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("message:new", onMessageNew);
    socket.on("message:read", onMessageRead);
    socket.on("conversation:updated", onConversationUpdated);
    socket.on("typing", onTyping);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("message:new", onMessageNew);
      socket.off("message:read", onMessageRead);
      socket.off("conversation:updated", onConversationUpdated);
      socket.off("typing", onTyping);
    };
  }, [socket]);

  return {
    connected,
    socket,
    joinConversation: (id) => socket?.emit("conversation:join", { conversationId: id }),
    leaveConversation: (id) => socket?.emit("conversation:leave", { conversationId: id }),
    emitTyping: (conversationId, isTyping) =>
      socket?.emit("typing", { conversationId, isTyping }),
  };
}
