import { fileURLToPath } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { seedDevAppointments } from './seedAppointments.js';
import { seedDevDepartments } from './seedDepartments.js';
import { seedDevDoctors } from './seedDoctors.js';
import { seedDevMedications } from './seedMedications.js';
import { seedDevPatients } from './seedPatients.js';
import { seedDevServices } from './seedServices.js';
import { seedDevUsers } from './seedUsers.js';
import { seedDevWards } from './seedWards.js';
import { seedDevClinicalRecords } from './seedDemoRecords.js';

export async function seedDevDemo({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development demo seed cannot run in production.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  try {
    await seedDevUsers({ skipConnection: true });
    await seedDevDepartments({ skipConnection: true });
    await seedDevDoctors({ skipConnection: true });
    await seedDevPatients({ skipConnection: true });
    await seedDevServices({ skipConnection: true });
    await seedDevMedications({ skipConnection: true });
    await seedDevWards({ skipConnection: true });
    await seedDevAppointments({ skipConnection: true });
    const records = await seedDevClinicalRecords();

    if (!skipConnection) {
      console.log('Synthetic demo accounts and related records are ready.');
    }
    return records;
  } finally {
    if (!skipConnection) {
      await disconnectDB();
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  seedDevDemo().catch(async (err) => {
    console.error('Demo seed failed:', err.message);
    await disconnectDB();
    process.exit(1);
  });
}
