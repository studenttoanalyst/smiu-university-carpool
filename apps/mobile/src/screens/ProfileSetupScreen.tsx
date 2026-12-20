import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Gender, ProfileUpdateBody, UserProfile } from "@smiu/contract";
import type { AuthStore } from "../state/auth";
import { colors, radius, spacing } from "../theme";
import { useStore } from "../components/useStore";
import {
  AppTextInput,
  Card,
  ErrorText,
  FieldLabel,
  HelperText,
  PrimaryButton,
  RoundIconButton,
  Screen,
  SelectField,
} from "../components/Ui";

const DEPARTMENTS = [
  "BS Computer Science",
  "Software Engineering",
  "BS Business Administration",
  "BS Media Studies",
  "BS Mathematics",
  "BS English",
  "BBA",
  "Other",
];

const SEMESTERS = [
  "1st Semester",
  "2nd Semester",
  "3rd Semester",
  "4th Semester",
  "5th Semester",
  "6th Semester",
  "7th Semester",
  "8th Semester",
];

export function ProfileSetupScreen({
  auth,
  mode,
  onBack,
  onContinue,
}: {
  auth: AuthStore;
  mode: "setup" | "edit";
  onBack: () => void;
  onContinue: (user: UserProfile) => void;
}) {
  const state = useStore(auth);
  const existing = state.user;
  const [fullName, setFullName] = useState(existing?.fullName ?? "");
  const [gender, setGender] = useState<Gender>(
    existing?.gender ?? "not_specified",
  );
  const [department, setDepartment] = useState(existing?.department ?? "");
  const [semester, setSemester] = useState(existing?.semester ?? "");
  const [accepted, setAccepted] = useState(
    existing?.termsAccepted === true || mode === "edit",
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const continueSetup = async () => {
    setLocalError(null);
    if (fullName.trim().length === 0) {
      setLocalError("Full name is required.");
      return;
    }
    if (!accepted) {
      setLocalError(
        "Please accept the Terms of Service and Campus Safety Guidelines.",
      );
      return;
    }
    const body: ProfileUpdateBody = {
      fullName: fullName.trim(),
      gender,
      acceptTerms: true,
      ...(department.trim().length > 0
        ? { department: department.trim() }
        : {}),
      ...(semester.trim().length > 0 ? { semester: semester.trim() } : {}),
    };
    const user = await auth.updateProfile(body);
    if (user) onContinue(user);
  };

  return (
    <Screen
      footer={
        <PrimaryButton
          title="Continue"
          onPress={() => {
            void continueSetup();
          }}
          loading={state.busy}
        />
      }
    >
      <View style={styles.topRow}>
        <RoundIconButton symbol="←" onPress={onBack} label="Back" />
        <Text style={styles.stepText}>Step 1 of 2</Text>
      </View>

      <Text style={styles.title}>Profile Set-up</Text>
      <Text style={styles.subtitle}>
        Add your student details so fellow SMIU commuters can recognize you.
      </Text>

      <Card style={styles.card}>
        <FieldLabel>Full name</FieldLabel>
        <AppTextInput
          placeholder="Ayesha Siddiqui"
          value={fullName}
          onChangeText={(value) => {
            setFullName(value);
            setLocalError(null);
          }}
          autoCapitalize="words"
          style={styles.nameInput}
        />

        <FieldLabel style={styles.fieldSpacing}>Gender</FieldLabel>
        <View style={styles.genderRow}>
          {(
            [
              { value: "female", label: "Female" },
              { value: "male", label: "Male" },
            ] as const
          ).map((option) => {
            const active = gender === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                onPress={() => setGender(option.value)}
                style={[
                  styles.genderButton,
                  active && styles.genderButtonActive,
                ]}
              >
                <Text
                  style={[
                    styles.genderText,
                    active && styles.genderTextActive,
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.infoBox}>
          <Text style={styles.infoIcon}>✓</Text>
          <Text style={styles.infoText}>
            Verified female students are eligible for women-only carpool trips
            once their student ID is confirmed.
          </Text>
        </View>

        <SelectField
          label="Department"
          value={department}
          placeholder="Select your department"
          options={DEPARTMENTS}
          onChange={setDepartment}
        />

        <SelectField
          label="Semester"
          value={semester}
          placeholder="Select current semester"
          options={SEMESTERS}
          onChange={setSemester}
        />
      </Card>

      <View style={styles.termsRow}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accepted }}
          onPress={() => {
            setAccepted((current) => !current);
            setLocalError(null);
          }}
          style={[styles.checkbox, accepted && styles.checkboxChecked]}
        >
          {accepted ? <Text style={styles.checkboxMark}>✓</Text> : null}
        </Pressable>
        <Text style={styles.termsText}>
          I agree to the SMIU Carpool{" "}
          <Text style={styles.termsLink}>Terms of Service</Text> and{" "}
          <Text style={styles.termsLink}>Campus Safety Guidelines</Text>.
        </Text>
      </View>

      <ErrorText message={localError ?? state.error} />
      {mode === "setup" ? (
        <HelperText style={styles.nextHint}>
          Next, upload your student ID card to request verification.
        </HelperText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xl,
  },
  stepText: {
    color: colors.textSoft,
    fontSize: 15,
    fontWeight: "500",
  },
  title: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -0.4,
    marginBottom: spacing.sm,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 17,
    lineHeight: 25,
    marginBottom: spacing.xl,
  },
  card: {
    paddingBottom: spacing.sm,
  },
  nameInput: {
    marginBottom: spacing.lg,
  },
  fieldSpacing: {
    marginTop: spacing.xs,
  },
  genderRow: {
    flexDirection: "row",
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  genderButton: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  genderButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.tint,
    borderWidth: 1.5,
  },
  genderText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "500",
  },
  genderTextActive: {
    color: colors.primary,
    fontWeight: "600",
  },
  infoBox: {
    flexDirection: "row",
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.tintBorder,
    borderRadius: radius.small,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  infoIcon: {
    color: colors.teal,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 1,
  },
  infoText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  termsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: spacing.xl,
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
  termsText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 15,
    lineHeight: 22,
  },
  termsLink: {
    color: colors.primary,
    textDecorationLine: "underline",
  },
  nextHint: {
    marginTop: spacing.md,
  },
});
