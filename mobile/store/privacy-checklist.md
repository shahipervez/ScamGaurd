# Privacy checklist

What version 1 of the app really does. Use it to fill in Google Play "Data safety" and Apple "App Privacy". Read it again before each release. The privacy policy itself is a draft for a Bangladeshi lawyer.

## What leaves the phone

| Data | When | Kept? | Optional? |
|---|---|---|---|
| Text, link or number being checked | You tap Check, or share something | No, unless you report it | Yes |
| Screenshot being checked | You choose or share one. The app makes a new copy first, which drops location and camera details | No, unless you report it | Yes |
| Phone alert address (Expo push token), district, kinds of scam | You turn on alerts | Until you stop alerts | Yes |
| Username and password | You create an account | Until you delete the account. The password is stored only as a hash | Yes, needed only for the family guardian |
| Questions to a guardian | You ask one | Encrypted, deleted after 30 days | Yes |

Alerts pass through Expo's push service and Google or Apple. Family alerts never contain the message.

## What stays on the phone

Saved stories, emergency progress (one day, and never for "Someone is threatening me"), chosen language, and the sign-in token (in the phone's secure storage). Android backup is off.

## Not collected

SMS, call history, contacts, location, microphone, advertising ID, analytics, crash reports.

## Permissions

| Permission | Why | If refused |
|---|---|---|
| Camera | Read a QR code. No picture is kept | Everything else works |
| Notifications | Alerts you chose. Asked only when you turn them on | Alerts can be read in the app |
| Internet | Check, stories, alerts | Emergency steps still open |

SMS, call log, contacts, phone state, location, storage, media and advertising ID are blocked in `app.json`. `tests/rules.test.ts` fails if someone adds one.

## Before each release

- [ ] `npm test` passes
- [ ] The built app's permission list matches the table above (Play Console, App bundle explorer)
- [ ] Data safety and App Privacy answers match the first table
- [ ] Privacy policy address opens and names the app
- [ ] Account deletion works in the app **and** on the web at `/account`. [Google Play requires both](https://support.google.com/googleplay/android-developer/answer/13327111)
- [ ] The site uses HTTPS
- [ ] Moderation can answer reports. The app shows stories written by the public
- [ ] Emergency phone numbers were checked again, then `npm run emergency`
