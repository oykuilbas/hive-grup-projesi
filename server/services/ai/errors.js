// Thrown when the AI service cannot give a summary (no key, network error,
// timeout, error answer). The route turns it into a clear message (FR-M8-08).
class AiUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AiUnavailableError';
  }
}

module.exports = { AiUnavailableError };
