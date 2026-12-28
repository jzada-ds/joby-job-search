// The new rows of the set. The answers of 05 are dropped here on purpose: only the wording of the
// requirements is kept, so the labels are given without seeing what the system said
const base = `https://api.airtable.com/v0/${$('Settings').first().json.base_id}/`;
const inventory = $('Build inventory').first().json;
const answers = $input.all().map((i) => i.json).filter((a) => a.eval_details);
const byId = Object.fromEntries(request.postings.map((p) => [p.eval_id, p]));
const postings = answers.map((a) => {
  const p = byId[a.eval_details.id];
  return { eval_id: p.eval_id, job_title: p.title, company: p.company, ...(p.url ? { url: p.url } : {}), role_field: a.role_field, full_text: p.text,
    ...(a.position_level ? { position_level: a.position_level } : {}),
    requirements_list: packEval(a.requirements.map((r) => ({ name: r.name, kind: r.kind, importance: r.importance, wording_in_posting: r.wording_in_posting }))) };
});
const profile = frozenProfile() ? [] : [{
  run_name: 'Profile of the labels', run_at: $now.toFormat('yyyy-MM-dd HH:mm'),
  profile: JSON.stringify({ prompt_text: { experience: inventory.prompt_text.experience, skills: inventory.prompt_text.skills },
    experience_ids: inventory.experience.map((e) => e.id), skill_names: inventory.skills.map((s) => s.name) }),
}];
// Upsert by key: a run that stopped in the middle can be repeated without writing a row twice
const chunks = (table, key, list) => Array.from({ length: Math.ceil(list.length / 10) }, (_, i) => ({
  json: { method: 'PATCH', url: base + encodeURIComponent(table), body: { performUpsert: { fieldsToMergeOn: [key] }, typecast: true, records: list.slice(i * 10, i * 10 + 10).map((fields) => ({ fields })) } },
}));
return [...chunks('Eval Runs', 'run_name', profile), ...chunks('Eval Postings', 'eval_id', postings)];
