import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';

pg.types.setTypeParser(20, Number); // bigint: soʻm miqdorlari
pg.types.setTypeParser(1700, Number);

const store = new AsyncLocalStorage();
export let pool;

export function connect(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL kerak');
  pool = new pg.Pool({ connectionString: url, max: 10 });
  pool.on('error', e => console.error('pg', e.message));
  return pool;
}
export const q = async (sql, params) => (await (store.getStore() || pool).query(sql, params)).rows;
export const one = async (sql, params) => (await q(sql, params))[0];
/** Ichma-ich chaqirilsa, tashqi tranzaksiyaga qoʻshiladi. */
export async function tx(fn) {
  if (store.getStore()) return fn();
  const c = await pool.connect();
  try {
    await c.query('begin');
    const r = await store.run(c, fn);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally { c.release(); }
}

const MIGRATIONS = [`
create table users(
  id serial primary key, phone text unique not null, name text not null,
  role text not null check(role in ('founder','seller','curator','student')),
  active boolean not null default true, telegram_id bigint, ext text, last_seen timestamptz,
  last_assigned timestamptz, created_at timestamptz not null default now());
create table login_codes(phone text primary key, code_hash text not null, expires_at timestamptz not null, tries int not null default 0);
create table sessions(token_hash text primary key, user_id int not null references users on delete cascade, expires_at timestamptz not null, created_at timestamptz not null default now());
create table courses(id serial primary key, title text not null, price bigint not null check(price>0), published boolean not null default true);
create table modules(id serial primary key, course_id int not null references courses on delete cascade, position int not null, title text not null);
create table lessons(
  id serial primary key, module_id int not null references modules on delete cascade, position int not null, title text not null,
  minutes int not null default 0, notes text not null default '', task text not null default '', quiz jsonb, video jsonb, published boolean not null default false);
create table pipelines(id serial primary key, name text not null, position int not null default 0);
create table stages(id serial primary key, pipeline_id int not null references pipelines on delete cascade, name text not null, position int not null default 0, kind text not null default 'open' check(kind in ('open','pay','won','lost')));
create unique index stages_final on stages(pipeline_id,kind) where kind<>'open';
create table companies(id serial primary key, name text not null, phone text, note text not null default '', created_at timestamptz not null default now());
create table fields(id serial primary key, name text not null, type text not null check(type in ('text','number','date','select')), options jsonb not null default '[]', position int not null default 0);
create table leads(
  id serial primary key, name text not null, phone text, course_id int references courses, source text not null,
  email text, stage_id int not null references stages, company_id int references companies on delete set null, tags text[] not null default '{}', fields jsonb not null default '{}', owner_id int references users, user_id int references users,
  waiting_since timestamptz, next_at timestamptz, created_at timestamptz not null default now());
create unique index leads_phone on leads(phone) where phone is not null;
create index leads_owner on leads(owner_id);
create index leads_stage on leads(stage_id);
create table lead_channels(channel text not null, external_id text not null, lead_id int not null references leads on delete cascade, primary key(channel,external_id));
create table messages(
  id bigserial primary key, lead_id int not null references leads on delete cascade, channel text not null,
  dir text not null check(dir in ('in','out','sys')), body text not null, external_id text, author_id int references users, created_at timestamptz not null default now());
create unique index messages_ext on messages(channel,external_id) where external_id is not null;
create index messages_lead on messages(lead_id,id);
create table calls(
  id bigserial primary key, lead_id int not null references leads on delete cascade, dir text not null check(dir in ('in','out')),
  missed boolean not null default false, seconds int not null default 0, record_url text, result text, provider_id text unique, user_id int references users, created_at timestamptz not null default now());
create index calls_lead on calls(lead_id);
create table enrollments(
  id serial primary key, user_id int not null references users, lead_id int references leads on delete set null, course_id int not null references courses,
  price bigint not null, due_at timestamptz, override text not null default '' check(override in ('','open','close')), created_at timestamptz not null default now(), unique(user_id,course_id));
create table payments(
  id serial primary key, enrollment_id int not null references enrollments, amount bigint not null check(amount>0), method text not null,
  provider_id text, refunded_at timestamptz, created_by int references users, created_at timestamptz not null default now());
create unique index payments_provider on payments(method,provider_id) where provider_id is not null;
create table orders(id serial primary key, enrollment_id int not null references enrollments, amount bigint not null, status text not null default 'new', created_at timestamptz not null default now());
create table payme_tx(id text primary key, order_id int not null references orders, amount bigint not null, state int not null, time bigint not null, create_time bigint not null, perform_time bigint not null default 0, cancel_time bigint not null default 0, reason int);
create table click_tx(id bigserial primary key, click_id text not null unique, order_id int not null references orders, state text not null default 'prepared');
create table progress(user_id int not null references users on delete cascade, lesson_id int not null references lessons on delete cascade, done_at timestamptz not null default now(), primary key(user_id,lesson_id));
create table points(user_id int not null references users on delete cascade, key text not null, amount int not null, created_at timestamptz not null default now(), primary key(user_id,key));
create table submissions(
  id serial primary key, lesson_id int not null references lessons on delete cascade, user_id int not null references users on delete cascade, answer text not null,
  status text not null default 'wait' check(status in ('wait','ok','fix')), ai_score int, ai_feedback text, feedback text, reviewed_by int references users,
  created_at timestamptz not null default now(), unique(user_id,lesson_id));
create table questions(id serial primary key, user_id int not null references users on delete cascade, lesson_id int references lessons on delete set null, body text not null, answer text, answered_by int references users, created_at timestamptz not null default now(), answered_at timestamptz);
create table tutor_messages(id bigserial primary key, user_id int not null references users on delete cascade, lesson_id int not null references lessons on delete cascade, role text not null, body text not null, created_at timestamptz not null default now());
create table play_sessions(token_hash text primary key, user_id int not null references users on delete cascade, lesson_id int not null references lessons on delete cascade, session_hash text not null, active boolean not null default true, expires_at timestamptz not null);
create table settings(key text primary key, value jsonb not null);
create table integrations(key text primary key, config text not null, updated_at timestamptz not null default now());
create table approvals(id serial primary key, tool text not null, args jsonb not null, summary text not null, via text not null, user_id int not null references users, status text not null default 'wait', result text, created_at timestamptz not null default now(), decided_at timestamptz);
create table audit(id bigserial primary key, user_id int references users on delete set null, via text not null, action text not null, detail text not null, created_at timestamptz not null default now());
create table automations(id serial primary key, name text not null, trigger text not null check(trigger in ('created','stage','paid','late','silent')), stage_id int references stages on delete cascade, steps jsonb not null, stop_on_reply boolean not null default true, active boolean not null default true, created_at timestamptz not null default now());
create table runs(id bigserial primary key, automation_id int not null references automations on delete cascade, lead_id int not null references leads on delete cascade, step int not null default 0, run_at timestamptz not null, status text not null default 'wait' check(status in ('wait','done','stopped','error')), note text, created_at timestamptz not null default now());
create index runs_due on runs(run_at) where status='wait';
create unique index runs_one on runs(automation_id,lead_id) where status='wait';
create table api_keys(id serial primary key, name text not null, hash text unique not null, created_at timestamptz not null default now(), used_at timestamptz);
create table webhooks(id serial primary key, url text not null, secret text not null, last_status text, created_at timestamptz not null default now());
create table outbox(id bigserial primary key, webhook_id int not null references webhooks on delete cascade, event text not null, body jsonb not null, tries int not null default 0, run_at timestamptz not null default now());
create table oauth_clients(id text primary key, data jsonb not null, created_at timestamptz not null default now());
create table oauth_grants(hash text primary key, kind text not null, client_id text not null, user_id int not null references users on delete cascade, data jsonb not null, expires_at timestamptz not null);
with p as (insert into pipelines(name) values('Asosiy sotuv') returning id)
insert into stages(pipeline_id,name,position,kind) select p.id,v.n,v.i,v.k from p, (values('Yangi',0,'open'),('Suhbatda',1,'open'),('Taklif',2,'open'),('Toʻlovda',3,'pay'),('Oʻquvchi',4,'won'),('Rad etdi',5,'lost')) v(n,i,k);
`, `
create table notifications(id bigserial primary key, user_id int not null references users on delete cascade, kind text not null, title text not null, body text not null default '', link text not null default '', key text, read_at timestamptz, tg_at timestamptz, created_at timestamptz not null default now(), unique(user_id,key));
create index notifications_user on notifications(user_id,id desc);
alter table users add tg_on boolean not null default true;
alter table sessions add id serial, add agent text not null default '', add seen_at timestamptz not null default now();
alter table leads add lost_reason text, add price bigint check(price>0);
alter table calls add summary text, add tries int not null default 0;
alter table integrations add last_error text, add error_at timestamptz;
create table certificates(code text primary key, user_id int not null references users on delete cascade, course_id int not null references courses, name text not null, issued_at timestamptz not null default now(), unique(user_id,course_id));
`, `
create table files(id uuid primary key, name text not null, mime text not null, size bigint not null, user_id int references users on delete set null, message_id bigint references messages on delete cascade, submission_id int references submissions on delete cascade, created_at timestamptz not null default now());
create index files_message on files(message_id); create index files_submission on files(submission_id);
alter table notifications add push_at timestamptz;
create table push_subs(endpoint text primary key, user_id int not null references users on delete cascade, session_hash text not null references sessions on delete cascade, keys jsonb not null, created_at timestamptz not null default now());
create table uzum_tx(id text primary key, order_id int not null references orders, amount bigint not null, state text not null default 'CREATED', create_time bigint not null, confirm_time bigint, reverse_time bigint);
create table backed(name text primary key, at timestamptz not null default now());
`, `
alter table courses add about text not null default '';
alter table lessons add task_days int not null default 0 check(task_days>=0);
alter table submissions add score int check(score between 0 and 100);
alter table files add lesson_id int references lessons on delete cascade;
create index files_lesson on files(lesson_id) where lesson_id is not null;
create table groups(id serial primary key, course_id int not null references courses on delete cascade, title text not null, curator_id int references users on delete set null, starts_on date, active boolean not null default true, created_at timestamptz not null default now());
alter table enrollments add group_id int references groups on delete set null;
create index enrollments_group on enrollments(group_id);
create table meetings(id serial primary key, group_id int not null references groups on delete cascade, title text not null, starts_at timestamptz not null, minutes int not null default 90, url text not null default '');
create index meetings_at on meetings(starts_at); create index meetings_group on meetings(group_id);
create table attendance(meeting_id int not null references meetings on delete cascade, user_id int not null references users on delete cascade, status text not null check(status in ('yes','late','no')), primary key(meeting_id,user_id));
create table posts(id serial primary key, course_id int not null references courses on delete cascade, group_id int references groups on delete cascade, title text not null, body text not null default '', user_id int references users on delete set null, created_at timestamptz not null default now());
create table exams(id serial primary key, module_id int not null references modules on delete cascade, title text not null, questions jsonb not null, pass int not null default 70, minutes int not null default 0, attempts int not null default 0, published boolean not null default false, created_at timestamptz not null default now());
create table tries(id serial primary key, exam_id int not null references exams on delete cascade, user_id int not null references users on delete cascade, questions jsonb not null, answers jsonb, score int, passed boolean, started_at timestamptz not null default now(), finished_at timestamptz);
create unique index tries_open on tries(exam_id,user_id) where finished_at is null; create index tries_user on tries(user_id,exam_id);
create table surveys(id serial primary key, course_id int not null references courses on delete cascade, title text not null, questions jsonb not null, anon boolean not null default false, active boolean not null default true, created_at timestamptz not null default now());
create table survey_answers(survey_id int not null references surveys on delete cascade, user_id int not null references users on delete cascade, answers jsonb not null, created_at timestamptz not null default now(), primary key(survey_id,user_id));
create table ratings(user_id int not null references users on delete cascade, lesson_id int not null references lessons on delete cascade, stars int not null check(stars between 1 and 5), note text not null default '', created_at timestamptz not null default now(), primary key(user_id,lesson_id));
alter table users add plan bigint not null default 0 check(plan>=0);
alter table fields add from_stage int references stages on delete set null;
create table tasks(id serial primary key, lead_id int not null references leads on delete cascade, user_id int references users on delete set null, kind text not null, body text not null default '', due_at timestamptz not null, done_at timestamptz, result text, created_by int references users on delete set null, created_at timestamptz not null default now());
create index tasks_open on tasks(due_at) where done_at is null; create index tasks_lead on tasks(lead_id);
create table stage_log(id bigserial primary key, lead_id int not null references leads on delete cascade, stage_id int not null references stages on delete cascade, at timestamptz not null default now());
create index stage_log_lead on stage_log(lead_id);
insert into stage_log(lead_id,stage_id,at) select id,stage_id,created_at from leads;
create table templates(id serial primary key, title text not null, body text not null);
create table views(id serial primary key, user_id int not null references users on delete cascade, name text not null, query jsonb not null);
create table broadcasts(id serial primary key, body text not null, user_id int references users on delete set null, created_at timestamptz not null default now());
create table broadcast_items(broadcast_id int not null references broadcasts on delete cascade, lead_id int not null references leads on delete cascade, status text not null default 'wait' check(status in ('wait','ok','error')), error text, primary key(broadcast_id,lead_id));
create index broadcast_wait on broadcast_items(broadcast_id,lead_id) where status='wait';
`,`
alter table users drop constraint users_role_check;
alter table users add constraint users_role_check check(role in ('founder','head','seller','curator','student'));
create table bots(id serial primary key, name text not null, start text not null default 'new' check(start in ('new','word')), word text not null default '', active boolean not null default true, nodes jsonb not null, created_at timestamptz not null default now());
create table bot_runs(id bigserial primary key, bot_id int not null references bots on delete cascade, lead_id int not null references leads on delete cascade, node text not null, answers jsonb not null default '[]', miss int not null default 0, status text not null default 'on' check(status in ('on','done','left','stop','error')), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create unique index bot_runs_on on bot_runs(lead_id) where status='on'; create index bot_runs_bot on bot_runs(bot_id);
create table doc_templates(id serial primary key, title text not null, body text not null);
create table docs(id serial primary key, lead_id int not null references leads on delete cascade, template_id int references doc_templates on delete set null, year int not null, n int not null, title text not null, body text not null, data jsonb not null, token text not null unique, created_by int references users on delete set null, created_at timestamptz not null default now(), unique(year,n));
create index docs_lead on docs(lead_id);
`,`
alter table tasks add ext text unique;
create index calls_at on calls(created_at);
create index leads_wait on leads(waiting_since) where waiting_since is not null; create index leads_next on leads(next_at) where next_at is not null;
`,`
alter table calls add transcript text, add checks jsonb, add score int;
alter table leads add nudge smallint not null default 0, add nudge_for timestamptz, add nudge_at timestamptz, add owner_at timestamptz not null default now();
update leads set owner_at=created_at;
create function lead_owner_at() returns trigger language plpgsql as $f$ begin new.owner_at=now(); return new; end $f$;
create trigger lead_owner_at before update of owner_id on leads for each row when (old.owner_id is distinct from new.owner_id) execute function lead_owner_at();
create table coach(user_id int not null references users on delete cascade, week date not null, data jsonb, tries int not null default 0, at timestamptz not null default now(), primary key(user_id,week));
`,`alter table pipelines add archived boolean not null default false;`,`
create table videos(id text primary key, lesson_id int references lessons on delete set null, state text not null default 'new' check(state in ('new','work','ready','bad')), seconds int not null default 0, error text, created_at timestamptz not null default now());
insert into videos(id,lesson_id) select video->>'id',id from lessons where video->>'provider'='file';
alter table play_sessions add video text;
alter table courses add seq boolean not null default false, add free boolean not null default false, add category text not null default '';
alter table modules add opens_at timestamptz, add bonus boolean not null default false;
alter table lessons add blocks jsonb not null default '[]', add practice jsonb not null default '[]', add points int not null default 20 check(points between 0 and 1000), add task_points int not null default 50 check(task_points between 0 and 1000), add task_due timestamptz;
alter table exams add opts jsonb not null default '{}', add required boolean not null default true, add points int not null default 50 check(points between 0 and 1000);
alter table tries add counted boolean not null default true;
alter table surveys add required boolean not null default false;
alter table files add exam_id int references exams on delete set null;
alter table submissions add reviewed_at timestamptz;
alter table ratings add reply text not null default '';
create table changes(id serial primary key, kind text not null check(kind in ('lesson','exam','course')), ref int not null, title text not null, before jsonb, via text not null, created_at timestamptz not null default now(), undone_at timestamptz);
create table collections(id serial primary key, title text not null, course_ids int[] not null default '{}', created_at timestamptz not null default now());
`,`alter table videos add playlist text;`];

export async function migrate() {
  await tx(async () => {
    await q('select pg_advisory_xact_lock(7421)');
    await q('create table if not exists migrations(id int primary key)');
    const done = (await q('select id from migrations')).map(r => r.id);
    for (const [i, sql] of MIGRATIONS.entries()) if (!done.includes(i)) { await q(sql); await q('insert into migrations values($1)', [i]); }
  });
}
