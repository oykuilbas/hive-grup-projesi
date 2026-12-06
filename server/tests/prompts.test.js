// M8 unit tests for the parent and specialist prompts (HIVE-103).
const { buildSystemInstruction, buildPrompt, audienceForRole, SHARED_RULES } = require('../services/ai/prompts');

const WEEK = {
  weekStart: '2026-11-30',
  weekEnd: '2026-12-06',
  stats: {
    total: 2,
    completed: 1,
    rate: 50,
    byArea: [
      { area: 'Language', total: 1, completed: 1, rate: 100 },
      { area: 'Motor', total: 1, completed: 0, rate: 0 },
      { area: 'Cognitive', total: 0, completed: 0, rate: null },
    ],
  },
  tasks: [
    { id: 11, title: 'Read for 20 minutes', description: 'One chapter', development_area: 'Language', due_date: '2026-11-30', status: 'Completed' },
    { id: 12, title: 'Hop on one foot', description: null, development_area: 'Motor', due_date: '2026-12-01', status: 'Pending' },
  ],
  observations: [
    { id: 7, entry_date: '2026-12-02', specialist_type: 'teacher', author_name: 'Zeynep Kaya', text: 'Joined a group game.' },
  ],
};

describe('HIVE-103 – Parent and specialist prompts', () => {
  test('Parents and specialists get different instructions (FR-M8-02)', () => {
    const parent = buildSystemInstruction('parent');
    const specialist = buildSystemInstruction('specialist');

    expect(parent).toContain('plain, warm, everyday language');
    expect(specialist).toContain('concise, professional language');
    expect(parent).not.toBe(specialist);
  });

  test('Both instructions contain the safety rules (FR-M8-04)', () => {
    for (const audience of ['parent', 'specialist']) {
      const instruction = buildSystemInstruction(audience);
      for (const rule of SHARED_RULES) {
        expect(instruction).toContain(rule);
      }
      expect(instruction).toMatch(/use only the records/i);
      expect(instruction).toMatch(/information is missing/i);
      expect(instruction).toMatch(/do not diagnose/i);
      expect(instruction).toMatch(/treatment/i);
    }
  });

  test('An unknown audience is refused', () => {
    expect(() => buildSystemInstruction('child')).toThrow('Unknown audience');
  });

  test('The role decides the audience', () => {
    expect(audienceForRole('parent')).toBe('parent');
    expect(audienceForRole('specialist')).toBe('specialist');
  });

  test('The prompt lists every record with its type, id and status', () => {
    const prompt = buildPrompt(WEEK);

    expect(prompt).toContain('Week: 2026-11-30 to 2026-12-06');
    expect(prompt).toContain('Task completion: 1 of 2 tasks completed (50%).');
    expect(prompt).toContain('- Language: 1 of 1 completed (100%)');
    expect(prompt).not.toContain('Cognitive');
    expect(prompt).toContain('[task 11] Read for 20 minutes | area: Language | due: 2026-11-30 | status: Completed | details: One chapter');
    expect(prompt).toContain('[task 12] Hop on one foot | area: Motor | due: 2026-12-01 | status: Pending');
    expect(prompt).toContain('[observation 7] 2026-12-02 | written by a teacher: Joined a group game.');
  });

  test('The prompt contains no names', () => {
    expect(buildPrompt(WEEK)).not.toContain('Zeynep');
  });

  test('Missing records are written as "none" so the AI can say so', () => {
    const prompt = buildPrompt({
      ...WEEK,
      stats: { total: 0, completed: 0, rate: null, byArea: [] },
      tasks: [],
      observations: [],
    });

    expect(prompt).toContain('Task completion: no tasks were due this week.');
    expect(prompt).toContain('Tasks due this week (0):\n- none');
    expect(prompt).toContain('Specialist observations this week (0):\n- none');
  });
});
