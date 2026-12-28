// How well one run of 05 agrees with my own answers. Pure functions, no n8n: tested in metrics.test.js.
//   postings: [{ eval_id, position_level, role_field, my_recommendation, my_score, requirements: [{ importance, my_level, list_problem }] }]
//   results:  { eval_id: { score, recommendation, levels: [...], judges: [{ score, recommendation, levels }] } }
// levels follow the order of the posting's requirements. A posting with no usable result is a failure:
// it is counted apart and is never counted as a wrong answer. A requirement I marked as wrongly extracted
// (no level of mine) is left out of the per-requirement numbers.
// Needs scoreOf (score/formula.js), put on top of this code.
const LEVELS = ['Missing', 'Partial', 'Met'];
const RECOMMENDATIONS = ['Skip', 'Stretch', 'Apply'];
const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const pct = (list, test) => (list.length ? (100 * list.filter(test).length) / list.length : null);
const round = (n, digits = 1) => (n == null ? null : Math.round(n * 10 ** digits) / 10 ** digits);

// What always giving my most common answer would get
const commonest = (answers) => {
  const n = {};
  for (const a of answers) n[a] = (n[a] || 0) + 1;
  const [answer, count] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [null, 0];
  return { answer, agreement: answers.length ? (100 * count) / answers.length : null };
};

// Spearman's rank correlation; equal values share their average rank. null when one side never changes
const spearman = (xs, ys) => {
  if (xs.length < 3) return null;
  const ranks = (v) => v.map((x) => avg(v.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0])
    .map(([y], r) => (y === x ? r + 1 : null)).filter((r) => r != null)));
  const [a, b] = [ranks(xs), ranks(ys)];
  const [ma, mb] = [avg(a), avg(b)];
  const cov = a.reduce((s, v, i) => s + (v - ma) * (b[i] - mb), 0);
  const [va, vb] = [a, b].map((r, k) => r.reduce((s, v) => s + (v - [ma, mb][k]) ** 2, 0));
  return va && vb ? cov / Math.sqrt(va * vb) : null;
};

// 95% interval by drawing whole postings again (the requirements of one posting are not independent).
// groups: one list of numbers per posting. The draw is seeded: the same data always gives the same interval
const interval = (groups, times = 2000) => {
  const filled = groups.filter((g) => g.length);
  if (filled.length < 3) return null;
  let seed = 20261227;
  const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const means = Array.from({ length: times }, () => avg(filled.flatMap(() => filled[Math.floor(random() * filled.length)]))).sort((a, b) => a - b);
  return [round(means[Math.floor(times * 0.025)]), round(means[Math.ceil(times * 0.975) - 1])];
};

const usable = (p, r) => Boolean(r) && Array.isArray(r.levels) && r.levels.length === p.requirements.length && r.levels.every((l) => LEVELS.includes(l));

function measure(postings, results) {
  const done = postings.filter((p) => usable(p, results[p.eval_id]));
  const pairs = (levelsOf) => done.flatMap((p) => levelsOf(results[p.eval_id]).flatMap((levels) => p.requirements
    .map((r, i) => ({ mine: r.my_level, theirs: levels[i] })).filter((x) => x.mine)));
  const reqs = pairs((r) => [r.levels]);
  const rank = (l) => LEVELS.indexOf(l);
  const confusion = Object.fromEntries(LEVELS.map((mine) => [mine, Object.fromEntries(LEVELS.map((theirs) => [theirs, reqs.filter((x) => x.mine === mine && x.theirs === theirs).length]))]));
  const single = pairs((r) => r.judges.map((j) => j.levels));
  const singlePostings = done.flatMap((p) => results[p.eval_id].judges.map((j) => ({ p, j })));
  // The formula on my own levels: a gap here is the weights or the thresholds, not the model
  const mine = done.map((p) => ({ p, list: p.requirements.filter((r) => r.my_level).map((r) => ({ importance: r.importance, level: r.my_level })) }))
    .filter((x) => x.list.length).map(({ p, list }) => ({ p, own: scoreOf(list, p) }));
  return {
    postings: postings.length,
    failures: postings.filter((p) => !usable(p, results[p.eval_id])).map((p) => p.eval_id),
    requirements: reqs.length,
    list_problems: postings.flatMap((p) => p.requirements).filter((r) => r.list_problem).length,
    requirement: {
      agreement: round(pct(reqs, (x) => x.mine === x.theirs)),
      interval: interval(done.map((p) => p.requirements.map((r, i) => (r.my_level ? 100 * (r.my_level === results[p.eval_id].levels[i]) : null)).filter((v) => v != null))),
      inflated: round(pct(reqs, (x) => rank(x.theirs) > rank(x.mine))),
      missed: round(pct(reqs, (x) => rank(x.theirs) < rank(x.mine))),
      baseline: round(commonest(reqs.map((x) => x.mine)).agreement),
      baseline_answer: commonest(reqs.map((x) => x.mine)).answer,
      confusion,
    },
    recommendation: {
      agreement: round(pct(done, (p) => p.my_recommendation === results[p.eval_id].recommendation)),
      baseline: round(commonest(done.map((p) => p.my_recommendation)).agreement),
      baseline_answer: commonest(done.map((p) => p.my_recommendation)).answer,
      confusion: Object.fromEntries(RECOMMENDATIONS.map((m) => [m, Object.fromEntries(RECOMMENDATIONS.map((t) => [t, done.filter((p) => p.my_recommendation === m && results[p.eval_id].recommendation === t).length]))])),
      // I would have sent my CV, the system told me to skip
      dangerous: done.filter((p) => p.my_recommendation !== 'Skip' && results[p.eval_id].recommendation === 'Skip').map((p) => p.eval_id),
    },
    score: {
      gap: round(avg(done.map((p) => Math.abs(results[p.eval_id].score - p.my_score)))),
      bias: round(avg(done.map((p) => results[p.eval_id].score - p.my_score))),
      rank_correlation: round(spearman(done.map((p) => p.my_score), done.map((p) => results[p.eval_id].score)), 2),
    },
    single_judge: {
      requirement_agreement: round(pct(single, (x) => x.mine === x.theirs)),
      recommendation_agreement: round(pct(singlePostings, ({ p, j }) => j.recommendation === p.my_recommendation)),
      score_gap: round(avg(singlePostings.map(({ p, j }) => Math.abs(j.score - p.my_score)))),
    },
    formula_on_my_levels: {
      recommendation_agreement: round(pct(mine, ({ p, own }) => own.recommendation === p.my_recommendation)),
      score_gap: round(avg(mine.map(({ p, own }) => Math.abs(own.score - p.my_score)))),
      score_bias: round(avg(mine.map(({ p, own }) => own.score - p.my_score))),
      rank_correlation: round(spearman(mine.map(({ p }) => p.my_score), mine.map(({ own }) => own.score)), 2),
    },
  };
}

// The difference between two runs on the postings both answered: b minus a, in points of agreement per requirement
function compare(postings, a, b) {
  const both = postings.filter((p) => usable(p, a[p.eval_id]) && usable(p, b[p.eval_id]));
  const groups = both.map((p) => p.requirements.map((r, i) => (r.my_level
    ? 100 * ((r.my_level === b[p.eval_id].levels[i]) - (r.my_level === a[p.eval_id].levels[i])) : null)).filter((v) => v != null));
  const danger = (r) => both.filter((p) => p.my_recommendation !== 'Skip' && r[p.eval_id].recommendation === 'Skip').map((p) => p.eval_id);
  const before = danger(a);
  return {
    postings: both.length,
    difference: round(avg(groups.flat())),
    interval: interval(groups),
    same_level: round(pct(both.flatMap((p) => p.requirements.map((_, i) => a[p.eval_id].levels[i] === b[p.eval_id].levels[i])), Boolean)),
    new_dangerous: danger(b).filter((id) => !before.includes(id)),
  };
}
