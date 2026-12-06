import sharp from "sharp"
import { describe, expect, it } from "vitest"
import { validateBannerImage } from "./bannerImage.js"

describe("banner image validation", () => {
  it.each(["jpeg", "png", "gif", "webp"] as const)(
    "decodes valid %s images",
    async (format) => {
      const bytes = await sharp({
        create: { width: 32, height: 16, channels: 3, background: "red" },
      })
        .toFormat(format)
        .toBuffer()
      expect(await validateBannerImage(bytes)).toMatchObject({
        width: 32,
        height: 16,
      })
    },
  )

  it.each([
    Buffer.from([255, 216, 0, 0]),
    Buffer.from("47494638396101000100", "hex"),
  ])("rejects header-only files", async (bytes) => {
    await expect(validateBannerImage(bytes)).rejects.toThrow()
  })

  it("rejects a truncated image even when metadata can be read", async () => {
    const bytes = await sharp({
      create: { width: 256, height: 256, channels: 3, background: "red" },
    })
      .jpeg()
      .toBuffer()
    await expect(
      validateBannerImage(bytes.subarray(0, bytes.length - 100)),
    ).rejects.toThrow()
  })

  it("rejects oversized dimensions and unsupported content", async () => {
    const bytes = await sharp({
      create: { width: 4097, height: 1, channels: 3, background: "red" },
    })
      .png()
      .toBuffer()
    await expect(validateBannerImage(bytes)).rejects.toThrow()
    await expect(
      validateBannerImage(
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
        ),
      ),
    ).rejects.toThrow()
  })
})
