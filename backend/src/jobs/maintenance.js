const day = 86_400_000;

export async function sendDeadlineReminders({ db, transaction }, now = new Date()) {
  const filter = { status: 'published', regCloseIso: {
    $gt: now.toISOString(), $lte: new Date(+now + day).toISOString(),
  } };
  for await (const event of db.collection('events').find(filter, { projection: { id: 1, regCloseIso: 1 } })) {
    for await (const save of db.collection('event_saves').find({ eventId: event.id })) {
      await transaction(async (options) => {
        const current = await db.collection('events').findOne({ id: event.id,
          status: 'published', regCloseIso: event.regCloseIso }, options);
        if (!current || Date.parse(current.regCloseIso) <= Date.now()) return;
        if (!await db.collection('event_saves').findOne({ _id: save._id }, options)) return;
        const account = await db.collection('accounts').findOne({ _id: save.accountId, 'preferences.reminders': true,
          hiddenByDeletion: { $ne: true }, isSuspended: { $ne: true } }, options);
        if (!account) return;
        const key = 'deadline:' + account._id + ':' + event.id + ':' + event.regCloseIso;
        await db.collection('notifications').updateOne({ _id: key }, { $setOnInsert: {
          accountId: account._id, kind: 'registration_deadline', entityId: event.id,
          deadline: event.regCloseIso, createdAt: now, read: false,
        } }, { ...options, upsert: true });
      });
    }
  }
}

// Erasure is opt-in. Operations chooses the retention period for the deployment.
export async function eraseDueAccounts({ db, transaction }, retentionDays, now = new Date()) {
  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
    throw new Error('ACCOUNT_RETENTION_DAYS must be an integer between 1 and 3650');
  }
  const due = { hiddenByDeletion: true, deletionRequestedAt: { $lte: new Date(+now - day * retentionDays) } };
  for await (const row of db.collection('accounts').find(due, { projection: { _id: 1 } })) {
    await transaction(async (options) => {
      const account = await db.collection('accounts').findOneAndDelete({ _id: row._id, ...due }, options);
      if (!account) return;
      const accountId = account._id;
      for (const name of ['sessions', 'event_saves', 'notifications', 'opportunity_marks', 'registration_consents']) {
        await db.collection(name).deleteMany({ accountId }, options);
      }
      const entries = db.collection('event_registrations');
      const batches = await entries.find({ accountId, batchId: { $exists: true } },
        { ...options, projection: { batchId: 1 } }).map((entry) => entry.batchId).toArray();
      await entries.deleteMany({ $or: [{ accountId }, { batchId: { $in: batches } }] }, options);
      await db.collection('opportunity_comments').deleteMany({ accountId }, options);
      await db.collection('organizers').deleteOne({ _id: accountId }, options);
      await db.collection('join_requests').updateMany({ applicantId: accountId },
        { $unset: { introduction: '' } }, options);
      await db.collection('reports').updateMany({ reporterId: accountId },
        { $unset: { reason: '' } }, options);
      await db.collection('opportunities').updateMany({ authorId: accountId },
        { $set: { status: 'hidden' }, $unset: { description: '', sourceUrl: '', title: '' } }, options);
      await db.collection('audit').insertOne({ action: 'account.erased', target: String(accountId), at: now }, options);
    });
  }
}
