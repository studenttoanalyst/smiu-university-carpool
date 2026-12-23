import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import type { AuthStore } from "../state/auth";
import { colors, radius, spacing } from "../theme";
import { useStore } from "../components/useStore";
import { Wordmark } from "../components/Wordmark";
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
      <View style={styles.brandBlock}>
        <Wordmark variant="enLight" width={250} />
        <Text style={styles.brandTag}>SMIU KARACHI</Text>
      </View>

      <Text style={styles.title}>Sign in</Text>
      <Text style={styles.subtitle}>
        Verified student-only campus rides for SMIU.{"\n"}
        Use your personal email to continue safely.
      </Text>

      <Card style={styles.card}>
        <FieldLabel>Personal email</FieldLabel>
        <View style={styles.inputRow}>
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
          title="Send code"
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
    paddingTop: 56,
  },
  brandBlock: {
    alignItems: "flex-start",
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  urduRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  brandTag: {
    color: colors.accentText,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -0.5,
    marginBottom: spacing.xs,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: spacing.xl,
  },
  card: {
    padding: spacing.lg,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.input,
    minHeight: 54,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    paddingVertical: spacing.md,
  },
  helper: {
    marginTop: spacing.md,
    fontSize: 14,
    lineHeight: 20,
  },
  sendButton: {
    marginTop: spacing.lg,
  },
  termsFooter: {
    color: colors.textSoft,
    fontSize: 13,
    textAlign: "center",
    marginTop: spacing.xxl,
  },
});
