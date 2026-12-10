import { getEnv } from '../config/env.js';
import { Admission } from '../models/Admission.js';
import { Bed } from '../models/Bed.js';
import { Encounter } from '../models/Encounter.js';
import { Invoice } from '../models/Invoice.js';
import { LabOrder } from '../models/LabOrder.js';
import { Medication } from '../models/Medication.js';
import { Patient } from '../models/Patient.js';
import { Prescription } from '../models/Prescription.js';
import { ServiceCatalog } from '../models/ServiceCatalog.js';
import { User } from '../models/User.js';
import { Ward } from '../models/Ward.js';
import { ROLES } from '../utils/constants.js';
import {
  admitPatientToBed,
  createAdmissionOrder,
  startInpatientCare,
} from '../services/admission.service.js';
import { createEncounter, finalizeEncounter } from '../services/encounter.service.js';
import { createInvoice, recordPayment } from '../services/invoice.service.js';
import {
  createLabOrder,
  enterAndPublishLabResults,
  updateLabOrderStatus,
} from '../services/lab.service.js';
import { createPrescription } from '../services/prescription.service.js';

const PATIENT_MRN = 'MRN-2026-0001';
const ADMISSION_DIAGNOSIS = 'কৃত্রিম ডেমো ভর্তি; চিকিৎসার নির্দেশনা নয়।';
const ENCOUNTER_NOTES = 'কৃত্রিম ডেমো তথ্য; চিকিৎসায় ব্যবহার করবেন না।';
const PRESCRIPTION_NOTES = 'কৃত্রিম ডেমো প্রেসক্রিপশন; চিকিৎসায় ব্যবহার করবেন না।';
const LAB_INDICATION = 'কৃত্রিম ডেমো পরীক্ষা; চিকিৎসায় ব্যবহার করবেন না।';

async function requireUser(email, role) {
  const user = await User.findOne({ email, role, isActive: true }).lean();
  if (!user) {
    throw new Error(`Required active ${role} demo account "${email}" is missing.`);
  }
  return user;
}

export async function seedDevClinicalRecords() {
  if (getEnv().isProd) {
    throw new Error('Development demo record seed cannot run in production.');
  }

  const [patient, doctor, nurse, accountant, labService, bedService, medication] =
    await Promise.all([
      Patient.findOne({ mrn: PATIENT_MRN, isActive: true }).lean(),
      requireUser('doctor@medicare.local', ROLES.DOCTOR),
      requireUser('nurse@medicare.local', ROLES.NURSE),
      requireUser('accountant@medicare.local', ROLES.ACCOUNTANT),
      ServiceCatalog.findOne({ code: 'LAB-CBC', isActive: true }).lean(),
      ServiceCatalog.findOne({ code: 'BED-GEN-DAY', isActive: true }).lean(),
      Medication.findOne({ sku: 'MED-PARA-500MG', isActive: true }).lean(),
    ]);

  if (!patient) {
    throw new Error(`Required active demo patient "${PATIENT_MRN}" is missing.`);
  }
  if (!labService || labService.category !== 'laboratory') {
    throw new Error('Required active laboratory service "LAB-CBC" is missing.');
  }
  if (!bedService || bedService.category !== 'bed_charge') {
    throw new Error('Required active bed charge service "BED-GEN-DAY" is missing.');
  }
  if (!medication) {
    throw new Error('Required active demo medication "MED-PARA-500MG" is missing.');
  }

  let admission = await Admission.findOne({
    patientId: patient._id,
    admittingDoctorId: doctor._id,
    admittingDiagnosis: ADMISSION_DIAGNOSIS,
  });
  if (!admission) {
    const admissionDto = await createAdmissionOrder(
      {
        patientId: patient._id,
        requestedWardType: 'General',
        admittingDiagnosis: ADMISSION_DIAGNOSIS,
      },
      { id: String(doctor._id), role: ROLES.DOCTOR }
    );
    admission = await Admission.findById(admissionDto.id);
  }

  const doctorActor = { id: String(doctor._id), role: ROLES.DOCTOR };
  const nurseActor = { id: String(nurse._id), role: ROLES.NURSE };
  const accountantActor = { id: String(accountant._id), role: ROLES.ACCOUNTANT };

  if (admission.status === 'Admission_Ordered') {
    const ward = await Ward.findOne({ wardType: 'General', isActive: true }).lean();
    const bed = ward
      ? await Bed.findOne({ wardId: ward._id, status: 'Available', isActive: true }).lean()
      : null;
    if (!bed) {
      throw new Error('No available active general-ward bed is available for the demo admission.');
    }
    await admitPatientToBed(admission._id, { bedId: bed._id }, doctorActor);
    admission = await Admission.findById(admission._id);
  }
  if (admission.status === 'Admitted_Bed_Assigned') {
    await startInpatientCare(admission._id, doctorActor);
    admission = await Admission.findById(admission._id);
  }

  let encounter = await Encounter.findOne({
    patientId: patient._id,
    doctorId: doctor._id,
    admissionId: admission._id,
    encounterType: 'inpatient_round',
    clinicalNotes: ENCOUNTER_NOTES,
  });
  if (!encounter) {
    const encounterDto = await createEncounter(
      {
        patientId: patient._id,
        admissionId: admission._id,
        encounterType: 'inpatient_round',
        chiefComplaint: 'ডেমো ভর্তি যাচাই',
        clinicalNotes: ENCOUNTER_NOTES,
        diagnosis: 'কৃত্রিম নমুনা পর্যবেক্ষণ; চিকিৎসার নির্দেশনা নয়।',
        careInstructions: 'ডেমো তথ্য; চিকিৎসার জন্য নয়।',
      },
      doctorActor
    );
    encounter = await Encounter.findById(encounterDto.id);
  }
  if (encounter.status === 'Draft') {
    await finalizeEncounter(encounter._id, { completeAppointment: false }, doctorActor);
    encounter = await Encounter.findById(encounter._id);
  }

  let prescription = await Prescription.findOne({
    encounterId: encounter._id,
    notes: PRESCRIPTION_NOTES,
  });
  if (!prescription) {
    const prescriptionDto = await createPrescription(
      {
        encounterId: encounter._id,
        medications: [
          {
            medicationId: medication._id,
            name: medication.name,
            dosage: medication.strength,
            frequency: 'প্রয়োজনে',
            duration: 'ডেমো রেকর্ড',
            route: 'মুখে',
            instructions: 'কৃত্রিম নমুনা; চিকিৎসার নির্দেশনা নয়।',
            quantityPrescribed: 1,
          },
        ],
        notes: PRESCRIPTION_NOTES,
        finalize: true,
      },
      doctorActor
    );
    prescription = await Prescription.findById(prescriptionDto.id);
  }

  let labOrder = await LabOrder.findOne({
    patientId: patient._id,
    encounterId: encounter._id,
    serviceId: labService._id,
    clinicalIndication: LAB_INDICATION,
  });
  if (!labOrder) {
    const labDto = await createLabOrder(
      {
        patientId: patient._id,
        encounterId: encounter._id,
        admissionId: admission._id,
        serviceId: labService._id,
        clinicalIndication: LAB_INDICATION,
      },
      doctorActor
    );
    labOrder = await LabOrder.findById(labDto.id);
  }
  if (labOrder.status === 'Ordered') {
    await updateLabOrderStatus(labOrder._id, 'Sample_Collected', nurseActor);
    labOrder = await LabOrder.findById(labOrder._id);
  }
  if (labOrder.status === 'Sample_Collected') {
    await updateLabOrderStatus(labOrder._id, 'In_Progress', nurseActor);
    labOrder = await LabOrder.findById(labOrder._id);
  }
  if (labOrder.status === 'In_Progress') {
    await enterAndPublishLabResults(
      labOrder._id,
      {
        results: [
          {
            parameter: 'Hemoglobin',
            value: '13.6',
            unit: 'g/dL',
            referenceRange: 'ডেমো মান',
            flag: 'Normal',
          },
        ],
        interpretation: 'কৃত্রিম ডেমো ফলাফল; চিকিৎসায় ব্যবহার করবেন না।',
        publish: true,
      },
      doctorActor
    );
  }

  let invoice = await Invoice.findOne({
    patientId: patient._id,
    admissionId: admission._id,
    issuedBy: accountant._id,
    lineItems: { $elemMatch: { code: bedService.code, quantity: 1 } },
  });
  if (!invoice) {
    const invoiceDto = await createInvoice(
      {
        patientId: patient._id,
        admissionId: admission._id,
        items: [{ serviceId: String(bedService._id), quantity: 1 }],
      },
      accountantActor
    );
    invoice = await Invoice.findById(invoiceDto.id);
  }
  if (invoice.amountPaidMinor === 0 && invoice.balanceDueMinor > 0) {
    const amountMinor = Math.max(1, Math.floor(invoice.totalAmountMinor / 2));
    await recordPayment(
      invoice._id,
      {
        amountMinor,
        currencyCode: invoice.currencyCode,
        method: 'Cash',
        notes: 'কৃত্রিম ডেমো পেমেন্ট',
      },
      accountantActor
    );
    invoice = await Invoice.findById(invoice._id);
  }

  return {
    admissionNo: admission.admissionNo,
    encounterNo: encounter.encounterNo,
    prescriptionNo: prescription.prescriptionNo || null,
    labOrderNo: labOrder.orderNo,
    invoiceNo: invoice.invoiceNo,
    paymentAmountMinor: invoice.amountPaidMinor,
  };
}
