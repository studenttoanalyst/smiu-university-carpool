import { useEffect, useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ApiClientContract } from "../api/client";
import type { IconName } from "../assets";
import { colors, radius, spacing } from "../theme";
import { Icon } from "../components/Icon";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import { Card, ErrorText, Screen } from "../components/Ui";
import { NotificationsStore } from "../state/notifications";

export function NotificationsScreen({
  client,
  onNavigateTab,
}: {
  client: ApiClientContract;
  onNavigateTab?: (tab: MobileTab) => void;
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

  const iconFor = (
    title: string,
  ): { bg: string; icon: IconName; tint: string } => {
    const lower = title.toLowerCase();
    if (lower.includes("accepted") || lower.includes("verification")) {
      return { bg: colors.mint, icon: "check", tint: colors.tealDark };
    }
    if (lower.includes("paused")) {
      return { bg: colors.pendingBg, icon: "warning", tint: colors.pendingText };
    }
    if (lower.includes("trip")) {
      return { bg: colors.tint, icon: "vehicleCar", tint: colors.primary };
    }
    return { bg: colors.tint, icon: "bell", tint: colors.primary };
  };

  return (
    <Screen
      footer={
        onNavigateTab ? (
          <BottomTabs active="home" onNavigate={onNavigateTab} />
        ) : undefined
      }
      footerStyle={styles.tabsFooter}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.subtitle}>
            {state.unreadCount} unread updates
          </Text>
        </View>
        <Pressable onPress={onMarkAllRead}>
          <Text style={styles.markAllText}>Mark all read</Text>
        </Pressable>
      </View>

      <ErrorText message={state.error} />

      {state.loading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: spacing.xxl }}
        />
      ) : null}

      {!state.loading && state.items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No notifications yet</Text>
          <Text style={styles.emptyText}>
            Updates about your trips and requests will appear here.
          </Text>
        </View>
      ) : null}

      <Card style={styles.listCard}>
        {state.items.map((item, index) => {
          const icon = iconFor(item.title);
          return (
            <View key={item.id}>
              <View style={styles.itemRow}>
                <View
                  style={[styles.iconCircle, { backgroundColor: icon.bg }]}
                >
                  <Icon name={icon.icon} size={18} color={icon.tint} />
                </View>
                <View style={styles.itemContent}>
                  <View style={styles.itemHeader}>
                    <Text style={styles.itemTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <View style={styles.timeRow}>
                      <Text style={styles.itemTime}>{item.createdAt}</Text>
                      {!item.read ? <View style={styles.unreadDot} /> : null}
                    </View>
                  </View>
                  {item.body ? (
                    <Text style={styles.itemBody}>{item.body}</Text>
                  ) : null}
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
              {index < state.items.length - 1 ? (
                <View style={styles.divider} />
              ) : null}
            </View>
          );
        })}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabsFooter: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    borderTopWidth: 0,
    backgroundColor: colors.surface,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 15,
    marginTop: 4,
  },
  markAllText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "600",
    marginTop: 6,
  },
  listCard: {
    padding: 0,
    overflow: "hidden",
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  iconGlyph: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  itemContent: {
    flex: 1,
  },
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  itemTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    flex: 1,
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  itemTime: {
    color: colors.textSoft,
    fontSize: 12,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  itemBody: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  markReadButton: {
    marginTop: spacing.sm,
    alignSelf: "flex-end",
  },
  markReadText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: 72,
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "600",
  },
  emptyText: {
    color: colors.textSoft,
    fontSize: 14,
    marginTop: spacing.xs,
    textAlign: "center",
  },
});