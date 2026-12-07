import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { onRequestGet } from '../../functions/api/spaces';

describe('public space map data', () => {
  it('returns demo locations and published real spaces, but hides unpublished real spaces', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec(readFileSync('migrations/0001_init.sql', 'utf8'));
    db.exec(`INSERT INTO spaces (
      id,name,provider_type,provider_name,region_id,region_name,address,lat,lng,open_time,close_time,total_seats,is_demo,is_published
    ) VALUES
      ('real-public','Real','community','Provider','region','Region','Address',35,137,'15:00','21:00',4,0,1),
      ('demo-private','Demo','community','Fictional','region','Region','Sample location',35,137,'15:00','21:00',4,1,0),
      ('real-private','Private','community','Provider','region','Region','Address',35,137,'15:00','21:00',4,0,0)`);

    const adapter = {
      prepare: (sql: string) => ({
        bind: (...args: unknown[]) => ({
          all: async () => ({ results: db.prepare(sql).all(...args as never[]) }),
        }),
      }),
    };
    const response = await onRequestGet({
      request: new Request('https://example.test/api/spaces'),
      env: { DB: adapter },
    } as never);
    const data = await response.json() as { spaces: Array<{ id: string; isDemo: boolean }> };

    expect(data.spaces.map((space) => space.id)).toEqual(['real-public', 'demo-private']);
    expect(data.spaces.find((space) => space.id === 'demo-private')?.isDemo).toBe(true);
    db.close();
  });
});
