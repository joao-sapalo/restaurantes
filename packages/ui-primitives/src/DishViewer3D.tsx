'use client';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

// React 19: os elementos personalizados declaram-se no JSX do módulo 'react'
declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': Record<string, unknown>;
    }
  }
}

interface ModelViewerElement extends HTMLElement {
  canActivateAR: boolean;
  activateAR(): Promise<void>;
}

export interface DishModelHandle {
  /** Abre a realidade aumentada nativa (Scene Viewer no Android, Quick Look no iOS, WebXR). Devolve false se o telemóvel não suportar. */
  openAR(): boolean;
}

/**
 * Prato em 3D, rodável com o dedo, que pode ser posto "em cima da mesa" com a câmara.
 * Usa <model-viewer>: escolhe sozinho a tecnologia de AR do telemóvel. O tamanho é fixo (ar-scale="fixed"),
 * por isso o prato aparece em tamanho real se o modelo estiver em metros.
 */
export const DishModel = forwardRef<DishModelHandle, { glbUrl: string; usdzUrl?: string; posterUrl?: string; alt: string; onArSupport?: (ok: boolean) => void }>(
  function DishModel({ glbUrl, usdzUrl, posterUrl, alt, onArSupport }, ref) {
    const el = useRef<ModelViewerElement>(null);
    const [ready, setReady] = useState(false);

    useEffect(() => {
      let alive = true;
      import('@google/model-viewer').then(() => alive && setReady(true));
      return () => { alive = false; };
    }, []);

    useEffect(() => {
      const node = el.current;
      if (!ready || !node) return;
      const report = () => onArSupport?.(Boolean(node.canActivateAR));
      node.addEventListener('load', report);
      report();
      return () => node.removeEventListener('load', report);
    }, [ready, onArSupport]);

    useImperativeHandle(ref, () => ({
      openAR() {
        const node = el.current;
        if (!node?.canActivateAR) return false;
        void node.activateAR();
        return true;
      },
    }), []);

    return (
      <model-viewer
        ref={el}
        src={glbUrl}
        ios-src={usdzUrl}
        alt={alt}
        poster={posterUrl}
        ar
        ar-modes="webxr scene-viewer quick-look"
        ar-scale="fixed"
        ar-placement="floor"
        camera-controls
        touch-action="pan-y"
        shadow-intensity="1"
        loading="eager"
        style={{ width: '100%', height: '100%' }}
      >
        {/* O botão de AR é do ecrã; escondemos o do model-viewer */}
        <span slot="ar-button" />
      </model-viewer>
    );
  },
);
