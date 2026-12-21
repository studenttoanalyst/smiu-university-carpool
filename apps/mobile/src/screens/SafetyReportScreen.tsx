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
    backgroundColor: "rgba(15, 39, 66, 0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    maxHeight: "86%",
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#C8CCD1",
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
    color: "#111827",
    fontSize: 22,
    fontWeight: "700",
  },
  subtitle: {
    color: "#6B7280",
    fontSize: 14,
    marginBottom: 12,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  closeButtonIcon: {
    color: "#111827",
    fontSize: 16,
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: "#F0F3F9",
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 8,
  },
  segmentActive: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  segmentText: {
    color: "#6B7280",
    fontSize: 14,
    fontWeight: "500",
  },
  segmentTextActive: {
    color: "#111827",
    fontWeight: "600",
  },
  infoBox: {
    backgroundColor: "#F0F3F9",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  infoText: {
    color: "#4B5563",
    fontSize: 13,
    lineHeight: 18,
  },
  sectionTitle: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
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
    borderColor: "#D1D5DB",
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
    color: "#111827",
    fontSize: 14,
    flex: 1,
  },
  detailsLabel: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
  },
  detailsOptional: {
    color: "#6B7280",
    fontSize: 13,
    fontWeight: "400",
  },
  detailsInput: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    padding: 12,
    minHeight: 80,
    textAlignVertical: "top",
    color: "#111827",
    fontSize: 14,
  },
  submitButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 16,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  blockButton: {
    backgroundColor: "#DC2626",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 16,
  },
  blockButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  successBox: {
    backgroundColor: "#DCFCE7",
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  successText: {
    color: "#166534",
    fontSize: 14,
    fontWeight: "500",
  },
  errorText: {
    color: "#DC2626",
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
            <Text style={styles.title}>Safety & Reporting</Text>
            <Pressable style={styles.closeButton} onPress={onClose}>
              <Text style={styles.closeButtonIcon}>✕</Text>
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
                  placeholderTextColor="#94A3B8"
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
                  <ActivityIndicator color="#FFFFFF" />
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
                  <ActivityIndicator color="#FFFFFF" />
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
