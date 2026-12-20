import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import type { AuthStore } from "../state/auth";
import { colors, radius, spacing } from "../theme";
import { useStore } from "../components/useStore";
import {
  Card,
  ErrorText,
  FieldLabel,
  HelperText,
  PrimaryButton,
  Screen,
} from "../components/Ui";

export function SignInScreen({
  auth,
  onCodeSent,
}: {
  auth: AuthStore;
  onCodeSent: (email: string) => void;
}) {
  const state = useStore(auth);
  const [email, setEmail] = useState(state.email ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  const sendCode = async () => {
    const trimmed = email.trim();
    if (trimmed.length === 0) {
      setLocalError("Enter your personal email address.");
      return;
    }
    setLocalError(null);
    const ok = await auth.requestOtp(trimmed);
    if (ok) {
      const sentTo = auth.getState().email ?? trimmed;
      onCodeSent(sentTo);
    }
  };

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.logoBox}>
        <View style={styles.logoLine} />
        <View style={styles.logoDotOutline} />
        <View style={styles.logoDotFilled} />
      </View>

      <Text style={styles.title}>SMIU Carpool</Text>
      <Text style={styles.subtitle}>
        Verified student-only campus rides across Karachi.{"\n"}
        Sign in to continue safely.
      </Text>

      <Card style={styles.card}>
        <FieldLabel>Personal email</FieldLabel>
        <View style={styles.inputRow}>
          <Text style={styles.inputIcon}>✉</Text>
          <TextInput
            style={styles.input}
            placeholder="name@gmail.com"
            placeholderTextColor={colors.placeholder}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setLocalError(null);
              if (state.error) auth.clearError();
            }}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            onSubmitEditing={() => {
              void sendCode();
            }}
          />
        </View>
        <HelperText style={styles.helper}>
          We will send a 6-digit verification code to this address.
        </HelperText>
        <ErrorText message={localError ?? state.error} />
        <PrimaryButton
          title="Send Code"
          onPress={() => {
            void sendCode();
          }}
          loading={state.busy}
          style={styles.sendButton}
        />
      </Card>

      <Text style={styles.termsFooter}>
        Terms of Service & Safety Guidelines
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingTop: 118,
  },
  logoBox: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.xxl,
  },
  logoLine: {
    position: "absolute",
    left: 21,
    top: 35,
    width: 30,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.teal,
    transform: [{ rotate: "-45deg" }],
  },
  logoDotOutline: {
    position: "absolute",
    left: 17,
    bottom: 17,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 3,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  logoDotFilled: {
    position: "absolute",
    right: 17,
    top: 17,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: colors.teal,
  },
  title: {
    color: colors.text,
    fontSize: 38,
    fontWeight: "700",
    letterSpacing: -0.5,
    marginBottom: spacing.sm,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 18,
    lineHeight: 27,
    marginBottom: spacing.xxl,
  },
  card: {
    padding: spacing.xl,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.input,
    minHeight: 58,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  inputIcon: {
    color: colors.textSoft,
    fontSize: 20,
    marginRight: spacing.md,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
    paddingVertical: spacing.md,
  },
  helper: {
    marginTop: spacing.md,
    fontSize: 15,
    lineHeight: 22,
  },
  sendButton: {
    marginTop: spacing.xl,
  },
  termsFooter: {
    color: colors.textSoft,
    fontSize: 14,
    textAlign: "center",
    marginTop: 96,
  },
});
