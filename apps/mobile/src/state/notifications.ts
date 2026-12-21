import type { NotificationItem } from "@smiu/contract";
import {
  errorMessage,
  type ApiClientContract,
} from "../api/client";
import { BaseStore } from "./store";

export interface NotificationsState {
  items: NotificationItem[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  busyId: string | null;
}

export type NotificationsClient = Pick<
  ApiClientContract,
  "listNotifications" | "markNotificationRead"
>;

const INITIAL_STATE: NotificationsState = {
  items: [],
  unreadCount: 0,
  loading: false,
  error: null,
  busyId: null,
};

export class NotificationsStore extends BaseStore<NotificationsState> {
  constructor(private readonly client: NotificationsClient) {
    super(INITIAL_STATE);
  }

  async load(): Promise<void> {
    this.patchState({ loading: true, error: null });
    try {
      const response = await this.client.listNotifications();
      this.patchState({
        items: response.items,
        unreadCount: response.unreadCount,
        loading: false,
      });
    } catch (error) {
      this.patchState({
        loading: false,
        error: errorMessage(error),
      });
    }
  }

  async markRead(notificationId: string): Promise<void> {
    this.patchState({ busyId: notificationId, error: null });
    try {
      await this.client.markNotificationRead(notificationId);
      this.patchState({
        items: this.state.items.map((item) =>
          item.id === notificationId ? { ...item, read: true } : item,
        ),
        unreadCount: Math.max(0, this.state.unreadCount - 1),
        busyId: null,
      });
    } catch (error) {
      this.patchState({
        busyId: null,
        error: errorMessage(error),
      });
    }
  }

  async markAllRead(): Promise<void> {
    const unread = this.state.items.filter((item) => !item.read);
    if (unread.length === 0) return;
    try {
      await Promise.all(
        unread.map((item) => this.client.markNotificationRead(item.id)),
      );
      this.patchState({
        items: this.state.items.map((item) => ({ ...item, read: true })),
        unreadCount: 0,
      });
    } catch (error) {
      this.patchState({ error: errorMessage(error) });
    }
  }
}
