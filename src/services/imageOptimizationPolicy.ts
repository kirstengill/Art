const MB = 1024 * 1024;

export function getImageTargetBytes(originalBytes: number): number {
  if (originalBytes <= 20 * MB) return 1 * MB;
  if (originalBytes < 40 * MB) return 2.5 * MB;
  return 5 * MB;
}
