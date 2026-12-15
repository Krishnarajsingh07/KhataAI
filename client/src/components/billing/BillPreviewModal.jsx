/**
 * BillPreviewModal — invoice preview with:
 *  - Print (window.print)
 *  - PDF download (jsPDF + html2canvas)
 *  - WhatsApp share (with total outstanding balance from ledger)
 */
import { Download, MessageSquare, Printer, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/auth-context';
import { useTranslation } from '../../i18n/language-context';
import transactionService from '../../services/transactionService';
import DocumentsPanel from '../documents/DocumentsPanel';

// ─── Helpers ───────────────────────────────────────────────────────────────

const fmtINR = (n) => {
  const num = Number(n) || 0;
  return `₹${Math.abs(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';

const STATUS_STYLE = {
  paid:    { bg: '#ECFDF5', color: '#065F46', border: '#A7F3D0' },
  partial: { bg: '#FEF9EE', color: '#92400E', border: 'rgba(212,175,112,0.4)' },
  unpaid:  { bg: '#FEF2F2', color: '#991B1B', border: '#FECACA' },
};

const PRINT_CSS = `
@media print {
  body > *:not(#bill-print-root) { display: none !important; }
  #bill-print-root { display: block !important; }
  .no-print { display: none !important; }
  @page { margin: 16mm; size: A4; }
}
`;

// ─── Component ─────────────────────────────────────────────────────────────

export default function BillPreviewModal({ bill, onClose, autoPrint = false }) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const printRef = useRef(null);
  const [pdfLoading,   setPdfLoading]   = useState(false);
  const [waLoading,    setWaLoading]    = useState(false);

  useEffect(() => {
    const fn = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);

  useEffect(() => {
    const style = document.createElement('style');
    style.id = 'billing-print-css';
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);

  // "Save & Print" — open the print dialog once the invoice has rendered.
  useEffect(() => {
    if (!autoPrint || !bill) return undefined;
    const timer = setTimeout(() => {
      if (printRef.current) printRef.current.id = 'bill-print-root';
      window.print();
      if (printRef.current) printRef.current.id = '';
    }, 400);
    return () => clearTimeout(timer);
  }, [autoPrint, bill]);

  if (!bill) return null;

  const business     = user?.business || {};
  const statusStyle  = STATUS_STYLE[bill.paymentStatus] || STATUS_STYLE.unpaid;

  // ── Print ─────────────────────────────────────────────────────────────────
  const handlePrint = () => {
    if (printRef.current) printRef.current.id = 'bill-print-root';
    window.print();
    if (printRef.current) printRef.current.id = '';
  };

  // ── PDF download (jsPDF + html2canvas) ─────────────────────────────────
  const handleDownloadPDF = async () => {
    if (!printRef.current || pdfLoading) return;
    setPdfLoading(true);
    try {
      // Lazy-import to keep initial bundle size small
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas'),
      ]);

      const canvas = await html2canvas(printRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf     = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      const pageW   = pdf.internal.pageSize.getWidth();
      const pageH   = pdf.internal.pageSize.getHeight();
      const imgW    = pageW;
      const imgH    = (canvas.height * imgW) / canvas.width;

      let posY = 0;
      if (imgH <= pageH) {
        pdf.addImage(imgData, 'PNG', 0, 0, imgW, imgH);
      } else {
        // Multi-page support
        let remaining = imgH;
        while (remaining > 0) {
          pdf.addImage(imgData, 'PNG', 0, posY, imgW, imgH);
          remaining -= pageH;
          posY -= pageH;
          if (remaining > 0) pdf.addPage();
        }
      }

      pdf.save(`${bill.invoiceNumber}.pdf`);
    } catch (err) {
      console.error('PDF generation error:', err.message);
      alert('PDF generation failed. Please use Print instead.');
    } finally {
      setPdfLoading(false);
    }
  };

  // ── WhatsApp share (Priority 5 — includes previous outstanding) ─────────
  const handleWhatsApp = async () => {
    if (waLoading) return;
    setWaLoading(true);
    let previousOutstanding = 0;

    try {
      // Fetch the customer's total outstanding from the existing transaction ledger
      const res = await transactionService.getByCustomer(bill.customer?._id || bill.customer, {});
      const summary = res.data?.summary;
      if (summary) {
        // The ledger outstanding ALREADY includes the auto-created credit from this bill.
        // So total outstanding = ledger outstanding balance.
        // The new bill's pending is part of that — we just need to show the breakdown clearly.
        previousOutstanding = Math.max(0, (summary.outstandingBalance || 0) - (bill.pendingAmount || 0));
      }
    } catch {
      previousOutstanding = 0; // Fail gracefully — still send the message
    } finally {
      setWaLoading(false);
    }

    const phone          = bill.customer?.phone;
    const totalOutstanding = previousOutstanding + (bill.pendingAmount || 0);
    const bizName        = business.businessName || user?.name || 'KhataAI';

    const lines = (bill.lines || [])
      .map((l) => `  • ${l.serviceName}: ${l.quantity} ${l.unit} × ${fmtINR(l.rate)} = ${fmtINR(l.lineTotal)}`)
      .join('\n');

    const msgParts = [
      `Namaste ${bill.customer?.name || ''} Ji! 🙏`,
      '',
      `Your new bill has been generated by *${bizName}*.`,
      '',
      `📄 *Bill: ${bill.invoiceNumber}*`,
      `📅 Date: ${fmtDate(bill.billDate)}`,
      '',
      '*Items:*',
      lines,
      '',
      `Total Bill:        ${fmtINR(bill.grandTotal)}`,
      bill.discountAmount > 0 ? `Discount:          -${fmtINR(bill.discountAmount)}` : '',
      `Amount Paid:       ${fmtINR(bill.paidAmount)}`,
      bill.pendingAmount > 0 ? `Pending (New Bill): *${fmtINR(bill.pendingAmount)}*` : '',
    ].filter(Boolean);

    if (previousOutstanding > 0) {
      msgParts.push('', `Previous Outstanding: *${fmtINR(previousOutstanding)}*`);
    }

    if (totalOutstanding > 0) {
      msgParts.push('', `🔴 *TOTAL OUTSTANDING: ${fmtINR(totalOutstanding)}*`);
      msgParts.push('', 'Please clear your pending amount at your convenience.');
    } else {
      msgParts.push('', '✅ *All dues cleared. Thank you!*');
    }

    msgParts.push('', 'Thank you! 🙏', '_Powered by KhataAI_');

    const msg = msgParts.join('\n');
    const url = phone
      ? `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
        style={{ border: '1px solid #EDEBE8' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Toolbar */}
        <div className="no-print flex items-center justify-between px-6 py-3.5 border-b" style={{ borderColor: '#F5F5F3' }}>
          <span className="text-[15px] font-bold" style={{ color: '#1A1A1A' }}>Invoice {bill.invoiceNumber}</span>
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={handleWhatsApp} disabled={waLoading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold text-white transition disabled:opacity-60"
              style={{ background: '#25D366' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#1DAB55'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#25D366'; }}>
              <MessageSquare size={15} />
              {waLoading ? 'Loading…' : 'WhatsApp'}
            </button>
            <button type="button" onClick={handleDownloadPDF} disabled={pdfLoading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold text-white transition disabled:opacity-60"
              style={{ background: '#3B82F6' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#2563EB'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#3B82F6'; }}>
              <Download size={15} />
              {pdfLoading ? 'Generating…' : 'Download PDF'}
            </button>
            <button type="button" onClick={handlePrint}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition"
              style={{ background: '#F5F5F3', color: '#57534E' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#E7E5E4'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}>
              <Printer size={15} />
              Print
            </button>
            <button type="button" onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center transition"
              style={{ background: '#F5F5F3', color: '#78716C' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#E7E5E4'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#F5F5F3'; }}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Invoice body — printable / convertible to PDF */}
        <div ref={printRef} className="overflow-y-auto flex-1 px-8 py-7" style={{ background: 'white', fontFamily: 'Inter, sans-serif' }}>

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:justify-between gap-4 mb-7 pb-6 border-b" style={{ borderColor: '#F0EFED' }}>
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-white text-[16px]"
                  style={{ background: 'linear-gradient(135deg, #047857, #D4A574)' }}>K</div>
                <span className="font-bold text-[20px]" style={{ color: '#1A1A1A', letterSpacing: '-0.02em' }}>
                  {business.businessName || user?.name || 'KhataAI'}
                </span>
              </div>
              {business.businessAddress && <p className="text-[12.5px]" style={{ color: '#78716C' }}>{business.businessAddress}</p>}
              {business.businessPhone   && <p className="text-[12.5px]" style={{ color: '#78716C' }}>📞 {business.businessPhone}</p>}
              {business.gstNumber       && <p className="text-[12px] font-semibold mt-1" style={{ color: '#57534E' }}>GST: {business.gstNumber}</p>}
            </div>
            <div className="text-right">
              <p className="text-[26px] font-bold" style={{ color: '#1A1A1A', letterSpacing: '-0.03em' }}>INVOICE</p>
              <p className="text-[13.5px] font-semibold mt-1" style={{ color: '#047857' }}>{bill.invoiceNumber}</p>
              <p className="text-[12.5px] mt-0.5" style={{ color: '#78716C' }}>Date: {fmtDate(bill.billDate)}</p>
              <span className="inline-block mt-2 px-3 py-1 rounded-full text-[11.5px] font-bold uppercase tracking-wider"
                style={{ background: statusStyle.bg, color: statusStyle.color, border: `1px solid ${statusStyle.border}` }}>
                {bill.status === 'cancelled' ? 'CANCELLED' : bill.paymentStatus}
              </span>
            </div>
          </div>

          {/* Bill To */}
          <div className="mb-6">
            <p className="text-[11px] font-bold uppercase tracking-widest mb-1.5" style={{ color: '#A8A29E' }}>Bill To</p>
            <p className="text-[16px] font-bold" style={{ color: '#1A1A1A' }}>{bill.customer?.name || '—'}</p>
            {bill.customer?.phone   && <p className="text-[13px]" style={{ color: '#78716C' }}>+91 {bill.customer.phone}</p>}
            {bill.customer?.email   && <p className="text-[13px]" style={{ color: '#78716C' }}>{bill.customer.email}</p>}
            {bill.customer?.address && <p className="text-[13px]" style={{ color: '#78716C' }}>{bill.customer.address}</p>}
          </div>

          {/* Line items */}
          <div className="mb-6 overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr style={{ borderBottom: '2px solid #F0EFED' }}>
                  {['#', 'Item / Service', 'Rate', 'Qty / Unit', 'Total'].map((h, i) => (
                    <th key={h} className="pb-2.5 text-[11.5px] font-bold uppercase tracking-wider"
                      style={{ color: '#A8A29E', paddingRight: i === 0 ? 8 : 16 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(bill.lines || []).map((line, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid #F9F8F7' }}>
                    <td className="py-3 pr-2 text-[13px]" style={{ color: '#A8A29E' }}>{i + 1}</td>
                    <td className="py-3 pr-4"><p className="text-[14px] font-semibold" style={{ color: '#1A1A1A' }}>{line.serviceName}</p></td>
                    <td className="py-3 pr-4 text-[13.5px]" style={{ color: '#57534E' }}>{fmtINR(line.rate)}</td>
                    <td className="py-3 pr-4 text-[13.5px]" style={{ color: '#57534E' }}>{line.quantity} {line.unit}</td>
                    <td className="py-3 text-[14px] font-bold text-right" style={{ color: '#1A1A1A' }}>{fmtINR(line.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex justify-end mb-7">
            <div className="w-full max-w-xs space-y-2">
              <div className="flex justify-between text-[13.5px]">
                <span style={{ color: '#78716C' }}>Subtotal</span>
                <span style={{ color: '#1A1A1A', fontWeight: 600 }}>{fmtINR(bill.totalAmount)}</span>
              </div>
              {bill.additionalCharges > 0 && (
                <div className="flex justify-between text-[13.5px]">
                  <span style={{ color: '#78716C' }}>Other Charges</span>
                  <span style={{ color: '#1A1A1A', fontWeight: 600 }}>{fmtINR(bill.additionalCharges)}</span>
                </div>
              )}
              {bill.taxAmount > 0 && (
                <div className="flex justify-between text-[13.5px]">
                  <span style={{ color: '#78716C' }}>Tax</span>
                  <span style={{ color: '#1A1A1A', fontWeight: 600 }}>{fmtINR(bill.taxAmount)}</span>
                </div>
              )}
              {bill.discountAmount > 0 && (
                <div className="flex justify-between text-[13.5px]">
                  <span style={{ color: '#78716C' }}>Discount</span>
                  <span style={{ color: '#DC2626', fontWeight: 600 }}>−{fmtINR(bill.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[16px] font-bold py-2.5 border-t border-b" style={{ borderColor: '#E7E5E4', color: '#1A1A1A' }}>
                <span>Grand Total</span>
                <span>{fmtINR(bill.grandTotal)}</span>
              </div>
              <div className="flex justify-between text-[13.5px]">
                <span style={{ color: '#78716C' }}>Amount Paid</span>
                <span style={{ color: '#047857', fontWeight: 600 }}>{fmtINR(bill.paidAmount)}</span>
              </div>
              {bill.pendingAmount > 0 && (
                <div className="flex justify-between text-[14px] font-bold">
                  <span style={{ color: '#C2410C' }}>Pending Amount</span>
                  <span style={{ color: '#C2410C' }}>{fmtINR(bill.pendingAmount)}</span>
                </div>
              )}
              {bill.pendingAmount <= 0 && (
                <div className="flex justify-between text-[13.5px]">
                  <span style={{ color: '#047857', fontWeight: 600 }}>✅ Fully Paid</span>
                </div>
              )}
            </div>
          </div>

          {/* Description / Notes / Cancel reason */}
          {(bill.description || bill.notes || bill.cancelReason) && (
            <div className="pt-5 border-t" style={{ borderColor: '#F0EFED' }}>
              {bill.description  && (<div className="mb-2"><p className="text-[11px] font-bold uppercase tracking-widest mb-1" style={{ color: '#A8A29E' }}>Description</p><p className="text-[13.5px]" style={{ color: '#57534E' }}>{bill.description}</p></div>)}
              {bill.notes        && (<div className="mb-2"><p className="text-[11px] font-bold uppercase tracking-widest mb-1" style={{ color: '#A8A29E' }}>Notes</p><p className="text-[13.5px]" style={{ color: '#57534E' }}>{bill.notes}</p></div>)}
              {bill.cancelReason && (<div><p className="text-[11px] font-bold uppercase tracking-widest mb-1" style={{ color: '#DC2626' }}>Cancellation Reason</p><p className="text-[13.5px]" style={{ color: '#DC2626' }}>{bill.cancelReason}</p></div>)}
            </div>
          )}

          {/* Footer */}
          <div className="mt-8 pt-4 border-t text-center" style={{ borderColor: '#F0EFED' }}>
            <p className="text-[12px]" style={{ color: '#A8A29E' }}>Thank you for your business! · Generated by KhataAI</p>
          </div>
        </div>

        {/* Bill documents — excluded from print and from the generated PDF */}
        <div
          className="no-print px-8 py-5 border-t border-[#F5F5F3] bg-[#FAFAF9] max-h-[45vh] overflow-y-auto"
        >
          <DocumentsPanel
            context={{ bill: bill._id, customer: bill.customer?._id || bill.customer }}
            title={t('documents.billDocuments')}
            uploadDefaultType="bill_pdf"
          />
        </div>
      </div>
    </div>
  );
}
