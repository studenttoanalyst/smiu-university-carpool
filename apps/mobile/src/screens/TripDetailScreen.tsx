import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import type { TripSearchStore } from "../state/trips";
import { colors, radius, spacing } from "../theme";
import { Icon } from "../components/Icon";
import { useStore } from "../components/useStore";
import {
  Avatar,
  Card,
  ErrorText,
  HelperText,
  PrimaryButton,
  RoundIconButton,
  Screen,
  VerifiedBadge,
} from "../components/Ui";
import {
  formatPkr,
  formatTime12h,
  formatTodayDate,
  seatsLeft,
} from "../utils/format";

export function TripDetailScreen({
  searchStore,
  tripId,
  onBack,
  onRequestSeat,
}: {
  searchStore: TripSearchStore;
  tripId: string;
  onBack: () => void;
  onRequestSeat?: (tripId: string) => void;
}) {
  const state = useStore(searchStore);
  const trip = state.detailTrip;

  useEffect(() => {
    void searchStore.openTrip(tripId);
    return () => {
      searchStore.clearDetail();
    };
  }, [searchStore, tripId]);

  const stops = trip?.stops ?? [];
  const seatsOpen = trip ? seatsLeft(trip) : 0;

  return (
    <Screen
      footer={
        trip ? (
          <View style={styles.footerRow}>
            <View style={styles.priceBlock}>
              <Text style={styles.footerPrice}>
                {formatPkr(trip.contributionPkr)}
              </Text>
              <Text style={styles.perSeat}>per seat</Text>
            </View>
            <PrimaryButton
              title="Request Seat"
              onPress={() => onRequestSeat?.(trip.id)}
              style={styles.requestButton}
            />
          </View>
        ) : undefined
      }
      footerStyle={styles.footerBar}
    >
      <View style={styles.headerRow}>
        <RoundIconButton symbol="←" onPress={onBack} label="Back" />
        <Text style={styles.headerTitle}>Trip Detail</Text>
      </View>

      {state.detailLoading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: spacing.xxl }}
        />
      ) : null}

      <ErrorText message={state.detailError} />

      {!state.detailLoading && !trip && !state.detailError ? (
        <HelperText>Trip details are not available.</HelperText>
      ) : null}

      {trip ? (
        <>
          {trip.womenOnly ? (
            <View style={styles.eligibilityBanner}>
              <Icon name="safetyShield" size={18} color={colors.teal} />
              <Text style={styles.bannerText}>
                Women-only trip · Eligible via verified female profile
              </Text>
            </View>
          ) : null}

          <Card style={styles.cardSpacing}>
            <View style={styles.driverRow}>
              <Avatar name={trip.driverName || "Driver"} />
              <View style={styles.driverInfo}>
                <View style={styles.driverNameRow}>
                  <Text style={styles.driverName} numberOfLines={1}>
                    {trip.driverName || "SMIU driver"}
                  </Text>
                  {trip.driverVerified ? <VerifiedBadge /> : null}
                </View>
                <Text style={styles.driverSubtitle} numberOfLines={1}>
                  {trip.womenOnly
                    ? "Women-only student trip"
                    : "Student driver"}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.metaRow}>
              <View style={styles.metaLabelRow}>
                <Icon name="vehicleCar" size={18} color={colors.textSoft} />
                <Text style={styles.metaLabel}>Vehicle</Text>
              </View>
              <Text style={styles.metaValue}>
                {trip.vehicleType === "car" ? "Car" : "Bike"}
              </Text>
            </View>
          </Card>

          <Card style={styles.cardSpacing}>
            <View style={styles.scheduleHeader}>
              <Text style={styles.scheduleDate}>{formatTodayDate()}</Text>
              <Text style={styles.scheduleTime}>
                {formatTime12h(trip.departureTime)}
              </Text>
            </View>

            <View style={styles.stopsList}>
              {stops.map((stop, index) => {
                const isLast = index === stops.length - 1;
                const isFirst = index === 0;
                return (
                  <View key={stop.id}>
                    <View style={styles.stopRow}>
                      <Text
                        style={
                          isLast ? styles.stopFilled : styles.stopHollow
                        }
                      >
                        {isLast ? "●" : "○"}
                      </Text>
                      <Text style={styles.stopName} numberOfLines={1}>
                        {stop.name}
                      </Text>
                      {isFirst ? (
                        <Text style={styles.stopTime}>
                          {formatTime12h(trip.departureTime)}
                        </Text>
                      ) : null}
                    </View>
                    {!isLast ? (
                      <View style={styles.stopConnector}>
                        <View style={styles.stopConnectorLine} />
                      </View>
                    ) : null}
                  </View>
                );
              })}
              {stops.length === 0 ? (
                <Text style={styles.stopName}>Route stops are not listed.</Text>
              ) : null}
            </View>

            <View style={styles.walkInfo}>
              <Icon name="pickupPin" size={18} color={colors.primary} />
              <Text style={styles.walkText}>
                Pickup and drop-off are within a 500 m walking radius of each
                listed stop.
              </Text>
            </View>
          </Card>

          <Card style={styles.seatCard}>
            <View style={styles.metaLabelRow}>
              <Icon name="seatsCount" size={18} color={colors.text} />
              <Text style={styles.seatLabel}>Seat availability</Text>
            </View>
            <Text style={styles.seatValue}>
              {seatsOpen} of {trip.seatsOffered} seats open
            </Text>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footerBar: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.lg,
  },
  priceBlock: {
    minWidth: 90,
  },
  footerPrice: {
    color: colors.text,
    fontSize: 23,
    fontWeight: "700",
  },
  perSeat: {
    color: colors.textSoft,
    fontSize: 14,
    marginTop: 2,
  },
  requestButton: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.xl,
    gap: spacing.lg,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "700",
  },
  eligibilityBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.tintBorder,
    borderRadius: radius.card,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  bannerIcon: {
    color: colors.teal,
    fontSize: 18,
    fontWeight: "700",
  },
  bannerText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 15,
    lineHeight: 21,
  },
  cardSpacing: {
    marginBottom: spacing.lg,
  },
  driverRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  driverInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  driverNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  driverName: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
    flexShrink: 1,
  },
  driverSubtitle: {
    color: colors.textSoft,
    fontSize: 14,
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.lg,
  },
  metaLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metaLabel: {
    color: colors.textSoft,
    fontSize: 15,
  },
  metaValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  scheduleHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  scheduleDate: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  scheduleTime: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "600",
  },
  stopsList: {
    marginBottom: spacing.md,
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
  stopTime: {
    color: colors.textSoft,
    fontSize: 14,
  },
  stopConnector: {
    paddingLeft: 7,
    height: 18,
    justifyContent: "center",
  },
  stopConnectorLine: {
    width: 2,
    height: 14,
    backgroundColor: colors.border,
  },
  walkInfo: {
    flexDirection: "row",
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.tintBorder,
    borderRadius: radius.small,
    padding: spacing.md,
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  walkIcon: {
    color: colors.primary,
    fontSize: 16,
    marginTop: 1,
  },
  walkText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  seatCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  seatLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "500",
  },
  seatValue: {
    color: colors.teal,
    fontSize: 16,
    fontWeight: "600",
  },
});
