import { downloadPassPng, renderQrIntoElement } from './pass-card';

(async function () {
  const root = document.getElementById('tb-checkout-root');
  if (!root) return;

  const orderId = root.dataset.orderId || '';
  const upiUri = root.dataset.upiUri || '';
  let currentStatus = root.dataset.status || 'PENDING';
  let qrToken = root.dataset.qrToken || '';

  const pendingBox = document.getElementById('tb-payment-pending-box');
  const verifiedBox = document.getElementById('tb-ticket-verified-box');
  const statusAlert = document.getElementById('tb-checkout-status');
  const passQrContainer = document.getElementById('tb-pass-qr-container');
  const qrModal = document.getElementById('tb-qr-modal');
  const upiQrCanvas = document.getElementById('tb-upi-qr-canvas');
  const openQrBtn = document.getElementById('tb-open-qr-modal');
  const closeQrBtn = document.getElementById('tb-close-qr-modal');
  const utrForm = document.getElementById('tb-utr-form') as HTMLFormElement | null;
  const demoBtn = document.getElementById('tb-demo-verify-btn') as HTMLButtonElement | null;
  const downloadBtn = document.getElementById('tb-download-pass-btn');

  let modalPollTimer: number | undefined;

  async function showVerifiedTicket(token: string) {
    currentStatus = 'PAID';
    qrToken = token;
    if (pendingBox) pendingBox.style.display = 'none';
    if (verifiedBox) verifiedBox.style.display = 'block';
    if (qrModal) qrModal.classList.remove('open');
    if (modalPollTimer) window.clearInterval(modalPollTimer);
    if (passQrContainer && token) {
      await renderQrIntoElement(passQrContainer, token, 210);
    }
  }

  if (currentStatus === 'PAID' && qrToken) {
    await showVerifiedTicket(qrToken);
  }

  async function checkPaymentStatus() {
    if (!orderId || currentStatus === 'PAID') return;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        order: { payment_status: string; qr_token: string | null };
      };
      if (data.order.payment_status === 'PAID' && data.order.qr_token) {
        await showVerifiedTicket(data.order.qr_token);
      } else if (data.order.payment_status === 'EXPIRED') {
        window.location.reload();
      } else if (statusAlert) {
        statusAlert.textContent =
          'Checked UPI status: still awaiting confirmation. If you already paid, enter your 12-digit UTR below.';
      }
    } catch {
      // Ignore transient network errors on background resume
    }
  }

  // Track UPI app launch so returning from GPay/PhonePe/Paytm triggers instant status verification
  document.querySelectorAll('.tb-upi-launch').forEach((btn) => {
    btn.addEventListener('click', () => {
      sessionStorage.setItem(`tb_upi_launched_${orderId}`, String(Date.now()));
      if (statusAlert) {
        statusAlert.textContent = 'Opening UPI app... Come back to this screen after paying.';
      }
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && currentStatus === 'PENDING') {
      const launched = sessionStorage.getItem(`tb_upi_launched_${orderId}`);
      if (launched) {
        if (statusAlert) {
          statusAlert.textContent = 'Checking payment confirmation...';
        }
        void checkPaymentStatus();
      }
    }
  });

  window.addEventListener('focus', () => {
    if (currentStatus === 'PENDING' && sessionStorage.getItem(`tb_upi_launched_${orderId}`)) {
      void checkPaymentStatus();
    }
  });

  if (openQrBtn && qrModal && upiQrCanvas) {
    openQrBtn.addEventListener('click', async () => {
      qrModal.classList.add('open');
      await renderQrIntoElement(upiQrCanvas, upiUri, 240);
      modalPollTimer = window.setInterval(() => {
        void checkPaymentStatus();
      }, 3500);
    });
  }

  if (closeQrBtn && qrModal) {
    closeQrBtn.addEventListener('click', () => {
      qrModal.classList.remove('open');
      if (modalPollTimer) window.clearInterval(modalPollTimer);
    });
  }

  async function submitVerification(payload: { mode: 'utr' | 'demo'; utrRef?: string }) {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/verify-upi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      status?: string;
      message?: string;
      error?: string;
      order?: { qr_token: string };
    };
    if (!res.ok && res.status !== 202) {
      throw new Error(data.error || 'Verification failed');
    }
    if (res.status === 202) {
      if (statusAlert) {
        statusAlert.className = 'alert alert-ok';
        statusAlert.textContent = data.message || 'UTR submitted! Awaiting confirmation.';
      }
      return;
    }
    if (data.order?.qr_token) {
      await showVerifiedTicket(data.order.qr_token);
    }
  }

  if (utrForm) {
    utrForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('utrRef') as HTMLInputElement | null;
      const utrRef = input?.value.trim() || '';
      try {
        await submitVerification({ mode: 'utr', utrRef });
      } catch (err) {
        if (statusAlert) {
          statusAlert.className = 'alert alert-err';
          statusAlert.textContent = err instanceof Error ? err.message : 'Invalid UTR';
        }
      }
    });
  }

  if (demoBtn) {
    demoBtn.addEventListener('click', async () => {
      demoBtn.disabled = true;
      demoBtn.textContent = 'Generating Cryptographic QR Pass...';
      try {
        await submitVerification({ mode: 'demo' });
      } catch (err) {
        demoBtn.disabled = false;
        demoBtn.textContent = 'Simulate Instant UPI Confirmation (Sandbox)';
        if (statusAlert) {
          statusAlert.className = 'alert alert-err';
          statusAlert.textContent = err instanceof Error ? err.message : 'Verification failed';
        }
      }
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener('click', () => {
      if (!qrToken) return;
      void downloadPassPng({
        orderId,
        eventTitle: root.dataset.eventTitle || 'TryBakaiti Event',
        eventDate: root.dataset.eventDate || '',
        venue: root.dataset.venue || '',
        tierName: root.dataset.tierName || 'General',
        buyerName: root.dataset.buyerName || '',
        qrToken,
      });
    });
  }
})();
