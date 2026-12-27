










import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command } from
"@aws-sdk/client-s3";
import { createHash } from "crypto";





const s3 = new S3Client({
  region: process.env.WASABI_REGION || "eu-west-2",
  endpoint: process.env.WASABI_ENDPOINT || "https://s3.eu-west-2.wasabisys.com",
  credentials: {
    accessKeyId: process.env.WASABI_ACCESS_KEY_ID!,
    secretAccessKey: process.env.WASABI_SECRET_ACCESS_KEY!
  },
  forcePathStyle: true
});

const BUCKET = process.env.WASABI_BUCKET || "vaultkeepr";










export function computeContentId(data: Buffer | Uint8Array): string {
  const hash = createHash("sha256").update(data).digest("hex");
  return `s3_${hash}`;
}





export function isS3Cid(id: string): boolean {
  return id.startsWith("s3_");
}









export function cloudFragmentKey(walletAddress: string, contentId: string): string {
  return `cloud/${walletAddress.toLowerCase()}/${contentId}`;
}

export async function getWalletCloudUsage(
  walletAddress: string
): Promise<{ totalBytes: number; sizes: Map<string, number> }> {
  const prefix = `cloud/${walletAddress.toLowerCase()}/`;
  let totalBytes = 0;
  const sizes = new Map<string, number>();
  let continuationToken: string | undefined;
  do {
    const result = await s3.send(new ListObjectsV2Command({
      Bucket: BUCKET,
      Prefix: prefix,
      ...(continuationToken ? { ContinuationToken: continuationToken } : {})
    }));
    for (const item of result.Contents ?? []) {
      if (!item.Key) continue;
      const size = item.Size ?? 0;
      sizes.set(item.Key, size);
      totalBytes += size;
    }
    continuationToken = result.IsTruncated ? result.NextContinuationToken : undefined;
  } while (continuationToken);
  return { totalBytes, sizes };
}

export async function uploadCloudFragment(
content: string,
walletAddress: string)
: Promise<string> {
  const buf = Buffer.from(content, "utf8");
  const contentId = computeContentId(buf);
  const key = `cloud/${walletAddress.toLowerCase()}/${contentId}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buf,
      ContentType: "application/octet-stream",
      Metadata: {
        "x-vk-wallet": walletAddress.toLowerCase(),
        "x-vk-cid": contentId
      }
    })
  );

  return contentId;
}





export async function uploadVaultBackup(
content: string,
walletAddress: string)
: Promise<string> {
  const buf = Buffer.from(content, "utf8");
  const contentId = computeContentId(buf);
  const key = `vaults/${walletAddress.toLowerCase()}/${contentId}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buf,
      ContentType: "application/json",
      Metadata: {
        "x-vk-wallet": walletAddress.toLowerCase(),
        "x-vk-cid": contentId
      }
    })
  );

  return contentId;
}








export async function downloadCloudFragment(
contentId: string,
walletAddress: string)
: Promise<string> {
  const key = `cloud/${walletAddress.toLowerCase()}/${contentId}`;

  const result = await s3.send(
    new GetObjectCommand({
      Bucket: BUCKET,
      Key: key
    })
  );

  const body = await result.Body?.transformToString("utf8");
  if (!body) throw new Error(`Fragment ${contentId} introuvable sur S3`);
  return body;
}




export async function downloadVaultBackup(
contentId: string,
walletAddress: string)
: Promise<string> {
  const key = `vaults/${walletAddress.toLowerCase()}/${contentId}`;

  const result = await s3.send(
    new GetObjectCommand({
      Bucket: BUCKET,
      Key: key
    })
  );

  const body = await result.Body?.transformToString("utf8");
  if (!body) throw new Error(`Vault backup ${contentId} introuvable sur S3`);
  return body;
}








export async function deleteCloudFragment(
contentId: string,
walletAddress: string)
: Promise<void> {
  const key = `cloud/${walletAddress.toLowerCase()}/${contentId}`;
  await s3.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key
    })
  );
}




export async function deleteCloudFragments(
contentIds: string[],
walletAddress: string)
: Promise<void> {
  if (!contentIds.length) return;


  const batchSize = 1000;
  for (let i = 0; i < contentIds.length; i += batchSize) {
    const batch = contentIds.slice(i, i + batchSize);
    await s3.send(
      new DeleteObjectsCommand({
        Bucket: BUCKET,
        Delete: {
          Objects: batch.map((id) => ({
            Key: `cloud/${walletAddress.toLowerCase()}/${id}`
          })),
          Quiet: true
        }
      })
    );
  }
}