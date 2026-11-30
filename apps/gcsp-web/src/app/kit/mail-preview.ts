// A second fence inside the empty sandbox: no scripts, fetches, frames, forms or base changes. The sandbox
// blocks refresh and top navigation; the app page's frame-src 'none' stops in-frame link navigation.
export const PREVIEW_POLICY = "default-src 'none'; img-src * data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'";
export function previewDocument(html: string): string {
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${PREVIEW_POLICY}">${html}`;
}
