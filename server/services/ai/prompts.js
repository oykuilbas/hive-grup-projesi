// M8 – Prompts (FR-M8-02, FR-M8-04). Parents and specialists get separate
// instructions; the rules about safety are the same for both.
// No names are put into the prompt: the AI never sees the child's, parent's
// or specialist's name, only the week's records (data minimisation).

const SHARED_RULES = [
  'Use only the records given in the message. Do not add any fact that is not in the records.',
  'If information is missing (for example, no observations or no tasks this week), say so clearly.',
  'Do not diagnose, do not name or suggest any condition, and do not suggest treatment, therapy or medication.',
  'Do not make decisions for the reader. Describe what the records show; the reader decides.',
  'Refer to the child only as "the child".',
  'Write at most 150 words of plain text, without headings or tables.',
];

const AUDIENCE_INSTRUCTIONS = {
  parent: "You summarize one week of a child's development records for a parent. "
    + 'Use plain, warm, everyday language and avoid professional terms.',
  specialist: "You summarize one week of a child's development records for a specialist "
    + '(teacher, psychologist, doctor, special education teacher or coach). '
    + 'Use concise, professional language and group the facts by development area.',
};

// A specialist gets the specialist prompt; a parent gets the parent prompt.
function audienceForRole(role) {
  return role === 'specialist' ? 'specialist' : 'parent';
}

function buildSystemInstruction(audience) {
  const intro = AUDIENCE_INSTRUCTIONS[audience];
  if (!intro) {
    throw new Error(`Unknown audience: ${audience}`);
  }
  return [intro, 'Rules:', ...SHARED_RULES.map((rule) => `- ${rule}`)].join('\n');
}

// The message with the week's records. Each record keeps its type and id, so
// the summary can be checked against the source records shown on the screen.
function buildPrompt({ weekStart, weekEnd, stats, tasks, observations }) {
  const lines = [`Week: ${weekStart} to ${weekEnd}`];

  if (stats.total === 0) {
    lines.push('Task completion: no tasks were due this week.');
  } else {
    lines.push(`Task completion: ${stats.completed} of ${stats.total} tasks completed (${stats.rate}%).`);
    for (const area of stats.byArea.filter((row) => row.total > 0)) {
      lines.push(`- ${area.area}: ${area.completed} of ${area.total} completed (${area.rate}%)`);
    }
  }

  lines.push('', `Tasks due this week (${tasks.length}):`);
  if (tasks.length === 0) lines.push('- none');
  for (const task of tasks) {
    const details = task.description ? ` | details: ${task.description}` : '';
    lines.push(`- [task ${task.id}] ${task.title} | area: ${task.development_area || 'not set'}`
      + ` | due: ${task.due_date} | status: ${task.status}${details}`);
  }

  lines.push('', `Specialist observations this week (${observations.length}):`);
  if (observations.length === 0) lines.push('- none');
  for (const observation of observations) {
    lines.push(`- [observation ${observation.id}] ${observation.entry_date}`
      + ` | written by a ${observation.specialist_type || 'specialist'}: ${observation.text}`);
  }

  return lines.join('\n');
}

module.exports = { buildSystemInstruction, buildPrompt, audienceForRole, SHARED_RULES };
