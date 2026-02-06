import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import formsAPI from '../services/formsApi';
import FormBuilder from '../components/FormBuilder';
import { Menu, SlidersHorizontal } from 'lucide-react';


export default function Forms() {
  const navigate = useNavigate();
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');
  const [showSortMenu, setShowSortMenu] = useState(false);

  const [bulkMode, setBulkMode] = useState(false);
  const [showBulkActions, setShowBulkActions] = useState(false);
  const [selectedForms, setSelectedForms] = useState([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editingForm, setEditingForm] = useState(null);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSendForm, setShowSendForm] = useState(false);
  const [sendingForm, setSendingForm] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [availableFormTypes, setAvailableFormTypes] = useState([]);
  const [showNewTypeInput, setShowNewTypeInput] = useState(false);
  const [newTypeValue, setNewTypeValue] = useState('');

  const [newForm, setNewForm] = useState({
    name: '',
    description: '',
    type: '',
    fields: []
  });

  const [sendFormData, setSendFormData] = useState({
    customer: '',
    customerEmail: '',
    form: '',
    formId: '',
    emailNotification: true
  });

  // Auth0 configuration for fetching customers
  const auth0Config = {
    domain: "bms-optimus.us.auth0.com",
    clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
    clientSecret: "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r",
    audience: "https://bms-optimus.us.auth0.com/api/v2/",
    userRoleId: "rol_FdjheKGmIFxzp6hR"
  };

  // Fetch Management API access token
  const getManagementAccessToken = async () => {
    try {
      const response = await fetch(`https://${auth0Config.domain}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: auth0Config.clientId,
          client_secret: auth0Config.clientSecret,
          audience: auth0Config.audience,
          grant_type: "client_credentials",
          scope: "read:users read:users_app_metadata read:roles",
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to get management token');
      }

      const data = await response.json();
      return data.access_token;
    } catch (error) {
      console.error("Error getting management token:", error);
      return null;
    }
  };

  // Fetch customers from Auth0
  const fetchCustomers = async () => {
    try {
      setLoadingCustomers(true);
      const token = await getManagementAccessToken();

      if (!token) {
        console.error("Failed to get management token");
        return;
      }

      const roleUsersResponse = await fetch(
        `${auth0Config.audience}roles/${auth0Config.userRoleId}/users`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
        }
      );

      if (!roleUsersResponse.ok) {
        throw new Error('Failed to fetch users with User role');
      }

      const roleUsers = await roleUsersResponse.json();

      const customersData = roleUsers.map(user => ({
        id: user.user_id,
        name: user.user_metadata?.username || user.name || user.email.split('@')[0],
        email: user.email
      }));

      setCustomers(customersData);
    } catch (error) {
      console.error("Error fetching customers:", error);
      setCustomers([]);
    } finally {
      setLoadingCustomers(false);
    }
  };

  // Load forms on component mount
  useEffect(() => {
    loadForms();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (activeDropdown && !event.target.closest('.relative')) {
        setActiveDropdown(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [activeDropdown]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showBulkActions && !event.target.closest('.relative')) {
        setShowBulkActions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showBulkActions]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showSortMenu && !event.target.closest('.relative')) {
        setShowSortMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSortMenu]);

  const loadForms = async () => {
    try {
      setLoading(true);
      setError('');

      const token = await getManagementAccessToken();
      const formsArray = await formsAPI.getAllForms(token);

      const transformedForms = formsArray.map(form => ({
        id: form._id,
        name: form.name,
        workspace: form.type || '',
        status: form.active ? 'Active' : 'Inactive',
        description: form.description,
        type: form.type,
        active: form.active !== undefined ? form.active : true,
        fields: form.fields || []
      }));

      setForms(transformedForms);

      // Extract unique form types from the API response
      const uniqueTypes = [...new Set(formsArray.map(form => form.type).filter(type => type))];
      setAvailableFormTypes(uniqueTypes);
    } catch (err) {
      setError('Failed to load forms. Please try again.');
      console.error('Error loading forms:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkToggle = () => {
    setBulkMode(!bulkMode);
    setSelectedForms([]);
  };

  const handleSelectForm = (formId) => {
    setSelectedForms(prev =>
      prev.includes(formId)
        ? prev.filter(id => id !== formId)
        : [...prev, formId]
    );
  };

  const getSortedForms = () => {
    const sorted = [...filteredForms].sort((a, b) => {
      let aVal, bVal;

      switch (sortBy) {
        case 'name':
          aVal = a.name.toLowerCase();
          bVal = b.name.toLowerCase();
          break;
        case 'type':
          aVal = a.workspace.toLowerCase();
          bVal = b.workspace.toLowerCase();
          break;
        case 'status':
          aVal = a.status.toLowerCase();
          bVal = b.status.toLowerCase();
          break;
        default:
          return 0;
      }

      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return sorted;
  };

  const handleDeleteSelected = async () => {
    if (selectedForms.length === 0) return;

    if (!window.confirm(`Are you sure you want to delete ${selectedForms.length} form(s)?`)) {
      return;
    }

    try {
      setLoading(true);
      setError('');

      const token = await getManagementAccessToken();
      await formsAPI.bulkDeleteForms(selectedForms, token);
      await loadForms();

      setSelectedForms([]);
      setBulkMode(false);
    } catch (err) {
      setError('Failed to delete forms. Please try again.');
      console.error('Error deleting forms:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      setLoading(true);
      setError('');

      const token = await getManagementAccessToken();

      // Fetch detailed data for all forms including responses
      const detailedFormsData = await Promise.all(
        forms.map(async (form) => {
          try {
            // Fetch form details
            const formDetails = await formsAPI.getFormById(form.id, token);

            // Fetch responses separately using the correct API call
            let responsesData = [];
            try {
              const responses = await formsAPI.getBhmsFormResponses(form.id, token);
              responsesData = Array.isArray(responses) ? responses : [];
            } catch (respErr) {
              console.error(`No responses for form ${form.id}:`, respErr);
              responsesData = [];
            }

            return {
              ...form,
              formDetails: formDetails,
              responses: responsesData
            };
          } catch (err) {
            console.error(`Error fetching details for form ${form.id}:`, err);
            return {
              ...form,
              formDetails: null,
              responses: []
            };
          }
        })
      );

      // Collect all unique questions across all forms for dynamic columns
      const allQuestions = new Set();
      detailedFormsData.forEach(form => {
        form.responses.forEach(resp => {
          if (Array.isArray(resp.responses) && resp.responses.length > 0) {
            const first = resp.responses[0];

            if (first && typeof first === 'object' && 'question' in first && 'answer' in first) {
              // Shape 1: array of { question, answer }
              resp.responses.forEach(r => allQuestions.add(r.question));
            } else if (first && typeof first === 'object') {
              // Shape 2: flat object where keys are questions
              Object.keys(first)
                .filter(key => !['_id', '__v', 'createdAt', 'updatedAt'].includes(key))
                .forEach(key => allQuestions.add(key.replace(/_/g, ' ')));
            }
          }
        });
      });

      const questionColumns = Array.from(allQuestions).sort();

      // Prepare CSV headers
      const headers = [
        'Form Name',
        'Form Type',
        'Form Status',
        'Form Description',
        'Response Customer',
        'Response Status',
        'Submitted On',
        ...questionColumns
      ];

      // Prepare rows - one row per response
      const rows = [];
      detailedFormsData.forEach(form => {
        if (form.responses.length === 0) {
          // Add one row for forms with no responses
          rows.push([
            form.name,
            form.workspace || form.type || 'N/A',
            form.status,
            form.description || 'No description',
            'N/A',
            'N/A',
            'N/A',
            ...questionColumns.map(() => 'N/A')
          ]);
        } else {
          // Add one row per response
          form.responses.forEach((resp, idx) => {
            // Get customer name
            const submittedByObj = (resp.submittedBy && typeof resp.submittedBy === 'object') ? resp.submittedBy : null;
            const customerName = resp.username
              || submittedByObj?.username
              || submittedByObj?.name
              || (submittedByObj?.email ? submittedByObj.email.split('@')[0] : '')
              || (resp.submitters_email ? resp.submitters_email.split('@')[0] : '')
              || `User ${idx + 1}`;

            // Get submission date
            const submittedOn = resp.createdAt ? new Date(resp.createdAt).toLocaleString() : 'N/A';

            // Create answers map
            const answersMap = {};
            if (Array.isArray(resp.responses) && resp.responses.length > 0) {
              const first = resp.responses[0];

              if (first && typeof first === 'object' && 'question' in first && 'answer' in first) {
                // Shape 1: array of { question, answer }
                resp.responses.forEach(r => {
                  answersMap[r.question] = typeof r.answer === 'boolean' ? (r.answer ? 'Yes' : 'No') : r.answer;
                });
              } else if (first && typeof first === 'object') {
                // Shape 2: flat object where keys are questions
                Object.entries(first)
                  .filter(([key]) => !['_id', '__v', 'createdAt', 'updatedAt'].includes(key))
                  .forEach(([key, value]) => {
                    answersMap[key.replace(/_/g, ' ')] = value;
                  });
              }
            }

            rows.push([
              form.name,
              form.workspace || form.type || 'N/A',
              form.status,
              form.description || 'No description',
              customerName,
              resp.status || 'pending',
              submittedOn,
              ...questionColumns.map(q => answersMap[q] || 'N/A')
            ]);
          });
        }
      });

      // Create CSV content
      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      ].join('\n');

      // Download CSV
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `forms_export_${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);

    } catch (err) {
      setError('Failed to export forms. Please try again.');
      console.error('Error exporting forms:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFormTypeChange = (e) => {
    const value = e.target.value;
    if (value === '__new__') {
      setShowNewTypeInput(true);
      setNewTypeValue('');
      setNewForm({ ...newForm, type: '' });
    } else {
      setShowNewTypeInput(false);
      setNewForm({ ...newForm, type: value });
    }
  };

  const handleNewTypeValueChange = (e) => {
    const value = e.target.value;
    setNewTypeValue(value);
    setNewForm({ ...newForm, type: value });
  };

  const handleAddForm = async () => {
    if (!newForm.name.trim()) {
      setError('Form name is required');
      return;
    }

    if (!newForm.type) {
      setError('Form type is required');
      return;
    }

    try {
      setLoading(true);
      setError('');

      const formData = {
        name: newForm.name,
        description: newForm.description || 'Form for collecting user information',
        type: newForm.type,
        fields: newForm.fields || [],
        active: true
      };

      const token = await getManagementAccessToken();
      const response = await formsAPI.createForm(formData, token);
      console.log('Form created:', response);

      await loadForms();

      setShowAddForm(false);
      setShowNewTypeInput(false);
      setNewTypeValue('');
      setNewForm({
        name: '',
        description: '',
        type: '',
        fields: []
      });
    } catch (err) {
      setError('Failed to create form. Please try again.');
      console.error('Error creating form:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleEditForm = async () => {
    if (!newForm.name.trim()) {
      setError('Form name is required');
      return;
    }

    try {
      setLoading(true);
      setError('');

      const formData = {
        name: newForm.name,
        description: newForm.description || '',
        type: newForm.type || 'feedback'
      };

      const token = await getManagementAccessToken();
      await formsAPI.updateForm(editingForm.id, formData, token);
      await loadForms();

      setShowEditForm(false);
      setEditingForm(null);
      setNewForm({
        name: '',
        description: '',
        type: '',
        fields: []
      });
    } catch (err) {
      setError('Failed to update form. Please try again.');
      console.error('Error updating form:', err);
    } finally {
      setLoading(false);
    }
  };

  const openEditModal = (form) => {
    setEditingForm(form);
    setNewForm({
      name: form.name,
      description: form.description || 'Form for collecting user information',
      type: form.type || '',
      fields: form.fields || []
    });
    setShowEditForm(true);
    setActiveDropdown(null);
  };

  const handleDeleteForm = async (formId) => {
    if (!window.confirm('Are you sure you want to delete this form?')) {
      return;
    }

    try {
      setError('');
      const token = await getManagementAccessToken();
      await formsAPI.deleteForm(formId, token);
      await loadForms();
      setActiveDropdown(null);
    } catch (err) {
      setError('Failed to delete form. Please try again.');
      console.error('Error deleting form:', err);
    }
  };

  const handleToggleFormStatus = async (form) => {
    try {
      setError('');
      const newStatus = !form.active;
      const token = await getManagementAccessToken();
      await formsAPI.toggleFormStatus(form.id, newStatus, token);
      await loadForms();
      setActiveDropdown(null);
    } catch (err) {
      setError('Failed to toggle form status. Please try again.');
      console.error('Error toggling form status:', err);
    }
  };

  const openSendFormModal = (form) => {
    setSendingForm(form);
    setSendFormData({
      customer: '',
      customerEmail: '',
      form: form.name,
      formId: form.id,
      emailNotification: true
    });
    setShowSendForm(true);
    setActiveDropdown(null);
    fetchCustomers();
  };

  const handleSendForm = async () => {
    if (!sendFormData.customerEmail || !sendFormData.formId) {
      setError('Please select a customer and ensure form is selected');
      return;
    }

    try {
      setError('');
      const token = await getManagementAccessToken();
      const selectedCustomer = customers.find(c => c.email === sendFormData.customerEmail);

      const result = await formsAPI.sendFormToCustomer(
        sendFormData.formId,
        sendFormData.customerEmail,
        selectedCustomer ? selectedCustomer.name : sendFormData.customer,
        token
      );

      console.log('Form sent successfully:', result);

      setShowSendForm(false);
      setSendFormData({
        customer: '',
        customerEmail: '',
        form: '',
        formId: '',
        emailNotification: true
      });
      setSendingForm(null);

      alert('Form sent successfully to customer!');
    } catch (err) {
      setError('Failed to send form. Please try again.');
      console.error('Error sending form:', err);
    }
  };

  const filteredForms = forms.filter(form =>
    form.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading && forms.length === 0) {
    return (
      <div className="flex h-screen overflow-hidden bg-gray-50">
        <Sidebar currentPath="/forms" />
        <div className="flex-1 flex flex-col overflow-hidden">
          <main className="flex-1 overflow-y-auto bg-gray-50 flex items-center justify-center">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading forms...</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar currentPath="/forms" />
      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto bg-gray-50">
          <div className="px-8 py-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-2xl font-semibold text-gray-900">Forms</h1>
                <p className="text-sm text-gray-500 mt-1">All Forms</p>
              </div>
            </div>

            {error && (
              <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex">
                  <div className="text-sm text-red-600">{error}</div>
                  <button
                    onClick={() => setError('')}
                    className="ml-auto text-red-400 hover:text-red-600"
                  >
                    ×
                  </button>
                </div>
              </div>
            )}

            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-3 flex-1">
                  {/* ADD SELECT ALL CHECKBOX HERE */}
                  <label className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedForms.length === filteredForms.length && filteredForms.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedForms(filteredForms.map(f => f.id));
                        } else {
                          setSelectedForms([]);
                        }
                      }}
                      className="w-4 h-4 text-blue-600"
                    />
                    <span className="text-sm">Select all</span>
                  </label>

                  <div className="relative">
                    <button
                      onClick={() => setShowSortMenu(!showSortMenu)}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                      <span className="text-sm">Sort</span>
                    </button>

                    {showSortMenu && (
                      <div className="absolute left-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
                        <button
                          onClick={() => { setSortBy('name'); setSortOrder('asc'); setShowSortMenu(false); }}
                          className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50"
                        >
                          Name (A-Z)
                        </button>
                        <button
                          onClick={() => { setSortBy('name'); setSortOrder('desc'); setShowSortMenu(false); }}
                          className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50"
                        >
                          Name (Z-A)
                        </button>
                        <button
                          onClick={() => { setSortBy('type'); setSortOrder('asc'); setShowSortMenu(false); }}
                          className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50"
                        >
                          Type (A-Z)
                        </button>
                        <button
                          onClick={() => { setSortBy('status'); setSortOrder('asc'); setShowSortMenu(false); }}
                          className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50"
                        >
                          Status (Active First)
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="relative">
                    <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                      type="text"
                      placeholder="Search..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9 pr-4 py-2 w-[440px] border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <button
                      onClick={() => setShowBulkActions(!showBulkActions)}
                      disabled={selectedForms.length === 0}
                      className={`flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 ${selectedForms.length === 0 ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                    >
                      <Menu className="w-4 h-4" />
                      <span className="text-sm">Bulk actions</span>
                      {selectedForms.length > 0 && (
                        <span className="ml-1 px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full">
                          {selectedForms.length}
                        </span>
                      )}
                    </button>

                    {showBulkActions && selectedForms.length > 0 && (
                      <div className="absolute right-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
                        <button
                          onClick={() => {
                            handleDeleteSelected();
                            setShowBulkActions(false);
                          }}
                          className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 rounded-lg flex items-center gap-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                          Delete selected
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={handleExport}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <path d="M8 2v8m0 0L5.5 7.5M8 10l2.5-2.5M3 12v1a1 1 0 001 1h8a1 1 0 001-1v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Export
                  </button>
                  <button
                    onClick={() => setShowAddForm(true)}
                    className="flex items-center gap-2 px-4 py-2 text-sm text-white bg-blue-600 rounded-md hover:bg-blue-700"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    Add Form
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="w-12 px-4 py-3"></th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">
                        <div className="flex items-center gap-1">
                          Name
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path d="M6 3v6M3.5 6.5L6 9l2.5-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </div>
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">Description</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider">Status</th>
                      <th className="px-4 py-3 w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {getSortedForms().map((form) => (
                      <tr key={form.id} className="hover:bg-gray-50">
                        <td className="px-4 py-4">
                          <input
                            type="checkbox"
                            checked={selectedForms.includes(form.id)}
                            onChange={() => handleSelectForm(form.id)}
                            className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                          />
                        </td>

                        <td className="px-4 py-4">
                          <div
                            className="text-sm font-medium text-gray-900 hover:text-blue-600 cursor-pointer"
                            onClick={() => navigate(`/forms/${encodeURIComponent(form.name)}`)}
                          >
                            {form.name}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                            {form.workspace}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${form.status === 'Active'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-800'
                            }`}>
                            <svg className="w-2 h-2 mr-1" fill="currentColor" viewBox="0 0 8 8">
                              <circle cx="4" cy="4" r="3" />
                            </svg>
                            {form.status}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="relative">
                            <button
                              onClick={() => setActiveDropdown(activeDropdown === form.id ? null : form.id)}
                              className="text-gray-400 hover:text-gray-600"
                            >
                              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                                <circle cx="8" cy="3" r="1.5" />
                                <circle cx="8" cy="8" r="1.5" />
                                <circle cx="8" cy="13" r="1.5" />
                              </svg>
                            </button>
                            {activeDropdown === form.id && (
                              <div className="absolute right-full bottom-0 mr-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-10">
                                <div className="py-1">
                                  <button
                                    onClick={() => openEditModal(form)}
                                    className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleToggleFormStatus(form)}
                                    className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                                  >
                                    {form.active ? 'Mark as Inactive' : 'Mark as Active'}
                                  </button>
                                  {/* <button
                                    onClick={() => openSendFormModal(form)}
                                    className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                                  >
                                    Send Form
                                  </button> */}

                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-700">Rows per page:</span>
                  <select className="border border-gray-300 rounded px-2 py-1 text-sm">
                    <option>15</option>
                    <option>25</option>
                    <option>50</option>
                  </select>
                </div>
                <div className="flex items-center gap-4">
                  <button className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30" disabled>
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                      <path d="M12.5 15l-5-5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <span className="text-sm font-medium text-blue-600">1</span>
                  <button className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30" disabled>
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                      <path d="M7.5 15l5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {(showAddForm || showEditForm) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">
                    {showEditForm ? 'Edit Form' : 'Add Form'}
                  </h2>
                </div>
                <button
                  onClick={() => {
                    setShowAddForm(false);
                    setShowEditForm(false);
                    setEditingForm(null);
                    setShowNewTypeInput(false);
                    setNewTypeValue('');
                    setNewForm({
                      name: '',
                      description: '',
                      type: '',
                      fields: []
                    });
                  }}
                  className="text-gray-400 hover:text-gray-600"
                  aria-label="Close"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                    <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="px-6 py-6 bg-gray-50">
              <FormBuilder
                existingForm={showEditForm ? {
                  name: editingForm.name,
                  description: editingForm.description,

                  questions: editingForm.fields || []
                } : null}
                onCancel={() => {
                  setShowAddForm(false);
                  setShowEditForm(false);
                  setEditingForm(null);
                }}
                onSave={async (formData) => {
                  try {
                    const token = await getManagementAccessToken();
                    if (showEditForm && editingForm.id) {
                      await formsAPI.updateForm(editingForm.name, formData);
                    } else {
                      await formsAPI.createForm(formData);
                    }
                    await loadForms();
                    setShowAddForm(false);
                    setShowEditForm(false);
                    setEditingForm(null);
                  } catch (e) {
                    console.error("Save failed", e);
                    setError(e.message);
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}

      {showSendForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-start justify-center z-50 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md my-8 mx-4">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900">Send form</h2>
            </div>
            {/* Keeping Send Form as is for now */}
            <div className="px-6 py-6">
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Form request</h3>
                <p className="text-sm text-gray-600">
                  Select the form you want to send to the customer. Their responses are available below once they complete the form.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Customer
                  </label>
                  {loadingCustomers ? (
                    <div className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-500">
                      Loading customers...
                    </div>
                  ) : (
                    <select
                      value={sendFormData.customerEmail}
                      onChange={(e) => {
                        const selectedCustomer = customers.find(c => c.email === e.target.value);
                        setSendFormData({
                          ...sendFormData,
                          customer: selectedCustomer ? selectedCustomer.name : '',
                          customerEmail: e.target.value
                        });
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Select a customer</option>
                      {customers.map(customer => (
                        <option key={customer.id} value={customer.email}>
                          {customer.name} ({customer.email})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Form
                  </label>
                  <div className="w-full px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-gray-600">
                    {sendFormData.form || 'Current Form'}
                  </div>
                </div>

                <div className="bg-blue-50 p-4 rounded-md">
                  <h4 className="text-sm font-medium text-blue-900 mb-2">Email notification</h4>
                  <p className="text-sm text-blue-800">
                    Saving this record sends an email notification to the customer, prompting them to complete the form.
                  </p>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowSendForm(false);
                  setSendFormData({
                    customer: '',
                    customerEmail: '',
                    form: '',
                    formId: '',
                    emailNotification: true
                  });
                  setSendingForm(null);
                }}
                className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSendForm}
                className="px-4 py-2 text-sm text-white bg-blue-600 rounded-md hover:bg-blue-700"
              >
                Send form
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}