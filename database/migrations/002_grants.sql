-- Lets signed-in users reach the tables. Row Level Security still limits what they see.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
revoke all on public.schema_migrations from authenticated;
grant execute on all functions in schema public to authenticated, service_role;
