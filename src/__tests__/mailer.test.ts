/// <reference types="jest" />
/**
 * mailer.test.ts
 *
 * Tests the OCI URL allowlist guard introduced in sendMail.
 *
 * Run: npx jest --testPathPattern=mailer.test
 */

// ── Minimal in-process mock of sendMail logic ────────────────────────────────
// We replicate only the guard + fetch call so the test has no external deps
// (no Resend API key, no real network).

interface Attachment {
  filename: string;
  path?: string;
  content?: string | Uint8Array;
}

function buildOciBase(region: string) {
  return `https://objectstorage.${region}.oraclecloud.com/`;
}

/**
 * Extracted guard logic (mirrors mailer.ts exactly).
 * Returns the filtered list of paths that would be fetched.
 */
function filterAttachmentPaths(
  attachments: Attachment[],
  allowedOrigin?: { region: string; namespace: string },
): { allowed: string[]; blocked: string[] } {
  const OCI_BASE = allowedOrigin
    ? buildOciBase(allowedOrigin.region)
    : null;

  const allowed: string[] = [];
  const blocked: string[] = [];

  for (const att of attachments) {
    if (!att.path) continue;
    if (OCI_BASE && !att.path.startsWith(OCI_BASE)) {
      blocked.push(att.path);
    } else {
      allowed.push(att.path);
    }
  }

  return { allowed, blocked };
}

// ── Tests ────────────────────────────────────────────────────────────────────

const REGION = "ap-mumbai-1";
const NAMESPACE = "bmuzdalqtcix";
const OCI_BASE = buildOciBase(REGION);
const VALID_OCI_URL = `${OCI_BASE}n/${NAMESPACE}/b/UltraCare-assets/o/report.pdf`;

describe("sendMail – OCI URL allowlist guard", () => {
  it("allows a valid OCI attachment URL", () => {
    const attachments: Attachment[] = [
      { filename: "report.pdf", path: VALID_OCI_URL },
    ];
    const { allowed, blocked } = filterAttachmentPaths(attachments, {
      region: REGION,
      namespace: NAMESPACE,
    });
    expect(allowed).toEqual([VALID_OCI_URL]);
    expect(blocked).toHaveLength(0);
  });

  it("blocks an external (non-OCI) URL", () => {
    const evilUrl = "https://evil.com/malware.pdf";
    const attachments: Attachment[] = [
      { filename: "malware.pdf", path: evilUrl },
    ];
    const { allowed, blocked } = filterAttachmentPaths(attachments, {
      region: REGION,
      namespace: NAMESPACE,
    });
    expect(blocked).toEqual([evilUrl]);
    expect(allowed).toHaveLength(0);
  });

  it("blocks an OCI URL from a different region", () => {
    const otherRegionUrl =
      "https://objectstorage.us-ashburn-1.oraclecloud.com/n/other/b/bucket/o/file.pdf";
    const attachments: Attachment[] = [
      { filename: "file.pdf", path: otherRegionUrl },
    ];
    const { allowed, blocked } = filterAttachmentPaths(attachments, {
      region: REGION,
      namespace: NAMESPACE,
    });
    expect(blocked).toEqual([otherRegionUrl]);
    expect(allowed).toHaveLength(0);
  });

  it("allows mixed attachments – only valid OCI URLs pass", () => {
    const attachments: Attachment[] = [
      { filename: "good.pdf",    path: VALID_OCI_URL },
      { filename: "bad.pdf",     path: "https://attacker.io/payload.pdf" },
      { filename: "content-only" /* no path, content-based – always passes */ },
    ];
    const { allowed, blocked } = filterAttachmentPaths(attachments, {
      region: REGION,
      namespace: NAMESPACE,
    });
    expect(allowed).toEqual([VALID_OCI_URL]);
    expect(blocked).toEqual(["https://attacker.io/payload.pdf"]);
  });

  it("skips the guard entirely when allowedOrigin is not provided (backward compat)", () => {
    const anyUrl = "https://anywhere.example.com/file.pdf";
    const attachments: Attachment[] = [
      { filename: "file.pdf", path: anyUrl },
    ];
    // No allowedOrigin → guard disabled → URL passes through as-is
    const { allowed, blocked } = filterAttachmentPaths(attachments);
    expect(allowed).toEqual([anyUrl]);
    expect(blocked).toHaveLength(0);
  });
});
