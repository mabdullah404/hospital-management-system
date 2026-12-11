import { useEffect, useState } from 'react';
import { billingApi } from '@/services/billingApi';
import { settingsApi } from '@/services/settingsApi';
import { formatMinorMoney } from '@/utils/money';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

const PAYMENT_METHODS = ['Cash', 'Card_Sim', 'Insurance_Sim'];

export function InvoiceLedgerModal({
  open,
  onClose,
  onUpdated,
  invoiceId,
  canCollectPayment = false,
  isAccountant = false,
}) {
  const [invoice, setInvoice] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [payAmountMinor, setPayAmountMinor] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payNotes, setPayNotes] = useState('');

  const [voidReason, setVoidReason] = useState('');
  const [refundAmountMinor, setRefundAmountMinor] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [activeAction, setActiveAction] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [stripeEnabled, setStripeEnabled] = useState(false);
  const [startingStripe, setStartingStripe] = useState(false);

  async function loadDetail() {
    if (!invoiceId) return;
    setLoading(true);
    setError('');
    try {
      const res = await billingApi.getInvoice(invoiceId);
      const inv = res.data?.invoice;
      setInvoice(inv || null);
      setTransactions(res.data?.transactions || []);
      if (inv) {
        setPayAmountMinor(String(inv.balanceDueMinor ?? 0));
        setRefundAmountMinor(String(inv.amountPaidMinor ?? 0));
      }
    } catch (err) {
      setError(err.message || 'Unable to load invoice details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open || !invoiceId) return;
    setFeedback('');
    setVoidReason('');
    setRefundReason('');
    setPayNotes('');
    setActiveAction('');
    loadDetail();
    settingsApi
      .getPublicSettings?.()
      .then((res) => {
        setStripeEnabled(Boolean(res?.data?.settings?.stripeEnabled));
      })
      .catch(() => {
        setStripeEnabled(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoiceId]);

  async function handleStripeCheckout() {
    if (!invoice || startingStripe) return;
    if (!stripeEnabled) {
      setError('অনলাইন Stripe পেমেন্ট বর্তমানে সক্রিয় নয়।');
      return;
    }
    setError('');
    setStartingStripe(true);
    try {
      const res = await billingApi.createStripeCheckout(invoice.id);
      if (res?.data?.url) {
        window.location.assign(res.data.url);
      } else {
        setError('Stripe চেকআউট লিংক তৈরি করা যায়নি।');
      }
    } catch (err) {
      setError(err.message || 'Stripe চেকআউট শুরু করা যায়নি।');
    } finally {
      setStartingStripe(false);
    }
  }

  async function handlePayment(event) {
    event.preventDefault();
    if (submitting || !invoice) return;
    setError('');
    const amt = Number(payAmountMinor);
    if (!Number.isInteger(amt) || amt <= 0) {
      setError('Payment amount (minor units) must be a positive integer.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await billingApi.recordPayment(invoice.id, {
        amountMinor: amt,
        currencyCode: invoice.currencyCode,
        method: payMethod,
        ...(payNotes.trim() ? { notes: payNotes.trim() } : {}),
      });
      setFeedback(`Payment ${res.data?.transaction?.transactionNo || ''} recorded.`);
      setActiveAction('');
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVoid(event) {
    event.preventDefault();
    if (submitting || !invoice) return;
    setError('');
    if (voidReason.trim().length < 5) {
      setError('Void reason must be at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await billingApi.voidInvoice(invoice.id, { reason: voidReason.trim() });
      setFeedback('Invoice voided.');
      setActiveAction('');
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to void invoice.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRefund(event) {
    event.preventDefault();
    if (submitting || !invoice) return;
    setError('');
    const amt = Number(refundAmountMinor);
    if (!Number.isInteger(amt) || amt <= 0) {
      setError('Refund amount (minor units) must be a positive integer.');
      return;
    }
    if (refundReason.trim().length < 5) {
      setError('Refund reason must be at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await billingApi.refundInvoice(invoice.id, {
        amountMinor: amt,
        currencyCode: invoice.currencyCode,
        reason: refundReason.trim(),
      });
      setFeedback(`Refund ${res.data?.transaction?.transactionNo || ''} recorded.`);
      setActiveAction('');
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to issue refund.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={invoice ? `Invoice Ledger — ${invoice.invoiceNo}` : 'Invoice Ledger'}
    >
      <div className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        {loading || !invoice ? (
          <p className="text-sm text-slate-500">Loading invoice...</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <div>
                <div className="font-medium text-slate-900">
                  {invoice.patient?.fullName}{' '}
                  <span className="font-mono text-xs text-slate-500">({invoice.patient?.mrn})</span>
                </div>
                <div className="text-xs text-slate-600">
                  Issuer: {invoice.issuedBy?.fullName}
                </div>
              </div>
              <Badge tone={invoice.status === 'Paid' ? 'emerald' : invoice.status === 'Void' || invoice.status === 'Refunded' ? 'rose' : 'blue'}>
                {invoice.status.replace('_', ' ')}
              </Badge>
            </div>

            <div className="space-y-1.5 rounded-lg border border-slate-200 p-3 text-sm">
              {invoice.lineItems.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2 text-slate-700">
                  <span>
                    <span className="font-mono text-xs">{item.code}</span> • {item.description} × {item.quantity}
                  </span>
                  <span className="font-mono font-medium text-slate-900">
                    {formatMinorMoney(item.lineTotalMinor, invoice.currencyCode, invoice.minorUnitDigits)}
                  </span>
                </div>
              ))}
              <div className="border-t border-slate-200 pt-2 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatMinorMoney(invoice.subtotalMinor, invoice.currencyCode, invoice.minorUnitDigits)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-{formatMinorMoney(invoice.discountAmountMinor, invoice.currencyCode, invoice.minorUnitDigits)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>{formatMinorMoney(invoice.taxTotalMinor, invoice.currencyCode, invoice.minorUnitDigits)}</span>
                </div>
                <div className="mt-1 flex justify-between text-sm font-semibold text-slate-900">
                  <span>Total</span>
                  <span>{formatMinorMoney(invoice.totalAmountMinor, invoice.currencyCode, invoice.minorUnitDigits)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Paid</span>
                  <span>{formatMinorMoney(invoice.amountPaidMinor, invoice.currencyCode, invoice.minorUnitDigits)}</span>
                </div>
                <div className="flex justify-between font-semibold text-blue-700">
                  <span>Balance Due</span>
                  <span>{formatMinorMoney(invoice.balanceDueMinor, invoice.currencyCode, invoice.minorUnitDigits)}</span>
                </div>
              </div>
            </div>

            {invoice.voidOrRefundReason && (
              <Alert tone="amber">Reason: {invoice.voidOrRefundReason}</Alert>
            )}

            <div>
              <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Payment Transactions ({transactions.length})
              </h4>
              {transactions.length === 0 ? (
                <p className="text-xs text-slate-500">No transactions recorded yet.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {transactions.map((txn) => (
                    <li
                      key={txn.id}
                      className="flex items-center justify-between rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                    >
                      <span>
                        <strong className="font-mono">{txn.transactionNo}</strong> • {txn.type} ({txn.method})
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {txn.type === 'Refund' ? '-' : ''}
                        {formatMinorMoney(txn.amountMinor, txn.currencyCode, invoice.minorUnitDigits)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {canCollectPayment && ['Issued_Unpaid', 'Partially_Paid'].includes(invoice.status) && (
                <Button size="sm" onClick={() => setActiveAction('pay')}>
                  Record Payment
                </Button>
              )}
              {['Issued_Unpaid', 'Partially_Paid'].includes(invoice.status) &&
                invoice.balanceDueMinor > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleStripeCheckout}
                    disabled={startingStripe}
                  >
                    {startingStripe ? 'Stripe চালু হচ্ছে…' : 'Stripe অনলাইন পেমেন্ট'}
                  </Button>
                )}
              {isAccountant &&
                ['Draft', 'Issued_Unpaid'].includes(invoice.status) &&
                invoice.amountPaidMinor === 0 && (
                  <Button size="sm" variant="destructive" onClick={() => setActiveAction('void')}>
                    Void Invoice
                  </Button>
                )}
              {isAccountant &&
                ['Partially_Paid', 'Paid'].includes(invoice.status) &&
                invoice.amountPaidMinor > 0 && (
                  <Button size="sm" variant="secondary" onClick={() => setActiveAction('refund')}>
                    Issue Refund
                  </Button>
                )}
            </div>

            {activeAction === 'pay' && (
              <form onSubmit={handlePayment} className="space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="pay-amount">Amount (Minor Units)</Label>
                    <Input
                      id="pay-amount"
                      type="number"
                      min="1"
                      step="1"
                      value={payAmountMinor}
                      onChange={(e) => setPayAmountMinor(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="pay-method">Method</Label>
                    <select
                      id="pay-method"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="pay-notes">Notes (Optional)</Label>
                  <Input
                    id="pay-notes"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={() => setActiveAction('')}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={submitting}>
                    {submitting ? 'Processing...' : 'Confirm Payment'}
                  </Button>
                </div>
              </form>
            )}

            {activeAction === 'void' && (
              <form onSubmit={handleVoid} className="space-y-3 rounded-lg border border-rose-200 bg-rose-50/40 p-3">
                <div>
                  <Label htmlFor="void-reason">Void Reason (min 5 chars)</Label>
                  <Input
                    id="void-reason"
                    value={voidReason}
                    onChange={(e) => setVoidReason(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={() => setActiveAction('')}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" variant="destructive" disabled={submitting}>
                    {submitting ? 'Voiding...' : 'Confirm Void'}
                  </Button>
                </div>
              </form>
            )}

            {activeAction === 'refund' && (
              <form onSubmit={handleRefund} className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/40 p-3">
                <div>
                  <Label htmlFor="refund-amount">Refund Amount (Minor Units)</Label>
                  <Input
                    id="refund-amount"
                    type="number"
                    min="1"
                    step="1"
                    value={refundAmountMinor}
                    onChange={(e) => setRefundAmountMinor(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="refund-reason">Refund Reason (min 5 chars)</Label>
                  <Input
                    id="refund-reason"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={() => setActiveAction('')}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={submitting}>
                    {submitting ? 'Refunding...' : 'Confirm Refund'}
                  </Button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
