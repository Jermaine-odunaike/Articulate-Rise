// ─── Scoring engine ────────────────────────────────────────────────────────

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

// ─── DOM helpers ────────────────────────────────────────────────────────────

const $ = id => document.getElementById(id);

function renderScore({ total, results }) {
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

  $('aiSection').classList.add('visible');
}

// ─── Word count ──────────────────────────────────────────────────────────────

$('promptInput').addEventListener('input', () => {
  const words = $('promptInput').value.trim().split(/\s+/).filter(Boolean).length;
  $('wordCount').textContent = `${words} word${words !== 1 ? 's' : ''}`;
});

// ─── Assess button ───────────────────────────────────────────────────────────

$('assessBtn').addEventListener('click', () => {
  const text = $('promptInput').value.trim();
  if (!text) return;

  $('aiFeedbackBox').textContent = '';
  $('aiFeedbackBox').className = 'ai-feedback-box';
  $('aiImproved').style.display = 'none';

  renderScore(scorePrompt(text));

  $('scoreSummary').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

// ─── API key storage ──────────────────────────────────────────────────────────

function getStoredKey() {
  return sessionStorage.getItem('gemini_api_key') || '';
}

function setStoredKey(key) {
  sessionStorage.setItem('gemini_api_key', key);
}

function clearStoredKey() {
  sessionStorage.removeItem('gemini_api_key');
  $('apiKeyIndicator').classList.remove('visible');
}

function openModal() {
  $('apiKeyInput').value = getStoredKey();
  $('modal').classList.add('open');
  $('apiKeyInput').focus();
}

function closeModal() {
  $('modal').classList.remove('open');
}

$('modalCancel').addEventListener('click', closeModal);
$('modal').addEventListener('click', e => { if (e.target === $('modal')) closeModal(); });

$('modalConfirm').addEventListener('click', async () => {
  const key = $('apiKeyInput').value.trim();
  if (!key.startsWith('AIza')) {
    $('apiKeyInput').style.borderColor = 'var(--red)';
    return;
  }
  $('apiKeyInput').style.borderColor = '';
  setStoredKey(key);
  closeModal();
  $('apiKeyIndicator').classList.add('visible');
  await runAIFeedback(key);
});

$('clearKeyBtn').addEventListener('click', () => {
  clearStoredKey();
});

// ─── AI Feedback button ───────────────────────────────────────────────────────

$('aiFeedbackBtn').addEventListener('click', async () => {
  const key = getStoredKey();
  if (!key) {
    openModal();
    return;
  }
  await runAIFeedback(key);
});

// ─── Gemini API call ──────────────────────────────────────────────────────────

async function runAIFeedback(apiKey) {
  const promptText = $('promptInput').value.trim();
  if (!promptText) return;

  const box = $('aiFeedbackBox');
  box.style.display = 'block';
  box.className = 'ai-feedback-box loading';
  box.textContent = 'Analysing your prompt…';
  $('aiImproved').style.display = 'none';
  $('aiFeedbackBtn').disabled = true;

  const systemPrompt = `You are a friendly and encouraging AI prompt coach helping employees at Storio learn to write better AI prompts.
Assess the user's prompt across four dimensions: Role/Persona, Context/Background, Specific Task, and Output Format.
Give 2–3 sentences of specific, actionable, constructive feedback. Be warm and encouraging.
Then provide one improved version of their prompt that demonstrates best practices.

Respond in this exact JSON format:
{
  "feedback": "your 2-3 sentence feedback here",
  "improved": "your improved version of the prompt here"
}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: { maxOutputTokens: 600 },
        }),
      }
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        clearStoredKey();
        throw new Error('Invalid API key. Please re-enter your Gemini API key.');
      }
      throw new Error(err?.error?.message || `API error ${res.status}`);
    }

    const data = await res.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '';

    let parsed;
    try {
      parsed = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] || '{}');
    } catch {
      parsed = { feedback: raw, improved: null };
    }

    box.className = 'ai-feedback-box';
    box.textContent = parsed.feedback || 'Feedback received.';

    if (parsed.improved) {
      $('aiImprovedText').textContent = parsed.improved;
      $('aiImproved').style.display = 'block';
    }
  } catch (err) {
    box.className = 'ai-feedback-box error';
    box.textContent = err.message || 'Something went wrong. Please try again.';
  } finally {
    $('aiFeedbackBtn').disabled = false;
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────

if (getStoredKey()) {
  $('apiKeyIndicator').classList.add('visible');
}
