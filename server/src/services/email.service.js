import nodemailer from 'nodemailer';
import { getEnv } from '../config/env.js';

export async function sendPasswordResetEmail({ to, resetUrl }) {
  const env = getEnv();
  if (!env.passwordResetEmailEnabled) {
    throw new Error('Password reset email is not configured.');
  }

  const transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    requireTLS: !env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.password,
    },
  });

  try {
    await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject: 'MediCare HMS পাসওয়ার্ড পুনর্নির্ধারণ',
      text: `আপনার পাসওয়ার্ড পুনর্নির্ধারণ করতে এই লিংকটি খুলুন: ${resetUrl}\n\nআপনি অনুরোধ না করলে এই বার্তাটি উপেক্ষা করুন।`,
      html: `<p>আপনার পাসওয়ার্ড পুনর্নির্ধারণ করতে নিচের লিংকটি খুলুন:</p><p><a href="${resetUrl}">পাসওয়ার্ড পুনর্নির্ধারণ</a></p><p>আপনি অনুরোধ না করলে এই বার্তাটি উপেক্ষা করুন।</p>`,
    });
  } finally {
    transporter.close();
  }
}
