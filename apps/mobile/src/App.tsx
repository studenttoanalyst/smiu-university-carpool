import { useEffect, useMemo, useState } from "react";
import { ChatStore } from "./state/chat";
import { StyleSheet, View } from "react-native";
import { createApiClient } from "./api/client";
import { AuthStore } from "./state/auth";
import {
  createExpoSecureStorage,
  createSessionPersistence,
} from "./state/session";
import { TripFormStore, MyTripsStore, TripSearchStore } from "./state/trips";
import { BookingsStore } from "./state/bookings";
import { useStore } from "./components/useStore";
import type { MobileTab } from "./components/BottomTabs";
import { Wordmark } from "./components/Wordmark";
import { OnboardingScreen } from "./screens/OnboardingScreen";
import { HomeScreen } from "./screens/HomeScreen";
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
import { colors, spacing } from "./theme";

type Route =
  | { name: "onboarding" }
  | { name: "signIn" }
  | { name: "verifyCode"; email: string }
  | { name: "profileSetup"; mode: "setup" | "edit" }
  | { name: "home" }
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
    const persistence = createSessionPersistence(createExpoSecureStorage());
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
  const [route, setRoute] = useState<Route>({ name: "onboarding" });

  useEffect(() => {
    void services.auth.restore();
  }, [services.auth]);

  useEffect(() => {
    if (
      authState.status === "authenticated" &&
      (route.name === "signIn" || route.name === "onboarding")
    ) {
      const user = authState.user;
      const needsSetup =
        !user ||
        user.fullName.trim().length === 0 ||
        user.termsAccepted !== true;
      setRoute(
        needsSetup
          ? { name: "profileSetup", mode: "setup" }
          : { name: "home" },
      );
    }
    if (
      authState.status === "unauthenticated" &&
      route.name !== "onboarding" &&
      route.name !== "signIn" &&
      route.name !== "verifyCode"
    ) {
      setRoute({ name: "signIn" });
    }
  }, [authState.status, authState.user, route.name]);

  const navigateTab = (tab: MobileTab) => {
    if (tab === "home") setRoute({ name: "home" });
    else if (tab === "rides") setRoute({ name: "trips" });
    else if (tab === "offer") setRoute({ name: "postTrip" });
    else if (tab === "chats") setRoute({ name: "chat" });
    else setRoute({ name: "profile" });
  };

  if (
    authState.status === "loading" ||
    (authState.status === "authenticated" &&
      (route.name === "onboarding" ||
        route.name === "signIn" ||
        route.name === "verifyCode"))
  ) {
    return (
      <View style={styles.splash}>
        <Wordmark variant="enLight" width={260} />
      </View>
    );
  }

  if (
    authState.status === "unauthenticated" &&
    route.name !== "verifyCode"
  ) {
    if (route.name === "onboarding") {
      return (
        <OnboardingScreen onStart={() => setRoute({ name: "signIn" })} />
      );
    }
    return (
      <SignInScreen
        auth={services.auth}
        onCodeSent={(email) => setRoute({ name: "verifyCode", email })}
      />
    );
  }

  switch (route.name) {
    case "onboarding":
      return (
        <OnboardingScreen onStart={() => setRoute({ name: "signIn" })} />
      );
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
                : { name: "home" },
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
            else setRoute({ name: "home" });
          }}
          onContinue={() => setRoute({ name: "profile" })}
        />
      );
    case "home":
      return (
        <HomeScreen
          user={authState.user}
          myTripsStore={services.myTrips}
          bookingsStore={services.bookings}
          onFindRide={() => setRoute({ name: "trips" })}
          onPostRide={() => setRoute({ name: "postTrip" })}
          onOpenNotifications={() => setRoute({ name: "notifications" })}
          onOpenProfile={() => setRoute({ name: "profile" })}
          onNavigateTab={navigateTab}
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
          onOpenMyTrips={() => setRoute({ name: "myTrips" })}
          onOpenBookings={() => setRoute({ name: "myBookings" })}
          onOpenNotifications={() => setRoute({ name: "notifications" })}
        />
      );
    case "trips":
      return (
        <TripsScreen
          client={services.client}
          searchStore={services.tripSearch}
          userVerified={authState.user?.verificationStatus === "verified"}
          onNavigateTab={navigateTab}
          onOpenTrip={(tripId) => setRoute({ name: "tripDetail", tripId })}
          onOpenNotifications={() => setRoute({ name: "notifications" })}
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
          userVerified={authState.user?.verificationStatus === "verified"}
          editTripId={route.tripId}
          onBack={() =>
            setRoute(
              route.tripId ? { name: "myTrips" } : { name: "home" },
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
          onOpenChat={() => setRoute({ name: "chat" })}
          onOpenNotifications={() => setRoute({ name: "notifications" })}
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
    gap: spacing.sm,
  },
});
