import React, { useState } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';

// Base URLs for API calls
const NJS_BASE_URL = 'https://njs-01.optimuslab.space/booking_system';
const DO_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673';

// Helper to determine which base URL to use
const getBaseURL = (endpoint) => {
  const migratedEndpoints = [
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

    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('text/plain')) {
      return await response.text();
    }

    return await response.json();
  } catch (error) {
    console.error('API request error:', error);
    throw error;
  }
};

function NotificationTab({ resource, onUpdate }) {
  const [content, setContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Fetch MongoDB data on mount to populate notification message
  React.useEffect(() => {
    const fetchMongoData = async () => {
      if (!resource.mongo_id) {
        console.warn('NotificationTab: No mongo_id available, cannot fetch notification data');
        return;
      }

      try {
        console.log('NotificationTab: Fetching MongoDB data for mongo_id:', resource.mongo_id);
        const mongoData = await apiRequest(`/resource/getMongoDbResourceData/${resource.mongo_id}`, 'GET');
        console.log('NotificationTab: MongoDB data received:', mongoData);

        // Update content with notification message from MongoDB
        if (mongoData.notification && mongoData.notification.message) {
          setContent(mongoData.notification.message);
          console.log('NotificationTab: Notification message populated from MongoDB');
        }
      } catch (error) {
        console.error('NotificationTab: Error fetching MongoDB data:', error);
      }
    };

    fetchMongoData();
  }, [resource.mongo_id]);

  const handleSave = async () => {
    try {
      setIsSaving(true);

      // Use the resource.id (main resource UUID), not mongo_id
      const resourceId = resource.id;

      if (!resourceId) {
        throw new Error('Resource ID not found');
      }

      // Format request according to PATCH spec
      // Only send the notification field (partial update)
      const requestBody = {
        notification: {
          message: content
        }
      };

      console.log('NotificationTab: Updating notification for resource ID:', resourceId);
      console.log('NotificationTab: Update request body:', requestBody);

      // Use PATCH method for partial updates
      const response = await apiRequest(`/resource/updateMongoDbResourceData/${resourceId}`, 'PATCH', requestBody);
      console.log('NotificationTab: Update response:', response);

      const successMessage = document.createElement('div');
      successMessage.className =
        'fixed top-4 right-4 bg-[#79C485] text-white px-6 py-3 rounded-lg shadow-lg z-50';
      successMessage.textContent = 'Notification updated successfully!';
      document.body.appendChild(successMessage);

      setTimeout(() => {
        if (successMessage.parentNode) {
          successMessage.parentNode.removeChild(successMessage);
        }
      }, 3000);

      if (onUpdate) {
        await onUpdate();
      }
    } catch (err) {
      console.error('NotificationTab: Save error:', err);
      alert('Failed to update notification: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };
  const modules = {
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      ['bold', 'italic', 'underline'],
      [{ color: [] }, { background: [] }],
      [{ list: 'ordered' }, { list: 'bullet' }],
      [{ align: [] }],
      ['link', 'clean'],
    ],
  };

  const formats = [
    'header',
    'bold',
    'italic',
    'underline',
    'color',
    'background',
    'list',
    'bullet',
    'align',
    'link',
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-2">Notification</h2>
        <p className="text-sm text-gray-500">
          Configure rich text notification for this resource. This content can include formatted
          text and colors.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Notification Message
        </label>
        <div className="border border-gray-300 rounded-lg overflow-hidden bg-white">
          <ReactQuill
            theme="snow"
            value={content}
            onChange={setContent}
            modules={modules}
            formats={formats}
            style={{ height: '220px' }}
          />
        </div>
      </div>

      <div>
        <h3 className="text-sm font-medium text-gray-700 mb-2">Preview</h3>
        <div className="border border-gray-200 rounded-lg bg-gray-50 p-4 min-h-[120px]">
          {content && content.trim() ? (
            <div
              className="prose prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: content }}
            />
          ) : (
            <p className="text-sm text-gray-400">
              The notification preview will appear here as you type.
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
        <button
          type="button"
          onClick={() => setContent(resource.notification_html || '')}
          disabled={isSaving}
          className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Reset
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
        >
          {isSaving && (
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
          )}
          Save
        </button>
      </div>
    </div>
  );
}

export default NotificationTab;

