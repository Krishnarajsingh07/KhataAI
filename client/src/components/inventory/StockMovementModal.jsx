import { Loader2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '../../i18n/language-context';
import inventoryService from '../../services/inventoryService';
import { ANALYTICS_PALETTE, todayInputValue } from '../../utils/analytics';

const inputStyle = (hasError) => ({
  borderColor: hasError ? '#FCA5A5' : '#E7E5E4',
  background: hasError ? '#FEF2F2' : 'white',
  color: '#1A1A1A',
});
const inputClass = 'w-full px-3.5 py-2.5 text-[13.5px] rounded-xl border outline-none transition-all';

/**
 * One modal for the three manual stock operations.
 * mode: 'add' (purchase/opening) · 'adjust' · 'return'
 */
export default function StockMovementModal({ mode, product, catalogue = [], onClose, onSaved }) {
  const { t } = useTranslation();
  const isAdd = mode === 'add';
  const isAdjust = mode === 'adjust';
  const isReturn = mode === 'return';

  const [form, setForm] = useState({
    serviceId: product?._id || '',
    type: 'purchase',
    direction: isReturn ? 'in' : 'in',
    quantity: '',
    unitCost: '',
    reason: '',
    supplier: product?.supplier || '',
    supplierPhone: product?.supplierPhone || '',
    expiryDate: '',
    movementDate: todayInputValue(),
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    const fn = (e) => { if (e.key === 'Escape' && !loading) onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [loading, onClose]);

  const selected = useMemo(
    () => catalogue.find((s) => s._id === form.serviceId) || product || null,
    [catalogue, form.serviceId, product]
  );
  const unitLabel = selected?.unit || '';

  const change = (field, value) => {
    setForm((p) => ({ ...p, [field]: value }));
    if (errors[field]) setErrors((p) => ({ ...p, [field]: '' }));
    if (serverError) setServerError('');
  };

  const title = isAdd ? t('inventory.addStockTitle') : isAdjust ? t('inventory.adjustTitle') : t('inventory.returnTitle');
  const subtitle = isAdd ? t('inventory.addStockSub') : isAdjust ? t('inventory.adjustSub') : t('inventory.returnSub');

  const validate = () => {
    const e = {};
    if (!form.serviceId) e.serviceId = t('inventory.fieldProduct');
    const qty = Number(form.quantity);
    if (!form.quantity || Number.isNaN(qty) || qty <= 0) e.quantity = t('inventory.fieldQuantity');
    if ((isAdjust || isReturn) && !form.reason.trim()) e.reason = t('inventory.fieldReason');
    return e;
  };

  const handleSubmit = async (evt) => {
    evt.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setLoading(true);
    setServerError('');
    try {
      const qty = Number(form.quantity);
      let res;
      if (isAdd) {
        res = await inventoryService.addStock({
          serviceId: form.serviceId,
          type: form.type,
          quantity: qty,
          unitCost: form.unitCost === '' ? undefined : Number(form.unitCost),
          reason: form.reason.trim(),
          supplier: form.supplier.trim(),
          supplierPhone: form.supplierPhone.trim(),
          expiryDate: form.expiryDate || undefined,
          movementDate: form.movementDate,
        });
      } else if (isAdjust) {
        res = await inventoryService.adjustStock({
          serviceId: form.serviceId,
          direction: form.direction,
          quantity: qty,
          reason: form.reason.trim(),
          movementDate: form.movementDate,
        });
      } else {
        res = await inventoryService.returnStock({
          serviceId: form.serviceId,
          direction: form.direction,
          quantity: qty,
          unitCost: form.unitCost === '' ? undefined : Number(form.unitCost),
          reason: form.reason.trim(),
          supplier: form.supplier.trim(),
          supplierPhone: form.supplierPhone.trim(),
          expiryDate: form.expiryDate || undefined,
          movementDate: form.movementDate,
        });
      }
      onSaved(res.data);
    } catch (err) {
      const details = err.response?.data?.details;
      setServerError(
        err.response?.data?.message ||
          (details?.available != null
            ? `${details.name}: ${details.available} ${details.unit || ''} available, ${details.required} required.`
            : t('inventory.errorGeneric'))
      );
    } finally {
      setLoading(false);
    }
  };

  const label = 'block text-[12.5px] font-semibold mb-1.5';
  const labelColor = { color: '#57534E' };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)' }}
      onClick={() => { if (!loading) onClose(); }}
    >
      <div
        className="bg-white w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
        style={{ border: '1px solid #EDEBE8' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0" style={{ borderColor: '#F5F5F3' }}>
          <div>
            <h3 className="text-[17px] font-bold" style={{ color: '#1A1A1A' }}>{title}</h3>
            <p className="text-[12.5px] mt-0.5" style={{ color: '#78716C' }}>{subtitle}</p>
          </div>
          <button type="button" onClick={onClose} disabled={loading}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition"
            style={{ background: '#F5F5F3', color: '#78716C' }}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="px-6 py-5 space-y-4 overflow-y-auto">
          {serverError && (
            <div className="px-4 py-3 rounded-xl text-[13px] font-medium"
              style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626' }}>
              {serverError}
            </div>
          )}

          {/* Product */}
          <div>
            <label className={label} style={labelColor}>{t('inventory.fieldProduct')} *</label>
            <select
              value={form.serviceId}
              onChange={(e) => change('serviceId', e.target.value)}
              className={`${inputClass} bg-white`}
              style={inputStyle(errors.serviceId)}
            >
              <option value="">—</option>
              {catalogue.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}{s.trackInventory ? ` · ${s.stockQuantity} ${s.unit}` : ''}
                </option>
              ))}
            </select>
            {errors.serviceId && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.serviceId}</p>}
            {selected?.trackInventory && (
              <p className="mt-1.5 text-[11.5px]" style={{ color: ANALYTICS_PALETTE.muted }}>
                {t('inventory.colStock')}: {selected.stockQuantity} {selected.unit}
              </p>
            )}
          </div>

          {/* Type (add only) */}
          {isAdd && (
            <div>
              <label className={label} style={labelColor}>{t('inventory.fieldType')}</label>
              <div className="flex gap-2">
                {['purchase', 'opening'].map((opt) => (
                  <button key={opt} type="button" onClick={() => change('type', opt)}
                    className="flex-1 px-3 py-2 rounded-xl border text-[13px] font-semibold transition"
                    style={form.type === opt
                      ? { borderColor: ANALYTICS_PALETTE.deepEmerald, background: ANALYTICS_PALETTE.emeraldSoft, color: ANALYTICS_PALETTE.deepEmerald }
                      : { borderColor: '#E7E5E4', color: '#57534E', background: 'white' }}>
                    {opt === 'purchase' ? t('inventory.typePurchase') : t('inventory.typeOpening')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Direction (adjust / return) */}
          {(isAdjust || isReturn) && (
            <div>
              <label className={label} style={labelColor}>{t('inventory.fieldDirection')}</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => change('direction', 'in')}
                  className="flex-1 px-3 py-2 rounded-xl border text-[13px] font-semibold transition"
                  style={form.direction === 'in'
                    ? { borderColor: '#047857', background: ANALYTICS_PALETTE.emeraldSoft, color: '#047857' }
                    : { borderColor: '#E7E5E4', color: '#57534E', background: 'white' }}>
                  {isReturn ? t('inventory.returnIn') : t('inventory.directionIn')}
                </button>
                <button type="button" onClick={() => change('direction', 'out')}
                  className="flex-1 px-3 py-2 rounded-xl border text-[13px] font-semibold transition"
                  style={form.direction === 'out'
                    ? { borderColor: '#B45309', background: ANALYTICS_PALETTE.goldSoft, color: '#92400E' }
                    : { borderColor: '#E7E5E4', color: '#57534E', background: 'white' }}>
                  {isReturn ? t('inventory.returnOut') : t('inventory.directionOut')}
                </button>
              </div>
            </div>
          )}

          {/* Quantity + unit cost */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={label} style={labelColor}>
                {t('inventory.fieldQuantity')}{unitLabel ? ` (${unitLabel})` : ''} *
              </label>
              <input type="number" step="0.01" min="0.01" value={form.quantity}
                onChange={(e) => change('quantity', e.target.value)} placeholder="0"
                className={inputClass} style={inputStyle(errors.quantity)} />
              {errors.quantity && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.quantity}</p>}
            </div>
            <div>
              <label className={label} style={labelColor}>
                {t('inventory.fieldUnitCost')} <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>
              </label>
              <input type="number" step="0.01" min="0" value={form.unitCost}
                onChange={(e) => change('unitCost', e.target.value)} placeholder="—"
                className={inputClass} style={inputStyle(false)} />
            </div>
          </div>

          {/* Supplier (add / return) */}
          {(isAdd || isReturn) && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={label} style={labelColor}>{t('inventory.fieldSupplier')}</label>
                <input type="text" maxLength={80} value={form.supplier}
                  onChange={(e) => change('supplier', e.target.value)} placeholder="—"
                  className={inputClass} style={inputStyle(false)} />
              </div>
              <div>
                <label className={label} style={labelColor}>{t('inventory.fieldSupplierPhone')}</label>
                <input type="text" maxLength={15} value={form.supplierPhone}
                  onChange={(e) => change('supplierPhone', e.target.value)} placeholder="—"
                  className={inputClass} style={inputStyle(false)} />
              </div>
            </div>
          )}

          {/* Expiry + date */}
          <div className="grid grid-cols-2 gap-4">
            {(isAdd || isReturn) && (
              <div>
                <label className={label} style={labelColor}>{t('inventory.fieldExpiry')}</label>
                <input type="date" value={form.expiryDate}
                  onChange={(e) => change('expiryDate', e.target.value)}
                  className={inputClass} style={inputStyle(false)} />
              </div>
            )}
            <div className={isAdd || isReturn ? '' : 'col-span-2'}>
              <label className={label} style={labelColor}>{t('inventory.fieldDate')}</label>
              <input type="date" value={form.movementDate}
                onChange={(e) => change('movementDate', e.target.value)}
                className={inputClass} style={inputStyle(false)} />
            </div>
          </div>

          {/* Reason */}
          <div>
            <label className={label} style={labelColor}>
              {t('inventory.fieldReason')} {(isAdjust || isReturn) ? '*' : <span style={{ color: '#A8A29E', fontWeight: 400 }}>(optional)</span>}
            </label>
            <input type="text" maxLength={300} value={form.reason}
              onChange={(e) => change('reason', e.target.value)}
              placeholder={isAdjust ? 'Damage, theft, recount…' : isReturn ? 'Customer return, supplier return…' : 'Invoice no., batch…'}
              className={inputClass} style={inputStyle(errors.reason)} />
            {errors.reason && <p className="mt-1.5 text-[12px] font-medium" style={{ color: '#DC2626' }}>{errors.reason}</p>}
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={loading}
              className="flex-1 py-3 text-[13.5px] font-semibold rounded-xl border transition disabled:opacity-50"
              style={{ borderColor: '#E7E5E4', color: '#57534E', background: 'white' }}>
              {t('inventory.cancel')}
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 py-3 text-white font-bold text-[13.5px] rounded-xl transition disabled:opacity-60"
              style={{ background: 'linear-gradient(135deg, #065F46, #047857)' }}>
              {loading && <Loader2 size={15} className="animate-spin" />}
              {loading ? t('inventory.saving') : t('inventory.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
