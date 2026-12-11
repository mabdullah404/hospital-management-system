import Stripe from 'stripe';
import { getEnv } from '../config/env.js';
import {
  AuthorizationError,
  ConflictError,
  ExternalServiceError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { generateSequenceId } from '../models/Counter.js';
import { Invoice } from '../models/Invoice.js';
import { Patient } from '../models/Patient.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { recordAuditEvent } from './audit.service.js';

let stripeOverride = null;

/**
 * Inject a mock Stripe instance in automated tests without external calls.
 */
export function setStripeClientForTesting(client) {
  stripeOverride = client;
}

function getStripeClient() {
  if (stripeOverride) return stripeOverride;
  const env = getEnv();
  if (!env.stripeSecretKey) {
    throw new ExternalServiceError(
      'অনলাইন Stripe পেমেন্ট এখনও কনফিগার করা হয়নি। রিসেপশন বা হিসাব শাখায় যোগাযোগ করুন।'
    );
  }
  return new Stripe(env.stripeSecretKey);
}

/**
 * Create a Stripe Checkout Session for an unpaid/partially-paid Invoice.
 */
export async function createInvoiceStripeCheckout(invoiceId, actor, ipAddress = null) {
  const stripe = getStripeClient();
  const env = getEnv();

  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) {
    throw new NotFoundError('Invoice not found.');
  }

  if (actor.role === ROLES.PATIENT) {
    const ownPatient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!ownPatient || String(ownPatient._id) !== String(invoice.patientId)) {
      throw new AuthorizationError('Patients may only pay their own invoices.');
    }
  } else if (![ROLES.ACCOUNTANT, ROLES.RECEPTIONIST].includes(actor.role)) {
    throw new AuthorizationError('You do not have permission to initiate payment.');
  }

  if (!['Issued_Unpaid', 'Partially_Paid'].includes(invoice.status) || invoice.balanceDueMinor <= 0) {
    throw new ConflictError('Only issued invoices with a remaining balance can be paid.');
  }

  const baseUrl = env.clientUrl.replace(/\/+$/, '');
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: [
      {
        price_data: {
          currency: invoice.currencyCode.toLowerCase(),
          product_data: {
            name: `MediCare HMS — Invoice ${invoice.invoiceNo}`,
          },
          unit_amount: invoice.balanceDueMinor,
        },
        quantity: 1,
      },
    ],
    metadata: {
      invoiceId: String(invoice._id),
      patientId: String(invoice.patientId),
      actorId: String(actor.id),
      amountMinor: String(invoice.balanceDueMinor),
    },
    success_url: `${baseUrl}/app/billing?stripe=success&invoiceId=${invoice._id}`,
    cancel_url: `${baseUrl}/app/billing?stripe=cancelled&invoiceId=${invoice._id}`,
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'STRIPE_CHECKOUT_CREATED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'Invoice',
    resourceId: invoice._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { sessionId: session.id, amountMinor: invoice.balanceDueMinor },
    ipAddress,
  });

  return {
    sessionId: session.id,
    url: session.url,
    publishableKey: env.stripePublishableKey || '',
  };
}

/**
 * Verify Stripe webhook signature and idempotently record verified payment events.
 */
export async function processStripeWebhook({ rawBody, signature, ipAddress = null }) {
  const env = getEnv();
  const stripe = getStripeClient();

  if (!env.stripeWebhookSecret) {
    throw new ExternalServiceError('Stripe webhook secret is not configured.');
  }
  if (!signature) {
    throw new ValidationError('Missing Stripe-Signature header.');
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, env.stripeWebhookSecret);
  } catch {
    throw new ValidationError('Invalid Stripe webhook signature.');
  }

  if (event.type !== 'checkout.session.completed') {
    return { received: true, ignored: true, type: event.type };
  }

  const session = event.data?.object;
  if (!session || session.payment_status !== 'paid') {
    return { received: true, ignored: true, status: session?.payment_status };
  }

  const existingTxn = await PaymentTransaction.findOne({
    externalTransactionId: session.id,
  }).lean();
  if (existingTxn) {
    return { received: true, duplicate: true, transactionNo: existingTxn.transactionNo };
  }

  const invoiceId = session.metadata?.invoiceId;
  const amountMinor = Number(session.amount_total ?? session.metadata?.amountMinor ?? 0);
  if (!invoiceId || !Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new ValidationError('Invalid Stripe session metadata.');
  }

  const invoice = await Invoice.findById(invoiceId);
  if (!invoice || !['Issued_Unpaid', 'Partially_Paid'].includes(invoice.status)) {
    return { received: true, ignored: true, reason: 'invoice_not_payable' };
  }

  const appliedMinor = Math.min(amountMinor, invoice.balanceDueMinor);
  if (appliedMinor <= 0) {
    return { received: true, ignored: true, reason: 'zero_balance' };
  }

  const recordedBy = session.metadata?.actorId || invoice.issuedBy;
  const transactionNo = await generateSequenceId('TXN');
  const nextPaid = invoice.amountPaidMinor + appliedMinor;
  const nextBalance = Math.max(0, invoice.totalMinor - nextPaid);
  const nextStatus = nextBalance === 0 ? 'Paid' : 'Partially_Paid';

  const updatedInvoice = await Invoice.findOneAndUpdate(
    {
      _id: invoice._id,
      amountPaidMinor: invoice.amountPaidMinor,
      status: { $in: ['Issued_Unpaid', 'Partially_Paid'] },
    },
    {
      $set: {
        amountPaidMinor: nextPaid,
        balanceDueMinor: nextBalance,
        status: nextStatus,
      },
    },
    { new: true }
  );

  if (!updatedInvoice) {
    return { received: true, ignored: true, reason: 'concurrent_update' };
  }

  const txn = await PaymentTransaction.create({
    transactionNo,
    invoiceId: invoice._id,
    patientId: invoice.patientId,
    type: 'Payment',
    method: 'Stripe',
    amountMinor: appliedMinor,
    currencyCode: invoice.currencyCode,
    notes: `Stripe Checkout (${session.id})`,
    externalTransactionId: session.id,
    recordedBy,
  });

  await recordAuditEvent({
    actorId: recordedBy,
    actorRole: ROLES.PATIENT,
    action: 'STRIPE_PAYMENT_RECORDED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'Invoice',
    resourceId: invoice._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      transactionNo: txn.transactionNo,
      amountMinor: appliedMinor,
      status: nextStatus,
    },
    ipAddress,
  });

  return {
    received: true,
    processed: true,
    transactionNo: txn.transactionNo,
    invoiceStatus: nextStatus,
  };
}
