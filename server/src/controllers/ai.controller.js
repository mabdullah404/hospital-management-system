import {
  analyzeHospitalMetrics,
  assistAppointmentIntake,
  explainPrescription,
  summarizeDoctorNotes,
  summarizeLabReport,
} from '../services/ai.service.js';

export async function postReportSummary(req, res, next) {
  try {
    const result = await summarizeLabReport(req.body, req.user, req.ip);
    res.status(200).json({
      success: true,
      data: result,
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function postNotesSummary(req, res, next) {
  try {
    const result = await summarizeDoctorNotes(req.body, req.user, req.ip);
    res.status(200).json({
      success: true,
      data: result,
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function postPrescriptionExplanation(req, res, next) {
  try {
    const result = await explainPrescription(req.body, req.user, req.ip);
    res.status(200).json({
      success: true,
      data: result,
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function postAppointmentAssistant(req, res, next) {
  try {
    const result = await assistAppointmentIntake(req.body, req.user, req.ip);
    res.status(200).json({
      success: true,
      data: result,
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}

export async function postHospitalAnalytics(req, res, next) {
  try {
    const result = await analyzeHospitalMetrics(req.body, req.user, req.ip);
    res.status(200).json({
      success: true,
      data: result,
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
}
