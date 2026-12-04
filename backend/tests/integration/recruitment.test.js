import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID, createHash } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../../src/app.js';
import { createDatabase } from '../../src/config/database.js';
import { createWorkspaceRouter } from '../../src/routes/workspace.js';

test('MongoDB permits only one acceptance for the final seat', {
  skip: !process.env.MONGODB_TEST_URI,
}, async (t) => {
  const database = createDatabase(process.env.MONGODB_TEST_URI, 'hackadda_test_' + randomUUID().replaceAll('-', ''));
  t.after(async () => {
    try { await database.db.dropDatabase(); } finally { await database.close(); }
  });
  await database.check();
  const { db } = database;
  await db.collection('memberships').createIndex({ eventId: 1, accountId: 1 },
    { unique: true, partialFilterExpression: { active: true } });
  const leader = 'leader';
  const members = [leader, 'one', 'two'];
  await db.collection('accounts').insertMany(members.map((_id) => ({ _id, emailVerified: true })));
  const tokens = members.map((_, index) => String(index + 1).repeat(64));
  await db.collection('sessions').insertMany(tokens.map((token, index) => ({
    _id: createHash('sha256').update(token).digest('hex'), accountId: members[index],
    issuedAt: new Date(), expiresAt: new Date(Date.now() + 60_000),
  })));
  await db.collection('events').insertOne({ id: 'event', status: 'published',
    regCloseIso: new Date(Date.now() + 60_000).toISOString(), minTeamSize: 1, maxTeamSize: 3 });
  const origin = 'https://hackadda.example';
  const workspace = createWorkspaceRouter({ ...database, origin, ensureIndexes: async () => {} });
  const server = createApp({ workspace }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  const send = (path, member, body) => fetch(url + path, {
    method: 'POST', headers: { origin, 'content-type': 'application/json', cookie: 'hackadda_session=' + tokens[member] },
    body: JSON.stringify(body),
  });
  async function created(response) {
    const body = await response.json();
    assert.equal(response.status, 201, JSON.stringify(body));
    return body.data.id;
  }
  const team = await created(await send('/teams', 0, { eventId: 'event', name: 'Team', description: 'Build', capacity: 2 }));
  const openingPath = '/teams/' + team + '/openings';
  const opening = await created(await send(openingPath, 0, {
    title: 'Developer', skill: 'React', seats: 1, closesAt: new Date(Date.now() + 45_000).toISOString(),
  }));
  const apply = openingPath + '/' + opening + '/requests';
  const requests = [];
  for (const member of [1, 2]) requests.push(await created(await send(apply, member, { introduction: 'Build UI' })));
  const decision = (request, member = 0) =>
    send('/teams/' + team + '/join-requests/' + request + '/decision', member, { decision: 'accepted' });
  assert.equal((await decision(requests[0], 1)).status, 404);
  const decisions = await Promise.all(requests.map((request) => decision(request)));
  assert.deepEqual(decisions.map((response) => response.status).sort(), [200, 409]);
  const winner = requests[decisions.findIndex((response) => response.ok)];
  assert.equal((await decision(winner)).status, 200);
  assert.equal(await db.collection('memberships').countDocuments({ teamId: team, active: true }), 2);
  assert.equal((await db.collection('openings').findOne({ _id: opening })).remaining, 0);
});
