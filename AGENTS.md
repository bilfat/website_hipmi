<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Storage & Upload Rules (HIPMI CENTRAL)

- **Batas Upload Maksimal 5 MB & Kompresi Otomatis ≤ 1 MB:** Seluruh fitur upload file/gambar di aplikasi ini wajib membatasi ukuran input maksimal **5 MB** (`MAX_RAW_UPLOAD_BYTES = 5 * 1024 * 1024`), dan seluruh unggahan gambar/foto (profil, logo/branding, poster, QRIS, dokumentasi, bukti bayar gambar) wajib dikompresi otomatis oleh sistem menjadi **≤ 1 MB** (`MAX_COMPRESSED_IMAGE_BYTES = 1 * 1024 * 1024`) sebelum diunggah ke Cloudflare R2 (`hipmi-public` atau `hipmi-private`).
- **Endpoint Storage Resmi:** Gunakan `/api/v1/storage/presign-upload` dan `/api/v1/storage/presign-download` (atau komponen `<FileUploadField>` / helper di `src/lib/client/image-upload.ts`), jangan gunakan base64 `FileReader.readAsDataURL` atau endpoint non-standar.
