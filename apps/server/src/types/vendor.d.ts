declare module 'mammoth' {
  interface ConvertResult {
    value: string
    messages: Array<{ type: string; message: string }>
  }

  interface ConvertOptions {
    buffer?: Buffer
    arrayBuffer?: ArrayBuffer
    styleMap?: string[]
    includeDefaultStyleMap?: boolean
  }

  export function convertToHtml(input: ConvertOptions): Promise<ConvertResult>
  export function extractRawText(input: ConvertOptions): Promise<ConvertResult>

  const mammoth: { convertToHtml: typeof convertToHtml; extractRawText: typeof extractRawText }
  export default mammoth
}
