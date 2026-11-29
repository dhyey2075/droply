import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import ImageKit from "imagekit";
import { db } from "@/lib/db";
import { files, shareLinks } from "@/lib/db/schema";
import { isShareActive } from "@/lib/shares/token";

export async function GET(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  // Same response for unknown, revoked, expired, and trashed: never reveal whether a token exists.
  const unavailable = () => NextResponse.redirect(new URL("/share-unavailable", request.url));

  const [row] = await db
    .select({ link: shareLinks, file: files })
    .from(shareLinks)
    .innerJoin(files, eq(files.id, shareLinks.fileId))
    .where(eq(shareLinks.token, token));

  if (!row || !isShareActive(row.link, row.file)) return unavailable();

  // Issue a short-lived signed URL on every request (decision D4). The stored fileUrl is never sent to the visitor.
  let signedUrl: string;
  try {
    const imagekit = new ImageKit({
      publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || "",
      privateKey: process.env.IMAGEKIT_PRIVATE_KEY || "",
      urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || "",
    });
    signedUrl = imagekit.url({
      src: row.file.fileUrl,
      signed: true,
      expireSeconds: 300,
    });
  } catch (error) {
    console.error("Share link signing failed", error);
    return unavailable();
  }

  await db
    .update(shareLinks)
    .set({ viewCount: sql`${shareLinks.viewCount} + 1` })
    .where(eq(shareLinks.id, row.link.id));

  return NextResponse.redirect(signedUrl, 302);
}
