# Future Implementations & Roadmap

Planned enhancements to evolve the **Kabaddi Squad Attendance & Performance System** from a single-team tracker into a full academy & pro-analytics platform.

---

## Phase 1: Automated Push Reminders & Messaging
- ~~**WhatsApp / Telegram Team Bot Integration**~~ ✅ **Implemented!** (`bot-service/` Docker relay + Admin Hub → *WhatsApp / Telegram Bot* tab auto-broadcasts new Mat Practices, Gym slots, Playing 7 + Substitutes match squads, and Reminders to Telegram groups and WhatsApp via Group Webhooks or Meta Cloud API).
- **Firebase Cloud Messaging (FCM) Web Push**:
  - Store device FCM tokens under `users/{uid}/fcmTokens/{tokenId}`.
  - Deploy a scheduled Firebase Cloud Function (`onSchedule`) that checks upcoming `sessions` 24 hours and 1 hour before start time and sends background push notifications to Android/iOS PWA installs even when the browser is closed.
- **RSVP / Availability Check**:
  - Let players tap `Going` / `Late` / `Injured / Absent (with reason)` on upcoming sessions so the coach knows headcount before arriving at the ground.

---

## Phase 2: Anti-Proxy Attendance & Enhanced Gym Tracking
- **Dynamic Rotating QR (TOTP-style)**:
  - Auto-rotate session QR tokens every 30–60 seconds on the coach's screen so a screenshot shared in chat cannot be scanned remotely.
- **Optional Geofencing (GPS Radius Verification)**:
  - Store venue latitude/longitude and allowed radius (e.g., 150m) on `sessions` and verify player GPS coordinates during `qr-self` check-in.
- **Structured Gym Programs & PR Tracker**:
  - Add a `users/{uid}/gymWorkouts/{workoutId}` collection to log sets, reps, and weights per exercise (Squat, Trap-Bar Deadlift, Power Clean, Pull-ups, Sled Push) with automatic 1RM estimation and personal record badges.

---

## Phase 3: Live Kabaddi Match Scoring & Player Analytics
- **Live Match Scorer Console**:
  - Point-by-point Kabaddi match logger: Raid Touch Points, Bonus Points, All-Out (Lona) Points, Super Raids (3+ pts), Tackle Points, Super Tackles, Do-or-Die Raid outcomes, and Green/Yellow/Red cards.
- **Individual Match Stats & Leaderboards**:
  - Store `matches/{sessionId}/playerStats/{uid}` to compute Raid Strike Rate, Tackle Success %, High 5s, Super 10s, and feed real match statistics into the **Gemini AI Coach** prompt.
- **Auto-Balanced Practice Match Team Generator**:
  - One-click "Auto-Balance Teams" button in the Admin Match Builder that splits available checked-in players into two balanced Playing 7s by Position (Raiders, Corners, Covers), Weight/BMI, and Skill Ratings.

---

## Phase 4: Server-Side Gemini AI Proxy & Injury Management
- **Firebase Cloud Function AI Proxy**:
  - Move Gemini API calls from the browser to an authenticated HTTPS Cloud Function so `GEMINI_API_KEY` stays strictly server-side, with per-user rate limiting and usage logging.
- **Coach Team-Wide AI Insights**:
  - Allow coaches to ask Gemini to analyze the entire squad: detect attendance drop-offs, flag players close to the 85 kg Senior weight limit, and recommend optimal Playing 7 combinations.
- **Injury & Recovery Log**:
  - Dedicated `users/{uid}/injuries/{injuryId}` log (ankle sprain, knee strain, shoulder, etc.) with clearance status (`Cleared`, `Modified Gym Only`, `Rest`) visible to coaches during Playing 7 selection and factored into AI recommendations.

---

## Phase 5: Multi-Squad Academy, Exports & Offline Sync Polish
- **Multi-Team / Age-Group Support**:
  - Add `teams/{teamId}` scoping (e.g., Sub-Junior U-16, Junior U-19, Senior Men, Senior Women) so one club/academy can manage multiple squads from a single Firebase project.
- **PDF Athlete Progress Cards**:
  - Exportable monthly PDF report combining attendance %, gym consistency, BMI trend chart, fitness PRs, and latest Gemini AI coaching plan for players, parents, or selectors.
- **End-to-End Automated Testing & CI/CD**:
  - Add Vitest unit tests (`metrics.js`, `qr.js`), Firebase Emulator integration tests for `firestore.rules`, and GitHub Actions workflow to build the Docker image and deploy rules/hosting automatically.
