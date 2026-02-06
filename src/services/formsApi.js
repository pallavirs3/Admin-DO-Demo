import { mockForms, mockPlans, mockResponses, mockUsers } from './mockData';
// You can easily swap these base URLs
const DO_FORMS_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/forms';
const DO_PLANS_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/plans';
const DO_USERS_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/usersAuth';

// Centralized Endpoint Configuration
// Update these paths to change URL structure quickly
export const API_ENDPOINTS = {
  // Forms
  createFormStructure: `${DO_FORMS_BASE_URL}/createFormStructure`,
  updateFormSchema: `${DO_FORMS_BASE_URL}/updateFormSchemaByFormName`,
  getFormByName: `${DO_FORMS_BASE_URL}/getFormByFormName`,
  viewFormById: `${DO_FORMS_BASE_URL}/viewFormByFormId`,
  getQuestionById: `${DO_FORMS_BASE_URL}/getQuestionByQuestionId`,
  getQuestionByOptionId: `${DO_FORMS_BASE_URL}/viewQuestionByOptionId`,
  getFormLegacy: `${DO_FORMS_BASE_URL}/viewFilteredForms`, // For getAllForms

  // Plans
  getPlans: `${DO_PLANS_BASE_URL}/getPlans`,
  getPlanByPlanId: `${DO_PLANS_BASE_URL}/getPlanByPlanId`, // Added
  createPlan: `${DO_PLANS_BASE_URL}/createPlan`,
  updatePlan: `${DO_PLANS_BASE_URL}/updatePlan`,
  deletePlan: `${DO_PLANS_BASE_URL}/deletePlan`,

  // Additional Forms Endpoints (Inferred)
  deleteForm: `${DO_FORMS_BASE_URL}/deleteFormByFormId`, // Updated from deleteForm (404) to deleteFormByFormId (Pattern guess)
  bulkDeleteForms: `${DO_FORMS_BASE_URL}/deleteFormByFormId`,
  toggleFormStatus: `${DO_FORMS_BASE_URL}/updateFormStatus`,
  sendForm: `${DO_FORMS_BASE_URL}/sendForm`,

  // Form Responses
  updateFormResponse: `${DO_FORMS_BASE_URL.replace('/forms', '/formResponses')}/updateFormResponse`,
  deleteFormResponse: `${DO_FORMS_BASE_URL.replace('/forms', '/formResponses')}/deleteFormResponse`,
  viewFormResponse: `${DO_FORMS_BASE_URL.replace('/forms', '/formResponses')}/viewFormResponse`,
  viewFilteredFormResponses: `${DO_FORMS_BASE_URL.replace('/forms', '/formResponses')}/viewFilteredFormResponses`,

  // Users
  getUsers: `${DO_USERS_BASE_URL}/userGet`,
  getUserById: `${DO_USERS_BASE_URL}/getUserbyid`,
  getCurrentUser: `${DO_USERS_BASE_URL}/userMe`,
};

const USE_MOCK = false; // Set to false to use Real API

class FormsAPI {
  // Helper method to make API requests
  async apiRequest(endpoint, options = {}) {
    const isAbsolute = typeof endpoint === 'string' && /^https?:\/\//i.test(endpoint);

    if (!isAbsolute) {
      throw new Error(`Invalid API Request: Endpoint must be an absolute DigitalOcean URL. Received: ${endpoint}`);
    }

    const url = endpoint;

    // Resolve bearer token
    const token = (options && options.token)
      || (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('access_token'))
      || (typeof localStorage !== 'undefined' && localStorage.getItem('access_token'))
      || (typeof window !== 'undefined' && (window.ACCESS_TOKEN || window.BEARER_TOKEN))
      || (typeof process !== 'undefined' && process.env && process.env.REACT_APP_API_BEARER_TOKEN);

    const headers = {
      'Accept': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    };

    if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const config = {
      headers,
      ...options,
    };

    try {
      console.log(`Making API request: ${config.method || 'GET'} ${url}`);
      const response = await fetch(url, config);

      if (!response.ok) {
        let errorMessage;
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorData.error || `HTTP ${response.status}`;
        } catch {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(`API Error (${response.status}): ${errorMessage}`);
      }

      if (response.status === 204) {
        console.log('API response 204: No Content');
        return { success: true };
      }

      const data = await response.json();
      console.log(`API response received:`, data);
      // Handle { count, data: [...], body: [...], success: true } structure
      // If the response has a 'body' property, prioritize it, otherwise use 'data' or the whole response
      return data.body || data.data || data;
    } catch (error) {
      console.error('API Request failed:', error.message);
      throw error;
    }
  }

  // --- FORMS ENDPOINTS ---

  // 1. Create Form Structure
  async createForm(formData, token) {
    if (USE_MOCK) {
      console.log('Mock createForm:', formData);
      const newForm = { ...formData, _id: `form_${Date.now()}`, createdAt: new Date().toISOString(), type: 'Mock', status: 'Active' };
      mockForms.push(newForm);
      return { success: true, message: "Form structure created successfully", data: newForm };
    }
    return this.apiRequest(API_ENDPOINTS.createFormStructure, {
      method: 'POST',
      body: JSON.stringify(formData),
      token
    });
  }

  // 2. Update Form Schema By Form Name
  async updateForm(formIdOrName, formData, token) {
    if (USE_MOCK) {
      console.log('Mock updateForm:', formIdOrName, formData);
      const index = mockForms.findIndex(f => f._id === formIdOrName || f.formName === formIdOrName || f.name === formIdOrName);
      if (index !== -1) {
        mockForms[index] = { ...mockForms[index], ...formData };
        return { success: true, message: "Form schema updated successfully", data: mockForms[index] };
      }
      return { success: false, message: "Form not found" };
    }

    // Spec: { "formName": "string", "formDescription": "string", "formSchemaData": "object" }
    const body = {
      formName: formData.formName || formData.name || (typeof formIdOrName === 'string' ? formIdOrName : ''),
      formDescription: formData.formDescription || formData.description || '',
      formSchemaData: formData.formSchemaData || formData.questions?.[0] || formData.questions || null
    };

    // Pattern: Identifiy form by query param, update contents using body
    // This allows renaming without 404s (identifier remains stable in URL)
    const url = `${API_ENDPOINTS.updateFormSchema}?formName=${encodeURIComponent(formIdOrName)}`;

    console.log('Updating form by name (ID in URL):', formIdOrName);
    return this.apiRequest(url, {
      method: 'POST',
      body: JSON.stringify(body),
      token
    });
  }

  // 3. Get Form By Form Name
  async getFormByFormName(formName, token) {
    if (USE_MOCK) {
      const form = mockForms.find(f => f.formName === formName || f.name === formName);
      return { success: true, message: "Form retrieved successfully", data: form };
    }
    // User requested specifically to use this endpoint (POST, body: {formName})
    // And snippet implies direct return of object or wrapper?
    // apiRequest handles response.json().
    // User snippet response: `{ __v: 0, _id: "...", ... }`.
    // My apiRequest returns `data` from response.json().
    // If response is the object itself, `data` might be undefined if I don't handle it in `apiRequest`?
    // Wait, `apiRequest` returns `data` (whole json) line 87.
    return this.apiRequest(API_ENDPOINTS.getFormByName, {
      method: 'POST',
      body: JSON.stringify({ formName }),
      token
    });
  }

  // 4. View Form By Form Id
  async getFormById(formId, token) {
    if (USE_MOCK) {
      const form = mockForms.find(f => f._id === formId || f.id === formId);
      return form ? { ...form, success: true } : { success: false };
    }

    // Use getQuestionById as the primary "fetch by ID" per new spec if used for traversal
    // But Forms.js might use it for whole form metadata.
    const endpoint = `${API_ENDPOINTS.viewFormById}?formId=${formId}`;
    const res = await this.apiRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify({ formId, id: formId }),
      token
    });
    return res.data || res;
  }

  async getQuestion(questionId, token) {
    if (USE_MOCK) {
      return { success: true, data: { _id: questionId, question: 'Mock Question' } };
    }
    return this.apiRequest(API_ENDPOINTS.getQuestionById, {
      method: 'POST',
      body: JSON.stringify({ questionId }),
      token
    });
  }

  async getNextQuestion(questionId, optionId, token) {
    if (USE_MOCK) {
      return { success: true, data: { _id: `q_next_${Date.now()}`, question: 'Next Question' } };
    }
    // New Spec: View Question By Option Id
    // Body: { optionId }
    return this.apiRequest(API_ENDPOINTS.getQuestionByOptionId, {
      method: 'POST',
      body: JSON.stringify({ optionId }),
      token
    });
  }

  // 5. Get All Forms
  async getAllForms(token) {
    let forms = [];
    if (USE_MOCK) {
      forms = mockForms;
    } else {
      // User indicated viewFilteredForms endpoint (likely POST based on pattern)
      const res = await this.apiRequest(API_ENDPOINTS.getFormLegacy, {
        method: 'POST',
        body: JSON.stringify({}), // Empty body for 'all' or filtered
        token
      });
      forms = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
    }

    // Normalize data for UI (Forms.js implies 'name', 'workspace', 'status', 'fields')
    return forms.map(f => ({
      ...f,
      id: f._id || f.id || f.formId,
      name: f.name || f.formName || 'Untitled Form',
      workspace: f.description || f.formDescription || '', // Prioritize updatable description
      type: f.type || f.formType || f.description || f.formDescription || '', // Ensure type is populated for Plans dropdown
      status: (f.active === true || f.status === 'Active' || f.formStatus === 'published') ? 'Active' : 'Inactive',
      createdAt: f.createdAt,
      fields: f.fields || (f.formSchemaData ? [f.formSchemaData] : (f.startQuestionId ? [f.startQuestionId] : [])) // Ensure fields array exists for FormBuilder
    }));
  }

  // 6. Delete Form
  async deleteForm(formId, token) {
    if (USE_MOCK) {
      const index = mockForms.findIndex(f => f._id === formId);
      if (index !== -1) mockForms.splice(index, 1);
      return { success: true, message: "Form deleted" };
    }
    return this.apiRequest(API_ENDPOINTS.deleteForm, {
      method: 'POST',
      body: JSON.stringify({ formId }),
      token
    });
  }

  // 7. Bulk Delete Forms
  async bulkDeleteForms(formIds, token) {
    if (USE_MOCK) {
      return { success: true, message: "Forms deleted" };
    }
    return this.apiRequest(API_ENDPOINTS.bulkDeleteForms, {
      method: 'POST',
      body: JSON.stringify({ formIds }),
      token
    });
  }

  // 8. Toggle Form Status
  async toggleFormStatus(formId, status, token) {
    if (USE_MOCK) {
      return { success: true };
    }
    return this.apiRequest(API_ENDPOINTS.toggleFormStatus, {
      method: 'POST',
      body: JSON.stringify({ formId, active: status }),
      token
    });
  }

  // 9. Send Form to Customer
  async sendFormToCustomer(formId, email, name, token) {
    if (USE_MOCK) {
      return { success: true, message: "Form sent" };
    }
    return this.apiRequest(API_ENDPOINTS.sendForm, {
      method: 'POST',
      body: JSON.stringify({ formId, email, name }),
      token
    });
  }

  // 10. Form Response Endpoints
  async deleteFormResponse(formId, userId, token) {
    if (USE_MOCK) return { success: true };
    return this.apiRequest(API_ENDPOINTS.deleteFormResponse, {
      method: 'POST',
      body: JSON.stringify({ formId, userId }),
      token
    });
  }

  async viewFormResponse(formId, userId, token) {
    if (USE_MOCK) return { success: true, body: {} };
    return this.apiRequest(API_ENDPOINTS.viewFormResponse, {
      method: 'POST',
      body: JSON.stringify({ formId, userId }),
      token
    });
  }

  async updateFormResponse(payload, token) {
    if (USE_MOCK) return { success: true };
    // Spec: { formId, userId, formResponse, isApproved, isRejected }
    return this.apiRequest(API_ENDPOINTS.updateFormResponse, {
      method: 'POST',
      body: JSON.stringify(payload),
      token
    });
  }

  async viewFilteredFormResponses(filters, token) {
    if (USE_MOCK) return { success: true, body: mockResponses };
    // Spec body: { formId, userId, isApproved, isRejected }
    return this.apiRequest(API_ENDPOINTS.viewFilteredFormResponses, {
      method: 'POST',
      body: JSON.stringify(filters),
      token
    });
  }

  async getResponseByFormID(formId, token) {
    if (USE_MOCK) return mockResponses.filter(r => r.formId === formId);
    return this.viewFilteredFormResponses({ formId }, token);
  }

  // --- PLANS ENDPOINTS ---

  async getPlans(token) {
    if (USE_MOCK) {
      return { statusCode: 200, message: "Plans retrieved", data: mockPlans };
    }
    return this.apiRequest(API_ENDPOINTS.getPlans, {
      method: 'POST',
      body: JSON.stringify({}),
      token
    });
  }

  async getPlanByPlanId(planId, token) {
    if (USE_MOCK) {
      const plan = mockPlans.find(p => p._id === planId);
      return { success: true, data: plan };
    }
    return this.apiRequest(API_ENDPOINTS.getPlanByPlanId, {
      method: 'POST',
      body: JSON.stringify({ planId }), // Assuming POST body based on pattern
      token
    });
  }

  async createPlan(planData, token) {
    if (USE_MOCK) {
      const newPlan = { ...planData, _id: `plan_${Date.now()}` };
      mockPlans.push(newPlan);
      return { statusCode: 201, message: "Plan created", data: newPlan };
    }
    return this.apiRequest(API_ENDPOINTS.createPlan, {
      method: 'POST',
      body: JSON.stringify(planData),
      token
    });
  }

  async updatePlan(planData, token) {
    if (USE_MOCK) {
      const idx = mockPlans.findIndex(p => p._id === planData._id);
      if (idx !== -1) mockPlans[idx] = { ...mockPlans[idx], ...planData };
      return { statusCode: 200, message: "Plan updated", data: mockPlans[idx] };
    }

    // User reported "Plan ID is required in the path"
    // URL: .../updatePlan/{planId}
    const planId = planData._id || planData.id;
    const endpoint = `${API_ENDPOINTS.updatePlan}/${planId}`;

    // Remove _id from body to avoid strict validator issues (400 Bad Request)
    // Valid for "update" operations where ID is in URL
    const payload = { ...planData };
    delete payload._id;
    delete payload.id;

    return this.apiRequest(endpoint, {
      method: 'POST', // Kept as POST per user log, just added path param
      body: JSON.stringify(payload),
      token
    });
  }

  async deletePlan(planId, token) {
    if (USE_MOCK) {
      const idx = mockPlans.findIndex(p => p._id === planId);
      if (idx !== -1) mockPlans.splice(idx, 1);
      return { statusCode: 200, message: "Plan deleted" };
    }

    // User requested Path Parameter for deletePlan
    // URL: .../deletePlan/{planId}
    const endpoint = `${API_ENDPOINTS.deletePlan}/${planId}`;
    return this.apiRequest(endpoint, {
      method: 'DELETE', // Assuming DELETE method for path-param deletion
      token
    });
  }

  // --- OTHER / LEGACY / UTILS ---


  async getUsers(token) {
    if (USE_MOCK) return mockUsers;
    const res = await this.apiRequest(API_ENDPOINTS.getUsers, {
      method: 'GET',
      token
    });
    return res.users || [];
  }

  async getUserById(userId, token) {
    if (USE_MOCK) return mockUsers.find(u => u._id === userId);
    const res = await this.apiRequest(`${API_ENDPOINTS.getUserById}/${userId}`, {
      method: 'GET',
      token
    });
    return res.user || res;
  }

  async getCurrentUser(token) {
    if (USE_MOCK) return mockUsers[0];
    const res = await this.apiRequest(API_ENDPOINTS.getCurrentUser, {
      method: 'GET',
      token
    });
    return res.user || res;
  }

  async getInterested(token) {
    if (USE_MOCK) return [];
    return [];
  }

  async bulkDeleteResponses(ids) { if (USE_MOCK) return; }
  async updateResponseStatus(rid, status) { if (USE_MOCK) return; }
}

export const formAPI = new FormsAPI();
export default formAPI;