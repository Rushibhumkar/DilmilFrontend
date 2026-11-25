# Dilmil functionality port

Source: Dating-Appication (ad12fdb plus current call/reel/gift fixes) and Node-Base-v2 (7f42a1c). Ported on 23 November 2026.

## Preserved

Dilmil color palette, typography, navigation, assets, com.dilmil.app identity, existing Firebase/Google client configuration, payout routes, and reel comment editing. No source .env, credentials, uploads, database rows, or production configuration were copied. The source redesign and ui/ theme directory were not imported.

## Functionality migrated

- Device-token registration on login/reconnect/token refresh with Dilmil project validation and shared-device token reassignment.
- Background push entry, Android incoming-call channel, expiring call state, notification-open recovery, accept/reject cleanup, signaling/ICE queuing, and timeout handling.
- Real camera/microphone track toggles, peer media-state updates, default speaker audio, speaker/earpiece switch, and audio-session cleanup.
- One message push per recipient and foreground/background delivery selection; duplicate local message persistence removed.
- Transactional, authenticated gift transfers with single-connection locking, concurrency checks, rollback, sender validation, and clear error codes. Frontend submission guard prevents rapid duplicate taps. Reel callbacks notify chat without a second transfer. Expected insufficient balance remains in the picker without the red developer error overlay.
- Normalized chat read ticks. Reel playback pauses/resumes adjacent pages without unloading; exact viewport paging and shared sound switch. Dilmil overlays and comment-editing remain.
- Complete swipe details can scroll; thumbnails use the backend's 4:3 frame without cropping. These are usability corrections, not a copy of the source visual design.
- Source database-unavailable responses, media fallbacks, optional account-deletion handler/tools, search fixes, and reduced routine/payload logging.
- Dilmil-only payout helpers/routes retained. PM2 uses one fork because call state is held in memory.

## Local Android setup

Frontend .env.local points both API and socket to http://127.0.0.1:5012. The existing tracked .env is left intact. Never deploy these local URLs as production endpoints.

1. In DilmilBackend, verify this application's own DB configuration in .env. Do not reuse another application's database unintentionally. Run npm run start:local (port 5012).
2. With the Android phone connected, run adb reverse tcp:5012 tcp:5012.
3. In DilmilFrontend, run npx expo run:android --device. A native rebuild is required for the speaker-routing module.

The backend is not started automatically, and no production database was contacted for these checks.

## Production and Firebase still required

The public Dilmil API is not deployed by this change. Set backend PUBLIC_API_BASE_URL (or explicit PAYMENT_CALLBACK_URL/PAYOUT_CALLBACK_URL) to Dilmil's own HTTPS URL for payment callbacks; payment initiation returns PAYMENT_NOT_CONFIGURED until its callback is configured, instead of using Luvnest's callback. Provision a separate service/domain, point the Dilmil database configuration at its intended database, and set both EXPO_PUBLIC_API_BASE_URL and EXPO_PUBLIC_API_SOCKET_URL to its HTTPS endpoint before building a release. The release build guard rejects local/Luvnest/placeholder URLs. Use npm run android:release with those environment variables exported; EXPO_NO_DOTENV=1 prevents local .env files from overriding them.

Android Firebase configuration now identifies the replacement project dilmil-5e1f5. The existing iOS plist still identifies the old project dilmilapp-2026; download the replacement iOS plist before building iOS. Check access to that project in Firebase Console before creating another project. For server push, configure FIREBASE_PROJECT_ID=dilmil-5e1f5 and GOOGLE_APPLICATION_CREDENTIALS as the absolute path to that project's private Admin service-account JSON outside the repository. Do not put a service-account key in the frontend or commit it. .env.firebase.example contains names/placeholders only. No private key was created or copied.

If a replacement Firebase project is required, update the native Android/iOS configuration, Google sign-in client configuration, and backend project setting together, then rebuild and refresh device tokens. Existing native config files alone do not prove account access or functioning server credentials.

Account deletion is opt-in using ACCOUNT_DELETION_ENABLED=true after scripts/account-deletion.sql is reviewed/applied to Dilmil's database. No migration or deletion command has been executed.

## Verification

- npm run test:functionality in each repository: 8 frontend + 9 backend mock-only regression tests; no real coin transfer, push, database write, or call to another user.
- Android production JS export: passed.
- Android assembleDebug: passed, including InCallManager autolinking and Dilmil Firebase configuration.
- TypeScript baseline: 81 existing diagnostics before, 77 after; no new diagnostic categories introduced. Remaining pre-existing type errors mean typecheck does not pass cleanly.
- Lint comparison on changed frontend files: 42 pre-existing errors before, 41 after, no new error signatures; lint is not clean.
- Release guard: verified that a release task rejects local API/socket URLs before producing an AAB.
- Backend JavaScript syntax checks: passed.
- UI preservation: modal, gift picker, message item, chat screen, and chat footer StyleSheet blocks match their pre-port versions. No shared redesign tokens/assets copied.
- Actual two-device calls, speaker routes, closed-app push, live payments, production deployment, and iOS builds remain unverified. Background calls use the source notification-and-tap flow; native OS full-screen incoming-call UI is not added by this port.

Android Firebase migration: both google-services.json copies synchronized with project dilmil-5e1f5. Server Admin credentials remain to be configured. The downloaded config has no OAuth clients yet; Google sign-in configuration has not been switched to the new project.
