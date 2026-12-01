export type PixelCrop = { x: number; y: number; width: number; height: number };

export async function createCroppedImage(source: string, crop: PixelCrop): Promise<File> {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = source;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Could not load the selected image."));
  });

  const canvas = document.createElement("canvas");
  const outputSize = 640;
  canvas.width = outputSize;
  canvas.height = outputSize;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image editor is unavailable in this browser.");

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    crop.x, crop.y, crop.width, crop.height,
    0, 0, outputSize, outputSize,
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Could not prepare the cropped image.")), "image/jpeg", 0.9);
  });
  return new File([blob], "profile-avatar.jpg", { type: "image/jpeg" });
}
