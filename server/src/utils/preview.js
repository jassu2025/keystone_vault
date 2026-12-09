import sharp from 'sharp';

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildWatermarkSvg(width, height, label) {
  const safeLabel = escapeXml(label);
  const stepX = 320;
  const stepY = 180;
  const texts = [];
  for (let y = 60; y < height + stepY; y += stepY) {
    for (let x = -40; x < width + stepX; x += stepX) {
      texts.push(
        `<text x="${x}" y="${y}" transform="rotate(-24 ${x} ${y})" fill="rgba(217,255,241,0.32)" stroke="rgba(20,23,26,0.45)" stroke-width="0.6" font-family="sans-serif" font-size="16" font-weight="600">${safeLabel}</text>`
      );
    }
  }
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${texts.join('')}</svg>`
  );
}

export async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function renderWatermarkedPreview({ buffer, mimeType, viewerEmail, title }) {
  const watermarkText = `${viewerEmail} • ${new Date().toISOString()}`;

  if (mimeType === 'image/png' || mimeType === 'image/jpeg') {
    const resizedBuf = await sharp(buffer)
      .rotate()
      .resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true })
      .toBuffer();
    const meta = await sharp(resizedBuf).metadata();
    const width = meta.width || 1024;
    const height = meta.height || 768;
    const overlay = buildWatermarkSvg(width, height, watermarkText);
    const out = await sharp(resizedBuf)
      .composite([{ input: overlay, top: 0, left: 0 }])
      .jpeg({ quality: 60 })
      .toBuffer();
    return { contentType: 'image/jpeg', body: out };
  }

  if (mimeType === 'text/plain') {
    const safeTitle = escapeXml(title || 'Document Preview');
    const safeText = escapeXml(buffer.toString('utf8'));
    const safeWatermark = escapeXml(watermarkText);
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  html, body { margin: 0; padding: 16px; background: #14171A; color: #D9FFF1; font-family: monospace; user-select: none; -webkit-user-select: none; }
  .wm { position: fixed; inset: 0; pointer-events: none; overflow: hidden; opacity: 0.22; font-size: 14px; display: flex; flex-wrap: wrap; gap: 48px; transform: rotate(-20deg); }
  pre { position: relative; z-index: 1; white-space: pre-wrap; word-break: break-word; margin: 0; }
</style>
</head>
<body>
  <div class="wm">${Array.from({ length: 24 }, () => `<span>${safeWatermark}</span>`).join('')}</div>
  <pre>${safeText}</pre>
</body>
</html>`;
    return { contentType: 'text/html; charset=utf-8', body: Buffer.from(html, 'utf8') };
  }

  // PDFs: never stream original PDF bytes to view-only grantees; render a watermarked preview notice
  const width = 800;
  const height = 480;
  const safeTitle = escapeXml(title || 'PDF Document');
  const safeWatermark = escapeXml(watermarkText);
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="#14171A"/>
    <text x="40" y="180" fill="#D9FFF1" font-family="sans-serif" font-size="24" font-weight="700">${safeTitle}</text>
    <text x="40" y="225" fill="#00E5A0" font-family="sans-serif" font-size="16">View-only preview: original PDF bytes are restricted.</text>
    <text x="40" y="265" fill="#D9FFF1" opacity="0.65" font-family="sans-serif" font-size="14">${safeWatermark}</text>
  </svg>`);
  const out = await sharp(svg).jpeg({ quality: 60 }).toBuffer();
  return { contentType: 'image/jpeg', body: out };
}
