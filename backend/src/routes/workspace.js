import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { addEngagementRoutes } from './engagement.js';
import { listPagination } from '../middlewares/list-pagination.js';
import { buildUiState } from '../services/ui-state.js';
import { sessionAccountFilter } from '../services/identity.js';
import { createWorkspaceController } from '../controllers/workspace.js';

const publicStatuses = ['published', 'closed', 'completed', 'postponed', 'cancelled'];
import { fault, required, id, label, positive, secureUrl, isoDate } from '../validators/workspace.js';

export function createWorkspaceRouter({ db, transaction, origin, ensureIndexes }) {
  const router = Router();
  router.use(listPagination);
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
  const organizers = db.collection('organizers');
  const notifications = db.collection('notifications');
  const registrations = db.collection('event_registrations');
  const opportunities = db.collection('opportunities');
  const comments = db.collection('opportunity_comments');
  const consents = db.collection('registration_consents');
  router.get('/ui/state', async (req, res, next) => {
    try {
      await ensureIndexes();
      let actor = null;
      try {
        const filter = await sessionAccountFilter(sessions, req);
        actor = await accounts.findOne(filter, { projection: { _id: 1, role: 1 } });
      } catch (error) { if (error.status !== 401) throw error; }
      res.json({ success: true, data: await buildUiState(db, actor) });
    } catch (error) { next(error); }
  });

  const handle = createWorkspaceController({ accounts, sessions, transaction, origin, ensureIndexes });
  const write = { write: true };
  const create = { write: true, status: 201 };
  const empty = { write: true, status: 204 };
  const anonymous = { auth: false };
  const record = (actor, action, target, options, reason) => audit.insertOne({
    actorId: actor._id, action, target, reason, at: new Date(),
  }, options);
  const notify = (accountId, kind, entityId, options) => notifications.insertOne({
    accountId, kind, entityId, createdAt: new Date(), read: false,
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
    saves.aggregate([{ $match: { accountId: actor._id } }, { $sort: { savedAt: -1 } },
      { $lookup: { from: 'events', localField: 'eventId', foreignField: 'id', as: 'event' } },
      { $unwind: '$event' }, { $match: { 'event.status': { $in: publicStatuses } } }, { $limit: 100 },
      { $project: { _id: 0, eventId: 1, title: '$event.title', status: '$event.status' } },
    ]).toArray()));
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
      teamId: team._id, paused: { $ne: true }, remaining: { $gt: 0 }, closesAt: { $gt: new Date() },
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
  router.patch('/teams/:teamId/openings/:openingId', handle(async (req, actor, options) => {
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    const event = await lockEvent(team.eventId, options);
    const openingId = id(req.params.openingId);
    const current = required(await openings.findOne({ _id: openingId, teamId: team._id }, options));
    const body = req.body ?? {};
    const remaining = body.close === true ? 0 : body.seats === undefined ? current.remaining : positive(body.seats, 100);
    const closesAt = body.closesAt === undefined ? current.closesAt : new Date(isoDate(body.closesAt));
    if (remaining && !(+closesAt > Date.now() && +closesAt <= Date.parse(event.regCloseIso))) throw fault(400);
    const allocated = await openings.find({ _id: { $ne: openingId }, teamId: team._id,
      closesAt: { $gt: new Date() }, remaining: { $gt: 0 } }, options).toArray();
    if (team.occupied + remaining + allocated.reduce((sum, row) => sum + row.remaining, 0) > team.capacity) throw fault(409);
    const title = body.title === undefined ? current.title : label(body.title, 80);
    const skill = body.skill === undefined ? current.skill : label(body.skill, 80);
    if (body.paused !== undefined && typeof body.paused !== 'boolean') throw fault(400);
    await openings.updateOne({ _id: openingId }, { $set: { title, skill, closesAt, remaining,
      ...(body.paused !== undefined ? { paused: body.paused } : {}) } }, options);
    if (!remaining) await requests.updateMany({ openingId, status: 'pending' },
      { $set: { status: 'closed', decidedAt: new Date() } }, options);
    await record(actor, 'opening.edited', openingId, options);
  }, empty));
  router.post('/teams/:teamId/openings/:openingId/requests', handle(async (req, actor, options) => {
    const introduction = label(req.body?.introduction, 1000);
    const team = await lockTeam(id(req.params.teamId), options);
    await lockEvent(team.eventId, options);
    const opening = required(await openings.findOne({ _id: id(req.params.openingId), teamId: team._id, paused: { $ne: true },
      remaining: { $gt: 0 }, closesAt: { $gt: new Date() } }, options), 409);
    if (await memberships.findOne({ eventId: team.eventId, accountId: actor._id, active: true }, options)) throw fault(409);
    const request = { _id: randomUUID(), openingId: opening._id, teamId: team._id, eventId: team.eventId,
      applicantId: actor._id, introduction, status: 'pending', createdAt: new Date() };
    await requests.insertOne(request, options);
    await notify(team.leaderId, 'join_request_received', request._id, options);
    await record(actor, 'request.submitted', request._id, options);
    return { id: request._id };
  }, create));
  router.get('/me/join-requests', handle((req, actor) =>
    requests.find({ applicantId: actor._id }).sort({ createdAt: -1, _id: 1 }).skip(req.listSkip).limit(req.listLimit).toArray()));
  router.get('/teams/:teamId/join-requests', handle(async (req, actor) => {
    const teamId = id(req.params.teamId);
    required(await teams.findOne({ _id: teamId, leaderId: actor._id, archived: false }));
    return requests.find({ teamId }).sort({ createdAt: -1, _id: 1 }).skip(req.listSkip).limit(req.listLimit).toArray();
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
      const opening = required(await openings.findOneAndUpdate({ _id: request.openingId, teamId: team._id, paused: { $ne: true },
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
    await notify(request.applicantId, 'join_request_' + decision, request._id, options);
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
  router.post('/teams/:teamId/recruitment/reopen', handle(async (req, actor, options) => {
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    await lockEvent(team.eventId, options);
    if (team.occupied >= team.capacity) throw fault(409);
    await openings.updateMany({ teamId: team._id, remaining: { $gt: 0 }, closesAt: { $gt: new Date() } },
      { $set: { paused: false } }, options);
    await record(actor, 'team.recruitment_reopened', team._id, options);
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
  router.delete('/teams/:teamId/members/:accountId', handle(async (req, actor, options) => {
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    const target = id(req.params.accountId);
    if (String(team.leaderId) === target) throw fault(409);
    const reason = label(req.body?.reason, 500);
    const ids = ObjectId.isValid(target) ? [target, new ObjectId(target)] : [target];
    const member = required(await memberships.findOneAndUpdate({ teamId: team._id,
      accountId: { $in: ids }, active: true }, { $set: { active: false, endedAt: new Date() } }, options));
    await teams.updateOne({ _id: team._id }, { $inc: { occupied: -1 } }, options);
    await consents.deleteMany({ teamId: team._id }, options);
    await notify(member.accountId, 'team_member_removed', team._id, options);
    await record(actor, 'team.member_removed', target, options, reason);
  }, empty));
  router.patch('/ops/accounts/:accountId/suspension', handle(async (req, actor, options) => {
    if (actor.role !== 'operator') throw fault(403);
    const target = id(req.params.accountId);
    if (String(actor._id) === target) throw fault(403);
    if (typeof req.body?.suspended !== 'boolean') throw fault(400);
    const reason = label(req.body?.reason, 500);
    const ids = ObjectId.isValid(target) ? [target, new ObjectId(target)] : [target];
    const account = required(await accounts.findOneAndUpdate({ _id: { $in: ids }, hiddenByDeletion: { $ne: true } },
      { $set: { isSuspended: req.body.suspended, sessionsRevokedAt: new Date() } }, options));
    await sessions.deleteMany({ accountId: account._id }, options);
    if (req.body.suspended) await requests.updateMany({ applicantId: account._id, status: 'pending' },
      { $set: { status: 'closed', decidedAt: new Date() } }, options);
    await record(actor, req.body.suspended ? 'account.suspended' : 'account.restored', target, options, reason);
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

  async function publishEvent(body, actor, options, grant) {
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
    const native = grant && body.registrationMode === 'native';
    await events.insertOne({ id: eventId, code: eventId, title: label(body.title, 120),
      organizer: grant?.organization ?? label(body.organizer, 120), description: label(body.description, 4000),
      sourceLabel: grant ? 'Official' : 'Curated', sourceUrl: secureUrl(body.sourceUrl),
      registrationUrl: native ? '' : secureUrl(body.registrationUrl),
      registrationSiteName: native ? 'HackAdda' : label(body.registrationSiteName, 120),
      registrationMode: native ? 'native' : 'external', nativeIntakeOpen: Boolean(native),
      ...(grant ? { organizerId: grant._id } : {}), status: 'published', mode: body.mode,
      city: label(body.city ?? '', 120, body.mode === 'Online' ? 0 : 1),
      eligibility: label(body.eligibility, 500), minTeamSize, maxTeamSize,
      regOpenIso, regCloseIso, eventStartIso, eventEndIso, timeZone,
      themes: [], techTags: [], schedule: [], rules: [], announcements: [],
    }, options);
    await record(actor, 'event.published', eventId, options, grant ? undefined : label(body.reason, 500));
    return { id: eventId };
  }
  router.post('/ops/events', handle(async (req, actor, options) => {
    if (actor.role !== 'operator') throw fault(403);
    return publishEvent(req.body ?? {}, actor, options);
  }, create));
  router.post('/organizers/applications', handle(async (req, actor, options) => {
    const organization = label(req.body?.organization, 120);
    const evidenceUrl = secureUrl(req.body?.evidenceUrl);
    await organizers.insertOne({ _id: actor._id, organization, evidenceUrl, status: 'pending',
      submittedAt: new Date() }, options);
    return { status: 'pending' };
  }, create));
  router.get('/organizers/me', handle(async (_req, actor) => {
    const application = await organizers.findOne({ _id: actor._id }, { projection: { organization: 1, status: 1 } });
    return application ?? { status: 'not_applied' };
  }));
  router.get('/ops/organizers', handle((_req, actor) => {
    if (actor.role !== 'operator') throw fault(403);
    return organizers.find({ status: 'pending' }).limit(100).toArray();
  }));
  router.post('/ops/organizers/:applicationId/decision', handle(async (req, actor, options) => {
    if (actor.role !== 'operator') throw fault(403);
    const target = id(req.params.applicationId);
    if (target === String(actor._id)) throw fault(403);
    const decision = req.body?.decision;
    if (!['approved', 'rejected', 'revoked'].includes(decision)) throw fault(400);
    const reason = label(req.body?.reason ?? '', 500, decision === 'rejected' ? 1 : 0);
    const ids = ObjectId.isValid(target) ? [target, new ObjectId(target)] : [target];
    const grant = required(await organizers.findOne({ _id: { $in: ids } }, options));
    if (grant.status === decision) return;
    if (grant.status !== (decision === 'revoked' ? 'approved' : 'pending')) throw fault(409);
    await organizers.updateOne({ _id: grant._id }, { $set: { status: decision, decidedAt: new Date() } }, options);
    await record(actor, 'organizer.' + decision, target, options, reason);
    await notify(grant._id, 'organizer_' + decision, target, options);
  }, empty));
  async function hostGrant(actor, options, mutate = false) {
    const filter = { _id: actor._id, status: 'approved' };
    return required(mutate
      ? await organizers.findOneAndUpdate(filter, { $inc: { revision: 1 } }, options)
      : await organizers.findOne(filter, options), 403);
  }
  router.post('/host/events', handle(async (req, actor, options) =>
    publishEvent(req.body ?? {}, actor, options, await hostGrant(actor, options, true)), create));
  router.post('/host/events/ui', handle(async (req, actor, options) => {
    const grant = await hostGrant(actor, options, true);
    const body = req.body ?? {};
    const start = isoDate(body.eventStartIso);
    const close = isoDate(body.regCloseIso);
    const end = isoDate(body.eventEndIso);
    const normalized = { ...body, eventStartIso: start, eventEndIso: end, regCloseIso: close,
      regOpenIso: new Date(Math.min(Date.now(), Date.parse(close) - 60000)).toISOString(),
      timeZone: 'Asia/Kolkata', eligibility: 'Students and developers', registrationSiteName: 'Organizer website' };
    if (body.id) {
      const eventId = id(body.id);
      if (!(close <= start && start < end)) throw fault(400);
      if (!['Online', 'Hybrid', 'In-person'].includes(body.mode) || !['native', 'external'].includes(body.registrationMode)) throw fault(400);
      const minTeamSize = positive(body.minTeamSize, 100);
      const maxTeamSize = positive(body.maxTeamSize, 100);
      if (minTeamSize > maxTeamSize) throw fault(400);
      if (await teams.findOne({ eventId, archived: false, capacity: { $gt: maxTeamSize } }, options)) throw fault(409);
      const existing = required(await events.findOne({ id: eventId, organizerId: grant._id }, options));
      if (existing.registrationMode !== body.registrationMode && await registrations.findOne({ eventId }, options)) throw fault(409);
      const changes = { title: label(body.title, 120), description: label(body.description, 4000),
        regCloseIso: close, eventStartIso: start, eventEndIso: end, mode: body.mode,
        city: label(body.city || '', 120, body.mode === 'Online' ? 0 : 1), minTeamSize, maxTeamSize,
        sourceUrl: secureUrl(body.sourceUrl), registrationMode: body.registrationMode,
        registrationUrl: body.registrationMode === 'external' ? secureUrl(body.registrationUrl) : '',
        nativeIntakeOpen: body.registrationMode === 'native' && Boolean(body.publishNow),
        status: body.publishNow ? 'published' : 'draft' };
      const result = await events.updateOne({ id: eventId, organizerId: grant._id }, { $set: changes }, options);
      if (!result.matchedCount) throw fault(404);
      await record(actor, 'event.edited', eventId, options);
      return { id: eventId };
    }
    const result = await publishEvent(normalized, actor, options, grant);
    if (!body.publishNow) await events.updateOne({ id: result.id }, { $set: { status: 'draft' } }, options);
    return result;
  }, create));
  router.patch('/host/events/:eventId/registrations/:registrationId', handle(async (req, actor, options) => {
    const grant = await hostGrant(actor, options, true);
    const eventId = id(req.params.eventId);
    required(await events.findOne({ id: eventId, organizerId: grant._id }, options));
    const status = req.body?.status;
    if (!['confirmed', 'declined'].includes(status)) throw fault(400);
    const reason = label(req.body?.reason, 500);
    const entry = required(await registrations.findOne({ _id: id(req.params.registrationId), eventId }, options));
    const filter = entry.batchId ? { eventId, batchId: entry.batchId } : { _id: entry._id };
    await registrations.updateMany(filter, { $set: { status, decisionReason: reason } }, options);
    await record(actor, 'registration.' + status, entry._id, options, reason);
  }, empty));
  router.get('/host/events', handle(async (_req, actor, options) => {
    const grant = await hostGrant(actor, options);
    return events.find({ organizerId: grant._id }, { projection: { recruitmentRevision: 0 } }).limit(100).toArray();
  }));
  router.patch('/host/events/:eventId', handle(async (req, actor, options) => {
    const grant = await hostGrant(actor, options, true);
    const eventId = id(req.params.eventId);
    const title = label(req.body?.title, 120);
    const body = label(req.body?.body, 2000);
    const kind = req.body?.kind ?? 'update';
    if (!['update', 'cancelled', 'postponed'].includes(kind)) throw fault(400);
    const announcement = { id: randomUUID(), title, body, kind, publishedAtIst: new Date().toISOString() };
    const changes = { $push: { announcements: { $each: [announcement], $slice: -50 } } };
    if (kind !== 'update') changes.$set = { status: kind, nativeIntakeOpen: false, datesPending: kind === 'postponed' };
    const result = await events.updateOne({ id: eventId, organizerId: grant._id,
      status: { $in: ['published', 'postponed'] } }, changes, options);
    if (!result.matchedCount) throw fault(404);
    if (kind !== 'update') await requests.updateMany({ eventId, status: 'pending' },
      { $set: { status: 'closed', decidedAt: new Date() } }, options);
    const recipients = new Map();
    for (const save of await saves.find({ eventId }, options).toArray()) recipients.set(String(save.accountId), save.accountId);
    for (const entry of await registrations.find({ eventId, status: 'registered' }, options).toArray()) {
      recipients.set(String(entry.accountId), entry.accountId);
    }
    for (const accountId of recipients.values()) await notify(accountId, 'event_' + kind, eventId, options);
    await record(actor, 'event.' + kind, eventId, options);
  }, empty));
  router.post('/events/:eventId/registrations', handle(async (req, actor, options) => {
    const eventId = id(req.params.eventId);
    if (req.body?.confirm !== true) throw fault(400);
    const event = await lockEvent(eventId, options);
    if (event.registrationMode !== 'native' || !event.nativeIntakeOpen
      || event.regOpenIso > new Date().toISOString() || event.minTeamSize !== 1) throw fault(409);
    const entryId = randomUUID();
    await registrations.insertOne({ _id: entryId, eventId, accountId: actor._id, status: 'registered',
      createdAt: new Date() }, options);
    await notify(event.organizerId, 'event_registration', eventId, options);
    await record(actor, 'event.registered', eventId, options);
    return { id: entryId, status: 'registered' };
  }, create));
  router.get('/me/registrations', handle((_req, actor) =>
    registrations.find({ accountId: actor._id }).limit(100).toArray()));
  async function registrationRoster(teamId, options) {
    const rows = await memberships.find({ teamId, active: true }, options).limit(101).toArray();
    return { ids: rows.map((row) => row.accountId), version: rows.map((row) => String(row._id)).sort().join(',') };
  }
  router.put('/teams/:teamId/registration-consent', handle(async (req, actor, options) => {
    if (req.body?.confirm !== true) throw fault(400);
    const team = await lockTeam(id(req.params.teamId), options);
    const roster = await registrationRoster(team._id, options);
    if (!roster.ids.some((member) => String(member) === String(actor._id))) throw fault(403);
    const event = await lockEvent(team.eventId, options);
    if (event.registrationMode !== 'native' || !event.nativeIntakeOpen) throw fault(409);
    await consents.updateOne({ teamId: team._id, accountId: actor._id }, {
      $set: { rosterVersion: roster.version, consentedAt: new Date() },
    }, { ...options, upsert: true });
    await record(actor, 'registration.consent', team._id, options);
  }, empty));
  router.delete('/teams/:teamId/registration-consent', handle(async (req, actor, options) => {
    const team = await lockTeam(id(req.params.teamId), options);
    await consents.deleteOne({ teamId: team._id, accountId: actor._id }, options);
  }, empty));
  router.post('/teams/:teamId/registration', handle(async (req, actor, options) => {
    const team = await lockTeam(id(req.params.teamId), options, actor._id);
    const event = await lockEvent(team.eventId, options);
    const roster = await registrationRoster(team._id, options);
    if (event.registrationMode !== 'native' || !event.nativeIntakeOpen ||
      event.regOpenIso > new Date().toISOString() ||
      roster.ids.length < event.minTeamSize || roster.ids.length > event.maxTeamSize) throw fault(409);
    const consentCount = await consents.countDocuments({ teamId: team._id,
      accountId: { $in: roster.ids }, rosterVersion: roster.version }, options);
    if (consentCount !== roster.ids.length) throw fault(409);
    const batchId = randomUUID();
    const createdAt = new Date();
    await registrations.insertMany(roster.ids.map((accountId) => ({
      _id: randomUUID(), eventId: team.eventId, accountId, teamId: team._id, batchId,
      status: 'registered', createdAt,
    })), options);
    await consents.deleteMany({ teamId: team._id }, options);
    await notify(event.organizerId, 'team_registered', team.eventId, options);
    await record(actor, 'team.registered', batchId, options);
    return { id: batchId, status: 'registered', participants: roster.ids.length };
  }, create));
  router.delete('/events/:eventId/registrations/me', handle(async (req, actor, options) => {
    const eventId = id(req.params.eventId);
    const entry = required(await registrations.findOne({ eventId, accountId: actor._id }, options));
    if (entry.batchId) {
      await lockTeam(entry.teamId, options);
      await registrations.deleteMany({ eventId, batchId: entry.batchId }, options);
    } else {
      await registrations.deleteOne({ _id: entry._id }, options);
    }
    await record(actor, 'event.registration_withdrawn', eventId, options);
  }, empty));
  router.get('/host/events/:eventId/registrations', handle(async (req, actor, options) => {
    const grant = await hostGrant(actor, options);
    const eventId = id(req.params.eventId);
    required(await events.findOne({ id: eventId, organizerId: grant._id }, options));
    return registrations.find({ eventId }, options).limit(100).toArray();
  }));
  router.patch('/host/events/:eventId/intake', handle(async (req, actor, options) => {
    const grant = await hostGrant(actor, options, true);
    if (typeof req.body?.open !== 'boolean') throw fault(400);
    const eventId = id(req.params.eventId);
    const result = await events.updateOne({ id: eventId, organizerId: grant._id,
      status: 'published', registrationMode: 'native' }, { $set: { nativeIntakeOpen: req.body.open } }, options);
    if (!result.matchedCount) throw fault(404);
    await record(actor, 'event.intake_changed', eventId, options);
  }, empty));
  router.patch('/host/events/:eventId/schedule', handle(async (req, actor, options) => {
    const grant = await hostGrant(actor, options, true);
    const eventId = id(req.params.eventId);
    const regOpenIso = isoDate(req.body?.regOpenIso);
    const regCloseIso = isoDate(req.body?.regCloseIso);
    const eventStartIso = isoDate(req.body?.eventStartIso);
    const eventEndIso = isoDate(req.body?.eventEndIso);
    if (!(regOpenIso < regCloseIso && regCloseIso <= eventStartIso && eventStartIso < eventEndIso)) throw fault(400);
    const event = required(await events.findOneAndUpdate({ id: eventId, organizerId: grant._id,
      status: { $in: ['published', 'postponed'] } }, { $set: { regOpenIso, regCloseIso, eventStartIso,
      eventEndIso, status: 'published', datesPending: false } }, options));
    await registrations.updateMany({ eventId }, { $set: { scheduleChangedAt: new Date() } }, options);
    await record(actor, 'event.schedule_changed', event.id, options);
  }, empty));
  router.get('/me/notifications', handle((req, actor) => notifications.find({ accountId: actor._id })
    .sort({ createdAt: -1, _id: 1 }).skip(req.listSkip).limit(req.listLimit).toArray()));
  router.post('/me/notifications/read', handle(async (_req, actor, options) => {
    await notifications.updateMany({ accountId: actor._id, read: false }, { $set: { read: true } }, options);
  }, empty));
  router.get('/community/opportunities', handle((req) => opportunities.find({ status: 'published' },
    { projection: { authorId: 0 } }).sort({ createdAt: -1, _id: 1 }).skip(req.listSkip).limit(req.listLimit).toArray(), anonymous));
  router.post('/community/opportunities', handle(async (req, actor, options) => {
    const sourceUrl = secureUrl(req.body?.sourceUrl);
    const url = new URL(sourceUrl);
    url.hash = '';
    const opportunity = { _id: randomUUID(), authorId: actor._id, sourceUrl: url.href,
      title: label(req.body?.title, 120), description: label(req.body?.description, 2000),
      status: 'published', createdAt: new Date(), sourceLabel: 'Community' };
    if (req.body?.eventId) {
      const eventId = id(req.body.eventId);
      required(await events.findOne({ id: eventId, status: { $in: publicStatuses } }, options));
      opportunity.eventId = eventId;
    }
    await opportunities.insertOne(opportunity, options);
    return { id: opportunity._id };
  }, create));
  router.get('/community/opportunities/:opportunityId/comments', handle(async (req) => {
    const opportunityId = id(req.params.opportunityId);
    required(await opportunities.findOne({ _id: opportunityId, status: 'published' }));
    return comments.find({ opportunityId, hidden: false }, { projection: { accountId: 0 } })
      .sort({ createdAt: -1, _id: 1 }).skip(req.listSkip).limit(req.listLimit).toArray();
  }, anonymous));
  router.post('/community/opportunities/:opportunityId/comments', handle(async (req, actor, options) => {
    const opportunityId = id(req.params.opportunityId);
    const text = label(req.body?.text, 1500);
    required(await opportunities.findOneAndUpdate({ _id: opportunityId, status: 'published' },
      { $inc: { commentRevision: 1 } }, options));
    const commentId = randomUUID();
    await comments.insertOne({ _id: commentId, opportunityId, accountId: actor._id,
      text, hidden: false, createdAt: new Date() }, options);
    return { id: commentId };
  }, create));
  router.delete('/community/comments/:commentId', handle(async (req, actor, options) => {
    const commentId = id(req.params.commentId);
    const filter = { _id: commentId, hidden: false };
    if (actor.role !== 'operator') filter.accountId = actor._id;
    const result = await comments.updateOne(filter, { $set: { hidden: true } }, options);
    if (!result.modifiedCount) throw fault(404);
    await record(actor, 'comment.hidden', commentId, options);
  }, empty));
  router.post('/ops/opportunities/:opportunityId/hide', handle(async (req, actor, options) => {
    if (actor.role !== 'operator') throw fault(403);
    const opportunityId = id(req.params.opportunityId);
    const reason = label(req.body?.reason, 500);
    const result = await opportunities.updateOne({ _id: opportunityId, status: 'published' },
      { $set: { status: 'hidden' } }, options);
    if (!result.modifiedCount) throw fault(404);
    await record(actor, 'opportunity.hidden', opportunityId, options, reason);
  }, empty));

  router.post('/events/:eventId/reports', handle(async (req, actor, options) => {
    const eventId = id(req.params.eventId);
    const reason = label(req.body?.reason, 500);
    required(await events.findOne({ id: eventId, status: { $in: publicStatuses } }, options));
    const reportId = randomUUID();
    await reports.insertOne({ _id: reportId, eventId, reporterId: actor._id, reason, status: 'open', createdAt: new Date() }, options);
    return { id: reportId };
  }, create));
  router.post('/reports', handle(async (req, actor, options) => {
    const type = req.body?.targetType;
    const targetId = id(req.body?.targetId);
    const reason = label(req.body?.reason, 500);
    const mapping = { event: events, team: teams, profile: accounts, discussion: opportunities };
    const collection = mapping[type];
    if (!collection) throw fault(400);
    const ids = ObjectId.isValid(targetId) ? [targetId, new ObjectId(targetId)] : [targetId];
    const filter = type === 'event' ? { id: targetId, status: { $in: publicStatuses } }
      : type === 'team' ? { _id: targetId, archived: false }
      : type === 'profile' ? { _id: { $in: ids }, hiddenByDeletion: { $ne: true } }
      : { _id: targetId, status: 'published' };
    required(await collection.findOne(filter, options));
    const reportId = randomUUID();
    await reports.insertOne({ _id: reportId, targetType: type, targetId,
      eventId: type === 'event' ? targetId : type + ':' + targetId,
      reporterId: actor._id, reason, status: 'open', createdAt: new Date() }, options);
    return { id: reportId };
  }, create));
  router.get('/ops/reports', handle((req, actor) => {
    if (actor.role !== 'operator') throw fault(403);
    return reports.find({ status: 'open' }).sort({ createdAt: 1, _id: 1 }).skip(req.listSkip).limit(req.listLimit).toArray();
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
      const type = report.targetType || 'event';
      if (type === 'event') await events.updateOne({ id: report.eventId }, { $set: { status: 'hidden' } }, options);
      if (type === 'discussion') await opportunities.updateOne({ _id: report.targetId }, { $set: { status: 'hidden' } }, options);
      if (type === 'team') {
        await lockTeam(report.targetId, options);
        await teams.updateOne({ _id: report.targetId }, { $set: { archived: true } }, options);
        await memberships.updateMany({ teamId: report.targetId, active: true }, { $set: { active: false, endedAt: new Date() } }, options);
        await requests.updateMany({ teamId: report.targetId, status: 'pending' }, { $set: { status: 'closed' } }, options);
      }
      if (type === 'profile') {
        const ids = ObjectId.isValid(report.targetId) ? [report.targetId, new ObjectId(report.targetId)] : [report.targetId];
        if (String(actor._id) === report.targetId) throw fault(403);
        await accounts.updateOne({ _id: { $in: ids } }, { $set: { isSuspended: true, sessionsRevokedAt: new Date() } }, options);
      }
      await requests.updateMany({ eventId: report.eventId, status: 'pending' },
        { $set: { status: 'closed', decidedAt: new Date() } }, options);
    }
    await record(actor, 'report.' + action, report._id, options, reason);
  }, empty));
  addEngagementRoutes(router, { db, handle, id, required, fault, hostGrant });
  return router;
}
