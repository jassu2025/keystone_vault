import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

function isSmtpConfigured() {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass && env.mailFrom);
}

function createTransporter() {
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });
}

async function sendViaBrevo({ to, subject, text, html }) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': env.brevoApiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'Keystone Vault', email: env.mailFrom },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Brevo API ${res.status}: ${body}`);
  }
}

async function deliverEmail({ to, subject, text, html }) {
  if (env.brevoApiKey) {
    await sendViaBrevo({ to, subject, text, html });
    return;
  }
  const transporter = createTransporter();
  await transporter.sendMail({
    from: env.mailFrom,
    to,
    subject,
    text,
    html,
  });
}

export async function sendPasswordResetEmail(to, resetUrl) {
  const subject = 'Reset your Keystone Vault password';
  const text = [
    'You requested a password reset for Keystone Vault.',
    `Open this link within 15 minutes: ${resetUrl}`,
    'If you did not request this, you can safely ignore this email.',
  ].join('\n\n');

  const html = `
    <div style="background:#14171A;color:#D9FFF1;padding:24px;font-family:system-ui,sans-serif;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#D9FFF1;">Reset your password</h2>
      <p style="margin:0 0 16px;color:#D9FFF1;">This link expires in 15 minutes.</p>
      <p style="margin:0 0 20px;">
        <a href="${resetUrl}" style="display:inline-block;background:#00E5A0;color:#14171A;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">
          Reset Password
        </a>
      </p>
      <p style="margin:0;font-size:13px;color:#D9FFF1;">If you did not ask for this, you can ignore this email.</p>
    </div>
  `;

  if (!env.brevoApiKey && !isSmtpConfigured()) {
    if (!env.isProd && env.nodeEnv !== 'test') {
      console.log(`[DEV] Password reset link for ${to}: ${resetUrl}`);
    }
    return;
  }

  try {
    await deliverEmail({ to, subject, text, html });
  } catch (err) {
    console.error('Failed to send password reset email:', err.message);
  }
}

export async function sendPasswordChangedEmail(to) {
  const subject = 'Your Keystone Vault password was changed';
  const text = "Your Keystone Vault password was just changed. If this wasn't you, contact support.";
  const html = `
    <div style="background:#14171A;color:#D9FFF1;padding:24px;font-family:system-ui,sans-serif;border-radius:12px;">
      <p style="margin:0;color:#D9FFF1;">${text}</p>
    </div>
  `;

  if (!env.brevoApiKey && !isSmtpConfigured()) {
    return;
  }

  try {
    await deliverEmail({ to, subject, text, html });
  } catch (err) {
    console.error('Failed to send password changed email:', err.message);
  }
}
