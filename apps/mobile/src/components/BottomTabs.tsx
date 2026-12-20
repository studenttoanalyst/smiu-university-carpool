import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "../theme";

export type MobileTab = "rides" | "offer" | "myTrips" | "profile";

const TABS: ReadonlyArray<{ key: MobileTab; label: string; icon: string }> = [
  { key: "rides", label: "Rides", icon: "▣" },
  { key: "offer", label: "Offer", icon: "⊕" },
  { key: "myTrips", label: "My Trips", icon: "▤" },
  { key: "profile", label: "Profile", icon: "◉" },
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
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="button"
            onPress={() => onNavigate(tab.key)}
            style={styles.tab}
          >
            <Text
              style={[styles.icon, isActive && styles.activeText]}
            >
              {tab.icon}
            </Text>
            <Text
              style={[styles.label, isActive && styles.activeText]}
            >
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
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 2,
  },
  icon: {
    color: colors.textMuted,
    fontSize: 20,
    marginBottom: 2,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "500",
  },
  activeText: {
    color: colors.primary,
    fontWeight: "600",
  },
});
