import React, { useState, useEffect } from 'react';

// Base URLs for API calls
const NJS_BASE_URL = 'https://njs-01.optimuslab.space/booking_system';
const DO_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673';

// Helper to determine which base URL to use
const getBaseURL = (endpoint) => {
  const migratedEndpoints = [
    '/resource/getMongoDbResourceData',  // Get MongoDB resource data
    '/resource/updateMongoDbResourceData',  // Update MongoDB resource data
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

    return await response.json();
  } catch (error) {
    console.error('API request error:', error);
    throw error;
  }
};

function FeaturesTab({ resource, onUpdate }) {
  const [features, setFeatures] = useState({});
  const [amenities, setAmenities] = useState({});
  const [security, setSecurity] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadFeaturesData = async () => {
      try {
        setIsLoading(true);
        console.log('Loading features data for resource:', resource);

        // GET endpoint uses mongo_id (MongoDB ObjectId)
        const mongoId = resource.mongo_id;
        console.log('Using mongo_id for GET:', mongoId);
        console.log('Full resource object keys:', Object.keys(resource));

        if (!mongoId) {
          console.error('❌ No mongo_id found in resource');
          console.error('Resource object:', resource);
          console.error('The backend /resource/viewAllResource endpoint must return mongo_id field');
          // Initialize with empty objects
          setFeatures({});
          setAmenities({});
          setSecurity({});
          setIsLoading(false);
          return;
        }

        // Fetch MongoDB data - GET uses mongo_id (MongoDB ObjectId)
        const mongoData = await apiRequest(`/resource/getMongoDbResourceData/${mongoId}`, 'GET');
        console.log('Fetched MongoDB data:', mongoData);

        // Extract features, amenities, security
        const featuresObj = {};
        const amenitiesObj = {};
        const securityObj = {};

        // Features
        Object.entries(mongoData.features || {}).forEach(([key, value]) => {
          featuresObj[key] = typeof value === 'object' ? value.enabled : value;
        });

        // Amenities
        Object.entries(mongoData.amenities || {}).forEach(([key, value]) => {
          amenitiesObj[key] = typeof value === 'object' ? value.enabled : value;
        });

        // Security
        Object.entries(mongoData.security || {}).forEach(([key, value]) => {
          securityObj[key] = typeof value === 'object' ? value.enabled : value;
        });

        console.log('Processed features:', featuresObj);
        console.log('Processed amenities:', amenitiesObj);
        console.log('Processed security:', securityObj);

        setFeatures(featuresObj);
        setAmenities(amenitiesObj);
        setSecurity(securityObj);
      } catch (error) {
        console.error('Error loading features data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadFeaturesData();
  }, [resource]);

  const handleItemToggle = (category, itemId, value) => {
    if (category === 'features') {
      setFeatures(prev => ({ ...prev, [itemId]: value }));
    } else if (category === 'amenities') {
      setAmenities(prev => ({ ...prev, [itemId]: value }));
    } else if (category === 'security') {
      setSecurity(prev => ({ ...prev, [itemId]: value }));
    }
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);

      // Use the Hapio resource ID, NOT mongo_id
      const resourceId = resource.id;

      if (!resourceId) {
        throw new Error('Resource ID not found in resource data');
      }

      // Format the data according to the PATCH /resource/updateMongoDbResourceData/:resource_id spec
      // Resource ID is in the URL path, not in the request body
      const requestBody = {
        features: Object.entries(features).reduce((acc, [key, value]) => {
          acc[key] = { enabled: value };
          return acc;
        }, {}),
        amenities: Object.entries(amenities).reduce((acc, [key, value]) => {
          acc[key] = { enabled: value };
          return acc;
        }, {}),
        security: Object.entries(security).reduce((acc, [key, value]) => {
          acc[key] = { enabled: value };
          return acc;
        }, {})
      };

      console.log('FeaturesTab: Updating features with resource ID:', resourceId);
      console.log('FeaturesTab: Request body:', requestBody);

      // MIGRATED: Use PATCH to /resource/updateMongoDbResourceData/:resource_id
      const response = await apiRequest(`/resource/updateMongoDbResourceData/${resourceId}`, 'PATCH', requestBody);

      console.log('FeaturesTab: Update response:', response);

      // Show success message
      const successMessage = document.createElement('div');
      successMessage.className = 'fixed top-4 right-4 bg-[#79C485] text-white px-6 py-3 rounded-lg shadow-lg z-50';
      successMessage.textContent = 'Features updated successfully!';
      document.body.appendChild(successMessage);

      setTimeout(() => {
        if (successMessage.parentNode) {
          successMessage.parentNode.removeChild(successMessage);
        }
      }, 3000);

      if (onUpdate) onUpdate();
    } catch (error) {
      console.error('Error updating features:', error);
      alert('Failed to update features: ' + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const CategorySection = ({ title, items, category }) => (
    <div>
      <h3 className="text-lg font-semibold mb-4">{title}</h3>
      <div className="grid grid-cols-3 gap-4">
        {Object.keys(items).length === 0 ? (
          <div className="col-span-3 text-center py-8">
            <p className="text-gray-500 text-sm italic">No {title.toLowerCase()} available</p>
          </div>
        ) : (
          Object.entries(items).map(([key, value]) => (
            <div key={key}>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={value}
                  onChange={(e) => handleItemToggle(category, key, e.target.checked)}
                  className="w-4 h-4 text-blue-600 cursor-pointer"
                />
                <span className="text-sm capitalize">{key.replace(/_/g, ' ')}</span>
              </label>
            </div>
          ))
        )}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span className="ml-3 text-gray-600">Loading features...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <CategorySection title="Features" items={features} category="features" />
      <CategorySection title="Amenities" items={amenities} category="amenities" />
      <CategorySection title="Security" items={security} category="security" />

      <div className="flex justify-end pt-4 border-t border-gray-200">
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {isSaving && (
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
          )}
          {isSaving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

export default FeaturesTab;