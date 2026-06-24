// ─── Scoring engine ────────────────────────────────────────────

const CRITERIA = [
  {
    id: 'role',
    name: 'Role / Persona',
    icon: '🎭',
    test(text) {
      return /\b(act as|you are a|you are an|as a |as an |imagine you are|take the role|play the role|you('re| are) (a|an) )\b/i.test(text);
    },
    tipFail: 'Try assigning a role — e.g. "Act as a senior marketing manager..."',
    tipPass: 'Great — you\'ve given the AI a clear role to adopt.',
  },
  {
    id: 'context',
    name: 'Context / Background',
    icon: '📋',
    test(text) {
      const words = text.trim().split(/\s+/).length;
      return words >= 40 ||
        /\b(i am|i'm|we are|we're|our (company|team|goal|project)|the situation is|background:|context:|for (a|an|the) |this is (for|about))\b/i.test(text);
    },
    tipFail: 'Add some background — who you are, what the goal is, or what the situation involves.',
    tipPass: 'Good — you\'ve provided useful context for the AI.',
  },
  {
    id: 'task',
    name: 'Specific Task',
    icon: '🎯',
    test(text) {
      return /\b(write|create|draft|generate|summarise|summarize|explain|describe|list|provide|analyse|analyze|compare|review|suggest|recommend|identify|outline|translate|rewrite|improve|evaluate)\b/i.test(text);
    },
    tipFail: 'Be explicit about the task — use a clear action verb like "write", "summarise", or "analyse".',
    tipPass: 'Clear task — the AI knows exactly what action to take.',
  },
  {
    id: 'format',
    name: 'Output Format',
    icon: '📐',
    test(text) {
      return /\b(bullet points?|numbered list|as a table|in a table|in (\d+) words|under (\d+) words|(\d+) sentences?|tone:|format:|in markdown|use headers?|concise|step[- ]by[- ]step|brief(ly)?|formal(ly)?|informal(ly)?|professional(ly)?|in plain (english|language))\b/i.test(text);
    },
    tipFail: 'Specify a format — e.g. "use bullet points", "keep it under 150 words", or mention a tone.',
    tipPass: 'Nice — you\'ve told the AI how to structure its response.',
  },
];

function scorePrompt(text) {
  const results = CRITERIA.map(c => ({ ...c, passed: c.test(text) }));
  const passed = results.filter(r => r.passed).length;
  const total = Math.round((passed / CRITERIA.length) * 100);
  return { total, results };
}

function getTier(score) {
  if (score >= 75) return { label: 'Strong prompt', cls: 'high' };
  if (score >= 50) return { label: 'Good start',    cls: 'mid'  };
  return              { label: 'Needs work',         cls: 'low'  };
}

// ─── Copy prompt builder ───────────────────────────────────────

function buildCopyPrompt(userPrompt, results) {
  const scoreLines = results
    .map(r => `${r.passed ? '✅' : '❌'} ${r.name} — ${r.passed ? 'present' : 'missing'}`)
    .join('\n');

  const missing = results.filter(r => !r.passed).map(r => r.name);
  const missingNote = missing.length
    ? `The criteria marked ❌ are missing: ${missing.join(', ')}.`
    : 'This prompt scores well across all four criteria.';

  return `I want to improve an AI prompt I\'ve written. Please give me friendly, specific feedback and then rewrite it to make it stronger.

Here is how my prompt scored on four key criteria:
${scoreLines}

${missingNote}

My prompt:
“${userPrompt}”

Please:
1. Give me 2–3 sentences of constructive, encouraging feedback addressing the missing criteria
2. Write an improved version of my prompt that includes all four elements: a clear role, relevant context, a specific task, and a defined output format`;
}

// ─── DOM helpers ────────────────────────────────────────────

const $ = id => document.getElementById(id);

function renderScore({ total, results }, userPrompt) {
  const tier = getTier(total);

  $('scoreNumber').textContent = total;
  $('scoreNumber').style.color = `var(--${tier.cls === 'high' ? 'blue' : tier.cls === 'mid' ? 'purple' : 'red'})`;
  $('scoreTier').textContent = tier.label;
  $('scoreTier').className = `score-tier tier-${tier.cls}`;
  $('scoreBarFill').style.width = `${total}%`;
  $('scoreBarFill').className = `score-bar-fill fill-${tier.cls}`;
  $('scoreSummary').classList.add('visible');

  const grid = $('criteriaGrid');
  grid.innerHTML = '';
  results.forEach(r => {
    const card = document.createElement('div');
    card.className = `criterion-card ${r.passed ? 'pass' : 'fail'}`;
    card.innerHTML = `
      <div class="criterion-top">
        <span class="criterion-name">
          <span class="criterion-icon">${r.icon}</span>
          ${r.name}
        </span>
        <span class="criterion-badge ${r.passed ? 'badge-pass' : 'badge-fail'}">
          ${r.passed ? 'Pass' : 'Missing'}
        </span>
      </div>
      <p class="criterion-tip ${r.passed ? 'success' : ''}">
        ${r.passed ? r.tipPass : r.tipFail}
      </p>`;
    grid.appendChild(card);
  });
  grid.classList.add('visible');

  // Build and show the copy prompt
  const copyText = buildCopyPrompt(userPrompt, results);
  $('copyPromptBox').textContent = copyText;
  $('copySection').classList.add('visible');
}

// ─── Word count ─────────────────────────────────────────────

$('promptInput').addEventListener('input', () => {
  const words = $('promptInput').value.trim().split(/\s+/).filter(Boolean).length;
  $('wordCount').textContent = `${words} word${words !== 1 ? 's' : ''}`;
});

// ─── Assess button ─────────────────────────────────────────────

$('assessBtn').addEventListener('click', () => {
  const text = $('promptInput').value.trim();
  if (!text) return;
  renderScore(scorePrompt(text), text);
  $('scoreSummary').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

// ─── Copy to clipboard ─────────────────────────────────────────

$('copyBtn').addEventListener('click', () => {
  const text = $('copyPromptBox').textContent;
  navigator.clipboard.writeText(text).then(() => {
    $('copyBtn').textContent = '✔ Copied!';
    setTimeout(() => { $('copyBtn').innerHTML = '&#128203; Copy to clipboard'; }, 2000);
  }).catch(() => {
    // Fallback for browsers that block clipboard in iframes
    const range = document.createRange();
    range.selectNode($('copyPromptBox'));
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    document.execCommand('copy');
    window.getSelection().removeAllRanges();
    $('copyBtn').textContent = '✔ Copied!';
    setTimeout(() => { $('copyBtn').innerHTML = '&#128203; Copy to clipboard'; }, 2000);
  });
});
