# Beta Test Plan

Use physical devices and a development build for background tracking tests.

`localhost` on a physical phone points to the phone, not the development PC. Use `EXPO_PUBLIC_API_BASE_URL=http://YOUR_PC_LAN_IP:8000` and allow Windows Firewall inbound TCP `8000`.

Links:

- `docs/beta-build-checklist.md`
- `docs/beta-issue-taxonomy.md`
- `docs/beta-run-template.md`
- `docs/trace-replay.md`

Minimum: 2 devices and 10 activities.

Target: 5 devices and 30-50 activities.

## Matrix

Devices:

- Android physical device
- iOS physical device if available

Routes:

1. short walk loop
2. normal walk loop
3. jog loop
4. open A-to-B route
5. out-and-back route
6. park irregular loop
7. city block loop
8. bad GPS area if available
9. screen locked route
10. app switched/background route
11. pause/resume route
12. recovery/reopen route

## Result Template

- Device:
- OS version:
- Build type: Expo Go / development build / production build
- API URL:
- Tracking profile:
- Foreground permission:
- Background permission:
- Battery saver status:
- Expected result: valid_capture / valid_activity_no_capture / invalid_for_capture
- Actual result:
- Backend anti-cheat label:
- Point count:
- Distance difference vs manual estimate:
- Notes:
- Pass/fail: [ ]

## Acceptance Criteria

- Foreground walk loop should capture.
- Locked-screen walk should keep tracking in development build.
- Open route should not capture.
- Out-and-back should not create fake zone.
- Pause should not add large fake distance.
- Backend unavailable should not lose local activity.
- Recovery prompt should appear after app reload with active session.
- Expo Go results do not prove locked-screen/background tracking reliability.

## Phase 11 Minimum Test Set

1. Android foreground walk loop. Expected: `valid_capture`.
2. Android locked-screen walk loop. Expected: `valid_capture`.
3. Android app-switch walk/jog. Expected: `valid_capture` if loop closed.
4. Android open A-to-B. Expected: `valid_activity_no_capture`.
5. Android out-and-back. Expected: `valid_activity_no_capture`.
6. Android pause/resume. Expected: no huge fake distance.
7. Android backend unavailable. Expected: activity remains local, later analysis works.

Optional:

8. iOS foreground walk loop.
9. iOS locked-screen walk loop.
10. poor GPS area.
11. park irregular loop.
12. city block loop.

For each test: export trace, store privately, add expected outcome manifest entry, generate beta report, summarize reports, classify issues, and create calibration candidate if needed.
