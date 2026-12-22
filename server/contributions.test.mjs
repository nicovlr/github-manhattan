import test from 'node:test';
import assert from 'node:assert/strict';
import { contributions, parseGithubHtml, validUser } from './contributions.mjs';

const html = `<td id="contribution-day-component-0-0" data-date="2025-12-21" data-level="1" class="x"></td>
<td data-level="0" data-date="2025-12-22" id="contribution-day-component-1-0"></td>
<tool-tip id="a" for="contribution-day-component-0-0" class="y">1,207 contributions on December 21st.</tool-tip>
<tool-tip id="b" for="contribution-day-component-1-0">No contributions on December 22nd.</tool-tip>`;

test('GitHub names', () => {
  for (const u of ['torvalds', 'a', 'a-b']) assert.ok(validUser(u));
  for (const u of ['-a', 'a--b', 'a/b', '', 'x'.repeat(40), '../x']) assert.ok(!validUser(u));
});
test('reads the GitHub HTML', () => {
  assert.deepEqual(parseGithubHtml(html), [
    { date: '2025-12-21', level: 1, count: 1207 }, { date: '2025-12-22', level: 0, count: 0 }]);
});
test('falls back to GitHub when the first source is down', async () => {
  const r = await contributions('fallback-user', async (u) => {
    if (u.includes('jogruber')) throw new Error('down');
    return new Response(html);
  });
  assert.equal(r.body.source, 'github');
});
test('unknown account and outage are told apart', async () => {
  assert.equal((await contributions('nobody-x', async () => new Response('', { status: 404 }))).status, 404);
  assert.equal((await contributions('panne-x', async () => { throw new Error('down'); })).status, 503);
});
test('one request for simultaneous calls', async () => {
  let n = 0;
  const f = async () => { n++; return Response.json({ contributions: [{ date: '2025-01-01', count: 1, level: 1 }] }); };
  await Promise.all([contributions('same', f), contributions('Same', f)]);
  assert.equal(n, 1);
});
