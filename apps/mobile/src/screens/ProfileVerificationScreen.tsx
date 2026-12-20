import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { launchImageLibrary } from "react-native-image-picker";
import type { VerificationStatus } from "@smiu/contract";
import { errorMessage } from "../api/client";
import type { AuthStore } from "../state/auth";
import { colors, radius, spacing } from "../theme";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import {
  Avatar,
  BellButton,
  Card,
  ErrorText,
  HelperText,
  Screen,
  StatusPill,
  VerifiedBadge,
} from "../components/Ui";
import {
  formatDepartmentSemester,
  formatEligibility,
} from "../utils/format";

function VerificationBadge({ status }: { status: VerificationStatus }) {
  if (status === "verified") {
    return <VerifiedBadge variant="pill" />;
  }
  if (status === "pending") {
    return <StatusPill label="Pending review" tone="amber" />;
  }
  if (status === "rejected") {
    return <StatusPill label="Rejected" tone="red" />;
  }
  if (status === "revoked") {
    return <StatusPill label="Revoked" tone="red" />;
  }
  return <StatusPill label="Unverified" />;
}

export function ProfileVerificationScreen({
  auth,
  onNavigateTab,
  onEditProfile,
}: {
  auth: AuthStore;
  onNavigateTab: (tab: MobileTab) => void;
  onEditProfile: () => void;
}) {
  const state = useStore(auth);
  const user = state.user;
  const [notice, setNotice] = useState<string | null>(null);

  const pickAndUpload = async () => {
    if (state.busy) return;
    setNotice(null);
    if (state.error) auth.clearError();
    try {
      const result = await launchImageLibrary({
        mediaType: "photo",
        selectionLimit: 1,
      });
      if (result.didCancel) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) {
        setNotice("No image was selected.");
        return;
      }
      const request = await auth.uploadCard({
        uri: asset.uri,
        name: asset.fileName ?? "student-card.jpg",
        type: asset.type ?? "image/jpeg",
      });
      if (request) {
        setNotice("Student ID submitted for verification.");
      }
    } catch (error) {
      setNotice(errorMessage(error));
    }
  };

  return (
    <Screen
      footer={
        <BottomTabs active="profile" onNavigate={onNavigateTab} />
      }
      footerStyle={styles.tabsFooter}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Profile</Text>
          <Text style={styles.subtitle}>Account & student verification</Text>
        </View>
        <BellButton />
      </View>

      <Card style={styles.cardSpacing}>
        <View style={styles.profileTop}>
          <Avatar name={user?.fullName ?? "Student"} />
          <View style={styles.profileInfo}>
            <View style={styles.profileTitleRow}>
              <Text style={styles.name} numberOfLines={1}>
                {user?.fullName && user.fullName.length > 0
                  ? user.fullName
                  : "Student"}
              </Text>
              <VerificationBadge
                status={user?.verificationStatus ?? "unverified"}
              />
            </View>
            <Text style={styles.profileSubtitle} numberOfLines={1}>
              {formatDepartmentSemester(user?.department, user?.semester)}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Email</Text>
          <Text style={styles.metaValue} numberOfLines={1}>
            {state.email ?? "Not available"}
          </Text>
        </View>
        <View style={[styles.metaRow, styles.metaRowLast]}>
          <Text style={styles.metaLabel}>Eligibility</Text>
          <Text style={styles.metaValue} numberOfLines={2}>
            {formatEligibility(user?.gender)}
          </Text>
        </View>
      </Card>

      <Card style={styles.cardSpacing}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Student ID Card</Text>
          <Text style={styles.privateLabel}>Private</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void pickAndUpload();
          }}
          style={styles.uploadBox}
        >
          <Text style={styles.uploadIcon}>▤</Text>
          <Text style={styles.uploadTitle}>Tap to upload Student ID</Text>
          <Text style={styles.uploadSubtitle}>
            JPEG or PNG · Up to 5 MB
          </Text>
        </Pressable>

        <View style={styles.privacyRow}>
          <Text style={styles.lockIcon}>🔒</Text>
          <Text style={styles.privacyText}>
            Visible only to verification admins. EXIF location and camera
            metadata are automatically stripped before storage.
          </Text>
        </View>

        <ErrorText message={notice ?? state.error} />
        {state.busy ? (
          <HelperText style={{ marginTop: spacing.sm }}>
            Working on your request...
          </HelperText>
        ) : null}
      </Card>

      <Card style={styles.actionsCard}>
        <Pressable
          accessibilityRole="button"
          style={styles.actionRow}
        >
          <Text style={styles.actionIcon}>⊘</Text>
          <Text style={styles.actionLabel}>Blocked Users</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
        <View style={styles.actionDivider} />
        <Pressable
          accessibilityRole="button"
          onPress={onEditProfile}
          style={styles.actionRow}
        >
          <Text style={styles.actionIcon}>✎</Text>
          <Text style={styles.actionLabel}>Edit Profile Details</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
        <View style={styles.actionDivider} />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void auth.logout();
          }}
          style={styles.actionRow}
        >
          <Text style={[styles.actionIcon, styles.signOutText]}>↪</Text>
          <Text style={[styles.actionLabel, styles.signOutText]}>
            Sign Out
          </Text>
          <View style={styles.chevronSpacer} />
        </Pressable>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabsFooter: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    borderTopWidth: 0,
    backgroundColor: colors.surface,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  headerText: {
    flex: 1,
    paddingRight: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  subtitle: {
    color: colors.textSoft,
    fontSize: 15,
    marginTop: 4,
  },
  cardSpacing: {
    marginBottom: spacing.lg,
  },
  profileTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  profileTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  name: {
    flex: 1,
    color: colors.text,
    fontSize: 21,
    fontWeight: "700",
  },
  profileSubtitle: {
    color: colors.textSoft,
    fontSize: 14,
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.lg,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  metaRowLast: {
    marginBottom: 0,
  },
  metaLabel: {
    color: colors.textSoft,
    fontSize: 15,
  },
  metaValue: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: "500",
    textAlign: "right",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  privateLabel: {
    color: colors.textSoft,
    fontSize: 14,
  },
  uploadBox: {
    marginTop: spacing.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.inputBorder,
    borderRadius: radius.card,
    backgroundColor: colors.tint,
    alignItems: "center",
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  uploadIcon: {
    color: colors.primary,
    fontSize: 28,
    fontWeight: "600",
    marginBottom: spacing.sm,
  },
  uploadTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "600",
  },
  uploadSubtitle: {
    color: colors.textSoft,
    fontSize: 14,
    marginTop: 4,
  },
  privacyRow: {
    flexDirection: "row",
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  lockIcon: {
    fontSize: 16,
    marginTop: 1,
  },
  privacyText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  actionsCard: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.lg,
  },
  actionIcon: {
    width: 26,
    color: colors.text,
    fontSize: 17,
  },
  actionLabel: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: "500",
  },
  chevron: {
    color: colors.textSoft,
    fontSize: 24,
    marginLeft: spacing.sm,
  },
  chevronSpacer: {
    width: 14,
  },
  actionDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  signOutText: {
    color: colors.danger,
  },
});
