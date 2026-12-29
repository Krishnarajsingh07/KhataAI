import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Loader2, RefreshCw, XCircle } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Toast from '../components/ui/Toast';
import api from '../services/api';

const cardStyle = { border: '1px solid #EDEBE8', background: 'var(--surface)' };

export default function WhatsAppSettingsPage() {
  const [status, setStatus] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statusRes, statsRes] = await Promise.allSettled([
        api.get('/whatsapp/status'),
        api.get('/reminders/delivery-stats'),
      ]);
      if (statusRes.status === 'fulfilled') {
        setStatus(statusRes.value.data);
      } else {
        setStatus(null);
        setError(
          statusRes.reason?.response?.data?.message || 'Could not read WhatsApp configuration.'
        );
      }
      setStats(statsRes.status === 'fulfilled' ? statsRes.value.data?.deliveryStats || null : null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => { await load(); })();
  }, [load]);

  const configured = Boolean(status?.configured);
  const whatsapp = stats?.byChannel?.whatsapp || null;

  return (
    <DashboardLayout breadcrumb="WhatsApp Business">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold" style={{ color: 'var(--text)' }}>WhatsApp Business</h1>
            <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
              Send payment reminders through the official WhatsApp Business (Meta Cloud API).
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] font-semibold"
            style={{ background: 'var(--surface)', color: 'var(--muted)', ...cardStyle }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        {error && (
          <div
            className="flex items-center gap-2 rounded-xl px-4 py-3 text-[13px]"
            style={{ background: 'var(--danger-soft)', color: '#B91C1C', border: '1px solid #FECACA' }}
          >
            <AlertCircle size={15} /> {error}
          </div>
        )}

        <section className="rounded-2xl p-5" style={cardStyle}>
          <h2 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>Connection</h2>

          {loading ? (
            <div className="mt-4 flex items-center gap-2 text-[13px]" style={{ color: 'var(--muted)' }}>
              <Loader2 size={15} className="animate-spin" /> Checking configuration…
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-3">
                {configured ? (
                  <CheckCircle size={20} style={{ color: '#047857' }} />
                ) : (
                  <XCircle size={20} style={{ color: '#B91C1C' }} />
                )}
                <div>
                  <p className="text-[14px] font-semibold capitalize" style={{ color: 'var(--text)' }}>
                    {status?.status || 'unknown'}
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--muted)' }}>
                    Provider: {status?.provider || 'meta_cloud_api'}
                  </p>
                </div>
              </div>

              <p className="text-[13px]" style={{ color: 'var(--muted)' }}>
                {status?.message || 'WhatsApp configuration is read from the server environment.'}
              </p>

              {!configured && (
                <div
                  className="rounded-xl px-4 py-3 text-[12.5px]"
                  style={{ background: '#FFFBEB', color: '#92400E', border: '1px solid #FDE68A' }}
                >
                  <p className="font-semibold mb-1">To enable real WhatsApp delivery, set these in the server environment (server/.env):</p>
                  <ul className="list-disc pl-5 space-y-0.5">
                    <li>WHATSAPP_ACCESS_TOKEN</li>
                    <li>WHATSAPP_PHONE_NUMBER_ID</li>
                    <li>WHATSAPP_BUSINESS_ACCOUNT_ID</li>
                    <li>WHATSAPP_VERIFY_TOKEN</li>
                  </ul>
                  <p className="mt-1">
                    Credentials cannot be changed from this screen. Reminders are never reported as
                    sent until the provider confirms delivery.
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="rounded-2xl p-5" style={cardStyle}>
          <h2 className="text-[15px] font-bold" style={{ color: 'var(--text)' }}>WhatsApp reminder delivery</h2>
          {whatsapp ? (
            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
              {[
                { label: 'Total', value: whatsapp.total },
                { label: 'Sent', value: whatsapp.sent },
                { label: 'Failed', value: whatsapp.failed },
                { label: 'Prepared', value: whatsapp.prepared },
                { label: 'Not sent', value: whatsapp.notSent },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl p-3" style={{ background: 'var(--surface)', border: '1px solid #F0EFED' }}>
                  <p className="text-[12px] font-medium" style={{ color: 'var(--muted)' }}>{kpi.label}</p>
                  <p className="mt-1 text-[20px] font-bold" style={{ color: 'var(--text)' }}>{kpi.value}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-[13px]" style={{ color: 'var(--muted)' }}>
              No WhatsApp reminder statistics available yet.
            </p>
          )}
          <p className="mt-4 text-[12.5px]" style={{ color: 'var(--muted)' }}>
            Messages are only sent when the owner enabled payment reminders and the customer has
            recorded WhatsApp consent and has not opted out. Configure language-aware reminders from
            the Reminders page.
          </p>
        </section>
      </div>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </DashboardLayout>
  );
}
