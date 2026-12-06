// Loads server/.env, so AI_MODE and GEMINI_API_KEY are available here.
require('../../config');
const { AiUnavailableError } = require('./errors');
const { createMockClient } = require('./mockClient');
const { createGeminiClient, DEFAULT_GEMINI_MODEL } = require('./geminiClient');

// M8 – The only module that talks to the AI service (SDD Section 1).
//
// AI_MODE (server/.env):
//   mock         fixed sample summary, no external request (default; tests and CI)
//   gemini       real Gemini API; needs GEMINI_API_KEY (GEMINI_MODEL is optional)
//   unavailable  simulates an outage, to show the error message (FR-M8-08)
const AI_MODES = ['mock', 'gemini', 'unavailable'];

// Read on every call, so a test can change AI_MODE without restarting the app.
function getAiMode() {
  const mode = String(process.env.AI_MODE || 'mock').trim().toLowerCase();
  return AI_MODES.includes(mode) ? mode : 'mock';
}

function getAiClient() {
  const mode = getAiMode();
  if (mode === 'gemini') {
    return createGeminiClient({
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    });
  }
  if (mode === 'unavailable') {
    return {
      mode,
      async generate() {
        throw new AiUnavailableError('AI_MODE is "unavailable" (simulated outage).');
      },
    };
  }
  return createMockClient();
}

// input: { audience: 'parent' | 'specialist', systemInstruction, prompt, facts }
// Returns { text, mode }. Throws AiUnavailableError when no summary can be made.
async function generateSummary(input) {
  const client = getAiClient();
  const text = await client.generate(input);
  return { text, mode: client.mode };
}

module.exports = { generateSummary, getAiMode, AI_MODES, AiUnavailableError };
