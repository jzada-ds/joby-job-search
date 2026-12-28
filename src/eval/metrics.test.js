// Tests for metrics.js on made-up answers. Run: node src/eval/metrics.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const { measure, compare, spearman, scoreOf, scoreNote } = new Function(`${read('../score/formula.js')}\n${read('metrics.js')}\nreturn { measure, compare, spearman, scoreOf, scoreNote };`)();

const LEVEL_SETS = [['Met', 'Met', 'Met', 'Partial'], ['Met', 'Partial', 'Missing', 'Met'], ['Missing', 'Missing', 'Met', 'Missing'],
  ['Met', 'Met', 'Partial', 'Met'], ['Partial', 'Missing', 'Missing', 'Missing'], ['Met', 'Met', 'Met', 'Met']];
const IMPORTANCE = ['Must', 'Must', 'Must', 'Nice to have'];
const postings = LEVEL_SETS.map((levels, n) => {
  const own = scoreOf(levels.map((level, i) => ({ level, importance: IMPORTANCE[i] })));
  return { eval_id: `p${n}`, my_score: own.score, my_recommendation: own.recommendation,
    requirements: levels.map((my_level, i) => ({ importance: IMPORTANCE[i], my_level })) };
});
// A run in which every judge gives the levels that answer(posting) returns
const runOf = (answer, list = postings) => Object.fromEntries(list.map((p) => {
  const levels = answer(p);
  const own = scoreOf(levels.map((level, i) => ({ level, importance: p.requirements[i].importance })));
  const one = { score: own.score, recommendation: own.recommendation, levels };
  return [p.eval_id, { ...one, judges: [one, one, one, one, one] }];
}));
const right = (p) => p.requirements.map((r) => r.my_level);
const tests = {
  'full agreement': () => {
    const m = measure(postings, runOf(right));
    assert.deepStrictEqual([m.requirement.agreement, m.requirement.interval, m.requirement.inflated, m.requirement.missed], [100, [100, 100], 0, 0]);
    assert.deepStrictEqual([m.recommendation.agreement, m.score.gap, m.score.rank_correlation, m.recommendation.dangerous, m.failures], [100, 0, 1, [], []]);
    assert.deepStrictEqual([m.single_judge.requirement_agreement, m.formula_on_my_levels.recommendation_agreement], [100, 100]);
  },
  'no agreement at all': () => {
    const flip = { Met: 'Missing', Partial: 'Missing', Missing: 'Met' };
    const m = measure(postings, runOf((p) => right(p).map((l) => flip[l])));
    assert.strictEqual(m.requirement.agreement, 0);
    assert.strictEqual(m.requirement.inflated + m.requirement.missed, 100);
    assert(m.score.rank_correlation < 0, 'the order is reversed');
    assert(m.recommendation.dangerous.includes('p5'), 'a full match that was skipped is dangerous');
  },
  'always Partial (always Stretch): no better than the baseline': () => {
    const m = measure(postings, runOf((p) => p.requirements.map(() => 'Partial')));
    assert(m.requirement.agreement <= m.requirement.baseline);
    assert.strictEqual(m.score.rank_correlation, null, 'a score that never changes has no order');
    assert.strictEqual(Object.values(m.recommendation.confusion).reduce((s, r) => s + r.Stretch, 0), 6);
  },
  'a missing answer is a failure, not a mistake': () => {
    const run = runOf(right);
    delete run.p1;
    run.p2 = { error: 'timeout' };
    run.p3 = { ...run.p3, levels: run.p3.levels.slice(1) };
    const m = measure(postings, run);
    assert.deepStrictEqual(m.failures, ['p1', 'p2', 'p3']);
    assert.deepStrictEqual([m.requirement.agreement, m.requirements], [100, 12]);
  },
  'a requirement that was extracted wrongly is left out': () => {
    const list = postings.map((p, n) => (n ? p : { ...p, requirements: p.requirements.map((r, i) => (i ? r : { ...r, my_level: null, list_problem: 'not asked for' })) }));
    const m = measure(list, runOf((p) => p.requirements.map((r) => r.my_level || 'Missing'), list));
    assert.deepStrictEqual([m.requirements, m.list_problems, m.requirement.agreement], [23, 1, 100]);
  },
  'inflated and missed point the right way': () => {
    assert.strictEqual(measure(postings, runOf((p) => p.requirements.map(() => 'Met'))).requirement.missed, 0);
    assert.strictEqual(measure(postings, runOf((p) => p.requirements.map(() => 'Missing'))).requirement.inflated, 0);
  },
  'one judge against five': () => {
    const run = runOf(right);
    for (const r of Object.values(run)) r.judges = r.judges.map((j, i) => (i ? j : { ...j, levels: j.levels.map((l) => (l === 'Met' ? 'Missing' : 'Met')) }));
    const m = measure(postings, run);
    assert.deepStrictEqual([m.requirement.agreement, m.single_judge.requirement_agreement], [100, 80]);
  },
  'comparing two runs': () => {
    const good = runOf(right);
    const bad = runOf((p) => p.requirements.map(() => 'Missing'));
    const same = compare(postings, good, good);
    assert.deepStrictEqual([same.difference, same.interval, same.same_level, same.new_dangerous], [0, [0, 0], 100, []]);
    const worse = compare(postings, good, bad);
    assert(worse.difference < 0 && worse.interval[1] < 0, 'clearly worse: the interval is below 0');
    assert(worse.new_dangerous.length > 0);
    assert.strictEqual(compare(postings, bad, good).difference, -worse.difference);
  },
  'the level of the position lowers the score, not the fit': () => {
    const list = [{ importance: 'Must', level: 'Met' }, { importance: 'Must', level: 'Met' }, { importance: 'Nice to have', level: 'Partial' }];
    const of = (position_level) => { const { fit, score, recommendation } = scoreOf(list, { position_level }); return [fit, score, recommendation]; };
    assert.deepStrictEqual(of('Student'), [90, 90, 'Apply']);
    assert.deepStrictEqual([of('Intern'), of(undefined), of('')], [of('Student'), of('Student'), of('Student')]);
    assert.deepStrictEqual(of('Junior'), [90, 67.5, 'Stretch']);
    assert.deepStrictEqual(of('Mid+'), [90, 0, 'Skip']);
    const senior = postings.map((p) => ({ ...p, position_level: 'Mid+', my_score: 0, my_recommendation: 'Skip' }));
    assert.deepStrictEqual(measure(senior, runOf(right, senior)).formula_on_my_levels.score_gap, 0, 'my own levels are scored by the same rule');
  },
  'a role outside my fields gets 75%, on top of the level': () => {
    const list = [{ importance: 'Must', level: 'Met' }, { importance: 'Must', level: 'Met' }, { importance: 'Nice to have', level: 'Partial' }];
    const of = (position_level, role_field) => { const { fit, score, recommendation } = scoreOf(list, { position_level, role_field }); return [fit, score, recommendation]; };
    assert.deepStrictEqual(of('Student', 'Data & analytics'), [90, 90, 'Apply']);
    assert.deepStrictEqual(of('Student', 'Business & operations'), [90, 67.5, 'Stretch']);
    assert.deepStrictEqual(of('Junior', 'Business & operations'), [90, 50.625, 'Stretch']);
    assert.deepStrictEqual(of('Mid+', 'Business & operations'), [90, 0, 'Skip']);
    assert.deepStrictEqual([of('Student', ''), of('Student', undefined)], [of('Student', 'Data & analytics'), of('Student', 'Data & analytics')], 'a field that is not known changes nothing');
    const office = postings.map((p) => ({ ...p, position_level: 'Student', role_field: 'Business & operations', my_score: p.my_score * 0.75 }));
    assert(measure(office, runOf(right, office)).formula_on_my_levels.score_gap < 1, 'my own levels are scored by the same rule');
  },
  'the note says why the score is lower': () => {
    const note = (position_level, role_field) => scoreNote({ position_level, role_field }, 80);
    assert.deepStrictEqual([note('Student', 'Data & analytics'), note('', '')], ['', '']);
    assert.strictEqual(note('Junior', 'Data & analytics'), 'Entry level, not a student role: the score is 75% of the fit (80)');
    assert.strictEqual(note('Student', 'Business & operations'), 'Outside your fields (Business & operations): the score is 75% of the fit (80)');
    assert.strictEqual(note('Junior', 'Business & operations'), 'Entry level, not a student role; outside your fields (Business & operations): the score is 56% of the fit (80)');
    assert.strictEqual(note('Mid+', 'Business & operations'), 'Asks for experience, not a student or entry-level role: the score is 0 (the fit alone is 80)');
  },
  'rank correlation with ties': () => {
    assert.strictEqual(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
    assert.strictEqual(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
    assert(Math.abs(spearman([1, 2, 2, 4], [1, 2, 3, 4]) - 0.9487) < 0.001);
  },
};
for (const [name, test] of Object.entries(tests)) { test(); console.log('ok', name); }
