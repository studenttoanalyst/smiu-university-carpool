import { useEffect, useState, useMemo } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  TextInput,
  ScrollView,
} from "react-native";
import type { ApiClientContract } from "../api/client";
import { Icon } from "../components/Icon";
import { colors, radius, spacing } from "../theme";

const REASONS = [
  "Inappropriate messages or conduct",
  "Unsafe driving or route concern",
  "No-show or late cancellation",
  "Other safety concern",
];

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    maxHeight: "86%",
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: "center",
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 14,
    marginBottom: 12,
  },
  closeButton: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  closeButtonIcon: {
    color: colors.text,
    fontSize: 16,
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.chipInactive,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    padding: 4,
    marginBottom: 12,
  },
  segment: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: radius.small,
  },
  segmentActive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inkBorder,
  },
  segmentText: {
    color: colors.textSoft,
    fontSize: 14,
    fontWeight: "500",
  },
  segmentTextActive: {
    color: colors.text,
    fontWeight: "600",
  },
  infoBox: {
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.tintBorder,
    borderRadius: radius.small,
    padding: 12,
    marginBottom: 16,
  },
  infoText: {
    color: colors.textSoft,
    fontSize: 13,
    lineHeight: 18,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    padding: 12,
    marginBottom: 8,
  },
  reasonRowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.tint,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterSelected: {
    borderColor: colors.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  reasonText: {
    color: colors.text,
    fontSize: 14,
    flex: 1,
  },
  detailsLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
  },
  detailsOptional: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "400",
  },
  detailsInput: {
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.input,
    padding: 12,
    minHeight: 80,
    textAlignVertical: "top",
    color: colors.text,
    fontSize: 14,
  },
  submitButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.button,
    minHeight: 48,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  submitButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "600",
  },
  blockButton: {
    backgroundColor: colors.danger,
    borderRadius: radius.button,
    minHeight: 48,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  blockButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "600",
  },
  successBox: {
    backgroundColor: colors.mint,
    borderRadius: radius.small,
    padding: 12,
    marginTop: 12,
  },
  successText: {
    color: colors.tealDark,
    fontSize: 14,
    fontWeight: "500",
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
    marginTop: 8,
  },
});

type Mode = "report" | "block";

export function SafetyReportScreen({
  visible,
  targetUserId,
  targetName,
  subtitle,
  tripId,
  conversationId,
  client,
  onClose,
  onReported,
  onBlocked,
}: {
  visible: boolean;
  targetUserId: string;
  targetName: string;
  subtitle: string;
  tripId?: string;
  conversationId?: string;
  client: ApiClientContract;
  onClose: () => void;
  onReported?: () => void;
  onBlocked?: () => void;
}) {
  const [mode, setMode] = useState<Mode>("report");
  const [selectedReason, setSelectedReason] = useState<string>(
    REASONS[0]!,
  );
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setSuccess(null);
    setDetails("");
    setSelectedReason(REASONS[0]!);
    setSubmitting(false);
  }, [visible]);

  const handleReport = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await client.reportUser({
        targetUserId,
        reason: selectedReason,
        details: details.trim() || undefined,
        tripId,
        conversationId,
      });
      setSuccess("Report submitted. Thank you.");
      onReported?.();
    } catch (e) {
      setError("Failed to submit report. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBlock = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await client.blockUser({ targetUserId });
      setSuccess("User blocked successfully.");
      onBlocked?.();
    } catch (e) {
      setError("Failed to block user. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const infoText =
    mode === "report"
      ? `Sends a confidential report to SMIU safety admins for review. ${targetName} is not notified.`
      : `Blocks ${targetName}. You will no longer see their trips or chats.`;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <View style={styles.sheet}>
          <Pressable style={styles.handle} />
          <View style={styles.headerRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Icon name="safetyShield" size={22} color={colors.primary} />
              <Text style={styles.title}>Safety & Reporting</Text>
            </View>
            <Pressable style={styles.closeButton} onPress={onClose} accessibilityLabel="Close">
              <Icon name="close" size={20} color={colors.text} />
            </Pressable>
          </View>
          <Text style={styles.subtitle}>
            {targetName} · {subtitle}
          </Text>

          <View style={styles.segmented}>
            <Pressable
              style={[
                styles.segment,
                mode === "report" && styles.segmentActive,
              ]}
              onPress={() => setMode("report")}
            >
              <Text
                style={[
                  styles.segmentText,
                  mode === "report" && styles.segmentTextActive,
                ]}
              >
                Report User
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.segment,
                mode === "block" && styles.segmentActive,
              ]}
              onPress={() => setMode("block")}
            >
              <Text
                style={[
                  styles.segmentText,
                  mode === "block" && styles.segmentTextActive,
                ]}
              >
                Block User
              </Text>
            </Pressable>
          </View>

          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{infoText}</Text>
          </View>

          {mode === "report" ? (
            <ScrollView style={{ maxHeight: 300 }}>
              <Text style={styles.sectionTitle}>Select a reason</Text>
              {REASONS.map((reason) => (
                <Pressable
                  key={reason}
                  style={[
                    styles.reasonRow,
                    selectedReason === reason && styles.reasonRowSelected,
                  ]}
                  onPress={() => setSelectedReason(reason)}
                >
                  <View
                    style={[
                      styles.radioOuter,
                      selectedReason === reason && styles.radioOuterSelected,
                    ]}
                  >
                    {selectedReason === reason ? (
                      <View style={styles.radioInner} />
                    ) : null}
                  </View>
                  <Text style={styles.reasonText}>{reason}</Text>
                </Pressable>
              ))}

              <View style={{ marginTop: 12 }}>
                <Text style={styles.detailsLabel}>
                  Additional details{" "}
                  <Text style={styles.detailsOptional}>(optional)</Text>
                </Text>
                <TextInput
                  style={styles.detailsInput}
                  placeholder="Share any context that helps our safety team..."
                  placeholderTextColor={colors.placeholder}
                  value={details}
                  onChangeText={setDetails}
                  multiline
                />
              </View>

              {error ? (
                <Text style={styles.errorText}>{error}</Text>
              ) : null}
              {success ? (
                <View style={styles.successBox}>
                  <Text style={styles.successText}>{success}</Text>
                </View>
              ) : null}

              <Pressable
                style={styles.submitButton}
                onPress={handleReport}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.submitButtonText}>Submit Report</Text>
                )}
              </Pressable>
            </ScrollView>
          ) : (
            <ScrollView style={{ maxHeight: 300 }}>
              {error ? (
                <Text style={styles.errorText}>{error}</Text>
              ) : null}
              {success ? (
                <View style={styles.successBox}>
                  <Text style={styles.successText}>{success}</Text>
                </View>
              ) : null}

              <Pressable
                style={styles.blockButton}
                onPress={handleBlock}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.blockButtonText}>Block User</Text>
                )}
              </Pressable>
            </ScrollView>
          )}
        </View>
      </Pressable>
    </Modal>
  );
}
