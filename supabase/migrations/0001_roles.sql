create extension if not exists btree_gist;
create role salonya_runtime login noinherit nobypassrls;
create role salonya_panel nologin nobypassrls;
create role salonya_public nologin nobypassrls;
grant salonya_panel, salonya_public to salonya_runtime;
create schema salon;
revoke all on schema salon from public;
grant usage on schema salon to salonya_panel, salonya_public;
alter default privileges revoke execute on functions from public;
