import { useEffect } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Place } from "@smiu/contract";
import type { PlacesStore } from "../state/places";
import { colors, radius, spacing } from "../theme";
import { useStore } from "./useStore";
import {
  AppTextInput,
  ErrorText,
  HelperText,
  ModalSheet,
  PrimaryButton,
} from "./Ui";

export function PlacePickerModal({
  visible,
  title,
  store,
  onClose,
  onSelect,
}: {
  visible: boolean;
  title: string;
  store: PlacesStore;
  onClose: () => void;
  onSelect: (place: Place) => void;
}) {
  const state = useStore(store);

  useEffect(() => {
    if (!visible) return;
    store.setQuery("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, store]);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      void store.search(state.query);
    }, 250);
    return () => clearTimeout(timer);
  }, [visible, state.query, store]);

  return (
    <ModalSheet
      visible={visible}
      title={title}
      onClose={onClose}
      footer={
        <PrimaryButton
          title="Search"
          onPress={() => {
            void store.search(state.query);
          }}
        />
      }
    >
      <AppTextInput
        placeholder="Search area, landmark or campus gate"
        value={state.query}
        onChangeText={store.setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={() => {
          void store.search(state.query);
        }}
      />
      <HelperText style={{ marginTop: spacing.sm }}>
        Search matches names and aliases without caring about case or
        punctuation.
      </HelperText>
      <ErrorText message={state.error} />
      <ScrollView
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {state.loading ? (
          <ActivityIndicator
            color={colors.primary}
            style={{ marginTop: spacing.xl }}
          />
        ) : null}
        {!state.loading && state.results.length === 0 && !state.error ? (
          <Text style={styles.emptyText}>No matching places found.</Text>
        ) : null}
        {state.results.map((place) => (
          <Pressable
            key={place.id}
            onPress={() => {
              onSelect(place);
              onClose();
            }}
            style={styles.row}
          >
            <View style={styles.pin}>
              <Text style={styles.pinText}>●</Text>
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{place.name}</Text>
              <Text style={styles.rowSubtitle}>
                {place.nearbyArea
                  ? `${place.nearbyArea} · ${place.type}`
                  : place.type}
              </Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    marginTop: spacing.md,
    maxHeight: 360,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pin: {
    width: 34,
    height: 34,
    borderRadius: radius.small,
    backgroundColor: colors.tint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  pinText: {
    color: colors.teal,
    fontSize: 12,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  rowSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 2,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 15,
    textAlign: "center",
    marginTop: spacing.xl,
  },
});
