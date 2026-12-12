import { describe, expect, it } from 'vitest';
import { parseHash } from './router';

describe('parseHash', () => {
  it('trennt Pfad und Parameter', () => {
    expect(parseHash('#/cv?job=abc123')).toEqual({ path: '/cv', params: { job: 'abc123' } });
    expect(parseHash('#/jobs')).toEqual({ path: '/jobs', params: {} });
    expect(parseHash('')).toEqual({ path: '/', params: {} });
  });
});
