import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID, createHash } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../../src/app.js';
import { createDatabase } from '../../src/config/database.js';
import { createWorkspaceRouter } from '../../src/routes/workspace.js';
import { eraseDueAccounts, sendDeadlineReminders } from '../../src/jobs/maintenance.js';
import { buildUiState } from '../../src/services/ui-state.js';

test('MongoDB enforces last-seat capacity and organizer ownership', {
  skip: !process.env.MONGODB_TEST_URI,
}, async (t) => {
  const database = createDatabase(process.env.MONGODB_TEST_URI, 'hackadda_test_' + randomUUID().replaceAll('-', ''));
  t.after(async () => {
    try { await database.db.dropDatabase(); } finally { await database.close(); }
  });
  await database.check();
  const { db } = database;
  await db.collection('registration_consents').createIndex({ teamId: 1, accountId: 1 }, { unique: true });
  await db.collection('event_registrations').createIndex({ eventId: 1, accountId: 1 }, { unique: true });
  await db.collection('memberships').createIndex({ eventId: 1, accountId: 1 },
    { unique: true, partialFilterExpression: { active: true } });
  const leader = 'leader';
  const members = [leader, 'one', 'two', 'operator'];
  await db.collection('accounts').insertMany(members.map((_id) => ({
    _id, emailVerified: true, ...( _id === 'operator' ? { role: 'operator' } : {}),
  })));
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
  assert.equal(await db.collection('notifications').countDocuments({ kind: 'join_request_accepted' }), 1);
  await buildUiState(db, { _id: leader });
  const snapshotResponse = await fetch(url + '/ui/state', {
    headers: { cookie: 'hackadda_session=' + tokens[0] },
  });
  assert.equal(snapshotResponse.status, 200);
  const snapshot = (await snapshotResponse.json()).data;
  assert.equal(snapshot.currentUserId, leader);
  assert.equal(snapshot.teams.find((row) => row.id === team).members.length, 2);
  assert.ok(snapshot.members.every((member) => member.password === ''));
  const publicState = (await (await fetch(url + '/ui/state')).json()).data;
  assert.equal(publicState.currentUserId, null);
  assert.equal(publicState.requests.length, 0);
  assert.equal((await send('/organizers/applications', 0, {
    organization: 'College Club', evidenceUrl: 'https://college.example/club',
  })).status, 201);
  const now = Date.now();
  const date = (offset) => new Date(now + offset).toISOString();
  const hostedEvent = {
    title: 'College Sprint', description: 'Build a prototype', eligibility: 'Students', mode: 'Online',
    timeZone: 'Asia/Kolkata', sourceUrl: 'https://college.example/event', registrationMode: 'native',
    minTeamSize: 1, maxTeamSize: 4, regOpenIso: date(-60000), regCloseIso: date(60000),
    eventStartIso: date(120000), eventEndIso: date(180000),
  };
  assert.equal((await send('/host/events', 0, hostedEvent)).status, 403);
  assert.equal((await send('/ops/organizers/leader/decision', 1, { decision: 'approved', reason: 'Verified' })).status, 403);
  assert.equal((await send('/ops/organizers/leader/decision', 3, { decision: 'rejected', reason: '   ' })).status, 400);
  assert.equal((await send('/ops/organizers/leader/decision', 3, { decision: 'approved' })).status, 204);
  assert.equal((await send('/ops/organizers/leader/decision', 3, { decision: 'approved' })).status, 204);
  assert.equal((await send('/ops/organizers/leader/decision', 3, { decision: 'rejected', reason: 'Already approved' })).status, 409);
  const eventId = await created(await send('/host/events', 0, hostedEvent));
  const entryId = await created(await send('/events/' + eventId + '/registrations', 1, { confirm: true }));
  assert.equal((await db.collection('event_registrations').findOne({ _id: entryId })).accountId, 'one');
  const registeredTeam = await created(await send('/teams', 0, {
    eventId, name: 'Native team', description: 'Build a prototype', capacity: 2,
  }));
  const teamPath = '/teams/' + registeredTeam;
  const nativeOpening = await created(await send(teamPath + '/openings', 0, {
    title: 'Developer', skill: 'React', seats: 1, closesAt: date(45000),
  }));
  const application = await created(await send(teamPath + '/openings/' + nativeOpening + '/requests', 2, { introduction: 'Build UI' }));
  assert.equal((await send(teamPath + '/join-requests/' + application + '/decision', 0, { decision: 'accepted' })).status, 200);
  const consent = (member) => fetch(url + teamPath + '/registration-consent', {
    method: 'PUT', headers: { origin, 'content-type': 'application/json',
      cookie: 'hackadda_session=' + tokens[member] }, body: JSON.stringify({ confirm: true }),
  });
  assert.equal((await consent(0)).status, 204);
  assert.equal((await send(teamPath + '/registration', 0, {})).status, 409);
  assert.equal((await consent(2)).status, 204);
  const batchId = await created(await send(teamPath + '/registration', 0, {}));
  assert.equal(await db.collection('event_registrations').countDocuments({ batchId }), 2);
  const opportunityId = await created(await send('/community/opportunities', 0, {
    title: 'College opportunity', sourceUrl: 'https://college.example/info', description: 'Student competition',
  }));
  const commentsPath = '/community/opportunities/' + opportunityId + '/comments';
  const interact = (path, member, method = 'GET', body) => fetch(url + path, {
    method, headers: { origin, 'content-type': 'application/json', cookie: 'hackadda_session=' + tokens[member] },
    body: body ? JSON.stringify(body) : undefined,
  });
  for (let retry = 0; retry < 2; retry++) {
    assert.equal((await interact('/community/opportunities/' + opportunityId + '/bookmark', 1, 'PUT')).status, 204);
  }
  assert.equal((await (await interact('/me/community-marks', 1)).json()).data.length, 1);
  assert.deepEqual((await (await interact('/host/events/' + eventId + '/analytics', 0)).json()).data,
    { participants: 3, entries: 2, teams: 1 });
  assert.equal((await interact('/host/events/' + eventId + '/analytics', 2)).status, 403);
  assert.equal((await interact('/me/preferences', 1, 'PATCH', { reminders: true })).status, 204);
  assert.equal((await interact('/me/saved-events/' + eventId, 1, 'PUT')).status, 204);
  await sendDeadlineReminders(database);
  await sendDeadlineReminders(database);
  assert.equal(await db.collection('notifications').countDocuments({ accountId: 'one', kind: 'registration_deadline' }), 1);
  await db.collection('accounts').insertOne({ _id: 'expired-deletion', email: 'old@example.test',
    hiddenByDeletion: true, deletionRequestedAt: new Date(0) });
  await eraseDueAccounts(database, 30);
  assert.equal(await db.collection('accounts').findOne({ _id: 'expired-deletion' }), null);
  assert.ok(await db.collection('accounts').findOne({ _id: leader }));
  await created(await send(commentsPath, 2, { text: 'Is this online?' }));
  assert.equal((await (await fetch(url + commentsPath)).json()).data[0].text, 'Is this online?');
  assert.equal((await send('/ops/organizers/leader/decision', 3, { decision: 'revoked' })).status, 204);
  assert.equal((await send('/host/events', 0, hostedEvent)).status, 403);
  assert.equal((await interact('/community/opportunities?page=0', 1)).status, 400);
  const suspensionPath = '/ops/accounts/two/suspension';
  assert.equal((await interact(suspensionPath, 1, 'PATCH', { suspended: true, reason: 'Test' })).status, 403);
  assert.equal((await interact(suspensionPath, 3, 'PATCH', { suspended: true, reason: 'Test' })).status, 204);
  assert.equal((await interact('/me/join-requests', 2)).status, 401);
  const before = (await db.collection('teams').findOne({ _id: registeredTeam })).occupied;
  assert.equal((await interact('/teams/' + registeredTeam + '/members/two', 0, 'DELETE', { reason: 'Roster update' })).status, 204);
  assert.equal((await db.collection('teams').findOne({ _id: registeredTeam })).occupied, before - 1);
});
