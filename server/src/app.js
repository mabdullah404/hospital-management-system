import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { getEnv } from './config/env.js';
import { requestIdMiddleware } from './middlewares/requestId.js';
import { sanitizeRequest } from './middlewares/sanitize.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createAiRouter } from './routes/ai.routes.js';
import { createAdmissionRouter } from './routes/admission.routes.js';
import { createAppointmentRouter } from './routes/appointment.routes.js';
import { createEncounterRouter } from './routes/encounter.routes.js';
import { createFileRouter } from './routes/file.routes.js';
import { createInvoiceRouter } from './routes/invoice.routes.js';
import { postStripeWebhook } from './controllers/invoice.controller.js';
import { asyncHandler } from './utils/asyncHandler.js';
import { createLabRouter } from './routes/lab.routes.js';
import { createPharmacyRouter } from './routes/pharmacy.routes.js';
import { createPrescriptionRouter } from './routes/prescription.routes.js';
import { createReportRouter } from './routes/report.routes.js';
import { createServiceRouter } from './routes/service.routes.js';
import { createSettingsRouter } from './routes/settings.routes.js';
import { createVitalsRouter } from './routes/vitals.routes.js';
import { createWardRouter } from './routes/ward.routes.js';
import { createDepartmentRouter } from './routes/department.routes.js';
import { createDoctorRouter } from './routes/doctor.routes.js';
import { createPatientRouter } from './routes/patient.routes.js';
import { createUserRouter } from './routes/user.routes.js';
import { createProtectedRouter } from './routes/protected.routes.js';

/**
 * Create and configure the Express application instance without binding a port
 * so both runtime server startup and integration tests share identical middleware.
 */
export function createApp() {
  const env = getEnv();
  const app = express();

  app.disable('x-powered-by');
  if (env.trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(requestIdMiddleware);
  app.use(
    helmet({
      contentSecurityPolicy: env.isProd ? undefined : false,
    })
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );
  app.post(
    '/api/v1/webhooks/stripe',
    express.raw({ type: 'application/json' }),
    asyncHandler(postStripeWebhook)
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(sanitizeRequest);

  app.get('/api/v1/health', (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    const statusCode = dbConnected || env.isTest ? 200 : 503;

    res.status(statusCode).json({
      success: dbConnected || env.isTest,
      message: dbConnected ? 'MediCare HMS API is running' : 'Database connection unavailable',
      data: {
        status: dbConnected ? 'ok' : 'degraded',
        database: dbConnected ? 'connected' : 'disconnected',
        environment: env.nodeEnv,
      },
    });
  });

  app.use('/api/v1/auth', createAuthRouter());
  app.use('/api/v1/users', createUserRouter());
  app.use('/api/v1/patients', createPatientRouter());
  app.use('/api/v1/departments', createDepartmentRouter());
  app.use('/api/v1/doctors', createDoctorRouter());
  app.use('/api/v1/appointments', createAppointmentRouter());
  app.use('/api/v1/vitals', createVitalsRouter());
  app.use('/api/v1/wards', createWardRouter());
  app.use('/api/v1/admissions', createAdmissionRouter());
  app.use('/api/v1/encounters', createEncounterRouter());
  app.use('/api/v1/prescriptions', createPrescriptionRouter());
  app.use('/api/v1/services', createServiceRouter());
  app.use('/api/v1/settings', createSettingsRouter());
  app.use('/api/v1/invoices', createInvoiceRouter());
  app.use('/api/v1/labs', createLabRouter());
  app.use('/api/v1/pharmacy', createPharmacyRouter());
  app.use('/api/v1/files', createFileRouter());
  app.use('/api/v1/reports', createReportRouter());
  app.use('/api/v1/ai', createAiRouter());
  app.use('/api/v1/protected', createProtectedRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
