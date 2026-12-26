import React from 'react';
import { Flame, KeyRound } from 'lucide-react';

export default function SetupNotice() {
  return (
    <div className="auth-screen">
      <div className="auth-card" style={{ maxWidth: 580 }}>
        <div className="brand" style={{ padding: 0, marginBottom: 18 }}>
          <div className="brand-mark">
            <Flame size={22} />
          </div>
          <div>
            <div className="brand-title">Kabaddi Squad · Setup Required</div>
            <div className="brand-sub">Connect Firebase & Gemini API in your .env file</div>
          </div>
        </div>

        <div className="alert alert-warn" style={{ marginBottom: 16 }}>
          <KeyRound size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            Firebase environment variables are currently empty. Copy <code className="mono">.env.example</code> to{' '}
            <code className="mono">.env</code>, add your Firebase web config and Gemini API key, and rebuild the Docker
            container.
          </div>
        </div>

        <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.75, fontSize: 13.5, color: 'var(--text-soft)' }}>
          <li>Open Firebase Console → Create Project → Enable <strong>Authentication</strong> (Email/Password &amp; Google) and <strong>Cloud Firestore</strong>.</li>
          <li>Add a Web App in Firebase Project Settings and paste its config into <code className="mono">.env</code>.</li>
          <li>Add your <code className="mono">VITE_GEMINI_API_KEY</code> from Google AI Studio (optional — can also be added inside the AI Coach page).</li>
          <li>Deploy <code className="mono">firestore.rules</code> to your Firebase project.</li>
          <li>Run <code className="mono">docker compose up --build web</code> and open <code className="mono">http://localhost:8080</code>.</li>
        </ol>
      </div>
    </div>
  );
}
