const express = require('express');
const multer = require('multer');
const path = require('path');

const app = express();
const port = process.env.PORT || 3001;
const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const frontendDist = path.resolve(__dirname, '../offline-agent-ui/dist');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    fieldSize: 512 * 1024,
    fields: 2,
    parts: 3,
  },
  fileFilter: (req, file, callback) => {
    const supportedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!supportedTypes.includes(file.mimetype)) {
      callback(new Error('Only JPEG, PNG, WebP images and PDF files are supported.'));
      return;
    }
    callback(null, true);
  },
});
const rateLimitWindowMs = 15 * 60 * 1000;
const maxRequestsPerWindow = 30;
const requestCounts = new Map();

app.set('trust proxy', 1);

function limitChatRequests(req, res, next) {
  const now = Date.now();
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  let entry = requestCounts.get(clientIp);

  if (!entry || now - entry.startedAt >= rateLimitWindowMs) {
    entry = { startedAt: now, count: 0 };
  }

  entry.count += 1;
  requestCounts.set(clientIp, entry);

  for (const [ip, requestEntry] of requestCounts) {
    if (now - requestEntry.startedAt >= rateLimitWindowMs) {
      requestCounts.delete(ip);
    }
  }

  if (entry.count > maxRequestsPerWindow) {
    return res.status(429).json({ error: 'Request limit reached. Try again later.' });
  }

  next();
}

function parseHistory(historyValue) {
  if (!historyValue) return [];

  let history;
  try {
    history = JSON.parse(historyValue);
  } catch {
    throw new Error('Chat history must be valid JSON.');
  }

  if (!Array.isArray(history)) {
    throw new Error('Chat history must be a list of messages.');
  }

  return history.slice(-20).map((item) => {
    if (!item || !['user', 'agent', 'model'].includes(item.role) || typeof item.content !== 'string') {
      throw new Error('Chat history contains an invalid message.');
    }

    return {
      role: item.role === 'agent' ? 'model' : item.role,
      parts: [{ text: item.content.slice(0, 20000) }],
    };
  });
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/chat', limitChatRequests, upload.single('file'), async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'The AI service is not configured. Set GEMINI_API_KEY on the server.' });
  }

  const messageValue = req.body?.message;
  if (messageValue !== undefined && typeof messageValue !== 'string') {
    return res.status(400).json({ error: 'Message must be plain text.' });
  }
  const message = (messageValue || '').trim();
  if (!message && !req.file) {
    return res.status(400).json({ error: 'Enter a message or attach an image or PDF.' });
  }
  if (message.length > 20000) {
    return res.status(400).json({ error: 'Messages must be 20,000 characters or fewer.' });
  }

  let history;
  try {
    history = parseHistory(req.body.history);
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  const parts = [{ text: message || 'Please analyze and summarize the attachment.' }];
  if (req.file) {
    parts.push({
      inline_data: {
        mime_type: req.file.mimetype,
        data: req.file.buffer.toString('base64'),
      },
    });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [...history, { role: 'user', parts }],
          generationConfig: { maxOutputTokens: 2048 },
        }),
        signal: AbortSignal.timeout(60000),
      },
    );
    const data = await response.json();

    if (!response.ok) {
      const providerMessage = data.error?.message || `Gemini API returned status ${response.status}.`;
      console.error('[Gemini] Request failed:', response.status, providerMessage);
      return res.status(502).json({ error: providerMessage });
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('')
      .trim();

    if (!reply) {
      return res.status(502).json({ error: 'Gemini returned no text for this request.' });
    }

    return res.json({ reply });
  } catch (error) {
    console.error('[Gemini] Request error:', error.message);
    const message = error.name === 'TimeoutError'
      ? 'The AI request timed out. Please try again.'
      : 'Unable to reach the Gemini API. Please try again.';
    return res.status(502).json({ error: message });
  }
});

app.use(express.static(frontendDist));
app.get(/.*/, (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(frontendDist, 'index.html'), (error) => {
    if (error) next(error);
  });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Attachments must be 10 MB or smaller.' });
    }
    if (error.code === 'LIMIT_FIELD_VALUE') {
      return res.status(413).json({ error: 'Request fields are too large.' });
    }
    return res.status(400).json({ error: 'Invalid attachment request.' });
  }
  if (error.message === 'Only JPEG, PNG, WebP images and PDF files are supported.') {
    return res.status(400).json({ error: error.message });
  }
  console.error('[Server] Request error:', error.message);
  return res.status(500).json({ error: 'The server could not process this request.' });
});

app.listen(port, () => {
  console.log(`Agent server listening on port ${port}`);
});
