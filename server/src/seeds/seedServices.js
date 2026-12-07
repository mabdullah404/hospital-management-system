import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { ServiceCatalog } from '../models/ServiceCatalog.js';

const DEFAULT_LAB_SERVICES = [
  {
    code: 'LAB-CBC',
    name: 'Complete Blood Count (CBC)',
    category: 'laboratory',
    unitPrice: { amountMinor: 2500, currencyCode: 'USD' },
    taxRatePercent: 0,
    isActive: true,
  },
  {
    code: 'LAB-BMP',
    name: 'Basic Metabolic Panel (BMP)',
    category: 'laboratory',
    unitPrice: { amountMinor: 3500, currencyCode: 'USD' },
    taxRatePercent: 0,
    isActive: true,
  },
  {
    code: 'LAB-LIPID',
    name: 'Lipid Profile',
    category: 'laboratory',
    unitPrice: { amountMinor: 4000, currencyCode: 'USD' },
    taxRatePercent: 0,
    isActive: true,
  },
  {
    code: 'LAB-HBA1C',
    name: 'Glycated Hemoglobin (HbA1c)',
    category: 'laboratory',
    unitPrice: { amountMinor: 3000, currencyCode: 'USD' },
    taxRatePercent: 0,
    isActive: true,
  },
  {
    code: 'BED-GEN-DAY',
    name: 'General Ward Daily Bed Charge',
    category: 'bed_charge',
    unitPrice: { amountMinor: 10000, currencyCode: 'USD' },
    taxRatePercent: 0,
    isActive: true,
  },
  {
    code: 'BED-PRIV-DAY',
    name: 'Private Room Daily Bed Charge',
    category: 'bed_charge',
    unitPrice: { amountMinor: 25000, currencyCode: 'USD' },
    taxRatePercent: 0,
    isActive: true,
  },
  {
    code: 'BED-ICU-DAY',
    name: 'ICU Daily Bed Charge',
    category: 'bed_charge',
    unitPrice: { amountMinor: 50000, currencyCode: 'USD' },
    taxRatePercent: 0,
    isActive: true,
  },
];

export async function seedDevServices({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development service seed script cannot run in production.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  try {
    let insertedCount = 0;
    let skippedCount = 0;

    for (const entry of DEFAULT_LAB_SERVICES) {
      const existing = await ServiceCatalog.findOne({ code: entry.code }).lean();
      if (existing) {
        skippedCount += 1;
        continue;
      }
      await ServiceCatalog.create(entry);
      insertedCount += 1;
    }

    if (!skipConnection) {
      console.log(
        `Service catalog seed complete (inserted ${insertedCount}, skipped ${skippedCount} existing records).`
      );
    }
    return { insertedCount, skippedCount };
  } finally {
    if (!skipConnection) {
      await disconnectDB();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDevServices().catch(async (err) => {
    console.error('Service seed failed:', err.message);
    await disconnectDB();
    process.exit(1);
  });
}
