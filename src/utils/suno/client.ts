/**
 * Placeholder Suno client / provider abstraction.
 *
 * Usage:
 * - On the server we currently have a Deno-based helper `generateSongWithSuno` in
 *   `src/supabase/functions/server/index.tsx` that directly calls the Suno endpoint when
 *   `SUNO_API_KEY` and `SUNO_API_ENDPOINT` are present.
 * - This module is a small abstraction to standardize future provider integrations
 *   (Suno, Hugging Face, etc.). Right now it exports a no-op stub that returns null
 *   when no provider is configured.
 *
 * When you obtain a real provider, implement `generateWithProvider` to call the
 * provider API, return either a downloadable URL or raw bytes for upload to storage.
 */

export interface MusicParams {
  tempo: number;
  key: string;
  mood_tag: string;
  color?: string;
}

export type GenerateResult = {
  // url to the generated audio (prefer signed URL from storage)
  url?: string | null;
  // optional base64-encoded audio or raw bytes can be handled by the caller
  audio_base64?: string | null;
  // provider-specific metadata
  meta?: Record<string, any>;
};

export async function generateWithProvider(musicParams: MusicParams): Promise<GenerateResult | null> {
  // Placeholder: check process.env or other config to pick provider
  // In server code (Deno) you'd read Deno.env.get('GENERATOR_PROVIDER') etc.
  // Here we return null to indicate no provider configured.
  return null;
}

export default { generateWithProvider };
