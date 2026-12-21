import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { ChatMessage } from "@smiu/contract";
import type { ApiClientContract } from "../api/client";
import { ChatStore } from "../state/chat";
import { colors, radius, spacing } from "../theme";
import { useStore } from "../components/useStore";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import { ErrorText, Screen, VerifiedBadge } from "../components/Ui";
import { formatTime12h } from "../utils/format";

export function ChatScreen({
  client,
  currentUserId,
  onNavigateTab,
}: {
  client: ApiClientContract;
  currentUserId?: string | null;
  onNavigateTab?: (tab: MobileTab) => void;
}) {
  const chat = useMemo(() => new ChatStore(client), [client]);
  const chatState = useStore(chat);
  const [input, setInput] = useState("");

  useEffect(() => {
    void chat.loadConversations();
  }, [chat]);

  useEffect(() => {
    const poll = setInterval(() => {
      void chat.pollMessages();
    }, 3000);
    return () => clearInterval(poll);
  }, [chat]);

  const conversations = chatState.conversations;
  const messages = chatState.messages;
  const activeConvId = chatState.activeConversationId;
  const activeConv = conversations.find(
    (c) => c.conversation.id === activeConvId,
  );
  const trip = activeConv?.trip ?? null;

  const onOpen = (id: string) => {
    void chat.openConversation(id);
  };

  const onSend = async () => {
    if (input.trim().length === 0) return;
    const ok = await chat.send(input);
    if (ok) setInput("");
  };

  const isSent = (m: ChatMessage): boolean => {
    if (currentUserId && m.senderId === currentUserId) return true;
    return m.senderId === "current";
  };

  const contactName =
    trip?.driverName && trip.driverName.length > 0
      ? trip.driverName
      : "SMIU Carpool";

  return (
    <Screen
      footer={
        onNavigateTab ? (
          <BottomTabs active="rides" onNavigate={onNavigateTab} />
        ) : undefined
      }
      footerStyle={styles.tabsFooter}
      scroll={false}
    >
      {!activeConvId ? (
        <View style={styles.list}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Chats</Text>
          </View>
          {chatState.conversationsLoading ? (
            <ActivityIndicator
              color={colors.primary}
              style={{ marginTop: spacing.xxl }}
            />
          ) : null}
          <ErrorText message={chatState.conversationsError} />
          {!chatState.conversationsLoading &&
          conversations.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No conversations yet</Text>
              <Text style={styles.emptyText}>
                Your trip chats will appear here.
              </Text>
            </View>
          ) : null}
          {conversations.map((c) => (
            <Pressable
              key={c.conversation.id}
              style={styles.convoCard}
              onPress={() => onOpen(c.conversation.id)}
            >
              <View style={styles.convoHeader}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(c.trip?.driverName ?? "S").slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.convoName} numberOfLines={1}>
                    {c.trip?.driverName ?? "SMIU driver"}
                  </Text>
                  <Text style={styles.convoMeta} numberOfLines={1}>
                    {c.trip
                      ? `${c.trip.stops?.[0]?.name ?? ""} → ${
                          c.trip.stops && c.trip.stops.length > 1
                            ? c.trip.stops[c.trip.stops.length - 1]?.name
                            : ""
                        }`
                      : "Trip chat"}
                  </Text>
                </View>
              </View>
              <Text style={styles.convoLastMsg} numberOfLines={1}>
                {c.lastMessage?.body ?? "Start the conversation"}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.chatContainer}>
          <View style={styles.chatHeader}>
            <Pressable
              onPress={() => chat.closeConversation()}
              style={styles.backButton}
              accessibilityLabel="Back"
            >
              <Text style={styles.backArrow}>←</Text>
            </Pressable>
            <View style={styles.headerInfo}>
              <View style={styles.nameRow}>
                <Text style={styles.contactName} numberOfLines={1}>
                  {contactName}
                </Text>
                {trip?.driverVerified ? <VerifiedBadge /> : null}
              </View>
              <Text style={styles.contactMeta} numberOfLines={1}>
                {trip
                  ? `${trip.stops?.[0]?.name ?? ""} → ${
                      trip.stops && trip.stops.length > 1
                        ? trip.stops[trip.stops.length - 1]?.name
                        : ""
                    } · ${formatTime12h(trip.departureTime)}`
                  : ""}
              </Text>
            </View>
            <View style={styles.syncedPill}>
              <View style={styles.syncedDot} />
              <Text style={styles.syncedText}>Synced</Text>
            </View>
          </View>

          <View style={styles.messagesArea}>
            <Text style={styles.dateLabel}>Today</Text>
            {chatState.messagesLoading ? (
              <ActivityIndicator
                color={colors.primary}
                style={{ marginVertical: spacing.md }}
              />
            ) : null}
            <ErrorText message={chatState.messagesError} />
            {messages.map((m) => (
              <View key={m.id} style={styles.messageRow}>
                <View
                  style={[
                    styles.bubble,
                    isSent(m) ? styles.bubbleSent : styles.bubbleReceived,
                  ]}
                >
                  <Text
                    style={
                      isSent(m) ? styles.bubbleTextSent : styles.bubbleTextReceived
                    }
                  >
                    {m.body}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.messageTime,
                    isSent(m) ? styles.timeRight : styles.timeLeft,
                  ]}
                >
                  {formatTime12h(
                    m.createdAt ? m.createdAt.slice(11, 16) : "00:00",
                  )}
                </Text>
              </View>
            ))}
            {chatState.sendError ? (
              <ErrorText message={chatState.sendError} />
            ) : null}
          </View>

          <View style={styles.inputBar}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={`Message ${contactName}...`}
              placeholderTextColor={colors.placeholder}
              style={styles.input}
              editable={!chatState.readOnly}
            />
            <Pressable
              style={[
                styles.sendButton,
                (chatState.sending || input.trim().length === 0) &&
                  styles.sendButtonDisabled,
              ]}
              onPress={() => {
                void onSend();
              }}
              disabled={chatState.sending || input.trim().length === 0}
            >
              {chatState.sending ? (
                <ActivityIndicator color={colors.white} size="small" />
              ) : (
                <Text style={styles.sendIcon}>➤</Text>
              )}
            </Pressable>
            <Text style={styles.charCount}>{input.length} / 1000</Text>
          </View>
        </View>
      )}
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
  list: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "700",
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "600",
  },
  emptyText: {
    color: colors.textSoft,
    fontSize: 14,
    marginTop: spacing.xs,
    textAlign: "center",
  },
  convoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  convoHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.tint,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 16,
  },
  convoName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  convoMeta: {
    color: colors.textSoft,
    fontSize: 13,
    marginTop: 2,
  },
  convoLastMsg: {
    color: colors.textSoft,
    fontSize: 13,
    marginTop: spacing.xs,
  },
  chatContainer: {
    flex: 1,
  },
  chatHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  backArrow: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "600",
  },
  headerInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  contactName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "700",
    flexShrink: 1,
  },
  contactMeta: {
    color: colors.textSoft,
    fontSize: 13,
    marginTop: 2,
  },
  syncedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    backgroundColor: colors.surface,
  },
  syncedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.teal,
  },
  syncedText: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: "500",
  },
  messagesArea: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  dateLabel: {
    color: colors.textSoft,
    fontSize: 13,
    textAlign: "center",
    marginBottom: spacing.md,
  },
  messageRow: {
    marginBottom: spacing.md,
  },
  bubble: {
    borderRadius: radius.card,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    maxWidth: "80%",
  },
  bubbleSent: {
    alignSelf: "flex-end",
    backgroundColor: colors.primary,
  },
  bubbleReceived: {
    alignSelf: "flex-start",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleTextSent: {
    color: colors.white,
    fontSize: 15,
    lineHeight: 21,
  },
  bubbleTextReceived: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  messageTime: {
    color: colors.textSoft,
    fontSize: 11,
    marginTop: 4,
  },
  timeLeft: {
    alignSelf: "flex-start",
    marginLeft: spacing.sm,
  },
  timeRight: {
    alignSelf: "flex-end",
    marginRight: spacing.sm,
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontSize: 15,
    minHeight: 44,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendIcon: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  charCount: {
    position: "absolute",
    right: spacing.xl,
    bottom: 2,
    color: colors.textSoft,
    fontSize: 10,
  },
});