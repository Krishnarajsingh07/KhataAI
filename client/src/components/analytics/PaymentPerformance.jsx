import { Banknote, Coins, Percent, Wallet } from 'lucide-react';
import { useTranslation } from '../../i18n/language-context';
import { formatINR } from '../../utils/transactions';
import { ANALYTICS_PALETTE, formatPercent, pieColor } from '../../utils/analytics';

function Stat({ icon: Icon, label, value, accent }) {
  return (
    <div className="rounded-xl border p-3.5" style={{ borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}>
      <div className="flex items-center gap-2">
        <Icon size={15} color={accent} />
        <p className="text-[11.5px] font-medium" style={{ color: ANALYTICS_PALETTE.muted }}>
          {label}
        </p>
      </div>
      <p className="text-[19px] font-bold mt-1.5" style={{ color: ANALYTICS_PALETTE.darkText }}>
        {value}
      </p>
    </div>
  );
}

export default function PaymentPerformance({ data, loading, error }) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="rounded-2xl border p-5" style={{ borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}>
        <div className="h-6 w-48 rounded bg-stone-100 animate-pulse mb-4" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-stone-100 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border p-5 text-[13px]" style={{ borderColor: '#FECACA', background: '#FEF2F2', color: '#991B1B' }}>
        {t('analytics.ppError')}
      </div>
    );
  }

  const d = data || {};
  const methods = d.methods || [];
  const perf = (d.customerPerformance || []).slice(0, 8);

  return (
    <div className="rounded-2xl border overflow-hidden" style={{ borderColor: ANALYTICS_PALETTE.line, background: '#FFFFFF' }}>
      <div className="px-5 py-4 border-b" style={{ borderColor: ANALYTICS_PALETTE.line }}>
        <h3 className="text-[16px] font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
          {t('analytics.ppTitle')}
        </h3>
        <p className="text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
          {t('analytics.ppSubtitle')}
        </p>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat icon={Coins} label={t('analytics.ppTotalCollected')} value={formatINR(d.totalCollected)} accent={ANALYTICS_PALETTE.deepEmerald} />
          <Stat icon={Percent} label={t('analytics.ppCollectionPct')} value={formatPercent(d.collectionPercentage)} accent="#0F766E" />
          <Stat icon={Wallet} label={t('analytics.ppPendingAmount')} value={formatINR(d.pendingAmount)} accent="#B45309" />
          <Stat
            icon={Banknote}
            label={t('analytics.ppCreditToPayment')}
            value={d.creditToPaymentRatio === null || d.creditToPaymentRatio === undefined ? '—' : `${d.creditToPaymentRatio.toFixed(2)} : 1`}
            accent={ANALYTICS_PALETTE.champagneGold}
          />
        </div>

        <div>
          <p className="text-[12.5px] font-semibold mb-2" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {t('analytics.ppByMethod')}
          </p>
          {methods.length === 0 ? (
            <p className="text-[12.5px] py-3" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('analytics.ppNoMethods')}
            </p>
          ) : (
            <div className="space-y-2">
              {methods.map((m, i) => (
                <div key={m.method} className="flex items-center gap-3">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: pieColor(i) }} />
                  <span className="text-[12.5px] font-medium w-28" style={{ color: ANALYTICS_PALETTE.darkText }}>
                    {m.label}
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-stone-100 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, m.share)}%`, background: pieColor(i) }} />
                  </div>
                  <span className="text-[12px] w-24 text-right" style={{ color: ANALYTICS_PALETTE.muted }}>
                    {formatINR(m.amount)}
                  </span>
                  <span className="text-[11.5px] w-12 text-right font-semibold" style={{ color: ANALYTICS_PALETTE.darkText }}>
                    {formatPercent(m.share, 0)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="text-[12.5px] font-semibold mb-2" style={{ color: ANALYTICS_PALETTE.darkText }}>
            {t('analytics.ppCustomerWise')}
          </p>
          {perf.length === 0 ? (
            <p className="text-[12.5px] py-3" style={{ color: ANALYTICS_PALETTE.muted }}>
              {t('analytics.ppNoCustomerPayments')}
            </p>
          ) : (
            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full min-w-[580px]">
                <thead>
                  <tr className="text-left text-[11px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                    <th className="py-2 font-medium">{t('analytics.colCustomer')}</th>
                    <th className="py-2 font-medium text-right">{t('analytics.colCredit')}</th>
                    <th className="py-2 font-medium text-right">{t('analytics.colPayments')}</th>
                    <th className="py-2 font-medium text-right">{t('analytics.colRatio')}</th>
                    <th className="py-2 font-medium text-right">{t('analytics.colTxns')}</th>
                  </tr>
                </thead>
                <tbody>
                  {perf.map((c) => (
                    <tr key={c._id} className="border-t" style={{ borderColor: ANALYTICS_PALETTE.line }}>
                      <td className="py-2.5 text-[13px] font-medium" style={{ color: ANALYTICS_PALETTE.darkText }}>
                        {c.name}
                      </td>
                      <td className="py-2.5 text-[12.5px] text-right" style={{ color: ANALYTICS_PALETTE.muted }}>
                        {formatINR(c.credit)}
                      </td>
                      <td className="py-2.5 text-[12.5px] text-right font-semibold" style={{ color: ANALYTICS_PALETTE.deepEmerald }}>
                        {formatINR(c.payments)}
                      </td>
                      <td className="py-2.5 text-[12.5px] text-right" style={{ color: ANALYTICS_PALETTE.darkText }}>
                        {c.creditToPaymentRatio === null ? '—' : c.creditToPaymentRatio.toFixed(2)}
                      </td>
                      <td className="py-2.5 text-[12.5px] text-right" style={{ color: ANALYTICS_PALETTE.muted }}>
                        {c.transactions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
