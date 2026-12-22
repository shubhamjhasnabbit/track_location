// Runs the real schema on a local Postgres with two separate families.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, afterEach, describe, expect, test } from 'vitest';

const id = n => `00000000-0000-4000-8000-00000000000${n}`;
const [ASHA, RAVI, KID, OTHER, STRANGER] = [1, 2, 3, 4, 5].map(id);
let db, home, otherHome, code;

// Run one query as a signed-in person, the way Supabase does.
async function as(user, sql, params = [], role = 'authenticated') {
  await db.exec('savepoint q');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? '']);
    await db.exec(`set local role ${role}`);
    const { rows } = await db.query(sql, params);
    await db.exec('reset role; release savepoint q');
    return rows;
  } catch (e) {
    await db.exec('rollback to savepoint q; reset role');
    throw e;
  }
}
const call = async (user, fn, ...args) =>
  (await as(user, `select * from public.${fn}(${args.map((_, i) => `$${i + 1}`)})`, args))[0]?.[fn];
const count = async (user, table) => (await as(user, `select * from public.${table}`)).length;
const join = async (user) => {
  await call(user, 'request_join', code);
  await call(ASHA, 'approve_member', home, user);
};

beforeAll(async () => {
  db = new PGlite();
  // Stand-ins for what Supabase provides, including its default grants.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create publication supabase_realtime;`);
  for (const file of ['001_schema', '003_withdraw_child_consent', '004_leave_group', '005_group_kind', '006_invite_status', '007_share_requests']) { // 002 needs pg_cron, which only Supabase has
    await db.exec(readFileSync(`supabase/migrations/${file}.sql`, 'utf8'));
  }
});

beforeEach(async () => {
  await db.exec('begin');
  for (const [u, name, child] of [[ASHA, 'Asha'], [RAVI, 'Ravi'], [KID, 'Kid', true], [OTHER, 'Other'], [STRANGER, 'Stranger']]) {
    await db.query('insert into auth.users values ($1, $2)', [u, { display_name: name, is_child: !!child }]);
  }
  home = await call(ASHA, 'create_group', 'Home');
  otherHome = await call(OTHER, 'create_group', 'Other family');
  code = await call(ASHA, 'create_invite', home);
});
afterEach(() => db.exec('rollback'));

describe('families are separate', () => {
  test('neither family sees anything of the other', async () => {
    for (const [u, g] of [[ASHA, home], [OTHER, otherHome]]) {
      await call(u, 'set_sharing', g, true);
      expect(await call(u, 'share_location', 12.97, 77.59)).toBe(1);
    }
    for (const u of [ASHA, OTHER]) {
      for (const t of ['profiles', 'groups', 'group_members', 'live_positions', 'locations']) {
        expect([t, await count(u, t)]).toEqual([t, 1]);
      }
    }
    expect(await count(OTHER, 'invites')).toBe(0);
  });

  test('an admin has no power in another group', async () => {
    await expect(call(OTHER, 'create_invite', home)).rejects.toThrow('Only a group admin');
    await expect(call(OTHER, 'remove_member', home, ASHA)).rejects.toThrow('Only a group admin');
    await expect(call(OTHER, 'approve_member', home, OTHER)).rejects.toThrow('Only a group admin');
  });

  test('people who are not signed in get nothing', async () => {
    await expect(as(null, 'select * from public.profiles', [], 'anon')).rejects.toThrow('permission denied');
    await expect(as(null, 'select public.preview_invite($1)', [code], 'anon')).rejects.toThrow('permission denied');
  });

  test('tables cannot be written directly', async () => {
    await expect(as(OTHER, `insert into public.group_members (group_id, user_id, status) values ($1, $2, 'active')`, [home, OTHER])).rejects.toThrow('permission denied');
    await expect(as(ASHA, 'update public.group_members set sharing = true')).rejects.toThrow('permission denied');
    await expect(as(KID, 'update public.profiles set is_child = false')).rejects.toThrow('permission denied');
    await as(ASHA, `update public.profiles set display_name = 'X'`);
    expect((await as(OTHER, 'select display_name from public.profiles'))[0].display_name).toBe('Other');
  });

  test('internal functions are not callable', async () => {
    await expect(as(ASHA, 'select private.delete_old_locations()')).rejects.toThrow('permission denied');
  });
});

describe('group types', () => {
  test('family by default, friends if chosen, and only an admin can change it', async () => {
    const trip = await call(RAVI, 'create_group', 'Trip', 'friends');
    expect(await as(RAVI, 'select kind from public.groups where id = $1', [trip])).toEqual([{ kind: 'friends' }]);
    expect(await as(ASHA, 'select kind from public.groups')).toEqual([{ kind: 'family' }]);
    await call(ASHA, 'set_group_kind', home, 'friends');
    expect(await as(ASHA, 'select kind from public.groups')).toEqual([{ kind: 'friends' }]);
    await expect(call(RAVI, 'set_group_kind', home, 'family')).rejects.toThrow('Only a group admin');
    await expect(call(ASHA, 'set_group_kind', home, 'work')).rejects.toThrow('check constraint');
    await expect(as(null, `select public.create_group('X')`, [], 'anon')).rejects.toThrow('permission denied');
  });
});

describe('joining', () => {
  test('an invited person sees only names until an admin approves', async () => {
    await call(ASHA, 'set_sharing', home, true);
    await call(ASHA, 'share_location', 12.97, 77.59);
    expect(await as(RAVI, 'select * from public.preview_invite($1)', [code.toLowerCase()])).toEqual([{ group_name: 'Home', member_names: ['Asha'] }]);
    await call(RAVI, 'request_join', code);
    expect(await count(RAVI, 'live_positions')).toBe(0);
    expect(await count(RAVI, 'groups')).toBe(0);
    await expect(call(RAVI, 'approve_member', home, RAVI)).rejects.toThrow('Only a group admin');
    await expect(call(RAVI, 'set_sharing', home, true)).rejects.toThrow('not in this group');
    await call(ASHA, 'approve_member', home, RAVI);
    expect(await count(RAVI, 'live_positions')).toBe(1);
    expect(await count(RAVI, 'invites')).toBe(0);
  });

  test('an invite knows whether I am already in the group', async () => {
    const mine = (u) => as(u, 'select * from public.my_invite_status($1)', [code]);
    expect(await mine(ASHA)).toEqual([{ group_id: home, status: 'active' }]);
    expect(await mine(RAVI)).toEqual([]);
    await call(RAVI, 'request_join', code);
    expect(await mine(RAVI)).toEqual([{ group_id: home, status: 'pending' }]);
    expect(await mine(OTHER)).toEqual([]);
    await expect(as(null, 'select * from public.my_invite_status($1)', [code], 'anon')).rejects.toThrow('permission denied');
  });

  test('cancelled and expired invites stop working', async () => {
    const [{ id: invite }] = await as(ASHA, 'select id from public.invites');
    await call(ASHA, 'revoke_invite', invite);
    await expect(call(RAVI, 'request_join', code)).rejects.toThrow('not valid');
    code = await call(ASHA, 'create_invite', home);
    await db.query(`update public.invites set expires_at = now() - interval '1 minute'`);
    await expect(call(RAVI, 'request_join', code)).rejects.toThrow('not valid');
  });

  test('one person can be in two groups and share with only one', async () => {
    await join(OTHER);
    await call(OTHER, 'set_sharing', home, true);
    expect(await call(OTHER, 'share_location', 12.97, 77.59)).toBe(1);
    expect((await as(OTHER, 'select group_id from public.locations'))).toEqual([{ group_id: home }]);
  });
});

describe('sharing', () => {
  test('is off until chosen, and stopping removes the live marker', async () => {
    await join(RAVI);
    expect(await call(RAVI, 'share_location', 12.97, 77.59)).toBe(0);
    await call(RAVI, 'set_sharing', home, true);
    await call(RAVI, 'share_location', 12.97, 77.59);
    expect(await count(ASHA, 'live_positions')).toBe(1);
    await call(RAVI, 'set_sharing', home, false);
    expect(await count(ASHA, 'live_positions')).toBe(0);
    expect(await call(RAVI, 'share_location', 13, 77.59)).toBe(0);
    expect(await count(ASHA, 'locations')).toBe(1);
  });

  test('a child needs a parent to confirm', async () => {
    await join(KID);
    await expect(call(KID, 'set_sharing', home, true)).rejects.toThrow('parent');
    await call(ASHA, 'set_role', home, KID, 'admin');
    await expect(call(KID, 'confirm_child_consent', home, KID)).rejects.toThrow('parent');
    await call(ASHA, 'confirm_child_consent', home, KID);
    await call(KID, 'set_sharing', home, true);
    expect(await call(KID, 'share_location', 12.97, 77.59)).toBe(1);
  });

  test('a parent can take back consent, which stops the child sharing', async () => {
    await join(KID); await join(RAVI);
    await call(ASHA, 'confirm_child_consent', home, KID);
    await call(KID, 'set_sharing', home, true);
    await call(KID, 'share_location', 12.97, 77.59);
    await expect(call(RAVI, 'withdraw_child_consent', home, KID)).rejects.toThrow('Only a group admin');
    await expect(call(ASHA, 'withdraw_child_consent', home, RAVI)).rejects.toThrow('not a child');
    await expect(as(null, 'select public.withdraw_child_consent($1, $2)', [home, KID], 'anon')).rejects.toThrow('permission denied');
    await call(ASHA, 'withdraw_child_consent', home, KID);
    expect(await count(ASHA, 'live_positions')).toBe(0);
    expect(await call(KID, 'share_location', 13, 77.59)).toBe(0);
    await expect(call(KID, 'set_sharing', home, true)).rejects.toThrow('parent');
  });

  test('asking everyone to share never turns sharing on', async () => {
    await join(RAVI);
    await call(RAVI, 'ask_to_share', home);
    expect(await as(ASHA, 'select requested_by from public.share_requests')).toEqual([{ requested_by: RAVI }]);
    expect(await as(ASHA, 'select sharing from public.group_members')).toEqual([{ sharing: false }, { sharing: false }]);
    await expect(call(ASHA, 'ask_to_share', home)).rejects.toThrow('a moment ago');
    await db.query(`update public.share_requests set created_at = now() - interval '2 minutes'`);
    await call(ASHA, 'ask_to_share', home);
    expect(await count(OTHER, 'share_requests')).toBe(0);
    await expect(call(OTHER, 'ask_to_share', home)).rejects.toThrow('not in this group');
    await expect(as(RAVI, 'delete from public.share_requests')).rejects.toThrow('permission denied');
    await expect(as(null, 'select public.ask_to_share($1)', [home], 'anon')).rejects.toThrow('permission denied');
  });

  test('history skips points that barely moved', async () => {
    await call(ASHA, 'set_sharing', home, true);
    for (const lat of [12.97, 12.97001, 12.98]) await call(ASHA, 'share_location', lat, 77.59);
    expect(await count(ASHA, 'locations')).toBe(2);
    expect((await as(ASHA, 'select lat from public.live_positions'))[0].lat).toBe(12.98);
  });

  test('history over 7 days old is hidden, then deleted', async () => {
    await call(ASHA, 'set_sharing', home, true);
    await call(ASHA, 'share_location', 12.97, 77.59);
    await db.query(`update public.locations set recorded_at = now() - interval '8 days'`);
    expect(await count(ASHA, 'locations')).toBe(0);
    await db.query('select private.delete_old_locations()');
    expect((await db.query('select * from public.locations')).rows).toHaveLength(0);
  });
});

describe('leaving', () => {
  test('a removed person loses access and their history goes', async () => {
    await join(RAVI);
    await call(RAVI, 'set_sharing', home, true);
    await call(RAVI, 'share_location', 12.97, 77.59);
    await call(ASHA, 'remove_member', home, RAVI);
    expect(await count(RAVI, 'groups')).toBe(0);
    expect(await count(ASHA, 'locations')).toBe(0);
  });

  test('the last admin must hand over first', async () => {
    await join(RAVI);
    await expect(call(ASHA, 'remove_member', home, ASHA)).rejects.toThrow('someone else an admin');
    await expect(call(ASHA, 'set_role', home, ASHA, 'member')).rejects.toThrow('someone else an admin');
    await call(ASHA, 'set_role', home, RAVI, 'admin');
    await call(ASHA, 'remove_member', home, ASHA);
    expect(await count(RAVI, 'group_members')).toBe(1);
  });

  test('an admin who leaves can choose the next admin', async () => {
    await join(RAVI); await join(KID);
    await expect(call(ASHA, 'leave_group', home, OTHER)).rejects.toThrow('Choose someone who is in this group');
    await expect(call(RAVI, 'leave_group', home, KID)).rejects.toThrow('Only a group admin');
    await expect(call(OTHER, 'leave_group', home)).rejects.toThrow('not in this group');
    await expect(as(null, 'select public.leave_group($1)', [home], 'anon')).rejects.toThrow('permission denied');
    await call(ASHA, 'leave_group', home, KID);
    expect(await as(RAVI, 'select user_id, role from public.group_members order by user_id'))
      .toEqual([{ user_id: RAVI, role: 'member' }, { user_id: KID, role: 'admin' }]);
  });

  test('if they choose nobody, the first adult who joined takes over', async () => {
    await join(KID); await join(STRANGER); await join(RAVI);
    for (const [u, day] of [[KID, 1], [STRANGER, 2], [RAVI, 3]]) {
      await db.query(`update public.group_members set created_at = now() + $2 * interval '1 day' where user_id = $1`, [u, day]);
    }
    await call(ASHA, 'leave_group', home);
    expect(await as(RAVI, `select user_id from public.group_members where role = 'admin'`)).toEqual([{ user_id: STRANGER }]);
  });

  test('nobody is promoted when an ordinary member or one of two admins leaves', async () => {
    await join(RAVI); await join(KID); await join(OTHER);
    await call(KID, 'leave_group', home);
    await call(ASHA, 'set_role', home, RAVI, 'admin');
    await call(ASHA, 'leave_group', home);
    expect(await as(RAVI, 'select role from public.group_members where user_id = $1 and group_id = $2', [OTHER, home])).toEqual([{ role: 'member' }]);
  });

  test('deleting an account removes its data and keeps the group running', async () => {
    await join(KID); await join(RAVI);
    await call(ASHA, 'delete_my_account');
    expect(await as(RAVI, 'select role from public.group_members where user_id = $1', [RAVI])).toEqual([{ role: 'admin' }]);
    expect((await db.query('select * from public.profiles where id = $1', [ASHA])).rows).toHaveLength(0);
    await call(OTHER, 'delete_my_account');
    expect((await db.query('select * from public.groups where id = $1', [otherHome])).rows).toHaveLength(0);
  });
});
