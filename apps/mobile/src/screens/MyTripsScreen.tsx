import { useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { TripSummary } from "@smiu/contract";
import { illustrations } from "../assets";
import type { MyTripsStore, MyTripsTab } from "../state/trips";
import { colors, radius, spacing } from "../theme";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import {
  Card,
  EmptyState,
  ErrorText,
  PrimaryButton,
  Screen,
  SecondaryButton,
} from "../components/Ui";
import { formatPkr, formatTripDayLabel } from "../utils/format";

const TABS: ReadonlyArray<{ key: MyTripsTab; label: string }> = [
  { key: "active", label: "Active" },
  { key: "paused", label: "Paused" },
  { key: "completed", label: "Completed" },
];

function MyTripCard({
  trip,
  busy,
  onPause,
  onResume,
  onEdit,
  onCancel,
}: {
  trip: TripSummary;
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const stops = trip.stops ?? [];
  const origin = stops[0];
  const destination = stops.length > 1 ? stops[stops.length - 1] : undefined;
  const paused = trip.status === "paused";

  return (
    <Card style={styles.tripCard}>
      <View style={styles.tripTopRow}>
        <Text style={styles.tripDay} numberOfLines={1}>
          {formatTripDayLabel(trip.daysOfWeek, trip.departureTime)}
        </Text>
        <Text style={styles.tripPrice}>{formatPkr(trip.contributionPkr)}</Text>
      </View>

      <View style={styles.stopRow}>
        <Text style={styles.stopHollow}>○</Text>
        <Text style={styles.stopName} numberOfLines={1}>
          {origin?.name ?? "Origin not listed"}
        </Text>
      </View>
      <View style={styles.connector}>
        <View style={styles.connectorLine} />
      </View>
      <View style={styles.stopRow}>
        <Text style={styles.stopFilled}>●</Text>
        <Text style={styles.stopName} numberOfLines={1}>
          {destination?.name ?? "Destination not listed"}
        </Text>
      </View>

      <View style={styles.seatsBox}>
        <Text style={styles.seatsLabel}>Seats booked</Text>
        <Text style={styles.seatsValue}>
          {trip.seatsTaken} / {trip.seatsOffered} seats
        </Text>
      </View>

      <View style={styles.actionsRow}>
        <SecondaryButton
          title={paused ? "Resume" : "Pause"}
          onPress={paused ? onResume : onPause}
          disabled={busy}
          style={styles.actionButton}
        />
        <SecondaryButton
          title="Edit"
          onPress={onEdit}
          disabled={busy}
          style={styles.actionButton}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onCancel}
        disabled={busy}
        style={styles.cancelButton}
      >
        <Text style={styles.cancelText}>Cancel trip</Text>
      </Pressable>
    </Card>
  );
}

export function MyTripsScreen({
  myTripsStore,
  onPostTrip,
  onEditTrip,
  onOpenBookings,
  onNavigateTab,
}: {
  myTripsStore: MyTripsStore;
  onPostTrip: () => void;
  onEditTrip: (tripId: string) => void;
  onOpenBookings: () => void;
  onNavigateTab: (tab: MobileTab) => void;
}) {
  const state = useStore(myTripsStore);

  useEffect(() => {
    void myTripsStore.load();
  }, [myTripsStore]);

  const visibleTrips = myTripsStore.visibleTrips();

  const confirmCancel = (trip: TripSummary) => {
    Alert.alert(
      "Cancel trip",
      "This trip will be removed and live seat requests will be cancelled.",
      [
        { text: "Keep trip", style: "cancel" },
        {
          text: "Cancel trip",
          style: "destructive",
          onPress: () => {
            void myTripsStore.cancel(trip.id);
          },
        },
      ],
    );
  };

  return (
    <Screen
      footer={<BottomTabs active="profile" onNavigate={onNavigateTab} />}
      footerStyle={styles.tabsFooter}
    >
      <View style={styles.headerRow}>
        <Text style={styles.title}>My Trips</Text>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            onPress={onOpenBookings}
            style={styles.bookingsLink}
          >
            <Text style={styles.bookingsLinkText}>My Bookings</Text>
          </Pressable>
          <PrimaryButton
            title="+ Post Trip"
            onPress={onPostTrip}
            compact
            style={styles.postButton}
          />
        </View>
      </View>

      <View style={styles.segmented}>
        {TABS.map((tab) => {
          const active = state.tab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => myTripsStore.setTab(tab.key)}
              style={[
                styles.segment,
                active && styles.segmentActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  active && styles.segmentTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ErrorText message={state.error} />

      {state.loading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: spacing.xxl }}
        />
      ) : null}

      {!state.loading && visibleTrips.length === 0 ? (
        <EmptyState
          illustration={illustrations.noRides}
          title={`No ${state.tab} trips yet`}
          message="Post a recurring weekly trip to offer seats to SMIU students."
        />
      ) : null}

      {visibleTrips.map((trip) => (
        <MyTripCard
          key={trip.id}
          trip={trip}
          busy={state.busyTripId === trip.id}
          onPause={() => {
            void myTripsStore.pause(trip.id);
          }}
          onResume={() => {
            void myTripsStore.resume(trip.id);
          }}
          onEdit={() => onEditTrip(trip.id)}
          onCancel={() => confirmCancel(trip)}
        />
      ))}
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
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  bookingsLink: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  bookingsLinkText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "600",
  },
  postButton: {
    minHeight: 50,
    paddingHorizontal: spacing.lg,
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.chipInactive,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    padding: 4,
    marginBottom: spacing.md,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.md,
    borderRadius: radius.input,
  },
  segmentActive: {
    backgroundColor: colors.surface,
  },
  segmentText: {
    color: colors.textSoft,
    fontSize: 15,
    fontWeight: "500",
  },
  segmentTextActive: {
    color: colors.primary,
    fontWeight: "600",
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
  tripCard: {
    marginTop: spacing.md,
  },
  tripTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  tripDay: {
    flex: 1,
    color: colors.text,
    fontSize: 21,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  tripPrice: {
    color: colors.primary,
    fontSize: 17,
    fontWeight: "600",
    marginLeft: spacing.md,
  },
  stopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  stopHollow: {
    color: colors.primary,
    fontSize: 17,
    width: 18,
    textAlign: "center",
  },
  stopFilled: {
    color: colors.teal,
    fontSize: 17,
    width: 18,
    textAlign: "center",
  },
  stopName: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
  },
  connector: {
    paddingLeft: 7,
    height: 16,
    justifyContent: "center",
  },
  connectorLine: {
    width: 2,
    height: 12,
    backgroundColor: colors.border,
  },
  seatsBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.tintBorder,
    borderRadius: radius.small,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  seatsLabel: {
    color: colors.textSoft,
    fontSize: 14,
  },
  seatsValue: {
    color: colors.teal,
    fontSize: 15,
    fontWeight: "600",
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  actionButton: {
    flex: 1,
    minHeight: 50,
  },
  cancelButton: {
    alignItems: "center",
    paddingVertical: spacing.md,
    marginTop: spacing.xs,
  },
  cancelText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "500",
  },
});
