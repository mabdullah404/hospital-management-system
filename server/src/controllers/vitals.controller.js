import { listPatientVitals, recordVitals } from '../services/vitals.service.js';

export async function postVitals(req, res) {
  const vitals = await recordVitals(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Vital signs recorded successfully',
    data: { vitals },
  });
}

export async function getPatientVitals(req, res) {
  const { vitals, meta } = await listPatientVitals(
    req.params.patientId,
    req.query,
    req.user,
    req.ip
  );
  res.status(200).json({
    success: true,
    message: 'Patient vitals history retrieved successfully',
    data: { vitals },
    meta,
  });
}
