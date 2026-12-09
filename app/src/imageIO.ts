// Pixels in and out of the browser for the Character window: a chosen file or a saved sheet
// becomes RGBA pixels for fitCore, and a finished sheet becomes a PNG again.

import type { Img } from "./fitCore.ts";

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function pixelsOf(source: ImageBitmap): Promise<Img> {
  const canvas = canvasOf(source.width, source.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("this window cannot read images");
  ctx.drawImage(source, 0, 0);
  const data = ctx.getImageData(0, 0, source.width, source.height);
  return { width: data.width, height: data.height, rgba: data.data };
}

/** A PNG, JPEG or WebP file as pixels. */
export async function fileToImg(file: Blob): Promise<Img> {
  const bitmap = await createImageBitmap(file, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  try {
    return await pixelsOf(bitmap);
  } finally {
    bitmap.close();
  }
}

/** A data URL (as the app sends saved sheets) as pixels. */
export async function urlToImg(url: string): Promise<Img> {
  const blob = await (await fetch(url)).blob();
  return fileToImg(blob);
}

function draw(img: Img): HTMLCanvasElement {
  const canvas = canvasOf(img.width, img.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("this window cannot draw images");
  const data = ctx.createImageData(img.width, img.height);
  data.data.set(img.rgba);
  ctx.putImageData(data, 0, 0);
  return canvas;
}

/** Pixels as an object URL for showing on screen. Revoke it when done. */
export async function imgToObjectUrl(img: Img): Promise<string> {
  return URL.createObjectURL(await imgToPng(img));
}

/** Pixels as a PNG file. */
export function imgToPng(img: Img): Promise<Blob> {
  return new Promise((resolve, reject) =>
    draw(img).toBlob((blob) => (blob ? resolve(blob) : reject(new Error("could not make a PNG"))), "image/png"),
  );
}

/** Bytes as base64, in chunks so large sheets don't overflow the call stack. */
export function toBase64(bytes: Uint8Array): string {
  let text = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    text += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(text);
}
