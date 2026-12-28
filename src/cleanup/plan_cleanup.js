// Monthly cleanup (2026-12-09): keeps Airtable small without scoring anything twice.
//   - A posting first seen more than posting_days ago is deleted, with the requirements in its row. If it is
//     still open and comes back, it is scored again (about $0.02).
//   - A posting with a tailored CV (/tailor) is never touched, nor one without a first_seen date.
// Output: one DELETE request per 10 rows (Airtable's limit), each item also carries the report.
const settings = $('Settings').first().json;
const postings = $('Get postings').all().flatMap((i) => i.json.records || []);
const today = settings.today || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
const day = (s) => Date.parse(`${String(s).slice(0, 10)}T00:00:00Z`) / 86400000;

const old = [];
let kept = 0;
for (const p of postings) {
  const seen = p.fields.first_seen || p.fields.analyzed_at;
  if (!seen) continue;
  if ((p.fields.tailored_cvs || []).length) { kept += 1; continue; }
  if (day(today) - day(seen) > settings.posting_days) old.push(p.id);
}
// More than this in one month means something is wrong (a date field, a filter): stop, delete nothing
if (old.length > settings.max_rows) throw new Error(`Cleanup would delete ${old.length} rows (limit ${settings.max_rows}): nothing was deleted`);

const table = `https://api.airtable.com/v0/${settings.base_id}/${encodeURIComponent('Job Postings')}`;
const requests = Array.from({ length: Math.ceil(old.length / 10) }, (_, i) => `${table}?${old.slice(i * 10, i * 10 + 10).map((id) => `records[]=${id}`).join('&')}`);

const report = [
  `<b>Monthly cleanup${settings.dry_run ? ' (dry run, nothing deleted)' : ''}</b>`,
  `${postings.length} postings in Airtable.`,
  old.length
    ? `${settings.dry_run ? 'Would delete' : 'Deleted'} ${old.length} posting(s) first seen over ${settings.posting_days} days ago.`
    : 'Nothing old enough to delete.',
  kept ? `${kept} posting(s) with a tailored CV are kept.` : '',
].filter(Boolean).join('\n');

const summary = { report, dry_run: Boolean(settings.dry_run), rows: old.length };
return requests.length ? requests.map((u) => ({ json: { url: u, ...summary } })) : [{ json: summary }];
