// labels: my answers, given in a chat and saved in a file, into the rows of the set.
//   labels: [{ eval_id, recommendation, score, missing?, notes?, levels: ['Met', ...], problems?: { '3': 'why' } }]
if (request.mode !== 'labels') return [];
const base = `https://api.airtable.com/v0/${$('Settings').first().json.base_id}/`;
const set = Object.fromEntries(evalPostings().map((p) => [p.eval_id, p]));
const postings = [];
for (const l of request.labels) {
  const p = set[l.eval_id];
  if (!p) throw new Error(`${l.eval_id} is not in Eval Postings`);
  if (l.levels.length !== p.requirements.length) throw new Error(`${l.eval_id}: ${l.levels.length} answers for ${p.requirements.length} requirements`);
  if (!['Apply', 'Stretch', 'Skip'].includes(l.recommendation) || !(l.score >= 0 && l.score <= 100)) throw new Error(`${l.eval_id}: the recommendation or the score is missing`);
  const requirements = l.levels.map((level, i) => {
    const problem = l.problems?.[i + 1] || null;
    if (!['Met', 'Partial', 'Missing'].includes(level) && !problem) throw new Error(`${l.eval_id}: requirement ${i + 1} has no answer`);
    const { my_level, list_problem, ...asked } = p.requirements[i];
    return { ...asked, ...(problem ? { list_problem: problem } : { my_level: level }) };
  });
  postings.push({ id: p.id, fields: { my_recommendation: l.recommendation, my_score: l.score, missing_requirements: l.missing || null, notes: l.notes || null, labeled_at: $now.toFormat('yyyy-MM-dd'),
    requirements_list: packEval(requirements) } });
}
const chunks = (table, list) => Array.from({ length: Math.ceil(list.length / 10) }, (_, i) => ({
  json: { method: 'PATCH', url: base + encodeURIComponent(table), body: { typecast: true, records: list.slice(i * 10, i * 10 + 10) } },
}));
return chunks('Eval Postings', postings);
