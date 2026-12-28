// The requirements are saved in the posting's own row (requirements_list). They are reused when the
// posting was scored before with exactly this text, so the same posting is always split the same way.
// no_cache: true (tests) always extracts again. So does a row with no field or level, or with a list that
// cannot be read. Output: the same shape as Check extraction.
const req = $('Settings').first().json;
const row = ($input.first().json.records || [])[0];
const requirements = unpackRequirements(row?.fields.requirements_list)
  .map(({ name, kind, importance, wording_in_posting }) => ({ name, kind, importance, wording_in_posting: wording_in_posting || '' }));
const cached = !req.no_cache && Boolean(row) && row.fields.text_hash === req.text_hash
  && requirements.length > 0 && requirements.every((r) => r.kind && r.importance)
  && Boolean(row.fields.role_field) && Boolean(row.fields.position_level);
return [{
  json: {
    cached,
    job_title: row?.fields.job_title || '',
    company: row?.fields.company || '',
    position_level: row?.fields.position_level || '',
    role_field: row?.fields.role_field || '',
    location: row?.fields.location || '',
    work_mode: row?.fields.work_mode || 'Unknown',
    requirements,
    cost_usd: 0,
  },
}];
