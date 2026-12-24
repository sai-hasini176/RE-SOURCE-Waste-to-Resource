// No database or network needed: the AI provider is exercised with a stand-in for fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anthropicProvider, demoProvider, providerFromEnv, suggest } from '../src/identify.js';

const reply = (body, status = 200) => async () => new Response(JSON.stringify({ content: [{ type: 'text', text: body }] }), { status });
const ai = fetchFn => anthropicProvider({ apiKey: 'test-key', model: 'test-model', fetchFn });
const good = { category: 'wood', subtype: 'Sawdust', reuse: ['Briquettes'], confidence: 'medium', questions: ['Is it dry?'] };

test('demo rules are labelled as not AI and give no confidence', async () => {
  const r = await suggest(demoProvider, { title: 'Sawdust bags', description: '' });
  assert.deepEqual([r.ai, r.confidence, r.category, r.photoUsed], [false, null, 'wood', false]);
  const unknown = await suggest(demoProvider, { title: 'Mystery stuff', description: '' });
  assert.equal(unknown.category, null);
  assert.ok(unknown.questions.length);
});
test('AI request carries the photo and the answer is validated', async () => {
  let sent;
  const r = await suggest(ai(async (url, init) => { sent = JSON.parse(init.body); return reply('```json\n' + JSON.stringify(good) + '\n```')(); }),
    { title: 'x', description: '', image: { type: 'image/png', data: Buffer.from('abc') } });
  assert.equal(sent.messages[0].content[0].source.data, 'YWJj');
  assert.deepEqual([r.ai, r.photoUsed, r.category, r.notice], [true, true, 'wood', null]);
});
test('a failed or malformed AI answer falls back to the labelled demo', async () => {
  const log = console.error; console.error = () => {};
  try {
    for (const fetchFn of [reply('not json'), reply(JSON.stringify({ ...good, category: 'gold' })), reply('{}', 500)]) {
      const r = await suggest(ai(fetchFn), { title: 'Sawdust bags', description: '' });
      assert.equal(r.ai, false);
      assert.ok(r.notice);
    }
  } finally { console.error = log; }
});
test('restricted material gets no category or reuse ideas', async () => {
  const r = await suggest(ai(reply(JSON.stringify({ ...good, subtype: 'Car batteries' }))), { title: 'box', description: '' });
  assert.deepEqual([r.category, r.reuse, r.hazards], [null, [], ['batteries']]);
});
test('configuration', () => {
  assert.equal(providerFromEnv({}), demoProvider);
  assert.throws(() => providerFromEnv({ AI_PROVIDER: 'anthropic' }));
  assert.throws(() => providerFromEnv({ AI_PROVIDER: 'other' }));
});
