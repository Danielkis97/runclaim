# Health App / Watch Integration

Service `apps/mobile/src/services/healthSync.ts` is the single integration
point for Apple Health (iOS) and Google Health Connect (Android). It works
in three modes:

| Build | Behaviour |
|---|---|
| **Expo Go / Web** | Methods return `status: "unavailable"` — the UI shows "Benötigt einen EAS Dev Build". Nothing crashes. |
| **EAS Dev Build (iOS)** | Real Apple HealthKit via `react-native-health`. |
| **EAS Dev Build (Android)** | Real Google Health Connect via `react-native-health-connect`. |

The wrapper exposes:

- `getHealthStatus()` — `unavailable` / `not_connected` / `connected` / `denied`
- `connectHealth()` — kicks off the platform-native permission flow
- `syncActivityToHealth(activity)` — write a finished RunClaim activity into Health
- `importPastActivitiesFromHealth()` — pull past workouts back into RunClaim

## Why no real native code yet

Both libraries are native modules. They cannot be loaded by Expo Go (which
ships a fixed binary). To use them we either need an EAS Dev Build or a
local prebuild. Since this MVP is still being iterated in Expo Go, the
service is stubbed with TODO comments at every TODO point and returns
`unavailable` at runtime.

## Switching to a real build

```powershell
cd apps/mobile
npx expo install react-native-health react-native-health-connect
```

### app.json (iOS — Apple Health)

```json
{
  "expo": {
    "ios": {
      "entitlements": {
        "com.apple.developer.healthkit": true,
        "com.apple.developer.healthkit.access": []
      },
      "infoPlist": {
        "NSHealthShareUsageDescription": "RunClaim reads your workouts and heart rate to enrich activity stats.",
        "NSHealthUpdateUsageDescription": "RunClaim writes finished runs into Apple Health so they appear in the Health app and on your Apple Watch."
      }
    }
  }
}
```

### app.json (Android — Health Connect)

```json
{
  "expo": {
    "android": {
      "permissions": [
        "android.permission.health.READ_DISTANCE",
        "android.permission.health.READ_EXERCISE",
        "android.permission.health.READ_HEART_RATE",
        "android.permission.health.WRITE_EXERCISE",
        "android.permission.health.WRITE_DISTANCE"
      ]
    }
  }
}
```

### Prebuild + build

```powershell
npx expo prebuild
eas build --profile development --platform ios
eas build --profile development --platform android
```

Then swap the TODO sections in `healthSync.ts` with the real library calls.

## Smart Watch coverage

`react-native-health` reads everything in Apple Health, which already
aggregates data from Apple Watch and any other paired wearable (Garmin,
Polar, Whoop) via their own Health-write integrations. Likewise
`react-native-health-connect` aggregates from Google Fit, Garmin, etc. on
Android. We get smartwatch coverage for free — no separate watch app
needed for the MVP. A native watchOS / Wear OS companion app would be a
much bigger project (months) and is left out of scope.

## Open questions

- HR-during-run requires a streaming subscription to HealthKit's anchored
  query (iOS). Plan it as a Phase 2 once the WRITE path is proven.
- Importing past activities needs an `/activities/import` endpoint on the
  backend that trusts the Health-signed timestamps and skips the
  anti-cheat path. Otherwise old data will fail the GPS-quality bar.
