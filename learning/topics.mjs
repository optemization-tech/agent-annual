const bestPractices = ['Claude Code best practices', 'https://code.claude.com/docs/en/best-practices', 'See how to supply checks and keep repository instructions short.'];
const agentPatterns = ['Building effective agents', 'https://www.anthropic.com/research/building-effective-agents', 'Compare fixed workflows with agents that choose their next step.'];
const longRuns = ['Effective harnesses for long-running agents', 'https://www.anthropic.com/research/effective-harnesses-for-long-running-agents', 'Study how one session records work for the next.'];

export const topics = [
  {
    id: 'skills', title: 'Skills and plugins', summary: 'Turn a task you repeat into a reusable skill.',
    refs: [['Agent Skills specification', 'https://agentskills.io/specification', 'Check the required folder and metadata.']],
    pack: {
      name: 'prepare-change-note',
      description: 'Draft a release note from an explicitly supplied diff summary and verification results. Use when asked to summarize a completed change for its users.',
      steps: [
        'Ask for a short diff summary, the intended reader, and any checks the user ran.',
        'Draft three bullets. State what changed, who benefits, and what the reader must do.',
        'Mark any claim without evidence as an open question. Keep private names and paths out of the draft.',
        'Return the draft and a short evidence checklist. Ask the user to review it before sharing.',
      ],
      practice: 'Use an invented example, such as a calendar export that now uses the selected time zone. Run the same task with and without the skill.',
      check: 'Both drafts should preserve the time-zone condition. Prefer the draft that needs fewer factual corrections.',
    },
  },
  {
    id: 'harness', title: 'Harness engineering', summary: 'Give your agent a short instruction file and a check it can run.',
    refs: [['AGENTS.md guide', 'https://agents.md/', 'See examples of repository instructions.'], bestPractices],
    pack: {
      name: 'draft-repository-check',
      description: 'Draft a repository instruction for a recurring mistake. Use when a user supplies one mistake and wants a repeatable local check.',
      steps: [
        'Ask for one recurring mistake, the scope it affects, and a known local test or lint command.',
        'Write one instruction that states the affected files, expected behavior, and check.',
        'Define what a pass and a failure look like. If the command is unknown, leave it for the user to supply.',
        'Return the proposed instruction and two example tasks. Keep repository files and settings as they are.',
      ],
      practice: 'In a practice project, draft a rule for date changes that calls an existing date-format test. Try one date change and one copy edit.',
      check: 'The date task should trigger the check. The copy edit should follow the existing general instructions.',
    },
  },
  {
    id: 'verify', title: 'Checking agent work', summary: 'Review a change against its requirements before you accept it.',
    refs: [['GitHub pull request reviews', 'https://docs.github.com/en/pull-requests/reference/pull-request-reviews', 'Use the review checklist and decision types.']],
    pack: {
      name: 'review-small-change',
      description: 'Review a supplied change and evidence against stated acceptance criteria. Use before accepting a change that an agent made.',
      steps: [
        'Ask for the intended behavior, the supplied diff, and any actual test results.',
        'Map each acceptance condition to evidence. Identify missing coverage for boundary cases.',
        'List each verified defect with a file or diff reference, expected behavior, and smallest safe correction.',
        'Summarize which conditions passed and which need a check. Leave edits and review submission to the user.',
      ],
      practice: 'Review a fictional pagination change that tests 11 results at a page size of 10. Ask what happens with zero results and exactly 10.',
      check: 'The review should distinguish missing test evidence from a confirmed bug and name the missing boundary cases.',
    },
  },
  {
    id: 'security', title: 'Agent security', summary: 'Limit tool access and decide which actions require your approval.',
    refs: [
      ['OWASP prompt injection prevention', 'https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html', 'Read the defensive guidance for handling untrusted input.'],
      bestPractices,
    ],
  },
  {
    id: 'loops', title: 'Loops and long-running agents', summary: 'Break a long job into checkpoints, with a clear stop condition.',
    refs: [longRuns, agentPatterns],
  },
  {
    id: 'cost', title: 'Cost control and model choice', summary: 'Compare quality and cost on a few representative tasks.',
    refs: [
      ['OpenAI prompt caching', 'https://developers.openai.com/api/docs/guides/prompt-caching', 'Learn when requests can reuse the same prompt prefix.'],
      ['OpenAI Batch API', 'https://developers.openai.com/api/docs/guides/batch', 'See which tasks can wait for asynchronous results.'],
    ],
  },
  {
    id: 'personal', title: 'Personal agents', summary: 'Start with a narrow assistant and review each result before it takes action.',
    refs: [agentPatterns, longRuns],
  },
  {
    id: 'memory', title: 'Memory and knowledge bases', summary: 'Keep a small set of useful notes with sources and review dates.',
    refs: [
      ['Effective context engineering', 'https://www.anthropic.com/research/effective-context-engineering-for-ai-agents', 'Read the sections on retrieval and keeping context relevant.'],
      ['LLM Wiki', 'https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f', 'Study the sketch for keeping source material and derived notes apart.'],
    ],
  },
];

export function skillText({ name, description, steps, practice, check }) {
  return [
    '---', `name: ${name}`, `description: ${JSON.stringify(description)}`, '---', '',
    '# ' + name.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' '), '',
    ...steps.map((step, i) => `${i + 1}. ${step}`), '',
    '## Practice', '', practice, '', '## Exit check', '', check, '',
  ].join('\n');
}

const setupLabels = {
  skills: 'Skills in setup', agents: 'Subagents in setup', connectors: 'Connectors in setup',
  hooks: 'Hooks in setup', rules: 'Rules in setup', memory: 'Memory notes in setup',
};

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function selectableFacts(report = {}) {
  const available = [
    ...Object.entries(setupLabels).map(([key, label]) => [label, report.setup?.[key]]),
    ['Your messages', report.habits?.messages],
    ['Tools with history', Array.isArray(report.sources) ? report.sources.length : undefined],
  ];
  return available.filter(([, value]) => validCount(value));
}

export function recommendations(report = {}) {
  const { setup = {}, habits = {} } = report;
  const picks = [];
  if (setup.connectors > 0) picks.push(['security', 'You have connectors. Review what each one can read or change.']);
  if (setup.rules > 0 || setup.hooks > 0) picks.push(['harness', 'You have rules or hooks. Pick one recurring mistake and give it a check.']);
  if (setup.skills > 0) picks.push(['skills', 'You have skills in your setup. Try checking one against a repeat task.']);
  if (setup.memory > 0) picks.push(['memory', 'You have memory notes. Give one note a source and a review date.']);
  if (habits.messages > 0) picks.push(['verify', 'You have message history. Try a review on your next small change.']);
  return picks.length ? picks.slice(0, 2) : [['skills', 'Try a short skill on a practice task.']];
}
