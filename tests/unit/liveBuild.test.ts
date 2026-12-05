import { describe, it, expect, jest, beforeAll, afterAll } from '@jest/globals';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { openNamedBuild, BuildNotFoundError } from '../../src/utils/liveBuild';

let dir: string;
beforeAll(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'livebuild-'));
  await fs.writeFile(path.join(dir, 'Alpha.xml'), '<PathOfBuilding/>');
  await fs.writeFile(path.join(dir, 'Beta.xml'), '<PathOfBuilding/>');
});
afterAll(async () => { await fs.rm(dir, { recursive: true, force: true }); });

function client(info: any) {
  return {
    getBuildInfo: jest.fn<() => Promise<any>>().mockResolvedValue(info),
    loadBuildXml: jest.fn<(...a: any[]) => Promise<any>>().mockResolvedValue({ ok: true }),
  };
}

describe('openNamedBuild', () => {
  it('uses the open build when no name is given', async () => {
    const c = client({ name: 'Alpha', path: path.join(dir, 'Alpha.xml') });
    expect((await openNamedBuild(c, dir, undefined, { replaceOpen: true })).status).toBe('open');
    expect(c.loadBuildXml).not.toHaveBeenCalled();
  });

  it('keeps the live state when the named build is already open (bare name, by path)', async () => {
    const c = client({ name: 'Alpha', path: path.join(dir, 'Alpha.xml') });
    expect((await openNamedBuild(c, dir, 'Alpha', { replaceOpen: true })).status).toBe('already-open');
    expect((await openNamedBuild(c, dir, 'alpha.XML', { replaceOpen: true })).status).toBe('already-open');
    expect(c.loadBuildXml).not.toHaveBeenCalled();
  });

  it('matches by name when the open build reports no path', async () => {
    const c = client({ name: 'Alpha' });
    expect((await openNamedBuild(c, dir, 'Alpha.xml', { replaceOpen: true })).status).toBe('already-open');
  });

  it('throws BuildNotFoundError for a name with no file instead of using the open build', async () => {
    const c = client({ name: 'Alpha', path: path.join(dir, 'Alpha.xml') });
    await expect(openNamedBuild(c, dir, 'Alpah', { replaceOpen: true })).rejects.toBeInstanceOf(BuildNotFoundError);
    await expect(openNamedBuild(c, dir, 'Alpah', { replaceOpen: false })).rejects.toThrow(/not found.*"Alpha"/);
    expect(c.loadBuildXml).not.toHaveBeenCalled();
  });

  it('loads a different build when replaceOpen, passing its resolved path', async () => {
    const c = client({ name: 'Alpha', path: path.join(dir, 'Alpha.xml') });
    const r = await openNamedBuild(c, dir, 'Beta', { replaceOpen: true });
    expect(r.status).toBe('loaded');
    expect(c.loadBuildXml).toHaveBeenCalledWith('<PathOfBuilding/>', 'Beta', path.join(dir, 'Beta.xml'));
  });

  it('leaves a different open build alone when not replaceOpen', async () => {
    const c = client({ name: 'Alpha', path: path.join(dir, 'Alpha.xml') });
    const r = await openNamedBuild(c, dir, 'Beta', { replaceOpen: false });
    expect(r).toMatchObject({ status: 'other-open', openName: 'Alpha' });
    expect(c.loadBuildXml).not.toHaveBeenCalled();
  });

  it('loads when nothing is open, even if not replaceOpen', async () => {
    const c = client(null);
    expect((await openNamedBuild(c, dir, 'Beta', { replaceOpen: false })).status).toBe('loaded');
  });

  it('passes through the unsaved-changes refusal from PoB', async () => {
    const c = client({ name: 'Alpha', path: path.join(dir, 'Alpha.xml') });
    c.loadBuildXml.mockRejectedValue(new Error('UNSAVED_CHANGES: "Alpha" has unsaved changes'));
    await expect(openNamedBuild(c, dir, 'Beta', { replaceOpen: true })).rejects.toThrow(/UNSAVED_CHANGES/);
  });

  it('rejects path traversal', async () => {
    const c = client(null);
    await expect(openNamedBuild(c, dir, '../Secret', { replaceOpen: true })).rejects.toThrow(/traversal/);
  });
});
