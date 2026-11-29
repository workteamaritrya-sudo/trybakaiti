import jsQR from 'jsqr';

(async function () {
  const root = document.getElementById('tb-scanner-root');
  if (!root) return;

  const eventId = root.dataset.eventId || '';
  const authorized = root.dataset.authorized === 'true';

  // Crew PIN unlock flow
  const pinForm = document.getElementById('tb-crew-pin-form') as HTMLFormElement | null;
  const pinInput = document.getElementById('tb-crew-pin-input') as HTMLInputElement | null;
  const pinErr = document.getElementById('tb-pin-error');

  if (!authorized && pinForm && pinInput) {
    pinForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (pinErr) pinErr.style.display = 'none';
      try {
        const res = await fetch(`/api/scan/${encodeURIComponent(eventId)}/auth`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: pinInput.value.trim() }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) throw new Error(data.error || 'Invalid Crew PIN');
        window.location.reload();
      } catch (err) {
        if (pinErr) {
          pinErr.textContent = err instanceof Error ? err.message : 'PIN rejected';
          pinErr.style.display = 'block';
        }
      }
    });
    return;
  }

  // Gate Scanner Runtime
  const video = document.getElementById('tb-scanner-video') as HTMLVideoElement | null;
  const canvas = document.getElementById('tb-scanner-canvas') as HTMLCanvasElement | null;
  const statusPill = document.getElementById('tb-scanner-status-pill');
  const manualForm = document.getElementById('tb-manual-scan-form') as HTMLFormElement | null;
  const manualInput = document.getElementById('tb-manual-token') as HTMLInputElement | null;
  const flashOverlay = document.getElementById('tb-scan-flash');
  const flashBadge = document.getElementById('tb-flash-badge');
  const flashName = document.getElementById('tb-flash-name');
  const flashMeta = document.getElementById('tb-flash-meta');
  const flashLatency = document.getElementById('tb-flash-latency');
  const scanLog = document.getElementById('tb-scan-log');

  let isProcessing = false;
  let lastToken = '';
  let lastScanAt = 0;

  function beep(valid: boolean) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = valid ? 'sine' : 'sawtooth';
      osc.frequency.value = valid ? 880 : 220;
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + (valid ? 0.14 : 0.28));
      if (navigator.vibrate) {
        navigator.vibrate(valid ? [60] : [120, 60, 120]);
      }
    } catch {
      // Audio unavailable
    }
  }

  function showFlash(result: {
    valid: boolean;
    status: string;
    buyer_name?: string;
    tier_name?: string;
    message?: string;
    checked_in_at?: string;
    latencyMs?: number;
  }) {
    if (!flashOverlay || !flashBadge || !flashName || !flashMeta || !flashLatency) return;
    flashOverlay.style.background = result.valid ? '#15803d' : '#b91c1c';
    flashOverlay.style.color = '#ffffff';
    flashOverlay.style.display = 'flex';

    flashBadge.textContent = result.valid ? 'VALID ENTRY' : result.status.replace(/_/g, ' ');
    flashName.textContent = result.buyer_name || result.message || 'Check failed';
    flashMeta.textContent = result.valid
      ? `${result.tier_name || 'Pass'} • Checked in now`
      : result.checked_in_at
        ? `Previously scanned at ${result.checked_in_at.slice(11, 19)}`
        : result.message || '';
    flashLatency.textContent = `Verified in ${result.latencyMs ?? 0} ms`;

    beep(result.valid);

    window.setTimeout(() => {
      flashOverlay.style.display = 'none';
      isProcessing = false;
    }, 1450);
  }

  async function verifyToken(token: string) {
    const clean = token.trim();
    if (!clean || isProcessing) return;
    const now = Date.now();
    if (clean === lastToken && now - lastScanAt < 2500) return;

    isProcessing = true;
    lastToken = clean;
    lastScanAt = now;
    const t0 = performance.now();

    try {
      const res = await fetch(`/api/scan/${encodeURIComponent(eventId)}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken: clean }),
      });
      const data = (await res.json()) as {
        valid: boolean;
        status: string;
        buyer_name?: string;
        tier_name?: string;
        message?: string;
        checked_in_at?: string;
        latencyMs?: number;
      };
      const totalMs = Math.round(performance.now() - t0);
      if (scanLog) {
        scanLog.textContent = `Last scan: ${data.status} (${totalMs}ms roundtrip / ${data.latencyMs ?? 0}ms edge)`;
      }
      showFlash({ ...data, latencyMs: totalMs });
    } catch {
      showFlash({ valid: false, status: 'NETWORK_ERROR', message: 'Check connection and retry' });
    }
  }

  if (manualForm && manualInput) {
    manualForm.addEventListener('submit', (e) => {
      e.preventDefault();
      void verifyToken(manualInput.value);
      manualInput.value = '';
    });
  }

  if (video && canvas && navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      if (statusPill) statusPill.textContent = 'Scanner Active • Aim at QR';

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const BarcodeDetectorCtor = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
        };
      }).BarcodeDetector;
      const detector = BarcodeDetectorCtor ? new BarcodeDetectorCtor({ formats: ['qr_code'] }) : null;

      const scanFrame = async () => {
        if (!isProcessing && video.readyState === video.HAVE_ENOUGH_DATA) {
          if (detector) {
            try {
              const codes = await detector.detect(video);
              if (codes.length > 0 && codes[0].rawValue) {
                void verifyToken(codes[0].rawValue);
              }
            } catch {
              // Fall through
            }
          } else if (ctx) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (decoded?.data) {
              void verifyToken(decoded.data);
            }
          }
        }
        window.requestAnimationFrame(() => {
          void scanFrame();
        });
      };

      window.requestAnimationFrame(() => {
        void scanFrame();
      });
    } catch {
      if (statusPill) {
        statusPill.textContent = 'Camera blocked — use manual paste below';
        statusPill.className = 'pill pill-warn';
      }
    }
  }
})();
