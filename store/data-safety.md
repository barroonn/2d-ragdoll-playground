# Store Privacy & Rating Answers

Copy-paste answers for Google Play's Data safety form, Apple's App Privacy
"Privacy Nutrition Label", and the age-rating questionnaires, matched to what
the shipped build actually does. Re-check them if you add ads, analytics, cloud
saves, or a native wrapper that changes permissions.

---

## 1. Google Play — Data safety

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **No** |
| Is all of the user data collected by your app encrypted in transit? | N/A (no data collected) — the form skips this if the first answer is No |
| Do you provide a way for users to request that their data be deleted? | No data collected; all data is stored on-device and can be erased in-app via Settings → Reset progress (the form accepts "No" with the on-device note) |
| Does your app allow users to create accounts? | **No** |
| Is your app designed for children? | See "Target audience" below |

**Data types to leave unchecked:** Location, Personal info, Financial info,
Health & fitness, Messages, Photos & videos, Audio, Files & docs, Calendar,
Contacts, App activity, Web browsing, App info & performance, Device or other
IDs. None of these are accessed, collected, or shared.

**Notes for the reviewer / declaration:**
- Progress is stored only in local storage on the device
  (`2d-ragdoll-playground-save-v1`). It is not transmitted off-device.
- No third-party SDKs, no ad SDK, no analytics SDK are included.
- The app contains no ads and no in-app purchases.

### Target audience & content

| Item | Recommendation |
|---|---|
| Target age group | **13+ / general audience.** The gameplay is cartoon slapstick, but it is designed and listed for a general audience. Do not select "Under 13" target groups unless you are prepared for Families policy review (then "Does your app contain ads?" = No and "Is your app designed for children?" = Yes). |
| Ads | No |
| In-app purchases | No |
| App access | All content is available without login — no special instructions needed |
| Government app / financial features / health | No |

### Content rating (IARC questionnaire — Play & App Store)

Answer to the best fit; the result is typically **ESRB E10+ / PEGI 7 / USK 6**
for cartoon violence, with "No" on everything else:

| Question | Answer |
|---|---|
| Violence — realistic | No |
| Violence — cartoon / fantasy | **Yes** — slapstick hits, falls, explosions with cartoon stars and smoke; characters are ragdoll dummies that are never destroyed and show only bandages |
| Blood / gore | No |
| Sexuality / nudity | No |
| Profanity / crude humour | No |
| Drugs / alcohol / tobacco | No |
| Gambling / simulated gambling | No — the Mystery Crate is bought only with in-game coins earned by playing; it cannot be bought with real money and pays out no real-world value |
| User-generated content / chat / social | No |
| Sharing of location | No |
| Digital purchases | No |
| Internet / web browsing | No (web build is a self-contained app shell; native wrapper has no browser) |

---

## 2. Apple App Store — App Privacy

In App Store Connect → **App Privacy → Get Started**:

1. "Do you or your third-party partners collect data from this app?" → **No**.
2. No data types are selected; the privacy label shows **"Data Not Collected"**.
3. "Privacy Policy URL" → the public URL where you host
   `store/privacy-policy.md`.
4. "Data used to track you" and "Data linked to you" remain empty.
5. SKAdNetwork / ATT prompt: not used. Do **not** add `NSUserTrackingUsageDescription`
   to `Info.plist`.

### Age rating (Apple, 2022+ questionnaire)

| Question | Answer |
|---|---|
| Cartoon or fantasy violence | **Infrequent / Mild** (slapstick hits, explosions, cartoon dummies) |
| Realistic violence, horror, sexual content, nudity, profanity, drugs, gambling | None |
| Medical / treatment information | None |
| User-generated content, messaging, advertising | None |
| In-app purchases / web access / unrestricted web | None |

Expected result: **9+** (or 7+ depending on territory) with no additional
descriptors. If you later add a real-money store, update this and App Privacy.

---

## 3. What to do if the build changes

Re-answer both forms if any of the following are added:

- ads, analytics, crash reporting, attribution, or any third-party SDK
- cloud saves, leaderboards, accounts, or social features
- real-money purchases (the Mystery Crate is strictly coin-only)
- a native wrapper that adds permissions beyond vibration/network
- an update that sends any data off the device

The game currently makes **zero network requests of its own**; all icons,
fonts, scripts, and styles are served from the same origin (or bundled inside
the app shell in a native wrapper).
