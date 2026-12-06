// Mock mode (FR-M8-09): nothing is sent outside the computer. The answer is a
// fixed sample text, filled in only with the numbers given to it, so tests and
// CI always get the same result and never depend on the external service.

function plural(count, singular, pluralWord) {
  return count === 1 ? singular : pluralWord;
}

function createMockClient() {
  return {
    mode: 'mock',
    async generate({ audience, facts }) {
      const { total, completed, rate, observationCount } = facts;
      const observations = observationCount === 0
        ? 'No specialist observations were recorded this week.'
        : `${observationCount} specialist ${plural(observationCount, 'observation was', 'observations were')} recorded.`;

      if (audience === 'specialist') {
        const tasks = total === 0 ? 'No tasks were due this week.' : `Task completion: ${completed}/${total} (${rate}%).`;
        return `Sample summary (mock mode). ${tasks} ${observations} Review the linked source records for details.`;
      }

      const tasks = total === 0
        ? 'No tasks were due this week.'
        : `This week ${completed} of ${total} ${plural(total, 'task was', 'tasks were')} completed (${rate}%).`;
      return `Sample summary (mock mode). ${tasks} ${observations} Please look at the source records below before you decide anything.`;
    },
  };
}

module.exports = { createMockClient };
