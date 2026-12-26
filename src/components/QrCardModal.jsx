import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, RefreshCw, X } from 'lucide-react';

export default function QrCardModal({
  open,
  onClose,
  title,
  subtitle,
  qrValue,
  codeLabel,
  codeValue,
  onRotateToken,
  rotating = false,
}) {
  if (!open) return null;

  function copyCode() {
    if (!codeValue) return;
    navigator.clipboard?.writeText(codeValue);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18 }}>{title}</h3>
            {subtitle && (
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{subtitle}</p>
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '20px 0', gap: 14 }}>
          <div className="qr-frame">
            <QRCodeSVG value={qrValue} size={230} level="M" includeMargin />
          </div>

          {codeValue && (
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {codeLabel || 'Manual Code'}
              </div>
              <div className="mono" style={{ fontSize: 26, fontWeight: 800, letterSpacing: '0.14em', color: '#fb923c' }}>
                {codeValue}
              </div>
            </div>
          )}
        </div>

        <div className="row-actions" style={{ justifyContent: 'center' }}>
          {codeValue && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={copyCode}>
              <Copy size={15} /> Copy Code
            </button>
          )}
          {onRotateToken && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onRotateToken} disabled={rotating}>
              <RefreshCw size={15} /> {rotating ? 'Refreshing...' : 'Refresh QR Token'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
