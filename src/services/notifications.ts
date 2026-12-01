import { apiRequest } from "@/services/api-client";

export type UserNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  href: string | null;
  senderLabel: string | null;
  readAt: string | null;
  createdAt: string;
};

export type UserNotificationFeed = {
  notifications: UserNotification[];
  unreadCount: number;
};

type ApiEnvelope<T> = { success: boolean; data: T; message?: string };

export async function getUserNotifications(): Promise<UserNotificationFeed> {
  const response = await apiRequest<ApiEnvelope<UserNotificationFeed>>("/user/notifications");
  if (!response?.success || !response.data || !Array.isArray(response.data.notifications)) {
    throw new Error(response?.message || "The notifications response was invalid.");
  }
  return {
    notifications: response.data.notifications,
    unreadCount: Math.max(0, Number(response.data.unreadCount) || 0),
  };
}

export async function markUserNotificationRead(id: string): Promise<void> {
  const response = await apiRequest<ApiEnvelope<{ updated: boolean }>>(
    `/user/notifications/${encodeURIComponent(id)}/read`,
    { method: "POST" },
  );
  if (!response?.success) throw new Error(response?.message || "Could not mark notification as read.");
}

export async function markAllUserNotificationsRead(): Promise<void> {
  const response = await apiRequest<ApiEnvelope<{ updatedCount: number }>>(
    "/user/notifications/read-all",
    { method: "POST" },
  );
  if (!response?.success) throw new Error(response?.message || "Could not mark notifications as read.");
}
