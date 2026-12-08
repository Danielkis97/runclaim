import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { registerPushToken } from "./pushApi";
import { useUserStore } from "../store/userStore";

// Web doesn't ship Expo push; the function becomes a no-op so we don't
// have to guard at every call site.
const NOTIFICATIONS_SUPPORTED = Platform.OS === "ios" || Platform.OS === "android";

let configured = false;

function configure() {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const muted = isInQuietHours() && !isHighPriority(notification);
      return {
        shouldShowAlert: !muted,
        shouldShowBanner: !muted,
        shouldShowList: true, // keep in notification list even when muted
        shouldPlaySound: !muted,
        shouldSetBadge: false,
      };
    },
  });
}

function isHighPriority(notification: { request: { content: { data?: { category?: string } } } }): boolean {
  // Territory attacks bypass quiet hours so the runner can still react
  // before their cells decay.
  return notification.request.content?.data?.category === "territory_attack";
}

function isInQuietHours(): boolean {
  const { quietHoursStart, quietHoursEnd } = useUserStore.getState().user;
  if (!quietHoursStart || !quietHoursEnd) return false;
  const now = new Date();
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const start = parseHHMM(quietHoursStart);
  const end = parseHHMM(quietHoursEnd);
  if (start === null || end === null) return false;
  if (start <= end) return minutesNow >= start && minutesNow < end;
  // Window crosses midnight (e.g. 22:00 -> 07:00).
  return minutesNow >= start || minutesNow < end;
}

function parseHHMM(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

// Returns true when a token was successfully registered with the backend.
// Used by AppNavigator to wire registration to login state.
export async function setupAndRegisterPush(): Promise<boolean> {
  if (!NOTIFICATIONS_SUPPORTED) return false;
  configure();
  if (!Device.isDevice) {
    // Push notifications don't deliver in iOS simulators / Android emulators;
    // skip silently to keep the dev console clean.
    return false;
  }

  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
  }
  if (status !== "granted") return false;

  // Android channel for the high-priority territory-attack alerts. Other
  // channels are created lazily by Expo when a push with channelId arrives.
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("territory_attack", {
      name: "Territorium-Angriffe",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF6B1A",
    });
    await Notifications.setNotificationChannelAsync("achievement", {
      name: "Achievements",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  try {
    const tokenInfo = await Notifications.getExpoPushTokenAsync();
    await registerPushToken(tokenInfo.data);
    return true;
  } catch {
    return false;
  }
}
