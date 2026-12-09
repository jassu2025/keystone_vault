import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
const required = ['JWT_SECRET', 'MONGODB_URI', 'AUDIT_HMAC_SECRET'];
if (isProd) {
  required.push('SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM', 'CLIENT_ORIGIN');
}

for (const key of required) {
  if (!process.env[key] || process.env[key].trim() === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

if (process.env.AUDIT_HMAC_SECRET.trim().length < 32) {
  throw new Error('AUDIT_HMAC_SECRET must be at least 32 characters long');
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  mongodbUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  auditHmacSecret: process.env.AUDIT_HMAC_SECRET,
  auditAnchorFile: process.env.AUDIT_ANCHOR_FILE || '',
  auditAnchorWebhookUrl: process.env.AUDIT_ANCHOR_WEBHOOK_URL || '',
  auditAnchorInterval: Math.max(1, Number(process.env.AUDIT_ANCHOR_INTERVAL) || 1),
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  mailFrom: process.env.MAIL_FROM || 'no-reply@keystonevault.local',
  brevoApiKey: process.env.BREVO_API_KEY || '',
  clientOrigin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/+$/, ''),
};
