import { NextResponse } from "next/server";
import { assertPermission, AuthError } from "@/lib/auth";
import { storeFile } from "@/lib/storage";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  try {
    await assertPermission(["media.create", "pages.edit", "posts.edit", "team.edit", "services.edit", "gallery.create", "settings.manage", "seo.edit", "specialities.edit", "locations.edit", "testimonials.edit"]);
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
    const folder = String(form.get("folder") || "general");
    const { url, filename } = await storeFile(file, folder);
    const media = await db.media.create({
      data: { url, filename, mime: file.type, size: file.size, folder, alt: String(form.get("alt") || "") || null },
    });
    return NextResponse.json({ url, id: media.id });
  } catch (e) {
    const status = e instanceof AuthError ? e.status : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status });
  }
}
