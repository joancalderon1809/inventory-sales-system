create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table login_attempts (email text not null, attempted_at timestamptz not null default now());
create index login_attempts_email on login_attempts (email, attempted_at);

create table stores (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  next_sale_number integer not null default 1,
  created_at timestamptz not null default now()
);
create table memberships (
  store_id uuid not null references stores on delete cascade,
  user_id uuid not null references users on delete cascade,
  role text not null check (role in ('owner', 'cashier')),
  active boolean not null default true,
  primary key (store_id, user_id)
);
create table invitations (
  token_hash text primary key,
  store_id uuid not null references stores on delete cascade,
  email text not null,
  role text not null check (role in ('owner', 'cashier')),
  expires_at timestamptz not null,
  accepted_at timestamptz
);

create table products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores on delete cascade,
  name text not null check (length(name) between 1 and 120),
  category text not null default 'Otros',
  barcode text,
  unit text not null check (unit in ('unit', 'kg')),
  price numeric(10, 2) not null check (price >= 0),
  -- Weighted average of what the stock cost.
  cost numeric(12, 4) not null default 0 check (cost >= 0),
  stock numeric(12, 3) not null default 0 check (stock >= 0),
  minimum numeric(12, 3) not null default 0 check (minimum >= 0),
  active boolean not null default true
);
create unique index products_name on products (store_id, lower(name)) where active;
create unique index products_barcode on products (store_id, barcode) where active;

create table shifts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores on delete cascade,
  opened_by uuid not null references users,
  opened_at timestamptz not null default now(),
  opening_cash numeric(10, 2) not null check (opening_cash >= 0),
  closed_by uuid references users,
  closed_at timestamptz,
  expected_cash numeric(10, 2),
  counted_cash numeric(10, 2) check (counted_cash >= 0),
  note text not null default ''
);
-- A store has one open till at a time.
create unique index one_open_shift on shifts (store_id) where closed_at is null;

create table cash_movements (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references shifts on delete cascade,
  user_id uuid not null references users,
  -- Positive when money enters the till, negative when it leaves.
  amount numeric(10, 2) not null check (amount <> 0),
  reason text not null check (length(reason) between 1 and 160),
  created_at timestamptz not null default now()
);

create table sales (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references stores on delete cascade,
  shift_id uuid not null references shifts,
  user_id uuid not null references users,
  number integer not null,
  payment text not null check (payment in ('cash', 'yape', 'plin', 'card')),
  total numeric(10, 2) not null check (total >= 0),
  -- The browser creates this key, so retrying after a lost connection cannot charge twice.
  request_id uuid not null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references users,
  void_reason text,
  unique (store_id, number),
  unique (store_id, request_id)
);
create index sales_day on sales (store_id, created_at);

create table sale_items (
  sale_id uuid not null references sales on delete cascade,
  product_id uuid not null references products,
  -- Copied at the time of the sale: later price changes must not rewrite history.
  name text not null,
  quantity numeric(12, 3) not null check (quantity > 0),
  price numeric(10, 2) not null,
  cost numeric(12, 4) not null,
  total numeric(10, 2) not null,
  primary key (sale_id, product_id)
);

create table stock_movements (
  id bigint generated always as identity primary key,
  product_id uuid not null references products on delete cascade,
  user_id uuid not null references users,
  kind text not null check (kind in ('purchase', 'sale', 'void', 'waste', 'count')),
  quantity numeric(12, 3) not null,
  balance numeric(12, 3) not null,
  unit_cost numeric(12, 4) not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index stock_movements_product on stock_movements (product_id, id desc);
