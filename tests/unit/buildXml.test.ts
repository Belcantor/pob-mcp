import { describe, it, expect } from '@jest/globals';
import { BuildXml, parseMasteryEffects } from '../../src/utils/buildXml';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding>
\t<Build level="90" className="Witch" ascendClassName="Necromancer"/>
\t<Tree activeSpec="2">
\t\t<Spec title="Old" nodes="1,2" masteryEffects="{2,100}" treeVersion="3_26"/>
\t\t<Spec title="Main" nodes="10,20,30" masteryEffects="{20,200},{30,300}" treeVersion="3_26">
\t\t\t<URL>https://example.invalid/tree</URL>
\t\t\t<Sockets/>
\t\t</Spec>
\t</Tree>
\t<Notes><![CDATA[keep <this> & that]]></Notes>
\t<!-- a comment -->
</PathOfBuilding>`;

describe('BuildXml.setTree', () => {
  it('writes nodes and masteries to the active spec as PoB reads them', () => {
    const doc = new BuildXml(XML);
    const old = doc.setTree(['10', '20', '40'], { '20': 201, '40': 400 });
    expect(old).toEqual(['10', '20', '30']);
    const out = doc.toString();
    expect(out).toContain('title="Main" nodes="10,20,40" masteryEffects="{20,201},{40,400}"');
    expect(out).not.toContain('<MasteryEffect');
    // The inactive spec is untouched.
    expect(out).toContain('title="Old" nodes="1,2" masteryEffects="{2,100}"');
  });

  it('without masteryEffects, keeps choices for masteries still allocated and drops the rest', () => {
    const doc = new BuildXml(XML);
    doc.setTree(['10', '20']);
    expect(doc.getMasteryEffects()).toEqual({ '20': 200 });
  });

  it('accepts effect IDs given as strings', () => {
    const doc = new BuildXml(XML);
    doc.setTree(['10', '20'], { '20': Number('205') });
    expect(doc.getMasteryEffects()).toEqual({ '20': 205 });
  });

  it('rejects a mastery choice for a node that is not allocated', () => {
    const doc = new BuildXml(XML);
    expect(() => doc.setTree(['10'], { '20': 200 })).toThrow(/mastery selection for node 20/);
  });

  it('rejects non-numeric node IDs', () => {
    expect(() => new BuildXml(XML).setTree(['10', 'abc'])).toThrow(/Invalid passive node ID/);
  });

  it('keeps everything else byte-for-byte: formatting, CDATA, comments, child elements', () => {
    const doc = new BuildXml(XML);
    doc.setTree(['10', '20', '30'], { '20': 200, '30': 300 });
    expect(doc.toString()).toBe(XML);
  });

  it('keeps CRLF line ends and the trailing newline', () => {
    const crlf = XML.replace(/\n/g, '\r\n') + '\r\n';
    const doc = new BuildXml(crlf);
    doc.setTree(['10', '20', '30']);
    expect(doc.toString()).toBe(crlf);
  });

  it('handles a self-closing active spec', () => {
    const doc = new BuildXml(XML.replace('<Tree activeSpec="2">', '<Tree activeSpec="1">'));
    doc.setTree(['1', '5']);
    expect(doc.toString()).toContain('<Spec title="Old" nodes="1,5" masteryEffects="" treeVersion="3_26"/>');
  });

  it('adds masteryEffects when the spec had none', () => {
    const doc = new BuildXml(XML.replace(' masteryEffects="{20,200},{30,300}"', ''));
    doc.setTree(['10', '20'], { '20': 7 });
    expect(doc.toString()).toContain('title="Main" nodes="10,20" treeVersion="3_26" masteryEffects="{20,7}">');
  });

  it('removes <MasteryEffect> elements left by older versions when masteries are given', () => {
    const legacy = XML.replace('<Sockets/>', '<Sockets/><MasteryEffect node="20" effect="200"/>');
    const doc = new BuildXml(legacy);
    doc.setTree(['10', '20'], { '20': 200 });
    expect(doc.toString()).not.toContain('MasteryEffect node');
  });

  it('rejects invalid XML', () => {
    expect(() => new BuildXml('<PathOfBuilding><Tree>')).toThrow(/Invalid build XML/);
  });
});

describe('parseMasteryEffects', () => {
  it('parses PoB pairs', () => {
    expect(parseMasteryEffects('{1,2},{30,40}')).toEqual([['1', '2'], ['30', '40']]);
    expect(parseMasteryEffects(undefined)).toEqual([]);
  });
});
