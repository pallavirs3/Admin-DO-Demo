import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Download, Plus, Calendar as CalendarIcon, Clock, MoreHorizontal, User, MapPin, Globe, ChevronRight, X, CheckCircle, AlertCircle, Settings2, Menu } from 'lucide-react';
const API_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/bookings';

// Toast Notification Component
function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const bgColor = type === 'success' ? 'bg-[#79C485]' : 'bg-[#db6969]';
  const Icon = type === 'success' ? CheckCircle : AlertCircle;

  return (
    <div
      className={`fixed top-4 right-4 z-50 ${bgColor} text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 min-w-80`}
      style={{
        animation: 'slideInRight 0.3s ease-out'
      }}
    >
      <style>{`
        @keyframes slideInRight {
          from {
            transform: translateX(100%);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
      `}</style>
      <Icon className="w-5 h-5 flex-shrink-0" />
      <span className="flex-1 text-sm font-medium">{message}</span>
      <button
        onClick={onClose}
        className="text-white hover:text-gray-200 flex-shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}


// Fetch Auth0 users and create a mapping
const fetchAuth0Users = async () => {
  try {
    const config = {
      domain: "bms-optimus.us.auth0.com",
      audience: "https://bms-optimus.us.auth0.com/api/v2/",
      clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
      clientSecret: "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r"
    };

    const tokenResp = await fetch(`https://${config.domain}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        audience: config.audience,
        grant_type: 'client_credentials',
        scope: 'read:users'
      })
    });

    if (!tokenResp.ok) return new Map();

    const { access_token } = await tokenResp.json();
    const allUsersResp = await fetch(`${config.audience}users`, {
      headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' }
    });

    if (!allUsersResp.ok) return new Map();

    const allUsers = await allUsersResp.json();

    // Create a map: email -> username
    const userMap = new Map();
    allUsers.forEach(user => {
      const username = user.user_metadata?.username || user.username || user.email?.split('@')[0] || 'User';
      userMap.set(user.email, username);
    });

    return userMap;
  } catch (error) {
    console.error('Error fetching Auth0 users:', error);
    return new Map();
  }
};

// Delete Confirmation Modal Component
function DeleteConfirmationModal({ isOpen, onClose, onConfirm, count }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black bg-opacity-50"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Content */}
        <div className="mb-4">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Delete {count} {count === 1 ? 'Booking' : 'Bookings'}?
          </h3>
          <p className="text-sm text-gray-600">
            Are you sure you want to permanently delete {count === 1 ? 'this booking' : 'these bookings'}?
            This action cannot be undone.
          </p>
        </div>

        {/* Actions */}
        <div className="flex gap-3 justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="px-4 py-2 text-sm font-medium text-white bg-[#db6969] rounded-md hover:bg-red-700"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// Individual Booking Row Component
function BookingRow({ booking, isSelected, onSelect, onNavigateToDetail, onRefresh, showToast }) {
  const [showActions, setShowActions] = useState(false);

  const handleEdit = (e) => {
    e?.stopPropagation();
    onNavigateToDetail(booking.id);
  };

  const handleCancel = async (e) => {
    e?.stopPropagation();

    const action = booking.is_canceled ? 'reactivate' : 'cancel';
    const confirmMessage = booking.is_canceled
      ? 'Are you sure you want to reactivate this booking?'
      : 'Are you sure you want to cancel this booking?';

    if (!confirm(confirmMessage)) return;

    try {
      if (!booking.is_canceled) {
        // Cancel booking
        const response = await fetch(`${API_BASE_URL}/updateBooking`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            booking_id: booking.id,
            is_canceled: true
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || 'Failed to cancel booking');
        }
        showToast('Booking cancelled successfully', 'success');
      } else {
        // Reactivate booking
        const response = await fetch(`${API_BASE_URL}/updateBooking`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            booking_id: booking.id,
            is_canceled: false
          }),
        });

        if (!response.ok) throw new Error('Failed to reactivate booking');
        showToast('Booking reactivated successfully', 'success');
      }

      onRefresh?.();
    } catch (error) {
      console.error('Error updating booking:', error);
      showToast(`Failed to ${action} booking: ${error.message}`, 'error');
    }
  };

  const handleDelete = async (e) => {
    e?.stopPropagation();

    if (!confirm('Are you sure you want to permanently delete this booking?\n\nThis action cannot be undone.')) {
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/deleteBooking/${booking.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) throw new Error('Failed to delete booking');

      showToast('Booking deleted successfully', 'success');
      onRefresh?.();
    } catch (error) {
      console.error('Error deleting booking:', error);
      showToast(`Failed to delete booking: ${error.message}`, 'error');
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'No date';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'Asia/Hong_Kong'
    });
  };

  const formatTime = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Hong_Kong'
    });
  };

  const calculateDuration = (start, end) => {
    if (!start || !end) return '-';
    const diff = new Date(end) - new Date(start);
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  };

  const getStatusBadgeStyle = (status) => {
    switch (status) {
      case 'Confirmed':
        return { backgroundColor: '#79C485', color: 'white' };
      case 'Tentative':
        return { backgroundColor: '#EDB02D', color: 'white' };
      case 'Cancelled':
        return { backgroundColor: '#CA6F6F', color: 'white' };
      default:
        return { backgroundColor: '#6B7280', color: 'white' };
    }
  };

  const status = booking.is_canceled ? 'Cancelled' : (booking.is_temporary ? 'Tentative' : 'Confirmed');

  // Get resource photo URL
  const resourcePhotoUrl = booking.resource?.metadata?.photo_url;

  return (
    <div
      className="flex items-center px-4 py-4 border-b hover:bg-gray-50 cursor-pointer transition-colors duration-150"
      style={{ borderColor: '#D3DAE6', minHeight: '89px' }}
      onClick={() => onNavigateToDetail(booking.id)}
      role="button"
      tabIndex={0}
    >
      <div
        className="w-8 mr-4"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          type="checkbox"
          checked={isSelected}
          onChange={(e) => {
            e.stopPropagation();
            onSelect(booking.id);
          }}
          className="w-4 h-4 rounded border-gray-300"
          style={{ accentColor: '#184AC0' }}
        />
      </div>

      <div
        className="w-20 h-16 mr-4 flex-shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full h-full bg-gray-200 rounded-md flex items-center justify-center overflow-hidden">
          {resourcePhotoUrl ? (
            <img
              src={resourcePhotoUrl}
              alt={booking.resource?.name || 'Resource'}
              className="w-full h-full object-cover"
              onError={(e) => {
                e.target.style.display = 'none';
                e.target.nextElementSibling.style.display = 'flex';
              }}
            />
          ) : null}
          <div
            className="w-12 h-12 bg-gray-300 rounded flex items-center justify-center text-gray-600 text-xs"
            style={{ display: resourcePhotoUrl ? 'none' : 'flex' }}
          >
            Room
          </div>
        </div>
      </div>

      <div className="flex-1 mr-4 min-w-0">
        <h3 className="text-sm font-semibold text-gray-900 truncate mb-1">
          {booking.resource?.name || 'Unknown'} - {booking.service?.name || 'Unknown'}
        </h3>

        <div className="flex items-center gap-1 mb-1">
          <CalendarIcon className="w-3 h-3 text-gray-400" />
          <p className="text-xs text-gray-600">
            {formatDate(booking.starts_at)}
          </p>
          <Clock className="w-3 h-3 text-gray-400 ml-2" />
          <p className="text-xs text-gray-600">
            {`${formatTime(booking.starts_at)} - ${formatTime(booking.ends_at)}`}
          </p>
        </div>

        <div className="flex items-center gap-4">
          {booking.location && (
            <div className="flex items-center gap-1">
              <MapPin className="w-3 h-3 text-gray-400" />
              <p className="text-xs text-gray-500">{booking.location.name || 'Unknown'}</p>
              <Globe className="w-3 h-3 text-gray-400 ml-1" />
              <p className="text-xs text-gray-500">{booking.location.time_zone || 'UTC'}</p>
            </div>
          )}
          <div className="flex items-center gap-1">
            <User className="w-3 h-3 text-gray-400" />
            <p className="text-xs text-gray-500">{booking.metadata?.customer_name || booking.customer_name || booking.customer || 'Unknown'}</p>
          </div>
        </div>
      </div>

      <div className="w-32 mr-4 text-sm text-gray-900">
        {booking.price > 0 ? `$${parseFloat(booking.price).toFixed(2)}` : '-'}
      </div>

      <div className="w-24 mr-4 text-sm text-gray-900">
        {calculateDuration(booking.starts_at, booking.ends_at)}
      </div>

      <div className="w-24 mr-4">
        <span
          className="inline-flex px-2 py-1 text-xs font-medium rounded-full"
          style={getStatusBadgeStyle(status)}
        >
          {status}
        </span>
      </div>

      <div
        className="w-8 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="p-1 hover:bg-gray-200 rounded"
          onClick={(e) => {
            e.stopPropagation();
            setShowActions(!showActions);
          }}
        >
          <MoreHorizontal className="w-4 h-4 text-gray-500" />
        </button>

        {showActions && (
          <>
            <div
              className="fixed inset-0 z-10"
              onClick={() => setShowActions(false)}
            />
            <div className="absolute bottom-full right-0 mb-1 bg-white border border-gray-200 rounded-md shadow-lg z-20 min-w-40">

              <button
                className="block w-full text-left px-4 py-2 text-sm text-[#db6969] hover:bg-red-50"
                onClick={handleDelete}
              >
                Delete
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function BookingList({ onAddBooking, refreshTrigger }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBookings, setSelectedBookings] = useState([]);
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(15);
  const [showBulkActions, setShowBulkActions] = useState(false);
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toast, setToast] = useState(null);
  const navigate = useNavigate();

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  const closeToast = () => {
    setToast(null);
  };

  // Helper to get DO access token
  const fetchDOToken = async () => {
    try {
      const config = {
        domain: "bms-optimus.us.auth0.com",
        audience: "https://bms-optimus.us.auth0.com/api/v2/",
        clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
        clientSecret: "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r"
      };
      const response = await fetch(`https://${config.domain}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          audience: config.audience,
          grant_type: 'client_credentials'
        })
      });
      if (!response.ok) throw new Error('Failed to fetch DO token');
      const data = await response.json();
      return data.access_token;
    } catch (error) {
      console.error('Error fetching DO token:', error);
      return null;
    }
  };

  useEffect(() => {
    const isRefresh = refreshTrigger > 0;
    fetchBookings(isRefresh);
  }, [refreshTrigger]);

  const fetchBookings = async (shouldShowToast = false) => {
    try {
      setLoading(true);
      setError(null);

      // Fetch Auth0 users first
      const userMap = await fetchAuth0Users();
      const token = await fetchDOToken();

      const response = await fetch(`${API_BASE_URL}/viewAllBookings`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
      });

      if (!response.ok) throw new Error('Failed to fetch bookings');

      const data = await response.json();

      // Show ALL bookings - no filtering
      const allBookings = (data.data || data || [])
        .map(booking => {
          // Extract email from customer_id or customer_name or metadata
          let email = booking.customer_id || booking.customer_name || booking.metadata?.customer_name;

          // If customer_name looks like an email, use it
          if (booking.customer_name && booking.customer_name.includes('@')) {
            email = booking.customer_name;
          } else if (booking.metadata?.customer_name && booking.metadata.customer_name.includes('@')) {
            email = booking.metadata.customer_name;
          }

          // Get proper username from Auth0 user map
          const properUsername = email && userMap.has(email)
            ? userMap.get(email)
            : (booking.metadata?.customer_name || booking.customer_name || booking.customer || 'Unknown');

          return {
            ...booking,
            customer_name: properUsername,
            customer: properUsername
          };
        });

      setBookings(allBookings);

      if (shouldShowToast) {
        showToast('Booking created successfully!', 'success');
      }

    } catch (err) {
      setError('Failed to fetch bookings');
      console.error('Error fetching bookings:', err);
    } finally {
      setLoading(false);
    }
  };

  const getFilteredBookings = () => {
    let filtered = bookings;

    // Apply status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(booking => {
        if (statusFilter === 'confirmed') {
          return !booking.is_canceled && !booking.is_temporary;
        } else if (statusFilter === 'tentative') {
          return booking.is_temporary && !booking.is_canceled;
        } else if (statusFilter === 'cancelled') {
          return booking.is_canceled;
        }
        return true;
      });
    }

    // Apply search filter
    if (!searchTerm) return filtered;

    const search = searchTerm.toLowerCase().trim();

    return filtered.filter(booking => {
      // Resource name
      if ((booking.resource?.name || '').toLowerCase().includes(search)) return true;

      // Service name
      if ((booking.service?.name || '').toLowerCase().includes(search)) return true;

      // Customer name (all possible fields)
      const customerName = booking.metadata?.customer_name || booking.customer_name || booking.customer || '';
      if (customerName.toLowerCase().includes(search)) return true;

      // Location name
      if ((booking.location?.name || '').toLowerCase().includes(search)) return true;

      // Location timezone
      if ((booking.location?.time_zone || '').toLowerCase().includes(search)) return true;

      // Booking ID
      if ((booking.id || '').toLowerCase().includes(search)) return true;

      // Status
      const status = booking.is_canceled ? 'cancelled' : (booking.is_temporary ? 'tentative' : 'confirmed');
      if (status.includes(search)) return true;

      // Price
      if (booking.price && booking.price.toString().includes(search)) return true;

      // Date - format and search
      if (booking.starts_at) {
        const date = new Date(booking.starts_at);
        const dateStr = date.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'Asia/Hong_Kong'
        }).toLowerCase();
        if (dateStr.includes(search)) return true;

        // Time
        const timeStr = date.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Hong_Kong'
        }).toLowerCase();
        if (timeStr.includes(search)) return true;
      }

      // Team members (if booking has team members)
      if (booking.metadata?.team_members && Array.isArray(booking.metadata.team_members)) {
        const memberNames = booking.metadata.team_members.map(m =>
          (typeof m === 'string' ? m : (m.name || m.username || '')).toLowerCase()
        ).join(' ');
        if (memberNames.includes(search)) return true;
      }

      return false;
    });
  };

  const getSortedBookings = (bookingsToSort) => {
    return [...bookingsToSort].sort((a, b) => {
      let aValue, bValue;

      switch (sortBy) {
        case 'resource':
          aValue = (a.resource?.name || '').toLowerCase();
          bValue = (b.resource?.name || '').toLowerCase();
          break;
        case 'duration':
          aValue = a.ends_at && a.starts_at ? new Date(a.ends_at) - new Date(a.starts_at) : 0;
          bValue = b.ends_at && b.starts_at ? new Date(b.ends_at) - new Date(b.starts_at) : 0;
          break;
        case 'status':
          aValue = (a.is_canceled ? 'Cancelled' : (a.is_temporary ? 'Tentative' : 'Confirmed')).toLowerCase();
          bValue = (b.is_canceled ? 'Cancelled' : (b.is_temporary ? 'Tentative' : 'Confirmed')).toLowerCase();
          break;
        case 'date':
        default:
          aValue = a.created_at ? new Date(a.created_at) : (a.starts_at ? new Date(a.starts_at) : new Date(0));
          bValue = b.created_at ? new Date(b.created_at) : (b.starts_at ? new Date(b.starts_at) : new Date(0));
          break;
      }

      return sortOrder === 'asc' ? (aValue > bValue ? 1 : -1) : (aValue < bValue ? 1 : -1);
    });
  };

  const filteredBookings = getFilteredBookings();
  const sortedBookings = getSortedBookings(filteredBookings);
  const totalPages = Math.ceil(sortedBookings.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedBookings = sortedBookings.slice(startIndex, startIndex + pageSize);

  const handleBulkDelete = async () => {
    setIsDeleting(true);
    try {
      const deletePromises = selectedBookings.map(bookingId =>
        fetch(`${API_BASE_URL}/deleteBooking/${bookingId}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const results = await Promise.allSettled(deletePromises);

      const successCount = results.filter(r => r.status === 'fulfilled').length;
      const failCount = results.filter(r => r.status === 'rejected').length;

      if (failCount > 0) {
        showToast(`Deleted ${successCount} bookings. Failed to delete ${failCount} bookings.`, 'error');
      } else {
        showToast(`Successfully deleted ${successCount} ${successCount === 1 ? 'booking' : 'bookings'}`, 'success');
      }

      setSelectedBookings([]);
      await fetchBookings();
    } catch (error) {
      console.error('Error deleting bookings:', error);
      showToast('Failed to delete bookings', 'error');
    } finally {
      setIsDeleting(false);
      setShowBulkActions(false);
    }
  };

  if (loading) return <div className="flex justify-center py-12"><div className="text-gray-500">Loading...</div></div>;
  if (error) return <div className="flex justify-center py-12"><div className="text-[#db6969]">{error}</div></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 flex-1">
          <label className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedBookings.length === paginatedBookings.length && paginatedBookings.length > 0}
              onChange={(e) => {
                if (e.target.checked) {
                  setSelectedBookings(paginatedBookings.map(b => b.id));
                } else {
                  setSelectedBookings([]);
                }
              }}
              className="w-4 h-4 text-blue-600"
            />
            <span className="text-sm">Select all</span>
          </label>

          <div className="relative">
            <button
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50"
              onClick={() => setShowSortDropdown(!showSortDropdown)}
            >
              Sort: {sortBy.charAt(0).toUpperCase() + sortBy.slice(1)} {sortOrder === 'asc' ? '↑' : '↓'}
              <ChevronRight className={`w-4 h-4 transform ${showSortDropdown ? 'rotate-90' : ''}`} />
            </button>
            {showSortDropdown && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setShowSortDropdown(false)}
                />
                <div className="absolute top-full left-0 mt-1 bg-white border rounded-md shadow-lg z-20 min-w-48">
                  {['date', 'resource', 'duration', 'status'].map((sort) => (
                    <button
                      key={sort}
                      className="block w-full text-left px-4 py-2 text-sm hover:bg-gray-50"
                      onClick={() => {
                        if (sortBy === sort) {
                          setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                        } else {
                          setSortBy(sort);
                          setSortOrder('desc');
                        }
                        setShowSortDropdown(false);
                      }}
                    >
                      {sort.charAt(0).toUpperCase() + sort.slice(1)}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="relative">
            <button
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50"
              onClick={() => setShowStatusDropdown(!showStatusDropdown)}
            >
              <Settings2 className="w-4 h-4" />
              Status: {statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1)}
              <ChevronRight className={`w-4 h-4 transform ${showStatusDropdown ? 'rotate-90' : ''}`} />
            </button>
            {showStatusDropdown && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setShowStatusDropdown(false)}
                />
                <div className="absolute top-full left-0 mt-1 bg-white border rounded-md shadow-lg z-20 min-w-48">
                  {['all', 'confirmed', 'tentative', 'cancelled'].map((status) => (
                    <button
                      key={status}
                      className={`block w-full text-left px-4 py-2 text-sm hover:bg-gray-50 ${statusFilter === status ? 'bg-blue-50 text-blue-600' : ''}`}
                      onClick={() => {
                        setStatusFilter(status);
                        setShowStatusDropdown(false);
                      }}
                    >
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search by resource, user, price..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 border border-gray-300 rounded-md text-sm xl:w-[300px] 2xl:w-[380px]"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setShowBulkActions(!showBulkActions)}
              disabled={selectedBookings.length === 0}
              className={`flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 ${selectedBookings.length === 0 ? 'opacity-50 cursor-not-allowed' : ''
                }`}
            >
              <Menu className="w-4 h-4" />
              <span className='text-[15px]'>Bulk actions</span>
              {selectedBookings.length > 0 && (
                <span className="ml-1 px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full">
                  {selectedBookings.length}
                </span>
              )}
            </button>

            {showBulkActions && selectedBookings.length > 0 && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setShowBulkActions(false)}
                />
                <div className="absolute top-full right-0 mt-1 bg-white border border-gray-200 rounded-md shadow-lg z-20 min-w-56">
                  <button
                    className="block w-full text-left px-4 py-2 text-sm text-[#db6969] hover:bg-red-50"
                    onClick={() => {
                      setShowBulkActions(false);
                      setShowDeleteModal(true);
                    }}
                  >
                    Delete selected ({selectedBookings.length})
                  </button>
                </div>
              </>
            )}
          </div>

          <button className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-md hover:bg-gray-50">
            <Download className="w-4 h-4" />
            Export
          </button>

          <button
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-md hover:bg-blue-700"
            style={{ backgroundColor: '#184AC0' }}
            onClick={onAddBooking}
          >
            <Plus className="w-4 h-4" />
            Add booking
          </button>
        </div>
      </div>

      <div className="bg-white border rounded-lg overflow-hidden">
        <div className="border-b">
          <div className="flex items-center px-4 py-3 text-sm font-medium text-gray-600">
            <div
              className="w-8 mr-4"
              onClick={(e) => e.stopPropagation()}
            >

            </div>
            <div className="w-16 mr-4"></div>
            <div className="flex-1 mr-4">Resource</div>
            <div className="w-32 mr-4">Price</div>
            <div className="w-24 mr-4">Duration</div>
            <div className="w-24 mr-4">Status</div>
            <div className="w-8"></div>
          </div>
        </div>

        <div>
          {paginatedBookings.length === 0 ? (
            <div className="text-center py-12 text-gray-500">No bookings found</div>
          ) : (
            paginatedBookings.map((booking) => (
              <BookingRow
                key={booking.id}
                booking={booking}
                isSelected={selectedBookings.includes(booking.id)}
                onSelect={(id) => setSelectedBookings(prev =>
                  prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
                )}
                onNavigateToDetail={(id) => navigate(`/bookings/${id}`)}
                onRefresh={fetchBookings}
                showToast={showToast}
              />
            ))
          )}
        </div>
      </div>

      <div className="flex items-center pb-6 justify-between">
        <div className="text-sm text-gray-700">
          Showing {startIndex + 1} to {Math.min(startIndex + pageSize, sortedBookings.length)} of {sortedBookings.length}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1 text-sm border rounded-md disabled:opacity-50"
          >
            Previous
          </button>
          {[...Array(Math.min(5, totalPages))].map((_, i) => {
            const pageNum = Math.max(1, Math.min(totalPages - 4, currentPage - 2)) + i;
            return (
              <button
                key={pageNum}
                onClick={() => setCurrentPage(pageNum)}
                className={`px-3 py-1 text-sm border rounded-md ${currentPage === pageNum ? 'bg-blue-600 text-white' : 'hover:bg-gray-50'
                  }`}
              >
                {pageNum}
              </button>
            );
          })}
          <button
            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1 text-sm border rounded-md disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleBulkDelete}
        count={selectedBookings.length}
      />

      {/* Loading overlay during delete */}
      {isDeleting && (
        <div className="fixed inset-0 bg-black bg-opacity-30 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              <span className="text-gray-700">Deleting bookings...</span>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={closeToast}
        />
      )}
    </div>
  );
}