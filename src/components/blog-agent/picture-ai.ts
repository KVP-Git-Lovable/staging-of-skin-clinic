import { supabase } from "@/integrations/supabase/client";
import type { UsageMeter } from "./cost";
import { functionErrorMessage } from "./fn-error";

export type PicQuality = "fast" | "standard" | "premium";

/** Asks the new blog-agent-picture function for one AI picture (a data address). */
export async function generatePicture(brief: string, title: string, quality: PicQuality, business?: unknown, meter?: UsageMeter): Promise<{ image: string; model?: string }> {
  const { data, error } = await supabase.functions.invoke("blog-agent-picture", { body: { brief, title, quality, business, run_id: meter?.runId } });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-picture", "The AI picture maker could not be reached."));
  if (data?.error) throw new Error(data.error);
  if (!data?.image) throw new Error("The AI picture maker sent no picture.");
  meter?.addImage(quality);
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

/**
 * Saves a picture in the shared cloud storage and returns its public address.
 * There is no quiet fallback: a picture kept only inside the browser or the blog would not
 * reach other computers, so if it cannot be stored the person is told and can try again.
 */
export async function saveBlogPicture(source: string | Blob): Promise<{ src: string; stored: true }> {
  const blob = await toJpegBlob(source);
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const uid = userData?.user?.id;
  if (userError || !uid) throw new Error("You are not signed in, so the picture could not be stored. Sign in again and retry.");
  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("blog-agent-media").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error(`The picture could not be stored in the shared storage (${error.message}). Please check the connection and try again.`);
  return { src: supabase.storage.from("blog-agent-media").getPublicUrl(path).data.publicUrl, stored: true };
}

/** True for a picture kept inside the blog itself (an old browser-only copy). */
export const isInlinePicture = (src?: string) => !!src && src.startsWith("data:image");
