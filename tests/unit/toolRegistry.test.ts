import { describe, it, expect } from '@jest/globals';
import { getAllToolSchemas } from '../../src/server/toolSchemas.js';
import { TOOL_HANDLERS, routeToolCall } from '../../src/server/toolRouter.js';

// Every tool is declared once in toolSchemas.ts and handled once in
// toolRouter.ts's TOOL_HANDLERS. These checks keep the two in step: a declared
// tool with no handler fails at call time, and a handler with no declaration is
// invisible to clients (it is never listed).
describe('tool registry', () => {
  const schemas = getAllToolSchemas();
  const declared = schemas.map((s) => s.name);
  const handled = Object.keys(TOOL_HANDLERS);

  it('declares each tool name once', () => {
    const dupes = declared.filter((n, i) => declared.indexOf(n) !== i);
    expect(dupes).toEqual([]);
  });

  it('has a handler for every declared tool', () => {
    expect(declared.filter((n) => !handled.includes(n))).toEqual([]);
  });

  it('declares every tool that has a handler', () => {
    expect(handled.filter((n) => !declared.includes(n))).toEqual([]);
  });

  it('lists only the always-on groups when Lua and trade are off', () => {
    const minimal = getAllToolSchemas({ luaEnabled: false, tradeEnabled: false }).map((s) => s.name);
    expect(minimal).not.toContain('lua_get_stats');
    expect(minimal).not.toContain('search_trade_items');
    expect(minimal).toContain('generate_trade_url');
    expect(minimal.length).toBeLessThan(declared.length);
  });

  it('gives every required argument a declared property', () => {
    const bad = schemas.flatMap((s) =>
      (s.inputSchema.required ?? [])
        .filter((r) => !(r in (s.inputSchema.properties ?? {})))
        .map((r) => `${s.name}.${r}`)
    );
    expect(bad).toEqual([]);
  });

  it('checks required arguments for tools outside the first three schema groups', async () => {
    // compare_gem_setups is a skill-gem tool; the old check only read the general,
    // Lua and optimization groups, so a missing argument reached the handler.
    const deps: any = { toolGate: { checkGate: () => {} } };
    await expect(routeToolCall('compare_gem_setups', { build_name: 'x' }, deps))
      .rejects.toThrow(/missing required argument: setups/);
  });

  it('rejects an unknown tool', async () => {
    const deps: any = { toolGate: { checkGate: () => {} } };
    await expect(routeToolCall('no_such_tool', {}, deps)).rejects.toThrow(/Unknown tool: no_such_tool/);
  });
});
