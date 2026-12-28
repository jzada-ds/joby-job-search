// prepare: one call of 05 per new posting, for its list of requirements only (a posting that was scored
// before gives its saved list). A posting that is already in the set is left alone
const inventory = $('Build inventory').first().json;
const known = new Set(evalPostings().map((p) => p.eval_id));
if (request.mode !== 'prepare') return [];
return request.postings.filter((p) => !known.has(p.eval_id)).map((p) => ({
  json: {
    posting: { unique_key: p.unique_key || `eval:${p.eval_id}`, title: p.title, company: p.company, text: p.text, url: p.url },
    inventory: {
      prompt_text: { experience: inventory.prompt_text.experience, skills: inventory.prompt_text.skills },
      experience_ids: inventory.experience.map((e) => e.id),
      skill_names: inventory.skills.map((s) => s.name),
    },
    user_filter: $('Check user').first().json.user_filter,
    eval: { id: p.eval_id },
  },
}));
