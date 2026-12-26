import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { database, publicDatabase } from '../../../lib/supabase';
import { failure, handleError, queryResponse, success } from '../../../lib/response';

const NATIVE_ORIGINS = new Set(['https://localhost', 'capacitor://localhost']);

function isAllowedOrigin(origin: string | null, apiOrigin: string) {
  if (!origin) return false;
  return origin === apiOrigin || NATIVE_ORIGINS.has(origin);
}

function withCors(request: NextRequest, response: NextResponse) {
  const origin = request.headers.get('origin');
  const apiOrigin = new URL(process.env.MINDLOOP_API_ORIGIN ?? request.nextUrl.origin).origin;
  if (isAllowedOrigin(origin, apiOrigin) && origin) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    response.headers.set('Vary', 'Origin');
  }
  return response;
}

export async function OPTIONS(request: NextRequest) {
  return withCors(request, new NextResponse(null, { status: 204 }));
}

type Context = { params: Promise<{ segments: string[] }> };
const game = z.enum([
  'math',
  'visual',
  'pattern',
  'color',
  'recall',
  'odd',
  'match',
  'logic',
  'reaction',
  'word',
  'trivia',
  'advanced',
]);
const difficulty = z.coerce.number().int().min(1).max(3);
const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.]{2,24}$/, 'Use 2–24 letters, numbers, dots, or underscores.');
const id = z.uuid();
const profile = z.object({
  username,
  avatar: z.enum(['orbit', 'bolt', 'pixel', 'moon', 'echo', 'comet', 'ghost', 'tempo']),
  displayName: z.string().trim().min(1).max(50),
  bio: z.string().trim().max(160).default(''),
  discoverable: z.boolean().default(true),
});
const requestForGame = z.object({ game, difficulty, requestId: id });
const stake = requestForGame.extend({
  username,
  stake: z.number().int().min(1).max(1_073_741_823),
});
const customBanner = z.object({
  primary: z.string().regex(/^#[0-9a-f]{6}$/i),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
  pattern: z.enum(['grid', 'dots', 'waves', 'diagonal', 'rings']),
});
const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function GET(request: NextRequest, context: Context) {
  return withCors(request, await handleGet(request, context));
}

async function handleGet(request: NextRequest, { params }: Context) {
  const path = (await params).segments.join('/');
  const query = request.nextUrl.searchParams;
  try {
    if (path === 'health') return success({ status: 'ok' });
    if (path === 'games') {
      return queryResponse(
        await publicDatabase().from('games').select('*').order('category').order('name'),
        'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
      );
    }
    if (path === 'practice') {
      return queryResponse(
        await publicDatabase().rpc('practice_pack', {
          p_game: game.parse(query.get('game')),
          p_difficulty: difficulty.parse(query.get('difficulty')),
        }),
        'public, max-age=15, s-maxage=30, stale-while-revalidate=60',
      );
    }
    if (path === 'leaderboard') {
      const range = z
        .enum(['daily', 'weekly', 'all'])
        .default('daily')
        .parse(query.get('range') ?? undefined);
      const rawGame = query.get('game');
      const parsedGame = rawGame ? game.parse(rawGame) : null;
      const client = await database().catch(() => publicDatabase());
      return queryResponse(
        await client.rpc('leaderboard', { p_range: range, p_game: parsedGame }),
        'private, max-age=10',
      );
    }
    if (path === 'profiles') {
      const target = username.parse(query.get('username'));
      const client = await database().catch(() => publicDatabase());
      return queryResponse(await client.rpc('public_profile', { p_username: target }));
    }
    if (path === 'daily') {
      const rawDay = query.get('day');
      const client = await database().catch(() => publicDatabase());
      return queryResponse(
        await client.rpc('daily_status', { p_day: rawDay ? dayString.parse(rawDay) : null }),
      );
    }
    if (path === 'feed') {
      const tab = z
        .enum(['all', 'following', 'saved'])
        .default('all')
        .parse(query.get('tab') ?? undefined);
      const client = await database().catch(() => publicDatabase());
      return queryResponse(await client.rpc('feed_list', { p_tab: tab }));
    }
    if (path === 'traps') {
      const tab = z
        .enum(['all', 'following', 'bounty'])
        .default('all')
        .parse(query.get('tab') ?? undefined);
      const client = await database().catch(() => publicDatabase());
      return queryResponse(await client.rpc('list_brain_traps', { p_tab: tab }));
    }
    const db = await database();
    switch (path) {
      case 'me':
        return queryResponse(await db.rpc('player_snapshot'));
      case 'players': {
        const q = query.get('q');
        if (q !== null) {
          return queryResponse(await db.rpc('search_players', { p_query: q.slice(0, 40) }));
        }
        return queryResponse(
          await db.rpc('find_player', { p_username: username.parse(query.get('username')) }),
        );
      }
      case 'notifications':
        return queryResponse(
          await db
            .from('notifications')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(40),
        );
      case 'wallet':
        return queryResponse(
          await db
            .from('ledger_entries')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(40),
        );
      case 'competitions': {
        const room = query.get('id');
        return room
          ? queryResponse(await db.rpc('competition_detail', { p_id: id.parse(room) }))
          : queryResponse(await db.rpc('competition_list'));
      }
      case 'shop':
        return queryResponse(await db.rpc('shop_state'));
      case 'achievements':
        return queryResponse(await db.rpc('my_achievements'));
      case 'preferences':
        return queryResponse(await db.rpc('get_preferences'));
      case 'rooms': {
        const roomId = query.get('id');
        return roomId
          ? queryResponse(await db.rpc('race_room_detail', { p_room: id.parse(roomId) }))
          : queryResponse(await db.rpc('list_race_rooms'));
      }
      default:
        return failure(404, 'Endpoint not found.');
    }
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: NextRequest, context: Context) {
  return withCors(request, await handlePost(request, context));
}

async function handlePost(request: NextRequest, { params }: Context) {
  const path = (await params).segments.join('/');
  const origin = request.headers.get('origin');
  const apiOrigin = new URL(process.env.MINDLOOP_API_ORIGIN ?? request.nextUrl.origin).origin;
  if (origin && !isAllowedOrigin(origin, apiOrigin)) {
    return failure(403, 'Request origin is not allowed.');
  }
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return failure(415, 'Send an application/json request.');
  }
  try {
    const data: unknown = await request.json();
    const db = await database();
    switch (path) {
      case 'auth/logout': {
        const { error } = await db.auth.signOut({ scope: 'local' });
        return error ? failure(401, 'Unable to sign out.') : success(null);
      }
      case 'profile': {
        const input = profile.parse(data);
        return queryResponse(
          await db.rpc('save_profile', {
            p_username: input.username,
            p_avatar: input.avatar,
            p_display_name: input.displayName,
            p_bio: input.bio,
            p_discoverable: input.discoverable,
          }),
        );
      }
      case 'streak-goal': {
        const input = z.object({ goal: z.number().int() }).parse(data);
        return queryResponse(await db.rpc('set_streak_goal', { p_goal: input.goal }));
      }
      case 'streak-shield': {
        const input = z.object({ day: dayString.optional() }).parse(data);
        return queryResponse(await db.rpc('activate_streak_shield', { p_day: input.day ?? null }));
      }
      case 'rounds/start':
      case 'competitions/duel': {
        const input = requestForGame.parse(data);
        return queryResponse(
          await db.rpc(path === 'rounds/start' ? 'start_scored_practice' : 'queue_duel', {
            p_game: input.game,
            p_difficulty: input.difficulty,
            p_request: input.requestId,
          }),
        );
      }
      case 'rounds/submit': {
        const input = z
          .object({
            roundId: id,
            answer: z.union([
              z.string().min(1).max(240),
              z.number().int().nonnegative(),
              z.array(z.number().int().min(0).max(63)).min(1).max(64),
            ]),
          })
          .parse(data);
        return queryResponse(
          await db.rpc('submit_round', { p_round: input.roundId, p_answer: input.answer }),
        );
      }
      case 'competitions/stake': {
        const input = stake.parse(data);
        return queryResponse(
          await db.rpc('invite_stake', {
            p_username: input.username,
            p_game: input.game,
            p_difficulty: input.difficulty,
            p_stake: input.stake,
            p_request: input.requestId,
          }),
        );
      }
      case 'competitions/respond': {
        const input = z.object({ id, action: z.enum(['accept', 'cancel', 'refresh']) }).parse(data);
        return queryResponse(
          await db.rpc('competition_action', { p_id: input.id, p_action: input.action }),
        );
      }
      case 'notifications/read': {
        const input = z.object({ id }).parse(data);
        return queryResponse(await db.rpc('mark_notification', { p_id: input.id }));
      }
      case 'daily/complete': {
        const input = z
          .object({
            day: dayString,
            score: z.number().int().nonnegative(),
            accuracy: z.number().int().min(0).max(100),
            elapsedMs: z.number().int().nonnegative(),
            rounds: z.number().int().positive(),
          })
          .parse(data);
        return queryResponse(
          await db.rpc('complete_daily_run', {
            p_day: input.day,
            p_score: input.score,
            p_accuracy: input.accuracy,
            p_elapsed_ms: input.elapsedMs,
            p_rounds: input.rounds,
          }),
        );
      }
      case 'boss/complete': {
        const input = z
          .object({ score: z.number().int().nonnegative(), requestId: id })
          .parse(data);
        return queryResponse(
          await db.rpc('complete_boss', { p_score: input.score, p_request: input.requestId }),
        );
      }
      case 'shop/purchase': {
        const input = z.object({ itemId: z.string().min(1).max(40), requestId: id }).parse(data);
        return queryResponse(
          await db.rpc('purchase_item', { p_item_id: input.itemId, p_request: input.requestId }),
        );
      }
      case 'shop/equip': {
        const input = z
          .object({
            banner: z.string().min(1).max(40).nullable().optional(),
            customBanner: customBanner.nullable().optional(),
            pet: z.string().min(1).max(40).nullable().optional(),
          })
          .parse(data);
        return queryResponse(
          await db.rpc('equip_cosmetic', {
            p_banner: input.banner ?? null,
            p_custom_banner: input.customBanner ?? null,
            p_pet: input.pet ?? null,
          }),
        );
      }
      case 'social/follow': {
        const input = z.object({ username }).parse(data);
        return queryResponse(await db.rpc('toggle_follow', { p_username: input.username }));
      }
      case 'feed/post': {
        const input = z
          .object({
            title: z.string().trim().min(1).max(80),
            caption: z.string().trim().max(280).default(''),
            tag: z.string().trim().min(1).max(32).default('MILESTONE'),
            value: z.string().trim().max(16).default('★'),
            unit: z.string().trim().max(40).default(''),
            tone: z.string().trim().max(24).default('mint'),
          })
          .parse(data);
        return queryResponse(
          await db.rpc('create_post', {
            p_title: input.title,
            p_caption: input.caption,
            p_tag: input.tag,
            p_value: input.value,
            p_unit: input.unit,
            p_tone: input.tone,
          }),
        );
      }
      case 'feed/like': {
        const input = z.object({ postId: id }).parse(data);
        return queryResponse(await db.rpc('toggle_like', { p_post: input.postId }));
      }
      case 'feed/save': {
        const input = z.object({ postId: id }).parse(data);
        return queryResponse(await db.rpc('toggle_save', { p_post: input.postId }));
      }
      case 'feed/comment': {
        const input = z.object({ postId: id, body: z.string().trim().min(1).max(240) }).parse(data);
        return queryResponse(
          await db.rpc('add_comment', { p_post: input.postId, p_body: input.body }),
        );
      }
      case 'preferences': {
        const input = z.record(z.string(), z.unknown()).parse(data);
        return queryResponse(await db.rpc('save_preferences', { p_data: input }));
      }
      case 'traps': {
        const input = z
          .object({
            kind: z.enum(['math', 'odd', 'visual']),
            title: z.string().trim().min(1).max(80),
            prompt: z.string().trim().min(1).max(180),
            payload: z.record(z.string(), z.unknown()),
            answer: z.union([
              z.string().min(1).max(80),
              z.number().int().min(0).max(24),
              z.array(z.number().int().min(0).max(24)).min(1).max(25),
            ]),
            timeLimitMs: z.number().int().min(3000).max(60000).default(8000),
            bountyPool: z.number().int().min(0).max(10000).default(0),
            maxWinners: z.number().int().min(1).max(20).default(5),
          })
          .parse(data);
        return queryResponse(
          await db.rpc('create_brain_trap', {
            p_kind: input.kind,
            p_title: input.title,
            p_prompt: input.prompt,
            p_payload: input.payload,
            p_answer: input.answer,
            p_time_limit_ms: input.timeLimitMs,
            p_bounty_pool: input.bountyPool,
            p_max_winners: input.maxWinners,
          }),
        );
      }
      case 'traps/attempt': {
        const input = z
          .object({
            trapId: id,
            answer: z.union([
              z.string().min(1).max(80),
              z.number().int().min(0).max(24),
              z.array(z.number().int().min(0).max(24)).min(1).max(25),
            ]),
            elapsedMs: z.number().int().min(0).max(300000),
          })
          .parse(data);
        return queryResponse(
          await db.rpc('attempt_brain_trap', {
            p_trap: input.trapId,
            p_answer: input.answer,
            p_elapsed_ms: input.elapsedMs,
          }),
        );
      }
      case 'rooms': {
        const input = z
          .object({ totalGames: z.number().int().min(5).max(30).default(30) })
          .parse(data);
        return queryResponse(await db.rpc('create_race_room', { p_total_games: input.totalGames }));
      }
      case 'rooms/join': {
        const input = z.object({ code: z.string().trim().min(4).max(8) }).parse(data);
        return queryResponse(await db.rpc('join_race_room', { p_code: input.code }));
      }
      case 'rooms/start': {
        const input = z.object({ roomId: id }).parse(data);
        return queryResponse(await db.rpc('start_race_room', { p_room: input.roomId }));
      }
      case 'rooms/leave': {
        const input = z.object({ roomId: id }).parse(data);
        return queryResponse(await db.rpc('leave_race_room', { p_room: input.roomId }));
      }
      case 'rooms/progress': {
        const input = z
          .object({
            roomId: id,
            progress: z.number().int().min(0).max(30),
            correct: z.number().int().min(0).max(30),
            score: z.number().int().min(0),
            elapsedMs: z.number().int().min(0),
            finished: z.boolean().default(false),
          })
          .parse(data);
        return queryResponse(
          await db.rpc('update_race_progress', {
            p_room: input.roomId,
            p_progress: input.progress,
            p_correct: input.correct,
            p_score: input.score,
            p_elapsed_ms: input.elapsedMs,
            p_finished: input.finished,
          }),
        );
      }
      default:
        return failure(404, 'Endpoint not found.');
    }
  } catch (error) {
    return handleError(error);
  }
}
