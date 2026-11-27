import {
  checkOrigin,
  failure,
  jsonBody,
  session,
  toResponseBytes,
} from '@/lib/adapters/http';
import { audioInput } from '@/lib/modules/assistant/public';
import { operations } from '@/lib/server';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const owner = await session();
    const input = audioInput.parse(await jsonBody(request));
    const audio = await operations.audio(owner, input);
    return new Response(toResponseBytes(audio), {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return failure(error);
  }
}
