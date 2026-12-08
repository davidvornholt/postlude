import { describe, expect, it } from 'bun:test';

import {
  parseCommand,
  searchLimitDefault,
  splitShellWords,
  UsageError,
} from './command-line.ts';

const commandOf = (line: string) => {
  const words = splitShellWords(line);
  return words instanceof UsageError ? words : parseCommand(words);
};

describe('splitting a command line', () => {
  it('splits on runs of whitespace', () => {
    expect(splitShellWords('  day   get\t2026-10-09 ')).toEqual([
      'day',
      'get',
      '2026-10-09',
    ]);
  });

  it('keeps single-quoted text literal', () => {
    expect(splitShellWords(`search 'a "b" $c \\d'`)).toEqual([
      'search',
      'a "b" $c \\d',
    ]);
  });

  it('reads the quoting that bash @Q expansion produces', () => {
    expect(splitShellWords(`'search' 'it'\\''s late'`)).toEqual([
      'search',
      "it's late",
    ]);
  });

  it('unescapes only what a shell unescapes in double quotes', () => {
    expect(splitShellWords(`search "a \\"b\\" \\n \\$"`)).toEqual([
      'search',
      'a "b" \\n $',
    ]);
  });

  it('keeps an empty quoted word', () => {
    expect(splitShellWords(`search ''`)).toEqual(['search', '']);
  });

  it('expands nothing', () => {
    expect(splitShellWords('search $(id) `id` ~ *')).toEqual([
      'search',
      '$(id)',
      '`id`',
      '~',
      '*',
    ]);
  });

  it('refuses an unclosed quote or a trailing backslash', () => {
    expect(splitShellWords(`search 'open`)).toBeInstanceOf(UsageError);
    expect(splitShellWords('search open\\')).toBeInstanceOf(UsageError);
  });
});

describe('reading a command', () => {
  it('reads each command', () => {
    expect(commandOf('day get 2026-10-09')).toEqual({
      kind: 'day-get',
      date: '2026-10-09',
    });
    expect(commandOf('days list --from 2026-10-01 --to=2026-10-09')).toEqual({
      kind: 'days-list',
      from: '2026-10-01',
      to: '2026-10-09',
    });
    expect(
      commandOf('days changed --since 2026-11-08T03:30:56.865734Z'),
    ).toEqual({ kind: 'days-changed', since: '2026-11-08T03:30:56.865734Z' });
    expect(commandOf('days changed --since=2026-11-08T04:30:00+01:00')).toEqual(
      { kind: 'days-changed', since: '2026-11-08T04:30:00+01:00' },
    );
    for (const since of [
      '2026-11-08T19:30:00+15:59',
      '2026-11-07T11:31:00-15:59',
    ]) {
      expect(commandOf(`days changed --since ${since}`)).toEqual({
        kind: 'days-changed',
        since,
      });
    }
  });

  it('reads the agent area commands', () => {
    expect(commandOf('agent-area get 2026-10-30')).toEqual({
      kind: 'agent-area-get',
      date: '2026-10-30',
    });
    expect(commandOf('agent-area check 2026-10-30')).toEqual({
      kind: 'agent-area-check',
      date: '2026-10-30',
    });
    expect(commandOf('agent-area put 2026-10-30')).toEqual({
      kind: 'agent-area-put',
      date: '2026-10-30',
    });
    expect(commandOf('agent-area outdated 10')).toEqual({
      kind: 'agent-area-outdated',
      version: 10,
    });
    expect(commandOf('agent-area remeasure 2026-10-30')).toEqual({
      kind: 'agent-area-remeasure',
      date: '2026-10-30',
    });
  });

  it('shows help when asked, or when given nothing', () => {
    expect(commandOf('')).toEqual({ kind: 'help' });
    expect(commandOf('help')).toEqual({ kind: 'help' });
    expect(commandOf('--help')).toEqual({ kind: 'help' });
  });

  it('joins the words of a search, with a default limit', () => {
    expect(commandOf("search 'grace and' peace")).toEqual({
      kind: 'search',
      query: 'grace and peace',
      limit: searchLimitDefault,
    });
    expect(commandOf('search --limit 5 peace')).toEqual({
      kind: 'search',
      query: 'peace',
      limit: 5,
    });
    expect(commandOf('search -- --limit')).toEqual({
      kind: 'search',
      query: '--limit',
      limit: searchLimitDefault,
    });
  });
});

describe('refusing a command', () => {
  it('refuses a limit out of range', () => {
    expect(commandOf('search peace --limit 0')).toBeInstanceOf(UsageError);
    expect(commandOf('search peace --limit 51')).toBeInstanceOf(UsageError);
    expect(commandOf('search peace --limit 2.5')).toBeInstanceOf(UsageError);
  });

  it('refuses an empty or overlong search', () => {
    expect(commandOf("search ''")).toBeInstanceOf(UsageError);
    expect(commandOf(`search ${'a'.repeat(201)}`)).toBeInstanceOf(UsageError);
  });

  it('refuses dates that are not calendar dates', () => {
    expect(commandOf('day get 2026-02-30')).toBeInstanceOf(UsageError);
    expect(commandOf('day get today')).toBeInstanceOf(UsageError);
    expect(commandOf('day get')).toBeInstanceOf(UsageError);
    expect(commandOf('days list --from 2026-10-01')).toBeInstanceOf(UsageError);
  });

  it('refuses a since that is not an instant with a zone', () => {
    for (const since of [
      '',
      '2026-11-08',
      '2026-11-08T03:30:00',
      '2026-11-08T03:30Z',
      '2026-02-30T03:30:00Z',
      '2026-11-08T24:00:00Z',
      '2026-11-08T03:30:00.1234567Z',
      '2026-11-08T03:30:00ZT',
      '2026-11-08T19:30:00+16:00',
      '2026-11-07T11:30:00-16:00',
    ]) {
      expect(commandOf(`days changed --since '${since}'`)).toBeInstanceOf(
        UsageError,
      );
    }
    expect(commandOf('days changed')).toBeInstanceOf(UsageError);
    expect(
      commandOf('days changed 2026-11-08 --since 2026-11-08T03:30:00Z'),
    ).toBeInstanceOf(UsageError);
  });

  it('refuses a version that is not one whole number from 1', () => {
    for (const version of [
      '',
      '0',
      '-1',
      '1.5',
      '1e3',
      '0x10',
      'ten',
      '2147483648',
      '10 11',
      '10 --all',
    ]) {
      expect(commandOf(`agent-area outdated ${version}`)).toBeInstanceOf(
        UsageError,
      );
    }
    expect(commandOf('agent-area outdated 2147483647')).toEqual({
      kind: 'agent-area-outdated',
      version: 2_147_483_647,
    });
  });

  it('refuses extra words and unknown options', () => {
    expect(commandOf('day get 2026-10-09 2026-10-10')).toBeInstanceOf(
      UsageError,
    );
    expect(commandOf('day get 2026-10-09 --note')).toBeInstanceOf(UsageError);
    expect(commandOf('agent-area remeasure')).toBeInstanceOf(UsageError);
    expect(
      commandOf('agent-area remeasure 2026-10-09 2026-10-10'),
    ).toBeInstanceOf(UsageError);
    expect(
      commandOf(
        'days list --from 2026-10-01 --from 2026-10-02 --to 2026-10-09',
      ),
    ).toBeInstanceOf(UsageError);
  });

  it('refuses commands it does not have', () => {
    expect(commandOf('entry put 2026-10-09')).toBeInstanceOf(UsageError);
    expect(commandOf('agent-area delete 2026-10-09')).toBeInstanceOf(
      UsageError,
    );
    expect(commandOf('sh')).toBeInstanceOf(UsageError);
  });
});
