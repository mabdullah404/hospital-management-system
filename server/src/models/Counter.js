import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: [true, 'Counter key is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Counter sequence must be an integer',
      },
    },
  },
  {
    timestamps: true,
  }
);

export const Counter = mongoose.model('Counter', counterSchema);

/**
 * Atomically increment and return a formatted hospital sequence identifier
 * such as `MRN-2026-0001`. Accepts an optional Mongoose ClientSession.
 *
 * @param {string} prefix e.g. 'MRN', 'APT', 'INV'
 * @param {{ year?: number, session?: import('mongoose').ClientSession | null, padLength?: number }} [options]
 * @returns {Promise<string>}
 */
export async function generateSequenceId(
  prefix,
  { year = new Date().getUTCFullYear(), session = null, padLength = 4 } = {}
) {
  const normalizedPrefix = String(prefix).trim().toUpperCase();
  const key = `${normalizedPrefix}-${year}`;

  const findAndIncrement = () =>
    Counter.findOneAndUpdate(
      { key },
      { $inc: { seq: 1 } },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        ...(session ? { session } : {}),
      }
    );

  let counter;
  try {
    counter = await findAndIncrement();
  } catch (err) {
    // Handle simultaneous first-time upsert race cleanly without consuming an ID
    if (err?.code === 11000 && !session) {
      counter = await findAndIncrement();
    } else {
      throw err;
    }
  }

  const paddedSeq = String(counter.seq).padStart(padLength, '0');
  return `${key}-${paddedSeq}`;
}
