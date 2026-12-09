import nodemailer from 'nodemailer';
import { getEnv } from '../config/env.js';

let cachedTransporter = null;

export function isEmailConfigured() {
  const env = getEnv();
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  const env = getEnv();
  cachedTransporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass
    }
  });
  return cachedTransporter;
}

export async function sendEmailNotification({ to, subject, text }) {
  if (!isEmailConfigured()) {
    return { sent: false, reason: 'SMTP not configured' };
  }
  const env = getEnv();
  const transporter = getTransporter();
  await transporter.sendMail({
    from: env.smtpFrom,
    to,
    subject,
    text
  });
  return { sent: true };
}
