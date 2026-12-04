const date = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    : "";
export async function buildUiState(db, actor) {
  const visible = [
    "published",
    "closed",
    "completed",
    "postponed",
    "cancelled",
  ];
  const eventFilter =
    actor?.role === "operator"
      ? {}
      : {
          $or: [
            { status: { $in: visible } },
            ...(actor ? [{ organizerId: actor._id }] : []),
          ],
        };
  const events = await db
    .collection("events")
    .find(eventFilter, { projection: { recruitmentRevision: 0 } })
    .limit(500)
    .toArray();
  const teams = await db
    .collection("teams")
    .find(
      { eventId: { $in: events.map((row) => row.id) }, archived: false },
      { projection: { coordinationUrl: 0 } },
    )
    .limit(500)
    .toArray();
  const members = await db
    .collection("memberships")
    .find({ teamId: { $in: teams.map((row) => row._id) }, active: true })
    .toArray();
  const profileIds = members.map((row) => row.accountId);
  if (actor) profileIds.push(actor._id);
  const profiles = await db
    .collection("accounts")
    .find(
      { _id: { $in: profileIds }, hiddenByDeletion: { $ne: true } },
      {
        projection: {
          name: 1,
          college: 1,
          introduction: 1,
          skills: 1,
          availability: 1,
          portfolioUrl: 1,
          experience: 1,
          interests: 1,
          role: 1,
        },
      },
    )
    .toArray();
  const positions = await db
    .collection("openings")
    .find({ teamId: { $in: teams.map((row) => row._id) } })
    .toArray();
  const ownTeams = actor
    ? teams.filter((team) =>
        members.some(
          (row) =>
            row.teamId === team._id &&
            String(row.accountId) === String(actor._id),
        ),
      )
    : [];
  const privateTeams = actor
    ? await db
        .collection("teams")
        .find(
          { _id: { $in: ownTeams.map((row) => row._id) } },
          { projection: { coordinationUrl: 1 } },
        )
        .toArray()
    : [];
  const leadIds = actor
    ? teams
        .filter((team) => String(team.leaderId) === String(actor._id))
        .map((team) => team._id)
    : [];
  const requests = actor
    ? await db
        .collection("join_requests")
        .find({
          $or: [{ applicantId: actor._id }, { teamId: { $in: leadIds } }],
        })
        .limit(1000)
        .toArray()
    : [];
  const notices = actor
    ? await db
        .collection("notifications")
        .find({ accountId: actor._id })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray()
    : [];
  const orgFilter =
    actor?.role === "operator"
      ? {}
      : actor
        ? { _id: actor._id }
        : { _id: { $in: [] } };
  const orgs = await db
    .collection("organizers")
    .find(orgFilter)
    .limit(100)
    .toArray();
  const entries = actor
    ? await db
        .collection("event_registrations")
        .find({
          $or: [
            { accountId: actor._id },
            {
              eventId: {
                $in: events
                  .filter(
                    (event) => String(event.organizerId) === String(actor._id),
                  )
                  .map((event) => event.id),
              },
            },
          ],
        })
        .limit(1000)
        .toArray()
    : [];
  const posts = await db
    .collection("opportunities")
    .find({ status: "published" })
    .limit(100)
    .toArray();
  const comments = await db
    .collection("opportunity_comments")
    .find({
      opportunityId: { $in: posts.map((post) => post._id) },
      hidden: false,
    })
    .limit(1000)
    .toArray();
  const marks = actor
    ? await db
        .collection("opportunity_marks")
        .find({ accountId: actor._id, kind: "reaction" })
        .toArray()
    : [];
  const reports =
    actor?.role === "operator"
      ? await db.collection("reports").find({}).limit(100).toArray()
      : [];
  const saves = actor
    ? await db
        .collection("event_saves")
        .find({ accountId: actor._id })
        .toArray()
    : [];
  const currentId = actor ? String(actor._id) : null;
  const privateProfile = actor ? await db.collection("accounts").findOne({ _id: actor._id },
    { projection: { email: 1 } }) : null;
  const role = actor
    ? actor.role === "operator"
      ? "operator"
      : orgs.some((org) => org.status === "approved")
        ? "host"
        : leadIds.length
          ? "leader"
          : "member"
    : "visitor";
  return {
    currentUserId: currentId,
    activeRole: role,
    members: profiles.map((profile) => ({
      id: String(profile._id),
      name: profile.name,
      email: String(profile._id) === currentId ? privateProfile?.email || "" : "",
      emailVerified: true,
      password: "",
      college: profile.college || "",
      experience: profile.experience || "Beginner-friendly",
      introduction: profile.introduction || "",
      skills: profile.skills || [],
      interests: profile.interests || [],
      availability: profile.availability || "",
      portfolioUrl: profile.portfolioUrl || "",
      role: String(profile._id) === currentId ? role : "member",
      isSuspended: false,
      hiddenByDeletion: false,
    })),
    events: events.map((event) => ({
      ...event,
      hostOrgId: event.organizerId ? String(event.organizerId) : undefined,
      timelineBucket:
        Date.parse(event.eventEndIso) < Date.now()
          ? "completed"
          : Date.parse(event.eventStartIso) <= Date.now()
            ? "ongoing"
            : "upcoming",
      regCloseDisplay: date(event.regCloseIso),
      eventDatesDisplay:
        date(event.eventStartIso) + " - " + date(event.eventEndIso),
      themes: event.themes || [],
      techTags: event.techTags || [],
      rules: event.rules || [],
      schedule: event.schedule || [],
      prizes: event.prizes || "Not specified",
      announcements: event.announcements || [],
    })),
    teams: teams.map((team) => {
      const roster = members.filter((row) => row.teamId === team._id);
      const openings = positions
        .filter((row) => row.teamId === team._id)
        .map((row) => ({
          id: row._id,
          teamId: team._id,
          roleTitle: row.title,
          neededSkill: row.skill,
          seatsAllocated: row.remaining,
          experience: row.experience || "Any level",
          mode:
            row.mode ||
            events.find((event) => event.id === team.eventId)?.mode ||
            "Online",
          availability: row.availability || "",
          cutoffIso: row.closesAt,
          cutoffDisplay: date(row.closesAt),
          status: !row.remaining
            ? "filled"
            : row.paused
              ? "paused"
              : Date.parse(row.closesAt) <= Date.now()
                ? "expired"
                : "open",
        }));
      return {
        id: team._id,
        code: team._id,
        eventId: team.eventId,
        name: team.name,
        description: team.description,
        targetSize: team.capacity,
        status: team.occupied >= team.capacity ? "full" : "recruiting",
        coordinationLink:
          privateTeams.find((row) => row._id === team._id)?.coordinationUrl ||
          "",
        leaderId: String(team.leaderId),
        members: roster.map((row) => {
          const profile = profiles.find(
            (item) => String(item._id) === String(row.accountId),
          );
          return {
            memberId: String(row.accountId),
            name: profile?.name || "Member",
            college: profile?.college || "",
            roleLabel:
              String(row.accountId) === String(team.leaderId)
                ? "Leader"
                : "Member",
            skills: profile?.skills || [],
            isLeader: String(row.accountId) === String(team.leaderId),
            joinedAtDisplay: "",
          };
        }),
        openings,
        missingSkills: openings
          .filter((row) => row.status === "open")
          .map((row) => row.neededSkill),
        representedSkills: [
          ...new Set(
            roster.flatMap(
              (row) =>
                profiles.find(
                  (profile) => String(profile._id) === String(row.accountId),
                )?.skills || [],
            ),
          ),
        ],
        removedMemberIds: [],
        projectLinks: [],
      };
    }),
    requests: requests.map((row) => ({
      id: row._id,
      teamId: row.teamId,
      openingId: row.openingId,
      eventId: row.eventId,
      applicantId: String(row.applicantId),
      introduction: row.introduction || "",
      status: row.status,
      createdAtDisplay: date(row.createdAt),
      decidedAtDisplay: date(row.decidedAt),
    })),
    savedEventIdsByMember: actor
      ? { [currentId]: saves.map((row) => row.eventId) }
      : {},
    hostOrgs: orgs.map((row) => ({
      id: String(row._id),
      name: row.organization,
      repMemberId: String(row._id),
      repName:
        profiles.find((profile) => String(profile._id) === String(row._id))
          ?.name || "Representative",
      repEmail: "",
      authorityEvidence: row.evidenceUrl,
      status: row.status,
      statusReason: "",
      updatedAtDisplay: date(row.decidedAt || row.submittedAt),
    })),
    reports: reports.map((row) => ({
      id: row._id,
      caseRef: row._id,
      targetType: row.targetType || "event",
      targetId: row.targetId || row.eventId,
      targetTitle:
        events.find((event) => event.id === row.eventId)?.title || row.eventId,
      reason: row.reason || "",
      evidenceUrl: "",
      reporterIds: [],
      status: row.status === "open" ? "open" : "resolved",
      urgency: "STANDARD",
      assignedTo: "",
      listedFact: "",
      sourceEvidence: "",
      createdAtDisplay: date(row.createdAt),
    })),
    nativeRegistrations: entries.map((row) => ({
      id: row._id,
      eventId: row.eventId,
      entrantMemberId: String(row.accountId),
      entrantName:
        profiles.find(
          (profile) => String(profile._id) === String(row.accountId),
        )?.name || "Participant",
      entrantType: row.teamId ? "team" : "individual",
      teamId: row.teamId,
      teamName: teams.find((team) => team._id === row.teamId)?.name,
      memberNames: [],
      consentConfirmed: true,
      status: row.status === "registered" ? "confirmed" : row.status,
      submittedAtDisplay: date(row.createdAt),
    })),
    communitySubmissions: posts.map((post) => ({
      id: post._id, title: post.title, organizer: 'Community source', sourceUrl: post.sourceUrl,
      registrationUrl: post.sourceUrl, mode: 'Online', city: '', regCloseDisplay: '',
      eventDatesDisplay: '', submitterId: String(post.authorId), submitterName: 'Community member',
      status: 'approved', reviewNote: 'Community-sourced opportunity', createdAtDisplay: date(post.createdAt),
    })),
    discussions: posts.map((post) => ({
      id: post._id,
      eventId: post.eventId || "",
      authorId: String(post.authorId),
      authorName:
        profiles.find(
          (profile) => String(profile._id) === String(post.authorId),
        )?.name || "Community member",
      title: post.title,
      body: post.description,
      createdAtDisplay: date(post.createdAt),
      hidden: false,
      likedByIds: marks.some((mark) => mark.opportunityId === post._id)
        ? [currentId]
        : [],
      comments: comments
        .filter((row) => row.opportunityId === post._id)
        .map((row) => ({
          id: row._id,
          authorId: "",
          authorName: "Community member",
          body: row.text,
          createdAtDisplay: date(row.createdAt),
        })),
    })),
    notifications: notices.map((row) => ({
      id: String(row._id),
      recipientId: currentId,
      title: row.kind.replaceAll("_", " "),
      detail: "",
      linkTo: row.kind.startsWith("event_")
        ? "/events/" + row.entityId
        : "/dashboard",
      createdAtDisplay: date(row.createdAt),
      read: row.read,
    })),
    verificationTokens: [],
    resetTokens: [],
    concurrentSeatSimulationPendingTeamIds: [],
  };
}
