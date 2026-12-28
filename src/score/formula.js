// The score of one list of judgments, in three steps:
//   1. The fit: Must weighs 2, Nice to have 1; Met earns 1, Partial 0.5, Missing 0.
//   2. The level of the position (my decision, 2026-12-27): I look for a student job. A student or intern role
//      keeps its fit, a full-time entry-level role is shown but gets 75% of it, and a role that asks
//      for more experience gets 0.
//   3. The field of the work (my decision, 2026-12-27): a role outside my fields gets 75%, on top of the level.
//      I may meet everything an office job asks for and still not want it.
// A level or a field that is not known changes nothing.
// Apply >= 70, Stretch >= 45, else Skip; 2 or more Musts missing -> at most Stretch.
// Shared by 05 (the judges' answers) and 12 (my own answers), so both are scored the same way.
const WEIGHT = { Must: 2, 'Nice to have': 1 };
const EARN = { Met: 1, Partial: 0.5, Missing: 0 };
const LEVEL_FACTOR = { Student: 1, Intern: 1, Junior: 0.75, 'Mid+': 0 };
// The only list of my fields: the builders of 07 and 08 read it from here (common/n8n_build.py)
const MY_FIELDS = ['Data & analytics', 'Software development', 'QA & automation', 'Information systems & IT'];
const OTHER_FIELD_FACTOR = 0.75;
const levelFactor = (position) => LEVEL_FACTOR[position?.position_level] ?? 1;
const fieldFactor = (position) => (!position?.role_field || MY_FIELDS.includes(position.role_field) ? 1 : OTHER_FIELD_FACTOR);
const scoreFactor = (position) => levelFactor(position) * fieldFactor(position);
const recommend = (score, mustMissing) => {
  const r = score >= 70 ? 'Apply' : score >= 45 ? 'Stretch' : 'Skip';
  return r === 'Apply' && mustMissing >= 2 ? 'Stretch' : r;
};
// list: [{ importance, level }], position: { position_level, role_field }
const scoreOf = (list, position) => {
  let total = 0;
  let earned = 0;
  let mustMissing = 0;
  for (const { importance, level } of list) {
    total += WEIGHT[importance];
    earned += WEIGHT[importance] * EARN[level];
    if (importance === 'Must' && level === 'Missing') mustMissing += 1;
  }
  const fit = (100 * earned) / total;
  const score = fit * scoreFactor(position);
  return { fit, score, recommendation: recommend(score, mustMissing) };
};
// Why the score is lower than the fit, for the messages; empty when it is not
const scoreNote = (position, fit) => {
  const factor = scoreFactor(position);
  if (factor === 1) return '';
  if (factor === 0) return `Asks for experience, not a student or entry-level role: the score is 0 (the fit alone is ${fit})`;
  const reasons = [levelFactor(position) < 1 && 'entry level, not a student role', fieldFactor(position) < 1 && `outside your fields (${position.role_field})`].filter(Boolean).join('; ');
  return `${reasons[0].toUpperCase()}${reasons.slice(1)}: the score is ${Math.round(factor * 100)}% of the fit (${fit})`;
};
