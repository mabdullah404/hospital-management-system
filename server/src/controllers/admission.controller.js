import {
  admitPatientToBed,
  cancelAdmissionOrder,
  clearBillingDischarge,
  clearNursingDischarge,
  createAdmissionOrder,
  finalizeDischarge,
  getAdmissionById,
  initiateDischarge,
  listAdmissions,
  startInpatientCare,
  transferAdmissionBed,
} from '../services/admission.service.js';

export async function getAdmissions(req, res) {
  const result = await listAdmissions(req.query, req.user);
  res.status(200).json({
    success: true,
    message: 'Admissions retrieved successfully',
    data: result,
  });
}

export async function getAdmission(req, res) {
  const admission = await getAdmissionById(req.params.id, req.user);
  res.status(200).json({
    success: true,
    message: 'Admission retrieved successfully',
    data: { admission },
  });
}

export async function postAdmission(req, res) {
  const admission = await createAdmissionOrder(req.body, req.user, req.ip);
  res.status(201).json({
    success: true,
    message: 'Admission order created successfully',
    data: { admission },
  });
}

export async function patchCancelAdmission(req, res) {
  const admission = await cancelAdmissionOrder(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Admission order cancelled successfully',
    data: { admission },
  });
}

export async function patchAdmitPatient(req, res) {
  const admission = await admitPatientToBed(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Patient admitted to bed successfully',
    data: { admission },
  });
}

export async function patchStartCare(req, res) {
  const admission = await startInpatientCare(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Inpatient care started successfully',
    data: { admission },
  });
}

export async function patchTransferBed(req, res) {
  const admission = await transferAdmissionBed(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Bed transferred successfully',
    data: { admission },
  });
}

export async function patchInitiateDischarge(req, res) {
  const admission = await initiateDischarge(req.params.id, req.body, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Discharge initiated successfully',
    data: { admission },
  });
}

export async function patchNursingClear(req, res) {
  const admission = await clearNursingDischarge(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Nursing discharge clearance recorded successfully',
    data: { admission },
  });
}

export async function patchBillingClear(req, res) {
  const admission = await clearBillingDischarge(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Billing discharge clearance recorded successfully',
    data: { admission },
  });
}

export async function patchFinalizeDischarge(req, res) {
  const admission = await finalizeDischarge(req.params.id, req.user, req.ip);
  res.status(200).json({
    success: true,
    message: 'Patient discharged successfully',
    data: { admission },
  });
}
