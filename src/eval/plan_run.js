// run: one call of 05 per labeled posting, with the frozen requirements and the frozen profile
if (request.mode !== 'run') return [];
const labeled = evalPostings().filter((p) => p.my_recommendation && p.requirements.length);
const frozen = frozenProfile();
if (!labeled.length || !frozen) throw new Error('The evaluation set has no labeled postings yet');
return labeled.slice(0, request.limit || labeled.length).map((p) => ({
  json: {
    posting: { unique_key: `eval:${p.eval_id}`, title: p.job_title || '', company: p.company || '', text: p.full_text, url: p.url || '' },
    inventory: JSON.parse(frozen.profile),
    user_filter: $('Check user').first().json.user_filter,
    eval: {
      id: p.eval_id,
      judge_model: request.judge_model,
      samples: request.samples,
      position_level: p.position_level || '',
      role_field: p.role_field || '',
      requirements: p.requirements.map((r) => ({ name: r.name, kind: r.kind, importance: r.importance, wording_in_posting: r.wording_in_posting || '' })),
    },
  },
}));
