const publicStatuses = ['published', 'closed', 'completed', 'postponed', 'cancelled'];
const publicFields = [
  'id', 'code', 'title', 'organizer', 'sourceLabel', 'sourceUrl',
  'registrationUrl', 'registrationSiteName', 'registrationMode', 'nativeIntakeOpen',
  'mode', 'city', 'eligibility', 'minTeamSize', 'maxTeamSize', 'regCloseIso',
  'regCloseDisplay', 'eventStartIso', 'eventEndIso', 'eventDatesDisplay', 'status', 'regOpenIso', 'timeZone',
  'description', 'themes', 'techTags', 'rules', 'prizes', 'schedule',
  'contributorName', 'datesPending', 'announcements', 'correctionNote',
];
const projection = Object.fromEntries(publicFields.map((field) => [field, 1]));
projection._id = 0;

function literal(value) {
  return { $regex: value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
}

export function createEventRepository(db) {
  const events = db.collection('events');
  return {
    list({ q, mode, city, page, limit }) {
      const filter = { status: { $in: publicStatuses } };
      if (mode) filter.mode = mode;
      if (city) filter.city = literal(city);
      if (q) filter.$or = ['title', 'organizer', 'themes', 'techTags'].map((field) => ({ [field]: literal(q) }));
      return events.find(filter, { projection, timeoutMS: 3000 })
        .sort({ eventStartIso: 1, id: 1 }).skip((page - 1) * limit).limit(limit + 1).toArray();
    },
    findById(id) {
      return events.findOne({ id, status: { $in: publicStatuses } }, { projection, timeoutMS: 3000 });
    },
  };
}
