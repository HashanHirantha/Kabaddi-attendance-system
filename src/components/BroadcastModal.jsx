import React, { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Send, Trash2, X } from 'lucide-react';

export default function BroadcastModal({
  open,
  onClose,
  title = 'Edit & Send Group Broadcast',
  initialMessage = '',
  autoDraft = '',
  sending = false,
  onSend,
}) {
  const [message, setMessage] = useState(initialMessage || autoDraft || '');

  useEffect(() => {
    if (open) {
      setMessage(initialMessage || autoDraft || '');
    }
  }, [open, initialMessage, autoDraft]);

  if (!open) return null;

  const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18 }}>{title}</h3>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-muted)' }}>
              Edit any line or write a completely custom message. Your exact text will be sent to WhatsApp / Telegram.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="field" style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <label>Message Text (*bold*, _italic_ supported)</label>
            <div className="row-actions">
              {autoDraft && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setMessage(autoDraft)}
                >
                  <RefreshCw size={13} /> Reset Draft
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setMessage('')}
              >
                <Trash2 size={13} /> Clear
              </button>
            </div>
          </div>
          <textarea
            className="textarea"
            style={{ minHeight: 220, lineHeight: 1.55, fontSize: 13.5 }}
            placeholder="Write any message you want to send to your Kabaddi WhatsApp / Telegram group..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'right' }}>
            {message.length} characters
          </div>
        </div>

        <div className="row-actions" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary btn-sm"
          >
            <ExternalLink size={14} /> Open in WhatsApp
          </a>
          <button
            type="button"
            className="btn btn-emerald"
            disabled={sending || !message.trim()}
            onClick={() => onSend(message)}
          >
            <Send size={15} /> {sending ? 'Sending...' : 'Send to Group Now'}
          </button>
        </div>
      </div>
    </div>
  );
}
