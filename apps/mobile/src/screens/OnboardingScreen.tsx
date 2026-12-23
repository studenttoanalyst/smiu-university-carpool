import { Image, StyleSheet, Text, View } from "react-native";
import { illustrations } from "../assets";
import { colors, spacing } from "../theme";
import { PrimaryButton, Screen } from "../components/Ui";

export function OnboardingScreen({ onStart }: { onStart: () => void }) {
  return (
    <Screen
      contentStyle={styles.content}
      footer={
        <PrimaryButton title="Get started" onPress={onStart} />
      }
      footerStyle={styles.footer}
    >
      <Image
        source={illustrations.smiuArches}
        resizeMode="contain"
        accessibilityLabel="SMIU Arches illustration"
        style={styles.art}
      />
      <Text style={styles.title}>Share the road to SMIU</Text>
      <Text style={styles.subtitle}>
        Weekly carpools between verified students. No payments in the app.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingTop: spacing.xxl,
    gap: spacing.md,
  },
  art: {
    width: "100%",
    height: 260,
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 16,
    lineHeight: 24,
  },
  footer: {
    borderTopWidth: 0,
    paddingBottom: spacing.xl,
  },
});
