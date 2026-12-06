/**
 * Day 8 — Downloadable report generation.
 *
 *   • CSV transaction export   (real transaction rows)
 *   • CSV monthly summary      (aggregated per-month figures)
 *   • PDF financial report     (overview + collections + customers + monthly)
 *
 * All data is produced from the authenticated user's own records — the caller
 * (analyticsController) resolves the owner from the JWT before calling here.
 *
 * NOTE: PDFKit's built-in Helvetica font uses WinAnsi encoding which has no
 * glyph for the "₹" (U+20B9) character, so the PDF renders currency as
 * "Rs. 1,23,456" to stay legible on every PDF reader. CSV uses UTF-8 with a
 * BOM and can safely contain "₹".
 */
const PDFDocument = require('pdfkit');

const IST_OFFSET_MS = 330 * 60 * 1000;

const pad2 = (n) => String(n).padStart(2, '0');

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const num = (v) => Number(v) || 0;

const formatQty = (amount) => {
  const n = num(amount);
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
};

/** Indian-grouped money with the rupee glyph for CSV (UTF-8 safe). */
const moneyINR = (amount) => `₹${formatQty(amount)}`;
/** PDF-safe money (no rupee glyph — see file header note). */
const moneyRs = (amount) => `Rs. ${formatQty(amount)}`;

const istPartsFrom = (dateVal) => {
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
};

const formatISTDate = (dateVal) => {
  const p = istPartsFrom(dateVal);
  if (!p) return '';
  return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
};

const formatISTDateTime = (dateVal) => {
  const p = istPartsFrom(dateVal);
  if (!p) return '';
  return `${pad2(p.day)}/${pad2(p.month)}/${p.year} ${pad2(p.hour)}:${pad2(p.minute)}`;
};

// ─── CSV ────────────────────────────────────────────────────────────────────

const csvCell = (value) => {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toCsv = (headers, rows) => {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  // UTF-8 BOM + CRLF so Excel opens Indian text correctly.
  return `\uFEFF${lines.join('\r\n')}\r\n`;
};

const buildTransactionsCsv = (transactions) => {
  const headers = [
    'Date (IST)',
    'Customer',
    'Phone',
    'Type',
    'Amount (INR)',
    'Payment Method',
    'Description',
    'Notes',
  ];
  const rows = transactions.map((t) => {
    const cust = t.customer && typeof t.customer === 'object' ? t.customer : null;
    return [
      formatISTDateTime(t.transactionDate),
      cust?.name || '',
      cust?.phone || '',
      t.type,
      round2(t.amount).toFixed(2),
      t.paymentMethod || '',
      t.description || '',
      t.notes || '',
    ];
  });
  return toCsv(headers, rows);
};

const buildMonthlySummaryCsv = (months) => {
  const headers = [
    'Month',
    'Total Credit (INR)',
    'Total Payments (INR)',
    'Net Movement (INR)',
    'Outstanding (INR)',
    'Collection Rate (%)',
    'Transactions',
  ];
  const rows = months.map((m) => [
    m.label || m.month,
    round2(m.credit).toFixed(2),
    round2(m.payments).toFixed(2),
    round2(m.net).toFixed(2),
    round2(m.outstanding).toFixed(2),
    m.credit > 0 ? round2((m.payments / m.credit) * 100).toFixed(2) : '0.00',
    m.transactions,
  ]);
  return toCsv(headers, rows);
};

// ─── PDF ────────────────────────────────────────────────────────────────────

const COLORS = {
  emerald: '#064E3B',
  emeraldDark: '#022C22',
  gold: '#D4AF70',
  text: '#1F2937',
  muted: '#6B7280',
  line: '#E5E7EB',
  lightBg: '#F7F8F7',
};

const drawHeader = (doc, title, subtitle) => {
  doc.rect(0, 0, doc.page.width, 92).fill(COLORS.emerald);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(20).text('KhataAI', 50, 30);
  doc.fillColor(COLORS.gold).font('Helvetica').fontSize(11).text('Financial Analytics Report', 50, 56);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(13).text(title, 50, 30, {
    align: 'right',
    width: doc.page.width - 100,
  });
  if (subtitle) {
    doc.fillColor('#D1FAE5').font('Helvetica').fontSize(10).text(subtitle, 50, 56, {
      align: 'right',
      width: doc.page.width - 100,
    });
  }
  doc.fillColor(COLORS.text);
  doc.y = 120;
};

const sectionTitle = (doc, text) => {
  doc.moveDown(0.6);
  doc.fillColor(COLORS.emerald).font('Helvetica-Bold').fontSize(13).text(text);
  doc.moveDown(0.3);
  doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).strokeColor(COLORS.line).stroke();
  doc.moveDown(0.4);
  doc.fillColor(COLORS.text);
};

const ensureSpace = (doc, needed) => {
  if (doc.y + needed > doc.page.height - 60) {
    doc.addPage();
    doc.y = 60;
  }
};

const drawTable = (doc, columns, rows) => {
  const startX = 50;
  const tableWidth = doc.page.width - 100;
  const totalWeight = columns.reduce((s, c) => s + c.width, 0);
  const colX = [];
  let cursor = startX;
  for (const col of columns) {
    colX.push(cursor);
    cursor += (col.width / totalWeight) * tableWidth;
  }
  const widthOf = (i) => (columns[i].width / totalWeight) * tableWidth;

  const drawRow = (cells, { bold = false, bg = null } = {}) => {
    ensureSpace(doc, 22);
    const y = doc.y;
    const rowHeight = 20;
    if (bg) {
      doc.rect(startX, y - 2, tableWidth, rowHeight).fill(bg);
    }
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).fillColor(COLORS.text);
    cells.forEach((cell, i) => {
      doc.text(String(cell ?? ''), colX[i] + 4, y + 3, {
        width: widthOf(i) - 8,
        align: columns[i].align || 'left',
        lineBreak: false,
        ellipsis: true,
      });
    });
    doc.y = y + rowHeight;
    doc.moveTo(startX, doc.y - 2).lineTo(startX + tableWidth, doc.y - 2).strokeColor(COLORS.line).stroke();
  };

  drawRow(
    columns.map((c) => c.label),
    { bold: true }
  );
  doc.y += 2;
  for (const row of rows) {
    drawRow(row);
  }
  doc.y += 4;
};

const buildReportPdf = async (payload) => {
  const {
    ownerName,
    ownerEmail,
    rangeLabel,
    generatedAt,
    overview,
    monthly,
    collections,
    customers,
  } = payload;

  const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });

  const chunks = [];
  const done = new Promise((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  drawHeader(doc, 'Business Report', rangeLabel);

  doc.fillColor(COLORS.muted).font('Helvetica').fontSize(9.5);
  doc.text(`Business: ${ownerName || 'Account owner'}${ownerEmail ? ` (${ownerEmail})` : ''}`);
  doc.text(`Reporting period: ${rangeLabel}`);
  doc.text(`Generated: ${formatISTDateTime(generatedAt)} IST`);

  // ── Financial overview ──
  sectionTitle(doc, 'Financial Overview');
  const avgCredit = overview.averageCreditPerCustomer ?? 0;
  const ovRows = [
    ['Total Credit (in period)', moneyRs(overview.totalCredit)],
    ['Total Payments Received (in period)', moneyRs(overview.totalPayments)],
    ['Outstanding Balance (as of period end)', moneyRs(overview.outstandingBalance)],
    ['Collection Rate', `${round2(overview.collectionRate).toFixed(2)} %`],
    ['Total Customers', String(overview.totalCustomers ?? 0)],
    ['Average Credit per Customer', moneyRs(avgCredit)],
  ];
  drawTable(
    doc,
    [
      { label: 'Metric', width: 3 },
      { label: 'Value', width: 1.4, align: 'right' },
    ],
    ovRows
  );

  // ── Payment performance ──
  sectionTitle(doc, 'Payment Performance');
  const methodRows =
    collections && collections.methods && collections.methods.length
      ? collections.methods.map((m) => [
          `${m.label} (${m.count})`,
          moneyRs(m.amount),
          `${round2(m.share).toFixed(2)} %`,
        ])
      : [['No payment records in this period', '—', '—']];
  drawTable(
    doc,
    [
      { label: 'Payment Method (count)', width: 2.4 },
      { label: 'Collected', width: 1.3, align: 'right' },
      { label: 'Share', width: 1, align: 'right' },
    ],
    methodRows
  );
  if (collections) {
    doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.text);
    doc.text(`Collection percentage: ${round2(collections.collectionPercentage).toFixed(2)} %`);
    doc.text(`Pending amount: ${moneyRs(collections.pendingAmount)}`);
    doc.text(
      `Credit-to-payment ratio: ${
        collections.creditToPaymentRatio === null
          ? '—'
          : round2(collections.creditToPaymentRatio).toFixed(2)
      }`
    );
  }

  // ── Customer performance ──
  sectionTitle(doc, 'Customer Performance (Top 10 by Outstanding)');
  const custRows =
    customers && customers.topByOutstanding && customers.topByOutstanding.length
      ? customers.topByOutstanding.map((c) => [
          c.name,
          c.phone || '—',
          moneyRs(c.totalCredit),
          moneyRs(c.totalPayments),
          moneyRs(c.outstandingBalance),
          c.dueStatus?.isOverdue ? `Overdue ${c.dueStatus.overdueDays}d` : '—',
        ])
      : [['No outstanding balances', '—', '—', '—', '—', '—']];
  drawTable(
    doc,
    [
      { label: 'Customer', width: 2 },
      { label: 'Phone', width: 1.1 },
      { label: 'Credit', width: 1.2, align: 'right' },
      { label: 'Payments', width: 1.2, align: 'right' },
      { label: 'Outstanding', width: 1.3, align: 'right' },
      { label: 'Due', width: 1.1, align: 'right' },
    ],
    custRows
  );

  // ── Monthly statistics ──
  sectionTitle(doc, 'Monthly Statistics');
  const monRows =
    monthly && monthly.months && monthly.months.length
      ? monthly.months.map((m) => [
          m.label,
          moneyRs(m.credit),
          moneyRs(m.payments),
          moneyRs(m.outstanding),
          String(m.transactions),
        ])
      : [['No monthly activity in this period', '—', '—', '—', '—']];
  drawTable(
    doc,
    [
      { label: 'Month', width: 1.6 },
      { label: 'Credit', width: 1.3, align: 'right' },
      { label: 'Payments', width: 1.3, align: 'right' },
      { label: 'Outstanding', width: 1.4, align: 'right' },
      { label: 'Txns', width: 0.8, align: 'right' },
    ],
    monRows
  );

  // ── Footer on every page ──
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    doc
      .fillColor(COLORS.muted)
      .font('Helvetica')
      .fontSize(8)
      .text(
        'KhataAI — generated from your own financial records. Figures are computed from stored transactions.',
        50,
        doc.page.height - 40,
        { width: doc.page.width - 100, align: 'center' }
      );
  }

  doc.end();
  return done;
};

module.exports = {
  buildTransactionsCsv,
  buildMonthlySummaryCsv,
  buildReportPdf,
  formatISTDate,
  formatISTDateTime,
  moneyINR,
  moneyRs,
  toCsv,
};
