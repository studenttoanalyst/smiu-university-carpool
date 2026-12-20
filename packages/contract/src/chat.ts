import { z } from "zod";

export const ChatMessageBodySchema = z.object({
  clientMessageId: z.uuid(),
  body: z.string().min(1).max(1000),
});
export type ChatMessageBody = z.infer<typeof ChatMessageBodySchema>;

export const ChatMessageSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  senderId: z.uuid(),
  sequenceNumber: z.number().int(),
  clientMessageId: z.uuid(),
  body: z.string(),
  createdAt: z.iso.datetime(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ConversationSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid().optional(),
  driverId: z.uuid().optional(),
  riderId: z.uuid().optional(),
  readOnly: z.boolean().optional(),
  lastSequenceNumber: z.number().int().optional(),
  createdAt: z.iso.datetime().optional(),
});
export type Conversation = z.infer<typeof ConversationSchema>;

export const ChatMessagesQuerySchema = z.object({
  afterSeq: z.number().int().min(0).default(0),
});
export type ChatMessagesQuery = z.infer<typeof ChatMessagesQuerySchema>;
