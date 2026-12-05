import { XMLValidator } from 'fast-xml-parser';

// Edits a saved PoB build's passive tree in place. Upstream ianderse/pob-mcp
// (7a75042) fixed save_tree with a parse-and-rebuild helper; rebuilding still
// changes bytes PoB wrote (line endings, the trailing newline, empty tags), so this
// version edits the text of the active <Spec> tag directly and leaves every other
// byte of the file as it was.

/** Parse PoB's `masteryEffects="{node,effect},{node,effect}"` attribute. */
export function parseMasteryEffects(value: unknown): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  for (const m of String(value ?? '').matchAll(/\{(\d+),(\d+)\}/g)) pairs.push([m[1], m[2]]);
  return pairs;
}

/** A start tag, allowing quoted attribute values that contain '>'. */
const START_TAG = (name: string) => new RegExp(`<${name}\\b(?:[^>"']|"[^"]*"|'[^']*')*?(\\/?)>`, 'g');

function getAttr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : undefined;
}

function setAttr(tag: string, name: string, value: string): string {
  const re = new RegExp(`(\\s${name}=")[^"]*(")`);
  if (re.test(tag)) return tag.replace(re, `$1${value}$2`);
  return tag.replace(/\s*(\/?>)$/, ` ${name}="${value}"$1`);
}

interface SpecLocation {
  start: number;        // index of '<Spec'
  tagEnd: number;       // index just past the start tag
  selfClosing: boolean;
  bodyEnd: number;      // index of '</Spec>' (== tagEnd when self-closing)
}

export class BuildXml {
  private xml: string;

  constructor(xml: string) {
    const valid = XMLValidator.validate(xml);
    if (valid !== true) throw new Error(`Invalid build XML: ${valid.err.msg}`);
    if (!/<PathOfBuilding\b/.test(xml)) throw new Error('Missing PathOfBuilding element');
    this.xml = xml;
  }

  /** The active <Spec> element (Tree's 1-based activeSpec attribute). */
  private activeSpec(): SpecLocation & { tag: string } {
    const treeRe = START_TAG('Tree');
    const tree = treeRe.exec(this.xml);
    if (!tree) throw new Error('No active spec found in build');
    const treeEnd = tree[1] ? tree.index : this.xml.indexOf('</Tree>', treeRe.lastIndex);
    const index = Number(getAttr(tree[0], 'activeSpec') ?? 1) - 1;

    const specRe = START_TAG('Spec');
    specRe.lastIndex = treeRe.lastIndex;
    const specs: SpecLocation[] = [];
    let m: RegExpExecArray | null;
    while ((m = specRe.exec(this.xml)) && m.index < treeEnd) {
      const selfClosing = m[1] === '/';
      const tagEnd = m.index + m[0].length;
      const bodyEnd = selfClosing ? tagEnd : this.xml.indexOf('</Spec>', tagEnd);
      specs.push({ start: m.index, tagEnd, selfClosing, bodyEnd });
      specRe.lastIndex = selfClosing ? tagEnd : bodyEnd;
    }
    const spec = specs[index];
    if (!spec) throw new Error('No active spec found in build');
    return { ...spec, tag: this.xml.slice(spec.start, spec.tagEnd) };
  }

  /**
   * Replace the active spec's allocated nodes, and its mastery choices if given.
   * PoB reads mastery choices only from the `masteryEffects` attribute. Without
   * `masteryEffects`, saved choices for masteries no longer allocated are dropped.
   * Returns the previously allocated node IDs.
   */
  setTree(nodes: string[], masteryEffects?: Record<string, number>): string[] {
    const spec = this.activeSpec();
    const ids = nodes.map(String);
    if (ids.some(id => !/^\d+$/.test(id))) throw new Error('Invalid passive node ID');
    const oldNodes = (getAttr(spec.tag, 'nodes') ?? '').split(',').filter(Boolean);

    let pairs: string[];
    if (masteryEffects !== undefined) {
      pairs = Object.entries(masteryEffects).map(([node, effect]) => {
        if (!/^\d+$/.test(node) || !ids.includes(node) || !Number.isSafeInteger(effect) || effect <= 0) {
          throw new Error(`Invalid mastery selection for node ${node} (it must be an allocated node with a positive effect ID)`);
        }
        return `{${node},${effect}}`;
      });
    } else {
      pairs = parseMasteryEffects(getAttr(spec.tag, 'masteryEffects'))
        .filter(([node]) => ids.includes(node))
        .map(([node, effect]) => `{${node},${effect}}`);
    }

    let tag = setAttr(spec.tag, 'nodes', ids.join(','));
    if (pairs.length > 0 || getAttr(spec.tag, 'masteryEffects') !== undefined) {
      tag = setAttr(tag, 'masteryEffects', pairs.join(','));
    }
    let body = this.xml.slice(spec.tagEnd, spec.bodyEnd);
    if (masteryEffects !== undefined) {
      // Remove the unreadable <MasteryEffect> elements older versions of this server wrote.
      body = body.replace(/[ \t]*<MasteryEffect\b[^>]*\/>(\r?\n)?/g, '');
    }
    this.xml = this.xml.slice(0, spec.start) + tag + body + this.xml.slice(spec.bodyEnd);
    return oldNodes;
  }

  /** Node IDs allocated in the active spec. */
  getAllocatedNodes(): string[] {
    return (getAttr(this.activeSpec().tag, 'nodes') ?? '').split(',').filter(Boolean);
  }

  /** Mastery choices in the active spec, as node ID → effect ID. */
  getMasteryEffects(): Record<string, number> {
    const pairs = parseMasteryEffects(getAttr(this.activeSpec().tag, 'masteryEffects'));
    return Object.fromEntries(pairs.map(([n, e]) => [n, Number(e)]));
  }

  toString(): string {
    return this.xml;
  }
}
