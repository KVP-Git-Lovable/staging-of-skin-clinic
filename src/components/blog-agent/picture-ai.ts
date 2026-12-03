import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "./fn-error";

export type PicQuality = "fast" | "standard" | "premium";

/** Asks the new blog-agent-picture function for one AI picture (a data address). */
export async function generatePicture(brief: string, title: string, quality: PicQuality, business?: unknown): Promise<{ image: string; model?: string }> {
  const { data, error } = await supabase.functions.invoke("blog-agent-picture", { body: { brief, title, quality, business } });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-picture", "The AI picture maker could not be reached."));
  if (data?.error) throw new Error(data.error);
  if (!data?.image) throw new Error("The AI picture maker sent no picture.");
  return { image: data.image as string, model: data.model };
}

/** Redraws a picture (data address or file) as a smaller JPEG so it saves quickly. */
export function toJpegBlob(source: string | Blob, maxSide = 1400, quality = 0.84): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (typeof source !== "string") URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error("This browser could not prepare the picture."));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The picture could not be prepared."))), "image/jpeg", quality);
    };
    img.onerror = () => {
      if (typeof source !== "string") URL.revokeObjectURL(url);
      reject(new Error("That picture could not be opened."));
    };
    img.src = url;
  });
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("The picture could not be read."));
    r.readAsDataURL(b);
  });

/**
 * Saves a picture in the Blog Agent storage and returns its public address. If storage is not
 * set up yet (or the person has no permission), the picture is kept inside the blog instead,
 * so nothing is lost.
 */
export async function saveBlogPicture(source: string | Blob): Promise<{ src: string; stored: boolean }> {
  const blob = await toJpegBlob(source);
  try {
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (uid) {
      const path = `${uid}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from("blog-agent-media").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (!error) return { src: supabase.storage.from("blog-agent-media").getPublicUrl(path).data.publicUrl, stored: true };
    }
  } catch {
    /* fall back to keeping the picture inside the blog */
  }
  // Kept inside the blog: make it smaller still so the blog stays light.
  const small = await toJpegBlob(blob, 1000, 0.75);
  return { src: await blobToDataUrl(small), stored: false };
}
