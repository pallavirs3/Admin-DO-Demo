const BASE_FAAAS_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673';

const GENERIC_PRESIGNED_URL_ENDPOINT = `${BASE_FAAAS_URL}/S3/getPreSignedUrl`;
const HELP_DESK_PRESIGNED_URL_ENDPOINT = `${BASE_FAAAS_URL}/Helpdesk/GeneratePreSignedUrl`;

export async function getPreSignedUrl({ bucketName, objectKey, method, contentType }) {
  const body = {
    bucketName,
    objectKey,
    method,
  };

  if (contentType) {
    body.ContentType = contentType;
  }

  const response = await fetch(GENERIC_PRESIGNED_URL_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error('Failed to get pre-signed URL');
  }

  const data = await response.json();
  return data.url;
}

export async function getHelpDeskPreSignedUrls(files) {
  const payload = {
    files: files.map((file) => ({
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
    })),
  };

  const response = await fetch(HELP_DESK_PRESIGNED_URL_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // Backend may expect ACL for generated objects
      acl: 'public-read',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error('Failed to generate pre-signed URLs for helpdesk');
  }

  const data = await response.json();
  return data.urls || data; // backend can decide the final shape
}

export async function uploadFileToS3WithPreSignedUrl(file, presignedUrl) {
  const response = await fetch(presignedUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'x-amz-acl': 'public-read',
    },
    body: file,
  });

  if (!response.ok) {
    throw new Error('Failed to upload file to storage');
  }

  const urlWithoutQuery = presignedUrl.split('?')[0];
  return urlWithoutQuery;
}