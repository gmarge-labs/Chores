# ChoreHeroes — Documentation & Debugging Runbook

A reference for the v2 React app, the Cloud Functions backend, and how to diagnose issues in production.

---

## 1. What the app does

ChoreHeroes is a family chore tracker. Parents create chores; kids mark them done; parents approve; points are awarded; kids spend points on rewards. Two paid tiers:

- **Pro** ($4.99/mo) — full app for the family
- **Pro + Voice** ($9.99/mo) — adds Home Assistant voice announcements

14-day free trial, no credit card required to start.

---

## 2. Architecture at a glance

```
                           Browsers
                              ↓
┌──────────────────┐    ┌──────────────────┐
│  GitHub Pages    │    │  Firebase Hosting│
│  choreheroes.app │    │ chores-c605d.    │
│   (production)   │    │     web.app      │
│   gh-pages       │    │    (staging)     │
└────────┬─────────┘    └────────┬─────────┘
         │                       │
         └────────────┬──────────┘
                      ↓
            ┌─────────────────────┐
            │  React + Vite SPA   │
            │   (same bundle)     │
            └─────────┬───────────┘
                      ↓
   ┌──────────────────┼─────────────────────┐
   ↓                  ↓                     ↓
┌────────────┐  ┌────────────┐    ┌──────────────────┐
│  Firebase  │  │  Firestore │    │  Cloud Functions │
│   Auth     │  │            │    │   (chores-c605d) │
└────────────┘  └─────┬──────┘    └────────┬─────────┘
                      │                    │
                      │      ┌─────────────┼──────────────┐
                      │      ↓             ↓              ↓
                      │   ┌──────┐  ┌──────────┐  ┌──────────┐
                      │   │Stripe│  │  Resend  │  │ HomeAssist│
                      │   │      │  │  (email) │  │ (webhook) │
                      │   └──────┘  └──────────┘  └──────────┘
                      ↓
              real-time onSnapshot
              (cross-device sync)
```

- **Project**: `chores-c605d` (Firebase project ID)
- **Production URL**: https://choreheroes.app (served by GitHub Pages, repo `gmarge-labs/Chores`, branch `gh-pages`)
- **Staging URL**: https://chores-c605d.web.app (Firebase Hosting)
- Both URLs serve the SAME compiled bundle pointing at the SAME Firestore project. Staging is the latest build; production lags by however long since the last `gh-pages` push.

---

## 3. Tech stack

| Layer | What |
|---|---|
| Frontend | React 19 + Vite + React Router |
| Auth | Firebase Auth (email/password + custom tokens for kids) |
| Database | Firestore (per-family doc + subcollections, real-time `onSnapshot`) |
| Functions | Firebase Cloud Functions v2 (Node.js 24) |
| Email | Resend (transactional + lifecycle) |
| Payments | Stripe Checkout + Customer Portal |
| Voice | Home Assistant via webhook (tier 2 only) |
| Analytics | Firebase Analytics + Performance |
| Hosting | GitHub Pages (production), Firebase Hosting (staging) |

---

## 4. Project structure

### Web app (`/Users/halima/Documents/Playground/choreheroes-v2`)

```
choreheroes-v2/
├── public/
│   ├── CNAME                  # choreheroes.app, copied to dist on build
│   ├── 404.html               # SPA redirect shim for GitHub Pages
│   ├── manifest.webmanifest   # PWA manifest
│   ├── sw.js                  # Service worker
│   ├── privacy.html, terms.html, icons/
├── src/
│   ├── main.jsx               # entry; registers SW in production
│   ├── App.jsx                # routes + RoleGuard
│   ├── firebase/
│   │   ├── config.js          # Firebase init (auth, db, perf, analytics)
│   │   ├── claims.js          # ensureParentClaims() helper
│   │   ├── email.js           # sendVerificationLink, sendPinResetLink
│   │   ├── account.js         # deleteFamily helper
│   │   └── stripe.js          # STRIPE_TIERS, startStripeCheckout, openSubscriptionPortal
│   ├── context/
│   │   ├── AuthContext.jsx    # Firebase user + session
│   │   ├── FamilyContext.jsx  # family doc + kids + tasks (real-time)
│   │   └── LibrariesContext.jsx  # task/reward/penalty libraries + quest
│   ├── components/
│   │   ├── auth/              # Landing, Login, CreateAccount, ForgotPin, AuthAction, VerifyEmailScreen, TrialExpiredScreen
│   │   ├── parent/            # FamilyDashboard, KidDetail, SettingsModal, AddTaskModal, ReportsModal, PricingModal, OnboardingWizard, DashboardTour, KidCard, SettingsPanel
│   │   ├── kid/               # KidDashboard, KidLogin, KidDashboardTour
│   │   └── shared/            # Background, Button, RainbowTitle, icons
│   └── util/
│       ├── plan.js            # planStatus, isTrialExpired
│       ├── accentPalette.js   # canonical 30-color palette
│       ├── analytics.js       # trackEvent helper
│       └── errorReporting.js  # global error capture
├── firestore.rules            # security rules (deployed via firebase CLI)
├── firebase.json              # hosting + rules deploy config
├── .firebaserc                # default project = chores-c605d
└── vite.config.js
```

### Cloud Functions (`/Users/halima/chores-functions`)

```
chores-functions/
├── functions/
│   ├── index.js               # all Cloud Functions (single file)
│   ├── createPortalSession.js # Stripe Customer Portal
│   └── package.json
├── firebase.json
└── .firebaserc                # default project = chores-c605d
```

---

## 5. Firestore data model

```
/families/{familyId}                          # public-readable for parent-login lookup
  • ownerUid, parentEmail, parentEmailLower, parentName, familyName
  • kidIds: [...]
  • trialStartDate (ISO), isPro, proTier ("tier2"|null), isTester
  • stripeCustomerId, stripeSubscriptionId, subscriptionEndsAt (ISO)
  • welcomeEmailSentAt, day3NudgeSentAt, trialReminderSentAt (lifecycle)
  • emailDeliveryIssue, emailDeliveryIssueAt (set by Resend webhook)
  • emailNotifications (boolean, default true) — controls task-done emails
  • haWebhookUrl, haTemplates, haQuietHours, timezone (tier-2 only)
  • heroThresholds, hideRanksFromKids
  • createdAt (ISO)

  /kids/{kidId}                               # public-readable (anon kid-login flow)
    • name, accentColour
    • points, lifetimePointsEarned, lifetimePointsLost, lifetimeTasksCompleted
    • pointsPerDollarReward, dollarRewardValue
    • claims: [{rewardId, name, emoji, cost, claimedAt, status}]
    • notifications: [{id, kind: "bonus"|"penalty", reason, points, ts, seen}] (capped 20)
    • lastSeenRankKey, kidTourDone

  /kid_secrets/{kidId}                        # PIN ONLY — parent or self read
    • pin (4 digits)

  /tasks/{taskId}                             # members only
    • kidId, title, emoji, meta, points
    • schedule: "daily"|"weekly"|"one-time"
    • status: "due"|"awaiting"|"completed"
    • createdAt, lastResetAt

  /libraries/main                             # members only
    • taskLibrary, bonusLibrary, rewardLibrary, penaltyLibrary

  /quest/main                                 # members only
    • active: {id, title, emoji, description, goal, contributions, createdAt}
    • history: [...]

/email_events/{eventId}                       # admin-only (Resend webhook)
  • type, to, subject, messageId, createdAt, raw
```

**Security rules** (`firestore.rules`):
- Family doc: any authed user can read; parent can update/delete; create only if `ownerUid == auth.uid`
- `kids/`: any authed user can read (avatar grid); members can write
- `kid_secrets/`: parent OR matching kid (via `auth.token.kidId`) can read; members can write
- All other subcollections: members only

Custom claims `{familyId, role}` minted by `setParentClaims` (parents) and `kidLogin` (kids).

---

## 6. Auth flows

### Parent

1. **Sign up** (`/create`): typed email + PIN → `createUserWithEmailAndPassword(auth, email, syntheticPassword)` where `syntheticPassword = "chores::" + email + "::" + pin + "::v1"`.
2. Family doc written to `/families/{id}` with `ownerUid = auth.uid`.
3. `setParentClaims` Cloud Function called → mints `{familyId, role: "parent"}` claim.
4. `getIdToken(true)` to refresh — subcollection writes now pass `isMember(familyId)` rule.
5. Verification email sent via `sendVerificationLink` Cloud Function (Resend).

### Kid

1. **Device setup**: parent's phone/tablet sets `localStorage.ch_device_familyId = familyId` (currently happens after first parent login from same device).
2. **Login** (`/kid-login`): KidLogin reads `ch_device_familyId`, fetches `/families/{id}/kids` (public-readable). Kid taps avatar.
3. PIN pad → `kidLogin` Cloud Function: validates PIN against `/families/{id}/kid_secrets/{kidId}.pin` (legacy fallback to `kid.pin`).
4. Function returns a custom token with claims `{familyId, role: "kid", kidId}`.
5. `signInWithCustomToken(auth, customToken)` → kid auth context active.

### Trial / paywall

`App.jsx` `RoleGuard` reads `family.trialStartDate`. If 14 days elapsed AND `!isPro` AND `!isTester`, renders `TrialExpiredScreen` instead of the requested route. Logic in `src/util/plan.js`.

`isTester: true` bypasses all paywalls (used for Halima's own family + internal testers).

---

## 7. Cloud Functions

All in `/Users/halima/chores-functions/functions/index.js`:

| Function | Trigger | Purpose |
|---|---|---|
| `setParentClaims` | onCall | Mints `{familyId, role: "parent"}` claim after parent signup. Verifies `auth.uid == family.ownerUid` (with one-shot legacy backfill if `ownerUid` missing). |
| `kidLogin` | onRequest | Validates kid PIN against `kid_secrets/{kidId}`, returns custom auth token. |
| `deleteFamily` | onCall | Parent-initiated wipe. Recursively deletes all subcollections + family doc. |
| `sendVerificationLink` | onRequest | Generates Firebase email-verification link, posts to Resend. |
| `sendPasswordResetLink` | onRequest | Generates Firebase password-reset link (preserves synthetic-password format), posts to Resend. |
| `onFamilyCreated` | Firestore onCreate | Sends welcome email. Stamps `welcomeEmailSentAt`. |
| `lifecycleEmails` | onSchedule (daily 9am ET) | Day-3 nudge + trial-expiry reminder. Idempotent via `*SentAt` fields. |
| `onTaskStatusChange` | Firestore onUpdate `/tasks/{id}` | due→awaiting fires HA (tier 2/tester only) + email-to-parent (all families, gated by `family.emailNotifications`); awaiting→completed fires HA only. |
| `onKidUpdate` | Firestore onUpdate `/kids/{id}` | Diffs `notifications` array; fires HA on new bonus/penalty entries. |
| `taskReminders` | onSchedule (every 1m) | Per-family time-of-day reminders for `due` tasks. Uses each family's timezone. |
| `stripeWebhook` | onRequest | Stripe events → updates `family.isPro`, `proTier`, `subscriptionEndsAt`, etc. |
| `createCheckoutSession` | onRequest | Returns Stripe Checkout URL for tier1/tier2. |
| `createPortalSession` | onRequest | Returns Stripe Customer Portal URL. |
| `cancelSubscription` | onRequest | Sets cancel-at-period-end on the active subscription. |
| `resendWebhook` | onRequest | Resend bounce/complaint events → logs to `/email_events`, flags family doc. |
| `logError` | onRequest | Client error reporting endpoint. |

`announceToHA(url, msg, schedule)` is the single exit for HA announcements — quiet-hours guard lives inside it. All HA triggers route through this.

`getFamilyAnnouncementConfig(familyId)` gates HA on `proTier === "tier2" || isTester === true`.

---

## 8. Deploying

### Web app (production)

```bash
cd /Users/halima/Documents/Playground/choreheroes-v2

# Build
npm run build

# Stage to Firebase Hosting (chores-c605d.web.app)
firebase deploy --only hosting --project chores-c605d

# Push production (choreheroes.app via GitHub Pages)
git worktree add /tmp/gh-pages-deploy gh-pages
rm -rf /tmp/gh-pages-deploy/*
cp -R dist/. /tmp/gh-pages-deploy/
cd /tmp/gh-pages-deploy
git add -A && git commit -m "Deploy"
git push origin gh-pages
cd -
git worktree remove /tmp/gh-pages-deploy
```

GitHub Pages takes ~60 seconds to rebuild after the push.

### Firestore rules

```bash
cd /Users/halima/Documents/Playground/choreheroes-v2
firebase deploy --only firestore:rules --project chores-c605d
```

### Cloud Functions

```bash
cd /Users/halima/chores-functions

# Deploy specific functions (preferred — faster)
firebase deploy --only functions:onTaskStatusChange,functions:onKidUpdate --project chores-c605d

# Deploy all
firebase deploy --only functions --project chores-c605d
```

---

## 9. Debugging runbook

### "Parent can't log in"

**Symptoms:** Login form rejects credentials.

1. **Check the URL** the user is on (`choreheroes.app` vs cached old `choreheroes-dev.web.app`).
2. **Verify the email** exists in Firebase Console → Authentication → Users.
3. **Synthetic password format** — must match `chores::email::pin::v1` (lowercase email, trimmed pin). If they reset a PIN, the new PIN must be persisted via `confirmPasswordReset` flow which preserves the synthetic format.
4. **Generic "Incorrect email or PIN" error** — by design, doesn't disclose whether email exists. Real error in browser console will say `auth/invalid-credential`, `auth/wrong-password`, or `auth/too-many-requests`.
5. **Locked out from too many tries** → `auth/too-many-requests` → wait 1 hour or reset password.

### "Kid can't log in"

1. **"Ask a parent to set up this device first"** → `localStorage.ch_device_familyId` is missing. Parent must log in on this device first; that handler writes it.
2. **"Wrong PIN, try again!"** repeatedly even though PIN is correct → check `families/{id}/kid_secrets/{kidId}.pin` in Firestore. If missing, the kid PIN was never migrated. Have parent reset PIN via Settings → Edit Profile.
3. **kidLogin Cloud Function 500 error** in Network tab → check Cloud Functions logs:
   ```bash
   gcloud functions logs read kidLogin --gen2 --region us-central1 --limit 50
   ```
   Most common: `iam.serviceAccounts.signBlob denied` — the Compute Engine service account needs `roles/iam.serviceAccountTokenCreator` on itself. Run in Cloud Shell:
   ```bash
   SA=870197245532-compute@developer.gserviceaccount.com
   gcloud iam service-accounts add-iam-policy-binding $SA \
     --member=serviceAccount:$SA --role=roles/iam.serviceAccountTokenCreator
   ```
4. **Anonymous sign-in disabled** → enable in Firebase Console → Authentication → Sign-in method → Anonymous.

### "Tasks not syncing across devices"

1. Check browser console for `[FamilyContext] tasks subscription:` warnings — that's the `onSnapshot` failing.
2. Most common cause: **claims missing**. Run `await auth.currentUser.getIdTokenResult()` in console; check `claims.familyId` matches the family doc ID. If not, call `ensureParentClaims(familyId)` from `src/firebase/claims.js`.
3. If claims are right but reads still fail → Firestore rules issue. Check rules tab for recent denies.
4. **Service worker caching old bundle** → DevTools → Application → Service Workers → Unregister, then hard-refresh.

### "HA announcement didn't fire"

1. **Quiet hours** — check `family.haQuietHours` and `family.timezone`. Default is 19:30–06:00 ET. Check Cloud Functions logs for `HA webhook skipped (quiet hours)`.
2. **Tier gate** — HA only fires for `proTier === "tier2"` OR `isTester === true`. Check the family doc.
3. **Webhook URL** — `family.haWebhookUrl` must be set. Tier-2 families set it via Settings → 🏠 Home Assistant.
4. **Function logs**:
   ```bash
   gcloud functions logs read onTaskStatusChange --gen2 --region us-central1 --limit 50
   gcloud functions logs read onKidUpdate         --gen2 --region us-central1 --limit 50
   gcloud functions logs read taskReminders       --gen2 --region us-central1 --limit 50
   ```
5. **Time-matched reminders not firing** — `taskReminders` parses time from the task's `meta` string (e.g., `"Daily • 8:00 AM"`). If the meta format changes in `AddTaskModal`, `extractTimeFromMeta` silently breaks. Verify `meta` matches the regex `/(\d{1,2}:\d{2}\s*[AP]M)/i`.

### "Email not arriving"

1. **Check `/email_events` collection** in Firestore (the Resend webhook logs every event). Filter `where to == <user_email>` and look for `bounced`, `complained`, `delivered`.
2. **`family.emailDeliveryIssue`** — if set, the address bounced/complained at some point. Probably a typo or mailbox-full. Have user fix the email address.
3. **Resend dashboard** at https://resend.com/emails — search by recipient. Will show the actual SMTP-level status.
4. **`RESEND_API_KEY` rotated/expired** → re-set the secret:
   ```bash
   firebase functions:secrets:set RESEND_API_KEY --project chores-c605d
   firebase deploy --only functions:sendVerificationLink,functions:sendPasswordResetLink,functions:onFamilyCreated,functions:lifecycleEmails,functions:onTaskStatusChange,functions:onKidUpdate,functions:taskReminders --project chores-c605d
   ```
5. **DNS / SPF / DMARC** misconfigured at Namecheap → check Resend domain status. The MX record for `send.choreheroes.app` must point to Resend; SPF + DMARC TXT records must be in place.

### "Stripe checkout fails"

1. Check `family.stripeCustomerId` — should be set after first checkout. If null after a successful purchase, the webhook didn't fire.
2. **`stripeWebhook` log**:
   ```bash
   gcloud functions logs read stripeWebhook --gen2 --region us-central1 --limit 50
   ```
   Look for `Webhook signature error` (means `STRIPE_WEBHOOK_SECRET` is wrong) or `event.type`-not-handled.
3. **Webhook URL** in Stripe Dashboard → Developers → Webhooks must be `https://stripewebhook-46ts3b3oxa-uc.a.run.app` (or whatever the function URL is — check `gcloud functions describe stripeWebhook`).
4. **Test mode vs live mode** mismatch — `STRIPE_SECRET_KEY` and the dashboard's webhook secret must both be live (or both test).

### "Page won't load on a new device" (NXDOMAIN)

1. **`www.choreheroes.app`** doesn't have DNS → use the apex `choreheroes.app` instead, OR add CNAME `www → gmarge-labs.github.io` at Namecheap.
2. **DNS server filtering** (corporate VPN, Pi-hole) — try cell data or another network.
3. **Old bookmark** → confirm URL.

### "It worked yesterday, broken today" (stale service worker)

The v2 SW migration installs a one-shot script in `index.html` that unregisters legacy service workers on first visit. If a user is stuck on the old shell:
1. DevTools → Application → Service Workers → **Unregister**.
2. Application → Storage → **Clear site data**.
3. Hard-refresh.

After that, the in-page bootstrap script writes `localStorage.ch_sw_migrated_v2 = "1"` so it never runs the unregister-and-reload again.

### "Firestore permission denied"

1. Almost always missing claims. Open browser console:
   ```javascript
   const tok = await firebase.auth().currentUser.getIdTokenResult();
   console.log(tok.claims);  // expect {familyId, role: "parent" | "kid", kidId?}
   ```
2. If claims are missing/stale, force-refresh: `await firebase.auth().currentUser.getIdToken(true)`.
3. If claims are right but a specific path still denies, check `firestore.rules` for that path's match block.
4. Test rules in Firebase Console → Firestore → Rules → Playground.

### "Performance feels slow"

1. **Firebase Console → Performance → Dashboard** — page-load times by URL. p75 should be under 3s.
2. **Network panel in DevTools** — look for the `firebase-*.js` chunk size; if it's >400KB consider lazy-loading rarely-used Firebase modules.
3. **Slow Firestore reads** — check Console → Firestore → Usage. Verify rules aren't doing expensive get() calls.

---

## 10. Useful commands

```bash
# ── Web app ──
npm run dev                                       # Vite dev server at localhost:5173
npm run build                                     # → dist/

# ── Firebase ──
firebase login                                    # one-time auth
firebase projects:list                            # see all projects
firebase use chores-c605d                         # switch active project

# ── Functions logs (recent 50, with timestamps) ──
gcloud functions logs read FUNCTION_NAME --gen2 --region us-central1 --limit 50 --project chores-c605d

# ── Stream live logs ──
gcloud functions logs tail FUNCTION_NAME --gen2 --region us-central1 --project chores-c605d

# ── Manually trigger a scheduled function (for testing) ──
gcloud scheduler jobs run firebase-schedule-FUNCTIONNAME-us-central1 --location us-central1 --project chores-c605d

# ── Set / rotate a secret ──
firebase functions:secrets:set RESEND_API_KEY --project chores-c605d

# ── Inspect a family doc (gcloud auth required) ──
gcloud firestore documents describe families/FAMILY_ID --project chores-c605d

# ── Deploy specific functions ──
cd /Users/halima/chores-functions
firebase deploy --only functions:onTaskStatusChange,functions:onKidUpdate --project chores-c605d

# ── Deploy rules ──
cd /Users/halima/Documents/Playground/choreheroes-v2
firebase deploy --only firestore:rules --project chores-c605d

# ── GitHub Pages live status ──
gh api /repos/gmarge-labs/Chores/pages
gh api /repos/gmarge-labs/Chores/pages/builds/latest --jq '.status'
gh api -X POST /repos/gmarge-labs/Chores/pages/builds   # force a rebuild

# ── DNS sanity ──
dig +short choreheroes.app
dig @1.1.1.1 +short www.choreheroes.app
```

---

## 11. Where to look when something's odd

| Question | Where to look first |
|---|---|
| "Is X working in production?" | https://choreheroes.app + browser console |
| "Did the Cloud Function fire?" | `gcloud functions logs read ... --gen2 --region us-central1` |
| "Did the email actually send?" | Resend dashboard (resend.com/emails) and `/email_events` collection |
| "Is the user paying?" | Stripe dashboard + `family.stripeSubscriptionId`, `subscriptionEndsAt`, `isPro` |
| "Why are auth claims missing?" | Browser console: `await firebase.auth().currentUser.getIdTokenResult()` |
| "Why isn't a Firestore write going through?" | Console → Firestore → Rules → Playground |
| "Why does the SW serve old code?" | DevTools → Application → Service Workers (unregister + hard-refresh) |
| "What's the p75 page load?" | Firebase Console → Performance |
| "What event happened first?" | Firebase Console → Analytics → DebugView (real-time) |

---

## 12. Known gaps / pending work

- **COPPA legal review** — lawyer or vetted template (Iubenda, Termly). The single biggest unaddressed risk for a kids' app.
- **Real screenshots on the landing page** — currently text-only feature cards.
- **No `completedAt` field on tasks** — Reports historical-chores list shows current status only. Adding a write timestamp + a small events log enables true historical chore data.
- **Web Push notifications** — PWA shell is in place, push isn't wired.
- **Multi-parent support** — single parent per family currently.
- **Localization** — English only.
- **Real screen-reader audit** — quick a11y pass shipped (focus-visible, aria-labels, skip-link, reduced-motion); a real VoiceOver/NVDA pass hasn't happened.
- **Backup schedule** — Firestore export not on a cron yet.
