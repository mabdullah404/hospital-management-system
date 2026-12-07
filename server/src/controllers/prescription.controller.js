import {
  createPrescription,
  finalizePrescription,
  getPrescriptionById,
  listPrescriptions,
  updateDraftPrescription,
} from '../services/prescription.service.js';

export async function getPrescriptions(req, res) {
  const result = await listPrescriptions(req.query, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Prescriptions retrieved successfully',
    data: result,
  });
}

export async function postPrescription(req, res) {
  const prescription = await createPrescription(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Prescription created successfully',
    data: { prescription },
  });
}

export async function getPrescription(req, res) {
  const prescription = await getPrescriptionById(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Prescription retrieved successfully',
    data: { prescription },
  });
}

export async function patchPrescription(req, res) {
  const prescription = await updateDraftPrescription(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Prescription updated successfully',
    data: { prescription },
  });
}

export async function patchFinalizePrescription(req, res) {
  const prescription = await finalizePrescription(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Prescription finalized successfully',
    data: { prescription },
  });
}
