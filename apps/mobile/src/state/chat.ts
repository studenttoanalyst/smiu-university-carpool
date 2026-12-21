import type {
  ChatMessage,
  ChatMessageBody,
  Conversation,
  TripSummary,
} from "@smiu/contract";
import {
  ApiError,
  errorMessage,
  type ApiClientContract,
} from "../api/client";
import { BaseStore } from "./store";

export interface ConversationItem {
  conversation: Conversation;
  trip: TripSummary | null;
  lastMessage: ChatMessage | null;
}

export interface PendingSend {
  clientMessageId: string;
  body: string;
}

export interface ChatState {
  conversations: ConversationItem[];
  conversationsLoading: boolean;
  conversationsError: string | null;
  activeConversationId: string | null;
  messages: ChatMessage[];
  messagesLoading: boolean;
  messagesError: string | null;
  sending: boolean;
  sendError: string | null;
  lastSeq: number;
  readOnly: boolean;
  pendingSend: PendingSend | null;
}

export type ChatClient = Pick<
  ApiClientContract,
  "listConversations" | "listMessages" | "sendMessage" | "getTrip"
>;

const INITIAL_STATE: ChatState = {
  conversations: [],
  conversationsLoading: false,
  conversationsError: null,
  activeConversationId: null,
  messages: [],
  messagesLoading: false,
  messagesError: null,
  sending: false,
  sendError: null,
  lastSeq: 0,
  readOnly: false,
  pendingSend: null,
};

/** Client-generated UUID used as the idempotency key for chat sends. */
export function createClientMessageId(): string {
  const cryptoRef = (
    globalThis as { crypto?: { randomUUID?: () => string } }
  ).crypto;
  if (cryptoRef?.randomUUID) {
    return cryptoRef.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function isReadOnlyError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.statusCode === 403 || error.code === "FORBIDDEN")
  );
}

function mergeMessages(
  existing: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);
  return Array.from(byId.values()).sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );
}

function highestSequence(messages: ChatMessage[]): number {
  return messages.reduce(
    (max, message) => Math.max(max, message.sequenceNumber),
    0,
  );
}

export class ChatStore extends BaseStore<ChatState> {
  constructor(private readonly client: ChatClient) {
    super(INITIAL_STATE);
  }

  async loadConversations(): Promise<void> {
    this.patchState({
      conversationsLoading: true,
      conversationsError: null,
    });
    try {
      const conversations = await this.client.listConversations();
      const enriched = await Promise.all(
        conversations.map(async (conversation) => {
          const trip = conversation.tripId
            ? await this.fetchTrip(conversation.tripId)
            : null;
          const lastMessage = await this.fetchLastMessage(conversation);
          return { conversation, trip, lastMessage };
        }),
      );
      enriched.sort((a, b) => {
        const aTime =
          a.lastMessage?.createdAt ??
          a.conversation.createdAt ??
          "";
        const bTime =
          b.lastMessage?.createdAt ??
          b.conversation.createdAt ??
          "";
        return bTime.localeCompare(aTime);
      });
      this.patchState({
        conversations: enriched,
        conversationsLoading: false,
      });
    } catch (error) {
      this.patchState({
        conversationsLoading: false,
        conversationsError: errorMessage(error),
      });
    }
  }

  findConversation(conversationId: string): ConversationItem | null {
    return (
      this.state.conversations.find(
        (item) => item.conversation.id === conversationId,
      ) ?? null
    );
  }

  async openConversation(conversationId: string): Promise<void> {
    const existing = this.findConversation(conversationId);
    this.setState({
      ...this.state,
      activeConversationId: conversationId,
      messages: [],
      lastSeq: 0,
      messagesError: null,
      sendError: null,
      sending: false,
      pendingSend: null,
      readOnly: existing?.conversation.readOnly === true,
    });
    if (!existing) {
      await this.ensureConversation(conversationId);
    }
    await this.loadMessages(0);
  }

  closeConversation(): void {
    this.patchState({
      activeConversationId: null,
      messages: [],
      lastSeq: 0,
      messagesError: null,
      sendError: null,
      sending: false,
      pendingSend: null,
      readOnly: false,
    });
  }

  async loadMessages(afterSeq: number): Promise<void> {
    const conversationId = this.state.activeConversationId;
    if (!conversationId) return;
    this.patchState({ messagesLoading: true, messagesError: null });
    try {
      const incoming = await this.client.listMessages(
        conversationId,
        afterSeq,
      );
      if (this.state.activeConversationId !== conversationId) return;
      const messages = mergeMessages(this.state.messages, incoming);
      this.patchState({
        messages,
        lastSeq: Math.max(this.state.lastSeq, highestSequence(messages)),
        messagesLoading: false,
      });
    } catch (error) {
      this.patchState({
        messagesLoading: false,
        messagesError: errorMessage(error),
      });
    }
  }

  /** Poll for messages after the last known sequence number. */
  async pollMessages(): Promise<void> {
    const conversationId = this.state.activeConversationId;
    if (
      !conversationId ||
      this.state.messagesLoading ||
      this.state.messages.length === 0
    ) {
      return;
    }
    try {
      const incoming = await this.client.listMessages(
        conversationId,
        this.state.lastSeq,
      );
      if (this.state.activeConversationId !== conversationId) return;
      if (incoming.length === 0) return;
      const messages = mergeMessages(this.state.messages, incoming);
      this.patchState({
        messages,
        lastSeq: Math.max(this.state.lastSeq, highestSequence(messages)),
      });
    } catch {
      // Polling failures stay silent; the next tick retries.
    }
  }

  async send(body: string): Promise<boolean> {
    const conversationId = this.state.activeConversationId;
    const trimmed = body.trim();
    if (!conversationId || trimmed.length === 0) return false;
    if (this.state.sending) return false;
    if (this.state.readOnly) {
      this.patchState({ sendError: "Chat is read-only." });
      return false;
    }

    const pending = this.state.pendingSend;
    const clientMessageId =
      pending && pending.body === trimmed
        ? pending.clientMessageId
        : createClientMessageId();
    const payload: ChatMessageBody = { clientMessageId, body: trimmed };

    this.patchState({
      sending: true,
      sendError: null,
      pendingSend: { clientMessageId, body: trimmed },
    });

    try {
      const message = await this.client.sendMessage(conversationId, payload);
      if (this.state.activeConversationId === conversationId) {
        const messages = mergeMessages(this.state.messages, [message]);
        this.patchState({
          messages,
          lastSeq: Math.max(
            this.state.lastSeq,
            message.sequenceNumber,
            highestSequence(messages),
          ),
          sending: false,
          sendError: null,
          pendingSend: null,
        });
      } else {
        this.patchState({
          sending: false,
          sendError: null,
          pendingSend: null,
        });
      }
      this.updateConversationLastMessage(conversationId, message);
      return true;
    } catch (error) {
      if (isReadOnlyError(error)) {
        this.patchState({
          sending: false,
          sendError: "This conversation is read-only.",
          readOnly: true,
          pendingSend: null,
        });
      } else {
        this.patchState({
          sending: false,
          sendError: errorMessage(error),
        });
      }
      return false;
    }
  }

  clearSendError(): void {
    if (this.state.sendError !== null) {
      this.patchState({ sendError: null });
    }
  }

  private updateConversationLastMessage(
    conversationId: string,
    message: ChatMessage,
  ): void {
    const conversations = this.state.conversations.map((item) => {
      if (item.conversation.id !== conversationId) return item;
      const previous = item.lastMessage;
      const lastMessage =
        previous && previous.sequenceNumber > message.sequenceNumber
          ? previous
          : message;
      return {
        ...item,
        lastMessage,
        conversation: {
          ...item.conversation,
          lastSequenceNumber: Math.max(
            item.conversation.lastSequenceNumber ?? 0,
            message.sequenceNumber,
          ),
        },
      };
    });
    this.patchState({ conversations });
  }

  private async ensureConversation(conversationId: string): Promise<void> {
    try {
      const conversations = await this.client.listConversations();
      const found = conversations.find((item) => item.id === conversationId);
      if (!found) return;
      const trip = found.tripId
        ? await this.fetchTrip(found.tripId)
        : null;
      const lastMessage = await this.fetchLastMessage(found);
      if (this.state.activeConversationId === conversationId) {
        this.patchState({
          readOnly: found.readOnly === true,
        });
      }
      const others = this.state.conversations.filter(
        (item) => item.conversation.id !== conversationId,
      );
      this.patchState({
        conversations: [
          { conversation: found, trip, lastMessage },
          ...others,
        ],
      });
    } catch {
      // The message list below will surface any API error.
    }
  }

  private async fetchTrip(tripId: string): Promise<TripSummary | null> {
    try {
      return await this.client.getTrip(tripId);
    } catch {
      return null;
    }
  }

  private async fetchLastMessage(
    conversation: Conversation,
  ): Promise<ChatMessage | null> {
    const lastSeq = conversation.lastSequenceNumber ?? 0;
    if (lastSeq <= 0) return null;
    try {
      const messages = await this.client.listMessages(
        conversation.id,
        Math.max(0, lastSeq - 1),
      );
      return messages.length > 0 ? (messages[messages.length - 1] ?? null) : null;
    } catch {
      return null;
    }
  }
}
