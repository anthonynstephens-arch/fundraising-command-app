"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StoreImage } from "@/lib/public/storefront";

// Clear only white pixels connected to the outer edge. White printing inside
// the garment stays intact; the original Shopify asset is never changed.
export function clearExteriorWhite(pixels: Uint8ClampedArray, width: number, height: number, threshold = 240) {
  // Already-cut-out assets own their alpha mask. Flooding through transparent
  // pixels into white fabric destroys light garments (especially the shorts).
  for (let offset = 3; offset < pixels.length; offset += 4) {
    if (pixels[offset] < 255) return;
  }
  const visited = new Uint8Array(width * height);
  const queue = new Uint32Array(width * height);
  let head = 0, tail = 0;
  function visit(index: number) {
    if (visited[index]) return;
    visited[index] = 1;
    const offset = index * 4;
    const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2];
    if (pixels[offset + 3] > 0 && (Math.min(r, g, b) < threshold || Math.max(r, g, b) - Math.min(r, g, b) > 12)) return;
    queue[tail++] = index;
  }
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  while (head < tail) {
    const index = queue[head++], x = index % width;
    pixels[index * 4 + 3] = 0;
    if (x > 0) visit(index - 1);
    if (x < width - 1) visit(index + 1);
    if (index >= width) visit(index - width);
    if (index < width * (height - 1)) visit(index + width);
  }
}

export function FloatingProductImage({ image, title, secondary = false, alignCollar = false, threshold = 240 }: { image?: StoreImage; title: string; secondary?: boolean; alignCollar?: boolean; threshold?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sourceRef = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [light, setLight] = useState(false);
  const processImage = useCallback((source: HTMLImageElement) => {
          try {
            const target = canvas.current;
            if (!target) return;
            const scale = Math.min(1, 800 / Math.max(source.naturalWidth, source.naturalHeight));
            target.width = Math.round(source.naturalWidth * scale); target.height = Math.round(source.naturalHeight * scale);
            const context = target.getContext("2d", { willReadFrequently: true });
            if (!context) { setFailed(true); return; }
            context.drawImage(source, 0, 0, target.width, target.height);
            const frame = context.getImageData(0, 0, target.width, target.height);
            clearExteriorWhite(frame.data, target.width, target.height, threshold);
            const center = (Math.floor(target.height / 2) * target.width + Math.floor(target.width / 2)) * 4;
            setLight(frame.data[center] * .2126 + frame.data[center + 1] * .7152 + frame.data[center + 2] * .0722 > 170);
            // On the rack, anchor the neckline independently of transparent photo padding.
            let inset = 0;
            if (alignCollar) {
              const mid = Math.floor(target.width / 2);
              const radius = Math.max(1, Math.floor(target.width * .09));
              for (let y = 0; y < target.height * .42; y++) {
                let solid = 0;
                for (let x = mid - radius; x < mid + radius; x++) {
                  if (frame.data[(y * target.width + x) * 4 + 3] > 150) solid++;
                }
                if (solid >= radius * .45) { inset = y; break; }
              }
              context.clearRect(0, 0, target.width, target.height);
            }
            context.putImageData(frame, 0, -inset);
            setReady(true);
          } catch { setFailed(true); }
  }, [threshold, alignCollar]);
  useEffect(() => {
    setReady(false);
    setFailed(false);
    const source = sourceRef.current;
    if (source?.complete && source.naturalWidth > 0) processImage(source);
  }, [image?.url, processImage]);
  if (!image) return <span className="dmd-no-image">{title}</span>;
  const url = new URL(image.url, "https://www.fundraisercommand.com");
  if (url.hostname.endsWith("shopify.com")) url.searchParams.set("width", "800");
  return (
    <span className={"dmd-floating-image" + (secondary ? " dmd-secondary-image" : "") + (ready ? " is-ready" : "") + (failed ? " is-fallback" : "") + (light ? " is-light" : "")}>
      <img
        ref={sourceRef} src={url.toString()} crossOrigin="anonymous" alt={secondary ? "" : image.altText || title}
        loading={secondary ? "lazy" : "eager"} decoding="async" width={image.width || 1000} height={image.height || 1000}
        onError={() => setFailed(true)}
        onLoad={(event) => processImage(event.currentTarget)}
      />
      <canvas ref={canvas} aria-hidden="true" />
    </span>
  );
}
