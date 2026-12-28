// Job Postings rows for every scored posting. Every one is saved, so it is never scored again;
// suggested (suggested_at) only when it is a student, intern or entry-level role, in one of my fields
// and not too far from home: the same rule as the Telegram message (build_suggestions.js).
// The requirements are kept in the same row, as text (score/requirements_list.js).
const settings = $('Settings').first().json;
const suggestable = (a) => ['Student', 'Intern', 'Junior'].includes(a.position_level)
  && (settings.relevant_fields || []).includes(a.role_field) && a.location_relevant !== false;
const user = $('Check user').first().json;
const asked = $('Build score requests').all().map((i) => i.json);
const today = $now.toFormat('yyyy-MM-dd');
const table = `https://api.airtable.com/v0/${settings.base_id}/${encodeURIComponent('Job Postings')}`;
const rows = [];
$input.all().forEach((item, n) => {
  const a = item.json;
  const req = asked[n];
  if (a.error || a.score === undefined) return;
  const suggest = suggestable(a);
  rows.push({
    fields: {
      posting_name: [a.company, a.job_title].filter(Boolean).join(' - '),
      job_title: a.job_title,
      company: a.company,
      url: req.posting.url || undefined,
      unique_key: req.posting.unique_key,
      full_text: req.posting.text,
      sources: [req.source_label],
      first_seen: today,
      analyzed_at: today,
      match_score: a.score,
      fit_score: a.fit_score,
      score_low: a.score_low,
      score_high: a.score_high,
      agreement: a.agreement,
      recommendation: a.recommendation,
      position_level: a.position_level,
      text_hash: a.text_hash,
      role_field: a.role_field,
      location: a.location || '',
      work_mode: a.work_mode,
      distance_km: a.distance_km ?? null,
      priority: a.priority,
      requirements_list: packRequirements(a),
      ...(suggest ? { suggested_at: today } : {}),
      user: [user.record_id],
    },
  });
});
// Upsert (merged on unique_key): n8n repeats every request of a node when one fails, and a repeated
// create would write the rows that were already saved again
const inTens = (list) => Array.from({ length: Math.ceil(list.length / 10) }, (_, i) => list.slice(i * 10, i * 10 + 10));
return inTens(rows).map((records) => ({ json: { url: table, body: { performUpsert: { fieldsToMergeOn: ['unique_key'] }, records, typecast: true } } }));
