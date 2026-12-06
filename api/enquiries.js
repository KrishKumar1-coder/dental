const fs = require('node:fs');
const path = require('node:path');

const ENQUIRIES_FILE = path.join('/tmp', 'smilecraft-enquiries.json');

module.exports = function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  try {
    const data = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (data.website) {
      return res.status(400).json({ ok: false, error: 'Invalid submission.' });
    }

    const name = String(data.name || '').trim();
    const email = String(data.email || '').trim();
    const date = String(data.date || '').trim();
    const service = String(data.service || 'Consultation').trim().slice(0, 80);
    const time = String(data.time || '').trim().slice(0, 20);

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !date) {
      return res.status(400).json({ ok: false, error: 'Please provide a valid name, email, and preferred date.' });
    }

    const ref = `SC-${Math.floor(1000 + Math.random() * 9000)}`;
    const entry = {
      ref,
      name: name.slice(0, 100),
      email: email.slice(0, 120),
      phone: String(data.phone || '').trim().slice(0, 30),
      service,
      date,
      time,
      message: String(data.message || '').trim().slice(0, 300),
      createdAt: new Date().toISOString(),
    };

    try {
      let existing = [];
      if (fs.existsSync(ENQUIRIES_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(ENQUIRIES_FILE, 'utf8'));
        if (Array.isArray(parsed)) existing = parsed;
      }
      existing.push(entry);
      fs.writeFileSync(ENQUIRIES_FILE, JSON.stringify(existing, null, 2), 'utf8');
    } catch {
      // Ephemeral/read-only filesystem fallback: still acknowledge valid submission
    }

    return res.status(201).json({ ok: true, ref });
  } catch {
    return res.status(400).json({ ok: false, error: 'Invalid request payload.' });
  }
};
