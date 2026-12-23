import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Place, TripSummary } from "@smiu/contract";
import type { ApiClientContract } from "../api/client";
import { illustrations } from "../assets";
import { PlacesStore } from "../state/places";
import type { TripSearchStore } from "../state/trips";
import { colors, radius, spacing } from "../theme";
import { Icon } from "../components/Icon";
import { Wordmark } from "../components/Wordmark";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import { PlacePickerModal } from "../components/PlacePickerModal";
import {
  BellButton,
  Card,
  EmptyState,
  ErrorText,
  PillChip,
  Screen,
  VerifiedBadge,
} from "../components/Ui";
import {
  formatPkr,
  formatTime12h,
  formatTodayDate,
  seatsLeft,
} from "../utils/format";

type PickerTarget = "from" | "to";

function TripCard({
  trip,
  onPress,
}: {
  trip: TripSummary;
  onPress: () => void;
}) {
  const stops = trip.stops ?? [];
  const origin = stops[0];
  const destination = stops.length > 1 ? stops[stops.length - 1] : undefined;
  const left = seatsLeft(trip);

  return (
    <Pressable onPress={onPress} style={styles.tripCard}>
      <View style={styles.tripTopRow}>
        <Text style={styles.tripTime}>
          {formatTime12h(trip.departureTime)}
        </Text>
        <Text style={styles.tripPrice}>{formatPkr(trip.contributionPkr)}</Text>
      </View>

      <View style={styles.stopRow}>
        <Text style={styles.stopHollow}>○</Text>
        <Text style={styles.stopName} numberOfLines={1}>
          {origin?.name ?? "Origin not listed"}
        </Text>
        {trip.pickupDistanceKm !== undefined ? (
          <Text style={styles.stopDistance}>
            {trip.pickupDistanceKm.toFixed(1)} km away
          </Text>
        ) : null}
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

      <View style={styles.tripDivider} />

      <View style={styles.tripBottomRow}>
        <View style={styles.driverInline}>
          <Text style={styles.driverName} numberOfLines={1}>
            {trip.driverName || "SMIU driver"}
          </Text>
          {trip.driverVerified ? <VerifiedBadge /> : null}
        </View>
        <Text style={styles.seatsLeftText}>
          {left} {left === 1 ? "seat" : "seats"} left
        </Text>
      </View>
      {trip.womenOnly ? (
        <Text style={styles.womenOnlyTag}>Women-only trip</Text>
      ) : null}
    </Pressable>
  );
}

export function TripsScreen({
  client,
  searchStore,
  userVerified = false,
  onOpenTrip,
  onNavigateTab,
  onOpenNotifications,
}: {
  client: ApiClientContract;
  searchStore: TripSearchStore;
  userVerified?: boolean;
  onOpenTrip: (tripId: string) => void;
  onNavigateTab: (tab: MobileTab) => void;
  onOpenNotifications?: () => void;
}) {
  const state = useStore(searchStore);
  const placesStore = useMemo(() => new PlacesStore(client), [client]);
  const [fromPlace, setFromPlace] = useState<Place | null>(null);
  const [toPlace, setToPlace] = useState<Place | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);

  useEffect(() => {
    if (!userVerified && searchStore.getState().filters.womenOnly === true) {
      searchStore.setFilters({ womenOnly: undefined });
      void searchStore.search({ womenOnly: undefined });
      return;
    }
    void searchStore.search();
  }, [searchStore, userVerified]);

  const filters = state.filters;
  const items = state.response?.items ?? [];

  const applyPlace = (target: PickerTarget, place: Place) => {
    if (target === "from") {
      setFromPlace(place);
      searchStore.setFilters({ fromPlaceId: place.id });
      void searchStore.search({ fromPlaceId: place.id });
    } else {
      setToPlace(place);
      searchStore.setFilters({ toPlaceId: place.id });
      void searchStore.search({ toPlaceId: place.id });
    }
  };

  const swapPlaces = () => {
    const nextFrom = toPlace;
    const nextTo = fromPlace;
    setFromPlace(nextFrom);
    setToPlace(nextTo);
    searchStore.setFilters({
      fromPlaceId: nextFrom?.id,
      toPlaceId: nextTo?.id,
    });
    void searchStore.search({
      fromPlaceId: nextFrom?.id,
      toPlaceId: nextTo?.id,
    });
  };

  const toggleVerified = () => {
    const next = filters.verifiedOnly === true ? undefined : true;
    searchStore.setFilters({ verifiedOnly: next });
    void searchStore.search({ verifiedOnly: next });
  };

  const toggleWomenOnly = () => {
    const next = filters.womenOnly === true ? undefined : true;
    searchStore.setFilters({ womenOnly: next });
    void searchStore.search({ womenOnly: next });
  };

  const toggleVehicle = (vehicle: "car" | "bike") => {
    const next = filters.vehicleType === vehicle ? undefined : vehicle;
    searchStore.setFilters({ vehicleType: next });
    void searchStore.search({ vehicleType: next });
  };

  return (
    <Screen
      footer={<BottomTabs active="rides" onNavigate={onNavigateTab} />}
      footerStyle={styles.tabsFooter}
      contentStyle={styles.content}
    >
      <View style={styles.headerRow}>
        <Wordmark variant="enLight" width={150} />
        <BellButton onPress={onOpenNotifications} />
      </View>

      <Card style={styles.routeCard}>
        <View style={styles.routeRow}>
          <View style={styles.routeField}>
            <Text style={styles.routeLabel}>From</Text>
            <Pressable onPress={() => setPickerTarget("from")}>
              <Text
                style={[
                  styles.routeValue,
                  !fromPlace && styles.routePlaceholder,
                ]}
                numberOfLines={1}
              >
                {fromPlace?.name ?? "Select origin"}
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={swapPlaces}
            style={styles.swapButton}
            accessibilityLabel="Swap origin and destination"
          >
            <Icon name="swapDirection" size={22} color={colors.textSoft} />
          </Pressable>

          <View style={styles.routeField}>
            <Text style={styles.routeLabel}>To</Text>
            <Pressable onPress={() => setPickerTarget("to")}>
              <Text
                style={[
                  styles.routeValue,
                  !toPlace && styles.routePlaceholder,
                ]}
                numberOfLines={1}
              >
                {toPlace?.name ?? "Select destination"}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.routeDivider} />

        <View style={styles.dateRow}>
          <View style={styles.dateLeft}>
            <Icon name="calendarRecurring" size={18} color={colors.primary} />
            <Text style={styles.dateText}>{formatTodayDate()}</Text>
          </View>
          <Text style={styles.ridesCount}>
            {state.response?.total ?? 0} rides
          </Text>
        </View>
      </Card>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        <PillChip
          label="Verified"
          active={filters.verifiedOnly === true}
          onPress={toggleVerified}
        />
        {userVerified ? (
          <PillChip
            label="Women-only"
            active={filters.womenOnly === true}
            onPress={toggleWomenOnly}
          />
        ) : null}
        <PillChip
          label="Car"
          active={filters.vehicleType === "car"}
          onPress={() => toggleVehicle("car")}
        />
        <PillChip
          label="Bike"
          active={filters.vehicleType === "bike"}
          onPress={() => toggleVehicle("bike")}
        />
      </ScrollView>

      <ErrorText message={state.error} />

      {!state.loading &&
      state.response &&
      state.response.radiusKm > 1.5 &&
      items.length > 0 ? (
        <View style={styles.radiusNoticeBox}>
          <Text style={styles.radiusNoticeText}>
            No exact rides within 1.5 km — showing matches within{" "}
            {state.response.radiusKm} km.
          </Text>
        </View>
      ) : null}

      {state.loading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: spacing.xxl }}
        />
      ) : null}

      {!state.loading && state.response && items.length === 0 ? (
        <EmptyState
          illustration={illustrations.noRides}
          title="No rides found within 3 km"
          message="Try another place or clear a filter to see more weekly trips."
        />
      ) : null}

      {items.map((trip) => (
        <TripCard
          key={trip.id}
          trip={trip}
          onPress={() => onOpenTrip(trip.id)}
        />
      ))}

      <PlacePickerModal
        visible={pickerTarget !== null}
        title={pickerTarget === "from" ? "Choose origin" : "Choose destination"}
        store={placesStore}
        onClose={() => setPickerTarget(null)}
        onSelect={(place) => {
          if (pickerTarget) applyPlace(pickerTarget, place);
        }}
      />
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
    paddingTop: spacing.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  logoMini: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  logoMiniText: {
    color: colors.teal,
    fontSize: 22,
    fontWeight: "700",
  },
  brandTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
  },
  routeCard: {
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  routeRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  routeField: {
    flex: 1,
  },
  routeLabel: {
    color: colors.textSoft,
    fontSize: 14,
    marginBottom: 4,
  },
  routeValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  routePlaceholder: {
    color: colors.placeholder,
    fontWeight: "500",
  },
  swapButton: {
    width: 36,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: spacing.xs,
  },
  swapText: {
    color: colors.textSoft,
    fontSize: 22,
  },
  routeDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  calendarIcon: {
    color: colors.primary,
    fontSize: 17,
  },
  dateText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "500",
  },
  ridesCount: {
    color: colors.textSoft,
    fontSize: 14,
  },
  chipsRow: {
    paddingVertical: spacing.xs,
    paddingRight: spacing.lg,
    marginBottom: spacing.sm,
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
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    marginTop: spacing.md,
  },
  tripTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  tripTime: {
    color: colors.text,
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  tripPrice: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: "600",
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
  stopDistance: {
    color: colors.textSoft,
    fontSize: 13,
  },
  connector: {
    paddingLeft: 8,
    height: 14,
    justifyContent: "center",
  },
  connectorLine: {
    width: 2,
    height: 12,
    backgroundColor: colors.border,
  },
  tripDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  tripBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  driverInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flex: 1,
  },
  driverName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
    flexShrink: 1,
  },
  seatsLeftText: {
    color: colors.textSoft,
    fontSize: 14,
    fontWeight: "500",
  },
  womenOnlyTag: {
    color: colors.teal,
    fontSize: 13,
    fontWeight: "600",
    marginTop: spacing.sm,
  },
  radiusNoticeBox: {
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.tintBorder,
    borderRadius: radius.small,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  radiusNoticeText: {
    color: colors.accentText,
    fontSize: 13,
    fontWeight: "600",
  },
});
