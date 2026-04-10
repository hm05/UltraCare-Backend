import {
  ociConfigFromEnv,
  uploadToOCI,
  deleteFromOCI,
  generatePresignedUrl,
  listOCIObjects,
  generatePresignedUrlForUpload,
} from "../../utils/ociStorage";
import * as sentry from "../../utils/sentry";

jest.mock("../../utils/sentry", () => ({
  captureServiceError: jest.fn(),
}));

describe("OCI Storage Utility", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const mockConfig = {
    tenancyId: "ocid1.tenancy.oc1..test",
    userId: "ocid1.user.oc1..test",
    fingerprint: "aa:bb:cc:dd:ee:ff",
    region: "ap-mumbai-1",
    namespace: "test-namespace",
    bucketName: "test-bucket",
  };

  const mockEnv = {
    OCI_PRIVATE_KEY: `-----BEGIN RSA PRIVATE KEY-----
MIIEpAIBAAKCAQEA0Z3VS5JJcds3xfn/ygWyF8PbnGy0AHB7MhgHcTz6sE2I2yPB
aFDrBz9vFqU4yBwIDAQABAoIBAAi/F5hH3SqMjG3xY8n5k3r7k8V5q9z8x7C6w3D
-----END RSA PRIVATE KEY-----`,
    OCI_SIGNING_ALGORITHM: "RSASSA-PKCS1-v1_5",
    OCI_HASH_ALGORITHM: "SHA-256",
    OCI_AUTH_ALGORITHM_LABEL: "RSA-SHA256",
  };

  const mockPrivateKey = mockEnv.OCI_PRIVATE_KEY;

  describe("ociConfigFromEnv", () => {
    it("returns config with all values when env vars are present", () => {
      const env = {
        OCI_TENANCY_ID: "tenancy-1",
        OCI_USER_ID: "user-1",
        OCI_FINGERPRINT: "fp-1",
        OCI_REGION: "us-phoenix-1",
        OCI_NAMESPACE: "ns-1",
        OCI_BUCKET_NAME: "bucket-1",
      };

      const config = ociConfigFromEnv(env);

      expect(config).toEqual({
        tenancyId: "tenancy-1",
        userId: "user-1",
        fingerprint: "fp-1",
        region: "us-phoenix-1",
        namespace: "ns-1",
        bucketName: "bucket-1",
      });
    });

    it("returns empty strings when env vars are missing", () => {
      const env = {};

      const config = ociConfigFromEnv(env);

      expect(config).toEqual({
        tenancyId: "",
        userId: "",
        fingerprint: "",
        region: "",
        namespace: "",
        bucketName: "",
      });
    });

    it("handles partial env vars", () => {
      const env = {
        OCI_TENANCY_ID: "tenancy-1",
        OCI_REGION: "us-phoenix-1",
      };

      const config = ociConfigFromEnv(env);

      expect(config.tenancyId).toBe("tenancy-1");
      expect(config.region).toBe("us-phoenix-1");
      expect(config.userId).toBe("");
      expect(config.bucketName).toBe("");
    });
  });

  describe("uploadToOCI", () => {
    const mockBuffer = new Uint8Array([1, 2, 3, 4, 5]);
    const mockContentType = "image/png";
    const mockObjectName = "test-image.png";

    it("uploads file successfully and returns URL", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const url = await uploadToOCI(mockConfig, mockObjectName, mockBuffer, mockContentType, mockEnv);

      expect(url).toBe(
        `https://objectstorage.${mockConfig.region}.oraclecloud.com/n/${mockConfig.namespace}/b/${mockConfig.bucketName}/o/${encodeURIComponent(mockObjectName)}`
      );
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("objectstorage.ap-mumbai-1.oraclecloud.com"),
        expect.objectContaining({
          method: "PUT",
          headers: expect.objectContaining({
            host: "objectstorage.ap-mumbai-1.oraclecloud.com",
          }),
        })
      );
    });

    it("throws error when upload fails", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 403,
        text: jest.fn().mockResolvedValue("Access Denied"),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        uploadToOCI(mockConfig, mockObjectName, mockBuffer, mockContentType, mockEnv)
      ).rejects.toThrow("OCI upload failed: 403 Access Denied");
    });

    it("throws error when OCI_PRIVATE_KEY is missing", async () => {
      const envWithoutKey = {};

      await expect(
        uploadToOCI(mockConfig, mockObjectName, mockBuffer, mockContentType, envWithoutKey)
      ).rejects.toThrow("OCI_PRIVATE_KEY environment variable is not set");
    });

    it("throws error when signing fails", async () => {
      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockRejectedValue(new Error("Invalid key format")),
          sign: jest.fn(),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        uploadToOCI(mockConfig, mockObjectName, mockBuffer, mockContentType, mockEnv)
      ).rejects.toThrow("Failed to sign OCI request: Invalid key format");

      expect(sentry.captureServiceError).toHaveBeenCalledWith(
        expect.any(Error),
        "signRequest",
        expect.objectContaining({ step: "rsaSigning" })
      );
    });
  });

  describe("deleteFromOCI", () => {
    const mockObjectName = "test-file.txt";

    it("deletes file successfully", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 204,
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await deleteFromOCI(mockConfig, mockObjectName, mockEnv);

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(mockObjectName),
        expect.objectContaining({
          method: "DELETE",
        })
      );
    });

    it("throws error when delete fails", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: jest.fn().mockResolvedValue("Object not found"),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        deleteFromOCI(mockConfig, mockObjectName, mockEnv)
      ).rejects.toThrow("OCI delete failed: 404 Object not found");
    });

    it("throws error when private key is missing", async () => {
      const envWithoutKey = {};

      await expect(
        deleteFromOCI(mockConfig, mockObjectName, envWithoutKey)
      ).rejects.toThrow("OCI_PRIVATE_KEY environment variable is not set");
    });
  });

  describe("generatePresignedUrl", () => {
    const mockObjectName = "test-file.pdf";

    it("generates presigned URL with default expiry", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({
          accessUri: "https://example.com/par/access-uri",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const url = await generatePresignedUrl(mockConfig, mockObjectName, 60, mockEnv);

      expect(url).toBe("https://example.com/par/access-uri");
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/p/"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "content-type": "application/json",
          }),
        })
      );
    });

    it("generates presigned URL with custom expiry", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({
          accessUri: "https://example.com/par/custom-uri",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const url = await generatePresignedUrl(mockConfig, mockObjectName, 30, mockEnv);

      expect(url).toBe("https://example.com/par/custom-uri");
    });

    it("falls back to fullPath when accessUri is missing", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({
          fullPath: "/n/namespace/b/bucket/p/par-id",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const url = await generatePresignedUrl(mockConfig, mockObjectName, 60, mockEnv);

      expect(url).toContain("objectstorage.ap-mumbai-1.oraclecloud.com");
      expect(url).toContain("/n/namespace/b/bucket/p/par-id");
    });

    it("throws error when PAR creation fails", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: jest.fn().mockResolvedValue("Internal error"),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        generatePresignedUrl(mockConfig, mockObjectName, 60, mockEnv)
      ).rejects.toThrow("OCI PAR creation failed: 500 Internal error");
    });

    it("throws error when private key is missing", async () => {
      const envWithoutKey = {};

      await expect(
        generatePresignedUrl(mockConfig, mockObjectName, 60, envWithoutKey)
      ).rejects.toThrow("OCI_PRIVATE_KEY environment variable is not set");
    });

    it("uses default expiry when expiresInMinutes is not provided", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({
          accessUri: "https://example.com/par/default-expiry-uri",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const url = await generatePresignedUrl(mockConfig, mockObjectName, undefined as any, mockEnv);

      expect(url).toBe("https://example.com/par/default-expiry-uri");
    });
  });

  describe("listOCIObjects", () => {
    it("lists objects without prefix", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({
          objects: [
            { name: "file1.txt", size: 1024 },
            { name: "file2.txt", size: 2048 },
          ],
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const objects = await listOCIObjects(mockConfig, mockEnv);

      expect(objects).toEqual([
        { name: "file1.txt", size: 1024 },
        { name: "file2.txt", size: 2048 },
      ]);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/o"),
        expect.objectContaining({
          method: "GET",
        })
      );
    });

    it("lists objects with prefix", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({
          objects: [
            { name: "images/file1.jpg", size: 512 },
          ],
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const objects = await listOCIObjects(mockConfig, mockEnv, "images/");

      expect(objects).toEqual([
        { name: "images/file1.jpg", size: 512 },
      ]);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("prefix=images%2F"),
        expect.any(Object)
      );
    });

    it("handles objects without size field", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({
          objects: [
            { name: "file1.txt" },
          ],
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const objects = await listOCIObjects(mockConfig, mockEnv);

      expect(objects).toEqual([
        { name: "file1.txt", size: 0 },
      ]);
    });

    it("returns empty array when no objects field", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({}),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const objects = await listOCIObjects(mockConfig, mockEnv);

      expect(objects).toEqual([]);
    });

    it("returns empty array when objects is not an array", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: jest.fn().mockResolvedValue({
          objects: "not-an-array",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const objects = await listOCIObjects(mockConfig, mockEnv);

      expect(objects).toEqual([]);
    });

    it("throws error when list fails", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 403,
        text: jest.fn().mockResolvedValue("Forbidden"),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        listOCIObjects(mockConfig, mockEnv)
      ).rejects.toThrow("OCI list failed: 403 Forbidden");
    });

    it("throws error when private key is missing", async () => {
      const envWithoutKey = {};

      await expect(
        listOCIObjects(mockConfig, envWithoutKey)
      ).rejects.toThrow("OCI_PRIVATE_KEY environment variable is not set");
    });
  });

  describe("generatePresignedUrlForUpload", () => {
    const mockObjectName = "upload-file.pdf";
    const mockContentType = "application/pdf";

    it("generates presigned URL for upload with default expiry", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({
          accessUri: "https://example.com/par/upload-uri",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const result = await generatePresignedUrlForUpload(
        mockConfig,
        mockObjectName,
        mockContentType,
        60,
        mockEnv
      );

      expect(result.url).toBe("https://example.com/par/upload-uri");
      expect(result.fields).toEqual({
        "Content-Type": "application/pdf",
      });
    });

    it("generates presigned URL for upload with custom expiry", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({
          accessUri: "https://example.com/par/custom-upload-uri",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const result = await generatePresignedUrlForUpload(
        mockConfig,
        mockObjectName,
        mockContentType,
        120,
        mockEnv
      );

      expect(result.url).toBe("https://example.com/par/custom-upload-uri");
    });

    it("falls back to fullPath when accessUri is missing", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({
          fullPath: "/n/namespace/b/bucket/p/upload-par-id",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const result = await generatePresignedUrlForUpload(
        mockConfig,
        mockObjectName,
        mockContentType,
        60,
        mockEnv
      );

      expect(result.url).toContain("objectstorage.ap-mumbai-1.oraclecloud.com");
      expect(result.url).toContain("/n/namespace/b/bucket/p/upload-par-id");
    });

    it("throws error when PAR creation fails", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: jest.fn().mockResolvedValue("Internal error"),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        generatePresignedUrlForUpload(
          mockConfig,
          mockObjectName,
          mockContentType,
          60,
          mockEnv
        )
      ).rejects.toThrow("OCI PAR creation failed: 500 Internal error");
    });

    it("throws error when private key is missing", async () => {
      const envWithoutKey = {};

      await expect(
        generatePresignedUrlForUpload(
          mockConfig,
          mockObjectName,
          mockContentType,
          60,
          envWithoutKey
        )
      ).rejects.toThrow("OCI_PRIVATE_KEY environment variable is not set");
    });
  });

  describe("Edge cases and error handling", () => {
    it("handles network errors during upload", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error("Network error")
      );

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const mockBuffer = new Uint8Array([1, 2, 3]);

      await expect(
        uploadToOCI(mockConfig, "test.txt", mockBuffer, "text/plain", mockEnv)
      ).rejects.toThrow("Network error");
    });

    it("handles network errors during delete", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error("Network error")
      );

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        deleteFromOCI(mockConfig, "test.txt", mockEnv)
      ).rejects.toThrow("Network error");
    });

    it("handles network errors during list", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error("Network error")
      );

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        listOCIObjects(mockConfig, mockEnv)
      ).rejects.toThrow("Network error");
    });

    it("handles network errors during presigned URL generation", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error("Network error")
      );

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        generatePresignedUrl(mockConfig, "test.txt", 60, mockEnv)
      ).rejects.toThrow("Network error");
    });

    it("handles network errors during presigned URL for upload generation", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(
        new Error("Network error")
      );

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      await expect(
        generatePresignedUrlForUpload(
          mockConfig,
          "test.txt",
          "text/plain",
          60,
          mockEnv
        )
      ).rejects.toThrow("Network error");
    });
    it("uses default expiry when expiresInMinutes is not provided for upload", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({
          accessUri: "https://example.com/par/default-upload-uri",
        }),
      });

      const mockCrypto = {
        subtle: {
          digest: jest.fn().mockResolvedValue(new ArrayBuffer(32)),
          importKey: jest.fn().mockResolvedValue({}),
          sign: jest.fn().mockResolvedValue(new ArrayBuffer(64)),
        },
      };
      (global as any).crypto = mockCrypto;

      const result = await generatePresignedUrlForUpload(
        mockConfig,
        "test.txt",
        "text/plain",
        undefined as any,
        mockEnv
      );

      expect(result.url).toBe("https://example.com/par/default-upload-uri");
    });

    it("throws error when OCI_SIGNING_ALGORITHM is missing", async () => {
      const envWithoutAlg = { ...mockEnv, OCI_SIGNING_ALGORITHM: "" };
      await expect(
        uploadToOCI(mockConfig, "test.txt", new Uint8Array([1]), "text/plain", envWithoutAlg)
      ).rejects.toThrow("OCI_SIGNING_ALGORITHM environment variable is not set");
    });

    it("throws error when OCI_HASH_ALGORITHM is missing", async () => {
      const envWithoutHash = { ...mockEnv, OCI_HASH_ALGORITHM: "" };
      await expect(
        uploadToOCI(mockConfig, "test.txt", new Uint8Array([1]), "text/plain", envWithoutHash)
      ).rejects.toThrow("OCI_HASH_ALGORITHM environment variable is not set");
    });

    it("throws error when objectName is empty in generatePresignedUrl", async () => {
      await expect(
        generatePresignedUrl(mockConfig, "", 60, mockEnv)
      ).rejects.toThrow("objectName must be a non-empty string");
    });

    it("handles empty response fields in generatePresignedUrl", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({}),
      });
      const url = await generatePresignedUrl(mockConfig, "test.txt", 60, mockEnv);
      expect(url).toBe("https://objectstorage.ap-mumbai-1.oraclecloud.com");
    });

    it("handles empty response fields in generatePresignedUrlForUpload", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: jest.fn().mockResolvedValue({}),
      });
      const result = await generatePresignedUrlForUpload(mockConfig, "test.txt", "text/plain", 60, mockEnv);
      expect(result.url).toBe("https://objectstorage.ap-mumbai-1.oraclecloud.com");
    });
  });
});
