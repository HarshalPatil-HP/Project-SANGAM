# Error handling

Proposed error payload: `{"success":false,"message":"Request could not be completed","code":"ERROR_CODE","errors":[]}`. Central middleware maps validation to 400/422, missing sessions to 401, denied access to 403 or scoped 404, conflicts to 409 and throttling to 429 with retry timing. Unexpected errors return 500 with safe text. Internal logs carry request ID, operation, status and timestamp.
