import { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { SeatRequest, TripSummary } from "@smiu/contract";
import {
  errorMessage,
  type ApiClientContract,
} from "../api/client";
import { colors, radius, spacing } from "../theme";
import { Icon } from "../components/Icon";
import {
  AppTextInput,
  Card,
  ErrorText,
  FieldLabel,
  HelperText,
  PrimaryButton,
  RoundIconButton,
} from "../components/Ui";
import {
  formatPkr,
  formatTime12h,
  seatsLeft,
} from "../utils/format";

const NOTE_MAX = 140;

function routeLabel(trip: TripSummary): string {
  const stops = trip.stops ?? [];
  const origin = stops[0]?.name ?? "Origin";
  const destination =
    stops.length > 1 ? stops[stops.length - 1]?.name : undefined;
  return destination ? `${origin} → ${destination}` : origin;
}

function buildNote(note: string, seats: number): string | undefined {
  const trimmed = note.trim();
  if (seats <= 1) return trimmed.length > 0 ? trimmed : undefined;
  const suffix = ` (Requesting ${seats} seats.)`;
  const room = Math.max(0, NOTE_MAX - suffix.length);
  const base = trimmed.slice(0, room).trim();
  return `${base}${suffix}`.trim();
}

export function RequestSeatScreen({
  visible,
  trip,
  client,
  onClose,
  onSubmitted,
}: {
  visible: boolean;
  trip: TripSummary | null;
  client: Pick<ApiClientContract, "createSeatRequest">;
  onClose: () => void;
  onSubmitted: (request: SeatRequest) => void;
}) {
  const [seats, setSeats] = useState(1);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxSeats = trip ? seatsLeft(trip) : 0;

  useEffect(() => {
    if (visible) {
      setSeats(1);
      setNote("");
      setSubmitting(false);
      setError(null);
    }
  }, [visible]);

  const decrement = () => setSeats((current) => Math.max(1, current - 1));
  const increment = () =>
    setSeats((current) => Math.min(Math.max(1, maxSeats), current + 1));

  const submit = async () => {
    if (!trip || submitting) return;
    if (maxSeats <= 0) {
      setError("No seats are available on this trip.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const requestNote = buildNote(note, seats);
      const request = await client.createSeatRequest({
        tripId: trip.id,
        ...(requestNote !== undefined ? { note: requestNote } : {}),
      });
      setSubmitting(false);
      onSubmitted(request);
    } catch (caught) {
      setSubmitting(false);
      setError(errorMessage(caught));
    }
  };

  const total = trip ? seats * trip.contributionPkr : 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close request seat"
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text style={styles.title}>Request Seat</Text>
              {trip ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {routeLabel(trip)} · {formatTime12h(trip.departureTime)}
                </Text>
              ) : null}
            </View>
            <RoundIconButton
              symbol="✕"
              onPress={onClose}
              size={48}
              label="Close"
            />
          </View>

          {trip ? (
            <>
              <Card style={styles.seatsCard}>
                <View style={styles.seatsTextBlock}>
                  <Text style={styles.seatsTitle}>Seats</Text>
                  <Text style={styles.perSeat}>
                    {formatPkr(trip.contributionPkr)} per seat
                  </Text>
                </View>
                <View style={styles.stepper}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Decrease seats"
                    onPress={decrement}
                    disabled={seats <= 1 || maxSeats <= 0}
                    style={[
                      styles.stepperButton,
                      (seats <= 1 || maxSeats <= 0) &&
                        styles.stepperButtonDisabled,
                    ]}
                  >
                    <Text style={styles.stepperSymbol}>−</Text>
                  </Pressable>
                  <Text style={styles.seatCount}>{seats}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Increase seats"
                    onPress={increment}
                    disabled={seats >= maxSeats || maxSeats <= 0}
                    style={[
                      styles.stepperButton,
                      (seats >= maxSeats || maxSeats <= 0) &&
                        styles.stepperButtonDisabled,
                    ]}
                  >
                    <Text style={styles.stepperSymbol}>+</Text>
                  </Pressable>
                </View>
              </Card>

              <Text style={styles.availability}>
                {maxSeats > 0
                  ? `Maximum ${maxSeats} seats available on this trip. Total: ${formatPkr(total)}.`
                  : "No seats are available on this trip."}
              </Text>

              <View style={styles.noteLabelRow}>
                <Icon name="note140" size={18} color={colors.textSoft} />
                <FieldLabel style={styles.noteLabel}>
                  Note to driver (optional)
                </FieldLabel>
              </View>
              <AppTextInput
                value={note}
                onChangeText={setNote}
                placeholder="e.g., Waiting near Johar Mor bus stop."
                multiline
                maxLength={NOTE_MAX}
                style={styles.noteInput}
              />
              <HelperText style={styles.noteCount}>
                {note.length} / {NOTE_MAX}
              </HelperText>

              <ErrorText message={error} />

              <PrimaryButton
                title="Submit Request"
                onPress={() => {
                  void submit();
                }}
                loading={submitting}
                disabled={maxSeats <= 0}
                style={styles.submitButton}
              />
            </>
          ) : (
            <Text style={styles.availability}>
              Trip details are not available.
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: colors.overlay,
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  handle: {
    alignSelf: "center",
    width: 64,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    marginBottom: spacing.xl,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  headerText: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 15,
    marginTop: spacing.xs,
  },
  seatsCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.tintBorder,
    borderRadius: radius.input,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  seatsTextBlock: {
    flex: 1,
    marginRight: spacing.md,
  },
  seatsTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "600",
  },
  perSeat: {
    color: colors.textSoft,
    fontSize: 15,
    marginTop: 3,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  stepperButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperButtonDisabled: {
    opacity: 0.45,
  },
  stepperSymbol: {
    color: colors.textSoft,
    fontSize: 24,
    fontWeight: "600",
    lineHeight: 26,
  },
  seatCount: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
    minWidth: 18,
    textAlign: "center",
  },
  availability: {
    color: colors.textSoft,
    fontSize: 14,
    marginTop: spacing.md,
    lineHeight: 20,
  },
  noteLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.xl,
  },
  noteLabel: {
    fontSize: 17,
    marginBottom: 0,
  },
  noteCount: {
    textAlign: "right",
    marginTop: spacing.xs,
  },
  noteInput: {
    minHeight: 86,
    marginTop: spacing.xs,
  },
  submitButton: {
    marginTop: spacing.xl,
  },
});
