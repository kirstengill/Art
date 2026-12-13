import type { OptimizedImage } from './imageOptimization';

export async function persistImageBeforeSave<T>(
  imageKey: string | undefined,
  uploadImage: (image: OptimizedImage) => Promise<string>,
  save: (persistedImageKey: string | undefined) => Promise<T>,
  image?: OptimizedImage
): Promise<T> {
  if (!image && imageKey?.startsWith('data:image/')) {
    throw new Error('Select the image again so it can be optimised before upload.');
  }
  const persistedImageKey = image ? await uploadImage(image) : imageKey;
  return save(persistedImageKey);
}

export async function publishArtworkWithSynchronizedProfile<T>(
  imageKey: string,
  synchronizeProfile: () => Promise<void>,
  uploadImage: (image: OptimizedImage) => Promise<string>,
  saveArtwork: (persistedImageKey: string) => Promise<T>,
  image?: OptimizedImage
): Promise<T> {
  await synchronizeProfile();
  return persistImageBeforeSave(imageKey, uploadImage, (persistedImageKey) => {
    if (!persistedImageKey) {
      throw new Error('Artwork image is required before publishing.');
    }
    return saveArtwork(persistedImageKey);
  }, image);
}
