import QRCode from 'qrcode';

export async function renderQrIntoElement(container: HTMLElement, text: string, size = 210): Promise<void> {
  container.innerHTML = '';
  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, text, {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#09090b', light: '#ffffff' },
  });
  canvas.style.borderRadius = '8px';
  container.appendChild(canvas);
}

export async function downloadPassPng(params: {
  orderId: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  tierName: string;
  buyerName: string;
  qrToken: string;
}): Promise<void> {
  const card = document.createElement('canvas');
  card.width = 720;
  card.height = 1040;
  const ctx = card.getContext('2d');
  if (!ctx) return;

  // Dark ticket background
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, card.width, card.height);

  // Outer border
  ctx.strokeStyle = '#27272f';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, card.width - 48, card.height - 48);

  // Header accent bar
  ctx.fillStyle = '#a3e635';
  ctx.fillRect(24, 24, card.width - 48, 12);

  // Brand
  ctx.fillStyle = '#a3e635';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('TRYBAKAITI • VERIFIED ENTRY PASS', 56, 86);

  // Event title (wrapped cleanly)
  ctx.fillStyle = '#fafafa';
  ctx.font = 'bold 42px system-ui, sans-serif';
  const words = params.eventTitle.split(' ');
  let line = '';
  let y = 152;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 600 && line) {
      ctx.fillText(line, 56, y);
      line = word;
      y += 50;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 56, y);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText(params.eventDate, 56, y + 48);
  ctx.fillText(params.venue.slice(0, 48), 56, y + 84);

  // QR white container
  const qrBoxSize = 380;
  const qrX = (card.width - qrBoxSize) / 2;
  const qrY = 390;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(qrX, qrY, qrBoxSize, qrBoxSize, 24);
  ctx.fill();

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, params.qrToken, {
    width: 340,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#09090b', light: '#ffffff' },
  });
  ctx.drawImage(qrCanvas, qrX + 20, qrY + 20);

  // Attendee footer
  ctx.fillStyle = '#fafafa';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(params.buyerName, 56, 845);

  ctx.fillStyle = '#a3e635';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(params.tierName, 56, 888);

  ctx.fillStyle = '#71717a';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`ORDER ${params.orderId}`, 56, 945);

  const link = document.createElement('a');
  link.download = `TryBakaiti-${params.orderId}.png`;
  link.href = card.toDataURL('image/png');
  link.click();
}
