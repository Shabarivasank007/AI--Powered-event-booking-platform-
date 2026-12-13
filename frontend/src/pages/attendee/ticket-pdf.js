export function ticketReference(id) {
  return 'EVT-' + String(id).padStart(6, '0');
}

export function ticketDate(startsAt) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZone: 'Asia/Kolkata', timeZoneName: 'short'
  }).format(new Date(startsAt));
}

export function ticketTotal(cents) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(cents / 100);
}

function textLines(context, text, font, width) {
  context.font = font;
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/)) {
    const candidate = line ? line + ' ' + word : word;
    if (line && context.measureText(candidate).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function makeTicketPdf(ticket) {
  const { jsPDF } = await import('jspdf');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Ticket drawing is unavailable in this browser.');
  const width = 1200;
  const font = 'Arial, sans-serif';
  const titleFont = 'bold 57px ' + font;
  const valueFont = 'bold 29px ' + font;
  const title = textLines(context, ticket.eventName, titleFont, 690);
  const details = [
    ['WHEN', ticketDate(ticket.startsAt)],
    ['VENUE', ticket.venue || 'See event details'],
    ['ATTENDEE', ticket.attendeeName || 'Booking holder']
  ].map(([label, value]) => ({ label, lines: textLines(context, value, valueFont, 690) }));
  const height = Math.max(635, 265 + title.length * 65
    + details.reduce((sum, detail) => sum + 47 + detail.lines.length * 36, 0));
  canvas.width = width;
  canvas.height = height;
  const cream = '#fff8e9';
  const ink = '#102a40';
  const blue = '#006d92';
  const orange = '#ffc55d';
  const paint = (text, x, y, size, color, weight = 'normal', maxWidth) => {
    context.font = weight + ' ' + size + 'px ' + font;
    context.fillStyle = color;
    context.fillText(text, x, y, maxWidth);
  };

  context.fillStyle = cream;
  context.fillRect(0, 0, width, height);
  const sky = context.createLinearGradient(0, 0, width, 0);
  sky.addColorStop(0, '#075579');
  sky.addColorStop(1, '#0088af');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, 145);
  context.fillStyle = orange;
  context.fillRect(0, 145, width, 7);
  paint('evento.', 48, 92, 65, cream, 'bold');
  context.textAlign = 'right';
  paint('E-TICKET', width - 48, 87, 27, cream, 'bold');
  context.textAlign = 'left';

  context.fillStyle = '#d7f5fc';
  context.fillRect(810, 152, 390, height - 152);
  context.strokeStyle = '#82bacb';
  context.lineWidth = 2;
  context.setLineDash([11, 9]);
  context.beginPath();
  context.moveTo(810, 152);
  context.lineTo(810, height);
  context.stroke();
  context.setLineDash([]);

  let baseline = 225;
  for (const line of title) {
    paint(line, 48, baseline, 57, ink, 'bold', 690);
    baseline += 65;
  }
  for (const detail of details) {
    paint(detail.label, 48, baseline, 19, blue, 'bold');
    baseline += 38;
    for (const line of detail.lines) {
      paint(line, 48, baseline, 29, ink, 'bold', 690);
      baseline += 36;
    }
    baseline += 9;
  }

  paint('BOOKING REFERENCE', 850, 226, 19, blue, 'bold');
  paint(ticketReference(ticket.id), 850, 279, 44, ink, 'bold', 300);
  paint('ADMISSION', 850, 354, 19, blue, 'bold');
  paint(ticket.tickets + (ticket.tickets === 1 ? ' ticket' : ' tickets'), 850, 396, 32, ink, 'bold');
  paint('BOOKING TOTAL', 850, 466, 19, blue, 'bold');
  paint(ticketTotal(ticket.totalCents), 850, 507, 32, ink, 'bold', 300);
  paint('CONFIRMED', 850, 580, 20, blue, 'bold');
  paint('Show this ticket at the venue.', 48, height - 35, 19, blue);

  const pageSize = [width / 2, height / 2];
  const pdf = new jsPDF({ orientation: width >= height ? 'landscape' : 'portrait', unit: 'pt', format: pageSize, compress: true });
  pdf.setProperties({ title: 'Evento E-ticket ' + ticketReference(ticket.id) });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, ...pageSize, undefined, 'FAST');
  return pdf;
}
