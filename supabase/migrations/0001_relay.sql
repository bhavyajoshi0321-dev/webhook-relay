begin;
create schema if not exists relay_lab;
revoke all on schema relay_lab from public;
create table if not exists relay_lab.state (
 singleton boolean primary key default true check(singleton),
 state jsonb not null check (jsonb_typeof(state)='object')
);
revoke all on table relay_lab.state from public;
alter table relay_lab.state enable row level security;
insert into relay_lab.state(singleton,state)
 values(true,'{"clock":0,"receiver":"healthy","jobs":[]}'::jsonb)
 on conflict(singleton) do nothing;
commit;
