import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { Department } from '../models/Department.js';

const DEFAULT_DEPARTMENTS = [
  {
    code: 'CARD',
    name: 'Cardiology',
    description: 'Diagnosis and treatment of cardiovascular and heart conditions.',
  },
  {
    code: 'GEN',
    name: 'General Medicine',
    description: 'Primary outpatient consultations and internal medicine care.',
  },
  {
    code: 'PED',
    name: 'Pediatrics',
    description: 'Comprehensive medical care for infants, children, and adolescents.',
  },
  {
    code: 'ORTH',
    name: 'Orthopedics',
    description: 'Musculoskeletal, bone, joint, and sports injury management.',
  },
];

/**
 * Idempotent synthetic Department seed script.
 * Uses findOne + $setOnInsert upsert so repeated runs never create duplicates
 * or overwrite existing department modifications.
 */
export async function seedDevDepartments({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development dummy department seed script cannot run in production.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  let insertedCount = 0;

  for (const entry of DEFAULT_DEPARTMENTS) {
    const existing = await Department.findOne({ code: entry.code }).lean();
    if (existing) {
      continue;
    }

    await Department.updateOne(
      { code: entry.code },
      {
        $setOnInsert: {
          code: entry.code,
          name: entry.name,
          description: entry.description,
          isActive: true,
        },
      },
      { upsert: true }
    );
    insertedCount += 1;
  }

  const summary = {
    insertedCount,
    skippedCount: DEFAULT_DEPARTMENTS.length - insertedCount,
  };

  if (!skipConnection) {
    console.log(
      `Department seed complete (inserted ${summary.insertedCount}, skipped ${summary.skippedCount} existing records).`
    );
    await disconnectDB();
  }

  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDevDepartments().catch(async (err) => {
    console.error('Department seed failed:', err.message);
    await disconnectDB();
    process.exit(1);
  });
}
