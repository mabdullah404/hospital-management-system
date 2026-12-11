import { Router } from 'express';
import {
  getInvoice,
  getInvoices,
  patchDraftInvoice,
  patchIssueInvoice,
  patchVoidInvoice,
  postInvoice,
  postInvoicePayment,
  postInvoiceRefund,
  postStripeCheckout,
} from '../controllers/invoice.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  createInvoiceSchema,
  invoiceIdParamSchema,
  listInvoicesQuerySchema,
  recordPaymentSchema,
  refundInvoiceSchema,
  updateDraftInvoiceSchema,
  voidInvoiceSchema,
} from '../validators/invoice.validator.js';

export function createInvoiceRouter() {
  const router = Router();

  router.use(requireAuth);

  // Decision #2: super_admin denied (403); only accountant, receptionist, patient (own)
  router.get(
    '/',
    requireRole(ROLES.ACCOUNTANT, ROLES.RECEPTIONIST, ROLES.PATIENT),
    validateRequest({ query: listInvoicesQuerySchema }),
    asyncHandler(getInvoices)
  );

  router.post(
    '/',
    requireRole(ROLES.ACCOUNTANT, ROLES.RECEPTIONIST),
    validateRequest({ body: createInvoiceSchema }),
    asyncHandler(postInvoice)
  );

  router.get(
    '/:id',
    requireRole(ROLES.ACCOUNTANT, ROLES.RECEPTIONIST, ROLES.PATIENT),
    validateRequest({ params: invoiceIdParamSchema }),
    asyncHandler(getInvoice)
  );

  router.patch(
    '/:id',
    requireRole(ROLES.ACCOUNTANT),
    validateRequest({ params: invoiceIdParamSchema, body: updateDraftInvoiceSchema }),
    asyncHandler(patchDraftInvoice)
  );

  router.patch(
    '/:id/issue',
    requireRole(ROLES.ACCOUNTANT),
    validateRequest({ params: invoiceIdParamSchema }),
    asyncHandler(patchIssueInvoice)
  );

  router.post(
    '/:id/payments',
    requireRole(ROLES.ACCOUNTANT, ROLES.RECEPTIONIST),
    validateRequest({ params: invoiceIdParamSchema, body: recordPaymentSchema }),
    asyncHandler(postInvoicePayment)
  );

  router.patch(
    '/:id/void',
    requireRole(ROLES.ACCOUNTANT),
    validateRequest({ params: invoiceIdParamSchema, body: voidInvoiceSchema }),
    asyncHandler(patchVoidInvoice)
  );

  router.post(
    '/:id/refund',
    requireRole(ROLES.ACCOUNTANT),
    validateRequest({ params: invoiceIdParamSchema, body: refundInvoiceSchema }),
    asyncHandler(postInvoiceRefund)
  );

  router.post(
    '/:id/stripe-checkout',
    requireRole(ROLES.PATIENT, ROLES.ACCOUNTANT, ROLES.RECEPTIONIST),
    validateRequest({ params: invoiceIdParamSchema }),
    asyncHandler(postStripeCheckout)
  );

  return router;
}
