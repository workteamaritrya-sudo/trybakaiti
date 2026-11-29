// Admin Portal interactions: OTP login, logout, R2 poster upload, 60s event creator, attendees search/approve, PIN rotation
(function () {
  const hostMessage = document.getElementById('tb-host-auth-message');
  const hostLogin = document.getElementById('tb-host-login-form') as HTMLFormElement | null;
  const hostRegister = document.getElementById('tb-host-register-form') as HTMLFormElement | null;

  async function submitHostAuth(form: HTMLFormElement, action: 'login' | 'register') {
    if (hostMessage) hostMessage.style.display = 'none';
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (submit) { submit.disabled = true; submit.textContent = action === 'login' ? 'Signing in…' : 'Creating account…'; }
    const emailId = action === 'login' ? 'host-login-email' : 'host-register-email';
    const passwordId = action === 'login' ? 'host-login-password' : 'host-register-password';
    const payload: Record<string, string> = {
      email: (document.getElementById(emailId) as HTMLInputElement).value.trim(),
      password: (document.getElementById(passwordId) as HTMLInputElement).value,
    };
    if (action === 'register') payload.name = (document.getElementById('host-register-name') as HTMLInputElement).value.trim();
    try {
      const response = await fetch(`/api/auth/password/${action}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error || 'Could not sign in.');
      window.location.href = '/dashboard';
    } catch (error) {
      if (hostMessage) {
        hostMessage.className = 'alert alert-err';
        hostMessage.textContent = error instanceof Error ? error.message : 'Something went wrong.';
        hostMessage.style.display = 'block';
      }
      if (submit) { submit.disabled = false; submit.textContent = action === 'login' ? 'Sign in to host dashboard' : 'Create host account'; }
    }
  }
  hostLogin?.addEventListener('submit', (event) => { event.preventDefault(); void submitHostAuth(hostLogin, 'login'); });
  hostRegister?.addEventListener('submit', (event) => { event.preventDefault(); void submitHostAuth(hostRegister, 'register'); });

  // --- Logout ---
  const logoutBtn = document.getElementById('tb-logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/login';
    });
  }

  // --- OTP Login ---
  const reqForm = document.getElementById('tb-otp-request-form') as HTMLFormElement | null;
  const verifyForm = document.getElementById('tb-otp-verify-form') as HTMLFormElement | null;
  const loginMsg = document.getElementById('tb-login-msg');
  const emailInput = document.getElementById('loginEmail') as HTMLInputElement | null;

  if (reqForm && verifyForm && emailInput && loginMsg) {
    reqForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      loginMsg.style.display = 'none';
      const btn = document.getElementById('tb-send-otp-btn') as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = 'Sending OTP...';

      try {
        const res = await fetch('/api/auth/request-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailInput.value.trim() }),
        });
        const data = (await res.json()) as { message?: string; devOtp?: string; error?: string };
        if (!res.ok) throw new Error(data.error || 'Failed to send OTP');

        loginMsg.className = 'alert alert-ok';
        loginMsg.textContent = data.devOtp
          ? `${data.message} (Dev OTP: ${data.devOtp})`
          : data.message || 'OTP sent!';
        loginMsg.style.display = 'block';

        reqForm.style.display = 'none';
        verifyForm.style.display = 'block';
        const otpInput = document.getElementById('loginOtp') as HTMLInputElement | null;
        if (data.devOtp && otpInput) otpInput.value = data.devOtp;
      } catch (err) {
        loginMsg.className = 'alert alert-err';
        loginMsg.textContent = err instanceof Error ? err.message : 'Error sending OTP';
        loginMsg.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Send 6-Digit OTP';
      }
    });

    verifyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      loginMsg.style.display = 'none';
      const otpInput = document.getElementById('loginOtp') as HTMLInputElement;
      const nameInput = document.getElementById('loginName') as HTMLInputElement;
      const btn = document.getElementById('tb-verify-otp-btn') as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = 'Verifying...';

      try {
        const res = await fetch('/api/auth/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: emailInput.value.trim(),
            code: otpInput.value.trim(),
            name: nameInput.value.trim(),
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) throw new Error(data.error || 'Verification failed');
        window.location.href = '/dashboard';
      } catch (err) {
        loginMsg.className = 'alert alert-err';
        loginMsg.textContent = err instanceof Error ? err.message : 'Invalid OTP';
        loginMsg.style.display = 'block';
        btn.disabled = false;
        btn.textContent = 'Verify & Enter Dashboard';
      }
    });
  }

  // --- 60-Second Event Creator ---
  const createForm = document.getElementById('tb-create-event-form') as HTMLFormElement | null;
  const posterInput = document.getElementById('evtPosterFile') as HTMLInputElement | null;
  const posterUrlHidden = document.getElementById('evtPosterUrl') as HTMLInputElement | null;
  const posterPreview = document.getElementById('tb-poster-preview') as HTMLImageElement | null;
  const uploadStatus = document.getElementById('tb-upload-status');
  const tiersContainer = document.getElementById('tb-tiers-container');
  const addTierBtn = document.getElementById('tb-add-tier-btn');

  if (posterInput && posterUrlHidden && posterPreview && uploadStatus) {
    posterInput.addEventListener('change', async () => {
      const file = posterInput.files?.[0];
      if (!file) return;
      uploadStatus.textContent = 'Uploading to R2...';
      const fd = new FormData();
      fd.append('poster', file);
      try {
        const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) throw new Error(data.error || 'Upload failed');
        posterUrlHidden.value = data.url;
        posterPreview.src = data.url;
        uploadStatus.textContent = 'Uploaded ✓';
        uploadStatus.className = 'pill pill-ok';
      } catch (err) {
        uploadStatus.textContent = err instanceof Error ? err.message : 'Upload error';
        uploadStatus.className = 'pill pill-danger';
      }
    });
  }

  if (addTierBtn && tiersContainer) {
    addTierBtn.addEventListener('click', () => {
      const row = document.createElement('div');
      row.className = 'tb-tier-row';
      row.setAttribute('style', 'display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:8px;align-items:center;');
      row.innerHTML = `
        <input type="text" class="input tier-name" placeholder="Tier Name (e.g. VIP)" required />
        <input type="number" class="input tier-price tabular" placeholder="₹ Price" min="0" required />
        <input type="number" class="input tier-qty tabular" placeholder="Qty" min="1" required />
        <button type="button" class="btn btn-danger btn-sm tb-remove-tier" title="Remove">×</button>
      `;
      tiersContainer.appendChild(row);
    });

    tiersContainer.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('.tb-remove-tier');
      if (!btn) return;
      const rows = tiersContainer.querySelectorAll('.tb-tier-row');
      if (rows.length <= 1) return;
      btn.closest('.tb-tier-row')?.remove();
    });
  }

  if (createForm && tiersContainer) {
    createForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('tb-create-error');
      const okBox = document.getElementById('tb-create-success');
      const publishBtn = document.getElementById('tb-publish-btn') as HTMLButtonElement;
      if (errBox) errBox.style.display = 'none';
      if (okBox) okBox.style.display = 'none';

      const tiers = Array.from(tiersContainer.querySelectorAll('.tb-tier-row')).map((row) => ({
        name: (row.querySelector('.tier-name') as HTMLInputElement).value.trim(),
        price: Number((row.querySelector('.tier-price') as HTMLInputElement).value),
        total_qty: Number((row.querySelector('.tier-qty') as HTMLInputElement).value),
      }));

      const fd = new FormData(createForm);
      publishBtn.disabled = true;
      publishBtn.textContent = 'Publishing Live...';

      try {
        const res = await fetch('/api/admin/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: fd.get('title'),
            city: fd.get('city'),
            event_date: fd.get('event_date'),
            venue: fd.get('venue'),
            upi_id: fd.get('upi_id'),
            poster_url: fd.get('poster_url'),
            tiers,
          }),
        });
        const data = (await res.json()) as {
          event?: { id: string; slug: string };
          livePath?: string;
          liveUrl?: string;
          error?: string;
        };
        if (!res.ok || !data.event) throw new Error(data.error || 'Could not publish event.');

        if (okBox) {
          okBox.innerHTML = `Event published! Live at <a href="${data.liveUrl || data.livePath}" target="_blank" style="text-decoration:underline;">${data.livePath}</a> — redirecting to dashboard...`;
          okBox.style.display = 'block';
        }
        window.setTimeout(() => {
          window.location.href = `/event/${data.event!.id}/attendees`;
        }, 900);
      } catch (err) {
        if (errBox) {
          errBox.textContent = err instanceof Error ? err.message : 'Publish failed';
          errBox.style.display = 'block';
        }
        publishBtn.disabled = false;
        publishBtn.textContent = 'Publish Event & Generate Link';
      }
    });
  }

  // --- Attendees Table Search, Approve, Crew PIN Rotation ---
  const attendeesRoot = document.getElementById('tb-attendees-root');
  if (attendeesRoot) {
    const eventId = attendeesRoot.dataset.eventId || '';
    const searchEl = document.getElementById('tb-attendee-search') as HTMLInputElement | null;
    const statusEl = document.getElementById('tb-attendee-status') as HTMLSelectElement | null;
    const tbody = document.getElementById('tb-attendees-tbody');
    const rotateBtn = document.getElementById('tb-rotate-pin-btn') as HTMLButtonElement | null;
    const pinEl = document.getElementById('tb-crew-pin');

    let timer: number | undefined;

    function esc(s: string): string {
      return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    async function loadAttendees() {
      if (!tbody) return;
      const params = new URLSearchParams();
      if (searchEl?.value.trim()) params.set('q', searchEl.value.trim());
      if (statusEl?.value && statusEl.value !== 'ALL') params.set('status', statusEl.value);

      const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/attendees?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        attendees: Array<{
          id: string;
          buyer_name: string;
          buyer_phone: string;
          buyer_email: string;
          tier_name: string;
          amount: number;
          payment_status: string;
          utr_ref: string | null;
          checked_in: number;
          checked_in_at: string | null;
        }>;
      };

      if (data.attendees.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:32px;">No matching attendees.</td></tr>';
        return;
      }

      tbody.innerHTML = data.attendees
        .map((a) => {
          const pillCls =
            a.payment_status === 'PAID'
              ? 'pill-ok'
              : a.payment_status === 'PENDING'
                ? 'pill-warn'
                : 'pill-danger';
          return `<tr>
            <td><div style="font-weight:700;">${esc(a.buyer_name)}</div><div style="font-size:0.75rem;color:var(--muted);">${esc(a.buyer_email)}</div></td>
            <td class="mono tabular">${esc(a.buyer_phone)}</td>
            <td><div>${esc(a.tier_name)}</div><div class="tabular" style="font-size:0.75rem;color:var(--muted);">₹${Math.round(a.amount)}</div></td>
            <td class="mono">${esc(a.id)}</td>
            <td><span class="pill ${pillCls}">${a.payment_status}</span>${a.utr_ref ? `<div class="mono" style="font-size:0.72rem;color:var(--muted);margin-top:3px;">${esc(a.utr_ref)}</div>` : ''}</td>
            <td>${a.checked_in ? `<span class="pill pill-accent">IN • ${(a.checked_in_at || '').slice(11, 19)}</span>` : '<span style="color:var(--muted);font-size:0.8rem;">Not scanned</span>'}</td>
            <td>${a.payment_status === 'PENDING' ? `<button type="button" class="btn btn-primary btn-sm tb-approve-order-btn" data-order-id="${esc(a.id)}">Approve</button>` : '<span style="color:var(--muted);">—</span>'}</td>
          </tr>`;
        })
        .join('');
    }

    searchEl?.addEventListener('input', () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void loadAttendees(), 200);
    });
    statusEl?.addEventListener('change', () => void loadAttendees());

    tbody?.addEventListener('click', async (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.tb-approve-order-btn');
      if (!btn) return;
      const orderId = btn.dataset.orderId;
      if (!orderId) return;
      btn.disabled = true;
      btn.textContent = '...';
      const res = await fetch(
        `/api/admin/events/${encodeURIComponent(eventId)}/orders/${encodeURIComponent(orderId)}/approve`,
        { method: 'POST' },
      );
      if (res.ok) {
        await loadAttendees();
      } else {
        btn.disabled = false;
        btn.textContent = 'Approve';
      }
    });

    rotateBtn?.addEventListener('click', async () => {
      rotateBtn.disabled = true;
      const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/rotate-pin`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = (await res.json()) as { scanner_pin: string };
        if (pinEl) pinEl.textContent = data.scanner_pin;
      }
      rotateBtn.disabled = false;
    });
  }
})();
