
  # AI Mood Music Platform

  This is a code bundle for AI Mood Music Platform. The original project is available at https://www.figma.com/design/ts3xw0Q8AXjmM8JtU9PAOl/AI-Mood-Music-Platform.

  ## Running the code

  Run `npm i` to install the dependencies.

  Run `npm run dev` to start the development server.
  
## Suno / Music generator integration

This project includes a local WebAudio-based fallback synth so you can prototype the user experience without any third-party API access. When you obtain access to a music generation provider (for example Suno), you can configure the server to call that provider and store generated audio in Supabase storage.

Files and behavior:
- `src/components/SynthFallback.tsx` — a lightweight WebAudio-based synth that plays a simple chord loop based on generated `musicParams`. Useful for UX testing when no remote generator is available.
- `src/supabase/functions/server/index.tsx` — the Supabase edge function that accepts mood submissions. It now contains an optional helper `generateSongWithSuno(...)` which will be invoked only when `SUNO_API_KEY` and `SUNO_API_ENDPOINT` are configured in the function environment.
- `src/utils/suno/client.ts` — a small provider abstraction (stub). Replace or extend this file to implement other providers (Hugging Face, Suno, etc.).

Environment variables
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` — required for the existing server functions and storage access.
- `SUNO_API_KEY` and `SUNO_API_ENDPOINT` — optional; when set, the server will attempt to call the configured endpoint and upload the returned audio to the `make-b76ad99d-music` storage bucket. If not set, the server skips generation and the frontend will use the fallback synth.

An example `.env.example` has been added to the repository showing required and optional variables.

How to enable Suno (high level)
1. Obtain API access from Suno (or another provider). This may require contacting Suno support or upgrading to a paid plan. Confirm the provider's API auth method, request shape, and limits.
2. Set `SUNO_API_KEY` and `SUNO_API_ENDPOINT` in your server environment (for Supabase functions, configure environment variables via the Supabase dashboard or your deployment config).
3. Adjust the server helper `generateSongWithSuno` or implement `src/utils/suno/client.ts` to match the provider's expected request/response fields.
4. Deploy the function. When a mood is submitted, the function will try to generate audio and return a signed URL for playback.

Notes
- The current integration is intentionally defensive: it will not call Suno unless credentials exist. This allows the app to remain functional while waiting for access.
- Be sure to verify licensing/commercial terms for generated music with the provider (Suno's pricing page and help center describe differences between Free, Pro, and Premier plans).

Detailed setup & testing guide
---------------------------------

This section walks through how to enable and test the Suno (or alternative provider) integration locally and in a deployed Supabase functions environment.

1) Environment variables

Create environment variables in your deployment environment (Supabase Edge Functions) or locally for testing. See `.env.example` for names. Minimum relevant variables:

- `SUPABASE_URL` — your Supabase project URL (required for server functions)
- `SUPABASE_SERVICE_ROLE_KEY` — service role key with storage access (required for server functions)
- `GENERATOR_PROVIDER` — provider id to use: `suno`, `huggingface`, or `none`. Default in code is `suno` when keys exist.
- `SUNO_API_KEY` — (optional) Bearer token for Suno API. If unset, the code will not call Suno and UI will use the local synth fallback.
- `SUNO_API_ENDPOINT` — (optional) full generation endpoint (e.g. `https://api.suno.com/v1/generate`)
- `HUGGINGFACE_API_KEY` — (optional) if you prefer the `huggingface` provider branch
- `HUGGINGFACE_MODEL` — (optional) HF model id (e.g. `facebook/musicgen-small`)
- `SUNO_WEBHOOK_SECRET` — (optional) shared secret to verify incoming webhook payloads

Set these in the Supabase Edge Function environment via the Supabase dashboard or your deployment workflow. Do NOT commit secrets into source control.

2) Local testing (fast, no real Suno key)

We include a small local mock server to emulate the generator API so you can test your full flow without real keys.

- Start the mock server:

```bash
npm run start:mock-suno
```

This starts a mock at `http://localhost:4000` with endpoints:
- `POST /v1/generate` — returns a JSON payload with `audio_base64` (WAV) and `prompt_echo`.
- `GET /health` — returns `{ ok: true }`.

Point your functions to the mock by setting `SUNO_API_ENDPOINT=http://localhost:4000/v1/generate` and `SUNO_API_KEY` can be left empty (mock does not require it by default).

3) Run the frontend + server locally

- Install and start dev server (front-end):

```bash
npm install
npm run dev
```

- Submit a mood from the UI. If `SUNO_API_ENDPOINT` is pointed at the mock, the Supabase function (or your local dev simulation) will call the mock, upload the returned base64 WAV into Supabase storage (if storage keys are configured), and return a signed URL which the frontend will play. If Supabase keys are not configured, the frontend will show the `SynthFallback` local synth.

4) Simulate webhook callback (async providers)

The server now exposes a webhook endpoint at `POST /suno-webhook`. If a provider uses async job completion callbacks, configure the provider to call this URL or simulate a callback locally with curl. Example payload:

```bash
curl -X POST http://localhost:8787/suno-webhook \
  -H "Content-Type: application/json" \
  -d '{"user_id":"<USER_ID>", "mood_date":"2025-11-13", "audio_url":"http://localhost:4000/some-audio.wav" }'
```

If you set `SUNO_WEBHOOK_SECRET`, the server will attempt HMAC-SHA256 verification using the `x-suno-signature` header. To test with a secret locally, generate the signature for the JSON payload and include the hex signature in the header.

5) Deploying to Supabase Edge Functions

- Deploy your edge function as you normally would. In the Supabase dashboard or your CI/CD, add the environment variables listed above (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUNO_API_KEY`, `SUNO_API_ENDPOINT`, etc.).
- If the provider uses webhooks, set the provider's callback URL to `https://<your-edge-function-host>/suno-webhook` and set `SUNO_WEBHOOK_SECRET` both in Supabase and in the provider configuration.

6) Security and production notes

- Never store API keys in source control. Use environment variables or secret stores.
- If using webhooks, configure and verify the signature (`SUNO_WEBHOOK_SECRET`) to avoid accepting forged callbacks.
- Be mindful of provider rate limits and cost. Use server-side throttling or queuing for production workloads.

7) Troubleshooting

- If generation returns null or `musicUrl` is missing, check the function logs for stdout messages from `generateSongWithSuno` — the function logs non-OK responses and upload errors.
- If signed URL generation fails, verify `SUPABASE_SERVICE_ROLE_KEY` has appropriate storage permissions.
- For local mock issues, check `npm run start:mock-suno` output and test `GET http://localhost:4000/health`.

8) Next steps / Improvements

- Replace the mock with a direct Suno account + API key to test real model outputs.
- Add retries, backoff and a job-queue for handling slow or heavy generation workloads (e.g., push tasks into a message queue and process with a worker).
- Add monitoring/metrics for generation success rate, latency, and credit usage.

Local mock server (for development)

If you don't yet have access to Suno (or want to develop offline), this repository includes a lightweight local mock server you can run to emulate a music generation API:

- Start the mock server:

```bash
npm run start:mock-suno
```

- The mock listens on http://localhost:4000 by default and accepts POST /v1/generate with JSON body. Example request body:

```json
{ "inputs": "A calm piano melody", "duration": 3 }
```

- The server returns JSON with `audio_base64` (WAV) and `prompt_echo`. You can point `SUNO_API_ENDPOINT` at `http://localhost:4000/v1/generate` for local testing.

This lets you test the full front-end -> server -> generator integration without external credentials. The mock is intentionally simple (returns silence WAV by default) and meant for development only.
