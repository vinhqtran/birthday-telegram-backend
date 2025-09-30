create table if not exists users (
  id serial primary key,
  device_token text unique not null,
  timezone text not null,
  telegram_chat_id bigint,
  created_at timestamptz default now()
);

create table if not exists birthdays (
  id serial primary key,
  user_id int references users(id) on delete cascade,
  name text not null,
  month int not null check (month between 1 and 12),
  day int not null check (day between 1 and 31)
);
create index if not exists bdays_user_md on birthdays (user_id, month, day);

create table if not exists send_log (
  user_id int references users(id) on delete cascade,
  ymd date not null,
  primary key (user_id, ymd)
);
