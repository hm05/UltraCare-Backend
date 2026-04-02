import { sendMail } from "../../utils/mailer";
import * as sentry from "../../utils/sentry";

jest.mock("../../utils/sentry", () => ({
  captureServiceError: jest.fn(),
}));

describe("Mailer Utility", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const mockEnv = {
    RESEND_API_KEY: "test-resend-api-key",
    EMAIL_FROM: "Test <test@example.com>",
  };

  describe("sendMail - Basic Email Sending", () => {
    it("sends email successfully without attachments", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-123" }),
      });

      const result = await sendMail(
        mockEnv,
        "recipient@example.com",
        "Test Subject",
        "<h1>Hello</h1>"
      );

      expect(result).toEqual({ id: "email-123" });
      expect(global.fetch).toHaveBeenCalledWith(
        "https://api.resend.com/emails",
        expect.objectContaining({
          method: "POST",
          headers: {
            Authorization: "Bearer test-resend-api-key",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "Test <test@example.com>",
            to: ["recipient@example.com"],
            subject: "Test Subject",
            html: "<h1>Hello</h1>",
          }),
        })
      );
    });

    it("uses default from address when EMAIL_FROM is not configured", async () => {
      const envWithoutFrom = { RESEND_API_KEY: "test-key" };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-456" }),
      });

      await sendMail(
        envWithoutFrom as any,
        "recipient@example.com",
        "Test",
        "<p>Test</p>"
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toBeUndefined();
    });

    it("throws error when RESEND_API_KEY is not configured", async () => {
      const envWithoutKey = {};

      await expect(
        sendMail(
          envWithoutKey as any,
          "recipient@example.com",
          "Test",
          "<p>Test</p>"
        )
      ).rejects.toThrow(
        "RESEND_API_KEY secret is not configured. Run: npx wrangler secret put RESEND_API_KEY"
      );

      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe("sendMail - Attachment Handling", () => {
    it("sends email with string content attachment", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-789" }),
      });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "With Attachment",
        "<p>See attached</p>",
        [
          {
            filename: "document.txt",
            content: "Hello World",
          },
        ]
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toHaveLength(1);
      expect(body.attachments[0].filename).toBe("document.txt");
      expect(body.attachments[0].content).toBe("Hello World");
    });

    it("sends email with Uint8Array content attachment", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-101" }),
      });

      const uint8Content = new Uint8Array([72, 101, 108, 108, 111]);

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Binary Attachment",
        "<p>Binary data</p>",
        [
          {
            filename: "data.bin",
            content: uint8Content,
          },
        ]
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toHaveLength(1);
      expect(body.attachments[0].filename).toBe("data.bin");
    });

    it("fetches and encodes attachment from URL path", async () => {
      const mockFileBuffer = new ArrayBuffer(3);
      new Uint8Array(mockFileBuffer).set([80, 68, 70]);

      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: jest.fn().mockResolvedValue(mockFileBuffer),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ id: "email-202" }),
        });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "URL Attachment",
        "<p>File attached</p>",
        [
          {
            filename: "report.pdf",
            path: "https://example.com/report.pdf",
          },
        ]
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[1][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toHaveLength(1);
      expect(body.attachments[0].filename).toBe("report.pdf");
    });

    it("skips attachment when fetch fails", async () => {
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: false,
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ id: "email-303" }),
        });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Failed Attachment",
        "<p>Attachment failed</p>",
        [
          {
            filename: "missing.pdf",
            path: "https://example.com/missing.pdf",
          },
        ]
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[1][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toBeUndefined();
    });

    it("blocks unsafe attachment URLs when OCI_BASE is configured", async () => {
      const allowedOrigin = {
        region: "ap-mumbai-1",
        namespace: "test-namespace",
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-404" }),
      });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Unsafe Attachment",
        "<p>Blocked</p>",
        [
          {
            filename: "evil.exe",
            path: "https://malicious.com/evil.exe",
          },
        ],
        allowedOrigin
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toBeUndefined();

      expect(sentry.captureServiceError).toHaveBeenCalledWith(
        new Error("Blocked unsafe attachment URL"),
        "sendMail",
        expect.objectContaining({ step: "ssrfGuard", path: "https://malicious.com/evil.exe" })
      );
    });

    it("allows safe OCI attachment URLs when OCI_BASE is configured", async () => {
      const allowedOrigin = {
        region: "ap-mumbai-1",
        namespace: "test-namespace",
      };

      const mockFileBuffer = new ArrayBuffer(3);
      new Uint8Array(mockFileBuffer).set([80, 68, 70]);

      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: jest.fn().mockResolvedValue(mockFileBuffer),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ id: "email-505" }),
        });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Safe OCI Attachment",
        "<p>OCI file</p>",
        [
          {
            filename: "safe.pdf",
            path: "https://objectstorage.ap-mumbai-1.oraclecloud.com/safe.pdf",
          },
        ],
        allowedOrigin
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[1][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toHaveLength(1);
      expect(body.attachments[0].filename).toBe("safe.pdf");
    });

    it("handles multiple attachments correctly", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-606" }),
      });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Multiple Attachments",
        "<p>Multiple files</p>",
        [
          {
            filename: "file1.txt",
            content: "Content 1",
          },
          {
            filename: "file2.txt",
            content: "Content 2",
          },
        ]
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toHaveLength(2);
      expect(body.attachments[0].filename).toBe("file1.txt");
      expect(body.attachments[1].filename).toBe("file2.txt");
    });

    it("captures error when attachment fetch throws", async () => {
      (global.fetch as jest.Mock)
        .mockRejectedValueOnce(new Error("Network error"))
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ id: "email-707" }),
        });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Error Attachment",
        "<p>Error handling</p>",
        [
          {
            filename: "error.pdf",
            path: "https://example.com/error.pdf",
          },
        ]
      );

      expect(sentry.captureServiceError).toHaveBeenCalledWith(
        expect.any(Error),
        "sendMail",
        expect.objectContaining({ step: "attachmentFetch", filename: "error.pdf" })
      );
    });

    it("does not include attachments property when no attachments provided", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-808" }),
      });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "No Attachments",
        "<p>Plain email</p>"
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toBeUndefined();
    });
  });

  describe("sendMail - Error Handling", () => {
    it("throws error when Resend API returns error status", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: jest.fn().mockResolvedValue("Bad request"),
      });

      await expect(
        sendMail(
          mockEnv,
          "recipient@example.com",
          "Test",
          "<p>Test</p>"
        )
      ).rejects.toThrow("Resend API error 400: Bad request");

      expect(sentry.captureServiceError).toHaveBeenCalledWith(
        expect.any(Error),
        "sendMail",
        expect.objectContaining({ step: "resendApi" })
      );
    });

    it("throws error when Resend API returns 500 status", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: jest.fn().mockResolvedValue("Internal server error"),
      });

      await expect(
        sendMail(
          mockEnv,
          "recipient@example.com",
          "Test",
          "<p>Test</p>"
        )
      ).rejects.toThrow("Resend API error 500: Internal server error");
    });

    it("handles network errors during email sending", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error("Network disconnected")
      );

      await expect(
        sendMail(
          mockEnv,
          "recipient@example.com",
          "Test",
          "<p>Test</p>"
        )
      ).rejects.toThrow("Network disconnected");
    });
  });

  describe("sendMail - Edge Cases", () => {
    it("handles empty attachments array", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-909" }),
      });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Empty Attachments",
        "<p>No attachments</p>",
        []
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toBeUndefined();
    });

    it("handles attachment with both path and content (prefers path)", async () => {
      const mockFileBuffer = new ArrayBuffer(5);
      new Uint8Array(mockFileBuffer).set([84, 101, 115, 116, 49]);

      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: jest.fn().mockResolvedValue(mockFileBuffer),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ id: "email-111" }),
        });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Path and Content",
        "<p>Both</p>",
        [
          {
            filename: "test.txt",
            path: "https://example.com/test.txt",
            content: "Should be ignored",
          },
        ]
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[1][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toHaveLength(1);
    });

    it("constructs correct OCI base URL with allowedOrigin", async () => {
      const allowedOrigin = {
        region: "us-phoenix-1",
        namespace: "my-namespace",
      };

      const mockFileBuffer = new ArrayBuffer(5);
      new Uint8Array(mockFileBuffer).set([80, 68, 70, 49, 50]);

      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: jest.fn().mockResolvedValue(mockFileBuffer),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ id: "email-222" }),
        });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "OCI Test",
        "<p>OCI</p>",
        [
          {
            filename: "oci-file.pdf",
            path: "https://objectstorage.us-phoenix-1.oraclecloud.com/oci-file.pdf",
          },
        ],
        allowedOrigin
      );

      expect(global.fetch).toHaveBeenNthCalledWith(
        1,
        "https://objectstorage.us-phoenix-1.oraclecloud.com/oci-file.pdf"
      );

      const resendCall = (global.fetch as jest.Mock).mock.calls[1];
      expect(resendCall[0]).toBe("https://api.resend.com/emails");
    });

    it("skips attachment when neither path nor content is provided", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-empty-att" }),
      });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Empty Attachment",
        "<p>Empty</p>",
        [
          {
            filename: "empty.txt",
          },
        ]
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toBeUndefined();
    });

    it("blocks OCI URLs from different regions when OCI_BASE is configured", async () => {
      const allowedOrigin = {
        region: "ap-mumbai-1",
        namespace: "test-namespace",
      };

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: jest.fn().mockResolvedValue({ id: "email-region-blocked" }),
      });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Wrong Region OCI",
        "<p>Wrong region</p>",
        [
          {
            filename: "wrong-region.pdf",
            path: "https://objectstorage.us-phoenix-1.oraclecloud.com/wrong.pdf",
          },
        ],
        allowedOrigin
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toBeUndefined();

      expect(sentry.captureServiceError).toHaveBeenCalledWith(
        new Error("Blocked unsafe attachment URL"),
        "sendMail",
        expect.objectContaining({ step: "ssrfGuard", path: "https://objectstorage.us-phoenix-1.oraclecloud.com/wrong.pdf" })
      );
    });

    it("filters mixed attachments allowing safe OCI and blocking unsafe URLs", async () => {
      const allowedOrigin = {
        region: "ap-mumbai-1",
        namespace: "test-namespace",
      };

      const mockFileBuffer = new ArrayBuffer(3);
      new Uint8Array(mockFileBuffer).set([80, 68, 70]);

      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: jest.fn().mockResolvedValue(mockFileBuffer),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ id: "email-mixed" }),
        });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "Mixed Attachments",
        "<p>Mixed</p>",
        [
          {
            filename: "safe.pdf",
            path: "https://objectstorage.ap-mumbai-1.oraclecloud.com/safe.pdf",
          },
          {
            filename: "evil.exe",
            path: "https://malicious.com/evil.exe",
          },
          {
            filename: "inline.txt",
            content: "inline content",
          },
        ],
        allowedOrigin
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[1][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toHaveLength(2);
      expect(body.attachments[0].filename).toBe("safe.pdf");
      expect(body.attachments[1].filename).toBe("inline.txt");
    });

    it("allows non-OCI URLs when allowedOrigin is not configured", async () => {
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: jest.fn().mockResolvedValue(new ArrayBuffer(5)),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: jest.fn().mockResolvedValue({ id: "email-no-origin" }),
        });

      await sendMail(
        mockEnv,
        "recipient@example.com",
        "No Origin Config",
        "<p>No origin</p>",
        [
          {
            filename: "external.pdf",
            path: "https://external-server.com/file.pdf",
          },
        ]
      );

      const callArgs = (global.fetch as jest.Mock).mock.calls[1][1];
      const body = JSON.parse(callArgs.body);
      expect(body.attachments).toHaveLength(1);
      expect(body.attachments[0].filename).toBe("external.pdf");
    });
  });
});
