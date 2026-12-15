import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";

/** Call after ANY content/settings mutation so the public site reflects changes immediately. */
export function purgeCms() {
  revalidateTag("cms", { expire: 0 });
  revalidatePath("/", "layout");
}
