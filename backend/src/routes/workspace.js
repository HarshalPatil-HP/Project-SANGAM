import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { sessionAccountFilter } from './auth.js';

const publicStatuses = ['published', 'closed', 'completed', 'postponed', 'cancelled'];
const fault = (status) => Object.assign(new Error('Workspace request failed'), { status });
function required(record, status = 404) {
  if (!record) throw fault(status);
  return record;
}
function id(value) {
  if (typeof value !== 'string' || !/^[\w-]{1,80}$/.test(value)) throw fault(400);
  return value;
}
function label(value, max, min = 1) {
  if (typeof value !== 'string' || value.length > max || value.trim().length < min) throw fault(400);
  return value.trim();
}
function positive(value, max) {
  if (!Number.isInteger(value) || value < 1 || value > max) throw fault(400);
  return value;
}
function secureUrl(value) {
  try {
    const url = new URL(label(value, 2048));
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    // Use the same validation response for invalid or unsupported URLs.
  }
  throw fault(400);
}
function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) throw fault(400);
  const date = new Date(value);
  if (!Number.isFinite(+date)) throw fault(400);
  const normalized = date.toISOString();
  if (value !== normalized && value !== normalized.replace('.000Z', 'Z')) throw fault(400);
  return normalized;
}

export function createWorkspaceRouter({ db, transaction, origin, ensureIndexes }) {
  const router = Router();
  const events = db.collection('events');
  const saves = db.collection('event_saves');
  const teams = db.collection('teams');
  const openings = db.collection('openings');
  const memberships = db.collection('memberships');
  const requests = db.collection('join_requests');
  const accounts = db.collection('accounts');
  const sessions = db.collection('sessions');
  const audit = db.collection('audit');
  const reports = db.collection('reports');

  function handle(work, { auth = true, write = false, status = 200 } = {}) {
    return async (req, res, next) => {
      try {
        if (write && req.get('origin') !== origin) throw fault(403);
        await ensureIndexes();
        const run = async (options = {}) => {
          const filter = auth ? await sessionAccountFilter(sessions, req, options) : null;
          const actor = auth ? required(await accounts.findOne(filter, {
            ...options, projection: { _id: 1, role: 1 },
          }), 401) : null;
          return work(req, actor, options);
        };
        const data = write ? await transaction(run) : await run();
        if (status === 204) res.status(204).end();
        else res.status(status).json({ success: true, data });
      } catch (error) {
        next(error.code === 11000 ? fault(409) : error);
      }
    };
  }
  const write = { write: true };
  const create = { write: true, status: 201 };
  const empty = { write: true, status: 204 };
  const anonymous = { auth: false };
  const record = (actor, action, target, options, reason) => audit.insertOne({
    actorId: actor._id, action, target, reason, at: new Date(),
  }, options);

  async function lockEvent(eventId, options) {
    return required(await events.findOneAndUpdate({
      id: eventId, status: 'published', regCloseIso: { $gt: new Date().toISOString() },
    }, { $inc: { recruitmentRevision: 1 } }, { ...options, returnDocument: 'after' }), 409);
  }
  async function lockTeam(teamId, options, leaderId) {
    const filter = { _id: teamId, archived: false };
    if (leaderId !== undefined) filter.leaderId = leaderId;
    return required(await teams.findOneAndUpdate(filter, { $inc: { revision: 1 } },
      { ...options, returnDocument: 'after' }), 404);
  }
  async function lockMembershipAccount(accountId, options) {
    required(await accounts.findOneAndUpdate({ _id: accountId, emailVerified: true,
      isSuspended: { $ne: true }, hiddenByDeletion: { $ne: true } },
    { $inc: { membershipRevision: 1 } }, options), 409);
  }

  router.get('/me/saved-events', handle((_req, actor) =>
    saves.find({ accountId: actor._id }, { projection: { _id: 0, eventId: 1 } }).limit(100).toArray()));
  router.put('/me/saved-events/:eventId', handle(async (req, actor, options) => {
    const eventId = id(req.params.eventId);
    required(await events.findOne({ id: eventId, status: { $in: publicStatuses } }, options));
    await saves.updateOne({ accountId: actor._id, eventId },
      { $setOnInsert: { savedAt: new Date() } }, { ...options, upsert: true });
  }, empty));
  router.delete('/me/saved-events/:eventId', handle((req, actor, options) =>
    saves.deleteOne({ accountId: actor._id, eventId: id(req.params.eventId) }, options), empty));

  const publicTeam = { _id: 1, eventId: 1, name: 1, description: 1, capacity: 1, occupied: 1 };
  router.get('/teams', handle(async (req) => {
    const filter = { archived: false };
    if (req.query.eventId !== undefined) filter.eventId = id(req.query.eventId);
    const rows = await teams.find(filter, { projection: publicTeam }).sort({ _id: 1 }).limit(50).toArray();
    const visible = await events.find({ id: { $in: rows.map((team) => team.eventId) },
      status: { $in: publicStatuses } }, { projection: { id: 1 } }).toArray();
    const eventIds = new Set(visible.map((event) => event.id));
    return rows.filter((team) => eventIds.has(team.eventId));
  }, anonymous));
  router.get('/teams/:teamId', handle(async (req) => {
    const team = required(await teams.findOne({ _id: id(req.params.teamId), archived: false }, { projection: publicTeam }));
    const event = required(await events.findOne({ id: team.eventId, status: { $in: publicStatuses } }));
    const available = event.status === 'published' && Date.parse(event.regCloseIso) > Date.now();
    const positions = available ? await openings.find({
      teamId: team._id, remaining: { $gt: 0 }, closesAt: { $gt: new Date() },
    }, { projection: { _id: 1, title: 1, skill: 1, remaining: 1, closesAt: 1 } }).limit(50).toArray() : [];
    return { ...team, openings: positions };
  }, anonymous));
  router.post('/teams', handle(async (req, actor, options) => {
    const eventId = id(req.body?.eventId);
    const name = label(req.body?.name, 80);
    const description = label(req.body?.description, 1000);
    const capacity = positive(req.body?.capacity, 100);
    const event = await lockEvent(eventId, options);
    await lockMembershipAccount(actor._id, options);
    if (!(capacity >= event.minTeamSize && capacity <= event.maxTeamSize)) throw fault(400);
    const team = { _id: randomUUID(), name, description, eventId, capacity, occupied: 1,
      leaderId: actor._id, archived: false };
    await memberships.insertOne({ eventId, teamId: team._id, accountId: actor._id, active: true }, options);
    await teams.insertOne(team, options);
    await record(actor, 'team.created', team._id, options);
    return { id: team._id };
  }, create));
  router.post('/teams/:teamId/openings', handle(async (req, actor, options) => {
    const title = label(req.body?.title, 80);
    const skill = label(req.body?.skill, 80);
    const seats = positive(req.body?.seats, 100);
    const closesAt = new Date(isoDate(req.body?.closesAt));
    if (!(+closesAt > Date.now())) throw fault(400);
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    const event = await lockEvent(team.eventId, options);
    if (+closesAt > Date.parse(event.regCloseIso)) throw fault(400);
    const allocated = await openings.find({ teamId: team._id, closesAt: { $gt: new Date() },
      remaining: { $gt: 0 } }, options).toArray();
    if (team.occupied + seats + allocated.reduce((sum, item) => sum + item.remaining, 0) > team.capacity) throw fault(409);
    const opening = { _id: randomUUID(), teamId: team._id, title, skill, closesAt, remaining: seats };
    await openings.insertOne(opening, options);
    await record(actor, 'opening.created', opening._id, options);
    return { id: opening._id };
  }, create));
  router.post('/teams/:teamId/openings/:openingId/requests', handle(async (req, actor, options) => {
    const introduction = label(req.body?.introduction, 1000);
    const team = await lockTeam(id(req.params.teamId), options);
    await lockEvent(team.eventId, options);
    const opening = required(await openings.findOne({ _id: id(req.params.openingId), teamId: team._id,
      remaining: { $gt: 0 }, closesAt: { $gt: new Date() } }, options), 409);
    if (await memberships.findOne({ eventId: team.eventId, accountId: actor._id, active: true }, options)) throw fault(409);
    const request = { _id: randomUUID(), openingId: opening._id, teamId: team._id, eventId: team.eventId,
      applicantId: actor._id, introduction, status: 'pending', createdAt: new Date() };
    await requests.insertOne(request, options);
    await record(actor, 'request.submitted', request._id, options);
    return { id: request._id };
  }, create));
  router.get('/me/join-requests', handle((_req, actor) =>
    requests.find({ applicantId: actor._id }).sort({ createdAt: -1 }).limit(100).toArray()));
  router.get('/teams/:teamId/join-requests', handle(async (req, actor) => {
    const teamId = id(req.params.teamId);
    required(await teams.findOne({ _id: teamId, leaderId: actor._id, archived: false }));
    return requests.find({ teamId }).sort({ createdAt: -1 }).limit(100).toArray();
  }));
  router.post('/join-requests/:requestId/withdraw', handle(async (req, actor, options) => {
    const request = required(await requests.findOneAndUpdate({
      _id: id(req.params.requestId), applicantId: actor._id, status: 'pending',
    }, { $set: { status: 'withdrawn', decidedAt: new Date() } }, options), 409);
    await record(actor, 'request.withdrawn', request._id, options);
  }, empty));
  router.post('/teams/:teamId/join-requests/:requestId/decision', handle(async (req, actor, options) => {
    const decision = req.body?.decision;
    if (decision !== 'accepted' && decision !== 'declined') throw fault(400);
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    const request = required(await requests.findOne({ _id: id(req.params.requestId), teamId: team._id }, options));
    if (request.status === decision) return { status: decision };
    if (request.status !== 'pending') throw fault(409);
    if (decision === 'accepted') {
      await lockEvent(team.eventId, options);
      if (team.occupied >= team.capacity) throw fault(409);
      await lockMembershipAccount(request.applicantId, options);
      const opening = required(await openings.findOneAndUpdate({ _id: request.openingId, teamId: team._id,
        remaining: { $gt: 0 }, closesAt: { $gt: new Date() } }, { $inc: { remaining: -1 } },
      { ...options, returnDocument: 'after' }), 409);
      await memberships.insertOne({ eventId: team.eventId, teamId: team._id, accountId: request.applicantId, active: true }, options);
      await teams.updateOne({ _id: team._id }, { $inc: { occupied: 1 } }, options);
      const closed = [{ eventId: team.eventId, applicantId: request.applicantId }];
      if (!opening.remaining) closed.push({ openingId: opening._id });
      if (team.occupied + 1 === team.capacity) closed.push({ teamId: team._id });
      await requests.updateMany({ _id: { $ne: request._id }, status: 'pending', $or: closed },
        { $set: { status: 'closed', decidedAt: new Date() } }, options);
    }
    await requests.updateOne({ _id: request._id }, { $set: { status: decision, decidedAt: new Date() } }, options);
    await record(actor, 'request.' + decision, request._id, options);
    return { status: decision };
  }, write));

  router.get('/me/teams', handle(async (_req, actor) => {
    const active = await memberships.find({ accountId: actor._id, active: true }).limit(100).toArray();
    return teams.find({ _id: { $in: active.map((member) => member.teamId) }, archived: false },
      { projection: { ...publicTeam, coordinationUrl: 1, leaderId: 1 } }).toArray();
  }));
  router.patch('/teams/:teamId/coordination', handle(async (req, actor, options) => {
    const coordinationUrl = secureUrl(req.body?.url);
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    await teams.updateOne({ _id: team._id }, { $set: { coordinationUrl } }, options);
    await record(actor, 'team.coordination_changed', team._id, options);
  }, empty));
  router.post('/teams/:teamId/leave', handle(async (req, actor, options) => {
    const team = await lockTeam(id(req.params.teamId), options);
    if (String(team.leaderId) === String(actor._id)) throw fault(409);
    const result = await memberships.updateOne({ teamId: team._id, accountId: actor._id, active: true },
      { $set: { active: false, endedAt: new Date() } }, options);
    if (!result.modifiedCount) throw fault(404);
    await teams.updateOne({ _id: team._id }, { $inc: { occupied: -1 } }, options);
    await record(actor, 'team.member_left', team._id, options);
  }, empty));
  router.post('/teams/:teamId/archive', handle(async (req, actor, options) => {
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    await teams.updateOne({ _id: team._id }, { $set: { archived: true } }, options);
    await memberships.updateMany({ teamId: team._id, active: true },
      { $set: { active: false, endedAt: new Date() } }, options);
    await requests.updateMany({ teamId: team._id, status: 'pending' },
      { $set: { status: 'closed', decidedAt: new Date() } }, options);
    await record(actor, 'team.archived', team._id, options);
  }, empty));
  router.post('/teams/:teamId/transfer', handle(async (req, actor, options) => {
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    const target = label(req.body?.accountId, 80);
    const roster = await memberships.find({ teamId: team._id, active: true }, options).toArray();
    const member = required(roster.find((row) => String(row.accountId) === target));
    await lockMembershipAccount(member.accountId, options);
    await teams.updateOne({ _id: team._id }, { $set: { leaderId: member.accountId } }, options);
    await record(actor, 'team.leadership_transferred', team._id, options);
  }, empty));
  router.get('/teams/:teamId/roster', handle(async (req, actor) => {
    const teamId = id(req.params.teamId);
    required(await memberships.findOne({ teamId, accountId: actor._id, active: true }));
    const roster = await memberships.find({ teamId, active: true }).limit(100).toArray();
    return accounts.find({ _id: { $in: roster.map((member) => member.accountId) }, hiddenByDeletion: { $ne: true } },
      { projection: { name: 1, skills: 1 } }).toArray();
  }));
  router.delete('/me/account', handle(async (req, actor, options) => {
    if (req.body?.confirm !== true) throw fault(400);
    await lockMembershipAccount(actor._id, options);
    if (await teams.findOne({ leaderId: actor._id, archived: false }, options)) throw fault(409);
    const memberTeams = await memberships.find({ accountId: actor._id, active: true }, options).toArray();
    for (const member of memberTeams) {
      await teams.updateOne({ _id: member.teamId, archived: false }, { $inc: { occupied: -1, revision: 1 } }, options);
    }
    await memberships.updateMany({ accountId: actor._id, active: true },
      { $set: { active: false, endedAt: new Date() } }, options);
    await requests.updateMany({ applicantId: actor._id, status: 'pending' },
      { $set: { status: 'closed', decidedAt: new Date() } }, options);
    await saves.deleteMany({ accountId: actor._id }, options);
    await sessions.deleteMany({ accountId: actor._id }, options);
    await accounts.updateOne({ _id: actor._id }, { $set: {
      hiddenByDeletion: true, deletionRequestedAt: new Date(),
    }, $unset: { reset: '', verification: '' } }, options);
    await record(actor, 'account.deletion_requested', String(actor._id), options);
  }, empty));

  router.post('/ops/events', handle(async (req, actor, options) => {
    if (actor.role !== 'operator') throw fault(403);
    const body = req.body ?? {};
    const eventId = randomUUID();
    const regOpenIso = isoDate(body.regOpenIso);
    const regCloseIso = isoDate(body.regCloseIso);
    const eventStartIso = isoDate(body.eventStartIso);
    const eventEndIso = isoDate(body.eventEndIso);
    if (!(regOpenIso < regCloseIso && regCloseIso <= eventStartIso && eventStartIso < eventEndIso)) throw fault(400);
    const minTeamSize = positive(body.minTeamSize, 100);
    const maxTeamSize = positive(body.maxTeamSize, 100);
    if (minTeamSize > maxTeamSize || !['In-person', 'Hybrid', 'Online'].includes(body.mode)) throw fault(400);
    const timeZone = label(body.timeZone, 80);
    try { new Intl.DateTimeFormat('en', { timeZone }); } catch { throw fault(400); }
    await events.insertOne({ id: eventId, code: eventId, title: label(body.title, 120),
      organizer: label(body.organizer, 120), description: label(body.description, 4000),
      sourceLabel: 'Curated', sourceUrl: secureUrl(body.sourceUrl),
      registrationUrl: secureUrl(body.registrationUrl), registrationSiteName: label(body.registrationSiteName, 120),
      registrationMode: 'external', status: 'published', mode: body.mode,
      city: label(body.city ?? '', 120, body.mode === 'Online' ? 0 : 1),
      eligibility: label(body.eligibility, 500), minTeamSize, maxTeamSize,
      regOpenIso, regCloseIso, eventStartIso, eventEndIso, timeZone,
      themes: [], techTags: [], schedule: [], rules: [], announcements: [],
    }, options);
    await record(actor, 'event.published', eventId, options, label(body.reason, 500));
    return { id: eventId };
  }, create));

  router.post('/events/:eventId/reports', handle(async (req, actor, options) => {
    const eventId = id(req.params.eventId);
    const reason = label(req.body?.reason, 500);
    required(await events.findOne({ id: eventId, status: { $in: publicStatuses } }, options));
    const reportId = randomUUID();
    await reports.insertOne({ _id: reportId, eventId, reporterId: actor._id, reason, status: 'open', createdAt: new Date() }, options);
    return { id: reportId };
  }, create));
  router.get('/ops/reports', handle((_req, actor) => {
    if (actor.role !== 'operator') throw fault(403);
    return reports.find({ status: 'open' }).sort({ createdAt: 1 }).limit(100).toArray();
  }));
  router.patch('/ops/events/:eventId', handle(async (req, actor, options) => {
    if (actor.role !== 'operator') throw fault(403);
    const eventId = id(req.params.eventId);
    const reason = label(req.body?.reason, 500);
    const changes = {};
    if (req.body.title !== undefined) changes.title = label(req.body.title, 120);
    if (req.body.description !== undefined) changes.description = label(req.body.description, 4000);
    if (req.body.registrationUrl !== undefined) changes.registrationUrl = secureUrl(req.body.registrationUrl);
    if (req.body.status !== undefined) {
      if (!['published', 'closed', 'postponed', 'cancelled', 'hidden'].includes(req.body.status)) throw fault(400);
      changes.status = req.body.status;
    }
    if (!Object.keys(changes).length) throw fault(400);
    const result = await events.updateOne({ id: eventId }, { $set: changes }, options);
    if (!result.matchedCount) throw fault(404);
    if (changes.status && changes.status !== 'published') {
      await requests.updateMany({ eventId, status: 'pending' },
        { $set: { status: 'closed', decidedAt: new Date() } }, options);
    }
    await record(actor, 'event.corrected', eventId, options, reason);
  }, empty));
  router.post('/ops/reports/:reportId/resolve', handle(async (req, actor, options) => {
    if (actor.role !== 'operator') throw fault(403);
    const action = req.body?.action;
    if (action !== 'dismiss' && action !== 'hide') throw fault(400);
    const reason = label(req.body?.reason, 500);
    const report = required(await reports.findOneAndUpdate({ _id: id(req.params.reportId), status: 'open' },
      { $set: { status: action === 'hide' ? 'hidden' : 'dismissed', resolvedAt: new Date() } }, options), 409);
    if (action === 'hide') {
      await events.updateOne({ id: report.eventId }, { $set: { status: 'hidden' } }, options);
      await requests.updateMany({ eventId: report.eventId, status: 'pending' },
        { $set: { status: 'closed', decidedAt: new Date() } }, options);
    }
    await record(actor, 'report.' + action, report._id, options, reason);
  }, empty));
  return router;
}
