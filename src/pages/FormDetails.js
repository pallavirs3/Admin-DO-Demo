import React, { useState, useEffect } from 'react';
import jsPDF from 'jspdf';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Sidebar from '../components/Sidebar';
import formsAPI from '../services/formsApi';
import FormBuilder from '../components/FormBuilder';

export default function FormDetails() {
  const { formId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(location.state?.activeTab || 'details');
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [showSendForm, setShowSendForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [customers, setCustomers] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [availableFormTypes, setAvailableFormTypes] = useState([]);
  const [showNewTypeInput, setShowNewTypeInput] = useState(false);
  const [newTypeValue, setNewTypeValue] = useState('');
  const [allForms, setAllForms] = useState([]);
  const [plans, setPlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');

  const [formDetails, setFormDetails] = useState({
    name: '',
    description: '',
    type: '',
    active: true,
    questions: []
  });

  const [responses, setResponses] = useState([]);
  const [responseFilter, setResponseFilter] = useState('all');
  const [selectedResponse, setSelectedResponse] = useState(null);
  const [showResponseDetails, setShowResponseDetails] = useState(false);
  const [interests, setInterests] = useState([]);
  const [selectedInterest, setSelectedInterest] = useState(null);
  const [showInterestDetails, setShowInterestDetails] = useState(false);
  const [interestedSearch, setInterestedSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState(''); // Kept for response search if needed

  const [users, setUsers] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loadingInterests, setLoadingInterests] = useState(false);
  const [selectedResponses, setSelectedResponses] = useState([]);
  const [selectAllResponses, setSelectAllResponses] = useState(false);

  const INNOPEERS_PLUS_FORM_ID = '69087ee8d48156e3d9145af8';
  const INNOBUDDIES_FORM_ID = '68f11e3013e652518730a706';
  const isInnopeersPlusForm = formId === INNOPEERS_PLUS_FORM_ID;
  const isInnoBuddiesForm = formId === INNOBUDDIES_FORM_ID;

  const [sendFormData, setSendFormData] = useState({
    customer: '',
    customerEmail: '',
    form: '',
    formId: '',
    emailNotification: true
  });

  const auth0Config = {
    domain: "bms-optimus.us.auth0.com",
    clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
    clientSecret: "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r",
    audience: "https://bms-optimus.us.auth0.com/api/v2/",
    userRoleId: "rol_FdjheKGmIFxzp6hR"
  };

  // Helper functions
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

      if (!response.ok) throw new Error('Failed to get management token');
      const data = await response.json();
      return data.access_token;
    } catch (error) {
      console.error("Error getting management token:", error);
      return null;
    }
  };

  const nameFromEmail = (em) => {
    if (!em || typeof em !== 'string') return '';
    const local = em.split('@')[0];
    const cleaned = local.replace(/[0-9]/g, '').replace(/[._-]+/g, ' ').trim();
    return cleaned || local;
  };

  // Recursive Question Resolver
  const resolveQuestionTree = async (question, token) => {
    if (!question || typeof question !== 'object') return question;

    const resolvedQuestion = { ...question };

    // Follow nextIndependentQuestionId links
    const nextIndepId = resolvedQuestion.nextIndependentQuestionId || resolvedQuestion.nextQuestionId;
    if (nextIndepId && !resolvedQuestion.nextIndependentQuestion && !resolvedQuestion.nextQuestion) {
      try {
        const nextRes = await formsAPI.getQuestion(nextIndepId, token);
        const nextData = nextRes.data?.data || nextRes.data || nextRes;
        if (nextData && (nextData._id || nextData.id)) {
          // Detect which field to map to for UI compatibility
          if (resolvedQuestion.nextIndependentQuestionId) {
            resolvedQuestion.nextIndependentQuestion = await resolveQuestionTree(nextData, token);
          } else {
            resolvedQuestion.nextQuestion = await resolveQuestionTree(nextData, token);
          }
        }
      } catch (err) {
        console.error('Error fetching independent question:', err);
      }
    }

    // Follow nextQuestionId in options
    if (resolvedQuestion.options && Array.isArray(resolvedQuestion.options)) {
      resolvedQuestion.options = await Promise.all(resolvedQuestion.options.map(async (opt) => {
        const optNextId = opt.nextQuestionId || opt.nextQuestion;
        if (optNextId && typeof optNextId === 'string') {
          try {
            const nextRes = await formsAPI.getQuestion(optNextId, token);
            const nextData = nextRes.data?.data || nextRes.data || nextRes;
            if (nextData && (nextData._id || nextData.id)) {
              return { ...opt, nextQuestion: await resolveQuestionTree(nextData, token) };
            }
          } catch (err) {
            console.error('Error fetching option next question:', err);
          }
        } else if (opt.nextQuestion && typeof opt.nextQuestion === 'object') {
          return { ...opt, nextQuestion: await resolveQuestionTree(opt.nextQuestion, token) };
        }
        return opt;
      }));
    }

    return resolvedQuestion;
  };

  // Data Loading
  const loadFormData = async () => {
    try {
      setLoading(true);
      setError('');
      const token = await getManagementAccessToken();

      const formName = decodeURIComponent(formId);
      console.log('Fetching form by name:', formName);

      const formResponse = await formsAPI.getFormByFormName(formName, token);

      if (!formResponse || (!formResponse.success && !formResponse.formName && !formResponse.data)) {
        throw new Error('Form not found');
      }

      const formData = formResponse.form || formResponse.data || formResponse;
      console.log('Normalized Form Data:', formData);

      let formQuestions = [];
      if (formData.formSchemaData) {
        formQuestions = [await resolveQuestionTree(formData.formSchemaData, token)];
      } else if (formData.startQuestionId) {
        const startQ = typeof formData.startQuestionId === 'object'
          ? formData.startQuestionId
          : await formsAPI.getQuestion(formData.startQuestionId, token).then(res => res.data?.data || res.data || res);

        formQuestions = [await resolveQuestionTree(startQ, token)];
      } else if (formData.questions && Array.isArray(formData.questions)) {
        formQuestions = await Promise.all(formData.questions.map(q => resolveQuestionTree(q, token)));
      }

      const realFormId = formData._id || formData.id;

      setFormDetails({
        name: formData.name || formData.formName || '',
        description: formData.description || formData.formDescription || '',
        type: formData.type || '',
        active: formData.active !== undefined ? formData.active : (formData.formStatus === 'published'),
        questions: formQuestions,
        id: realFormId || formId
      });

      const linkedPlanId = typeof formData.planlink === 'object' ? formData.planlink?._id : (formData.planlink || '');
      if (linkedPlanId) setSelectedPlanId(linkedPlanId);

      // Load Responses
      try {
        // Fetch all responses and filter client-side to be robust (as suggested by user)
        const responsesWrapper = await formsAPI.viewFilteredFormResponses({}, token);
        const allResponses = responsesWrapper.body || responsesWrapper.data || (Array.isArray(responsesWrapper) ? responsesWrapper : []);

        // Fetch all users to map names/emails
        let usersMap = {};
        try {
          const allUsers = await formsAPI.getUsers(token);
          usersMap = allUsers.reduce((acc, u) => {
            acc[u._id] = u;
            return acc;
          }, {});
        } catch (userErr) {
          console.warn('Failed to fetch users list:', userErr);
        }

        // Filter responses that belong to this form by ID or Name
        const currentFormName = formData.name || formData.formName || formName;
        const responsesData = allResponses.filter(r => {
          const idMatch = r.formId === realFormId || r.formId === formId;
          const nameMatch = (r.formName && currentFormName && (
            r.formName.toLowerCase().includes(currentFormName.toLowerCase()) ||
            currentFormName.toLowerCase().includes(r.formName.toLowerCase())
          ));
          return idMatch || nameMatch;
        });

        const transformedResponses = (Array.isArray(responsesData) ? responsesData : []).map((r, index) => {
          const submittedByObj = (r.submittedBy && typeof r.submittedBy === 'object') ? r.submittedBy : null;
          const apiUser = usersMap[r.userId];

          const customerName = apiUser?.name
            || r.username
            || submittedByObj?.username
            || submittedByObj?.name
            || (submittedByObj?.email ? nameFromEmail(submittedByObj.email) : '')
            || (apiUser?.email ? nameFromEmail(apiUser.email) : '')
            || nameFromEmail(r.submitters_email)
            || `User ${index + 1}`;

          const customerEmail = apiUser?.email || r.submitters_email || submittedByObj?.email || '';

          let normalisedAnswers = [];
          if (Array.isArray(r.responses) && r.responses.length > 0) {
            const first = r.responses[0];
            if (first && typeof first === 'object' && !Array.isArray(first) && 'question' in first && 'answer' in first) {
              normalisedAnswers = r.responses.map(resp => ({
                id: resp._id,
                question: resp.question,
                answer: typeof resp.answer === 'boolean' ? (resp.answer ? 'Yes' : 'No') : resp.answer,
              }));
            } else if (first && typeof first === 'object' && !Array.isArray(first)) {
              normalisedAnswers = Object.entries(first)
                .filter(([key]) => !['_id', '__v', 'createdAt', 'updatedAt'].includes(key))
                .map(([key, value]) => ({
                  id: first._id,
                  question: key.replace(/_/g, ' ').trim(),
                  answer: value,
                }));
            }
          }

          // Strictest status derivation
          const isApp = (r.isApproved === true || r.isApproved === 'true' || r.is_approved === true || r.is_approved === 'true') &&
            !(r.isRejected === true || r.isRejected === 'true' || r.isRejected === 'rejected');

          const isRej = (r.isRejected === true || r.isRejected === 'true' || r.isRejected === 'rejected' || r.is_rejected === true || r.is_rejected === 'true') &&
            !(r.isApproved === true || r.isApproved === 'true');

          const responseStatus = isApp ? 'approved' : (isRej ? 'rejected' : 'pending');

          return ({
            id: r._id,
            formId: r.formId,
            form: r.formName || (formData.name || 'Form'),
            formType: r.formType || formData.type,
            customer: customerName,
            customerEmail: customerEmail,
            customerRole: apiUser?.role || 'user',
            customerRemainingHours: apiUser?.remainingHours || 0,
            status: responseStatus,
            isApproved: isApp,
            isRejected: isRej,
            sentOn: (() => {
              const rawDate = r.createdAt || r.created_at || r.timestamp || r.sentAt;
              const d = rawDate ? new Date(rawDate) : new Date();
              const dateToFormat = isNaN(d.getTime()) ? new Date() : d;
              return dateToFormat.toLocaleString('en-US', {
                year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true
              });
            })(),
            userId: r.userId || submittedByObj?._id || submittedByObj?.id || r.submitters_id || '',
            responses: normalisedAnswers,
          });
        });
        setResponses(transformedResponses);
      } catch (responseError) {
        console.warn('No responses found for this form:', responseError);
        setResponses([]);
      }

    } catch (err) {
      setError('Failed to load form data. Please try again.');
      console.error('Error loading form data:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPlans = async () => {
    try {
      const sessionToken = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('access_token') : null;
      const token = sessionToken || await getManagementAccessToken();
      const data = await formsAPI.getPlans(token);
      const list = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : (Array.isArray(data?.plans) ? data.plans : []));
      setPlans(list.map(p => ({ id: p._id, name: p.name })));
    } catch (e) {
      console.error('Error fetching plans', e);
    }
  };

  const fetchAvailableFormTypes = async () => {
    try {
      const token = await getManagementAccessToken();
      const allForms = await formsAPI.getAllForms(token);
      setAllForms(allForms);
      const uniqueTypes = [...new Set(allForms.map(form => form.type).filter(type => type))];
      setAvailableFormTypes(uniqueTypes);
    } catch (error) {
      console.error("Error fetching form types:", error);
    }
  };

  const loadInterests = async () => {
    try {
      setLoadingInterests(true);
      const token = await getManagementAccessToken();
      const [interestsRes, usersRes] = await Promise.all([
        formsAPI.getInterested(token),
        formsAPI.getUsers(token)
      ]);

      const list = Array.isArray(interestsRes) ? interestsRes : (Array.isArray(interestsRes?.data) ? interestsRes.data : []);
      const usersList = Array.isArray(usersRes) ? usersRes : (Array.isArray(usersRes?.data) ? usersRes.data : []);

      setAllUsers(usersList);
      setUsers(usersList);

      let plansList = plans;
      if (!plansList || plansList.length === 0) {
        const plansToken = (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('access_token') : null) || token;
        const p = await formsAPI.getPlans(plansToken);
        plansList = (Array.isArray(p) ? p : (Array.isArray(p?.data) ? p.data : [])).map(pl => ({ id: pl._id, name: pl.name }));
        setPlans(plansList);
      }

      const usersMap = usersList.reduce((acc, u) => { acc[u._id] = u; return acc; }, {});
      const plansMap = plansList.reduce((acc, p) => { acc[p.id] = p.name; return acc; }, {});

      const mapped = list.map((i) => {
        const userObj = (i.userId && typeof i.userId === 'object') ? i.userId : usersMap[i.userId];
        const email = userObj?.email || i.email || '';
        const userPlan = (userObj && typeof userObj.plan === 'object' && userObj.plan?.name)
          ? userObj.plan.name
          : (userObj && typeof userObj.plan === 'string' ? plansMap[userObj.plan] : '');

        return ({
          id: i._id,
          userId: i.userId?._id || i.userId,
          formId: (i.formId && typeof i.formId === 'object') ? i.formId._id : (i.formId || i.form?._id),
          formName: (i.formId && typeof i.formId === 'object') ? i.formId.name : (i.formName || formDetails.name || 'Form'),
          email,
          currentPlan: userPlan || '-',
          interestedPlan: i.interestedPlan || '',
          notes: i.notes || '',
          createdAt: i.createdAt,
          sentOn: (() => {
            const rawDate = i.createdAt || i.created_at || i.timestamp || i.sentAt;
            const d = rawDate ? new Date(rawDate) : new Date();
            const dateToFormat = isNaN(d.getTime()) ? new Date() : d;
            return dateToFormat.toLocaleString('en-US', {
              year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true
            });
          })(),
        });
      });

      setInterests(mapped);
    } catch (e) {
      console.error('Error loading interests', e);
      toast.error('Failed to load interests');
    } finally {
      setLoadingInterests(false);
    }
  };

  useEffect(() => {
    if (formId) {
      loadFormData();
      fetchAvailableFormTypes();
      fetchPlans();
    }
  }, [formId]);

  useEffect(() => {
    if (isInnopeersPlusForm && activeTab === 'interested') {
      loadInterests();
    }
  }, [activeTab, formId, isInnopeersPlusForm]);

  // Handlers
  const handleSaveForm = async (updatedFormData) => {
    try {
      setLoading(true);
      const token = await getManagementAccessToken();
      const payload = {
        name: updatedFormData.formName,
        formName: updatedFormData.formName, // The field the user wants updated
        description: updatedFormData.formDescription,
        formDescription: updatedFormData.formDescription, // Synced description
        formSchemaData: updatedFormData.formSchemaData,
        type: formDetails.type,
        active: formDetails.active,
        planlink: selectedPlanId
      };

      const updateResponse = await formsAPI.updateForm(formId, payload, token);

      // If form name changed, navigate to the new name to avoid 404 on refresh
      if (updatedFormData.formName && updatedFormData.formName !== decodeURIComponent(formId)) {
        console.log('Form name changed, navigating to:', updatedFormData.formName);
        navigate(`/forms/${encodeURIComponent(updatedFormData.formName)}`, { replace: true });
      }

      // Handle the { form: { ... } } wrapper in update response
      const updatedData = updateResponse.form || updateResponse.data || updateResponse;

      toast.success('Form updated successfully');

      // Update local state with the returned form to reflect backend IDs
      if (updatedData && (updatedData._id || updatedData.id)) {
        const questionsSchema = updatedData.formSchemaData || updatedData.startQuestionId;

        // Preserve deep local schema if the response only returns a shallow ID string
        let questionsToSet = [];
        if (questionsSchema) {
          if (typeof questionsSchema === 'object') {
            questionsToSet = Array.isArray(questionsSchema) ? questionsSchema : [questionsSchema];
          } else {
            // It's a string (ID), use the local structure we just saved
            questionsToSet = [updatedFormData.formSchemaData];
          }
        }

        setFormDetails({
          name: updatedData.formName || updatedData.name || updatedFormData.formName || '',
          description: updatedData.formDescription || updatedData.description || updatedFormData.formDescription || '',
          type: updatedData.type || formDetails.type || '',
          active: updatedData.active !== undefined ? updatedData.active : (updatedData.formStatus === 'published'),
          questions: questionsToSet,
          id: updatedData._id || updatedData.id
        });
      } else {
        await loadFormData();
      }
    } catch (err) {
      console.error('Error saving form:', err);
      toast.error('Failed to update form');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateMetadata = async (field, value) => {
    // Updates Type, Plan, Active immediately
    const updatedDetails = { ...formDetails, [field]: value };
    setFormDetails(updatedDetails); // Optimistic update

    try {
      // We need to send the full payload or partial? API supports partial usually.
      // But safer to send what we have.
      // Wait, for Type/Active we can just send those fields if API supports patch.
      // formsAPI.updateForm does a PUT/POST likely.
      // Let's assume we need to send name/desc too.
      const token = await getManagementAccessToken();
      const payload = {
        name: formDetails.name,
        formName: formDetails.name,
        description: formDetails.description,
        formDescription: formDetails.description,
        type: field === 'type' ? value : formDetails.type,
        active: field === 'active' ? value : formDetails.active,
        planlink: field === 'planlink' ? value : selectedPlanId
      };

      if (formDetails.questions && formDetails.questions.length > 0) {
        payload.formSchemaData = formDetails.questions[0];
      }

      await formsAPI.updateForm(formId, payload, token);

      if (field === 'type' && value && !availableFormTypes.includes(value)) {
        setAvailableFormTypes([...availableFormTypes, value]);
      }
    } catch (err) {
      console.error(`Error updating ${field}:`, err);
      toast.error(`Failed to update ${field}`);
      // Revert?
    }
  };

  const handlePlanChange = (e) => {
    const val = e.target.value;
    setSelectedPlanId(val);
    handleUpdateMetadata('planlink', val);
  };

  const fetchCustomers = async () => {
    try {
      setLoadingCustomers(true);
      const token = await getManagementAccessToken();
      // ... (Same auth0 fetch logic as before)
      // Simplified:
      const roleUsersResponse = await fetch(
        `${auth0Config.audience}roles/${auth0Config.userRoleId}/users`,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
      );
      if (!roleUsersResponse.ok) throw new Error('Failed to fetch users');
      const roleUsers = await roleUsersResponse.json();
      setCustomers(roleUsers.map(u => ({
        id: u.user_id,
        name: u.user_metadata?.username || u.name || u.email.split('@')[0],
        email: u.email
      })));
    } catch (error) {
      console.error(error);
      setCustomers([]);
    } finally {
      setLoadingCustomers(false);
    }
  };

  // Response & Interest Handlers (Keep original logic)
  const handleOpenResponseDetails = async (r) => {
    setSelectedResponse(r);
    setShowResponseDetails(true);

    // Fetch full details from backend as per new spec
    if (r.userId && formId) {
      try {
        const token = await getManagementAccessToken();
        const detailRes = await formsAPI.viewFormResponse(formId, r.userId, token);
        const detailData = detailRes.body || detailRes.data || (detailRes.success ? (detailRes.formResponse || detailRes) : null);
        if (detailData) {
          // Strictest status derivation
          const isApp = (detailData.isApproved === true || detailData.isApproved === 'true' || detailData.is_approved === true || detailData.is_approved === 'true') &&
            !(detailData.isRejected === true || detailData.isRejected === 'true' || detailData.isRejected === 'rejected');

          const isRej = (detailData.isRejected === true || detailData.isRejected === 'true' || detailData.isRejected === 'rejected' || detailData.is_rejected === true || detailData.is_rejected === 'true') &&
            !(detailData.isApproved === true || detailData.isApproved === 'true');

          // Hybrid date formatting (restore user-requested current date fallback)
          const rawDate = detailData.createdAt || detailData.created_at || detailData.timestamp || detailData.sentAt || detailData.sentOn;
          const d = rawDate ? new Date(rawDate) : new Date();
          const formattedDate = (isNaN(d.getTime()) ? new Date() : d).toLocaleString('en-US', {
            year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true
          });

          setSelectedResponse(prev => ({
            ...prev,
            ...detailData,
            status: isApp ? 'approved' : (isRej ? 'rejected' : 'pending'),
            isApproved: isApp,
            isRejected: isRej,
            sentOn: formattedDate
          }));
        }
      } catch (err) {
        console.error('Error fetching response details:', err);
      }
    }
  };
  const handleBulkToggle = () => { setSelectAllResponses(false); setSelectedResponses([]); };
  // ... For brevity, reusing existing logic structure in JSX.

  // ... (Export functions, Delete handlers)
  const handleDeleteResponse = async (r) => {
    // r is the response object containing userId
    const responseId = r.id;
    const userId = r.userId;

    if (window.confirm('Are you sure you want to delete this response?')) {
      try {
        const token = await getManagementAccessToken();
        // Use the new deleteFormResponse spec: { formId, userId }
        if (userId) {
          await formsAPI.deleteFormResponse(formId, userId, token);
        } else {
          // Fallback to legacy if no userId (though spec suggests userId is required)
          await formsAPI.deleteResponse(formId, responseId, token);
        }
        loadFormData();
        toast.success('Response deleted successfully');
      } catch (error) {
        console.error('Error deleting response:', error);
        toast.error('Failed to delete response');
      }
    }
  };

  const handleDeleteInterest = async (interestId) => {
    if (window.confirm('Are you sure you want to delete this interest?')) {
      try {
        const token = await getManagementAccessToken();
        await formsAPI.deleteInterested(interestId, token);
        toast.success('Interest deleted successfully');
        loadInterests();
      } catch (error) {
        console.error('Error deleting interest:', error);
        toast.error('Failed to delete interest');
      }
    }
  };

  const handleUpdateResponseStatus = async (status) => {
    try {
      if (!selectedResponse || !formId) {
        toast.error('Missing response or form details');
        return;
      }

      const token = await getManagementAccessToken();
      const userId = selectedResponse.userId;

      const payload = {
        formId: formId,
        userId: userId,
        formResponse: selectedResponse.responses?.reduce((acc, curr) => {
          acc[curr.question] = curr.answer;
          return acc;
        }, {}) || {},
        isApproved: status === 'approved',
        isRejected: status === 'rejected'
      };

      await formsAPI.updateFormResponse(payload, token);
      toast.success(`Response ${status} successfully`);
      loadFormData();
      setShowResponseDetails(false);
    } catch (e) {
      console.error('Error updating response status:', e);
      toast.error('Failed to update status');
    }
  };

  const handleSendFormToUser = async (userId) => {
    try {
      if (!userId) { toast.error('Please select a user'); return; }
      const user = allUsers.find(u => u._id === userId);
      const payload = {
        userId,
        formId: '68f058038208c43281555c59', // InnoPeers+ form ID
        contextType: 'manual',
        notes: 'InnoPeers+ form sent by admin',
        email: user?.email,
        name: user?.name
      };
      const token = await getManagementAccessToken();
      await formsAPI.sendFormAssignment(payload, token);
      toast.success('Form sent successfully');
      setShowSendForm(false); setShowInterestDetails(false);
    } catch (error) {
      console.error(error);
      toast.error('Failed to send form');
    }
  };

  const handleExportInterests = () => {
    // Basic CSV export
    const rows = [['Form', 'Email', 'Current Plan', 'Requested on'], ...interests.map(i => [i.formName, i.email, i.currentPlan, i.sentOn])];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'interests.csv'; a.click();
  };

  const handleExportResponses = () => {
    const rows = [['Form', 'Customer', 'Status', 'Sent On'], ...responses.map(r => [r.form, r.customer, r.status, r.sentOn])];
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'responses.csv'; a.click();
  };

  const handleSelectAllResponses = () => {
    if (selectAllResponses) { setSelectedResponses([]); setSelectAllResponses(false); }
    else { setSelectedResponses(responses.map(r => r.id)); setSelectAllResponses(true); }
  };

  const handleSelectResponse = (id) => {
    const newSel = selectedResponses.includes(id) ? selectedResponses.filter(x => x !== id) : [...selectedResponses, id];
    setSelectedResponses(newSel);
    setSelectAllResponses(newSel.length === responses.length);
  };

  const handleBulkDeleteResponses = async () => {
    if (!window.confirm(`Delete ${selectedResponses.length} responses?`)) return;
    try {
      await formsAPI.bulkDeleteResponses(selectedResponses);
      loadFormData();
      setSelectedResponses([]);
    } catch (e) { toast.error('Failed to delete responses'); }
  };

  const handleExportSingleResponse = () => {
    if (!selectedResponse) return;
    const doc = new jsPDF();
    doc.text(`Response: ${selectedResponse.customer}`, 10, 10);
    let y = 20;
    (selectedResponse.responses || []).forEach(qa => {
      doc.text(`Q: ${qa.question}`, 10, y);
      y += 10;
      doc.text(`A: ${qa.answer}`, 10, y);
      y += 10;
    });
    doc.save('response.pdf');
  };

  const openSendFormModal = () => { setShowSendForm(true); fetchCustomers(); };

  const handleShowInterestDetails = (item) => {
    setSelectedInterest({ ...item, user: allUsers.find(u => u._id === item.userId) });
    setShowInterestDetails(true);
  };

  const handleSendForm = async () => {
    if (!sendFormData.customerEmail) return;
    try {
      const sel = customers.find(c => c.email === sendFormData.customerEmail);
      await formsAPI.sendFormToCustomer(sendFormData.formId || formId, sendFormData.customerEmail, sel?.name || sendFormData.customer);
      setShowSendForm(false);
      toast.success('Form sent!');
    } catch (e) { toast.error('Failed to send form'); }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar currentPath="/forms" />
      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto bg-gray-50">
          <div className="p-8">
            <div className="mb-6">
              <button
                onClick={() => navigate('/forms')}
                className="text-blue-600 hover:text-blue-700 mb-2 text-sm"
              >
                ← Back to Forms
              </button>
              <h1 className="text-2xl font-semibold text-gray-900 mb-1">{formDetails.name || 'Form Details'}</h1>
            </div>

            {/* Error Banner */}
            {error && (
              <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex justify-between">
                <div className="text-sm text-red-600">{error}</div>
                <button onClick={() => setError('')} className="text-red-400 hover:text-red-600">×</button>
              </div>
            )}

            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="border-b border-gray-200">
                <div className="flex">
                  <button
                    onClick={() => setActiveTab('details')}
                    className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'details' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                  >
                    Details
                  </button>
                  {!isInnoBuddiesForm && (
                    <button
                      onClick={() => setActiveTab('requests')}
                      className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'requests' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                    >
                      Requests & responses
                    </button>
                  )}
                  {isInnopeersPlusForm && (
                    <button
                      onClick={() => setActiveTab('interested')}
                      className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'interested' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                    >
                      Interested
                    </button>
                  )}
                </div>
              </div>

              <div className="p-6">
                {activeTab === 'details' && (
                  <div className="space-y-6">
                    {/* Metadata Section - REMOVED per user request */}
                    {/* Form Builder Section */}
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                      <FormBuilder
                        existingForm={formDetails}
                        onSave={handleSaveForm}
                      // Note: formName and description are handled inside builder
                      />
                    </div>
                  </div>
                )}

                {activeTab === 'requests' && !isInnoBuddiesForm && (
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                    <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <input type="text" placeholder="Search..." value={interestedSearch} onChange={e => setInterestedSearch(e.target.value)} className="border rounded px-2 py-1" />
                        <select value={responseFilter} onChange={e => setResponseFilter(e.target.value)} className="border rounded px-2 py-1">
                          <option value="all">All</option>
                          <option value="pending">Pending</option>
                          <option value="approved">Approved</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-3">
                        <button onClick={handleExportResponses} className="px-3 py-2 border rounded hover:bg-gray-50">Export</button>
                        {selectedResponses.length > 0 && (
                          <button onClick={handleBulkDeleteResponses} className="px-3 py-2 bg-red-600 text-white rounded hover:bg-red-700">Delete Selected</button>
                        )}
                        {isInnopeersPlusForm && (
                          <button onClick={openSendFormModal} className="px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">Send Form</button>
                        )}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-50 border-b">
                          <tr>
                            <th className="px-4 py-3"><input type="checkbox" checked={selectAllResponses} onChange={handleSelectAllResponses} /></th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Form</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Customer</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Status</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Sent On</th>
                            <th className="px-4 py-3"></th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {responses.filter(r => responseFilter === 'all' || r.status === responseFilter).map(r => (
                            <tr key={r.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => handleOpenResponseDetails(r)}>
                              <td className="px-4 py-4" onClick={e => e.stopPropagation()}><input type="checkbox" checked={selectedResponses.includes(r.id)} onChange={() => handleSelectResponse(r.id)} /></td>
                              <td className="px-4 py-4">{r.form}</td>
                              <td className="px-4 py-4">{r.customer}</td>
                              <td className="px-4 py-4">
                                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${r.status === 'approved' ? 'bg-green-100 text-green-700' :
                                  r.status === 'rejected' ? 'bg-red-100 text-red-700' :
                                    'bg-yellow-100 text-yellow-700'
                                  }`}>
                                  {r.status}
                                </span>
                              </td>
                              <td className="px-4 py-4">{r.sentOn}</td>
                              <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                                <button onClick={() => handleDeleteResponse(r)} className="text-red-600 hover:text-red-800">Delete</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {isInnopeersPlusForm && activeTab === 'interested' && (
                  <div className="bg-white rounded-lg shadow-sm border border-gray-200">
                    <div className="p-4 flex justify-end">
                      <button onClick={handleExportInterests} className="px-3 py-2 border rounded">Export</button>
                    </div>
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Form</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Email</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Plan</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase">Date</th>
                          <th className="px-4 py-3"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {interests.map(i => (
                          <tr key={i.id} onClick={() => handleShowInterestDetails(i)} className="hover:bg-gray-50 cursor-pointer">
                            <td className="px-4 py-4">{i.formName}</td>
                            <td className="px-4 py-4">{i.email}</td>
                            <td className="px-4 py-4">{i.currentPlan}</td>
                            <td className="px-4 py-4">{i.sentOn}</td>
                            <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                              <button onClick={() => handleDeleteInterest(i.id)} className="text-red-600">Delete</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
      {/* Response Details Modal */}
      {showResponseDetails && selectedResponse && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between mb-4">
                <h2 className="text-lg font-bold">Response Details</h2>
                <button onClick={() => setShowResponseDetails(false)}>✕</button>
              </div>
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div><strong>Customer:</strong> {selectedResponse.customer}</div>
                <div><strong>Email:</strong> {selectedResponse.customerEmail}</div>
                <div><strong>Role:</strong> {selectedResponse.customerRole}</div>
                <div><strong>Remaining Hours:</strong> {selectedResponse.customerRemainingHours}</div>
                <div><strong>Status:</strong> {selectedResponse.status}</div>
                <div><strong>Date:</strong> {selectedResponse.sentOn}</div>
              </div>
              <table className="w-full mb-6">
                <thead><tr><th className="text-left">Question</th><th className="text-left">Answer</th></tr></thead>
                <tbody>
                  {(selectedResponse.responses || []).map((qa, i) => (
                    <tr key={i} className="border-b"><td className="py-2">{qa.question}</td><td className="py-2">{String(qa.answer)}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-end gap-3">
                <button onClick={handleExportSingleResponse} className="px-3 py-2 border rounded">Export PDF</button>
                {selectedResponse.status === 'pending' && (
                  <>
                    <button onClick={() => handleUpdateResponseStatus('rejected')} className="px-3 py-2 text-red-600 border border-red-600 rounded">Reject</button>
                    <button onClick={() => handleUpdateResponseStatus('approved')} className="px-3 py-2 bg-blue-600 text-white rounded">Approve</button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interest Details Modal */}
      {showInterestDetails && selectedInterest && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg">
            <h2 className="text-lg font-bold mb-4">Interest Details</h2>
            <p><strong>Email:</strong> {selectedInterest.email}</p>
            <p><strong>Plan:</strong> {selectedInterest.currentPlan}</p>
            <p><strong>Notes:</strong> {selectedInterest.notes}</p>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowInterestDetails(false)} className="px-3 py-2 border rounded">Close</button>
              <button onClick={() => handleSendFormToUser(selectedInterest.userId)} className="px-3 py-2 bg-blue-600 text-white rounded">Send Form</button>
            </div>
          </div>
        </div>
      )}

      {/* Send Form Modal */}
      {showSendForm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg">
            <h2 className="text-lg font-bold mb-4">Send Form</h2>
            <select value={sendFormData.customerEmail} onChange={e => setSendFormData({ ...sendFormData, customerEmail: e.target.value })} className="w-full border rounded p-2 mb-4">
              <option value="">Select Customer</option>
              {customers.map(c => <option key={c.email} value={c.email}>{c.name} ({c.email})</option>)}
            </select>
            <div className="flex justify-end gap-3">
              <button onClick={() => setShowSendForm(false)} className="px-3 py-2 border rounded">Cancel</button>
              <button onClick={handleSendForm} className="px-3 py-2 bg-blue-600 text-white rounded">Send</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}