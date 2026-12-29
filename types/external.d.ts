/// <reference types="next/image-types/global" />

declare module 'pdf-parse' {
  import type { Readable } from 'node:stream';
  type Input = Buffer | Uint8Array | ArrayBuffer | Readable;
  interface PdfParseResult {
    text: string;
  }
  const pdfParse: (data: Input) => Promise<PdfParseResult>;
  export default pdfParse;
}

declare module 'mammoth' {
  export interface ExtractRawTextResult {
    value: string;
  }
  export function extractRawText(arg: { buffer: Buffer }): Promise<ExtractRawTextResult>;
  const _default: {
    extractRawText: typeof extractRawText;
  };
  export default _default;
}

declare module 'next-pwa' {
  import type { NextConfig } from 'next';
  function withPWA(options: Record<string, unknown>): (config: NextConfig) => NextConfig;
  export default withPWA;
}
