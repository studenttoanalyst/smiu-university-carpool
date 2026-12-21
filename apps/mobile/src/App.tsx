import { useEffect, useMemo, useState } from "react";
import { ChatStore } from "./state/chat";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { createApiClient } from "./api/client";
import { AuthStore } from "./state/auth";
import {
  createSessionPersistence,
  InMemoryStorage,
} from "./state/session";
import { TripFormStore, MyTripsStore, TripSearchStore } from "./state/trips";
import { BookingsStore } from "./state/bookings";
import { useStore } from "./components/useStore";
import type { MobileTab } from "./components/BottomTabs";
import { SignInScreen } from "./screens/SignInScreen";
import { VerifyCodeScreen } from "./screens/VerifyCodeScreen";
import { ProfileSetupScreen } from "./screens/ProfileSetupScreen";
import { ProfileVerificationScreen } from "./screens/ProfileVerificationScreen";
import { TripsScreen } from "./screens/TripsScreen";
import { TripDetailScreen } from "./screens/TripDetailScreen";
import { PostTripScreen } from "./screens/PostTripScreen";
import { MyTripsScreen } from "./screens/MyTripsScreen";
import { MyBookingsScreen } from "./screens/MyBookingsScreen";
import { RequestSeatScreen } from "./screens/RequestSeatScreen";
import { ChatScreen } from "./screens/ChatScreen";
import { NotificationsScreen } from "./screens/NotificationsScreen";
import { SafetyReportScreen } from "./screens/SafetyReportScreen";
import { colors } from "./theme";

type Route =
  | { name: "signIn" }
  | { name: "verifyCode"; email: string }
  | { name: "profileSetup"; mode: "setup" | "edit" }
  | { name: "profile" }
  | { name: "trips" }
  | { name: "tripDetail"; tripId: string; requestSeatOpen?: boolean }
  | { name: "postTrip"; tripId?: string }
  | { name: "myTrips" }
  | { name: "myBookings" }
  | { name: "chat" }
  | { name: "notifications" }
  | { name: "safety"; targetUserId: string; targetName: string; subtitle: string; tripId?: string; conversationId?: string };

export default function App() {
  const services = useMemo(() => {
    const client = createApiClient();
    const persistence = createSessionPersistence(new InMemoryStorage());
    const auth = new AuthStore({ client, persistence });
    const tripSearch = new TripSearchStore(client);
    const tripForm = new TripFormStore(client);
    const myTrips = new MyTripsStore(client);
    const bookings = new BookingsStore(client);
    const chat = new ChatStore(client);
    return { client, auth, tripSearch, tripForm, myTrips, bookings, chat };
  }, []);

  const authState = useStore(services.auth);
  const tripSearchState = useStore(services.tripSearch);
  const [route, setRoute] = useState<Route>({ name: "signIn" });

  useEffect(() => {
    void services.auth.restore();
  }, [services.auth]);

  useEffect(() => {
    if (authState.status === "authenticated" && route.name === "signIn") {
      const user = authState.user;
      const needsSetup =
        !user ||
        user.fullName.trim().length === 0 ||
        user.termsAccepted !== true;
      setRoute(
        needsSetup
          ? { name: "profileSetup", mode: "setup" }
          : { name: "trips" },
      );
    }
    if (
      authState.status === "unauthenticated" &&
      route.name !== "signIn" &&
      route.name !== "verifyCode"
    ) {
      setRoute({ name: "signIn" });
    }
  }, [authState.status, authState.user, route.name]);

  const navigateTab = (tab: MobileTab) => {
    if (tab === "rides") setRoute({ name: "trips" });
    else if (tab === "offer") setRoute({ name: "postTrip" });
    else if (tab === "myTrips") setRoute({ name: "myTrips" });
    else setRoute({ name: "profile" });
  };

  if (
    authState.status === "loading" ||
    (authState.status === "authenticated" &&
      (route.name === "signIn" || route.name === "verifyCode"))
  ) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (
    authState.status === "unauthenticated" &&
    route.name !== "verifyCode"
  ) {
    return (
      <SignInScreen
        auth={services.auth}
        onCodeSent={(email) => setRoute({ name: "verifyCode", email })}
      />
    );
  }

  switch (route.name) {
    case "signIn":
      return (
        <SignInScreen
          auth={services.auth}
          onCodeSent={(email) => setRoute({ name: "verifyCode", email })}
        />
      );
    case "verifyCode":
      return (
        <VerifyCodeScreen
          auth={services.auth}
          email={route.email}
          onBack={() => setRoute({ name: "signIn" })}
          onVerified={(user) => {
            const needsSetup =
              user.fullName.trim().length === 0 ||
              user.termsAccepted !== true;
            setRoute(
              needsSetup
                ? { name: "profileSetup", mode: "setup" }
                : { name: "trips" },
            );
          }}
        />
      );
    case "profileSetup":
      return (
        <ProfileSetupScreen
          auth={services.auth}
          mode={route.mode}
          onBack={() => {
            if (route.mode === "edit") setRoute({ name: "profile" });
            else setRoute({ name: "trips" });
          }}
          onContinue={() => setRoute({ name: "profile" })}
        />
      );
    case "profile":
      return (
        <ProfileVerificationScreen
          auth={services.auth}
          onNavigateTab={navigateTab}
          onEditProfile={() =>
            setRoute({ name: "profileSetup", mode: "edit" })
          }
        />
      );
    case "trips":
      return (
        <TripsScreen
          client={services.client}
          searchStore={services.tripSearch}
          onNavigateTab={navigateTab}
          onOpenTrip={(tripId) => setRoute({ name: "tripDetail", tripId })}
        />
      );
    case "tripDetail":
      return (
        <>
          <TripDetailScreen
            searchStore={services.tripSearch}
            tripId={route.tripId}
            onBack={() => setRoute({ name: "trips" })}
            onRequestSeat={(tripId) =>
              setRoute({ name: "tripDetail", tripId, requestSeatOpen: true })
            }
          />
          <RequestSeatScreen
            visible={route.requestSeatOpen === true}
            trip={tripSearchState.detailTrip}
            client={services.client}
            onClose={() =>
              setRoute({ name: "tripDetail", tripId: route.tripId })
            }
            onSubmitted={() => setRoute({ name: "myBookings" })}
          />
        </>
      );
    case "postTrip":
      return (
        <PostTripScreen
          client={services.client}
          formStore={services.tripForm}
          editTripId={route.tripId}
          onBack={() =>
            setRoute(
              route.tripId ? { name: "myTrips" } : { name: "trips" },
            )
          }
          onSaved={() => setRoute({ name: "myTrips" })}
        />
      );
    case "myTrips":
      return (
        <MyTripsScreen
          myTripsStore={services.myTrips}
          onNavigateTab={navigateTab}
          onPostTrip={() => setRoute({ name: "postTrip" })}
          onEditTrip={(tripId) => setRoute({ name: "postTrip", tripId })}
          onOpenBookings={() => setRoute({ name: "myBookings" })}
        />
      );
    case "chat":
      return (
        <ChatScreen
          client={services.client}
          currentUserId={authState.user?.id}
          onNavigateTab={navigateTab}
        />
      );
    case "notifications":
      return (
        <NotificationsScreen
          client={services.client}
          onNavigateTab={navigateTab}
        />
      );
    case "safety":
      return (
        <SafetyReportScreen
          visible={true}
          targetUserId={route.targetUserId}
          targetName={route.targetName}
          subtitle={route.subtitle}
          tripId={route.tripId}
          conversationId={route.conversationId}
          client={services.client}
          onClose={() => setRoute({ name: "chat" })}
        />
      );
    case "myBookings":
      return (
        <MyBookingsScreen
          bookingsStore={services.bookings}
          onNavigateTab={navigateTab}
          onOpenTrip={(tripId) => setRoute({ name: "tripDetail", tripId })}
        />
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
});
