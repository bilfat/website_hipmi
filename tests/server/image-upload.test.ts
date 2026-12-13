import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FileUploadField } from "@/components/shared/file-upload-field";
import {
  CLIENT_UPLOAD_CATEGORIES,
  compressImageToMax1MB,
  fetchPrivateDownloadUrl,
  MAX_COMPRESSED_IMAGE_BYTES,
  MAX_RAW_UPLOAD_BYTES,
  uploadAssetToR2,
  validateRawUploadFile,
  type ImageEncodeStepParams,
} from "@/lib/client/image-upload";
import { UPLOAD_CATEGORIES } from "@/lib/server/r2";

function makeFakeFile(sizeBytes: number, type: string, name: string): File {
  const bytes = new Uint8Array(Math.min(sizeBytes, 16));
  const file = new File([bytes], name, { type });
  if (sizeBytes !== bytes.byteLength) {
    Object.defineProperty(file, "size", { value: sizeBytes, configurable: true });
  }
  return file;
}

describe("Client Image Upload Policy & Compression Pipeline", () => {
  it("exports exact 5 MB raw limit and 1 MB compressed limit and stays strictly browser-safe", () => {
    expect(MAX_RAW_UPLOAD_BYTES).toBe(5 * 1024 * 1024);
    expect(MAX_COMPRESSED_IMAGE_BYTES).toBe(1024 * 1024);
    expect([...CLIENT_UPLOAD_CATEGORIES]).toEqual([...UPLOAD_CATEGORIES]);

    const clientUtilSource = fs.readFileSync(
      path.join(process.cwd(), "src/lib/client/image-upload.ts"),
      "utf8",
    );
    expect(clientUtilSource).not.toMatch(/next\/headers/);
    expect(clientUtilSource).not.toMatch(/lib\/server/);
    expect(clientUtilSource).not.toMatch(/@aws-sdk/);
    expect(clientUtilSource).not.toMatch(/node:/);

    const componentSource = fs.readFileSync(
      path.join(process.cwd(), "src/components/shared/file-upload-field.tsx"),
      "utf8",
    );
    expect(componentSource).toContain('"use client"');
    expect(componentSource).not.toMatch(/next\/headers/);
    expect(componentSource).not.toMatch(/lib\/server/);
    expect(componentSource).not.toMatch(/@aws-sdk/);
  });

  it("validateRawUploadFile rejects empty, > 5 MB, and disallowed MIME files", () => {
    expect(() =>
      validateRawUploadFile({ size: 0, type: "image/jpeg", name: "empty.jpg" }),
    ).toThrow("File kosong tidak valid");

    expect(() =>
      validateRawUploadFile({ size: -10, type: "image/jpeg", name: "neg.jpg" }),
    ).toThrow("File kosong tidak valid");

    expect(() =>
      validateRawUploadFile({
        size: MAX_RAW_UPLOAD_BYTES + 1,
        type: "image/jpeg",
        name: "huge.jpg",
      }),
    ).toThrow("Ukuran file maksimal 5 MB");

    expect(() =>
      validateRawUploadFile(
        { size: MAX_RAW_UPLOAD_BYTES, type: "IMAGE/JPEG", name: "exact5mb.jpg" },
        ["image/jpeg", "image/png", "image/webp"],
      ),
    ).not.toThrow();

    expect(() =>
      validateRawUploadFile(
        { size: 2048, type: "image/svg+xml", name: "xss.svg" },
        ["image/jpeg", "image/png", "image/webp"],
      ),
    ).toThrow();
  });

  it("compressImageToMax1MB skips non-images and images already <= 1 MB", async () => {
    const pdfFile = makeFakeFile(3 * 1024 * 1024, "application/pdf", "proposal.pdf");
    const encodeSpy = vi.fn();

    const pdfOut = await compressImageToMax1MB(pdfFile, { encodeStep: encodeSpy });
    expect(pdfOut).toBe(pdfFile);
    expect(encodeSpy).not.toHaveBeenCalled();

    const smallImg = makeFakeFile(MAX_COMPRESSED_IMAGE_BYTES, "image/png", "small.png");
    const smallOut = await compressImageToMax1MB(smallImg, { encodeStep: encodeSpy });
    expect(smallOut).toBe(smallImg);
    expect(encodeSpy).not.toHaveBeenCalled();
  });

  it("compressImageToMax1MB steps dimensions and quality until <= 1 MB and converts output to WebP", async () => {
    const bigPhoto = makeFakeFile(4 * 1024 * 1024, "image/jpeg", "camera.jpg");
    const attempts: ImageEncodeStepParams[] = [];

    const compressed = await compressImageToMax1MB(bigPhoto, {
      encodeStep: async (params) => {
        attempts.push(params);
        // Pass once dimension <= 1600 and quality <= 0.78
        if (params.maxDimension <= 1600 && params.quality <= 0.78) {
          return makeFakeFile(720_000, "image/webp", "out.webp");
        }
        return makeFakeFile(1_500_000, "image/webp", "still-big.webp");
      },
    });

    expect(attempts.length).toBeGreaterThan(1);
    expect(attempts[0].maxDimension).toBe(2048);
    expect(attempts[0].quality).toBe(0.88);
    expect(compressed.size).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_BYTES);
    expect(compressed.type).toBe("image/webp");
    expect(compressed.name).toBe("camera.webp");
  });

  it("compressImageToMax1MB respects preserveSharpness dimensions (1600..1024), JPEG fallback, and exhaustion error", async () => {
    const bigQris = makeFakeFile(3 * 1024 * 1024, "image/png", "qris.png");
    const qrisAttempts: ImageEncodeStepParams[] = [];

    const qrisOut = await compressImageToMax1MB(bigQris, {
      preserveSharpness: true,
      encodeStep: async (params) => {
        qrisAttempts.push(params);
        if (params.maxDimension === 1024 && params.quality <= 0.68) {
          return makeFakeFile(850_000, "image/jpeg", "qris.jpg");
        }
        return makeFakeFile(1_400_000, "image/jpeg", "qris-big.jpg");
      },
    });

    expect(qrisAttempts[0].maxDimension).toBe(1600);
    expect(qrisAttempts.every((a) => a.maxDimension >= 1024)).toBe(true);
    expect(qrisOut.type).toBe("image/jpeg");
    expect(qrisOut.name).toBe("qris.jpg");
    expect(qrisOut.size).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_BYTES);

    await expect(
      compressImageToMax1MB(bigQris, {
        preserveSharpness: true,
        encodeStep: async () => makeFakeFile(1_500_000, "image/webp", "never-small.webp"),
      }),
    ).rejects.toThrow(/1 MB/);
  });

  it("uploadAssetToR2 rejects > 5 MB raw files before fetching and performs presign + PUT for compressed images and PDFs", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const oversized = makeFakeFile(MAX_RAW_UPLOAD_BYTES + 1, "image/jpeg", "too-large.jpg");
    await expect(
      uploadAssetToR2({
        file: oversized,
        category: "avatar",
        entityId: "user-1",
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow("Ukuran file maksimal 5 MB");
    expect(fetchMock).not.toHaveBeenCalled();

    // Compressed image flow: 4 MB JPEG -> 640 KB WebP -> presign -> PUT
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            data: {
              uploadUrl: "https://r2-upload.example.com/signed-put",
              objectKey: "avatars/user-1/uuid-photo.webp",
              bucketType: "public",
              publicUrl: "https://media.hipmitelkom.org/avatars/user-1/uuid-photo.webp",
              expiresInSec: 120,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const rawPhoto = makeFakeFile(4 * 1024 * 1024, "image/jpeg", "photo.jpg");
    const result = await uploadAssetToR2({
      file: rawPhoto,
      category: "avatar",
      entityId: "user-1",
      fetchImpl: fetchMock,
      encodeStep: async () => makeFakeFile(640_000, "image/webp", "photo.webp"),
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [presignUrl, presignInit] = fetchMock.mock.calls[0];
    expect(presignUrl).toBe("/api/v1/storage/presign-upload");
    expect(presignInit?.method).toBe("POST");
    expect(JSON.parse(String(presignInit?.body))).toEqual({
      category: "avatar",
      entityId: "user-1",
      mimeType: "image/webp",
      sizeBytes: 640_000,
      fileName: "photo.webp",
    });

    const [putUrl, putInit] = fetchMock.mock.calls[1];
    expect(putUrl).toBe("https://r2-upload.example.com/signed-put");
    expect(putInit?.method).toBe("PUT");
    expect((putInit?.headers as Record<string, string>)["Content-Type"]).toBe("image/webp");

    expect(result).toEqual({
      objectKey: "avatars/user-1/uuid-photo.webp",
      publicUrl: "https://media.hipmitelkom.org/avatars/user-1/uuid-photo.webp",
      fileName: "photo.webp",
      sizeBytes: 640_000,
      mimeType: "image/webp",
      bucketType: "public",
    });

    // Hybrid PDF <= 5 MB passes directly without compression
    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            data: {
              uploadUrl: "https://r2-upload.example.com/signed-pdf",
              objectKey: "tickets/res-1/uuid-receipt.pdf",
              bucketType: "private",
              publicUrl: null,
              expiresInSec: 120,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const pdfProof = makeFakeFile(2_500_000, "application/pdf", "receipt.pdf");
    const pdfRes = await uploadAssetToR2({
      file: pdfProof,
      category: "ticket_payment_proof",
      entityId: "res-1",
      fetchImpl: fetchMock,
    });
    expect(pdfRes.bucketType).toBe("private");
    expect(pdfRes.publicUrl).toBeNull();
    expect(pdfRes.sizeBytes).toBe(2_500_000);
    expect(pdfRes.mimeType).toBe("application/pdf");
  });

  it("fetchPrivateDownloadUrl calls presign-download and surfaces errors", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          data: {
            downloadUrl: "https://r2-signed.example.com/private/tickets/res-1/proof.webp",
            expiresInSec: 600,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const url = await fetchPrivateDownloadUrl("tickets/res-1/proof.webp", fetchMock);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/storage/presign-download?key=tickets%2Fres-1%2Fproof.webp",
      { method: "GET" },
    );
    expect(url).toBe("https://r2-signed.example.com/private/tickets/res-1/proof.webp");

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ ok: false, error: { code: "FORBIDDEN", message: "Akses ditolak" } }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      ),
    );
    await expect(
      fetchPrivateDownloadUrl("tickets/res-1/proof.webp", fetchMock),
    ).rejects.toThrow("Akses ditolak");
  });

  it("FileUploadField renders tabIndex=-1 on hidden file input, honors controlled value={null}, and renders private vs public previews cleanly", () => {
    const prevBase = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL = "https://media.hipmitelkom.org";
    try {
      const emptyHtml = renderToStaticMarkup(
        createElement(FileUploadField, {
          category: "avatar",
          entityId: "user-1",
          value: null,
          label: "Foto Profil",
          onUploaded: () => {},
        }),
      );
      expect(emptyHtml).toContain('type="file"');
      expect(emptyHtml).toContain('tabindex="-1"');
      expect(emptyHtml).toContain("Belum ada file diunggah");
      expect(emptyHtml).toContain("Pilih File");
      expect(emptyHtml).not.toContain("<img");

      const publicHtml = renderToStaticMarkup(
        createElement(FileUploadField, {
          category: "avatar",
          entityId: "user-1",
          value: "avatars/user-1/photo.webp",
          label: "Foto Profil",
          onUploaded: () => {},
        }),
      );
      expect(publicHtml).toContain(
        'src="https://media.hipmitelkom.org/avatars/user-1/photo.webp"',
      );
      expect(publicHtml).toContain("Ganti File");

      const privateHtml = renderToStaticMarkup(
        createElement(FileUploadField, {
          category: "ticket_payment_proof",
          entityId: "res-1",
          value: "tickets/res-1/proof.webp",
          label: "Bukti Transfer",
          onUploaded: () => {},
        }),
      );
      expect(privateHtml).toContain("Lihat File Privat");
      expect(privateHtml).not.toContain("<img");
    } finally {
      if (prevBase === undefined) {
        delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
      } else {
        process.env.NEXT_PUBLIC_R2_PUBLIC_URL = prevBase;
      }
    }
  });

  it("uploadAssetToR2 falls back to same-origin POST /api/v1/storage/upload when direct R2 PUT fails (CORS) and infers empty file.type from extension", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            data: {
              uploadUrl: "https://r2-upload.example.com/blocked-cors",
              objectKey: "tickets/res-1/uuid-bukti.jpg",
              bucketType: "private",
              publicUrl: null,
              expiresInSec: 120,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: true,
            data: {
              objectKey: "tickets/res-1/proxy-bukti.jpg",
              bucketType: "private",
              publicUrl: null,
              fileName: "bukti.jpg",
              sizeBytes: 120_000,
              mimeType: "image/jpeg",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    // Simulate OS reporting empty MIME type ("") on a valid .jpg payment proof
    const emptyMimeProof = makeFakeFile(120_000, "", "bukti.jpg");
    const result = await uploadAssetToR2({
      file: emptyMimeProof,
      category: "ticket_payment_proof",
      entityId: "res-1",
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toBe("/api/v1/storage/upload");
    expect(result).toEqual({
      objectKey: "tickets/res-1/proxy-bukti.jpg",
      publicUrl: null,
      fileName: "bukti.jpg",
      sizeBytes: 120_000,
      mimeType: "image/jpeg",
      bucketType: "private",
    });
  });
});
