import fs from "fs/promises";
import path from "path";
import { buildFileName, sanitizeBuildName } from "./pathSanitizer.js";

/** The parts of a Lua client this helper uses (both transports have them). */
interface LoadableClient {
  getBuildInfo(): Promise<any>;
  loadBuildXml(xml: string, name?: string, path?: string, opts?: { force?: boolean }): Promise<any>;
}

export type OpenBuildStatus =
  /** No name given: using the build PoB has open. */
  | "open"
  /** The named build was already open; its live state (unsaved edits included) is kept. */
  | "already-open"
  /** The named build was loaded from its file. */
  | "loaded"
  /** A different build is open and replaceOpen was false: nothing was loaded. */
  | "other-open";

export interface OpenBuildResult {
  status: OpenBuildStatus;
  /** Name of the build PoB has open after the call. */
  openName: string;
  /** Resolved file path of the named build (undefined when no name was given). */
  filePath?: string;
}

/** The named build has no file. Callers that fall back on PoB errors must re-throw this one. */
export class BuildNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BuildNotFoundError";
  }
}

const stem = (n: string) => (n.split(/[/\\]/).pop() ?? n).replace(/\.xml$/i, "").toLowerCase();

/**
 * Make the named build the one PoB/Lua computes against.
 *
 * - No name: use the open build.
 * - The named build is already open (same file path, or same name when the open
 *   build has no path): keep it as is.
 * - A name that matches no file is an error, never a silent fall-back to whatever
 *   build happens to be open.
 * - Otherwise load it if replaceOpen, else report "other-open". In TCP mode PoB's
 *   Lua refuses the load (UNSAVED_CHANGES) when the open build has unsaved changes.
 */
export async function openNamedBuild(
  luaClient: LoadableClient,
  pobDirectory: string,
  buildName: string | undefined,
  opts: { replaceOpen: boolean },
): Promise<OpenBuildResult> {
  let info: any = null;
  try { info = await luaClient.getBuildInfo(); } catch { /* no build open */ }
  const openName = String(info?.name ?? "");
  const openPath = info?.path ? String(info.path) : "";

  if (!buildName) return { status: "open", openName };

  const filePath = sanitizeBuildName(buildFileName(buildName), pobDirectory);
  const sameBuild = openPath
    ? path.resolve(openPath).toLowerCase() === filePath.toLowerCase()
    : openName !== "" && stem(openName) === stem(buildName);
  if (sameBuild) return { status: "already-open", openName, filePath };

  let xml: string;
  try {
    xml = await fs.readFile(filePath, "utf-8");
  } catch (err: any) {
    if (err?.code === "ENOENT") {
      throw new BuildNotFoundError(
        `Build "${buildName}" not found in ${pobDirectory}. Check the name with list_builds` +
        (openName ? `, or omit build_name to use the build open in PoB ("${openName}").` : "."),
      );
    }
    throw err;
  }

  if (openName && !opts.replaceOpen) return { status: "other-open", openName, filePath };

  const displayName = buildName.replace(/\.xml$/i, "").split(/[/\\]/).pop() ?? buildName;
  await luaClient.loadBuildXml(xml, displayName, filePath);
  return { status: "loaded", openName: displayName, filePath };
}
