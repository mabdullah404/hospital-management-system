import {
  adjustMedicationStock,
  createMedication,
  dispensePrescription,
  listDispenseQueue,
  listMedications,
  updateMedication,
} from '../services/pharmacy.service.js';

export async function getMedications(req, res) {
  const result = await listMedications(req.query);
  res.status(200).json({
    success: true,
    message: 'Medications retrieved successfully',
    data: result,
  });
}

export async function postMedication(req, res) {
  const medication = await createMedication(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Medication created successfully',
    data: { medication },
  });
}

export async function patchMedication(req, res) {
  const medication = await updateMedication(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Medication updated successfully',
    data: { medication },
  });
}

export async function patchMedicationStock(req, res) {
  const medication = await adjustMedicationStock(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Medication stock adjusted successfully',
    data: { medication },
  });
}

export async function getDispenseQueue(req, res) {
  const result = await listDispenseQueue(req.query);
  res.status(200).json({
    success: true,
    message: 'Pharmacy dispense queue retrieved successfully',
    data: result,
  });
}

export async function patchDispensePrescription(req, res) {
  const prescription = await dispensePrescription(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Prescription dispensed successfully',
    data: { prescription },
  });
}
