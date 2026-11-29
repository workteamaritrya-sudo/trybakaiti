import { downloadPassPng, renderQrIntoElement } from './pass-card';

(function () {
  const errorBox = document.getElementById('tb-passes-error');
  const listEl = document.getElementById('tb-passes-list');
  const logoutBtn = document.getElementById('tb-customer-logout');

  if (!listEl) return;

  logoutBtn?.addEventListener('click', async () => {
    await fetch('/api/customer-auth/logout', { method: 'POST' });
    window.location.href = '/login';
  });

  interface PassItem {
    order_id: string;
    event_title: string;
    city: string;
    venue: string;
    event_date: string;
    tier_name: string;
    buyer_name: string;
    amount: number;
    qr_token: string;
    checked_in: number;
  }

  function escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function lookupPasses() {
    if (errorBox) errorBox.style.display = 'none';
    listEl!.innerHTML = '<div class="card card-pad" style="text-align:center;color:var(--muted);">Searching passes...</div>';

    try {
      const res = await fetch('/api/customer-auth/passes');
      const data = (await res.json()) as { passes?: PassItem[]; error?: string };
      if (res.status === 401) {
        window.location.href = '/login?next=%2Faccount';
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || 'Could not fetch passes.');
      }

      const passes = data.passes || [];
      if (passes.length === 0) {
        listEl!.innerHTML =
          '<div class="card card-pad" style="text-align:center;color:var(--muted);">No paid passes found for this mobile number yet.</div>';
        return;
      }

      listEl!.innerHTML = '';
      for (const p of passes) {
        const dt = new Date(p.event_date);
        const dateLabel = Number.isNaN(dt.getTime())
          ? p.event_date
          : dt.toLocaleString('en-IN', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              hour: 'numeric',
              minute: '2-digit',
            });

        const card = document.createElement('div');
        card.className = 'card card-pad';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:start;gap:12px;margin-bottom:12px;">
            <div>
              <span class="pill ${p.checked_in ? 'pill-accent' : 'pill-ok'}">
                ${p.checked_in ? 'CHECKED IN' : 'VALID PASS'}
              </span>
              <h2 style="font-size:1.15rem;font-weight:900;margin:8px 0 4px;">${escapeHtml(p.event_title)}</h2>
              <div style="font-size:0.84rem;color:var(--muted);">${escapeHtml(dateLabel)} • ${escapeHtml(p.venue)}, ${escapeHtml(p.city)}</div>
            </div>
            <div class="mono" style="font-size:0.78rem;color:var(--muted);">${escapeHtml(p.order_id)}</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;padding-top:12px;border-top:1px solid var(--border);">
            <div class="qr-slot" style="background:#fff;padding:10px;border-radius:12px;"></div>
            <div style="flex:1;min-width:180px;">
              <div style="font-weight:800;">${escapeHtml(p.buyer_name)}</div>
              <div style="font-size:0.85rem;color:var(--accent);font-weight:700;margin-bottom:10px;">${escapeHtml(p.tier_name)} • ₹${Math.round(p.amount)}</div>
              <button type="button" class="btn btn-primary btn-sm dl-btn">Download PNG Pass</button>
            </div>
          </div>
        `;
        listEl!.appendChild(card);

        const qrSlot = card.querySelector<HTMLElement>('.qr-slot');
        if (qrSlot) {
          await renderQrIntoElement(qrSlot, p.qr_token, 140);
        }

        const dlBtn = card.querySelector<HTMLButtonElement>('.dl-btn');
        if (dlBtn) {
          dlBtn.addEventListener('click', () => {
            void downloadPassPng({
              orderId: p.order_id,
              eventTitle: p.event_title,
              eventDate: dateLabel,
              venue: `${p.venue}, ${p.city}`,
              tierName: p.tier_name,
              buyerName: p.buyer_name,
              qrToken: p.qr_token,
            });
          });
        }
      }
    } catch (err) {
      listEl!.innerHTML = '';
      if (errorBox) {
        errorBox.textContent = err instanceof Error ? err.message : 'Lookup failed';
        errorBox.style.display = 'block';
      }
    }
  }

  void lookupPasses();
})();
