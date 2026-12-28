"""Generates the n8n workflow "12 - score evaluation": is the score of 05 right?

By hand only. It has three modes, chosen by the request:
  prepare: postings (open or closed) -> their requirements, through 05 -> Eval Postings, with a frozen copy of
           my profile. What 05 answered is not saved: my labels are given blind.
  labels:  my own answers -> the rows of the set.
  run:     every labeled posting through 05 -> metrics.js -> Eval Runs, and a summary to Telegram.
Run it after every change of a prompt or a model: the summary says how it compares with the last run.

Usage: python build_eval.py <output.json> [--input-file request.json] [--model M] [--samples N] [--limit N]
Without --input-file the mode is run. A request with postings or labels is personal: build it outside the repo.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'common'))
from n8n_build import AIRTABLE, Workflow, records_url  # noqa: E402


def option(name, default):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


INPUT = option('--input-file', '')
request = json.loads(Path(INPUT).read_text(encoding='utf-8')) if INPUT else {
    'mode': 'run', 'judge_model': option('--model', 'claude-haiku-5-5'), 'samples': int(option('--samples', '5')),
    'limit': int(option('--limit', '0'))}
assert request['mode'] in ('prepare', 'labels', 'run'), request['mode']
TABLES = ('eval/tables.js',)

w = Workflow('scoreEval12Judge', '12 - score evaluation', Path(__file__).parent)
w.node('Run by hand', 'n8n-nodes-base.manualTrigger', 1, 0, 0, {})
w.code('Request', 224, 0, '// What to do: mode prepare, labels or run (build_eval.py)\nreturn [{ json: '
       + json.dumps(request, ensure_ascii=False, indent=2) + ' }];\n')
w.settings(448, 0)
# The judges never see the CV itself, only the experience and the skills in Airtable: nothing to read here
w.code('Read CV', 672, 0, "// Build inventory expects this node; the evaluation does not use the CV's text\nreturn [{ json: { data: '' } }];\n")
profile = w.profile(896, 0, cv=False)

X = 2016
w.http('Get eval postings', X, 0, records_url('Eval Postings'), AIRTABLE, airtable_pages=True)
w.http('Get eval runs', X + 448, 0, records_url('Eval Runs'), AIRTABLE, airtable_pages=True)
w.code('One item', X + 672, 0, '// Each step below runs once, however many pages were read\nreturn [{ json: {} }];\n')


def score_posting(name, x, y):  # a posting that fails does not stop the others: it is counted as a failure
    w.node(name, 'n8n-nodes-base.executeWorkflow', 1.2, x, y, {
        'source': 'database', 'workflowId': {'__rl': True, 'mode': 'id', 'value': 'scorePosting05AB'},
        'mode': 'each', 'options': {'waitForSubWorkflow': True}}, onError='continueRegularOutput')


def write(name, x, y):
    w.http(name, x, y, '={{ $json.url }}', AIRTABLE, method='={{ $json.method }}', body='={{ JSON.stringify($json.body) }}', batch=1)


X = 2912
w.code('Plan prepare', X, -240, 'plan_prepare.js', TABLES)
score_posting('Get requirements', X + 224, -240)
w.code('Plan rows', X + 448, -240, 'plan_rows.js', TABLES)
write('Write rows', X + 672, -240)
w.code('Plan labels', X, 0, 'plan_labels.js', TABLES)
write('Write labels', X + 224, 0)
w.code('Plan run', X, 240, 'plan_run.js', TABLES)
score_posting('Score posting', X + 224, 240)
w.code('Measure', X + 448, 240, 'report_run.js', TABLES + ('score/formula.js', 'eval/metrics.js'))
w.http('Save run', X + 672, 240, records_url('Eval Runs'), AIRTABLE, method='POST',
       body='={{ JSON.stringify({ typecast: true, records: [{ fields: $json.fields }] }) }}')
w.telegram('Send summary', X + 896, 240, "={{ $('Measure').first().json.text }}")

w.note('## 12 · Score evaluation\n'
       'By hand, after a change of a prompt or a model. Every posting I labeled myself goes through '
       '`05 - score posting` with its frozen requirements and profile → agreement with my answers, against '
       'the last run → Eval Runs → Telegram.\n'
       'New postings (prepare) and my answers (labels) enter through `src/eval/build_eval.py --input-file`.', height=240)

w.chain('Run by hand', 'Request', 'Settings', 'Read CV', *profile, 'Get eval postings', 'Get eval runs', 'One item')
w.link('One item', 'Plan prepare', 'Plan labels', 'Plan run')
w.chain('Plan prepare', 'Get requirements', 'Plan rows', 'Write rows')
w.chain('Plan labels', 'Write labels')
w.chain('Plan run', 'Score posting', 'Measure', 'Save run', 'Send summary')
w.write(sys.argv[1])
