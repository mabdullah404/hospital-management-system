import { Router } from 'express';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { ROLES } from '../utils/constants.js';

export function createProtectedRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get('/dashboard', (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Protected dashboard shell access granted',
      data: {
        role: req.user.role,
        userId: req.user.id,
        fullName: req.user.fullName,
      },
    });
  });

  router.get('/admin', requireRole(ROLES.SUPER_ADMIN), (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Super Admin governance route verified',
      data: { role: req.user.role, scope: 'system_governance' },
    });
  });

  router.get('/clinical', requireRole(ROLES.DOCTOR, ROLES.NURSE), (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Clinical workspace route verified',
      data: { role: req.user.role, scope: 'clinical_care' },
    });
  });

  router.get('/front-desk', requireRole(ROLES.RECEPTIONIST), (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Receptionist front-desk route verified',
      data: { role: req.user.role, scope: 'front_desk' },
    });
  });

  router.get('/finance', requireRole(ROLES.ACCOUNTANT), (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Accountant finance route verified',
      data: { role: req.user.role, scope: 'financial_governance' },
    });
  });

  router.get('/patient', requireRole(ROLES.PATIENT), (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Patient self-service portal route verified',
      data: { role: req.user.role, scope: 'patient_self_service' },
    });
  });

  return router;
}
