import { Pressable, StyleSheet, Text, View } from "react-native";
import type { IconName } from "../assets";
import { colors, spacing } from "../theme";
import { Icon } from "./Icon";

export type MobileTab = "home" | "rides" | "offer" | "chats" | "profile";

const TABS: ReadonlyArray<{ key: MobileTab; label: string; icon: IconName }> = [
  { key: "home", label: "Home", icon: "navHome" },
  { key: "rides", label: "Find", icon: "navSearch" },
  { key: "offer", label: "Post", icon: "navPostRide" },
  { key: "chats", label: "Chats", icon: "navChat" },
  { key: "profile", label: "Profile", icon: "navProfile" },
];

export function BottomTabs({
  active,
  onNavigate,
}: {
  active: MobileTab;
  onNavigate: (tab: MobileTab) => void;
}) {
  return (
    <View style={styles.bar}>
      {TABS.map((tab) => {
        const isActive = tab.key === active;
        const tint = isActive ? colors.primary : colors.textMuted;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="button"
            accessibilityLabel={tab.label}
            onPress={() => onNavigate(tab.key)}
            style={styles.tab}
          >
            <Icon name={tab.icon} size={24} color={tint} />
            <Text style={[styles.label, isActive && styles.activeText]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "500",
  },
  activeText: {
    color: colors.primary,
    fontWeight: "700",
  },
});
