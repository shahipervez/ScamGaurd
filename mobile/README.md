# ScamGuard phone app

Expo (React Native, TypeScript). It uses the same API, colours, icons and words as the site.

## Run it

Start the API and the site first (see the main README). Then:

```
cd mobile
npm install
npx expo start
```

Press `w` for a browser, or scan the code with a phone on the same Wi-Fi. With Docker, first set `WEB_BIND=0.0.0.0` in `.env`, so the phone can reach the site. "Share to ScamGuard" and phone alerts need a real build, because Expo Go cannot add a share target.

## Check it

```
npm run typecheck
npm test
npm run emergency     # copy the newest emergency steps into the app (the API must be running)
```

## Build it

You need a free [Expo account](https://expo.dev/signup). The Free plan has [15 Android and 15 iOS builds a month](https://expo.dev/pricing) (read on 25 December 2026).

```
npx eas-cli login
npx eas-cli init                              # adds the project ID that phone alerts need
npx eas-cli env:create --name EXPO_PUBLIC_SITE_URL --value https://your-site.example --environment preview --visibility plaintext
npx eas-cli build --profile preview --platform android
```

The preview build gives an APK that you can install directly. Do the same with `--environment production` before a store build.

- **Phone alerts on Android** need a Firebase project and its FCM V1 key, uploaded with `npx eas-cli credentials`. Until then the app says alerts are not connected.
- **iPhone** builds for real devices need a paid Apple Developer account.
- **Google Play:** a personal account made after 13 November 2023 must first run a [closed test with 12 people for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465).
- **Windows:** `npx expo prebuild` hung on Windows with Expo SDK 58 when we tried it. EAS builds run on Linux or macOS and do not use it on your computer.

Store text is in [store/listing.md](store/listing.md). Privacy answers are in [store/privacy-checklist.md](store/privacy-checklist.md).

## Rules for this app

- Never use `useIncomingShare()`. It opens the shared link from the victim's phone, which tells the scammer that someone clicked. Read `getSharedPayloads()` instead.
- No SMS, call log or contacts permission in version 1. Caller warnings are in [the roadmap](../docs/ROADMAP.md).
