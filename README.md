# Kabaddi Squad — Attendance, Gym, BMI & AI Performance Web App

A mobile-first, installable (PWA) web application for Kabaddi teams powered by **React + Vite**, **Firebase (Auth + Firestore)**, **Gemini AI**, and **Docker** (no local Node/npm installation required).

## Key Features
- **QR Code Attendance (Mat Practice, Gym & Practice Matches)**:
  - **Self Check-In**: Coach displays a live session QR code (with rotatable 6-character manual fallback code); players scan from their phones.
  - **Coach Gate Scanner**: Coaches can also scan each player's personal QR ID badge at the court/gym entrance.
  - **Gym Attendance & Workout Focus**: Logs gym sessions separately with workout focus (Legs & Explosive Power, Upper Body & Grip, Core, HIIT, etc.) and duration.
- **Athlete Profile, BMI & Personal Growth**:
  - Live BMI calculator, visual BMI gauge, Kabaddi weight category (`<= 55kg`, `<= 70kg`, `<= 85kg`), and athletic weight range.
  - Weekly growth checkpoints (weight, BMI, body fat %, 40m sprint, vertical jump, plank, squat, bench, Raid/Tackle/Stamina ratings) with interactive Recharts trend graphs.
- **Individual Gemini AI Performance Coach**:
  - Generates personalized 2-week Kabaddi & gym training plans, BMI/nutrition advice, mat drills, and weekly targets based on each player's attendance, gym logs, position, and growth history.
- **WhatsApp & Telegram Team Bot Auto-Broadcast (`bot-service/`)**:
  - Dedicated zero-dependency Docker relay (`bot-service`) proxied via `/api/broadcast/*` with Firebase Auth + Admin/Coach role verification.
  - Automatically broadcasts newly scheduled Mat Practices, Gym slots, Playing 7 + Substitutes match squads (with Captain `[C]` & jersey numbers), and Team Reminders to **Telegram Group Chats** and **WhatsApp** (Group Webhooks for Evolution API / Green-API / UltraMsg / n8n, Official Meta Cloud API, plus one-tap `wa.me` share links).
- **Practice Date Reminders & Alarms**:
  - Dashboard countdown banner for the next session, coach announcements, browser notification reminders (60 min before start), one-tap `.ics` calendar alarm export for iOS/Android, and WhatsApp group share formatting.
- **Admin / Coach Hub & Practice Match Team Builder**:
  - Create Practice, Gym, and Practice Match sessions with live QR codes.
  - Build **Playing 7 + Substitutes** squads for internal scrimmages (Team A vs Team B) or external matches, track scores, manage player roles, and export attendance CSV reports.

---

## Quick Start with Docker (No Local Node/npm Needed)

### 1. Configure Firebase & Gemini API
Copy `.env.example` to `.env`:
```powershell
Copy-Item .env.example .env
```
Fill in your keys inside `.env`:
- **Firebase**: In [Firebase Console](https://console.firebase.google.com/), create a project, enable **Authentication** (Email/Password + Google) and **Cloud Firestore**, register a Web App, and copy its `firebaseConfig` values into `VITE_FIREBASE_*`.
- **Firestore Rules**: Copy the contents of `firestore.rules` into Firebase Console → Firestore Database → Rules → Publish (or deploy via `firebase deploy --only firestore:rules`).
- **Gemini API**: Create a key at [Google AI Studio](https://aistudio.google.com/apikey) and paste it into `VITE_GEMINI_API_KEY` (or enter it later directly on the **AI Coach** page).

> **First Admin Account**: The very first user who registers on a fresh Firebase project is automatically assigned the **Admin** role! Afterwards, admins can promote coaches/admins in **Coach / Admin Hub → Roster & Roles**.

### 2. Run Production Container (Nginx)
```powershell
docker compose up --build web
```
Open: `http://localhost:8080`

### 3. Optional: Run Live-Reload Dev Container
```powershell
docker compose --profile dev up --build dev
```
Open: `http://localhost:5173`

---

## Mobile Camera QR Scanning Note
Mobile browsers require **HTTPS** (or `localhost`) to open the rear camera for QR scanning:
- On your computer: `http://localhost:8080` works with webcam directly.
- On phones over the internet: deploy to **Firebase Hosting** (free automatic HTTPS) or put Docker behind HTTPS (e.g., Cloudflare Tunnel, Caddy, or Nginx with SSL).
- Even without camera permission, every session has a **6-letter manual code** and every player has a **KBD-XXXXX** code that works on any device.
