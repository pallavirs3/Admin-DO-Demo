const DO_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673';

class ImageAPI {
  // Upload image using Digital Ocean's pre-signed URL workflow
  async uploadImage(imageFile) {
    try {
      // Step 1: Request pre-signed URL from Digital Ocean
      const presignResponse = await fetch(`${DO_BASE_URL}/resource/GeneratePreSignedUrl`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-amz-acl': 'public-read'
        },
        body: JSON.stringify({
          files: [{
            fileName: imageFile.name,
            mimeType: imageFile.type
          }]
        })
      });

      if (!presignResponse.ok) {
        const errorText = await presignResponse.text();
        throw new Error(`Failed to get pre-signed URL: ${presignResponse.status} - ${errorText}`);
      }

      const presignData = await presignResponse.json();
      console.log('Pre-signed URL response:', presignData);

      if (!presignData.urls || presignData.urls.length === 0) {
        throw new Error('No pre-signed URLs received from server');
      }

      const urlData = presignData.urls[0];

      // Step 2: Upload file directly to Digital Ocean Spaces
      const uploadResponse = await fetch(urlData.uploadURL, {
        method: 'PUT',
        headers: {
          'x-amz-acl': 'public-read'
        },
        body: imageFile
      });

      if (!uploadResponse.ok) {
        const errorText = await uploadResponse.text();
        throw new Error(`Failed to upload image: ${uploadResponse.status} - ${errorText}`);
      }

      console.log('Image uploaded successfully to:', urlData.publicURL);

      // Return the public URL in multiple formats for compatibility
      return {
        url: urlData.publicURL,
        imageUrl: urlData.publicURL,
        image_url: urlData.publicURL
      };
    } catch (error) {
      console.error('Image upload failed:', error);
      throw error;
    }
  }
}

export default new ImageAPI();