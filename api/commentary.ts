import { GoogleGenAI } from '@google/genai';
import { getMatchCommentaryMoments } from '../src/audio/commentaryScripts';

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

const audioCache = new Map<string, string>();

interface VercelReq {
  method?: string;
  body?: { matchId?: unknown; momentIndex?: unknown };
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const matchId = typeof req.body?.matchId === 'string' ? req.body.matchId : 'ind-aus-t20';
    const rawIndex = Number(req.body?.momentIndex ?? 0);
    const moments = getMatchCommentaryMoments(matchId);
    const safeIndex = Number.isFinite(rawIndex)
      ? ((Math.floor(rawIndex) % moments.length) + moments.length) % moments.length
      : 0;
    const moment = moments[safeIndex];
    const cacheKey = `${matchId}:${moment.id}`;

    const cached = audioCache.get(cacheKey);
    if (cached) {
      res.status(200).json({
        momentId: moment.id,
        label: moment.label,
        ticker: moment.ticker,
        sfxBefore: moment.sfxBefore ?? null,
        sfxAfter: moment.sfxAfter ?? null,
        audioBase64: cached,
        mimeType: 'audio/wav',
        cached: true,
      });
      return;
    }

    const ttsAi = getTtsAi();
    if (!ttsAi) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Vercel environment variables.',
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
      res.status(502).json({ error: 'Commentary voice stream returned empty audio.' });
      return;
    }

    audioCache.set(cacheKey, base64Audio);
    res.status(200).json({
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
    res.status(500).json({ error: message });
  }
}
