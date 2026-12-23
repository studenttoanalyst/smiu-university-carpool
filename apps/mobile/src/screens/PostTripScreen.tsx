import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Place, TripSummary } from "@smiu/contract";
import type { ApiClientContract } from "../api/client";
import { PlacesStore } from "../state/places";
import type { TripFormStore } from "../state/trips";
import { colors, radius, spacing } from "../theme";
import { Icon } from "../components/Icon";
import { useStore } from "../components/useStore";
import { PlacePickerModal } from "../components/PlacePickerModal";
import {
  AppTextInput,
  Card,
  ErrorText,
  FieldLabel,
  HelperText,
  PrimaryButton,
  RoundIconButton,
  Screen,
} from "../components/Ui";
import {
  dayShortName,
  formatPkr,
  formatTime12h,
  formatWeeklyDays,
} from "../utils/format";

const STEP_TITLES = [
  "Route stops",
  "Weekly schedule",
  "Time & seats",
  "Contribution",
  "Review & post",
] as const;

const STEP_SUBTITLES = [
  "Choose your starting point, optional along-the-way stop, and campus gate from 373 Karachi locations.",
  "Pick the days this trip runs every week.",
  "Set when you leave and how many riders you can take.",
  "Set the per-seat contribution and vehicle details.",
  "Check the details and add a note for riders.",
] as const;

type PickerTarget = "origin" | "along" | "destination";

export function PostTripScreen({
  client,
  formStore,
  editTripId,
  userVerified = false,
  onBack,
  onSaved,
}: {
  client: ApiClientContract;
  formStore: TripFormStore;
  editTripId?: string | null;
  userVerified?: boolean;
  onBack: () => void;
  onSaved: (trip: TripSummary) => void;
}) {
  const state = useStore(formStore);
  const placesStore = useMemo(() => new PlacesStore(client), [client]);
  const [step, setStep] = useState(0);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [pickedPlaces, setPickedPlaces] = useState<Record<string, Place>>({});
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setStep(0);
    setPickedPlaces({});
    setLocalError(null);
    if (editTripId) {
      void formStore.loadForEdit(editTripId);
    } else {
      formStore.resetForCreate();
    }
  }, [editTripId, formStore]);

  useEffect(() => {
    if (!userVerified && state.womenOnly) {
      formStore.setWomenOnly(false);
    }
  }, [userVerified, state.womenOnly, formStore]);

  const stopIds = state.stopPlaceIds;
  const originId = stopIds[0];
  const destinationId =
    stopIds.length >= 2 ? stopIds[stopIds.length - 1] : undefined;
  const alongId = stopIds.length >= 3 ? stopIds[1] : undefined;

  const placeName = (placeId: string | undefined): string | undefined => {
    if (!placeId) return undefined;
    const picked = pickedPlaces[placeId];
    if (picked) return picked.name;
    const savedStop = state.savedTrip?.stops?.find(
      (stop) => stop.id === placeId,
    );
    return savedStop?.name;
  };

  const originName = placeName(originId);
  const alongName = placeName(alongId);
  const destinationName = placeName(destinationId);

  const selectPlace = (place: Place) => {
    if (!pickerTarget) return;
    if (pickerTarget === "origin") formStore.setOriginPlace(place.id);
    else if (pickerTarget === "along") formStore.setAlongPlace(place.id);
    else formStore.setDestinationPlace(place.id);
    setPickedPlaces((current) => ({ ...current, [place.id]: place }));
    setLocalError(null);
  };

  const goBack = () => {
    setLocalError(null);
    if (step > 0) setStep(step - 1);
    else onBack();
  };

  const goNext = async () => {
    setLocalError(null);
    if (step === 0) {
      if (!originId || !destinationId) {
        setLocalError("Select both an origin and a destination.");
        return;
      }
    } else if (step === 1) {
      if (state.daysOfWeek.length === 0) {
        setLocalError("Select at least one day.");
        return;
      }
    } else if (step === 2) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(state.departureTime.trim())) {
        setLocalError("Enter departure time as HH:MM (for example 08:30).");
        return;
      }
      if (state.seatsOffered < 1 || state.seatsOffered > 6) {
        setLocalError("Seats offered must be between 1 and 6.");
        return;
      }
    } else if (step === 3) {
      if (!Number.isInteger(state.contributionPkr) || state.contributionPkr < 0) {
        setLocalError("Enter a whole PKR contribution of 0 or more.");
        return;
      }
      setStep(4);
      return;
    } else if (step === 4) {
      const saved = await formStore.submit();
      if (saved) onSaved(saved);
      return;
    }
    setStep(step + 1);
  };

  const title = state.mode === "edit" ? "Edit Trip" : "Post Trip";
  const submitLabel = state.mode === "edit" ? "Save Changes" : "Post Trip";
  const fieldErrors = state.fieldErrors.join("\n");

  return (
    <Screen
      footer={
        state.loading ? undefined : (
          <PrimaryButton
            title={step === 4 ? submitLabel : "Next"}
            onPress={() => {
              void goNext();
            }}
            loading={state.submitting}
          />
        )
      }
    >
      <View style={styles.topRow}>
        <RoundIconButton symbol="←" onPress={goBack} label="Back" />
        <Text style={styles.headerTitle}>{title}</Text>
        <Text style={styles.stepText}>Step {step + 1} of 5</Text>
      </View>

      <View style={styles.progressRow}>
        {[0, 1, 2, 3, 4].map((index) => (
          <View
            key={index}
            style={[
              styles.progressSegment,
              index <= step && styles.progressSegmentActive,
            ]}
          />
        ))}
      </View>

      <Text style={styles.title}>{STEP_TITLES[step]}</Text>
      <Text style={styles.subtitle}>{STEP_SUBTITLES[step]}</Text>

      {state.loading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: spacing.xxl }}
        />
      ) : null}

      {!state.loading && step === 0 ? (
        <Card>
          <FieldLabel>Origin</FieldLabel>
          <Pressable
            style={styles.placeField}
            onPress={() => setPickerTarget("origin")}
          >
            <Icon name="pickupPin" size={20} color={colors.primary} style={styles.placeIconImg} />
            <Text
              style={[
                styles.placeText,
                !originName && styles.placePlaceholder,
              ]}
              numberOfLines={1}
            >
              {originName ?? "Select origin"}
            </Text>
          </Pressable>

          <FieldLabel style={styles.fieldSpacing}>
            Along-the-way stop (optional)
          </FieldLabel>
          <View style={styles.placeField}>
            <Pressable
              style={styles.placeFieldInner}
              onPress={() => setPickerTarget("along")}
            >
              <Icon name="routePath" size={20} color={colors.text} style={styles.placeIconImg} />
              <Text
                style={[
                  styles.placeText,
                  !alongName && styles.placePlaceholder,
                ]}
                numberOfLines={1}
              >
                {alongName ?? "Add a stop"}
              </Text>
            </Pressable>
            {alongName ? (
              <Pressable
                onPress={() => {
                  formStore.setAlongPlace(null);
                }}
                accessibilityLabel="Clear along-the-way stop"
                style={styles.clearBtn}
              >
                <Icon name="close" size={18} color={colors.textSoft} />
              </Pressable>
            ) : null}
          </View>

          <FieldLabel style={styles.fieldSpacing}>Destination</FieldLabel>
          <Pressable
            style={styles.placeField}
            onPress={() => setPickerTarget("destination")}
          >
            <Icon name="campusArchPin" size={20} color={colors.teal} style={styles.placeIconImg} />
            <Text
              style={[
                styles.placeText,
                !destinationName && styles.placePlaceholder,
              ]}
              numberOfLines={1}
            >
              {destinationName ?? "Select destination"}
            </Text>
          </Pressable>
        </Card>
      ) : null}

      {!state.loading && step === 1 ? (
        <Card>
          <Text style={styles.cardLabel}>Days of the week</Text>
          <View style={styles.chipsWrap}>
            {[1, 2, 3, 4, 5, 6, 7].map((day) => {
              const active = state.daysOfWeek.includes(day);
              return (
                <Pressable
                  key={day}
                  onPress={() => formStore.toggleDay(day)}
                  style={[
                    styles.optionChip,
                    active && styles.optionChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.optionChipText,
                      active && styles.optionChipTextActive,
                    ]}
                  >
                    {dayShortName(day)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <HelperText style={{ marginTop: spacing.md }}>
            Selected: {formatWeeklyDays(state.daysOfWeek)}
          </HelperText>
        </Card>
      ) : null}

      {!state.loading && step === 2 ? (
        <Card>
          <FieldLabel>Departure time</FieldLabel>
          <AppTextInput
            value={state.departureTime}
            onChangeText={formStore.setDepartureTime}
            placeholder="08:00"
            maxLength={5}
            keyboardType="numbers-and-punctuation"
          />
          <HelperText style={{ marginTop: spacing.sm }}>
            24-hour time, for example 08:30.
          </HelperText>

          <Text style={[styles.cardLabel, styles.fieldSpacing]}>
            Seats offered
          </Text>
          <View style={styles.chipsWrap}>
            {[1, 2, 3, 4, 5, 6].map((seats) => {
              const active = state.seatsOffered === seats;
              return (
                <Pressable
                  key={seats}
                  onPress={() => formStore.setSeatsOffered(seats)}
                  style={[
                    styles.seatChip,
                    active && styles.optionChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.optionChipText,
                      active && styles.optionChipTextActive,
                    ]}
                  >
                    {seats}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      ) : null}

      {!state.loading && step === 3 ? (
        <Card>
          <FieldLabel>Contribution per seat (PKR)</FieldLabel>
          <AppTextInput
            value={String(state.contributionPkr)}
            onChangeText={(text) => {
              const digits = text.replace(/[^0-9]/g, "");
              formStore.setContributionPkr(
                digits.length > 0 ? Number(digits) : 0,
              );
            }}
            placeholder="180"
            keyboardType="number-pad"
          />

          <Text style={[styles.cardLabel, styles.fieldSpacing]}>
            Vehicle type
          </Text>
          <View style={styles.segmentRow}>
            {(
              [
                { value: "car", label: "Car" },
                { value: "bike", label: "Bike" },
              ] as const
            ).map((option) => {
              const active = state.vehicleType === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => formStore.setVehicleType(option.value)}
                  style={[
                    styles.segmentButton,
                    active && styles.segmentButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {userVerified ? (
            <>
              <Text style={[styles.cardLabel, styles.fieldSpacing]}>
                Women-only trip
              </Text>
              <Pressable
                style={styles.toggleRow}
                onPress={() => formStore.setWomenOnly(!state.womenOnly)}
              >
                <View
                  style={[
                    styles.checkbox,
                    state.womenOnly && styles.checkboxChecked,
                  ]}
                >
                  {state.womenOnly ? (
                    <Icon name="check" size={15} color={colors.white} />
                  ) : null}
                </View>
                <Text style={styles.toggleText}>
                  Only verified female students can see and book this trip.
                </Text>
              </Pressable>
            </>
          ) : null}
        </Card>
      ) : null}

      {!state.loading && step === 4 ? (
        <>
          <Card style={{ marginBottom: spacing.lg }}>
            <ReviewRow label="Origin" value={originName ?? "Not selected"} />
            {alongName ? (
              <ReviewRow label="Along the way" value={alongName} />
            ) : null}
            <ReviewRow
              label="Destination"
              value={destinationName ?? "Not selected"}
            />
            <ReviewRow
              label="Days"
              value={formatWeeklyDays(state.daysOfWeek)}
            />
            <ReviewRow
              label="Departure"
              value={formatTime12h(state.departureTime)}
              last
            />
          </Card>

          <Card style={{ marginBottom: spacing.lg }}>
            <ReviewRow label="Seats offered" value={String(state.seatsOffered)} />
            <ReviewRow
              label="Contribution"
              value={formatPkr(state.contributionPkr)}
            />
            <ReviewRow
              label="Vehicle"
              value={state.vehicleType === "car" ? "Car" : "Bike"}
              last={!userVerified}
            />
            {userVerified ? (
              <ReviewRow
                label="Women-only"
                value={state.womenOnly ? "Yes" : "No"}
                last
              />
            ) : null}
          </Card>

          <FieldLabel>Notes (optional)</FieldLabel>
          <AppTextInput
            value={state.notes}
            onChangeText={formStore.setNotes}
            placeholder="Anything riders should know about pickup?"
            multiline
            maxLength={500}
          />
          <HelperText style={{ marginTop: spacing.sm }}>
            {state.notes.length}/500 characters
          </HelperText>
        </>
      ) : null}

      <ErrorText
        message={
          localError ??
          state.error ??
          (fieldErrors.length > 0 ? fieldErrors : null)
        }
      />

      <PlacePickerModal
        visible={pickerTarget !== null}
        title={
          pickerTarget === "origin"
            ? "Choose origin"
            : pickerTarget === "along"
              ? "Choose along-the-way stop"
              : "Choose destination"
        }
        store={placesStore}
        onClose={() => setPickerTarget(null)}
        onSelect={selectPlace}
      />
    </Screen>
  );
}

function ReviewRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.reviewRow, last && styles.reviewRowLast]}>
      <Text style={styles.reviewLabel}>{label}</Text>
      <Text style={styles.reviewValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  headerTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
    marginLeft: spacing.md,
  },
  stepText: {
    color: colors.textSoft,
    fontSize: 15,
    fontWeight: "500",
  },
  progressRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: spacing.xl,
  },
  progressSegment: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  progressSegmentActive: {
    backgroundColor: colors.primary,
  },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -0.4,
    marginBottom: spacing.sm,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: spacing.xl,
  },
  fieldSpacing: {
    marginTop: spacing.lg,
  },
  cardLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "500",
    marginBottom: spacing.sm,
  },
  placeField: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    minHeight: 58,
    paddingHorizontal: spacing.lg,
  },
  placeFieldInner: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
  },
  placeIconImg: {
    marginRight: spacing.md,
  },
  clearBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  placeIconHollow: {
    color: colors.primary,
    fontSize: 20,
    marginRight: spacing.md,
  },
  placeIconAccent: {
    color: colors.text,
    fontSize: 20,
    marginRight: spacing.md,
  },
  placeIconTeal: {
    color: colors.teal,
    fontSize: 20,
    marginRight: spacing.md,
  },
  placeText: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
    fontWeight: "500",
  },
  placePlaceholder: {
    color: colors.placeholder,
    fontWeight: "400",
  },
  clearText: {
    color: colors.textSoft,
    fontSize: 16,
    paddingLeft: spacing.sm,
  },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  optionChip: {
    minWidth: 62,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  optionChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionChipText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "500",
  },
  optionChipTextActive: {
    color: colors.white,
    fontWeight: "600",
  },
  seatChip: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  segmentRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  segmentButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.tint,
    borderWidth: 1.5,
  },
  segmentText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "500",
  },
  segmentTextActive: {
    color: colors.primary,
    fontWeight: "600",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkboxMark: {
    color: colors.white,
    fontSize: 14,
    fontWeight: "700",
  },
  toggleText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  reviewRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  reviewRowLast: {
    marginBottom: 0,
  },
  reviewLabel: {
    color: colors.textSoft,
    fontSize: 15,
  },
  reviewValue: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: "500",
    textAlign: "right",
  },
});
