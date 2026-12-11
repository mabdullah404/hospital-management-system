import {
  createInvoice,
  getInvoiceById,
  issueDraftInvoice,
  listInvoices,
  recordPayment,
  refundInvoice,
  updateDraftInvoice,
  voidInvoice,
} from '../services/invoice.service.js';
import {
  createInvoiceStripeCheckout,
  processStripeWebhook,
} from '../services/stripe.service.js';

export async function getInvoices(req, res) {
  const result = await listInvoices(req.query, req.user);
  res.status(200).json({
    success: true,
    message: 'Invoices retrieved successfully',
    data: result,
  });
}

export async function postInvoice(req, res) {
  const invoice = await createInvoice(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Invoice created successfully',
    data: { invoice },
  });
}

export async function getInvoice(req, res) {
  const result = await getInvoiceById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Invoice retrieved successfully',
    data: result,
  });
}

export async function patchDraftInvoice(req, res) {
  const invoice = await updateDraftInvoice(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Draft invoice updated successfully',
    data: { invoice },
  });
}

export async function patchIssueInvoice(req, res) {
  const invoice = await issueDraftInvoice(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Invoice issued successfully',
    data: { invoice },
  });
}

export async function postInvoicePayment(req, res) {
  const result = await recordPayment(req.params.id, req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Payment recorded successfully',
    data: result,
  });
}

export async function patchVoidInvoice(req, res) {
  const invoice = await voidInvoice(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Invoice voided successfully',
    data: { invoice },
  });
}

export async function postInvoiceRefund(req, res) {
  const result = await refundInvoice(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Invoice refund recorded successfully',
    data: result,
  });
}

export async function postStripeCheckout(req, res) {
  const session = await createInvoiceStripeCheckout(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Stripe Checkout session created',
    data: session,
  });
}

export async function postStripeWebhook(req, res) {
  const result = await processStripeWebhook({
    rawBody: req.body,
    signature: req.headers['stripe-signature'],
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    data: result,
  });
}
