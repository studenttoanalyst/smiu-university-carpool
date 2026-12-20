import { z } from "zod";

export const NotificationItemSchema = z.object({
  id: z.uuid(),
  type: z.string(),
  title: z.string(),
  body: z.string().optional(),
  read: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const NotificationListResponseSchema = z.object({
  unreadCount: z.number().int(),
  items: z.array(NotificationItemSchema),
});
export type NotificationListResponse = z.infer<
  typeof NotificationListResponseSchema
>;
