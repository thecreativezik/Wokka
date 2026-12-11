-- app.audit was revoked from PUBLIC but never granted back to the service role, so audited staff
-- actions (ops_set_staff, ops_update_setting) failed when the API called them.
grant execute on function app.audit(uuid, text, text, text, jsonb, text, text) to service_role;
