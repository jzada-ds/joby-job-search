// Measures the run (metrics.js), compares it with the last full run, and builds the Eval Runs row and the message
const asked = $('Plan run').all().map((i) => i.json);
const postings = evalPostings().filter((p) => asked.some((a) => a.eval.id === p.eval_id));
const answers = $input.all().map((i) => i.json);
const results = Object.fromEntries(answers.filter((a) => a.eval_details).map((a) => [a.eval_details.id, {
  score: a.score, recommendation: a.recommendation, levels: a.requirements.map((r) => r.match_level), judges: a.eval_details.judges,
}]));
const m = measure(postings, results);
const cost = answers.reduce((s, a) => s + (a.cost_usd || 0), 0);
const hashes = [...new Set(answers.filter((a) => a.eval_details).map((a) => a.eval_details.prompt_hash))];
const models = [...new Set(Object.values(results).flatMap((r) => r.judges.map((j) => j.model)))];
const full = !request.limit;

const earlier = rows('Get eval runs').filter((r) => r.details && JSON.parse(r.metrics || '{}').full)
  .sort((a, b) => String(b.run_at).localeCompare(String(a.run_at)))[0];
const change = earlier ? { to: earlier.run_name, ...compare(postings, JSON.parse(earlier.details), results) } : null;

const run_at = $now.toFormat('yyyy-MM-dd HH:mm');
const run_name = `${run_at} ${request.judge_model} x${request.samples}${full ? '' : ' (part of the set)'}`;
const range = (i) => (i ? ` (95%: ${i[0]} to ${i[1]})` : '');
const lines = [
  `<b>🎯 Score evaluation</b>: ${request.judge_model} x${request.samples}`,
  `${m.postings} postings, ${m.requirements} requirements${m.failures.length ? `, ⚠️ ${m.failures.length} without an answer` : ''}`,
  '',
  `Requirements: <b>${m.requirement.agreement}%</b> like me${range(m.requirement.interval)}; always "${m.requirement.baseline_answer}" would get ${m.requirement.baseline}%`,
  `Too generous ${m.requirement.inflated}%, too strict ${m.requirement.missed}%`,
  `Recommendation: <b>${m.recommendation.agreement}%</b> like me; always "${m.recommendation.baseline_answer}" would get ${m.recommendation.baseline}%`,
  `Score: ${m.score.gap} points from mine on average, rank correlation ${m.score.rank_correlation ?? '-'}`,
  `Told me to skip a posting I would send to: <b>${m.recommendation.dangerous.length}</b>`,
  ...(change ? ['', `Against the last run (${change.to}): ${change.difference > 0 ? '+' : ''}${change.difference} points${range(change.interval)}`] : []),
  '', `Cost: $${cost.toFixed(2)}`,
];
return [{ json: {
  text: lines.join('\n'),
  metrics: m,
  change,
  fields: {
    run_name, run_at, judge_model: models.join(', '), samples: request.samples, prompt_hash: hashes.join(', '),
    postings: m.postings, requirements: m.requirements, requirement_agreement: m.requirement.agreement,
    recommendation_agreement: m.recommendation.agreement, score_gap: m.score.gap, rank_correlation: m.score.rank_correlation,
    dangerous_misses: m.recommendation.dangerous.length, cost_usd: cost,
    metrics: JSON.stringify({ full, ...m, change }), details: JSON.stringify(results),
  },
} }];
