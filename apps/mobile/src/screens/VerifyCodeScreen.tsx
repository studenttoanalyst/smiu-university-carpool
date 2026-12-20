import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from "react-native";
import type { UserProfile } from "@smiu/contract";
import type { AuthStore } from "../state/auth";
import { colors, radius, spacing } from "../theme";
import { useStore } from "../components/useStore";
import {
  Card,
  ErrorText,
  FieldLabel,
  HelperText,
  PrimaryButton,
  RoundIconButton,
  Screen,
} from "../components/Ui";

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function VerifyCodeScreen({
  auth,
  email,
  onBack,
  onVerified,
}: {
  auth: AuthStore;
  email: string;
  onBack: () => void;
  onVerified: (user: UserProfile) => void;
}) {
  const state = useStore(auth);
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputs = useRef<Array<TextInputInstance | null>>([]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const updateDigit = (index: number, value: string) => {
    const digit = value.replace(/[^0-9]/g, "").slice(-1);
    const next = [...digits];
    next[index] = digit;
    setDigits(next);
    setLocalError(null);
    if (state.error) auth.clearError();
    if (digit.length > 0 && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (index: number, key: string) => {
    if (key === "Backspace" && digits[index] === "" && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const verify = async () => {
    const code = digits.join("");
    if (code.length !== 6) {
      setLocalError("Enter the 6-digit code.");
      return;
    }
    setLocalError(null);
    const user = await auth.verifyOtp(email, code);
    if (user) onVerified(user);
  };

  const resend = async () => {
    setLocalError(null);
    const ok = await auth.requestOtp(email);
    if (ok) {
      setSecondsLeft(300);
      setDigits(["", "", "", "", "", ""]);
      inputs.current[0]?.focus();
    }
  };

  return (
    <Screen contentStyle={styles.content}>
      <RoundIconButton symbol="←" onPress={onBack} label="Back" />

      <View style={styles.header}>
        <Text style={styles.title}>Verify Code</Text>
        <Text style={styles.subtitle}>
          Enter the 6-digit code to finish signing in to SMIU Carpool.
        </Text>
        <HelperText style={styles.emailHint}>Sent to {email}</HelperText>
      </View>

      <Card>
        <FieldLabel>Verification code</FieldLabel>
        <View style={styles.digitRow}>
          {digits.map((digit, index) => (
            <TextInput
              key={index}
              ref={(ref) => {
                inputs.current[index] = ref;
              }}
              style={styles.digitBox}
              value={digit}
              onChangeText={(value) => updateDigit(index, value)}
              onKeyPress={(event) =>
                handleKeyPress(index, event.nativeEvent.key)
              }
              keyboardType="number-pad"
              maxLength={1}
              textAlign="center"
              selectTextOnFocus
            />
          ))}
        </View>

        <Text style={styles.expiryText}>
          Code expires in{" "}
          <Text style={styles.expiryTime}>
            {formatCountdown(secondsLeft)}
          </Text>
        </Text>

        <ErrorText message={localError ?? state.error} />

        <PrimaryButton
          title="Verify Code"
          onPress={() => {
            void verify();
          }}
          loading={state.busy}
          style={styles.verifyButton}
        />

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void resend();
          }}
          style={styles.resendButton}
        >
          <Text style={styles.resendText}>Resend Code</Text>
        </Pressable>
      </Card>

      <Text style={styles.footerText}>
        If this email is registered, a code has been sent.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
  },
  header: {
    marginTop: 116,
    marginBottom: spacing.xxl,
  },
  title: {
    color: colors.text,
    fontSize: 36,
    fontWeight: "700",
    letterSpacing: -0.4,
    marginBottom: spacing.md,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 17,
    lineHeight: 25,
  },
  emailHint: {
    marginTop: spacing.sm,
  },
  digitRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  digitBox: {
    width: 44,
    height: 54,
    borderRadius: radius.small,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 22,
    fontWeight: "600",
    padding: 0,
  },
  expiryText: {
    color: colors.textSoft,
    fontSize: 16,
    marginBottom: spacing.lg,
  },
  expiryTime: {
    color: colors.text,
    fontWeight: "600",
  },
  verifyButton: {
    marginTop: spacing.sm,
  },
  resendButton: {
    alignItems: "center",
    paddingVertical: spacing.lg,
    marginTop: spacing.xs,
  },
  resendText: {
    color: colors.primary,
    fontSize: 17,
    fontWeight: "500",
  },
  footerText: {
    color: colors.textSoft,
    fontSize: 14,
    textAlign: "center",
    marginTop: 120,
  },
});
