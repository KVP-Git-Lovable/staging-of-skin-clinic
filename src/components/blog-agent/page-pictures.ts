import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "./fn-error";

export interface PagePicture {
  src: string;
  alt: string;
}

/** Asks the blog-agent-page-images function which pictures a web page shows. It only reads the page. */
export async function findPagePictures(url: string): Promise<{ pictures: PagePicture[]; page: string }> {
  const { data, error } = await supabase.functions.invoke("blog-agent-page-images", { body: { url } });
  if (error) throw new Error(await functionErrorMessage(error, "blog-agent-page-images", "The page reader could not be reached."));
  if (data?.error) throw new Error(data.error);
  return { pictures: (data?.pictures ?? []) as PagePicture[], page: String(data?.page ?? url) };
}
