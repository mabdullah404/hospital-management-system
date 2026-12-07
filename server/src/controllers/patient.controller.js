import { getConsolidatedPatientEmr } from '../services/emr.service.js';
import {
  getOwnPatientProfile,
  getPatientById,
  listPatients,
  registerPatient,
  updateOwnPatientProfile,
  updatePatientByRole,
} from '../services/patient.service.js';

export async function getPatients(req, res) {
  const { patients, meta } = await listPatients(req.query, req.user);
  res.status(200).json({
    success: true,
    message: 'Patients retrieved successfully',
    data: { patients },
    meta,
  });
}

export async function postPatient(req, res) {
  const { patient, portalUserId } = await registerPatient(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Patient registered successfully',
    data: {
      patient,
      ...(portalUserId ? { portalUserId } : {}),
    },
  });
}

export async function getMyPatientRecord(req, res) {
  const patient = await getOwnPatientProfile(req.user.id);
  res.status(200).json({
    success: true,
    message: 'Patient profile retrieved successfully',
    data: { patient },
  });
}

export async function patchMyPatientRecord(req, res) {
  const patient = await updateOwnPatientProfile(req.user.id, req.body, req.ip);
  res.status(200).json({
    success: true,
    message: 'Patient contact profile updated successfully',
    data: { patient },
  });
}

export async function getPatientEmr(req, res) {
  const emr = await getConsolidatedPatientEmr(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Consolidated patient EMR retrieved successfully',
    data: emr,
  });
}

export async function getPatient(req, res) {
  const patient = await getPatientById(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Patient retrieved successfully',
    data: { patient },
  });
}

export async function patchPatient(req, res) {
  const patient = await updatePatientByRole(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Patient updated successfully',
    data: { patient },
  });
}
