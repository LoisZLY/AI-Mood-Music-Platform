// Lightweight local mock of a music-generation API (for dev only)
// POST /v1/generate -> returns { audio_base64: "..." }
// Simple usage: node suno-mock/server.js

const http = require('http');

function createSilenceWav(durationSeconds = 3, sampleRate = 22050, numChannels = 1, bitDepth = 16) {
  const numSamples = sampleRate * durationSeconds;
  const blockAlign = numChannels * (bitDepth / 8);
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  let offset = 0;
  buffer.write('RIFF', offset); offset += 4;
  buffer.writeUInt32LE(36 + dataSize, offset); offset += 4; // file size - 8
  buffer.write('WAVE', offset); offset += 4;
  buffer.write('fmt ', offset); offset += 4;
  buffer.writeUInt32LE(16, offset); offset += 4; // PCM chunk size
  buffer.writeUInt16LE(1, offset); offset += 2; // audio format = PCM
  buffer.writeUInt16LE(numChannels, offset); offset += 2; // channels
  buffer.writeUInt32LE(sampleRate, offset); offset += 4; // sample rate
  buffer.writeUInt32LE(byteRate, offset); offset += 4; // byte rate
  buffer.writeUInt16LE(blockAlign, offset); offset += 2; // block align
  buffer.writeUInt16LE(bitDepth, offset); offset += 2; // bits per sample
  buffer.write('data', offset); offset += 4;
  buffer.writeUInt32LE(dataSize, offset); offset += 4;

  // silence -> all zeros for PCM data region
  // buffer already zeroed by Buffer.alloc

  return buffer;
}

function parseJsonBody(req, cb) {
  let body = '';
  req.on('data', (chunk) => { body += chunk.toString(); });
  req.on('end', () => {
    try {
      const json = JSON.parse(body || '{}');
      cb(null, json);
    } catch (e) {
      cb(e);
    }
  });
}

const server = http.createServer((req, res) => {
  // Very small CORS support for local dev
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'POST' && req.url === '/v1/generate') {
    parseJsonBody(req, (err, json) => {
      if (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'invalid_json' }));
      }

      // read optional duration param from request
      const duration = Math.min(Math.max(parseInt(json.duration) || 3, 1), 30);
      const wav = createSilenceWav(duration);
      const b64 = wav.toString('base64');

      const response = {
        // Provide base64 audio payload so callers can test all flows
        audio_base64: b64,
        // For convenience also provide a small textual echo
        prompt_echo: json.inputs || json.prompt || null,
        duration
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(response));
    });
    return;
  }

  // Basic health
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Suno-mock server listening on http://localhost:${PORT}`);
  console.log('POST JSON { "inputs": "make a calm melody", "duration": 3 } to /v1/generate');
});
