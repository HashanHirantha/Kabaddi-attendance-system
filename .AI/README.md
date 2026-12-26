# `.AI` — Project Architecture, Operations & Roadmap Docs

This folder contains structured technical documentation for the **Kabaddi Squad Attendance & Performance Web App** (useful for developers, coaches, and AI coding assistants).

## Documents
- [project-run-guide.md](./project-run-guide.md) — Step-by-step Docker, Firebase, Gemini API, HTTPS mobile camera, and troubleshooting guide.
- [database-schema.md](./database-schema.md) — Complete Cloud Firestore collections, subcollections, field types, security rules, and composite indexes.
- [future-implementations.md](./future-implementations.md) — Phased roadmap for push notifications, live Kabaddi match analytics, server-side Gemini proxy, geofencing, and academy features.

## Quick Stack Summary
- **Frontend**: React 18, Vite 6, React Router 6, Recharts, Lucide React, `qrcode.react`, `html5-qrcode`, PWA (`manifest.webmanifest` + `sw.js`)
- **Backend / Database**: Firebase Authentication (Email/Password + Google) & Cloud Firestore (offline persistent cache enabled)
- **AI Engine**: Google Gemini REST API (`gemini-2.5-flash` with fallback to `gemini-flash-latest`)
- **Containerization**: Multi-stage Docker (`node:22-alpine` -> `nginx:1.27-alpine`) + `Dockerfile.dev` + `docker-compose.yml`
