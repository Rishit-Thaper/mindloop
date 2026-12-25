import { NextRequest } from 'next/server';
import { z } from 'zod';
import { database, publicDatabase } from '../../../lib/supabase';
import { failure, handleError, queryResponse, success } from '../../../lib/response';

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

export async function GET(request: NextRequest, { params }: Context) {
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
    const db = await database();
    switch (path) {
      case 'me':
        return queryResponse(await db.rpc('player_snapshot'));
      case 'players':
        return queryResponse(
          await db.rpc('find_player', { p_username: username.parse(query.get('username')) }),
        );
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
      default:
        return failure(404, 'Endpoint not found.');
    }
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  const path = (await params).segments.join('/');
  const origin = request.headers.get('origin');
  const apiOrigin = new URL(process.env.MINDLOOP_API_ORIGIN ?? request.nextUrl.origin).origin;
  if (origin && origin !== apiOrigin) {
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
      default:
        return failure(404, 'Endpoint not found.');
    }
  } catch (error) {
    return handleError(error);
  }
}
