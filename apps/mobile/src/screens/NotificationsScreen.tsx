import { useEffect, useState, useMemo } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  Pressable,
} from "react-native";
import type { NotificationItem } from "@smiu/contract";
import type { ApiClientContract } from "../api/client";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import {
  BellButton,
  Card,
  ErrorText,
  PrimaryButton,
  Screen,
  SecondaryButton,
} from "../components/Ui";
import { NotificationsStore } from "../state/notifications";

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F6F8FC",
  },
  list: {
    flex: 1,
    padding: 12,
    backgroundColor: "#F6F8FC",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  title: {
    color: "#111827",
    fontSize: 24,
    fontWeight: "700",
  },
  subtitle: {
    color: "#6B7280",
    fontSize: 14,
  },
  notificationCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
  },
  cardTime: {
    color: "#6B7280",
    fontSize: 12,
  },
  cardBody: {
    color: "#6B7280",
    fontSize: 14,
    marginTop: 4,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#3B82F6",
  },
  markReadButton: {
    backgroundColor: "#E5E7EB",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  markReadText: {
    color: "#3B82F6",
    fontSize: 12,
    fontWeight: "500",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 40,
    color: "#6B7280",
  },
});

export function NotificationsScreen({
  client,
}: {
  client: ApiClientContract;
}) {
  const store = useMemo(() => new NotificationsStore(client), [client]);
  const state = useStore(store);

  useEffect(() => {
    void store.load();
  }, [store]);

  const onMarkRead = (id: string) => {
    void store.markRead(id);
  };

  const onMarkAllRead = () => {
    void store.markAllRead();
  };

  return (
    <Screen
      footer={<BottomTabs active="myTrips" onNavigate={() => {}} />}
    >
      <View style={styles.list}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Notifications</Text>
            <Text style={styles.subtitle}>
              {state.unreadCount} unread updates
            </Text>
          </View>
          <Pressable onPress={onMarkAllRead}>
            <Text style={styles.markReadText}>Mark all read</Text>
          </Pressable>
        </View>

        {state.loading ? (
          <ActivityIndicator color="#3B82F6" style={{ marginTop: 20 }} />
        ) : null}

        {state.items.length === 0 ? (
          <Text style={styles.emptyState}>No notifications yet</Text>
        ) : (
          <>
            {state.items.map((item) => (
              <View key={item.id} style={styles.notificationCard}>
                <View style={styles.cardHeader}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                    {!item.read ? <View style={styles.unreadDot} /> : null}
                    <Text style={styles.cardTitle}>{item.title}</Text>
                  </View>
                  <Text style={styles.cardTime}>{item.createdAt}</Text>
                </View>
                {item.body ? (
                  <Text style={styles.cardBody}>{item.body}</Text>
                ) : null}
                <View style={{ marginTop: 8, flexDirection: "row", justifyContent: "flex-end" }}>
                  {!item.read ? (
                    <Pressable
                      style={styles.markReadButton}
                      onPress={() => onMarkRead(item.id)}
                    >
                      <Text style={styles.markReadText}>Mark read</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
          </>
        )}
      </View>
    </Screen>
  );
}
