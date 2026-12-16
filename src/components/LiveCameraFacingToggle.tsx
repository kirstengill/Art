import { useEffect, useState } from 'react';
import { useLocalParticipant } from '@livekit/components-react';
import { facingModeFromLocalTrack, isLocalTrack } from 'livekit-client';

interface LiveCameraFacingToggleProps {
  onError: (message: string) => void;
}

export default function LiveCameraFacingToggle({ onError }: LiveCameraFacingToggleProps) {
  const { localParticipant, cameraTrack, isCameraEnabled } = useLocalParticipant();
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    const track = cameraTrack?.videoTrack;
    if (!track || !isLocalTrack(track)) return;
    const currentMode = facingModeFromLocalTrack(track).facingMode;
    setFacingMode(currentMode === 'environment' ? 'environment' : 'user');
  }, [cameraTrack]);

  const switchCamera = async () => {
    const nextFacingMode = facingMode === 'user' ? 'environment' : 'user';
    setSwitching(true);
    try {
      const track = cameraTrack?.videoTrack;
      if (track && isLocalTrack(track)) {
        await track.restartTrack({ facingMode: nextFacingMode });
      } else {
        await localParticipant.setCameraEnabled(true, { facingMode: nextFacingMode });
      }
      setFacingMode(nextFacingMode);
    } catch (error) {
      onError(
        error instanceof Error
          ? error.message
          : 'Unable to switch cameras. Check that the selected camera is available.'
      );
    } finally {
      setSwitching(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void switchCamera()}
      disabled={switching || !isCameraEnabled}
      aria-label={`Switch to ${facingMode === 'user' ? 'rear' : 'front'} camera`}
      className="rounded-lg bg-black/65 px-3 py-2 text-xs text-white backdrop-blur transition hover:bg-black/85 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {switching
        ? 'Switching camera…'
        : `Switch to ${facingMode === 'user' ? 'rear' : 'front'} camera`}
    </button>
  );
}
