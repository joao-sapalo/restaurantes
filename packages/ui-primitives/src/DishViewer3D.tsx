'use client';
import { useEffect } from 'react';
import type { DishMedia } from '@mesaviva/menu-core';

// React 19: os elementos personalizados declaram-se no JSX do módulo 'react'
declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': Record<string, unknown>;
    }
  }
}

/**
 * Visualizador partilhado por todos os temas.
 * <model-viewer> escolhe sozinho: WebXR/Scene Viewer (Android), Quick Look (iOS) ou 3D rodável.
 * Sem modelo, mostra vídeo; sem vídeo, mostra a foto.
 */
export function DishViewer3D({ media, alt, onArOpen }: { media: DishMedia; alt: string; onArOpen?: () => void }) {
  useEffect(() => {
    import('@google/model-viewer');
  }, []);

  if (media.modelGlbUrl) {
    return (
      <model-viewer
        src={media.modelGlbUrl}
        ios-src={media.modelUsdzUrl}
        alt={alt}
        poster={media.imageUrl}
        ar
        ar-modes="webxr scene-viewer quick-look"
        ar-scale="fixed"
        ar-placement="floor"
        camera-controls
        loading="eager"
        onClick={onArOpen}
        style={{ width: '100%', height: 360 }}
      >
        <button slot="ar-button">Ver na minha mesa</button>
      </model-viewer>
    );
  }
  if (media.videoHlsUrl) {
    return <video src={media.videoHlsUrl} poster={media.imageUrl} controls playsInline muted style={{ width: '100%' }} />;
  }
  if (media.imageUrl) return <img src={media.imageUrl} alt={alt} style={{ width: '100%' }} />;
  return <div role="img" aria-label={alt} style={{ width: '100%', height: 160, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.06)', fontSize: 48 }}>🍽️</div>;
}
