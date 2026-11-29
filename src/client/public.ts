// Discovery feed filtering + Event detail live seat counter & atomic booking
(function () {
  const chipsContainer = document.getElementById('tb-city-chips');
  const searchInput = document.getElementById('tb-search-input') as HTMLInputElement | null;
  const eventsGrid = document.getElementById('tb-events-grid');

  let activeCity =
    new URLSearchParams(window.location.search).get('city') ||
    chipsContainer?.querySelector<HTMLButtonElement>('.chip.active')?.dataset.city ||
    'all';
  let debounceTimer: number | undefined;

  async function refreshFeed() {
    if (!eventsGrid) return;
    const q = searchInput?.value.trim() || '';
    const params = new URLSearchParams();
    if (activeCity && activeCity !== 'all') params.set('city', activeCity);
    if (q) params.set('q', q);

    const nextUrl = params.toString() ? `/?${params.toString()}` : '/';
    window.history.replaceState({}, '', nextUrl);

    const res = await fetch(`/api/events?${params.toString()}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      events: Array<{
        slug: string;
        title: string;
        city: string;
        venue: string;
        event_date: string;
        poster_url: string;
        min_price: number;
        seats_left: number;
      }>;
    };

    if (data.events.length === 0) {
      eventsGrid.innerHTML = `
        <div class="card card-pad" style="grid-column:1/-1;text-align:center;padding:42px 20px;">
          <h3 style="margin:0 0 6px;">No events just yet.</h3>
          <p style="color:var(--muted);margin:0;">We’re getting the good stuff ready. Check back soon for plans worth leaving home for.</p>
        </div>`;
      return;
    }

    eventsGrid.innerHTML = data.events
      .map((ev) => {
        const dt = new Date(ev.event_date);
        const dateLabel = Number.isNaN(dt.getTime())
          ? ev.event_date
          : dt.toLocaleString('en-IN', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              hour: 'numeric',
              minute: '2-digit',
            });
        const priceLabel = ev.min_price > 0 ? `From ₹${Math.round(ev.min_price)}` : 'Free Entry';
        const seatsLabel = ev.seats_left > 0 ? `${ev.seats_left} left` : 'SOLD OUT';
        return `
          <a href="/e/${encodeURIComponent(ev.slug)}" class="card event-card">
            <div class="poster-wrap">
              <img src="${ev.poster_url || '/media/preset/default-night.svg'}" alt="" loading="lazy" />
              <span class="poster-badge">${escapeHtml(ev.city)}</span>
              <span class="poster-seats tabular">${seatsLabel}</span>
            </div>
            <div class="card-pad" style="display:flex;flex-direction:column;gap:6px;flex:1;">
              <div style="font-size:0.78rem;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:0.04em;">
                ${escapeHtml(dateLabel)}
              </div>
              <h2 style="font-size:1.05rem;font-weight:800;margin:0;letter-spacing:-0.01em;">
                ${escapeHtml(ev.title)}
              </h2>
              <p style="font-size:0.84rem;color:var(--muted);margin:0;">${escapeHtml(ev.venue)}</p>
              <div style="margin-top:auto;padding-top:10px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--border);">
                <span class="tabular" style="font-weight:800;font-size:1rem;">${priceLabel}</span>
                <span style="font-size:0.8125rem;font-weight:700;color:var(--accent);">Book →</span>
              </div>
            </div>
          </a>`;
      })
      .join('');
  }

  function escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  if (chipsContainer) {
    chipsContainer.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
      if (!btn) return;
      activeCity = btn.dataset.city || 'all';
      chipsContainer.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      btn.classList.add('active');
      void refreshFeed();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void refreshFeed();
      }, 220);
    });
  }

  // Event Detail Page
  const eventPage = document.getElementById('tb-event-page');
  const tierList = document.getElementById('tb-tier-list');
  const bookingForm = document.getElementById('tb-booking-form') as HTMLFormElement | null;
  const reserveBtn = document.getElementById('tb-reserve-btn') as HTMLButtonElement | null;
  const errorBox = document.getElementById('tb-booking-error');
  const seatCounter = document.getElementById('tb-live-seat-counter');

  if (eventPage && tierList && bookingForm && reserveBtn) {
    const slug = eventPage.dataset.slug || '';
    const eventId = eventPage.dataset.eventId || '';

    tierList.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.name !== 'tierId') return;
      tierList.querySelectorAll('.tier-option').forEach((el) => el.classList.remove('selected'));
      const parent = input.closest<HTMLElement>('.tier-option');
      if (parent) {
        parent.classList.add('selected');
        const price = Number(parent.dataset.price || 0);
        reserveBtn.textContent = `Lock Seat & Pay ₹${price.toLocaleString('en-IN')}`;
      }
    });

    async function pollLiveSeats() {
      if (!slug || document.visibilityState !== 'visible') return;
      const res = await fetch(`/api/events/${encodeURIComponent(slug)}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        event: { seats_left: number; tiers: Array<{ id: string; total_qty: number; sold_qty: number }> };
      };
      if (seatCounter) {
        seatCounter.textContent =
          data.event.seats_left > 0 ? `${data.event.seats_left} seats live` : 'SOLD OUT';
      }
      for (const tier of data.event.tiers) {
        const left = Math.max(0, tier.total_qty - tier.sold_qty);
        const opt = tierList?.querySelector<HTMLElement>(`[data-tier-id="${tier.id}"]`);
        if (!opt) continue;
        opt.dataset.left = String(left);
        const sub = opt.querySelector('.tabular');
        if (sub) {
          sub.textContent = left > 0 ? `${left} of ${tier.total_qty} remaining` : 'Sold out';
        }
        const radio = opt.querySelector<HTMLInputElement>('input[type="radio"]');
        if (radio) radio.disabled = left <= 0;
        opt.classList.toggle('soldout', left <= 0);
      }
    }

    window.setInterval(() => {
      void pollLiveSeats();
    }, 20000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void pollLiveSeats();
    });

    bookingForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (errorBox) errorBox.style.display = 'none';

      const selectedRadio = tierList.querySelector<HTMLInputElement>('input[name="tierId"]:checked');
      if (!selectedRadio) {
        if (errorBox) {
          errorBox.textContent = 'Please select an available ticket tier.';
          errorBox.style.display = 'block';
        }
        return;
      }

      const formData = new FormData(bookingForm);
      reserveBtn.disabled = true;
      const prevText = reserveBtn.textContent;
      reserveBtn.textContent = 'Locking Seat...';

      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId,
            tierId: selectedRadio.value,
            buyerName: formData.get('buyerName'),
            buyerPhone: formData.get('buyerPhone'),
            buyerEmail: formData.get('buyerEmail'),
          }),
        });
        const data = (await res.json()) as { checkoutUrl?: string; error?: string };
        if (!res.ok || !data.checkoutUrl) {
          throw new Error(data.error || 'Could not lock ticket.');
        }
        window.location.href = data.checkoutUrl;
      } catch (err) {
        if (errorBox) {
          errorBox.textContent = err instanceof Error ? err.message : 'Booking failed.';
          errorBox.style.display = 'block';
        }
        reserveBtn.disabled = false;
        reserveBtn.textContent = prevText;
        void pollLiveSeats();
      }
    });
  }
})();
