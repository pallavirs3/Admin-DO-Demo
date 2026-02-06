import { useState, useEffect, useRef } from 'react';
import { ChevronDown, Search, Download, UserPlus, Users, MoreVertical, X, Edit, Trash2, Menu } from 'lucide-react';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Sidebar from '../components/Sidebar';
import IndProfile from '../components/IndProfile';

export default function Customers() {
  // Tab state
  const [activeTab, setActiveTab] = useState('individuals');

  // Individuals state
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCustomers, setSelectedCustomers] = useState(new Set());
  const [bulkActionsEnabled, setBulkActionsEnabled] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('name');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef(null);
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: ''
  });

  const [showProfileDetails, setShowProfileDetails] = useState(false);
  const [selectedUserProfile, setSelectedUserProfile] = useState(null);
  const [profileDetailsLoading, setProfileDetailsLoading] = useState(false);
  const [loadingProfileId, setLoadingProfileId] = useState(null);

  // Teams state
  const [teams, setTeams] = useState([]);
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [selectedTeams, setSelectedTeams] = useState(new Set());
  const [teamsBulkActionsEnabled, setTeamsBulkActionsEnabled] = useState(false);
  const [teamsSearchTerm, setTeamsSearchTerm] = useState('');
  const [showAddTeamModal, setShowAddTeamModal] = useState(false);
  const [showEditTeamModal, setShowEditTeamModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [openTeamMenuId, setOpenTeamMenuId] = useState(null);
  const [teamFormData, setTeamFormData] = useState({
    name: '',
    teamPlanId: '',
    teamId: '',
    teamOwnerId: '',
    members: []
  });
  const [availableUsers, setAvailableUsers] = useState([]);
  const [dbUsers, setDbUsers] = useState([]); // Users from Digital Ocean DB
  const [currentUser, setCurrentUser] = useState(null); // Current authenticated user from authSync
  const [plans, setPlans] = useState([]); // Plans from Digital Ocean for dropdown
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [showTeamDetails, setShowTeamDetails] = useState(false);
  const [selectedTeamDetails, setSelectedTeamDetails] = useState(null);


  const BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673';
  const USER_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/usersAuth';

  const GET_PROFILE_URL = "https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/Profile/GetProfile";

  const fetchUserProfile = async (userEmail) => {
    setProfileDetailsLoading(true);
    try {
      const token = await getManagementAccessToken();

      if (!token) {
        throw new Error('Failed to get management token');
      }

      const response = await fetch(
        'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/Profile/ViewAllProfile',
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          }
        }
      );

      if (response.ok) {
        const data = await response.json();

        // Find all profiles matching the user's email
        const matchingProfiles = data.profiles?.filter(profile =>
          profile.contact?.email?.toLowerCase() === userEmail?.toLowerCase()
        );

        if (matchingProfiles && matchingProfiles.length > 0) {
          // Sort by updatedAt in descending order and get the most recent one
          const latestProfile = matchingProfiles.sort((a, b) =>
            new Date(b.updatedAt) - new Date(a.updatedAt)
          )[0];

          console.log('Found profiles:', matchingProfiles.length);
          console.log('Selected latest profile updated at:', latestProfile.updatedAt);

          // Normalize field names
          return {
            ...latestProfile,
            image: latestProfile.profile_image || latestProfile.image || '',
          };
        } else {
          console.log("No professional profile found for this user");
          return null;
        }
      } else {
        console.log("Failed to fetch profiles");
        return null;
      }
    } catch (error) {
      console.error("Error fetching user profile:", error);
      return null;
    } finally {
      setProfileDetailsLoading(false);
    }
  };

  const handleUserRowClick = async (customer, e) => {

    if (e.target.tagName === 'BUTTON' ||
      e.target.tagName === 'INPUT' ||
      e.target.closest('.menu-button') ||
      e.target.closest('.menu-dropdown')) {
      return;
    }

    setLoadingProfileId(customer.id);
    const profile = await fetchUserProfile(customer.email);
    setSelectedUserProfile({
      ...customer,
      professionalProfile: profile,
      bookingHoursRemaining: 40
    });
    setLoadingProfileId(null);
    setShowProfileDetails(true);
  };

  // BMS Auth0 Management API configuration
  const config = {
    domain: "bms-optimus.us.auth0.com",
    clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
    clientSecret: "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r",
    audience: "https://bms-optimus.us.auth0.com/api/v2/",
    webClientId: "Q6sGKEIJKyFMoTzm6mzq9eM9KNVdjCOy",
    adminRoleId: "rol_w5FheridDpGctfQC",
    userRoleId: "rol_FdjheKGmIFxzp6hR"
  };

  // Get auth token from localStorage
  const getAuthToken = () => {
    return localStorage.getItem('token');
  };

  // Fetch Management API access token
  const getManagementAccessToken = async () => {
    try {
      const response = await fetch(`https://${config.domain}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          audience: config.audience,
          grant_type: "client_credentials",
          scope: "read:users read:users_app_metadata update:users_app_metadata create:users delete:users update:users read:roles create:role_members",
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

  // Check user's role by fetching role members
  const getUserRole = async (userId, token) => {
    try {
      const adminResponse = await fetch(
        `${config.audience}roles/${config.adminRoleId}/users`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
        }
      );

      if (adminResponse.ok) {
        const adminUsers = await adminResponse.json();
        const isAdmin = adminUsers.some(user => user.user_id === userId);
        if (isAdmin) return 'Admin';
      }

      const userResponse = await fetch(
        `${config.audience}roles/${config.userRoleId}/users`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
        }
      );

      if (userResponse.ok) {
        const regularUsers = await userResponse.json();
        const isUser = regularUsers.some(user => user.user_id === userId);
        if (isUser) return 'User';
      }

      return 'No Role';
    } catch (error) {
      console.error("Error checking user role:", error);
      return 'Unknown';
    }
  };

  // Fetch all users from Auth0
  const fetchCustomers = async () => {
    try {
      setLoading(true);
      const token = await getManagementAccessToken();

      if (!token) {
        console.error("Failed to get management token");
        return;
      }

      const response = await fetch(`${config.audience}users`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch users');
      }

      const allUsers = await response.json();

      const customersData = await Promise.all(
        allUsers.map(async (user) => {
          const role = await getUserRole(user.user_id, token);

          return {
            id: user.user_id,
            username: user.user_metadata?.username || user.username || user.email.split('@')[0],
            fullName: user.user_metadata?.username || user.username || user.email.split('@')[0],
            email: user.email,
            role: role,
            lastAccess: user.last_login
              ? new Date(user.last_login).toLocaleString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
              })
              : '—',
            status: user.blocked ? 'Blocked' : 'Active',
            auth0User: user
          };
        })
      );

      setCustomers(customersData);
      setAvailableUsers(customersData);
    } catch (error) {
      console.error("Error fetching customers:", error);
    } finally {
      setLoading(false);
    }
  };

  // Fetch all teams
  const fetchTeams = async () => {
    try {
      setTeamsLoading(true);
      const token = await getManagementAccessToken();

      if (!token) {
        throw new Error('Failed to get management token');
      }

      const response = await fetch(`${BASE_URL}/team/viewFilteredTeams`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({}) // Empty body to fetch all teams
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to fetch teams');
      }

      const responseData = await response.json();
      console.log('Fetched teams response:', responseData);
      console.log('Response type:', typeof responseData);
      console.log('Response keys:', Object.keys(responseData));

      // The API returns the array directly
      const teamsData = Array.isArray(responseData) ? responseData : (responseData.body || responseData.teams || []);
      console.log('Teams data:', teamsData);
      console.log('Teams data type:', typeof teamsData);
      console.log('Is array?:', Array.isArray(teamsData));
      console.log('Teams count:', Array.isArray(teamsData) ? teamsData.length : 'Not an array');
      if (Array.isArray(teamsData) && teamsData.length > 0) {
        console.log('First team structure:', teamsData[0]);
        console.log('First team keys:', Object.keys(teamsData[0]));
      }
      setTeams(teamsData);
    } catch (error) {
      console.error("Error fetching teams:", error);
      setOverlayMessage(error.message || 'Failed to fetch teams');
      setIsOverlayOpen(true);
      setTimeout(() => setIsOverlayOpen(false), 3000);
    } finally {
      setTeamsLoading(false);
    }
  };

  // Fetch a specific team by name
  const viewTeam = async (teamName) => {
    try {
      const token = await getManagementAccessToken();

      if (!token) {
        throw new Error('Failed to get management token');
      }

      const response = await fetch(`${BASE_URL}/team/viewTeam`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ teamName })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to fetch team');
      }

      const responseData = await response.json();
      console.log('Fetched team response:', responseData);

      // The response format is: { statusCode: 200, message: "...", body: { data: {...team object...} } }
      return responseData.body?.data || responseData.body || null;
    } catch (error) {
      console.error("Error fetching team:", error);
      throw error;
    }
  };

  // Fetch current authenticated user from Digital Ocean (for default team owner)
  const fetchCurrentUser = async () => {
    try {
      console.log('=== FETCHING CURRENT USER ===');
      const token = await getManagementAccessToken();

      if (!token) {
        console.error('Failed to get management token for current user');
        return;
      }

      const response = await fetch(`${BASE_URL}/sync/authSync`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });

      console.log('Auth sync response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.error('Failed to fetch current user. Status:', response.status, 'Error:', errorText);
        return;
      }

      const responseData = await response.json();
      console.log('Current user data:', responseData);

      if (responseData.authenticated && responseData.user) {
        setCurrentUser(responseData.user);
        console.log('Current user set:', responseData.user);
      }
    } catch (error) {
      console.error("Error fetching current user:", error);
    }
  };

  // Fetch users from Digital Ocean DB (for team owner dropdown)
  const fetchDbUsers = async () => {
    try {
      console.log('=== FETCHING ALL DB USERS FOR DROPDOWN ===');
      const token = await getManagementAccessToken();

      if (!token) {
        console.error('Failed to get management token for DB users');
        return;
      }

      const response = await fetch(`${USER_BASE_URL}/userGet`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('DB users response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.warn('Could not fetch all users. Status:', response.status, 'Error:', errorText);
        console.log('Will use only current user in dropdown');
        return; // Don't throw, just return - we'll use currentUser only
      }

      const responseData = await response.json();
      console.log('DB users response:', responseData);

      if (responseData.users && responseData.users.length > 0) {
        setDbUsers(responseData.users);
        console.log(`Loaded ${responseData.users.length} users for dropdown`);
      }
    } catch (error) {
      console.warn("Error fetching DB users (will use current user only):", error);
      // Don't propagate error - dropdown will just show current user
    }
  };

  // Fetch plans from Digital Ocean (for team plan dropdown)
  const fetchPlans = async () => {
    try {
      console.log('=== FETCHING PLANS ===');
      const token = await getManagementAccessToken();

      if (!token) {
        console.error('Failed to get management token for plans');
        return;
      }

      const response = await fetch(`${BASE_URL}/plans/getPlans`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      console.log('Plans response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.warn('Could not fetch plans. Status:', response.status, 'Error:', errorText);
        return;
      }

      const responseData = await response.json();
      console.log('Plans response:', responseData);

      // Assuming response has a plans array or body field
      const plansData = responseData.plans || responseData.body || responseData || [];
      setPlans(Array.isArray(plansData) ? plansData : []);
      console.log(`Loaded ${Array.isArray(plansData) ? plansData.length : 0} plans for dropdown`);
    } catch (error) {
      console.warn("Error fetching plans:", error);
    }
  };


  // Load data on component mount
  useEffect(() => {
    fetchCustomers();
    fetchTeams();
    fetchCurrentUser();
    fetchDbUsers(); // Fetch all users for dropdown
    fetchPlans(); // Fetch plans for dropdown
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      const isMenuButton = event.target.closest('.menu-button');
      const isMenuDropdown = event.target.closest('.menu-dropdown');

      if (!isMenuButton && !isMenuDropdown) {
        setOpenMenuId(null);
        setOpenTeamMenuId(null);
      }

      if (sortRef.current && !sortRef.current.contains(event.target)) {
        setSortOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Individuals filtering and sorting
  const filteredCustomers = customers
    .filter(c =>
      c.fullName?.toLowerCase().includes(searchTerm?.toLowerCase()) ||
      c.email?.toLowerCase().includes(searchTerm?.toLowerCase()) ||
      c.role?.toLowerCase().includes(searchTerm?.toLowerCase())
    )
    .sort((a, b) => {
      if (sortBy === 'name') {
        return a.fullName.localeCompare(b.fullName);
      } else if (sortBy === 'date') {
        if (a.lastAccess === '—' && b.lastAccess === '—') return 0;
        if (a.lastAccess === '—') return 1;
        if (b.lastAccess === '—') return -1;
        return new Date(b.auth0User.last_login) - new Date(a.auth0User.last_login);
      }
      return 0;
    });

  // Teams filtering
  const filteredTeams = teams.filter(team =>
    team.teamName?.toLowerCase().includes(teamsSearchTerm?.toLowerCase()) ||
    team.description?.toLowerCase().includes(teamsSearchTerm?.toLowerCase())
  );

  // Individuals handlers
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedCustomers(new Set(filteredCustomers.map(c => c.id)));
    } else {
      setSelectedCustomers(new Set());
    }
  };

  const handleSelectCustomer = (id) => {
    const newSelected = new Set(selectedCustomers);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedCustomers(newSelected);
  };

  const handleBulkDelete = async () => {
    if (!window.confirm(`Are you sure you want to delete ${selectedCustomers.size} customer(s)?`)) {
      return;
    }

    try {
      const token = await getManagementAccessToken();

      if (!token) {
        alert('Failed to authenticate. Please try again.');
        return;
      }

      const deletePromises = Array.from(selectedCustomers).map(userId =>
        fetch(`${config.audience}users/${encodeURIComponent(userId)}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
        })
      );

      await Promise.all(deletePromises);

      await fetchCustomers();
      setSelectedCustomers(new Set());
      setBulkActionsEnabled(false);
    } catch (error) {
      console.error("Error deleting customers:", error);
      alert('Failed to delete some customers. Please try again.');
    }
  };

  const handleExport = () => {
    const headers = ['Username', 'Email', 'Role', 'Last Access', 'Status'];
    const rows = filteredCustomers.map(c => [
      c.username,
      c.email,
      c.role,
      c.lastAccess,
      c.status
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'customers.csv';
    a.click();
  };

  const handleAddCustomer = async () => {
    if (!formData.fullName || !formData.email || !formData.password) {
      alert('All fields are required.');
      return;
    }

    try {
      const token = await getManagementAccessToken();

      if (!token) {
        alert('Failed to authenticate. Please try again.');
        return;
      }

      const createResponse = await fetch(`${config.audience}users`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: formData.email,
          password: formData.password,
          connection: "Username-Password-Authentication",
          user_metadata: {
            username: formData.fullName
          },
          email_verified: false
        })
      });

      if (!createResponse.ok) {
        const errorData = await createResponse.json();
        throw new Error(errorData.message || 'Failed to create user');
      }

      const newUser = await createResponse.json();

      await fetch(`${config.audience}roles/${config.userRoleId}/users`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          users: [newUser.user_id]
        })
      });

      await fetchCustomers();
      setFormData({ fullName: '', email: '', password: '' });
      setShowAddModal(false);
    } catch (error) {
      console.error("Error adding customer:", error);
      alert(error.message || 'Failed to add customer. Please try again.');
    }
  };

  const handleEditCustomer = async () => {
    if (!formData.email) {
      alert('Email is required.');
      return;
    }

    try {
      const token = await getManagementAccessToken();

      if (!token) {
        alert('Failed to authenticate. Please try again.');
        return;
      }

      const updateResponse = await fetch(
        `${config.audience}users/${encodeURIComponent(editingCustomer.id)}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            email: formData.email
          })
        }
      );

      if (!updateResponse.ok) {
        const errorData = await updateResponse.json();
        throw new Error(errorData.message || 'Failed to update user');
      }

      await fetchCustomers();
      setFormData({ fullName: '', email: '', password: '' });
      setShowEditModal(false);
      setEditingCustomer(null);
    } catch (error) {
      console.error("Error updating customer:", error);
      alert(error.message || 'Failed to update customer. Please try again.');
    }
  };

  const handleResetPassword = async (customerEmail) => {
    try {
      const response = await fetch(
        `https://${config.domain}/dbconnections/change_password`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: config.webClientId,
            email: customerEmail,
            connection: "Username-Password-Authentication",
          }),
        }
      );

      if (response.ok) {
        toast.success(`A reset link has been sent to ${customerEmail}. Please check your inbox.`);
        setOpenMenuId(null);
      } else {
        const errorData = await response.json();
        toast.error(errorData.error_description || "Failed to send reset email.");
      }
    } catch (error) {
      console.error("Error sending password reset email:", error);
      toast.error("Something went wrong. Please try again.");
    }
  };

  const handleDeleteCustomer = async (id) => {
    if (!window.confirm('Are you sure you want to delete this customer?')) {
      return;
    }

    try {
      const token = await getManagementAccessToken();

      if (!token) {
        alert('Failed to authenticate. Please try again.');
        return;
      }

      const deleteResponse = await fetch(
        `${config.audience}users/${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
        }
      );

      if (!deleteResponse.ok) {
        throw new Error('Failed to delete user');
      }

      await fetchCustomers();
      setOpenMenuId(null);
    } catch (error) {
      console.error("Error deleting customer:", error);
      alert('Failed to delete customer. Please try again.');
    }
  };

  const handleOpenEditModal = (customer) => {
    setEditingCustomer(customer);
    setFormData({
      fullName: '',
      email: customer.email,
      password: ''
    });
    setShowEditModal(true);
    setOpenMenuId(null);
  };

  // Teams handlers
  const handleSelectAllTeams = (e) => {
    if (e.target.checked) {
      setSelectedTeams(new Set(filteredTeams.map(t => t._id)));
    } else {
      setSelectedTeams(new Set());
    }
  };

  const handleSelectTeam = (id) => {
    const newSelected = new Set(selectedTeams);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedTeams(newSelected);
  };

  const handleBulkDeleteTeams = async () => {
    if (!window.confirm(`Are you sure you want to delete ${selectedTeams.size} team(s)?`)) {
      return;
    }

    try {
      const token = await getManagementAccessToken();

      if (!token) {
        toast.error('Failed to authenticate. Please try again.');
        return;
      }

      // Find the team objects for the selected IDs
      const teamsToDelete = teams.filter(team => selectedTeams.has(team._id));

      const deletePromises = teamsToDelete.map(team =>
        fetch(`${BASE_URL}/team/deleteTeam`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            teamName: team.name || team.teamName
          })
        })
      );

      await Promise.all(deletePromises);

      await fetchTeams();
      setSelectedTeams(new Set());
      setTeamsBulkActionsEnabled(false);

      toast.success('Teams deleted successfully!');
    } catch (error) {
      console.error("Error deleting teams:", error);
      toast.error('Failed to delete some teams. Please try again.');
    }
  };

  const handleExportTeams = () => {
    const headers = ['Team Name', 'Description', 'Members Count'];
    const rows = filteredTeams.map(t => [
      t.name,
      t.description || '',
      t.members?.length || 0
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'teams.csv';
    a.click();
  };

  const handleAddTeam = async () => {
    if (!teamFormData.name.trim()) {
      toast.error('Team name is required.');
      return;
    }

    if (!teamFormData.teamPlanId.trim() || !teamFormData.teamId.trim() || !teamFormData.teamOwnerId.trim()) {
      toast.error('Team Plan ID, Team ID, and Team Owner ID are required.');
      return;
    }

    if (selectedMembers.length < 2) {
      toast.error('A team must have at least 2 members.');
      return;
    }

    try {
      const token = await getManagementAccessToken();
      if (!token) {
        throw new Error('Failed to get management token. Please try again.');
      }

      // Extract user IDs from selected members
      const memberIds = selectedMembers.map(member => member.id).filter(Boolean);

      const requestBody = {
        teamName: teamFormData.name.trim(),
        teamMembers: memberIds,
        teamPlanId: teamFormData.teamPlanId.trim(),
        teamId: teamFormData.teamId.trim(),
        teamOwnerId: teamFormData.teamOwnerId.trim()
      };

      console.log('Creating team with data:', requestBody);
      console.log('Endpoint:', `${BASE_URL}/team/createTeam`);

      const response = await fetch(`${BASE_URL}/team/createTeam`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      let responseData;
      const contentType = response.headers.get('content-type');

      try {
        if (contentType && contentType.includes('application/json')) {
          responseData = await response.json();
        } else {
          // If response is not JSON, get it as text
          const textResponse = await response.text();
          console.error('Non-JSON response:', textResponse);
          responseData = { message: textResponse || 'Server returned non-JSON response' };
        }
      } catch (parseError) {
        console.error('Error parsing response:', parseError);
        responseData = { message: 'Failed to parse server response' };
      }

      console.log('Response status:', response.status);
      console.log('Response data:', responseData);

      if (!response.ok) {
        console.error('API Error Response:', responseData);
        throw new Error(responseData.message || responseData.error || `Server error: ${response.status}`);
      }

      await fetchTeams();
      setTeamFormData({ name: '', teamPlanId: '', teamId: '', teamOwnerId: '', members: [] });
      setSelectedMembers([]);
      setShowAddTeamModal(false);
      toast.success(responseData.message || 'Team created successfully!');
    } catch (error) {
      console.error('Team creation error:', error);
      toast.error(error.message || 'Failed to create team. Please try again.');
    }
  };

  // Open edit modal and populate form with team data
  const handleOpenEditTeamModal = (team) => {
    setEditingTeam(team);
    setTeamFormData({
      name: team.teamName || '',
      teamPlanId: team.teamPlanId || team.teamPlan || '',
      teamId: team.teamId || '',
      teamOwnerId: team.teamOwnerId || ''
    });

    // Populate selected members from teamMembers (array of IDs)
    const members = (team.teamMembers || []).map(memberId => {
      const user = dbUsers.find(u => u._id === memberId);
      return user ? { id: user._id, name: user.name, email: user.email } : null;
    }).filter(Boolean);

    setSelectedMembers(members);
    setShowAddTeamModal(true); // Reuse the same modal
    setOpenTeamMenuId(null);
  };

  // Update existing team
  const handleUpdateTeam = async () => {
    if (!teamFormData.name.trim()) {
      toast.error('Team name is required.');
      return;
    }

    if (!teamFormData.teamPlanId || !teamFormData.teamId.trim() || !teamFormData.teamOwnerId) {
      toast.error('Team Plan, Team ID, and Team Owner are required.');
      return;
    }

    if (selectedMembers.length < 2) {
      toast.error('A team must have at least 2 members.');
      return;
    }

    try {
      const token = await getManagementAccessToken();
      if (!token) {
        throw new Error('Failed to get management token. Please try again.');
      }

      const memberIds = selectedMembers.map(member => member.id).filter(Boolean);

      const requestBody = {
        teamId: editingTeam.teamId || teamFormData.teamId, // Custom team ID
        _id: editingTeam._id, // MongoDB document ID
        teamName: teamFormData.name.trim(),
        teamMembers: memberIds,
        teamPlan: teamFormData.teamPlanId, // Note: API uses teamPlan not teamPlanId
        teamOwnerId: teamFormData.teamOwnerId
      };

      console.log('Updating team with data:', requestBody);

      const response = await fetch(`${BASE_URL}/team/updateTeam`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Failed to update team (Status: ${response.status})`);
      }

      const responseData = await response.json();
      console.log('Team updated successfully:', responseData);

      await fetchTeams();
      setTeamFormData({ name: '', teamPlanId: '', teamId: '', teamOwnerId: '', members: [] });
      setSelectedMembers([]);
      setEditingTeam(null);
      setShowAddTeamModal(false);
      toast.success('Team updated successfully!');
    } catch (error) {
      console.error('Team update error:', error);
      toast.error(error.message || 'Failed to update team. Please try again.');
    }
  };

  const handleEditTeam = async () => {
    if (!teamFormData.name) {
      toast.error('Team name is required.');
      return;
    }

    if (selectedMembers.length < 2) {
      toast.error('A team must have at least 2 members.');
      return;
    }

    try {
      const token = await getManagementAccessToken();

      if (!token) {
        throw new Error('Failed to get management token. Please try again.');
      }

      // Extract user IDs from selected members
      const memberIds = selectedMembers.map(member => member.id).filter(Boolean);

      const requestBody = {
        teamId: editingTeam.teamId || teamFormData.teamId,  // The teamId field
        _id: editingTeam._id,  // The mongo document ID
        teamName: teamFormData.name.trim(),
        teamMembers: memberIds,
        teamPlan: teamFormData.teamPlanId,  // Selected from dropdown, no trim
        teamOwnerId: teamFormData.teamOwnerId  // Selected from dropdown, no trim needed
      };

      console.log('Updating team with data:', requestBody);

      const response = await fetch(`${BASE_URL}/team/updateTeam`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      const responseData = await response.json();

      if (!response.ok) {
        console.error('API Error Response:', responseData);
        throw new Error(responseData.message || 'Failed to update team');
      }

      await fetchTeams();
      setTeamFormData({ name: '', teamPlanId: '', teamId: '', teamOwnerId: '', members: [] });
      setSelectedMembers([]);
      setShowEditTeamModal(false);
      setEditingTeam(null);
      toast.success(responseData.message || 'Team updated successfully!');
    } catch (error) {
      console.error("Error updating team:", error);
      toast.error(error.message || 'Failed to update team. Please try again.');
    }
  };

  const handleDeleteTeam = async (team) => {
    if (!window.confirm('Are you sure you want to delete this team?')) {
      return;
    }

    try {
      const token = await getManagementAccessToken();

      if (!token) {
        toast.error('Failed to authenticate. Please try again.');
        return;
      }

      const response = await fetch(`${BASE_URL}/team/deleteTeam`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          teamName: team.name || team.teamName
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to delete team');
      }

      await fetchTeams();
      setOpenTeamMenuId(null);
      toast.success('Team deleted successfully!');
    } catch (error) {
      console.error("Error deleting team:", error);
      toast.error(error.message || 'Failed to delete team. Please try again.');
    }
  };

  const handleTeamRowClick = (team, e) => {
    // Don't trigger if clicking on a button or checkbox
    if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') {
      return;
    }
    setSelectedTeamDetails(team);
    setShowTeamDetails(true);
  };

  const toggleMemberSelection = (user) => {
    const isSelected = selectedMembers.some(m => m.id === user.id);
    if (isSelected) {
      setSelectedMembers(selectedMembers.filter(m => m.id !== user.id));
    } else {
      setSelectedMembers([...selectedMembers, user]);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar currentPath="/customers" />
      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto bg-gray-50">
          <div className="p-6">
            <div className="mb-6">
              <h1 className="text-2xl font-semibold text-gray-900 mb-1">Customers</h1>
              <p className="text-sm text-gray-500">All Customers</p>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 mb-6 border-b border-gray-200">
              <button
                onClick={() => setActiveTab('individuals')}
                className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'individuals'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
                  }`}
              >
                Individuals
              </button>
              <button
                onClick={() => setActiveTab('teams')}
                className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'teams'
                  ? 'text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
                  }`}
              >
                Teams
              </button>
            </div>

            {/* Individuals Tab Content */}
            {activeTab === 'individuals' && (
              <>
                {/* Controls */}
                <div className="flex items-center gap-3 mb-6">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      placeholder="Search..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-white text-gray-900 placeholder-gray-500 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                    />
                  </div>

                  <div className="relative" ref={sortRef}>
                    <button
                      onClick={() => setSortOpen(!sortOpen)}
                      className="px-3 py-2 bg-white text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 flex items-center gap-1 text-sm font-medium"
                    >
                      Sort <ChevronDown className="w-4 h-4" />
                    </button>
                    {sortOpen && (
                      <div className="absolute left-0 mt-2 w-40 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
                        <button
                          onClick={() => {
                            setSortBy('name');
                            setSortOpen(false);
                          }}
                          className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-100 first:rounded-t-lg"
                        >
                          Sort A-Z
                        </button>
                        <button
                          onClick={() => {
                            setSortBy('date');
                            setSortOpen(false);
                          }}
                          className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 last:rounded-b-lg"
                        >
                          Sort by Date
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => setBulkActionsEnabled(!bulkActionsEnabled)}
                    className="px-4 py-2 flex bg-white text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium"
                  >
                    <Menu className="w-4 h-4 " />
                    <span className="text-sm pl-2">Bulk actions</span>
                  </button>

                  {bulkActionsEnabled && selectedCustomers.size > 0 && (
                    <button
                      onClick={handleBulkDelete}
                      className="px-3 py-2 bg-[#CA6F6F] text-white rounded-lg hover:bg-red-700 text-sm font-medium"
                    >
                      Delete Selected ({selectedCustomers.size})
                    </button>
                  )}

                  <button
                    onClick={handleExport}
                    className="px-3 py-2 bg-white text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 flex items-center gap-2 text-sm font-medium"
                  >
                    <Download className="w-4 h-4" />
                    Export
                  </button>

                  <button
                    onClick={() => {
                      setFormData({ fullName: '', email: '', password: '' });
                      setShowAddModal(true);
                    }}
                    className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 text-sm font-medium shadow-sm"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add User
                  </button>
                </div>

                {/* Table */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <div className="text-gray-500">Loading customers...</div>
                    </div>
                  ) : (
                    <table className="w-full">
                      <thead className="bg-white border-b border-gray-200">
                        <tr>
                          <th className="px-6 py-4 text-left w-12">
                            {bulkActionsEnabled && (
                              <input
                                type="checkbox"
                                onChange={handleSelectAll}
                                checked={selectedCustomers.size === filteredCustomers.length && filteredCustomers.length > 0}
                                className="rounded border-gray-300 cursor-pointer"
                              />
                            )}
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                            Username
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                            Last access
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                            Status
                          </th>
                          <th className="px-6 py-4 text-right w-12"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {filteredCustomers.length === 0 ? (
                          <tr>
                            <td colSpan="5" className="px-6 py-12 text-center text-gray-500">
                              No customers found
                            </td>
                          </tr>
                        ) : (
                          filteredCustomers.map((customer, index) => (
                            <tr
                              key={customer.id}
                              className={`transition-colors cursor-pointer ${loadingProfileId === customer.id
                                ? 'bg-blue-50'
                                : 'hover:bg-gray-50'
                                }`}
                              onClick={(e) => handleUserRowClick(customer, e)}
                            >
                              <td className="px-6 py-4 text-left">
                                {bulkActionsEnabled && (
                                  <input
                                    type="checkbox"
                                    checked={selectedCustomers.has(customer.id)}
                                    onChange={() => handleSelectCustomer(customer.id)}
                                    className="rounded border-gray-300 cursor-pointer"
                                  />
                                )}
                              </td>
                              <td className="px-6 py-4">
                                <div className="text-sm font-medium text-gray-900">{customer.username}</div>
                                <div className="text-sm text-gray-500">{customer.email}</div>
                              </td>
                              <td className="px-6 py-4 text-sm text-gray-700">{customer.lastAccess}</td>
                              <td className="px-6 py-4">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${customer.status === 'Active'
                                  ? 'bg-green-100 text-green-800'
                                  : 'bg-red-100 text-red-800'
                                  }`}>
                                  {customer.status}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right relative">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuId(openMenuId === customer.id ? null : customer.id);
                                  }}
                                  className="menu-button text-gray-400 hover:text-gray-600 p-1 inline-flex items-center justify-center"
                                >
                                  <MoreVertical className="w-5 h-5" />
                                </button>
                                {openMenuId === customer.id && (
                                  <div
                                    className={`menu-dropdown absolute right-8 w-48 bg-white rounded-lg shadow-lg border border-gray-200 z-50 ${index >= filteredCustomers.length - 2 ? 'bottom-0' : 'top-0'
                                      }`}
                                  >
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenEditModal(customer);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-100 first:rounded-t-lg"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleResetPassword(customer.email);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-100"
                                    >
                                      Reset Password
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteCustomer(customer.id);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 last:rounded-b-lg"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}

            {/* Teams Tab Content */}
            {activeTab === 'teams' && (
              <>
                {/* Controls */}
                <div className="flex items-center gap-3 mb-6">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      placeholder="Search teams..."
                      value={teamsSearchTerm}
                      onChange={(e) => setTeamsSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-white text-gray-900 placeholder-gray-500 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                    />
                  </div>

                  <button
                    onClick={() => setTeamsBulkActionsEnabled(!teamsBulkActionsEnabled)}
                    className="px-3 py-2 bg-white text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium"
                  >
                    Bulk actions
                  </button>

                  {teamsBulkActionsEnabled && selectedTeams.size > 0 && (
                    <button
                      onClick={handleBulkDeleteTeams}
                      className="px-3 py-2 bg-[#CA6F6F] text-white rounded-lg hover:bg-red-700 text-sm font-medium"
                    >
                      Delete Selected ({selectedTeams.size})
                    </button>
                  )}

                  <button
                    onClick={handleExportTeams}
                    className="px-3 py-2 bg-white text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 flex items-center gap-2 text-sm font-medium"
                  >
                    <Download className="w-4 h-4" />
                    Export
                  </button>

                  <button
                    onClick={() => {
                      setTeamFormData({ name: '', description: '', teamPlanId: '', teamId: '', teamOwnerId: '', members: [] });
                      setSelectedMembers([]);
                      setEditingTeam(null);
                      setShowAddTeamModal(true);
                    }}
                    className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 text-sm font-medium shadow-sm"
                  >
                    <Users className="w-4 h-4" />
                    Add Team
                  </button>
                </div>

                {/* Teams Table */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                  {teamsLoading ? (
                    <div className="flex items-center justify-center py-12">
                      <div className="text-gray-500">Loading teams...</div>
                    </div>
                  ) : (
                    <table className="w-full">
                      <thead className="bg-white border-b border-gray-200">
                        <tr>
                          <th className="px-6 py-4 text-left w-12">
                            {teamsBulkActionsEnabled && (
                              <input
                                type="checkbox"
                                onChange={handleSelectAllTeams}
                                checked={selectedTeams.size === filteredTeams.length && filteredTeams.length > 0}
                                className="rounded border-gray-300 cursor-pointer"
                              />
                            )}
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                            Team Name
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                            Members
                          </th>
                          <th className="px-6 py-4 text-right w-12"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {filteredTeams.length === 0 ? (
                          <tr>
                            <td colSpan="4" className="px-6 py-12 text-center text-gray-500">
                              No teams found
                            </td>
                          </tr>
                        ) : (
                          filteredTeams.map((team, index) => (
                            <tr
                              key={team._id}
                              className="hover:bg-gray-50 transition-colors cursor-pointer"
                              onClick={(e) => handleTeamRowClick(team, e)}
                            >
                              <td className="px-6 py-4 text-left">
                                {teamsBulkActionsEnabled && (
                                  <input
                                    type="checkbox"
                                    checked={selectedTeams.has(team._id)}
                                    onChange={() => handleSelectTeam(team._id)}
                                    className="rounded border-gray-300 cursor-pointer"
                                  />
                                )}
                              </td>
                              <td className="px-6 py-4">
                                <div className="text-sm font-medium text-gray-900">{team.teamName}</div>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-2">
                                  <div className="flex -space-x-2">
                                    {team.teamMembers?.slice(0, 3).map((memberId, idx) => {
                                      const firstLetter = 'U';
                                      return (
                                        <div
                                          key={idx}
                                          className="w-8 h-8 rounded-full bg-blue-500 border-2 border-white flex items-center justify-center text-white text-xs font-medium"
                                          title={memberId}
                                        >
                                          {firstLetter}
                                        </div>
                                      );
                                    })}
                                    {team.teamMembers?.length > 3 && (
                                      <div
                                        className="w-8 h-8 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center text-xs font-medium border-2 border-white"
                                        title={`+${team.teamMembers.length - 3} more`}
                                      >
                                        +{team.teamMembers.length - 3}
                                      </div>
                                    )}
                                  </div>
                                  <span className="text-sm text-gray-600">
                                    {team.teamMembers?.length || 0} member{team.teamMembers?.length !== 1 ? 's' : ''}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4 text-right relative">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenTeamMenuId(openTeamMenuId === team._id ? null : team._id);
                                  }}
                                  className="menu-button text-gray-400 hover:text-gray-600 p-1 inline-flex items-center justify-center"
                                >
                                  <MoreVertical className="w-5 h-5" />
                                </button>
                                {openTeamMenuId === team._id && (
                                  <div
                                    className={`menu-dropdown absolute right-8 w-48 bg-white rounded-lg shadow-lg border border-gray-200 z-50 ${index >= filteredTeams.length - 2 ? 'bottom-0' : 'top-0'
                                      }`}
                                  >
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenEditTeamModal(team);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 border-b border-gray-100 first:rounded-t-lg"
                                    >
                                      Edit Team
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteTeam(team);
                                      }}
                                      className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 last:rounded-b-lg"
                                    >
                                      Delete Team
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Add New Customer</h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Username
                </label>
                <input
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  placeholder="Enter username"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Email
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  placeholder="Enter email"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Password
                </label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  placeholder="Enter password"
                />
              </div>
            </div>
            <div className="flex gap-3 p-6 border-t border-gray-200">
              <button
                onClick={() => setShowAddModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleAddCustomer}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
              >
                Add Customer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Edit Customer</h2>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Email
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  placeholder="Enter email"
                />
              </div>
              <p className="text-xs text-gray-500">
                Note: To reset password, use the "Reset Password" option from the menu.
              </p>
            </div>
            <div className="flex gap-3 p-6 border-t border-gray-200">
              <button
                onClick={() => setShowEditModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleEditCustomer}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Team Modal */}
      {showAddTeamModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
              <h2 className="text-lg font-semibold text-gray-900">
                {editingTeam ? 'Edit Team' : 'Add New Team'}
              </h2>
              <button
                onClick={() => {
                  setShowAddTeamModal(false);
                  setEditingTeam(null);
                  setTeamFormData({ name: '', teamPlanId: '', teamId: '', teamOwnerId: '', members: [] });
                  setSelectedMembers([]);
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Team Name *
                </label>
                <input
                  type="text"
                  value={teamFormData.name}
                  onChange={(e) => setTeamFormData({ ...teamFormData, name: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  placeholder="Enter team name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Team Plan *
                </label>
                <select
                  value={teamFormData.teamPlanId}
                  onChange={(e) => setTeamFormData({ ...teamFormData, teamPlanId: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                >
                  <option value="">Select Team Plan</option>
                  {plans.map((plan) => (
                    <option key={plan._id} value={plan._id}>
                      {plan.planName || plan.name || plan._id}
                    </option>
                  ))}
                  {plans.length === 0 && (
                    <option value="" disabled>No plans available</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Team ID *
                </label>
                <input
                  type="text"
                  value={teamFormData.teamId}
                  onChange={(e) => setTeamFormData({ ...teamFormData, teamId: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  placeholder="Enter team ID"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Team Owner *
                </label>
                <select
                  value={teamFormData.teamOwnerId}
                  onChange={(e) => setTeamFormData({ ...teamFormData, teamOwnerId: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                >
                  <option value="">Select Team Owner</option>
                  {/* Show current user first if available */}
                  {currentUser && !dbUsers.some(u => u._id === currentUser._id) && (
                    <option key={currentUser._id} value={currentUser._id}>
                      {currentUser.name} ({currentUser.email}) - Current User
                    </option>
                  )}
                  {/* Show all DB users */}
                  {dbUsers.map((user) => (
                    <option key={user._id} value={user._id}>
                      {user.name} ({user.email})
                      {currentUser && user._id === currentUser._id ? ' - Current User' : ''}
                    </option>
                  ))}
                  {/* If no users available, show message */}
                  {!currentUser && dbUsers.length === 0 && (
                    <option value="" disabled>No users available</option>
                  )}
                </select>
                {currentUser && !teamFormData.teamOwnerId && (
                  <p className="mt-1 text-xs text-gray-500">
                    💡 Tip: You can select yourself ({currentUser.name}) as the team owner
                  </p>
                )}
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Add Members
                  </label>
                  <span className="text-xs text-gray-500">Minimum 2 members required</span>
                </div>
                <div className="border border-gray-300 rounded-lg max-h-64 overflow-y-auto">
                  {dbUsers.map((user) => (
                    <label
                      key={user._id}
                      className="flex items-center gap-3 p-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMembers.some(m => m.id === user._id)}
                        onChange={() => toggleMemberSelection({ id: user._id, name: user.name, email: user.email })}
                        className="rounded border-gray-300"
                      />
                      <div className="w-8 h-8 rounded-full bg-blue-500 text-white flex items-center justify-center text-sm font-medium">
                        {user.name?.charAt(0).toUpperCase() || 'U'}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-gray-900">{user.name}</div>
                        <div className="text-xs text-gray-500">{user.email}</div>
                      </div>
                    </label>
                  ))}
                </div>
                {selectedMembers.length > 0 && (
                  <div className="mt-3 text-sm text-gray-600">
                    Selected: {selectedMembers.length} member{selectedMembers.length !== 1 ? 's' : ''}
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-3 p-6 border-t border-gray-200 sticky bottom-0 bg-white">
              <button
                onClick={() => setShowAddTeamModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={editingTeam ? handleUpdateTeam : handleAddTeam}
                disabled={selectedMembers.length < 2}
                className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium ${selectedMembers.length < 2
                  ? 'bg-blue-400 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
              >
                {editingTeam ? 'Save Changes' : 'Create Team'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Team Modal */}
      {showEditTeamModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
              <h2 className="text-lg font-semibold text-gray-900">Edit Team</h2>
              <button
                onClick={() => setShowEditTeamModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Team Name *
                </label>
                <input
                  type="text"
                  value={teamFormData.name}
                  onChange={(e) => setTeamFormData({ ...teamFormData, name: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  placeholder="Enter team name"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Team Members
                  </label>
                  <span className="text-xs text-gray-500">Minimum 2 members required</span>
                </div>
                <div className="border border-gray-300 rounded-lg max-h-64 overflow-y-auto">
                  {availableUsers.map((user) => (
                    <label
                      key={user.id}
                      className="flex items-center gap-3 p-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-b-0"
                    >
                      <input
                        type="checkbox"
                        checked={selectedMembers.some(m => m.id === user.id)}
                        onChange={() => toggleMemberSelection(user)}
                        className="rounded border-gray-300"
                      />
                      <div className="w-8 h-8 rounded-full bg-blue-500 text-white flex items-center justify-center text-sm font-medium">
                        {user.fullName.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-gray-900">{user.fullName}</div>
                        <div className="text-xs text-gray-500">{user.email}</div>
                      </div>
                    </label>
                  ))}
                </div>
                {selectedMembers.length > 0 && (
                  <div className="mt-3 text-sm text-gray-600">
                    Selected: {selectedMembers.length} member{selectedMembers.length !== 1 ? 's' : ''}
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-3 p-6 border-t border-gray-200 sticky bottom-0 bg-white">
              <button
                onClick={() => setShowEditTeamModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleEditTeam}
                disabled={selectedMembers.length < 2}
                className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium ${selectedMembers.length < 2
                  ? 'bg-blue-400 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Team Details Modal */}
      {/* Team Details Modal */}
      {showTeamDetails && selectedTeamDetails && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
              <h2 className="text-xl font-semibold text-gray-900">{selectedTeamDetails.teamName}</h2>
              <button
                onClick={() => setShowTeamDetails(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-sm font-medium text-gray-500">Description</h3>
                  <p className="mt-1 text-sm text-gray-900">
                    {selectedTeamDetails.description || 'No description provided'}
                  </p>
                </div>


                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-gray-700">Team Members</h3>
                    <span className="text-sm text-gray-500">
                      {selectedTeamDetails.teamMembers?.length || 0} {selectedTeamDetails.teamMembers?.length === 1 ? 'member' : 'members'}
                    </span>
                  </div>

                  {selectedTeamDetails.teamMembers?.length > 0 ? (
                    <div className="mt-3 space-y-3">
                      {selectedTeamDetails.teamMembers.map((memberId, idx) => {
                        // Find the matching user from dbUsers
                        const matchedUser = dbUsers.find(u => u._id === memberId);

                        // Use the matched user's data if found
                        const displayName = matchedUser?.name || 'Unknown User';
                        const displayEmail = matchedUser?.email || '';

                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                          >
                            <div className="flex items-center space-x-3">
                              <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-sm font-medium">
                                {displayName.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <p className="text-sm font-medium text-gray-900">
                                  {displayName}
                                </p>
                                {displayEmail && (
                                  <p className="text-xs text-gray-500">{displayEmail}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="mt-3 text-center py-6 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-500">No members in this team</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end p-6 border-t border-gray-200 sticky bottom-0 bg-white">
              <button
                onClick={() => setShowTeamDetails(false)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <IndProfile
        isOpen={showProfileDetails}
        onClose={() => setShowProfileDetails(false)}
        userProfile={selectedUserProfile}
        loading={profileDetailsLoading}
      />
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
      />
    </div>
  );
}
