// The request from the caller (04 - tailor or 07 - collect postings), or the test input,
// plus this workflow's settings and a hash of the posting text (hash.js; a changed text is extracted again).
// 12 - score evaluation also sends eval: { id, requirements, judge_model, samples }, to measure this workflow
const input = $input.first().json;
const { posting, inventory } = input;
if (!posting?.text || !posting.unique_key) throw new Error('The request needs posting.text and posting.unique_key');
if (!inventory?.prompt_text || !inventory.experience_ids?.length) throw new Error('The request needs the inventory');
if (!input.user_filter) throw new Error('The request needs user_filter');

return [{
  json: {
    ...input,
    base_id: 'YOUR_AIRTABLE_BASE_ID',
    model_sonnet: 'claude-sonnet-5-5',
    model_haiku: 'claude-haiku-5-5',
    judge_model: input.eval?.judge_model || 'claude-haiku-5-5',
    samples: input.eval?.samples || 5,
    text_hash: hash(posting.text.trim()),
  },
}];
