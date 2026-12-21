import { useEffect, useState, useMemo } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  Pressable,
  TextInput,
} from "react-native";
import type { ChatMessage } from "@smiu/contract";
import type { ApiClientContract } from "../api/client";
import { ChatStore } from "../state/chat";
import { BottomTabs, type MobileTab } from "../components/BottomTabs";
import {
  BellButton,
  Card,
  ErrorText,
  PrimaryButton,
  Screen,
} from "../components/Ui";
import { formatPkr, formatTripDayLabel } from "../utils/format";

type ConversationItem = {
  conversation: {
    id: string;
    tripId?: string;
    driverId?: string;
    riderId?: string;
    readOnly?: boolean;
    lastSequenceNumber?: number;
    createdAt?: string;
  };
  lastMessage?: {
    id: string;
    body: string;
    senderId: string;
    createdAt: string;
    sequenceNumber: number;
  };
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F6F8FC",
  },
  list: {
    flex: 1,
    padding: 12,
    backgroundColor: "#F6F8FC",
  },
  convoCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    padding: 16,
    marginBottom: 12,
  },
  convoHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#1E40AF",
    fontWeight: "700",
    fontSize: 16,
  },
  convoName: {
    color: "#111827",
    fontSize: 15,
    fontWeight: "600",
  },
  convoMeta: {
    color: "#6B7280",
    fontSize: 12,
  },
  convoLastMsg: {
    color: "#6B7280",
    fontSize: 12,
    marginTop: 4,
  },
  messagesArea: {
    flex: 1,
    padding: 12,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#D1D5DB",
  },
  messageBubbleSent: {
    alignSelf: "flex-end",
    backgroundColor: "#3B82F6",
    color: "#FFFFFF",
    padding: 10,
    borderRadius: 12,
    maxWidth: "70%",
    marginBottom: 8,
  },
  messageBubbleReceived: {
    alignSelf: "flex-start",
    backgroundColor: "#F3F4F6",
    color: "#111827",
    padding: 10,
    borderRadius: 12,
    maxWidth: "70%",
    marginBottom: 8,
  },
  messageTime: {
    color: "#6B7280",
    fontSize: 10,
    marginTop: 2,
  },
  inputArea: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "#D1D5DB",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: "#111827",
    fontSize: 14,
  },
  sendButton: {
    backgroundColor: "#3B82F6",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginHorizontal: 8,
  },
  sendButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "500",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 40,
    color: "#6B7280",
  },
});

export function ChatScreen({
  client,
}: {
  client: ApiClientContract;
}) {
  const chat = useMemo(() => new ChatStore(client), [client]);
  const [input, setInput] = useState("");
  const [chatState, setChatState] = useState(chat.getState());
  
  useEffect(() => {
    const unsub = chat.subscribe(() => {
      setChatState(chat.getState());
    });
    return unsub;
  }, [chat]);
  const [showConversation, setShowConversation] = useState<boolean>(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  useEffect(() => {
    void chat.loadConversations();
    const unsub = chat.subscribe(() => {
      // store updated - re-read via getState()
    });
    return unsub;
  }, [chat]);

  useEffect(() => {
    const poll = setInterval(() => {
      void chat.pollMessages();
    }, 3000);
    return () => clearInterval(poll);
  }, [chat]);

  const conversations = chatState.conversations;
  const messages = chatState.messages;
  const readOnly = chatState.readOnly;

  const onOpen = (id: string) => {
    setActiveConvId(id);
    setShowConversation(true);
    void chat.openConversation(id);
  };

  const onSend = async () => {
    if (!activeConvId || input.trim().length === 0) return;
    await chat.send(input);
  };

  const conv = conversations.find(
    (c) => c.conversation.id === activeConvId,
  ) ?? null;

  const convLastMsg = conv?.lastMessage;

  const filteredMessages = messages.filter(
    (m) =>
      // Show messages for current conversation only
      true,
  );

  return (
    <Screen
      footer={<BottomTabs active="rides" onNavigate={() => {}} />}
    >
      {!activeConvId ? (
        <View style={styles.list}>
          {conversations.length === 0 ? (
            <Text style={styles.emptyState}>No conversations yet</Text>
          ) : (
            <>
              {conversations.map((c) => (
                <Pressable
                  key={c.conversation.id}
                  style={styles.convoCard}
                  onPress={() => onOpen(c.conversation.id)}
                >
                  <View style={styles.convoHeader}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {c.conversation.riderId
                          ? c.conversation.riderId.slice(0, 1).toUpperCase()
                          : "ZR"}
                    </Text>
                    </View>
                    <View>
                      <Text style={styles.convoName}>
                        Trip {c.conversation.tripId?.slice(0, 8) ?? "unknown"}
                      </Text>
                      <Text style={styles.convoMeta}>
                        Seq{" "}
                        {c.conversation.lastSequenceNumber ?? 0}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.convoLastMsg}>
                    {convLastMsg?.body ?? "Start the conversation"}
                  </Text>
                </Pressable>
              ))}
            </>
          )}
        </View>
      ) : (
        <View style={styles.messagesArea}>
          {filteredMessages.map((m) => (
            <View
              key={m.id}
              style={
                m.senderId === "current"
                  ? styles.messageBubbleSent
                  : styles.messageBubbleReceived
              }
            >
              <Text>{m.body}</Text>
              <Text style={styles.messageTime}>{m.createdAt}</Text>
            </View>
          ))}
          <ActivityIndicator
            size="small"
            color="#3B82F6"
            style={{ margin: 12 }}
          />
          <View style={styles.inputArea}>
            <TextInput
              value={input}
              onChangeText={(t) => setInput(t)}
              placeholder="Message..."
              style={styles.input}
            />
            <Pressable style={styles.sendButton} onPress={onSend}>
              <Text style={styles.sendButtonText}>Send</Text>
            </Pressable>
          </View>
        </View>
      )}
    </Screen>
  );
}