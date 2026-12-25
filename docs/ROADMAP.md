# Roadmap

Not built yet. Each item says what must be true first.

## Caller warnings

Show "2 reports" while an unknown number is ringing.

**Why it is not in version 1.** It needs trust that a new app has not earned, and enough approved reports to be useful. A wrong label harms a real person.

**The way we would build it**

- **Android:** a [CallScreeningService](https://developer.android.com/reference/kotlin/android/telecom/CallScreeningService). The person chooses ScamGuard as their caller ID app. Android gives the service the number and it must answer within 5 seconds. Aim to use this without SMS or call log permission.
- **iPhone:** a Call Directory extension, which loads a list of numbers onto the phone. We have not checked Apple's current rules for this. Do that first.
- Look numbers up on the phone, from a list of hashes. Never send the server a record of who calls whom.

**Store policy (Google Play, read on 25 December 2026)**

- SMS and call log permissions are restricted. Normally only the default SMS, phone or assistant app may ask. [Policy](https://support.google.com/googleplay/android-developer/answer/10208820)
- "Caller ID, spam detection, and/or spam blocking" is a listed exception for some of them. Google decides, calls it temporary, and grants it only when there is no other way.
- It needs the Permissions Declaration Form, and caller ID must be a main feature shown in the listing.
- Reading SMS to stop phishing needs a proven record of protecting people. A new app should not expect approval.
- User Data and Spyware policies also apply: a privacy policy, a clear notice before asking, and no other use of the data.

**Our own rules would still apply:** exact match, 2 or more independent approved reports, 12 month expiry, "Reported" and never "scammer", and a way to dispute.

## Other ideas

| Idea | First |
|---|---|
| Bengali text in screenshots on the phone itself | Test how well it reads on cheap phones |
| Widget with one "Check" button | Version 1 in real use |
| Links to 16247 and other wallets' own report forms | A written agreement with each company |
| More of the interface in Bangla | A native speaker to check it |
| Public Facebook Page posts | Meta App Review, see [SOURCES.md](SOURCES.md) |
