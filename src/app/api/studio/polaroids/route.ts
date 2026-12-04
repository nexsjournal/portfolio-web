import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { deletePolaroidPhoto, listAllPolaroidPhotos } from "@/lib/polaroid-gallery";
import { hasStudioSession } from "@/lib/studio-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!hasStudioSession(request)) {
    return NextResponse.json({ error: "未登录。" }, { status: 401 });
  }
  return NextResponse.json({ photos: await listAllPolaroidPhotos() });
}

export async function DELETE(request: NextRequest) {
  if (!hasStudioSession(request)) {
    return NextResponse.json({ error: "未登录。" }, { status: 401 });
  }

  const body = await request.json().catch(() => null) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ error: "缺少照片 ID。" }, { status: 400 });

  try {
    const deleted = await deletePolaroidPhoto(id);
    if (!deleted) return NextResponse.json({ error: "照片不存在。" }, { status: 404 });
    revalidatePath("/polaroids");
    revalidatePath("/");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "删除失败。",
    }, { status: 500 });
  }
}
