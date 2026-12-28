// The requirements of one posting, kept as text in the posting's own row (Job Postings.requirements_list):
// a JSON list with one requirement per line. A row for each requirement (about 9 per posting) filled
// Airtable's free plan, 1,000 rows per base, within three weeks (2026-12-27).
const KEEP = ['name', 'kind', 'importance', 'wording_in_posting', 'match_level', 'match_probability'];
// analysis: the answer of 05. Logistics and soft skills are kept too, without a match level: they are not scored
const packRequirements = (analysis) => {
  const list = [...(analysis.requirements || []), ...(analysis.logistics || []), ...(analysis.soft_skills || [])]
    .map((r) => JSON.stringify(Object.fromEntries(KEEP.filter((k) => r[k] != null).map((k) => [k, r[k]]))));
  return `[\n${list.join(',\n')}\n]`;
};
// An empty list when there is nothing saved, or when the text was changed by hand and cannot be read
const unpackRequirements = (text) => {
  try {
    const list = JSON.parse(text || '[]');
    return Array.isArray(list) ? list.filter((r) => r?.name) : [];
  } catch (e) {
    return [];
  }
};
