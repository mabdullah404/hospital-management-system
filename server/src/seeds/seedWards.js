import { fileURLToPath } from 'node:url';
import { connectDB, disconnectDB } from '../config/db.js';
import { getEnv } from '../config/env.js';
import { Bed } from '../models/Bed.js';
import { ServiceCatalog } from '../models/ServiceCatalog.js';
import { Ward } from '../models/Ward.js';
import { seedDevServices } from './seedServices.js';

const DEV_WARDS = [
  {
    code: 'WARD-GEN-1',
    name: 'General Ward A',
    wardType: 'General',
    floor: '2nd Floor',
    dailyServiceCode: 'BED-GEN-DAY',
    beds: ['GEN-101', 'GEN-102', 'GEN-103'],
  },
  {
    code: 'WARD-PRIV-1',
    name: 'Private Suite Wing',
    wardType: 'Private',
    floor: '3rd Floor',
    dailyServiceCode: 'BED-PRIV-DAY',
    beds: ['PRV-201', 'PRV-202'],
  },
  {
    code: 'WARD-ICU-1',
    name: 'Intensive Care Unit A',
    wardType: 'ICU',
    floor: '4th Floor',
    dailyServiceCode: 'BED-ICU-DAY',
    beds: ['ICU-301', 'ICU-302'],
  },
];

export async function seedDevWards({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development ward seed script cannot run in production.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  await seedDevServices({ skipConnection: true });

  let createdWards = 0;
  let createdBeds = 0;

  for (const entry of DEV_WARDS) {
    const rateService = await ServiceCatalog.findOne({ code: entry.dailyServiceCode }).lean();
    if (!rateService) {
      throw new Error(`Missing required bed_charge service ${entry.dailyServiceCode}`);
    }

    let ward = await Ward.findOne({ code: entry.code }).lean();
    if (!ward) {
      ward = await Ward.create({
        code: entry.code,
        name: entry.name,
        wardType: entry.wardType,
        floor: entry.floor,
        dailyRateServiceId: rateService._id,
        isActive: true,
      });
      createdWards += 1;
    }

    for (const bedNumber of entry.beds) {
      const existingBed = await Bed.findOne({ wardId: ward._id, bedNumber }).lean();
      if (!existingBed) {
        await Bed.create({
          wardId: ward._id,
          bedNumber,
          status: 'Available',
          currentAdmissionId: null,
          isActive: true,
        });
        createdBeds += 1;
      }
    }
  }

  return {
    totalWards: DEV_WARDS.length,
    createdWards,
    createdBeds,
  };
}

const isDirectExecution =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  try {
    const result = await seedDevWards();
    console.log(
      `Seeded wards & beds (${result.createdWards} wards, ${result.createdBeds} beds created)`
    );
  } finally {
    await disconnectDB();
  }
}
