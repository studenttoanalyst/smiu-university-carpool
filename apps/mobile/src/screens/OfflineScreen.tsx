import { Image, StyleSheet, Text, View } from "react-native";
import { illustrations } from "../assets";
import { colors, spacing } from "../theme";
import { PrimaryButton, Screen } from "../components/Ui";

export function OfflineScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.center}>
        <Image
          source={illustrations.offline}
          resizeMode="contain"
          accessibilityLabel="No connection illustration"
          style={styles.art}
        />
        <Text style={styles.title}>No connection</Text>
        <Text style={styles.subtitle}>
          Check your internet, then try again.
        </Text>
        <PrimaryButton
          title="Try again"
          onPress={onRetry}
          style={styles.button}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: "center",
  },
  center: {
    alignItems: "center",
    gap: spacing.sm,
  },
  art: {
    width: 260,
    height: 200,
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 15,
    textAlign: "center",
    marginBottom: spacing.md,
  },
  button: {
    width: "100%",
  },
});
