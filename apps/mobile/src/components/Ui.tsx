import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import type { IconName } from "../assets";
import { colors, radius, spacing } from "../theme";
import { initialsFromName } from "../utils/format";
import { Icon } from "./Icon";

export function Screen({
  children,
  footer,
  scroll = true,
  contentStyle,
  footerStyle,
}: {
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  footerStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" />
      {scroll ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.screenContent, contentStyle]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, styles.screenContent, contentStyle]}>
          {children}
        </View>
      )}
      {footer ? (
        <View style={[styles.footer, footerStyle]}>{footer}</View>
      ) : null}
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PrimaryButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  style,
  compact = false,
}: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={isDisabled ? undefined : onPress}
      style={[
        styles.primaryButton,
        compact && styles.primaryButtonCompact,
        isDisabled && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <Text style={[styles.primaryButtonText, compact && styles.compactButtonText]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  title,
  onPress,
  disabled = false,
  style,
}: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={disabled ? undefined : onPress}
      style={[
        styles.secondaryButton,
        disabled && styles.buttonDisabled,
        style,
      ]}
    >
      <Text style={styles.secondaryButtonText}>{title}</Text>
    </Pressable>
  );
}

export function DangerLinkButton({
  title,
  onPress,
}: {
  title: string;
  onPress?: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text style={styles.dangerLink}>{title}</Text>
    </Pressable>
  );
}

export function RoundIconButton({
  symbol,
  icon,
  onPress,
  size = 48,
  label,
}: {
  symbol?: string;
  icon?: IconName;
  onPress?: () => void;
  size?: number;
  label?: string;
}) {
  const resolvedIcon: IconName | undefined =
    icon ?? (symbol === "←" ? "back" : symbol === "🔔" ? "bell" : symbol === "✕" ? "close" : undefined);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? symbol ?? icon}
      onPress={onPress}
      style={[
        styles.roundButton,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      {resolvedIcon ? (
        <Icon name={resolvedIcon} size={22} color={colors.text} />
      ) : (
        <Text style={styles.roundButtonText}>{symbol}</Text>
      )}
    </Pressable>
  );
}

export function BellButton({ onPress }: { onPress?: () => void }) {
  return (
    <RoundIconButton icon="bell" onPress={onPress} label="Notifications" />
  );
}

export function FieldLabel({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[styles.fieldLabel, style]}>{children}</Text>;
}

export function AppTextInput(props: TextInputProps) {
  const { style, multiline, ...rest } = props;
  return (
    <TextInput
      placeholderTextColor={colors.placeholder}
      {...rest}
      multiline={multiline}
      style={[styles.input, multiline && styles.inputMultiline, style]}
    />
  );
}

export function ErrorText({ message }: { message?: string | null }) {
  if (!message) return null;
  return <Text style={styles.errorText}>{message}</Text>;
}

export function HelperText({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[styles.helperText, style]}>{children}</Text>;
}

export function VerifiedBadge({
  variant = "inline",
  label = "Verified",
}: {
  variant?: "inline" | "pill";
  label?: string;
}) {
  if (variant === "pill") {
    return (
      <View style={styles.verifiedPill}>
        <Icon name="verifiedBadge" size={16} color={colors.tealDark} />
        <Text style={styles.verifiedPillText}>{label}</Text>
      </View>
    );
  }
  return (
    <View style={styles.verifiedInline}>
      <Icon name="verifiedBadge" size={18} color={colors.teal} />
      <Text style={styles.verifiedInlineText}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  illustration,
  title,
  message,
  action,
}: {
  illustration: ImageSourcePropType;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.emptyState}>
      <Image
        source={illustration}
        resizeMode="contain"
        style={styles.emptyArt}
      />
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {action ? <View style={styles.emptyAction}>{action}</View> : null}
    </View>
  );
}

export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "teal" | "amber" | "red";
}) {
  const toneStyle =
    tone === "teal"
      ? styles.statusPillTeal
      : tone === "amber"
        ? styles.statusPillAmber
        : tone === "red"
          ? styles.statusPillRed
          : styles.statusPillNeutral;
  const textStyle =
    tone === "teal"
      ? styles.statusPillTealText
      : tone === "amber"
        ? styles.statusPillAmberText
        : tone === "red"
          ? styles.statusPillRedText
          : styles.statusPillNeutralText;
  return (
    <View style={[styles.statusPill, toneStyle]}>
      <Text style={[styles.statusPillText, textStyle]}>{label}</Text>
    </View>
  );
}

export function Avatar({
  name,
  size = 62,
}: {
  name: string;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: size * 0.3 }]}>
        {initialsFromName(name)}
      </Text>
    </View>
  );
}

export function PillChip({
  label,
  active = false,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <View style={styles.chipInner}>
        {active ? <Icon name="check" size={14} color={colors.white} /> : null}
        <Text style={[styles.chipText, active && styles.chipTextActive]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export function ModalSheet({
  visible,
  title,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <Pressable style={styles.modalBackdrop} onPress={onClose} />
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{title}</Text>
            <Pressable
              onPress={onClose}
              accessibilityLabel="Close"
              style={styles.modalCloseButton}
            >
              <Icon name="close" size={20} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.modalBody}>{children}</View>
          {footer ? <View style={styles.modalFooter}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

export function SelectField({
  label,
  value,
  placeholder,
  options,
  onChange,
}: {
  label: string;
  value?: string;
  placeholder: string;
  options: ReadonlyArray<string>;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.selectWrapper}>
      <FieldLabel>{label}</FieldLabel>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={styles.selectField}
      >
        <Text
          style={[styles.selectText, !value && styles.selectPlaceholder]}
          numberOfLines={1}
        >
          {value && value.length > 0 ? value : placeholder}
        </Text>
        <Text style={styles.selectChevron}>⌄</Text>
      </Pressable>
      <ModalSheet
        visible={open}
        title={label}
        onClose={() => setOpen(false)}
      >
        <ScrollView style={{ maxHeight: 320 }}>
          {options.map((option) => (
            <Pressable
              key={option}
              onPress={() => {
                onChange(option);
                setOpen(false);
              }}
              style={[
                styles.selectOption,
                option === value && styles.selectOptionActive,
              ]}
            >
              <Text
                style={[
                  styles.selectOptionText,
                  option === value && styles.selectOptionTextActive,
                ]}
              >
                {option}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </ModalSheet>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  screenContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
  footer: {
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.button,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  primaryButtonCompact: {
    minHeight: 48,
    minWidth: 48,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 17,
    fontWeight: "600",
  },
  compactButtonText: {
    fontSize: 15,
  },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "500",
  },
  dangerLink: {
    color: colors.danger,
    fontSize: 16,
    fontWeight: "500",
  },
  roundButton: {
    minWidth: 48,
    minHeight: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  roundButtonText: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: "600",
  },
  fieldLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "500",
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.input,
    minHeight: 54,
    paddingHorizontal: spacing.lg,
    color: colors.text,
    fontSize: 16,
    paddingVertical: spacing.md,
  },
  inputMultiline: {
    minHeight: 96,
    textAlignVertical: "top",
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
    marginTop: spacing.sm,
  },
  helperText: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  verifiedPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.mint,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    gap: 4,
  },
  verifiedPillIcon: {
    color: colors.tealDark,
    fontSize: 12,
    fontWeight: "700",
  },
  verifiedPillText: {
    color: colors.tealDark,
    fontSize: 13,
    fontWeight: "600",
  },
  verifiedInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  verifiedDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.teal,
    alignItems: "center",
    justifyContent: "center",
  },
  verifiedDotText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: "700",
  },
  verifiedInlineText: {
    color: colors.teal,
    fontSize: 14,
    fontWeight: "600",
  },
  statusPill: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  statusPillNeutral: {
    backgroundColor: colors.chipInactive,
  },
  statusPillTeal: {
    backgroundColor: colors.mint,
  },
  statusPillAmber: {
    backgroundColor: colors.pendingBg,
  },
  statusPillRed: {
    backgroundColor: colors.dangerSoft,
  },
  statusPillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  statusPillNeutralText: {
    color: colors.textSoft,
  },
  statusPillTealText: {
    color: colors.tealDark,
  },
  statusPillAmberText: {
    color: colors.pendingText,
  },
  statusPillRedText: {
    color: colors.danger,
  },
  avatar: {
    backgroundColor: colors.sage,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.text,
    fontWeight: "700",
  },
  chipInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  chip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    marginRight: spacing.sm,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "500",
  },
  chipTextActive: {
    color: colors.white,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    maxHeight: "86%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  modalClose: {
    color: colors.textSoft,
    fontSize: 20,
    padding: spacing.xs,
  },
  modalBody: {
    flexGrow: 0,
  },
  modalFooter: {
    marginTop: spacing.lg,
  },
  selectWrapper: {
    marginBottom: spacing.lg,
  },
  selectField: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.input,
    minHeight: 54,
    paddingHorizontal: spacing.lg,
  },
  selectText: {
    color: colors.text,
    fontSize: 16,
    flex: 1,
  },
  selectPlaceholder: {
    color: colors.text,
  },
  selectChevron: {
    color: colors.textSoft,
    fontSize: 20,
    marginLeft: spacing.sm,
  },
  selectOption: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.small,
    marginBottom: spacing.xs,
  },
  selectOptionActive: {
    backgroundColor: colors.tint,
  },
  selectOptionText: {
    color: colors.text,
    fontSize: 16,
  },
  selectOptionTextActive: {
    color: colors.primary,
    fontWeight: "600",
  },
  modalCloseButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  emptyArt: {
    width: 240,
    height: 180,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyMessage: {
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  emptyAction: {
    marginTop: spacing.md,
    width: "100%",
  },
});
