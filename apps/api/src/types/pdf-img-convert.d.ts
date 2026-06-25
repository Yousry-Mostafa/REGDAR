declare module 'pdf-img-convert' {
  interface ConversionConfig {
    width?: number;
    height?: number;
    scale?: number;
    page_numbers?: number[];
    base64?: boolean;
  }
  export function convert(
    pdf: string | Buffer | Uint8Array,
    conversionConfig?: ConversionConfig,
  ): Promise<Uint8Array[]>;
}
