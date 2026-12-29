import { supabase } from '@/lib/db/client';
import { createThread } from '@/lib/db/threads';
import { addMessage } from '@/lib/db/messages';

jest.mock('@/lib/db/client', () => ({ supabase: { from: jest.fn() } }));

describe('Offline inserts', () => {
  const insert = jest.fn();
  const single = jest.fn();
  const maybeSingle = jest.fn();
  const eq = jest.fn();
  const query = {
    insert, single, maybeSingle, eq,
    select: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
  };
  const chat = { id: 'local-chat', owner_id: 'me', title: 'Ideas', created_at: '2026-01-01' };
  const message = { role: 'user' as const, content: 'hello', ts: 100 };
  const conflict = { code: '23505' };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(supabase.from).mockReturnValue(query as never);
    insert.mockReturnValue(query);
    eq.mockReturnValue(query);
  });

  it('keeps normal online chat ids database-generated', async () => {
    single.mockResolvedValueOnce({ data: chat });
    await createThread({ userId: 'me' });
    expect(insert.mock.calls[0][0]).not.toHaveProperty('id');
  });

  it('recovers an existing owned chat when the initial message still needs inserting', async () => {
    single.mockResolvedValueOnce({ error: conflict })
      .mockResolvedValueOnce({ data: { ...message, id: 'first', created_at: '2026-01-01' } });
    maybeSingle.mockResolvedValueOnce({ data: chat });
    const thread = await createThread({
      userId: 'me', id: chat.id, initialMessageId: 'first', initialMessage: message,
    });
    expect(thread.id).toBe(chat.id);
    expect(insert.mock.calls[0][0]).toMatchObject({ id: chat.id, owner_id: 'me' });
    expect(eq).toHaveBeenCalledWith('id', chat.id);
    expect(eq).toHaveBeenCalledWith('owner_id', 'me');
    expect(insert.mock.calls[1][0]).toMatchObject({ chat_id: chat.id, id: 'first', content: 'hello' });
  });

  it('checks owner and chat before accepting a repeated send', async () => {
    single.mockResolvedValueOnce({ error: conflict });
    maybeSingle.mockResolvedValueOnce({ data: { id: 'item' } });
    await addMessage({ userId: 'me', chatId: chat.id, message, id: 'item' });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'item', chat_id: chat.id }));
    expect(eq.mock.calls.slice(0, 3)).toEqual([['id', 'item'], ['owner_id', 'me'], ['chat_id', chat.id]]);
  });

  it('keeps an unmatched duplicate as a failed operation', async () => {
    single.mockResolvedValueOnce({ error: conflict });
    maybeSingle.mockResolvedValueOnce({ data: null });
    await expect(addMessage({ userId: 'me', chatId: chat.id, message, id: 'item' }))
      .rejects.toEqual(conflict);
    expect(query.update).not.toHaveBeenCalled();
  });

  it('propagates other database failures without a lookup', async () => {
    const error = { code: '42501' };
    single.mockResolvedValueOnce({ error });
    await expect(createThread({ userId: 'me', id: 'local' })).rejects.toEqual(error);
    expect(maybeSingle).not.toHaveBeenCalled();
  });
});
