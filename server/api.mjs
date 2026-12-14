import { getTopScores, insertScore } from './db.mjs';
import { calculateScore, loadScoringWeights, sanitizeRunStats } from './scoring.mjs';

const MAX_BODY_BYTES = 16 * 1024;
const MAX_NAME_LENGTH = 24;

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let bytes = 0;

    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });

    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function sanitizePlayerName(rawName) {
  if (typeof rawName !== 'string') return '';
  return rawName.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
}

/**
 * Handles /api/* requests. Returns true if the request was handled.
 */
export async function handleApiRequest(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const pathname = url.pathname;
  const method = (req.method || 'GET').toUpperCase();

  if (!pathname.startsWith('/api/')) {
    return false;
  }

  try {
    if (pathname === '/api/scoring-weights' && method === 'GET') {
      const weights = loadScoringWeights();
      sendJson(res, 200, weights);
      return true;
    }

    if (pathname === '/api/leaderboard' && method === 'GET') {
      const entries = getTopScores(10);
      sendJson(res, 200, { entries });
      return true;
    }

    if (pathname === '/api/leaderboard' && method === 'POST') {
      const body = await readJsonBody(req);
      const playerName = sanitizePlayerName(body.playerName);
      if (!playerName) {
        sendJson(res, 400, { error: 'Please enter a valid player name (1-24 characters).' });
        return true;
      }

      const stats = sanitizeRunStats(body.stats);
      const weights = loadScoringWeights();
      const scoreResult = calculateScore(stats, weights);

      const savedData = insertScore({
        playerName,
        score: scoreResult.totalScore,
        stats
      });

      sendJson(res, 201, {
        ...savedData,
        scoreResult
      });
      return true;
    }

    sendJson(res, 404, { error: 'API route not found' });
    return true;
  } catch (err) {
    if (err instanceof Error && err.message === 'INVALID_JSON') {
      sendJson(res, 400, { error: 'Invalid JSON body' });
      return true;
    }
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Request payload too large' });
      return true;
    }
    console.error('[API Error]', err);
    sendJson(res, 500, { error: 'Internal server error' });
    return true;
  }
}
