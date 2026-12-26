# Database Schema — Cloud Firestore

All persistent data is stored in **Cloud Firestore** with offline persistence enabled (`persistentLocalCache` + `persistentMultipleTabManager` in `src/firebase.js`).

---

## Entity Relationship Overview

```mermaid
erDiagram
    META_SETUP {
        string adminUid
        string adminEmail
        string createdAt
    }

    USERS {
        string uid PK
        string email
        string displayName
        string role
        string position
        string jerseyNumber
        number age
        string phone
        number heightCm
        number weightKg
        number bmi
        string bmiCategory
        number targetWeightKg
        string bio
        string playerCode
        string createdAt
        string updatedAt
    }

    GROWTH_LOGS {
        string id PK
        string date
        number heightCm
        number weightKg
        number bmi
        number bodyFatPct
        number sprint40mSec
        number verticalJumpCm
        number plankSec
        number squatKg
        number benchKg
        number raidRating
        number tackleRating
        number staminaRating
        string notes
        string createdAt
    }

    AI_REPORTS {
        string id PK
        string model
        string goal
        string headline
        number readinessScore
        string bmiAssessment
        array strengths
        array focusAreas
        array gymPlan
        array matDrills
        object nutritionGuide
        array weeklyTargets
        string coachNote
        string rawText
        string createdAt
    }

    SESSIONS {
        string id PK
        string title
        string type
        string date
        string startTime
        string endTime
        string location
        string notes
        string qrToken
        boolean qrActive
        number qrExpiresAt
        string matchType
        string opponentName
        object teams
        string createdBy FK
        string createdByName
        string createdAt
        string updatedAt
    }

    ATTENDANCE {
        string id PK "sessionId_userId"
        string sessionId FK
        string sessionTitle
        string sessionType
        string sessionDate
        string userId FK
        string playerName
        string position
        string jerseyNumber
        string method
        string gymFocus
        number gymDurationMin
        string markedBy FK
        string checkedInAt
        timestamp createdAtServer
    }

    REMINDERS {
        string id PK
        string title
        string message
        string sessionId FK
        string sessionDate
        string priority
        string createdBy FK
        string createdByName
        string createdAt
    }

    USERS ||--o{ GROWTH_LOGS : "subcollection growthLogs"
    USERS ||--o{ AI_REPORTS : "subcollection aiReports"
    USERS ||--o{ ATTENDANCE : "checks in"
    SESSIONS ||--o{ ATTENDANCE : "records"
    USERS ||--o{ SESSIONS : "creates"
    USERS ||--o{ REMINDERS : "posts"
```

---

## Collection Specifications

### 1. `meta/setup` (Singleton Document)
Tracks initial admin bootstrap so the very first user on a fresh project automatically becomes `admin`.

| Field | Type | Description |
| :--- | :--- | :--- |
| `adminUid` | `string` | UID of the initial admin account |
| `adminEmail` | `string` | Email of the initial admin |
| `createdAt` | `string` (ISO-8601) | Timestamp when setup completed |

---

### 2. `users/{uid}`
Document ID equals Firebase Auth `user.uid`.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `uid` | `string` | Yes | Firebase Auth UID |
| `email` | `string` | Yes | User email address |
| `displayName` | `string` | Yes | Athlete or coach full name |
| `role` | `'admin' \| 'coach' \| 'player'` | Yes | Access control role |
| `position` | `string` | Yes | `Raider`, `Left Corner`, `Right Corner`, `Left Cover`, `Right Cover`, `All-Rounder` |
| `jerseyNumber` | `string` | No | Squad jersey number |
| `age` | `number \| null` | No | Athlete age |
| `phone` | `string` | No | Contact number |
| `heightCm` | `number \| null` | No | Latest height in cm |
| `weightKg` | `number \| null` | No | Latest weight in kg |
| `bmi` | `number \| null` | No | Auto-calculated `weightKg / (heightM^2)` rounded to 1 decimal |
| `bmiCategory` | `string` | No | `Underweight`, `Optimal Athletic`, `Power / Heavy Athletic`, `Overweight`, `High BMI`, `Not set` |
| `targetWeightKg` | `number \| null` | No | Athlete target weight (e.g., to stay inside `<= 85 kg` Senior bracket) |
| `bio` | `string` | No | Personal goals / notes |
| `playerCode` | `string` | Yes | Unique badge fallback code (`KBD-XXXXX`) for coach gate check-in |
| `createdAt` | `string` (ISO-8601) | Yes | Profile creation time |
| `updatedAt` | `string` (ISO-8601) | Yes | Last update time |

#### Subcollection: `users/{uid}/growthLogs/{logId}`
Historical physical, gym strength, and Kabaddi skill check-ins. Adding a log with `heightCm`/`weightKg` also syncs the parent `users/{uid}` BMI fields.

| Field | Type | Description |
| :--- | :--- | :--- |
| `date` | `string` (`YYYY-MM-DD`) | Measurement date (ordered ascending for charts) |
| `heightCm` | `number \| null` | Height in cm |
| `weightKg` | `number \| null` | Weight in kg |
| `bmi` | `number \| null` | Calculated BMI on that date |
| `bodyFatPct` | `number \| null` | Optional body fat percentage |
| `sprint40mSec` | `number \| null` | 40m sprint time in seconds |
| `verticalJumpCm` | `number \| null` | Vertical jump in cm |
| `plankSec` | `number \| null` | Core plank hold in seconds |
| `squatKg` | `number \| null` | Back squat weight in kg |
| `benchKg` | `number \| null` | Bench press weight in kg |
| `raidRating` | `number \| null` | Self/coach raid rating (`1–10`) |
| `tackleRating` | `number \| null` | Self/coach tackle rating (`1–10`) |
| `staminaRating` | `number \| null` | Self/coach stamina rating (`1–10`) |
| `notes` | `string` | Free-text performance or recovery note |
| `createdAt` | `string` (ISO-8601) | Creation timestamp |

#### Subcollection: `users/{uid}/aiReports/{reportId}`
Saved Gemini AI coaching plans for individual players.

| Field | Type | Description |
| :--- | :--- | :--- |
| `model` | `string` | Gemini model ID used (e.g. `gemini-2.5-flash`) |
| `goal` | `string` | Player's target focus prompt |
| `headline` | `string` | Plan title |
| `readinessScore` | `number` | 0–100 athletic readiness score |
| `bmiAssessment` | `string` | Tailored BMI & weight-category coaching note |
| `strengths` | `string[]` | Key strengths identified from metrics/attendance |
| `focusAreas` | `string[]` | Bottlenecks to improve next |
| `gymPlan` | `Array<{ day: string, exercises: string[] }>` | Recommended gym workouts |
| `matDrills` | `Array<{ drill: string, prescription: string, purpose: string }>` | Position-specific Kabaddi mat drills |
| `nutritionGuide` | `{ dailyTarget: string, hydration: string, prePostWorkout: string } \| null` | Nutrition & hydration advice |
| `weeklyTargets` | `string[]` | 7–14 day measurable targets |
| `coachNote` | `string` | Closing motivational guidance |
| `rawText` | `string` | Raw Gemini response text |
| `createdAt` | `string` (ISO-8601) | Timestamp (ordered descending) |

---

### 3. `sessions/{sessionId}`
Unified collection for **Mat Practice**, **Gym Sessions**, and **Practice Matches**.

| Field | Type | Description |
| :--- | :--- | :--- |
| `title` | `string` | Session or match title |
| `type` | `'practice' \| 'gym' \| 'match'` | Session category |
| `date` | `string` (`YYYY-MM-DD`) | Scheduled date |
| `startTime` | `string` (`HH:MM`) | Start time (24h) |
| `endTime` | `string` (`HH:MM`) | End time (24h) |
| `location` | `string` | Ground / Mat / Gym name |
| `notes` | `string` | Kit instructions or drill summary |
| `qrToken` | `string` | 6-char uppercase check-in token (rotatable by coach) |
| `qrActive` | `boolean` | Whether QR check-in is currently open |
| `qrExpiresAt` | `number \| null` | Optional expiry epoch ms |
| `matchType` | `'internal' \| 'external'` | For `type === 'match'`: internal scrimmage vs external club |
| `opponentName` | `string` | External opponent name (if `matchType === 'external'`) |
| `teams` | `object \| null` | Nested squad lineups & scores (structure below) |
| `createdBy` | `string` | Creator UID |
| `createdByName` | `string` | Creator display name |
| `createdAt` | `string` (ISO-8601) | Creation timestamp |
| `updatedAt` | `string` (ISO-8601) | Last modification timestamp |

#### `teams` Object Structure (for Practice Matches)
```json
{
  "teamA": {
    "name": "Saffron Raiders",
    "captainUid": "uid_1",
    "playing7": ["uid_1", "uid_2", "uid_3", "uid_4", "uid_5", "uid_6", "uid_7"],
    "substitutes": ["uid_8", "uid_9"],
    "score": 34
  },
  "teamB": {
    "name": "Emerald Defenders",
    "captainUid": "uid_10",
    "playing7": ["uid_10", "uid_11", "uid_12", "uid_13", "uid_14", "uid_15", "uid_16"],
    "substitutes": ["uid_17"],
    "score": 29
  }
}
```

---

### 4. `attendance/{sessionId}_{userId}`
Uses a **deterministic composite document ID** (`${sessionId}_${userId}`) to prevent duplicate check-ins atomically.

| Field | Type | Description |
| :--- | :--- | :--- |
| `sessionId` | `string` | Reference to `sessions/{sessionId}` |
| `sessionTitle` | `string` | Denormalized session title |
| `sessionType` | `'practice' \| 'gym' \| 'match'` | Denormalized session type |
| `sessionDate` | `string` (`YYYY-MM-DD`) | Denormalized session date |
| `userId` | `string` | Reference to `users/{uid}` |
| `playerName` | `string` | Denormalized athlete name |
| `position` | `string` | Denormalized athlete position |
| `jerseyNumber` | `string` | Denormalized jersey number |
| `method` | `'qr-self' \| 'qr-coach' \| 'manual'` | How attendance was recorded |
| `gymFocus` | `string` | For gym sessions (e.g. `Legs & Explosive Power`) |
| `gymDurationMin` | `number \| null` | Planned/completed gym workout duration in minutes |
| `markedBy` | `string` | UID of player (self) or coach/admin who recorded it |
| `checkedInAt` | `string` (ISO-8601) | Client check-in timestamp |
| `createdAtServer` | `Timestamp` | Firestore `serverTimestamp()` audit time |

---

### 5. `reminders/{reminderId}`
Coach/Admin announcements displayed on every player's Dashboard.

| Field | Type | Description |
| :--- | :--- | :--- |
| `title` | `string` | Reminder headline |
| `message` | `string` | Reminder body text |
| `sessionId` | `string \| null` | Optional linked session ID |
| `sessionDate` | `string` (`YYYY-MM-DD`) | Target event date |
| `priority` | `'normal' \| 'urgent'` | Displays `Important` badge when `urgent` |
| `createdBy` | `string` | Author UID |
| `createdByName` | `string` | Author name |
| `createdAt` | `string` (ISO-8601) | Creation timestamp |

---

### 6. `config/messaging` (Staff-Only Singleton Document)
Stores Telegram & WhatsApp auto-broadcast toggles and optional channel overrides (locked to `admin` and `coach` roles in `firestore.rules`).

| Field | Type | Description |
| :--- | :--- | :--- |
| `autoBroadcastPractice` | `boolean` | Auto-post newly scheduled Mat Practice sessions |
| `autoBroadcastGym` | `boolean` | Auto-post newly scheduled Gym & Conditioning slots |
| `autoBroadcastMatch` | `boolean` | Auto-post Practice Matches & Playing 7 / Substitutes squads |
| `autoBroadcastReminder` | `boolean` | Auto-post Coach Reminders & Announcements |
| `telegramEnabled` | `boolean` | Enable Telegram group chat delivery |
| `telegramBotToken` | `string` | Optional override (falls back to `.env` `TELEGRAM_BOT_TOKEN`) |
| `telegramChatId` | `string` | Group Chat ID (`-100...`) |
| `telegramThreadId` | `string` | Optional Telegram Forum topic thread ID |
| `whatsappEnabled` | `boolean` | Enable WhatsApp delivery |
| `whatsappMode` | `'webhook' \| 'meta-cloud'` | Group webhook bridge vs official Meta Cloud API |
| `whatsappWebhookUrl` | `string` | Webhook endpoint (Evolution API, Green-API, UltraMsg, n8n, custom) |
| `whatsappWebhookFormat` | `'generic' \| 'evolution' \| 'green-api' \| 'ultramsg'` | Payload format |
| `whatsappWebhookToken` | `string` | Optional API key / Bearer token |
| `whatsappGroupId` | `string` | WhatsApp group JID (e.g. `120363...@g.us`) |
| `whatsappCloudToken` | `string` | Meta Cloud API access token |
| `whatsappPhoneNumberId` | `string` | Meta WhatsApp Business Phone Number ID |
| `whatsappRecipientsText` | `string` | Extra comma/newline-separated phone numbers |
| `includeRosterPhones` | `boolean` | Auto-include all `users/{uid}.phone` numbers for Meta Cloud API |
| `appUrl` | `string` | Public URL appended to bot messages |

---

### 7. `broadcastLogs/{logId}` (Staff-Only Audit Collection)
Records every automatic or manual Telegram/WhatsApp broadcast attempt.

| Field | Type | Description |
| :--- | :--- | :--- |
| `eventType` | `'practice' \| 'gym' \| 'match' \| 'reminder' \| 'test'` | Broadcast trigger type |
| `title` | `string` | Session/match/reminder headline |
| `ok` | `boolean` | `true` if at least one channel succeeded |
| `telegramOk` | `boolean` | Telegram delivery result |
| `telegramStatus` | `string` | Telegram status or error message |
| `whatsappOk` | `boolean` | WhatsApp delivery result |
| `whatsappStatus` | `string` | WhatsApp status or error message |
| `triggeredByName` | `string` | Coach/Admin who triggered the broadcast |
| `manual` | `boolean` | `false` for auto-broadcast, `true` for manual Broadcast/Test |
| `createdAt` | `string` (ISO-8601) | Timestamp |

---

## QR Code Payload Formats (`src/utils/qr.js`)

1. **Session Check-In QR** (displayed by Coach, scanned by Player):
   ```json
   { "v": 1, "kind": "session", "sessionId": "<docId>", "token": "AB12CD", "type": "gym" }
   ```
2. **Player Badge QR** (displayed on Player Profile, scanned by Coach at gate):
   ```json
   { "v": 1, "kind": "player", "uid": "<firebaseUid>", "code": "KBD-9X4T2", "name": "Arjun" }
   ```

---

## Security Rules & Indexes Summary

- **Rules (`firestore.rules`)**:
  - All reads require authentication.
  - Players can edit their own `users/{uid}` profile (cannot modify `role`), read/write their own `growthLogs` and `aiReports`, and create their own `attendance` records.
  - Staff (`coach` / `admin`) can read all `growthLogs` & `aiReports`, manage `sessions` and `reminders`, and mark/remove any player's `attendance`.
  - Only `admin` can change user roles or delete user accounts.
- **Indexes (`firestore.indexes.json`)**:
  - `attendance`: `(userId ASC, checkedInAt DESC)`
  - `attendance`: `(sessionId ASC, checkedInAt DESC)`
