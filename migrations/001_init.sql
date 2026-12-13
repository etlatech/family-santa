create table if not exists wishers (
  id text primary key,
  name text not null,
  group_name text not null default 'Family',
  contact text not null default '',
  budget_limit double precision not null default 150,
  notes text not null default '',
  sort_order integer not null default 0
);

create table if not exists carts (
  id text primary key,
  store text not null,
  approval_status text not null,
  approved_by text not null default '',
  approved_at text not null default '',
  created_at text not null,
  note text not null default ''
);

create table if not exists wishes (
  id text primary key,
  created_at text not null,
  wisher_id text not null references wishers (id),
  raw_text text not null,
  item_name text not null,
  category text not null,
  priority text not null,
  product_url text not null default '',
  store text not null default '',
  estimated_price double precision,
  status text not null,
  cart_id text not null default '',
  notes text not null default ''
);

create table if not exists cart_items (
  cart_id text not null references carts (id) on delete cascade,
  wish_id text not null references wishes (id) on delete cascade,
  position integer not null,
  primary key (cart_id, wish_id)
);

create table if not exists messages (
  id text primary key,
  wisher_id text not null references wishers (id),
  direction text not null,
  body text not null,
  channel text not null,
  external_sid text unique,
  reply_to_sid text,
  created_at text not null
);

create index if not exists wishes_wisher_idx on wishes (wisher_id);
create index if not exists messages_wisher_idx on messages (wisher_id);
create index if not exists messages_reply_sid_idx on messages (reply_to_sid);
