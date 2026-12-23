import { useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { SeatRequestStatus } from "@smiu/contract";
import { illustrations } from "../assets";
import type { BookingItem, BookingsStore, BookingsTab } from "../state/bookings";
import { colors, radius, spacing } from "../theme";
import { Icon } from "../components/Icon";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import {
  BellButton,
  Card,
  DangerLinkButton,
  EmptyState,
  ErrorText,
  PrimaryButton,
  Screen,
  SecondaryButton,
  StatusPill,
} from "../components/Ui";
import {
  formatPkr,
  formatTime12h,
  formatTripDayLabel,
} from "../utils/format";

const TABS: ReadonlyArray<{ key: BookingsTab; label: string }> = [
  { key: "upcoming", label: "Upcoming" },
  { key: "pending", label: "Pending" },
  { key: "past", label: "Past" },
];

function statusLabel(status: SeatRequestStatus): string {
  switch (status) {
    case "pending":
      return "Pending";
    case "accepted":
      return "Accepted";
    case "rejected":
      return "Rejected";
    case "withdrawn":
      return "Withdrawn";
    case "removed":
      return "Removed";
    case "expired":
      return "Expired";
    case "cancelled":
      return "Cancelled";
  }
}

function FlowStep({
  label,
  done,
}: {
  label: string;
  done: boolean;
}) {
  return (
    <View style={styles.flowStep}>
      <View
        style={[
          styles.flowCircle,
          done ? styles.flowCircleDone : styles.flowCircleIdle,
        ]}
      >
        {done ? (
          <Icon name="check" size={11} color={colors.teal} />
        ) : null}
      </View>
      <Text
        style={[
          styles.flowStepText,
          done ? styles.flowStepTextDone : styles.flowStepTextIdle,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

function BookingFlow({ status }: { status: SeatRequestStatus }) {
  if (status === "accepted") {
    return (
      <View style={styles.flowBox}>
        <FlowStep label="Pending" done />
        <Text style={styles.flowArrow}>→</Text>
        <FlowStep label="Accepted" done />
        <Text style={styles.flowArrow}>→</Text>
        <View style={styles.chatPill}>
          <Text style={styles.chatPillText}>Chat opens</Text>
        </View>
      </View>
    );
  }
  if (status === "pending") {
    return (
      <View style={styles.flowBox}>
        <FlowStep label="Pending" done />
        <Text style={styles.flowArrow}>→</Text>
        <FlowStep label="Accepted" done={false} />
      </View>
    );
  }
  return (
    <View style={styles.flowBox}>
      <StatusPill
        label={`Request ${statusLabel(status).toLowerCase()}`}
        tone={status === "rejected" ? "red" : "neutral"}
      />
    </View>
  );
}

function BookingCard({
  item,
  busy,
  onTripDetail,
  onWithdraw,
  onOpenChat,
}: {
  item: BookingItem;
  busy: boolean;
  onTripDetail: () => void;
  onWithdraw: () => void;
  onOpenChat?: () => void;
}) {
  const { request, trip } = item;
  const stops = trip?.stops ?? [];
  const origin = stops[0];
  const destination = stops.length > 1 ? stops[stops.length - 1] : undefined;
  const status = request.status;
  const active = status === "pending" || status === "accepted";

  return (
    <Card style={styles.card}>
      <View style={styles.cardTopRow}>
        <Text style={styles.cardDay} numberOfLines={1}>
          {trip
            ? formatTripDayLabel(trip.daysOfWeek, trip.departureTime)
            : "Seat request"}
        </Text>
        <Text style={styles.cardPrice}>
          {trip ? formatPkr(trip.contributionPkr) : ""}
        </Text>
      </View>

      <Text style={styles.cardSubline} numberOfLines={1}>
        {trip
          ? `${trip.driverName || "SMIU driver"} · 1 seat`
          : `Trip ${request.tripId.slice(0, 8)}`}
      </Text>

      <View style={styles.stopsBlock}>
        <View style={styles.stopRow}>
          <Text style={styles.stopHollow}>○</Text>
          <Text style={styles.stopName} numberOfLines={1}>
            {origin?.name ?? "Origin not listed"}
          </Text>
        </View>
        <View style={styles.connector}>
          <View style={styles.connectorDashed} />
        </View>
        <View style={styles.stopRow}>
          <Text style={styles.stopFilled}>●</Text>
          <Text style={styles.stopName} numberOfLines={1}>
            {destination?.name ?? "Destination not listed"}
          </Text>
        </View>
      </View>

      {request.note ? (
        <Text style={styles.noteText} numberOfLines={2}>
          Note: {request.note}
        </Text>
      ) : null}

      <BookingFlow status={status} />

      <View style={styles.actionsRow}>
        {status === "accepted" ? (
          <>
            <SecondaryButton
              title="Trip Detail"
              onPress={onTripDetail}
              disabled={busy}
              style={styles.actionButton}
            />
            <PrimaryButton
              title="Open Chat"
              onPress={onOpenChat}
              disabled={busy}
              style={styles.actionButton}
            />
          </>
        ) : status === "pending" ? (
          <>
            <SecondaryButton
              title="Trip Detail"
              onPress={onTripDetail}
              disabled={busy}
              style={styles.actionButton}
            />
            <SecondaryButton
              title="Withdraw Request"
              onPress={onWithdraw}
              disabled={busy}
              style={styles.withdrawButton}
            />
          </>
        ) : (
          <SecondaryButton
            title="Trip Detail"
            onPress={onTripDetail}
            disabled={busy}
            style={styles.actionButton}
          />
        )}
      </View>

      {status === "accepted" ? (
        <View style={styles.withdrawLinkRow}>
          <DangerLinkButton
            title={busy ? "Withdrawing..." : "Withdraw request"}
            onPress={onWithdraw}
          />
        </View>
      ) : null}
    </Card>
  );
}

function IncomingRequestCard({
  item,
  busy,
  onAccept,
  onReject,
}: {
  item: BookingItem;
  busy: boolean;
  onAccept: () => void;
  onReject: () => void;
}) {
  const { request, trip } = item;
  const stops = trip?.stops ?? [];
  const origin = stops[0]?.name ?? "Origin";
  const destination =
    stops.length > 1 ? stops[stops.length - 1]?.name : undefined;
  const pending = request.status === "pending";

  return (
    <Card style={styles.card}>
      <View style={styles.cardTopRow}>
        <Text style={styles.cardDay} numberOfLines={1}>
          {trip
            ? formatTripDayLabel(trip.daysOfWeek, trip.departureTime)
            : "Incoming request"}
        </Text>
        {trip ? (
          <Text style={styles.cardPrice}>{formatPkr(trip.contributionPkr)}</Text>
        ) : null}
      </View>
      <Text style={styles.cardSubline} numberOfLines={1}>
        Rider request · {formatTime12h(trip?.departureTime)}
      </Text>
      <Text style={styles.incomingRoute} numberOfLines={2}>
        {destination ? `${origin} → ${destination}` : origin}
      </Text>
      {request.note ? (
        <Text style={styles.noteText} numberOfLines={3}>
          Note: {request.note}
        </Text>
      ) : null}
      <View style={styles.flowBox}>
        <StatusPill
          label={statusLabel(request.status)}
          tone={pending ? "amber" : request.status === "accepted" ? "teal" : "neutral"}
        />
      </View>
      {pending ? (
        <View style={styles.actionsRow}>
          <SecondaryButton
            title="Reject"
            onPress={onReject}
            disabled={busy}
            style={styles.actionButton}
          />
          <PrimaryButton
            title="Accept"
            onPress={onAccept}
            loading={busy}
            style={styles.actionButton}
          />
        </View>
      ) : null}
    </Card>
  );
}

export function MyBookingsScreen({
  bookingsStore,
  onNavigateTab,
  onOpenTrip,
  onOpenChat,
  onOpenNotifications,
}: {
  bookingsStore: BookingsStore;
  onNavigateTab: (tab: MobileTab) => void;
  onOpenTrip: (tripId: string) => void;
  onOpenChat?: () => void;
  onOpenNotifications?: () => void;
}) {
  const state = useStore(bookingsStore);

  useEffect(() => {
    void bookingsStore.load();
  }, [bookingsStore]);

  const visibleBookings = [...bookingsStore.visibleBookings()].sort((a, b) =>
    b.request.createdAt.localeCompare(a.request.createdAt),
  );

  const confirmWithdraw = (requestId: string) => {
    Alert.alert(
      "Withdraw request",
      "This seat request will be withdrawn. An accepted seat is released.",
      [
        { text: "Keep request", style: "cancel" },
        {
          text: "Withdraw",
          style: "destructive",
          onPress: () => {
            void bookingsStore.withdraw(requestId);
          },
        },
      ],
    );
  };

  const confirmReject = (requestId: string) => {
    Alert.alert(
      "Reject request",
      "This rider will not get a seat on this trip.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reject",
          style: "destructive",
          onPress: () => {
            void bookingsStore.rejectIncoming(requestId);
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
        <Text style={styles.title}>My Bookings</Text>
        <BellButton onPress={onOpenNotifications} />
      </View>

      <View style={styles.segmented}>
        {TABS.map((tab) => {
          const active = state.tab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => bookingsStore.setTab(tab.key)}
              style={[styles.segment, active && styles.segmentActive]}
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
      {state.notice ? (
        <Text style={styles.noticeText}>{state.notice}</Text>
      ) : null}

      {state.incoming.length > 0 ? (
        <View style={styles.incomingSection}>
          <Text style={styles.sectionTitle}>Incoming requests</Text>
          {state.incoming.map((item) => (
            <IncomingRequestCard
              key={item.request.id}
              item={item}
              busy={state.busyRequestId === item.request.id}
              onAccept={() => {
                void bookingsStore.acceptIncoming(item.request.id);
              }}
              onReject={() => confirmReject(item.request.id)}
            />
          ))}
        </View>
      ) : null}

      {state.loading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: spacing.xxl }}
        />
      ) : null}

      {!state.loading && visibleBookings.length === 0 ? (
        <EmptyState
          illustration={illustrations.noRequests}
          title={`No ${state.tab} bookings yet`}
          message={
            state.tab === "past"
              ? "Your past seat requests will appear here."
              : "Request a seat from a trip to see it here."
          }
        />
      ) : null}

      {visibleBookings.map((item) => (
        <BookingCard
          key={item.request.id}
          item={item}
          busy={state.busyRequestId === item.request.id}
          onTripDetail={() => onOpenTrip(item.request.tripId)}
          onWithdraw={() => confirmWithdraw(item.request.id)}
          onOpenChat={onOpenChat}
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
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.chipInactive,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 4,
    marginBottom: spacing.md,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.md,
    borderRadius: 14,
  },
  segmentActive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentText: {
    color: colors.textSoft,
    fontSize: 16,
    fontWeight: "500",
  },
  segmentTextActive: {
    color: colors.primary,
    fontWeight: "600",
  },
  noticeText: {
    color: colors.teal,
    fontSize: 14,
    fontWeight: "500",
    marginTop: spacing.sm,
  },
  incomingSection: {
    marginTop: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: spacing.xs,
  },
  card: {
    marginTop: spacing.md,
    padding: spacing.xl,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  cardDay: {
    flex: 1,
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  cardPrice: {
    color: colors.primary,
    fontSize: 19,
    fontWeight: "600",
  },
  cardSubline: {
    color: colors.textSoft,
    fontSize: 15,
    marginTop: 3,
  },
  stopsBlock: {
    marginTop: spacing.lg,
  },
  stopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  stopHollow: {
    color: colors.primary,
    fontSize: 18,
    width: 18,
    textAlign: "center",
  },
  stopFilled: {
    color: colors.teal,
    fontSize: 18,
    width: 18,
    textAlign: "center",
  },
  stopName: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
  },
  connector: {
    paddingLeft: 7,
    height: 18,
    justifyContent: "center",
  },
  connectorDashed: {
    height: 14,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    borderStyle: "dashed",
    width: 0,
  },
  noteText: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
    marginTop: spacing.md,
  },
  flowBox: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.tintBorder,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
  },
  flowStep: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  flowCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  flowCircleDone: {
    borderWidth: 1.5,
    borderColor: colors.teal,
  },
  flowCircleIdle: {
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  flowCheck: {
    fontSize: 10,
    fontWeight: "700",
  },
  flowCheckDone: {
    color: colors.teal,
  },
  flowCheckIdle: {
    color: colors.placeholder,
  },
  flowStepText: {
    fontSize: 14,
    fontWeight: "500",
  },
  flowStepTextDone: {
    color: colors.teal,
  },
  flowStepTextIdle: {
    color: colors.textSoft,
  },
  flowArrow: {
    color: colors.textSoft,
    fontSize: 15,
  },
  chatPill: {
    backgroundColor: colors.mint,
    borderRadius: radius.small,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  chatPillText: {
    color: colors.tealDark,
    fontSize: 14,
    fontWeight: "500",
  },
  actionsRow: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  actionButton: {
    flex: 1,
    minHeight: 52,
  },
  withdrawButton: {
    flex: 1,
    minHeight: 52,
    borderColor: colors.dangerBorder,
  },
  withdrawLinkRow: {
    alignItems: "center",
    marginTop: spacing.md,
  },
  incomingRoute: {
    color: colors.text,
    fontSize: 16,
    marginTop: spacing.sm,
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
