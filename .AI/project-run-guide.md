# Project Run Guide — Kabaddi Squad Attendance & Performance System

This guide explains how to configure, run, and deploy the application using **Docker** (without installing Node.js or npm locally).

---

## 1. Prerequisites
- **Docker Desktop** (with `docker compose` v2)
- A **Firebase project** ([console.firebase.google.com](https://console.firebase.google.com/))
- A **Gemini API key** ([aistudio.google.com/apikey](https://aistudio.google.com/apikey))

---

## 2. Firebase Project Setup

1. **Create a Firebase Project** in the Firebase Console.
2. **Enable Authentication**:
   - Go to **Build → Authentication → Sign-in method**.
   - Enable **Email/Password**.
   - (Optional) Enable **Google** sign-in and add your domain under **Authorized domains** (`localhost` is allowed by default).
3. **Create Cloud Firestore Database**:
   - Go to **Build → Firestore Database → Create database**.
   - Choose your nearest region and start in production mode.
4. **Publish Security Rules**:
   - Open `firestore.rules` from the repository root.
   - Paste its contents into **Firestore Database → Rules** and click **Publish**.
5. **Optional Composite Indexes**:
   - The app sorts user/session attendance client-side to avoid blocking first-run queries, and `firestore.indexes.json` defines recommended composite indexes if you deploy via Firebase CLI (`firebase deploy --only firestore`).
6. **Get Web App Config**:
   - Go to **Project Settings → General → Your apps → Add app → Web (`</>`)**.
   - Copy the `firebaseConfig` values for Step 3.

---

## 3. Environment Configuration (`.env`)

Copy `.env.example` to `.env` in the project root:

```powershell
Copy-Item .env.example .env
```

Fill in `.env`:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef123456

VITE_GEMINI_API_KEY=AIza...
VITE_GEMINI_MODEL=gemini-2.5-flash

VITE_TEAM_NAME=Kabaddi Squad
```

> **Important (Vite Build Args):** In the production Docker image (`web`), `VITE_*` variables are baked into the static bundle at build time via `docker-compose.yml` build args. Whenever you change `.env`, rebuild with `docker compose up --build web`.
>
> **API Key Tip:** Restrict your `VITE_GEMINI_API_KEY` by HTTP referrer (your website domain) in Google Cloud Console, or leave it blank in `.env` and enter it per-browser inside the **AI Coach** settings panel.

---

## 4. Running with Docker

### Option A: Production Build (Nginx on port `8080`)
```powershell
docker compose up --build web
```
- Access at: `http://localhost:8080`
- Run in background: `docker compose up -d --build web`
- Stop containers: `docker compose down`

### Option B: Development Container with Hot Reload (Vite on port `5173`)
```powershell
docker compose --profile dev up --build dev
```
- Access at: `http://localhost:5173`
- Source code edits on Windows auto-reload inside the container (`VITE_POLLING=true`).
- Stop dev container: `docker compose --profile dev down`

---

## 5. First-Time Bootstrap & Roles

1. Open the app and register the **first account** (Email/Password or Google).
2. Because `meta/setup` does not exist yet in Firestore, the first user is automatically assigned `role: "admin"` and unlocks the **Coach / Admin Hub** (`/admin`).
3. Every subsequent user registers as `role: "player"`.
4. To promote assistant coaches or additional admins:
   - Sign in as Admin → open **Coach / Admin Hub → Roster & Roles** → change the user's role dropdown (`Player` / `Coach` / `Admin`).
   - Manual fallback: In Firebase Console → Firestore → `users/{uid}` → set `role` to `"admin"`.

---

## 6. Mobile Access & Camera QR Scanning (HTTPS)

Modern mobile browsers (Chrome on Android, Safari on iOS) only expose `getUserMedia` (rear camera) on **HTTPS** origins or `localhost`.

- **Local desktop testing**: `http://localhost:8080` works with webcam directly.
- **Testing on phones over LAN / Internet**:
  - **Quickest temporary HTTPS tunnel**: Run `cloudflared tunnel --url http://localhost:8080` (Cloudflare Quick Tunnel) and open the generated `https://*.trycloudflare.com` URL on players' phones.
  - **Production hosting**: Put the Docker Nginx container behind Caddy/Nginx with Let's Encrypt SSL, or deploy the built `dist/` folder to **Firebase Hosting** (`firebase deploy --only hosting`), which provides free automatic HTTPS.
- **No-camera fallback**: Every session generates a 6-character code (e.g. `K7P9QM`) and every player has a personal `KBD-XXXXX` code that can be typed manually on the **QR Check-In** screen.

---

## 7. WhatsApp & Telegram Auto-Broadcast Bot Setup

`docker-compose.yml` automatically runs a lightweight zero-dependency **`bot` container** (`bot-service/server.js`) behind Nginx (`/api/broadcast/*`). Every broadcast request cryptographically verifies the caller's Firebase ID token and ensures their Firestore `role` is `admin` or `coach`.

### Telegram Group Setup (2 minutes, 100% free)
1. Message **@BotFather** on Telegram → `/newbot` → copy the **Bot Token**.
2. Add your bot to your **Kabaddi Team Telegram Group** and promote it to Admin (so it can post messages).
3. Find the Group Chat ID (starts with `-100...`, e.g., forward a group message to `@RawDataBot` or check `https://api.telegram.org/bot<TOKEN>/getUpdates`).
4. Paste `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` into `.env` (or directly in **Admin Hub → WhatsApp / Telegram Bot**), enable **Telegram**, and click **Save & Send Test Broadcast**.

### WhatsApp Setup (Choose Either Mode)
- **Mode A — WhatsApp Group Webhook (Best for posting into a WhatsApp Group)**:
  - Works with **Evolution API**, **Green-API**, **UltraMsg**, **n8n**, **Make**, or any custom WhatsApp bridge.
  - Select your format in **Admin Hub → WhatsApp / Telegram Bot**, enter the **Webhook URL**, **WhatsApp Group ID** (`120363...@g.us`), and optional API token.
- **Mode B — Official Meta WhatsApp Cloud API (Auto-DM every player)**:
  - Enter your Meta **Phone Number ID** and **Permanent Access Token** in `.env` or Admin Hub.
  - Enable **Automatically include all roster player phone numbers** to broadcast to every player who added a phone number in their Profile.
- **Zero-Config Fallback**:
  - Every session and practice match also has a one-tap **WhatsApp** button (`wa.me/?text=...`) pre-filled with the full date, venue, Playing 7, Captain `[C]`, and Substitutes list.
- **Automatic Weekly Practice Reminders (Mon & Wed)**:
  - `bot-service/scheduler.js` runs continuously inside the `bot` Docker container with persistent state in the `kabaddi_bot_data` volume (`/app/data/schedule.json`).
  - Pre-configured for **Monday & Wednesday at 18:00 (`Asia/Colombo`)** to remind the team about **Tuesday & Thursday** practice days.
  - Customize days, time, timezone, and the full reminder text anytime in **Coach / Admin Hub → Practice Reminders**.

---

## 8. Daily Team Workflows

1. **Before Practice / Gym**:
   - Admin/Coach goes to **Admin Hub → Sessions & QR** → creates a **Mat Practice** or **Gym & Conditioning** session.
   - Click **Show QR** on a tablet/phone/screen at the court or gym desk.
2. **Player Arrival**:
   - Players open **Scan QR** on their phone (for Gym sessions, they select their **Gym Workout Focus** and planned duration first) and scan the Coach's QR code.
   - Alternatively, Coach switches to **Coach Gate Scanner** and scans each player's **My Player QR Badge** from their **Profile** page.
3. **Practice Matches & Teams**:
   - Admin goes to **Admin Hub → Match & Team Builder**, sets the match date/venue, selects **Playing 7 + Substitutes** for Team A & Team B (or against an external opponent), and publishes. Players immediately see lineups on **Practice & Matches** and can tap **Add Alarm (.ics)** or **Share**.
4. **BMI, Growth & Gemini AI Coaching**:
   - Players maintain height/weight on **Profile, BMI & Growth** and log weekly fitness checkpoints.
   - On **AI Coach**, players tap **Generate Personal Coaching Plan** to get individualized Kabaddi drills, gym workouts, BMI advice, and nutrition targets saved in Firestore.

---

## 8. Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| App shows **Setup Required** screen | `.env` missing or empty `VITE_FIREBASE_*` | Copy `.env.example` to `.env`, add Firebase values, and run `docker compose up --build web`. |
| `Missing or insufficient permissions` in Firestore | `firestore.rules` not published yet | Copy `firestore.rules` into Firebase Console → Firestore → Rules → Publish. |
| Mobile camera says HTTPS required | Opened via `http://192.168.x.x:8080` on phone | Use an HTTPS URL (Cloudflare Tunnel, Caddy SSL, or Firebase Hosting), or enter the 6-letter code manually. |
| Gemini API error `403` / `400` | Invalid or restricted `VITE_GEMINI_API_KEY` | Verify key in Google AI Studio or update key in **AI Coach → Set Gemini API Key**. |
| Google Sign-In popup blocked/unauthorized | Domain not whitelisted in Firebase Auth | Add your deployed domain in Firebase Console → Authentication → Settings → Authorized domains. |
