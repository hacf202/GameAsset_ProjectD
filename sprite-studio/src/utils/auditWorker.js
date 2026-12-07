import { auditImageData } from './pixelAudit';

self.onmessage = (event) => {
  const { jobId, width, height, buffer, asset } = event.data || {};
  try {
    const data = new Uint8ClampedArray(buffer);
    const result = auditImageData({ width, height, data }, asset);
    self.postMessage({ jobId, ok: true, result });
  } catch (err) {
    self.postMessage({ jobId, ok: false, error: err?.message || 'Audit worker error' });
  }
};
