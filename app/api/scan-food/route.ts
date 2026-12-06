import { NextRequest, NextResponse } from 'next/server';
import { ThinkingLevel, Type } from '@google/genai';
import { getGeminiClient } from '@/lib/gemini';
import type { ScannedFoodResult, ScannedIngredient } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MAX_BASE64_LENGTH = 10 * 1024 * 1024;

interface ScanRequestBody {
  imageBase64?: string;
  mimeType?: string;
  note?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ScanRequestBody;
    const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().toLowerCase()
        : 'image/jpeg';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';

    if (!rawBase64) {
      return NextResponse.json(
        { error: 'Please capture or choose a food photo to scan.' },
        { status: 400 }
      );
    }

    if (rawBase64.length > MAX_BASE64_LENGTH) {
      return NextResponse.json(
        { error: 'Image is too large. Please capture a smaller photo.' },
        { status: 400 }
      );
    }

    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
    if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
      return NextResponse.json(
        { error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' },
        { status: 400 }
      );
    }

    const cleanedBase64 = rawBase64.includes(',')
      ? rawBase64.split(',').pop() || ''
      : rawBase64;

    if (!cleanedBase64) {
      return NextResponse.json(
        { error: 'Invalid base64 image payload.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    const promptText = [
      'Identify the meal in this food photo and estimate realistic total calories (kcal), protein (g), carbs (g), fat (g), servingDescription (e.g. "1 bowl · 380 g"), confidence (0-100), and a detailed ingredients breakdown (3 to 6 items, each with concise name, amount like "150 g" or "1 cup", and individual calories whose sum roughly matches total calories).',
      note ? `User refinement note: "${note}". Adjust the nutrition and ingredients accordingly.` : '',
    ]
      .filter(Boolean)
      .join(' ');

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
        name: {
          type: Type.STRING,
          description: 'Concise meal name, e.g., Grilled chicken salad',
        },
        confidence: {
          type: Type.INTEGER,
          description: 'Confidence score from 0 to 100',
        },
        calories: {
          type: Type.INTEGER,
          description: 'Estimated total calories (kcal) for 1 serving',
        },
        protein: {
          type: Type.INTEGER,
          description: 'Estimated protein in grams',
        },
        carbs: {
          type: Type.INTEGER,
          description: 'Estimated carbohydrates in grams',
        },
        fat: {
          type: Type.INTEGER,
          description: 'Estimated fat in grams',
        },
        servingDescription: {
          type: Type.STRING,
          description: 'Compact portion summary like "1 bowl · 320 g"',
        },
        ingredients: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Ingredient name' },
              amount: { type: Type.STRING, description: 'Estimated amount e.g. 150 g or 1 cup' },
              calories: { type: Type.INTEGER, description: 'Calories for this ingredient' },
            },
            required: ['name', 'amount', 'calories'],
          },
          description: '3 to 6 detected ingredients with amount and calories',
        },
      },
      required: [
        'name',
        'confidence',
        'calories',
        'protein',
        'carbs',
        'fat',
        'servingDescription',
        'ingredients',
      ],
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
        { error: 'AI vision returned an empty response. Please try scanning again.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Partial<ScannedFoodResult>;
    const normalizedIngredients: ScannedIngredient[] = Array.isArray(parsed.ingredients)
      ? parsed.ingredients.slice(0, 6).map((item) => {
          if (typeof item === 'string') {
            return { name: item, amount: '1 portion', calories: 0 };
          }
          return {
            name: String(item?.name || 'Ingredient').trim(),
            amount: String(item?.amount || '1 portion').trim(),
            calories: Math.max(0, Math.round(Number(item?.calories) || 0)),
          };
        })
      : [];

    const result: ScannedFoodResult = {
      name:
        typeof parsed.name === 'string' && parsed.name.trim()
          ? parsed.name.trim()
          : 'Scanned Meal',
      confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 92))),
      calories: Math.max(10, Math.round(Number(parsed.calories) || 0)),
      protein: Math.max(0, Math.round(Number(parsed.protein) || 0)),
      carbs: Math.max(0, Math.round(Number(parsed.carbs) || 0)),
      fat: Math.max(0, Math.round(Number(parsed.fat) || 0)),
      servingDescription:
        typeof parsed.servingDescription === 'string' && parsed.servingDescription.trim()
          ? parsed.servingDescription.trim()
          : '1 serving',
      ingredients:
        normalizedIngredients.length > 0
          ? normalizedIngredients
          : [{ name: 'Detected meal', amount: '1 serving', calories: Math.max(10, Math.round(Number(parsed.calories) || 0)) }],
    };

    return NextResponse.json({ result });
  } catch (err) {
    let message =
      err instanceof Error ? err.message : 'Unable to analyze food image right now.';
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
