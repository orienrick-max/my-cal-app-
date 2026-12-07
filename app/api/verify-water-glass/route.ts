import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';

export const runtime = 'nodejs';
export const maxDuration = 45;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MAX_BASE64_LENGTH = 10 * 1024 * 1024;

interface VerifyWaterRequestBody {
  imageBase64?: string;
  mimeType?: string;
}

export interface VerifyWaterGlassResult {
  isWaterGlass: boolean;
  confidence: number;
  detectedItem: string;
  message: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as VerifyWaterRequestBody;
    const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().toLowerCase()
        : 'image/jpeg';

    if (!rawBase64) {
      return NextResponse.json(
        { error: 'Please snap a photo of your glass of water.' },
        { status: 400 }
      );
    }

    if (rawBase64.length > MAX_BASE64_LENGTH) {
      return NextResponse.json(
        { error: 'Photo is too large. Please try snapping again.' },
        { status: 400 }
      );
    }

    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
    if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
      return NextResponse.json(
        { error: 'Unsupported photo format. Use JPEG, PNG, or WebP.' },
        { status: 400 }
      );
    }

    const cleanedBase64 = rawBase64.includes(',')
      ? rawBase64.split(',').pop() || ''
      : rawBase64;

    if (!cleanedBase64) {
      return NextResponse.json(
        { error: 'Invalid photo payload.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    const promptText =
      'You are verifying a morning wake-up alarm photo. Determine strictly whether this real photo clearly shows a drinking glass, cup, mug, tumbler, or water bottle meant for drinking water (ideally with water in it or ready to drink). Reject photos of ceilings, blankets, pillows, dark blurry images, hands without a glass, faces without a glass, screens showing a photo of a glass, or unrelated objects. Return JSON with isWaterGlass (boolean), confidence (0-100), detectedItem (concise 2-5 word description of what is actually in the photo), and a short encouraging message.';

    const requestContents = [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType: normalizedMime,
              data: cleanedBase64,
            },
          },
          {
            text: promptText,
          },
        ],
      },
    ];

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        isWaterGlass: {
          type: Type.BOOLEAN,
          description:
            'True only if a real drinking glass, cup, tumbler, mug, or water bottle is clearly visible in the photo',
        },
        confidence: {
          type: Type.INTEGER,
          description: 'Confidence score from 0 to 100',
        },
        detectedItem: {
          type: Type.STRING,
          description: 'Short description of what is visible in the photo',
        },
        message: {
          type: Type.STRING,
          description: 'Short, cute, friendly morning feedback message',
        },
      },
      required: ['isWaterGlass', 'confidence', 'detectedItem', 'message'],
    };

    let response;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: requestContents,
        config: {
          responseMimeType: 'application/json',
          responseSchema,
        },
      });
    } catch (primaryErr) {
      const primaryMsg = primaryErr instanceof Error ? primaryErr.message : '';
      if (
        primaryMsg.includes('503') ||
        primaryMsg.includes('UNAVAILABLE') ||
        primaryMsg.includes('NOT_FOUND') ||
        primaryMsg.includes('404') ||
        primaryMsg.includes('429')
      ) {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: requestContents,
          config: {
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            responseMimeType: 'application/json',
            responseSchema,
          },
        });
      } else {
        throw primaryErr;
      }
    }

    const rawText = response.text;
    if (!rawText) {
      return NextResponse.json(
        { error: 'Verification returned an empty response. Please snap again.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Partial<VerifyWaterGlassResult>;
    const confidence = Math.max(
      0,
      Math.min(100, Math.round(Number(parsed.confidence) || 0))
    );
    const isWaterGlass = Boolean(parsed.isWaterGlass) && confidence >= 55;
    const detectedItem =
      typeof parsed.detectedItem === 'string' && parsed.detectedItem.trim()
        ? parsed.detectedItem.trim().slice(0, 80)
        : isWaterGlass
          ? 'Glass of water'
          : 'No glass detected';

    const result: VerifyWaterGlassResult = {
      isWaterGlass,
      confidence,
      detectedItem,
      message:
        typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim().slice(0, 160)
          : isWaterGlass
            ? 'Good morning! Water glass verified — drink up and crush today.'
            : 'I do not see a glass of water yet. Snap a clear photo of your water glass!',
    };

    return NextResponse.json({ result });
  } catch (err) {
    let message =
      err instanceof Error ? err.message : 'Unable to verify water photo right now.';
    try {
      const parsedErr = JSON.parse(message) as { error?: { message?: string } };
      if (parsedErr?.error?.message) {
        message = parsedErr.error.message;
      }
    } catch {
      // Keep original string
    }
    const status = message.includes('GEMINI_API_KEY') ? 500 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
