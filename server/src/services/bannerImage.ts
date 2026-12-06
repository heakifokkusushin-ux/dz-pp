import sharp from "sharp"

const MAX_WIDTH = 4096
const MAX_HEIGHT = 2048
const MAX_DECODED_PIXELS = 32 * 1024 * 1024
const MAX_FRAMES = 120
const extensions = {
  jpeg: ".jpg",
  png: ".png",
  webp: ".webp",
  gif: ".gif",
} as const

/** Inspect dimensions, then decode every frame before the original file is published. */
export async function validateBannerImage(bytes: Buffer) {
  const image = sharp(bytes, {
    animated: true,
    failOn: "warning",
    limitInputPixels: MAX_DECODED_PIXELS,
  })
  try {
    const metadata = await image.metadata()
    const format = metadata.format
    if (!format || !(format in extensions))
      throw new Error("Unsupported banner format")
    const width = metadata.width
    const height = metadata.pageHeight ?? metadata.height
    const frames = metadata.pages ?? 1
    if (
      !width ||
      !height ||
      width > MAX_WIDTH ||
      height > MAX_HEIGHT ||
      frames > MAX_FRAMES ||
      width * height * frames > MAX_DECODED_PIXELS
    ) {
      throw new Error("Banner dimensions or animation exceed the image limits")
    }
    // metadata() alone does not validate compressed pixel data. Drain a raw decode
    // without retaining the full decoded image in a second Buffer.
    for await (const _chunk of image.raw()) {
      /* consume every decoded frame */
    }
    return {
      extension: extensions[(format as keyof typeof extensions)],
      width,
      height,
    }
  } finally {
    image.destroy()
  }
}
