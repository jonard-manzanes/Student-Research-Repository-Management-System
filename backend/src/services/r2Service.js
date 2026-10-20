const { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const localManuscripts = require('./localManuscriptStorage');

function getR2Config() {
  const endpoint = (process.env.R2_ENDPOINT || "").replace(/\/$/, "");
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME;

  if (!endpoint || !accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    throw new Error("Cloudflare R2 environment variables are not configured.");
  }

  return { endpoint, accountId, accessKeyId, secretAccessKey, bucketName };
}

function getPublicUrl(key) {
  const { endpoint, bucketName } = getR2Config();
  return `${endpoint}/${bucketName}/${key}`;
}

async function uploadPdf(file, objectKey) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new Error("A PDF file buffer is required for upload");
  }

  const { endpoint, accessKeyId, secretAccessKey, bucketName } = getR2Config();
  const r2Client = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    forcePathStyle: true,
  });

  await localManuscripts.save(objectKey, file.buffer);
  try {
    await r2Client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
        Body: file.buffer,
        ContentType: file.mimetype || "application/pdf",
        ACL: "private",
      }),
    );
  } catch (error) {
    await localManuscripts.remove(objectKey);
    throw error;
  }

  return getPublicUrl(objectKey);
}

function getObjectKey(fileUrl) {
  const { endpoint, bucketName } = getR2Config();
  const parsedEndpoint = new URL(endpoint);
  const parsedFileUrl = new URL(fileUrl);
  const prefix = `/${bucketName}/`;

  if (parsedFileUrl.origin !== parsedEndpoint.origin || !parsedFileUrl.pathname.startsWith(prefix)) {
    throw new Error("The stored manuscript file URL is not a valid object in the configured R2 bucket.");
  }

  return decodeURIComponent(parsedFileUrl.pathname.slice(prefix.length));
}

async function getPdfObject(fileUrl, options = {}) {
  const key = getObjectKey(fileUrl);
  const local = await localManuscripts.read(key);
  if (local) return local;
  const { endpoint, accessKeyId, secretAccessKey, bucketName } = getR2Config();
  const r2Client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
  });

  return r2Client.send(
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
    }),
    options,
  );
}

async function deletePdf(objectKey) {
  const { endpoint, accessKeyId, secretAccessKey, bucketName } = getR2Config();
  const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true });
  await client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: objectKey }));
  await localManuscripts.remove(objectKey);
}

function createClient() {
  const { endpoint, accessKeyId, secretAccessKey, bucketName } = getR2Config();
  return { bucketName, client: new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true }) };
}

// Generic private objects (e.g. profile photos) addressed by key rather than by stored URL.
async function uploadObject(buffer, objectKey, contentType, options = {}) {
  if (!Buffer.isBuffer(buffer)) throw new Error("A file buffer is required for upload");
  const { client, bucketName } = createClient();
  await client.send(new PutObjectCommand({ Bucket: bucketName, Key: objectKey, Body: buffer, ContentType: contentType, ACL: "private" }), options);
}

async function getObjectByKey(objectKey, options = {}) {
  const { client, bucketName } = createClient();
  return client.send(new GetObjectCommand({ Bucket: bucketName, Key: objectKey }), options);
}

module.exports = { uploadPdf, getPublicUrl, getPdfObject, getObjectKey, deletePdf, uploadObject, getObjectByKey, deleteObject: deletePdf };
