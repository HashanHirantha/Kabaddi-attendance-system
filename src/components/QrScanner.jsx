import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, RefreshCw, ScanLine, X } from 'lucide-react';

export default function QrScanner({ onScan, hint = 'Point camera at QR code' }) {
  const rawId = useId();
  const containerId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const scannerRef = useRef(null);
  const lastScanRef = useRef({ text: '', at: 0 });
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');

  async function stopScanner() {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown errors
      }
    }
    setScanning(false);
  }

  async function startScanner() {
    setError('');
    await stopScanner();
    try {
      const html5Qr = new Html5Qrcode(containerId);
      scannerRef.current = html5Qr;
      setScanning(true);

      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          const now = Date.now();
          if (
            decodedText === lastScanRef.current.text &&
            now - lastScanRef.current.at < 2500
          ) {
            return;
          }
          lastScanRef.current = { text: decodedText, at: now };
          onScan(decodedText);
        },
        () => {
          // Per-frame no-match callback (ignore)
        }
      );
    } catch (err) {
      setScanning(false);
      const msg = err?.message || String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setError('Camera permission denied. Allow camera access or enter the session code manually below.');
      } else if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost') {
        setError('Mobile cameras require HTTPS. Open over HTTPS or enter the 6-letter code manually below.');
      } else {
        setError(`Camera unavailable (${msg}). Use manual code entry below.`);
      }
    }
  }

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
      <div className="scanner-box">
        <div id={containerId} style={{ width: '100%' }} />
        {!scanning && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              padding: 20,
              textAlign: 'center',
            }}
          >
            <ScanLine size={42} color="#f97316" />
            <div style={{ fontSize: 13.5, color: 'var(--text-soft)' }}>{hint}</div>
            <button type="button" className="btn btn-primary" onClick={startScanner}>
              <Camera size={17} /> Start Camera Scanner
            </button>
          </div>
        )}
      </div>

      {scanning && (
        <div className="row-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={stopScanner}>
            <X size={15} /> Stop Camera
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={startScanner}>
            <RefreshCw size={15} /> Restart
          </button>
        </div>
      )}

      {error && <div className="alert alert-warn" style={{ width: '100%' }}>{error}</div>}
    </div>
  );
}
