create table if not exists funding (
  id text primary key,
  created_at text not null,
  contributor text not null,
  amount double precision not null,
  source text not null,
  status text not null,
  note text not null default '',
  raw_text text not null default '',
  wisher_id text
);

create index if not exists funding_created_idx on funding (created_at);
