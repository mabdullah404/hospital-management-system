import {
  getAdminOverview,
  getAppointmentReport,
  getAuditLogsReport,
  getFinancialReport,
} from '../services/report.service.js';

export async function getAdminOverviewReport(_req, res) {
  const report = await getAdminOverview();
  res.status(200).json({
    success: true,
    message: 'Admin operational overview retrieved successfully',
    data: { report },
  });
}

export async function getFinancialSummaryReport(req, res) {
  const report = await getFinancialReport(req.query, req.user);
  res.status(200).json({
    success: true,
    message: 'Financial summary report retrieved successfully',
    data: { report },
  });
}

export async function getAppointmentUtilizationReport(req, res) {
  const report = await getAppointmentReport(req.query, req.user);
  res.status(200).json({
    success: true,
    message: 'Appointment utilization report retrieved successfully',
    data: { report },
  });
}

export async function getSecurityAuditLogsReport(req, res) {
  const result = await getAuditLogsReport(req.query, req.user);
  res.status(200).json({
    success: true,
    message: 'Audit logs retrieved successfully',
    data: result,
  });
}
