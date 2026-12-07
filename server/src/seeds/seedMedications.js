import { fileURLToPath } from 'node:url';
import { connectDB, disconnectDB } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { HospitalSettings } from '../models/HospitalSettings.js';
import { Medication } from '../models/Medication.js';

const DEV_MEDICATIONS = [
  {
    sku: 'MED-AMLO-5MG',
    name: 'Amlodipine 5mg',
    genericName: 'Amlodipine Besylate',
    form: 'Tablet',
    strength: '5 mg',
    stockQuantity: 120,
    reorderLevel: 20,
    unitPrice: { amountMinor: 450, currencyCode: 'USD' },
    isActive: true,
  },
  {
    sku: 'MED-AMOX-500MG',
    name: 'Amoxicillin 500mg',
    genericName: 'Amoxicillin Trihydrate',
    form: 'Capsule',
    strength: '500 mg',
    stockQuantity: 85,
    reorderLevel: 15,
    unitPrice: { amountMinor: 800, currencyCode: 'USD' },
    isActive: true,
  },
  {
    sku: 'MED-PARA-500MG',
    name: 'Paracetamol 500mg',
    genericName: 'Acetaminophen',
    form: 'Tablet',
    strength: '500 mg',
    stockQuantity: 200,
    reorderLevel: 30,
    unitPrice: { amountMinor: 250, currencyCode: 'USD' },
    isActive: true,
  },
  {
    sku: 'MED-METF-500MG',
    name: 'Metformin 500mg',
    genericName: 'Metformin Hydrochloride',
    form: 'Tablet',
    strength: '500 mg',
    stockQuantity: 8,
    reorderLevel: 15,
    unitPrice: { amountMinor: 600, currencyCode: 'USD' },
    isActive: true,
  },
];

export async function seedDevMedications({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development dummy seed script cannot run in production.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  await HospitalSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $setOnInsert: {
        key: 'default',
        currencyCode: 'USD',
        currencySymbol: '$',
        minorUnitDigits: 2,
      },
    },
    { upsert: true, new: true }
  );

  let createdCount = 0;
  for (const med of DEV_MEDICATIONS) {
    const existing = await Medication.findOne({ sku: med.sku }).lean();
    if (!existing) {
      await Medication.create(med);
      createdCount += 1;
    }
  }

  return { seededCount: DEV_MEDICATIONS.length, createdCount };
}

const isDirectExecution =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  try {
    const result = await seedDevMedications();
    console.log(
      `Seeded medications (${result.createdCount} created, ${result.seededCount} total dev entries)`
    );
  } finally {
    await disconnectDB();
  }
}
