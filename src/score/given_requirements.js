// 12 - score evaluation sends the requirements with the posting: the ones I answered myself, frozen.
// Nothing is read from Airtable or extracted, so only the judges are measured
const req = $('Settings').first().json;
return [{
  json: {
    cached: true,
    job_title: req.posting.title || '',
    company: req.posting.company || '',
    position_level: req.eval.position_level || '',
    role_field: req.eval.role_field || '',
    location: '',
    work_mode: 'Unknown',
    requirements: req.eval.requirements,
    cost_usd: 0,
  },
}];
