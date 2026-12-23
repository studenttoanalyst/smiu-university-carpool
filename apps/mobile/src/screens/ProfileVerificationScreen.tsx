import { useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { launchImageLibrary } from "react-native-image-picker";
import type { BlockedUser, VerificationStatus } from "@smiu/contract";
import { errorMessage } from "../api/client";
import { illustrations } from "../assets";
import type { AuthStore } from "../state/auth";
import { colors, radius, spacing } from "../theme";
import { Icon } from "../components/Icon";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import {
  Avatar,
  BellButton,
  Card,
  ErrorText,
  HelperText,
  ModalSheet,
  PrimaryButton,
  Screen,
  SecondaryButton,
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
  onOpenMyTrips,
  onOpenBookings,
  onOpenNotifications,
}: {
  auth: AuthStore;
  onNavigateTab: (tab: MobileTab) => void;
  onEditProfile: () => void;
  onOpenMyTrips?: () => void;
  onOpenBookings?: () => void;
  onOpenNotifications?: () => void;
}) {
  const state = useStore(auth);
  const user = state.user;
  const [notice, setNotice] = useState<string | null>(null);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [blockedLoading, setBlockedLoading] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [blockedError, setBlockedError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const openBlockedModal = async () => {
    setBlockedOpen(true);
    setBlockedLoading(true);
    setBlockedError(null);
    try {
      const list = await auth.listBlockedUsers();
      setBlockedUsers(list);
    } catch (err) {
      setBlockedError(errorMessage(err));
    } finally {
      setBlockedLoading(false);
    }
  };

  const handleUnblock = async (targetUserId: string) => {
    setBlockedError(null);
    try {
      await auth.unblockUser(targetUserId);
      setBlockedUsers((prev) => prev.filter((item) => item.userId !== targetUserId));
    } catch (err) {
      setBlockedError(errorMessage(err));
    }
  };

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
      const rawFile = (asset as { file?: Blob }).file;
      const fileName =
        asset.fileName ??
        (rawFile && "name" in rawFile && typeof rawFile.name === "string"
          ? rawFile.name
          : "student-card.jpg");
      const rawType = asset.type ?? rawFile?.type ?? "";
      const mimeType =
        rawType.toLowerCase() === "image/png" ||
        fileName.toLowerCase().endsWith(".png")
          ? "image/png"
          : "image/jpeg";
      const request = await auth.uploadCard({
        uri: asset.uri,
        name: fileName,
        type: mimeType,
        ...(rawFile ? { file: rawFile } : {}),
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
        <BellButton onPress={onOpenNotifications} />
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
            {formatEligibility(user?.gender, user?.verificationStatus)}
          </Text>
        </View>
      </Card>

      <Card style={styles.cardSpacing}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Student ID Card</Text>
          <Text style={styles.privateLabel}>Private</Text>
        </View>

        {user?.verificationStatus === "pending" ? (
          <View style={styles.verificationArtWrap}>
            <Image
              source={illustrations.verificationPending}
              resizeMode="contain"
              accessibilityLabel="Verification pending"
              style={styles.verificationArt}
            />
            <Text style={styles.verificationArtTitle}>
              Student ID under review
            </Text>
            <Text style={styles.verificationArtSub}>
              SMIU admins are verifying your card. You can upload a clearer
              photo anytime.
            </Text>
          </View>
        ) : user?.verificationStatus === "rejected" ? (
          <View style={styles.verificationArtWrap}>
            <Image
              source={illustrations.verificationRejected}
              resizeMode="contain"
              accessibilityLabel="Verification rejected"
              style={styles.verificationArt}
            />
            <Text style={styles.verificationArtTitle}>
              Please re-upload your Student ID
            </Text>
            <Text style={styles.verificationArtSub}>
              Make sure your name and photo are clear and well lit.
            </Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void pickAndUpload();
          }}
          style={styles.uploadBox}
        >
          <Icon name="note140" size={28} color={colors.primary} style={styles.uploadIconImg} />
          <Text style={styles.uploadTitle}>Tap to upload Student ID</Text>
          <Text style={styles.uploadSubtitle}>
            JPEG or PNG · Up to 5 MB
          </Text>
        </Pressable>

        <View style={styles.privacyRow}>
          <Icon name="safetyShield" size={18} color={colors.teal} />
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
        {onOpenMyTrips ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={onOpenMyTrips}
              style={styles.actionRow}
            >
              <Icon name="vehicleCar" size={20} color={colors.text} style={styles.actionIconImg} />
              <Text style={styles.actionLabel}>My Rides</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            <View style={styles.actionDivider} />
          </>
        ) : null}
        {onOpenBookings ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={onOpenBookings}
              style={styles.actionRow}
            >
              <Icon name="seatsCount" size={20} color={colors.text} style={styles.actionIconImg} />
              <Text style={styles.actionLabel}>Seat Requests</Text>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            <View style={styles.actionDivider} />
          </>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void openBlockedModal();
          }}
          style={styles.actionRow}
        >
          <Icon name="cancel" size={20} color={colors.text} style={styles.actionIconImg} />
          <Text style={styles.actionLabel}>Blocked Users</Text>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
        <View style={styles.actionDivider} />
        <Pressable
          accessibilityRole="button"
          onPress={onEditProfile}
          style={styles.actionRow}
        >
          <Icon name="edit" size={20} color={colors.text} style={styles.actionIconImg} />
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
          <Icon name="back" size={20} color={colors.danger} style={styles.actionIconImg} />
          <Text style={[styles.actionLabel, styles.signOutText]}>
            Sign Out
          </Text>
          <View style={styles.chevronSpacer} />
        </Pressable>
        <View style={styles.actionDivider} />
        <Pressable
          accessibilityRole="button"
          onPress={() => setDeleteOpen(true)}
          style={styles.actionRow}
        >
          <Icon name="close" size={20} color={colors.danger} style={styles.actionIconImg} />
          <Text style={[styles.actionLabel, styles.signOutText]}>
            Delete Account
          </Text>
          <View style={styles.chevronSpacer} />
        </Pressable>
      </Card>

      <ModalSheet
        visible={blockedOpen}
        title="Blocked Users"
        onClose={() => setBlockedOpen(false)}
      >
        {blockedLoading ? (
          <ActivityIndicator color={colors.primary} />
        ) : blockedUsers.length === 0 ? (
          <HelperText>You have not blocked any students.</HelperText>
        ) : (
          <ScrollView style={{ maxHeight: 280 }}>
            {blockedUsers.map((item) => (
              <View key={item.userId} style={styles.blockedRow}>
                <Text style={styles.blockedName}>{item.fullName}</Text>
                <SecondaryButton
                  title="Unblock"
                  onPress={() => {
                    void handleUnblock(item.userId);
                  }}
                />
              </View>
            ))}
          </ScrollView>
        )}
        <ErrorText message={blockedError} />
      </ModalSheet>

      <ModalSheet
        visible={deleteOpen}
        title="Delete Account"
        onClose={() => setDeleteOpen(false)}
        footer={
          <View style={{ gap: spacing.sm }}>
            <PrimaryButton
              title="Permanently Delete Account"
              loading={state.busy}
              onPress={() => {
                void auth.deleteAccount().then((ok) => {
                  if (ok) setDeleteOpen(false);
                });
              }}
            />
            <SecondaryButton
              title="Cancel"
              onPress={() => setDeleteOpen(false)}
            />
          </View>
        }
      >
        <HelperText>
          Deleting your account permanently removes your profile, sessions, and
          active rides, and ends any open seat requests. This cannot be undone.
        </HelperText>
      </ModalSheet>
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
  verificationArtWrap: {
    alignItems: "center",
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  verificationArt: {
    width: 220,
    height: 150,
  },
  verificationArtTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  verificationArtSub: {
    color: colors.textSoft,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  uploadIconImg: {
    marginBottom: spacing.sm,
  },
  actionIconImg: {
    marginRight: spacing.md,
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
  blockedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  blockedName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
    marginRight: spacing.md,
  },
});
