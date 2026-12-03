import { GoogleGenAI } from '@google/genai';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { getMatchCommentaryMoments } from './src/audio/commentaryScripts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Dedicated v1beta client for Gemini 3.8 TTS (required for speechMetadata & multiSpeakerVoiceConfig)
let ttsAiClient: GoogleGenAI | null = null;
function getTtsAi(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!ttsAiClient) {
    ttsAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return ttsAiClient;
}

// In-memory WAV cache keyed by matchId:momentId so repeat listens are instant
const audioCache = new Map<string, string>();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/commentary', async (req, res) => {
    try {
      const matchId = typeof req.body?.matchId === 'string' ? req.body.matchId : 'ind-aus-t20';
      const rawIndex = Number(req.body?.momentIndex ?? 0);
      const moments = getMatchCommentaryMoments(matchId);
      const safeIndex = Number.isFinite(rawIndex)
        ? ((Math.floor(rawIndex) % moments.length) + moments.length) % moments.length
        : 0;
      const moment = moments[safeIndex];
      const cacheKey = `${matchId}:${moment.id}`;

      const cachedBase64 = audioCache.get(cacheKey);
      if (cachedBase64) {
        res.json({
          momentId: moment.id,
          label: moment.label,
          ticker: moment.ticker,
          sfxBefore: moment.sfxBefore ?? null,
          sfxAfter: moment.sfxAfter ?? null,
          audioBase64: cachedBase64,
          mimeType: 'audio/wav',
          cached: true,
        });
        return;
      }

      const ttsAi = getTtsAi();
      if (!ttsAi) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: moment.lines.map((line) => ({
              text: line.text,
              speechMetadata: {
                speaker: line.speaker,
                style: line.style,
              },
            })),
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: 'Ravi',
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Fenrir' },
                  },
                },
                {
                  speaker: 'Harsha',
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Puck' },
                  },
                },
              ],
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({
          error: 'Commentary voice stream returned empty audio.',
        });
        return;
      }

      audioCache.set(cacheKey, base64Audio);

      res.json({
        momentId: moment.id,
        label: moment.label,
        ticker: moment.ticker,
        sfxBefore: moment.sfxBefore ?? null,
        sfxAfter: moment.sfxAfter ?? null,
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        cached: false,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate cricket commentary.';
      console.error('[api/commentary] error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CricPass server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CricPass server:', err);
  process.exit(1);
});
