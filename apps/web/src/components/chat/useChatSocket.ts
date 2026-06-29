'use client';

import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

import { getAccessTokenForSocket } from '@/lib/api/conversations';
import { publicEnv } from '@/lib/env';

export interface ChatSocketEvents {
  onMessageNew?: (payload: unknown) => void;
  onMessageRead?: (payload: unknown) => void;
  onConversationUpdated?: (payload: unknown) => void;
  onTyping?: (payload: { conversationId: string; userId: string; isTyping: boolean }) => void;
}

export interface ChatSocket {
  joinConversation: (id: string) => void;
  leaveConversation: (id: string) => void;
  emitTyping: (conversationId: string, isTyping: boolean) => void;
  connected: boolean;
}

export function useChatSocket(handlers: ChatSocketEvents): ChatSocket {
  const socketRef = useRef<Socket | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let socket: Socket | null = null;
    (async () => {
      try {
        const token = await getAccessTokenForSocket();
        if (cancelled) return;
        socket = io(publicEnv.NEXT_PUBLIC_WS_URL, {
          path: '/ws',
          transports: ['websocket'],
          auth: { token },
          withCredentials: true,
        });
        socketRef.current = socket;

        socket.on('connect', () => setConnected(true));
        socket.on('disconnect', () => setConnected(false));
        socket.on('message:new', (p: unknown) => handlersRef.current.onMessageNew?.(p));
        socket.on('message:read', (p: unknown) => handlersRef.current.onMessageRead?.(p));
        socket.on('conversation:updated', (p: unknown) =>
          handlersRef.current.onConversationUpdated?.(p),
        );
        socket.on(
          'typing',
          (p: { conversationId: string; userId: string; isTyping: boolean }) =>
            handlersRef.current.onTyping?.(p),
        );
      } catch {
        // ignore — пользователь не аутентифицирован
      }
    })();
    return () => {
      cancelled = true;
      if (socket) {
        socket.close();
        socketRef.current = null;
      }
    };
  }, []);

  return {
    connected,
    joinConversation: (id) => socketRef.current?.emit('conversation:join', { conversationId: id }),
    leaveConversation: (id) =>
      socketRef.current?.emit('conversation:leave', { conversationId: id }),
    emitTyping: (id, isTyping) =>
      socketRef.current?.emit('typing', { conversationId: id, isTyping }),
  };
}
