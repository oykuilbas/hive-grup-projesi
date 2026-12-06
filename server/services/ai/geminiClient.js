const { AiUnavailableError } = require('./errors');

// Real AI mode: calls the Gemini API from the backend only. The key is sent in
// a request header (never in the URL) and never reaches the browser (NFR-03).
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash';
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 20000;

function createGeminiClient({ apiKey, model = DEFAULT_GEMINI_MODEL, fetchFn = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  return {
    mode: 'gemini',
    async generate({ systemInstruction, prompt }) {
      if (!apiKey) {
        throw new AiUnavailableError('GEMINI_API_KEY is not set in server/.env.');
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchFn(`${GEMINI_API_URL}/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new AiUnavailableError(`The Gemini API answered with HTTP ${response.status}.`);
        }

        const data = await response.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const text = parts.map((part) => part.text || '').join('').trim();
        if (!text) {
          throw new AiUnavailableError('The Gemini API returned an empty answer.');
        }
        return text;
      } catch (err) {
        if (err instanceof AiUnavailableError) throw err;
        throw new AiUnavailableError(err.name === 'AbortError'
          ? 'The Gemini API did not answer in time.'
          : 'Could not reach the Gemini API.');
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

module.exports = { createGeminiClient, DEFAULT_GEMINI_MODEL };
