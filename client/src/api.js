
const API_BASE = import.meta.env.VITE_API_URL || '';

// Photos come from the API server, which is not the website's own address in production
export const imageUrl = id => `${API_BASE}/api/images/${id}`;

export async function api(path, body, method = body ? 'POST' : 'GET') {
  const file = body instanceof Blob;

  const r = await fetch(`${API_BASE}/api${path}`, {
  method,
  credentials: 'include',
  headers: body && {
    'content-type': file ? body.type : 'application/json'
  },
  body: body && (file ? body : JSON.stringify(body))
});

  const data = r.status === 204 ? {} : await r.json().catch(() => ({}));

  if (!r.ok) throw new Error(data.error || 'Cannot reach the server');

  return data;
}


export const SELLER_ROLES = ['supplier', 'industrial'];
export const CONDITIONS = { clean: 'Clean', sorted: 'Sorted', mixed: 'Mixed', needs_processing: 'Needs processing' };
export const STATUSES = { available: 'Available', reserved: 'Reserved', sold: 'Sold' };
export const SUPPLY = { once: 'One-off', weekly: 'Every week', monthly: 'Every month' };
export const REPORT_REASONS = { hazardous: 'Hazardous or banned material', misleading: 'Misleading or false', scam: 'Looks like a scam', personal_info: 'Shows private contact details', other: 'Something else' };
export const UNITS = ['kg', 'tonne', 'litre', 'piece', 'bag', 'bundle'];
export const price = p => p ? '₹' + p.toLocaleString('en-IN') : 'Free';

// Redrawing on a canvas shrinks the photo and leaves its metadata behind (the server strips it too)
export async function shrinkPhoto(file) {
  const image = await createImageBitmap(file).catch(() => { throw new Error(`${file.name} is not a readable photo`); });
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
}
