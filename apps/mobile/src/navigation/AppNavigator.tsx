import { NavigationContainer, useNavigationContainerRef, type LinkingOptions } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { useEffect, useMemo } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { BetaFeedbackOverlay } from "../components/BetaFeedbackOverlay";
import { ChangelogModal } from "../components/ChangelogModal";
import type { ActivityType } from "../types/activity";
import { AuthScreen } from "../screens/AuthScreen";
import { ActivityTypeScreen } from "../screens/ActivityTypeScreen";
import { DeleteAccountScreen } from "../screens/DeleteAccountScreen";
import { ForgotPasswordScreen } from "../screens/ForgotPasswordScreen";
import { FriendsScreen } from "../screens/FriendsScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { LeaderboardScreen } from "../screens/LeaderboardScreen";
import { LiveActivityScreen } from "../screens/LiveActivityScreen";
import { TerritoryMapScreen } from "../screens/TerritoryMapScreen";
import { OnboardingScreen } from "../screens/OnboardingScreen";
import { PostActivitySummaryScreen } from "../screens/PostActivitySummaryScreen";
import { PrivacyPolicyScreen } from "../screens/PrivacyPolicyScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { EditProfileScreen } from "../screens/EditProfileScreen";
import { SplitsScreen } from "../screens/SplitsScreen";
import { RegisterScreen } from "../screens/RegisterScreen";
import { ResetPasswordScreen } from "../screens/ResetPasswordScreen";
import { RouteDetailScreen } from "../screens/RouteDetailScreen";
import { RoutesScreen } from "../screens/RoutesScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { AchievementsScreen } from "../screens/AchievementsScreen";
import { AdminReportsScreen } from "../screens/AdminReportsScreen";
import { PlannerScreen } from "../screens/PlannerScreen";
import { UserChallengesScreen } from "../screens/UserChallengesScreen";
import { TrophyRoomScreen } from "../screens/TrophyRoomScreen";
import { LifetimeScreen } from "../screens/LifetimeScreen";
import { CalendarScreen } from "../screens/CalendarScreen";
import { InboxScreen } from "../screens/InboxScreen";
import { PrivacyZonesScreen } from "../screens/PrivacyZonesScreen";
import { SavedRoutesScreen } from "../screens/SavedRoutesScreen";
import { ChallengesScreen } from "../screens/ChallengesScreen";
import { RivalsScreen } from "../screens/RivalsScreen";
import { RivalDetailScreen } from "../screens/RivalDetailScreen";
import { GroupLobbyScreen } from "../screens/GroupLobbyScreen";
import { GroupsScreen } from "../screens/GroupsScreen";
import { RecapScreen } from "../screens/RecapScreen";
import { WeeklyRecapScreen } from "../screens/WeeklyRecapScreen";
import { MonthlyRecapScreen } from "../screens/MonthlyRecapScreen";
import { BundeslandBattleScreen } from "../screens/BundeslandBattleScreen";
import { RegionsLeaderboardScreen } from "../screens/RegionsLeaderboardScreen";
import { SpectatorScreen } from "../screens/SpectatorScreen";
import { StatsScreen } from "../screens/StatsScreen";
import { StravaConnectScreen } from "../screens/StravaConnectScreen";
import { TeamLeaderboardScreen } from "../screens/TeamLeaderboardScreen";
import { TutorialScreen } from "../screens/TutorialScreen";
import { UserProfileScreen } from "../screens/UserProfileScreen";
import { DiagnosticsScreen } from "../screens/DiagnosticsScreen";
import { getMe } from "../services/authApi";
import { setupAndRegisterPush } from "../services/notifications";
import { useUserStore } from "../store/userStore";
import { useActivityStore } from "../store/activityStore";
import { setUnauthorizedHandler } from "../services/authEvents";
import { FONTS, PACE } from "../theme/paceline";

export type RootStackParamList = {
  Auth: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token?: string };
  Onboarding: undefined;
  Home: undefined;
  ActivityType: undefined;
  LiveActivity: { type: ActivityType; rerunOwnerId?: string; rerunActivityId?: string };
  PostActivitySummary: undefined;
  TerritoryMap: { centerLat?: number; centerLng?: number; routeActivityId?: string; reclaimCells?: string[] } | undefined;
  Leaderboards: undefined;
  Settings: undefined;
  Profile: undefined;
  EditProfile: undefined;
  Splits: { activityId: string };
  Routes: undefined;
  RouteDetail: { activityId: string };
  PrivacyPolicy: undefined;
  DeleteAccount: { token?: string };
  Friends: undefined;
  UserProfile: { userId: string };
  Tutorial: undefined;
  Diagnostics: undefined;
  StravaConnect: undefined;
  RegionsLeaderboard: undefined;
  BundeslandBattle: undefined;
  TeamLeaderboard: undefined;
  Challenges: undefined;
  Rivals: undefined;
  RivalDetail: { rivalId: string };
  Stats: undefined;
  Achievements: undefined;
  Spectator: { runnerId: string; runnerUsername: string };
  Groups: undefined;
  GroupLobby: { groupId: number };
  Recap: { year?: number } | undefined;
  Calendar: undefined;
  Inbox: undefined;
  PrivacyZones: undefined;
  SavedRoutes: undefined;
  AdminReports: undefined;
  Planner: undefined;
  UserChallenges: undefined;
  TrophyRoom: undefined;
  Lifetime: undefined;
  WeeklyRecap: { week?: string } | undefined;
  MonthlyRecap: { month?: string } | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function AppNavigator() {
  const navRef = useNavigationContainerRef<RootStackParamList>();
  const localOnboardingComplete = useUserStore((state) => state.user.onboardingComplete);
  const accessToken = useUserStore((state) => state.accessToken);
  const authUser = useUserStore((state) => state.authUser);
  const setAuth = useUserStore((state) => state.setAuth);
  const clearAuth = useUserStore((state) => state.clearAuth);
  useEffect(() => {
    if (accessToken && !authUser) getMe().then((user) => setAuth(accessToken, user)).catch(clearAuth);
  }, [accessToken, authUser, clearAuth, setAuth]);

  useEffect(() => {
    // When the session ends (logout, account deletion, or a 401 that cleared the
    // token), wipe the in-memory activity store so the next user on this device
    // can't see the previous user's runs / location history.
    if (!accessToken) {
      useActivityStore.getState().resetActivityState();
    }
  }, [accessToken]);

  useEffect(() => {
    // A 401 from any API call (server-side logout, session expiry, device
    // revocation) clears the in-memory session so the navigator routes back to
    // the auth screen instead of leaving the app in a tokenless-but-"logged-in"
    // limbo where every call fails silently.
    setUnauthorizedHandler(() => clearAuth());
    return () => setUnauthorizedHandler(null);
  }, [clearAuth]);

  useEffect(() => {
    // Register the device's Expo push token once we have a logged-in user.
    // setupAndRegisterPush is idempotent and silently returns false on web
    // / simulators / when the user declined the permission prompt.
    if (accessToken && authUser) {
      setupAndRegisterPush().catch(() => undefined);
    }
  }, [accessToken, authUser]);

  useEffect(() => {
    // Route push-notification taps to the correct screen via data.deeplink.
    // Supported deeplinks: "weekly_recap" (with optional data.week param),
    // "monthly_recap" (with optional data.month param; also used by the
    // re-pointed season_result push — replaces the old season_awards branch).
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      if (!data) return;
      if (!navRef.isReady()) return;
      if (data.deeplink === "weekly_recap") {
        navRef.navigate("WeeklyRecap", { week: typeof data.week === "string" ? data.week : undefined });
      } else if (data.deeplink === "monthly_recap") {
        navRef.navigate("MonthlyRecap", { month: typeof data.month === "string" ? data.month : undefined });
      }
    });
    return () => subscription.remove();
  }, [navRef]);
  // Backend onboarding state wins over local cache — a fresh install on a
  // second device should skip the Onboarding screen if the account already
  // completed it. While authUser is still loading we trust the local cache
  // so the user doesn't see a brief Onboarding flash.
  const onboardingComplete = authUser?.onboarding_complete ?? localOnboardingComplete;
  const tutorialSeen = useUserStore((state) => state.user.tutorialSeen ?? false);
  const initialRoute = !accessToken
    ? "Auth"
    : !onboardingComplete
      ? "Onboarding"
      : !tutorialSeen
        ? "Tutorial"
        : "Home";

  // Deep-link config: `runclaim://reset?token=XYZ` opens the ResetPassword
  // screen with the token prefilled. We also accept `https://<frontend>/reset`
  // so the same link works when copied out of a desktop email client into a
  // browser pointing at the web build.
  const linking = useMemo<LinkingOptions<RootStackParamList>>(() => ({
    prefixes: [Linking.createURL("/"), "runclaim://"],
    config: {
      screens: {
        Auth: "auth",
        Register: "register",
        ForgotPassword: "forgot",
        ResetPassword: "reset",
        PrivacyPolicy: "privacy",
        DeleteAccount: "delete",
      },
    },
  }), []);

  return (
    <SafeAreaProvider>
      <NavigationContainer ref={navRef} linking={linking}>
        <Stack.Navigator
          initialRouteName={initialRoute}
          screenOptions={{
            contentStyle: { backgroundColor: PACE.bg },
            headerStyle: { backgroundColor: PACE.bg },
            headerTintColor: PACE.text,
            headerShadowVisible: false,
            headerTitleStyle: { fontFamily: FONTS.displayBlackItalic, fontSize: 18 },
            headerBackTitle: "Home",
            headerBackButtonDisplayMode: "minimal",
          }}
        >
          {!accessToken ? (
            <>
              <Stack.Screen name="Auth" component={AuthScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Register" component={RegisterScreen} />
              <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ title: "RESET" }} />
              <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} options={{ title: "RESET" }} />
              <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ title: "DATENSCHUTZ" }} />
            </>
          ) : (
            <>
              {!onboardingComplete && <Stack.Screen name="Onboarding" component={OnboardingScreen} options={{ headerShown: false }} />}
              <Stack.Screen name="Tutorial" component={TutorialScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
              <Stack.Screen name="ActivityType" component={ActivityTypeScreen} options={{ title: "START" }} />
              <Stack.Screen name="LiveActivity" component={LiveActivityScreen} options={{ headerShown: false }} />
              <Stack.Screen name="PostActivitySummary" component={PostActivitySummaryScreen} options={{ title: "SUMMARY" }} />
              <Stack.Screen name="TerritoryMap" component={TerritoryMapScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Leaderboards" component={LeaderboardScreen} options={{ title: "BOARD" }} />
              <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: "SETTINGS" }} />
              <Stack.Screen name="Profile" component={ProfileScreen} options={{ headerShown: false }} />
              <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Splits" component={SplitsScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Routes" component={RoutesScreen} options={{ headerShown: false }} />
              <Stack.Screen name="RouteDetail" component={RouteDetailScreen} options={{ title: "ROUTE" }} />
              <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ title: "DATENSCHUTZ" }} />
              <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: "KONTO LÖSCHEN" }} />
              <Stack.Screen name="Friends" component={FriendsScreen} options={{ headerShown: false }} />
              <Stack.Screen name="UserProfile" component={UserProfileScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Diagnostics" component={DiagnosticsScreen} options={{ title: "DIAGNOSTICS" }} />
              <Stack.Screen name="StravaConnect" component={StravaConnectScreen} options={{ headerShown: false }} />
              <Stack.Screen name="RegionsLeaderboard" component={RegionsLeaderboardScreen} options={{ headerShown: false }} />
              <Stack.Screen name="BundeslandBattle" component={BundeslandBattleScreen} options={{ headerShown: false }} />
              <Stack.Screen name="TeamLeaderboard" component={TeamLeaderboardScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Challenges" component={ChallengesScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Rivals" component={RivalsScreen} options={{ headerShown: false }} />
              <Stack.Screen name="RivalDetail" component={RivalDetailScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Stats" component={StatsScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Achievements" component={AchievementsScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Spectator" component={SpectatorScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Groups" component={GroupsScreen} options={{ headerShown: false }} />
              <Stack.Screen name="GroupLobby" component={GroupLobbyScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Recap" component={RecapScreen} options={{ headerShown: false }} />
              <Stack.Screen name="WeeklyRecap" component={WeeklyRecapScreen} options={{ headerShown: false }} />
              <Stack.Screen name="MonthlyRecap" component={MonthlyRecapScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Calendar" component={CalendarScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Inbox" component={InboxScreen} options={{ headerShown: false }} />
              <Stack.Screen name="PrivacyZones" component={PrivacyZonesScreen} options={{ headerShown: false }} />
              <Stack.Screen name="SavedRoutes" component={SavedRoutesScreen} options={{ headerShown: false }} />
              <Stack.Screen name="AdminReports" component={AdminReportsScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Planner" component={PlannerScreen} options={{ headerShown: false }} />
              <Stack.Screen name="UserChallenges" component={UserChallengesScreen} options={{ headerShown: false }} />
              <Stack.Screen name="TrophyRoom" component={TrophyRoomScreen} options={{ headerShown: false }} />
              <Stack.Screen name="Lifetime" component={LifetimeScreen} options={{ headerShown: false }} />
            </>
          )}
        </Stack.Navigator>
        <ChangelogModal />
        <BetaFeedbackOverlay />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
