# Business rules

BR-001. Protected actions derive actor and grants from a live session.

BR-002. A member may belong to one active team per event. Acceptance must atomically validate cutoff, opening capacity and team capacity, create one membership and update affected requests. A retry returns the recorded outcome.

BR-003. Only a team's leader decides its requests. Only active members receive its private coordination link.

BR-004. Event source and registration status remain explicit. External clicks do not establish registration.

BR-005. Organizers publish and access records only for an approved organization they represent. Operators record reasons for privileged actions.
