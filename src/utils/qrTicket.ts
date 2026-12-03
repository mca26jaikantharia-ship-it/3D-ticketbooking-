import QRCode from 'qrcode';
import type { BookedTicket } from '../types/stadium';

export function generateBookingSignature(seedInput: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seedInput.length; i++) {
    const c = seedInput.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ (c + i), 2246822519);
  }
  const partA = (h1 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `${partA}-${partB}`;
}

export async function generateTicketQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0B111B',
      light: '#F8FAFC',
    },
  });
}

/**
 * Render a crisp, print-ready PNG stadium pass with embedded scannable QR code
 */
export async function downloadTicketPassPng(ticket: BookedTicket): Promise<void> {
  const w = 1080;
  const h = 560;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Deep stadium slate pass body
  ctx.fillStyle = '#0B111B';
  ctx.fillRect(0, 0, w, h);

  // Subtle top saffron accent strip
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, 0, w, 10);

  // Left ticket panel background
  ctx.fillStyle = '#121A29';
  ctx.fillRect(28, 32, 680, 496);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 32, 680, 496);

  // Right QR stub background
  ctx.fillStyle = '#162033';
  ctx.fillRect(724, 32, 328, 496);
  ctx.strokeRect(724, 32, 328, 496);

  // Venue & Match header
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('NARENDRA MODI STADIUM · MOTERA, AHMEDABAD', 56, 78);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 32px sans-serif';
  ctx.fillText(ticket.matchTitle, 56, 124);

  ctx.fillStyle = '#F59E0B';
  ctx.font = '600 20px sans-serif';
  ctx.fillText(`${ticket.matchDate}  ·  ${ticket.standName}`, 56, 162);

  // Hairline divider
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.beginPath();
  ctx.moveTo(56, 192);
  ctx.lineTo(680, 192);
  ctx.stroke();

  // Pass details grid
  const drawField = (label: string, value: string, x: number, y: number) => {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 15px sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 22px monospace';
    ctx.fillText(value, x, y + 30);
  };

  const seatSummary = ticket.seats.map((s) => `${s.rowLabel}-${s.seatNumber}`).join(', ');
  drawField('PASS HOLDER', ticket.holderName, 56, 234);
  drawField('BLOCK / TIER', `${ticket.blockCode} · ${ticket.tier}`, 380, 234);
  drawField('RESERVED SEATS', seatSummary, 56, 316);
  drawField('TOTAL PAID', `INR ${ticket.totalPaidInr.toLocaleString('en-IN')}`, 380, 316);
  drawField('OPTIMAL ENTRY GATE', ticket.entryGate.gateName.split('·')[0].trim(), 56, 398);
  drawField(
    'SHORTEST WALK PATH',
    `${ticket.entryGate.totalDistanceM}m (~${ticket.entryGate.estimatedWalkMin} min)`,
    380,
    398
  );

  // Footer verification code
  ctx.fillStyle = '#64748B';
  ctx.font = '500 14px monospace';
  ctx.fillText(`BOOKING ID: ${ticket.bookingId}   ·   SIG: ${ticket.signatureHash}`, 56, 496);

  // Draw QR code image onto right stub
  const qrImg = new Image();
  qrImg.src = ticket.qrDataUrl;
  await new Promise<void>((resolve) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = () => resolve();
  });

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(768, 76, 240, 240);
  ctx.drawImage(qrImg, 778, 86, 220, 220);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(ticket.bookingId, 888, 362);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 15px sans-serif';
  ctx.fillText('SCAN AT MOTERA TURNSTILE', 888, 394);
  ctx.fillStyle = '#10B981';
  ctx.font = '600 16px sans-serif';
  ctx.fillText('VERIFIED DIGITAL PASS', 888, 434);

  const link = document.createElement('a');
  link.download = `CricPass-${ticket.bookingId}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
