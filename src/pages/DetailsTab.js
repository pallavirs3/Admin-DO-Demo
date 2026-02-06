import React, { useState } from 'react';
import imageApi from '../services/imageApi';

// Base URLs for API calls
const NJS_BASE_URL = 'https://njs-01.optimuslab.space/booking_system';
const DO_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673';

// Helper to determine which base URL to use
const getBaseURL = (endpoint) => {
  const migratedEndpoints = [
    '/resource/updateResource',  // Update resource
    '/resource/updateMongoDbResourceData',  // Update MongoDB resource data
    '/resource/getMongoDbResourceData',  // Get MongoDB resource data
  ];
  const isMigrated = migratedEndpoints.some(migrated => endpoint.includes(migrated));
  return isMigrated ? DO_BASE_URL : NJS_BASE_URL;
};

const apiRequest = async (endpoint, method = 'GET', data = null) => {
  const BASE_URL = getBaseURL(endpoint);
  const url = `${BASE_URL}${endpoint}`;

  const options = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  };

  if (data && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
    options.body = JSON.stringify(data);
  }

  try {
    const response = await fetch(url, options);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
    }

    // Check if response is plain text
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('text/plain')) {
      return await response.text();
    }

    // Try to parse as JSON, but if it fails and looks like plain text, return as text
    const responseText = await response.text();
    try {
      return JSON.parse(responseText);
    } catch (parseError) {
      // If it's a UUID-like string, return as is
      if (responseText.match(/^[a-f0-9-]{36}$/i)) {
        return responseText;
      }
      // Otherwise, throw the parse error
      throw parseError;
    }
  } catch (error) {
    console.error('API request error:', error);
    throw error;
  }
};

function DetailsTab({ resource, onUpdate }) {
  const [formData, setFormData] = useState({
    resource_name: resource.name || '',
    category: resource.category || '',
    resource_details: resource.details?.resourceDetails || '',
    email_confirmation: resource.email_confirmation || false,
    photo_url: resource.image || null,
    custom_email_subject: resource.custom_email_subject || '',
    custom_email_body: resource.custom_email_body || ''
  });

  // Track original values to detect changes correctly
  const [originalValues, setOriginalValues] = useState({
    resource_name: resource.name || '',
    category: resource.category || '',
    resource_details: resource.details?.resourceDetails || '',
    email_confirmation: resource.email_confirmation || false,
    photo_url: resource.image || null
  });

  const [isSaving, setIsSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Fetch MongoDB data on mount to populate custom email fields
  React.useEffect(() => {
    const fetchMongoData = async () => {
      if (!resource.mongo_id) {
        console.warn('DetailsTab: No mongo_id available, cannot fetch custom email data');
        return;
      }

      try {
        console.log('DetailsTab: Fetching MongoDB data for mongo_id:', resource.mongo_id);
        const mongoData = await apiRequest(`/resource/getMongoDbResourceData/${resource.mongo_id}`, 'GET');
        console.log('DetailsTab: MongoDB data received:', mongoData);

        // Update form data with MongoDB fields
        setFormData(prev => ({
          ...prev,
          custom_email_subject: mongoData.custom_email_subject || '',
          custom_email_body: mongoData.custom_email_body || ''
        }));

        console.log('DetailsTab: Custom email fields populated from MongoDB');
      } catch (error) {
        console.error('DetailsTab: Error fetching MongoDB data:', error);
      }
    };

    fetchMongoData();
  }, [resource.mongo_id]);

  const handleSave = async () => {
    try {
      setIsSaving(true);

      // Build partial update - only send fields that changed
      // Backend wants only the changed fields, not the entire object
      const requestBody = {};

      // Check what changed and build partial update body
      // Compare against originalValues (last saved state)
      if (formData.resource_name !== originalValues.resource_name) {
        requestBody.name = formData.resource_name;
      }

      // Build metadata - check if any metadata field changed
      // IMPORTANT: Backend requires COMPLETE metadata object, not partial
      let hasMetadataChanges = false;

      if (formData.photo_url !== originalValues.photo_url) {
        hasMetadataChanges = true;
      }

      if (formData.category !== originalValues.category) {
        hasMetadataChanges = true;
      }

      if (formData.resource_details !== originalValues.resource_details) {
        hasMetadataChanges = true;
      }

      if (formData.email_confirmation !== originalValues.email_confirmation) {
        hasMetadataChanges = true;
      }

      // If ANY metadata field changed, send COMPLETE metadata object
      // IMPORTANT: Do NOT include rates here - rates are managed by RatesTab
      if (hasMetadataChanges) {
        requestBody.metadata = {
          photo_url: formData.photo_url || '',
          category: formData.category,
          resource_details: {
            description: formData.resource_details || ''
          },
          email_confirmation: formData.email_confirmation
        };
      }

      console.log('DetailsTab: Updating resource with ID:', resource.id);
      console.log('DetailsTab: Partial update request body:', JSON.stringify(requestBody, null, 2));

      // Only call API if there are actual changes
      if (Object.keys(requestBody).length > 0) {
        // Use PATCH method for partial updates
        const response = await apiRequest(`/resource/updateResource/${resource.id}`, 'PATCH', requestBody);
        console.log('DetailsTab: Update response:', response);

        // Update originalValues to reflect the successful save
        setOriginalValues({
          ...originalValues,
          resource_name: formData.resource_name,
          category: formData.category,
          resource_details: formData.resource_details,
          email_confirmation: formData.email_confirmation,
          photo_url: formData.photo_url
        });
      } else {
        console.log('DetailsTab: No changes to resource fields, skipping updateResource call');
      }

      // Update MongoDB fields (custom_email_subject, custom_email_body) separately
      // These go to updateMongoDbResourceData endpoint
      // IMPORTANT: Always call this when email_confirmation is ON
      if (formData.email_confirmation) {
        const mongoUpdateBody = {
          custom_email_subject: formData.custom_email_subject || '',
          custom_email_body: formData.custom_email_body || ''
        };

        console.log('DetailsTab: Updating MongoDB with resource ID:', resource.id);
        console.log('DetailsTab: MongoDB update body:', mongoUpdateBody);

        await apiRequest(`/resource/updateMongoDbResourceData/${resource.id}`, 'PATCH', mongoUpdateBody);
        console.log('DetailsTab: MongoDB updated successfully');
      } else {
        console.log('DetailsTab: Email confirmation is OFF, skipping MongoDB update');
      }

      // Show success message
      const successMessage = document.createElement('div');
      successMessage.className = 'fixed top-4 right-4 bg-[#79C485] text-white px-6 py-3 rounded-lg shadow-lg z-50';
      successMessage.textContent = 'Resource updated successfully!';
      document.body.appendChild(successMessage);

      setTimeout(() => {
        if (successMessage.parentNode) {
          successMessage.parentNode.removeChild(successMessage);
        }
      }, 3000);

      if (onUpdate) {
        console.log('DetailsTab: Calling onUpdate to refresh data');
        await onUpdate();
      }
    } catch (err) {
      console.error('DetailsTab: Save error:', err);
      alert('Failed to update resource: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Show immediate local preview
    const localPreview = URL.createObjectURL(file);
    setFormData((prev) => ({ ...prev, photo_url: localPreview }));

    try {
      setUploadingImage(true);
      const result = await imageApi.uploadImage(file);
      console.log('Upload result:', result);

      const imageUrl = result.image_url || result.url || result.imageUrl;
      if (!imageUrl) throw new Error('Upload did not return image URL');

      setFormData((prev) => ({ ...prev, photo_url: imageUrl }));
    } catch (err) {
      console.error('Image upload failed:', err);
      alert('Failed to upload image: ' + err.message);
      // Revert to original photo
      setFormData((prev) => ({ ...prev, photo_url: resource.image || null }));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleDiscard = () => {
    setFormData({
      resource_name: resource.name || '',
      category: resource.category || '',
      resource_details: resource.details?.resourceDetails || '',
      email_confirmation: resource.email_confirmation || false,
      photo_url: resource.image || null,
      custom_email_subject: resource.custom_email_subject || '',
      custom_email_body: resource.custom_email_body || ''
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Resource name</label>
          <input
            type="text"
            value={formData.resource_name}
            onChange={(e) => setFormData({ ...formData, resource_name: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
          <select
            value={formData.category}
            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Select a category</option>
            <option value="meeting_room">Meeting Room</option>
            <option value="conference_room">Conference Room</option>
            <option value="workspace">Workspace</option>
            <option value="desk">Desk</option>
            <option value="equipment">Equipment</option>
            <option value="other">Other</option>
          </select>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold mb-4">Email Confirmation</h3>
        <div className="flex items-center justify-between">
          <label className="text-sm text-gray-600">Send email confirmation for bookings</label>
          <label className="relative inline-block w-12 h-6 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.email_confirmation}
              onChange={(e) => setFormData({ ...formData, email_confirmation: e.target.checked })}
              className="sr-only peer"
            />
            <div className="w-12 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-500 rounded-full peer peer-checked:after:translate-x-6 peer-checked:bg-blue-600 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all"></div>
          </label>
        </div>
      </div>

      {/* Only show custom email fields when email confirmation is enabled */}
      {formData.email_confirmation && (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Custom Email Subject</label>
            <input
              type="text"
              value={formData.custom_email_subject}
              onChange={(e) => setFormData({ ...formData, custom_email_subject: e.target.value })}
              placeholder="Optional custom email subject"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Custom Email Body</label>
            <textarea
              value={formData.custom_email_body}
              onChange={(e) => setFormData({ ...formData, custom_email_body: e.target.value })}
              placeholder="Optional custom email message"
              rows="4"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Resource details</label>
        <textarea
          value={formData.resource_details}
          onChange={(e) => setFormData({ ...formData, resource_details: e.target.value })}
          placeholder="Enter resource details..."
          rows="6"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Photo</label>
        <div className="flex items-start gap-4">
          <div className="w-24 h-16 bg-gray-200 rounded flex items-center justify-center">
            {formData.photo_url ? (
              <img
                src={formData.photo_url}
                alt="Resource"
                className="w-full h-full object-cover rounded"
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
            ) : null}
            <div className="flex items-center justify-center text-gray-400" style={{ display: formData.photo_url ? 'none' : 'flex' }}>
              <span className="text-xs">No Image</span>
            </div>
          </div>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            disabled={uploadingImage}
            className="px-4 py-2 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 disabled:bg-gray-100 disabled:cursor-not-allowed"
          />
          {uploadingImage && (
            <div className="flex items-center gap-2 text-sm text-blue-600">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
              <span>Uploading...</span>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-2">The file size limit is 10MB</p>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
        <button
          onClick={handleDiscard}
          disabled={isSaving}
          className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Discard Changes
        </button>
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
        >
          {isSaving && (
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
          )}
          Save
        </button>
      </div>
    </div>
  );
}

export default DetailsTab;