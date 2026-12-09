import fs from 'fs';
import { env } from '../config/env.js';

export class FileAuditAnchor {
  constructor(filePath) {
    this.filePath = filePath;
  }

  async writeCheckpoint(checkpoint) {
    const line = `${JSON.stringify(checkpoint)}\n`;
    await fs.promises.appendFile(this.filePath, line, { flag: 'a', encoding: 'utf8' });
  }

  async readLatestCheckpoint() {
    try {
      const content = await fs.promises.readFile(this.filePath, 'utf8');
      const lines = content.trim().split('\n').filter(Boolean);
      if (lines.length === 0) return null;
      return JSON.parse(lines[lines.length - 1]);
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
  }
}

export class WebhookAuditAnchor {
  constructor(url) {
    this.url = url;
    this.latest = null;
  }

  async writeCheckpoint(checkpoint) {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(checkpoint),
    });
    if (!res.ok) {
      throw new Error(`Audit anchor webhook failed with status ${res.status}`);
    }
    this.latest = checkpoint;
  }

  async readLatestCheckpoint() {
    return this.latest;
  }
}

export function getAuditAnchor() {
  if (env.auditAnchorWebhookUrl) {
    return new WebhookAuditAnchor(env.auditAnchorWebhookUrl);
  }
  if (env.auditAnchorFile) {
    return new FileAuditAnchor(env.auditAnchorFile);
  }
  return null;
}
