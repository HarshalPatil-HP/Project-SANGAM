// These routes share the workspace's session, transaction and authorization middleware.
export function addEngagementRoutes(router, { db, handle, id, required, fault, hostGrant }) {
  const marks = db.collection('opportunity_marks');
  const opportunities = db.collection('opportunities');
  const accounts = db.collection('accounts');
  const events = db.collection('events');
  const empty = { write: true, status: 204 };

  for (const kind of ['reaction', 'bookmark']) {
    const path = '/community/opportunities/:opportunityId/' + kind;
    router.put(path, handle(async (req, actor, options) => {
      const opportunityId = id(req.params.opportunityId);
      required(await opportunities.findOne({ _id: opportunityId, status: 'published' }, options));
      await marks.updateOne({ accountId: actor._id, opportunityId, kind },
        { $setOnInsert: { createdAt: new Date() } }, { ...options, upsert: true });
    }, empty));
    router.delete(path, handle((req, actor, options) =>
      marks.deleteOne({ accountId: actor._id, opportunityId: id(req.params.opportunityId), kind }, options), empty));
  }
  router.get('/me/community-marks', handle((_req, actor) => marks.aggregate([
    { $match: { accountId: actor._id } }, { $sort: { createdAt: -1 } },
    { $lookup: { from: 'opportunities', localField: 'opportunityId', foreignField: '_id', as: 'post' } },
    { $unwind: '$post' }, { $match: { 'post.status': 'published' } }, { $limit: 100 },
    { $project: { _id: 0, kind: 1, opportunityId: 1, title: '$post.title', sourceUrl: '$post.sourceUrl' } },
  ]).toArray()));

  router.get('/me/preferences', handle(async (_req, actor) => {
    const account = await accounts.findOne({ _id: actor._id }, { projection: { preferences: 1 } });
    return { reminders: false, recommendations: false, ...account?.preferences };
  }));
  router.patch('/me/preferences', handle(async (req, actor, options) => {
    const updates = {};
    for (const [key, value] of Object.entries(req.body ?? {})) {
      if (!['reminders', 'recommendations'].includes(key) || typeof value !== 'boolean') throw fault(400);
      updates['preferences.' + key] = value;
    }
    if (!Object.keys(updates).length) throw fault(400);
    await accounts.updateOne({ _id: actor._id }, { $set: updates }, options);
  }, empty));
  router.get('/me/recommendations', handle(async (_req, actor) => {
    const account = await accounts.findOne({ _id: actor._id, 'preferences.recommendations': true },
      { projection: { skills: 1 } });
    if (!account?.skills?.length) return [];
    const now = new Date();
    return db.collection('openings').aggregate([
      { $match: { skill: { $in: account.skills }, paused: { $ne: true }, remaining: { $gt: 0 }, closesAt: { $gt: now } } },
      { $lookup: { from: 'teams', localField: 'teamId', foreignField: '_id', as: 'team' } },
      { $unwind: '$team' }, { $match: { 'team.archived': false } },
      { $lookup: { from: 'events', localField: 'team.eventId', foreignField: 'id', as: 'event' } },
      { $unwind: '$event' }, { $match: { 'event.status': 'published', 'event.regCloseIso': { $gt: now.toISOString() } } },
      { $sort: { closesAt: 1, _id: 1 } }, { $limit: 20 },
      { $project: { title: 1, matchedSkill: '$skill', teamId: 1, eventId: '$event.id', closesAt: 1 } },
    ], { collation: { locale: 'en', strength: 2 } }).toArray();
  }));
  router.get('/host/events/:eventId/analytics', handle(async (req, actor, options) => {
    const grant = await hostGrant(actor, options);
    const eventId = id(req.params.eventId);
    required(await events.findOne({ id: eventId, organizerId: grant._id }, options));
    const totals = await db.collection('event_registrations').aggregate([
      { $match: { eventId } },
      { $group: { _id: { $ifNull: ['$batchId', '$_id'] }, participants: { $sum: 1 }, teamId: { $first: '$teamId' } } },
      { $group: { _id: null, participants: { $sum: '$participants' }, entries: { $sum: 1 },
        teams: { $sum: { $cond: ['$teamId', 1, 0] } } } }, { $project: { _id: 0 } },
    ]).toArray();
    return totals[0] ?? { participants: 0, entries: 0, teams: 0 };
  }));
}
