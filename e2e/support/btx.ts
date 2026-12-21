import { deflateSync } from 'node:zlib';

/**
 * Revu tool set files (.btx) made by code, for tests: the XML layout Revu writes, with the title
 * and each tool's annotation dictionary zlib-compressed and hex-encoded as Revu stores them.
 * Tools are written in the order given; `index` sets a tool's <Index> (its place in the set).
 */

export interface BtxTool {
  name: string;
  /** The annotation class, e.g. Bluebeam.PDF.Annotations.AnnotationSquare. */
  type: string;
  /** The annotation dictionary as PDF text: `<</Subtype/Square/C[1 0 0]>>`. */
  raw: string;
  index?: number;
  mode?: 'Drawing' | 'Properties';
}

const packed = (text: string) => deflateSync(Buffer.from(text, 'latin1')).toString('hex');

export function makeBtx(title: string, tools: readonly BtxTool[]): string {
  const items = tools.map(
    (t, i) => `  <ToolChestItem Version="1">
    <Name>${t.name}</Name>
    <Type>${t.type}</Type>
    <Raw>${packed(t.raw)}</Raw>
    <Mode>${t.mode ?? 'Properties'}</Mode>
    <Index>${t.index ?? i}</Index>
    <X>0</X>
    <Y>0</Y>
  </ToolChestItem>`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>
<BluebeamRevuToolSet Version="1">
  <Title>${packed(title)}</Title>
${items.join('\n')}
</BluebeamRevuToolSet>
`;
}

const A = 'Bluebeam.PDF.Annotations.';

/** A set with one tool of each common kind, in fictional trade colours. */
export const SAMPLE_TOOLS: readonly BtxTool[] = [
  { name: 'Wall Area', type: `${A}AnnotationMeasureArea`, raw: '<</Subtype/Polygon/IT/PolygonDimension/C[0.85 0.1 0.1]/IC[1 0.8 0.8]/CA 0.6/BS<</W 1.5>>/Subj(Wall Area)>>' },
  { name: 'Flashing', type: `${A}AnnotationMeasureLength`, raw: '<</Subtype/Line/IT/LineDimension/C[0 0.35 0.9]/BS<</W 2/S/D/D[6 3]>>/Subj(Flashing)>>' },
  { name: 'Revision Cloud', type: `${A}AnnotationPolygon`, raw: '<</Subtype/Polygon/IT/PolygonCloud/C[0.9 0.2 0.1]/BE<</S/C/I 1>>/BS<</W 1.5>>/Subj(Revision Cloud)>>' },
  { name: 'North Arrow', type: `${A}AnnotationLine`, raw: '<</Subtype/Line/C[0.1 0.5 0.1]/LE[/None/OpenArrow]/BS<</W 2>>/Subj(Arrow)>>' },
  { name: 'Note Callout', type: `${A}AnnotationFreeText`, raw: '<</Subtype/FreeText/IT/FreeTextCallout/C[0.6 0.1 0.6]/Contents(SEE DETAIL)/DA(0 0 1 rg /Helv 10 Tf)/Subj(Callout)>>' },
  { name: 'Label', type: `${A}AnnotationFreeText`, raw: '<</Subtype/FreeText/Contents(MCM1)/DA(1 0 0 rg /Helv 12 Tf)/Subj(Text Box)>>' },
  { name: 'Hatch Box', type: `${A}AnnotationSquare`, raw: '<</Subtype/Square/C[0.2 0.2 0.2]/IC[0.95 0.85 0.3]/BS<</W 1/S/D/D[2 2]>>/Subj(Rectangle)>>' },
  { name: 'Highlight', type: `${A}AnnotationInk`, raw: '<</Subtype/Ink/C[1 0.9 0]/CA 0.4/BS<</W 10>>/Subj(Highlight)>>' },
];
