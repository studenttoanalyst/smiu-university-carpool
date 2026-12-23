import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { UserProfile } from "@smiu/contract";
import { illustrations } from "../assets";
import type { MyTripsStore } from "../state/trips";
import type { BookingsStore } from "../state/bookings";
import { colors, spacing } from "../theme";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import {
  Avatar,
  BellButton,
  Card,
  EmptyState,
  PrimaryButton,
  Screen,
  SecondaryButton,
  VerifiedBadge,
} from "../components/Ui";
import { formatTripDayLabel } from "../utils/format";

export function HomeScreen({
  user,
  myTripsStore,
  bookingsStore,
  onFindRide,
  onPostRide,
  onOpenNotifications,
  onOpenProfile,
  onNavigateTab,
}: {
  user: UserProfile | null;
  myTripsStore: MyTripsStore;
  bookingsStore: BookingsStore;
  onFindRide: () => void;
  onPostRide: () => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onNavigateTab: (tab: MobileTab) => void;
}) {
  const myTrips = useStore(myTripsStore);
  useEffect(() => {
    void myTripsStore.load();
    void bookingsStore.load();
  }, [myTripsStore, bookingsStore]);

  const nextTrip = myTrips.trips.find((t) => t.status === "active") ?? null;
  const displayName = user?.fullName?.trim() || "Student";
  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <Screen
      footer={<BottomTabs active="home" onNavigate={onNavigateTab} />}
      footerStyle={styles.tabsFooter}
      contentStyle={styles.content}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>{greeting}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {displayName}
          </Text>
        </View>
        <View style={styles.headerRight}>
          <BellButton onPress={onOpenNotifications} />
          <View style={styles.avatarWrap}>
            <Avatar name={displayName} size={44} />
          </View>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Your next ride</Text>

      {nextTrip ? (
        <Card style={styles.rideCard}>
          <View style={styles.driverRow}>
            <Avatar name={nextTrip.driverName || displayName} size={44} />
            <View style={styles.driverInfo}>
              <Text style={styles.driverName} numberOfLines={1}>
                {nextTrip.driverName || displayName}
              </Text>
              <Text style={styles.driverSub}>
                {nextTrip.driverVerified ? "Verified student" : "Student"}
              </Text>
            </View>
            {nextTrip.driverVerified ? <VerifiedBadge /> : null}
          </View>
          <Text style={styles.routeText} numberOfLines={1}>
            {(nextTrip.stops?.[0]?.name ?? "Selected stop")} →{" "}
            {nextTrip.stops && nextTrip.stops.length > 1
              ? nextTrip.stops[nextTrip.stops.length - 1]!.name
              : "SMIU campus"}
          </Text>
          <Text style={styles.metaText}>
            {formatTripDayLabel(nextTrip.daysOfWeek, nextTrip.departureTime)} ·{" "}
            {Math.max(0, nextTrip.seatsOffered - nextTrip.seatsTaken)} of{" "}
            {nextTrip.seatsOffered} seats left
          </Text>
        </Card>
      ) : (
        <Card style={styles.emptyCard}>
          <EmptyState
            illustration={illustrations.noRides}
            title="No upcoming ride yet"
            message="Find a weekly carpool or offer your seat to fellow SMIU students."
          />
        </Card>
      )}

      <View style={styles.actions}>
        <PrimaryButton title="Find a ride" onPress={onFindRide} />
        <SecondaryButton title="Post a weekly ride" onPress={onPostRide} />
      </View>

      {user?.verificationStatus !== "verified" ? (
        <SecondaryButton
          title="Verify student ID card"
          onPress={onOpenProfile}
          style={styles.verifyBtn}
        />
      ) : null}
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
  content: {
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  headerText: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  greeting: {
    color: colors.textSoft,
    fontSize: 13,
  },
  name: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  avatarWrap: {
    marginLeft: 2,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  rideCard: {
    gap: spacing.sm,
  },
  emptyCard: {
    paddingVertical: spacing.sm,
  },
  driverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  driverInfo: {
    flex: 1,
  },
  driverName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
  },
  driverSub: {
    color: colors.textSoft,
    fontSize: 13,
  },
  routeText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginTop: spacing.xs,
  },
  metaText: {
    color: colors.textSoft,
    fontSize: 13,
  },
  actions: {
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  verifyBtn: {
    marginTop: spacing.xs,
  },
});
