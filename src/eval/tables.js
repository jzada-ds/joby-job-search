// The evaluation set as saved in Airtable: each posting's row holds its requirements with my answers, as text
// (requirements_list), and one row of Eval Runs holds the profile my labels belong to (frozen, so a change in my
// CV is not mistaken for a change in the scores)
const rows = (node) => $(node).all().flatMap((i) => i.json.records || []).map((r) => ({ id: r.id, ...r.fields }));
const packEval = (list) => `[\n${list.map((r) => JSON.stringify(r)).join(',\n')}\n]`;
const evalPostings = () => rows('Get eval postings').filter((p) => p.eval_id)
  .map((p) => ({ ...p, requirements: JSON.parse(p.requirements_list || '[]') }))
  .sort((a, b) => a.eval_id.localeCompare(b.eval_id));
const frozenProfile = () => rows('Get eval runs').filter((r) => r.profile).sort((a, b) => String(b.run_at).localeCompare(String(a.run_at)))[0];
const request = $('Request').first().json;
