import path from "node:path";

/** Keep new attachment paths independent of the deployed release directory. */
export function requestFormUploadsRoot(): string {
  const root = process.env.REQUEST_FORM_UPLOADS_DIR?.trim();
  if (root && !path.isAbsolute(root)) {
    throw new Error("REQUEST_FORM_UPLOADS_DIR must be an absolute path.");
  }
  return root || path.join(process.cwd(), "uploads");
}
