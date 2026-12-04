// src/components/common/hls-video-player.tsx
'use client';

import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { FileRef } from '@/types/api';
import { cn } from '@/lib/utils';

interface HlsVideoPlayerProps {
  file: FileRef;
  className?: string;
}

export function HlsVideoPlayer({ file, className }: HlsVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    let hlsInstance: Hls | null = null;
    const v = file.video;

    if (v?.status === 'ready' && v.hlsUrl) {
      if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
        videoEl.src = v.hlsUrl;
      } else if (Hls.isSupported()) {
        hlsInstance = new Hls();
        hlsInstance.loadSource(v.hlsUrl);
        hlsInstance.attachMedia(videoEl);
      } else if (file.location) {
        videoEl.src = file.location;
      }
      if (v.posterUrl) {
        videoEl.poster = v.posterUrl;
      }
    } else if (file.location) {
      videoEl.src = file.location;
      if (v?.posterUrl) {
        videoEl.poster = v.posterUrl;
      }
    }

    return () => {
      if (hlsInstance) {
        hlsInstance.destroy();
      }
    };
  }, [file]);

  return (
    <video
      ref={videoRef}
      controls
      playsInline
      preload="metadata"
      className={cn('w-full rounded-xl bg-black max-h-96', className)}
    />
  );
}
