import { useState, useEffect, useRef } from 'react';
import { X, Calendar, Clock, MapPin, Building, User, AlertCircle, Pencil, Check } from 'lucide-react';

const API_BASE_URL = 'https://njs-01.optimuslab.space/booking_system';
const DO_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673';

const config = {
  domain: "bms-optimus.us.auth0.com",
  clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
  clientSecret: "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r",
  audience: "https://bms-optimus.us.auth0.com/api/v2/",
  webClientId: "Q6sGKEIJKyFMoTzm6mzq9eM9KNVdjCOy",
  adminRoleId: "rol_w5FheridDpGctfQC",
  userRoleId: "rol_FdjheKGmIFxzp6hR"
};


// Parse ISO duration to minutes
function parseDuration(duration) {
  if (!duration) return 60;
  const match = duration.match(/PT(\d+H)?(\d+M)?/);
  if (!match) return 60;
  const hours = match[1] ? parseInt(match[1]) : 0;
  const minutes = match[2] ? parseInt(match[2]) : 0;
  return hours * 60 + minutes;
}

// Get current Hong Kong time
function getHongKongTime() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Hong_Kong' }));
}

// Check if a time is in the past relative to HK time
function isTimePast(dateString, timeString) {
  const selectedDate = new Date(dateString);
  const hkNow = getHongKongTime();

  // If selected date is before today, it's in the past
  const selectedDateOnly = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
  const todayOnly = new Date(hkNow.getFullYear(), hkNow.getMonth(), hkNow.getDate());

  if (selectedDateOnly < todayOnly) return true;
  if (selectedDateOnly > todayOnly) return false;

  // Same day - check time
  const [hours, minutes] = timeString.split(':').map(Number);
  const timeInMinutes = hours * 60 + minutes;
  const nowInMinutes = hkNow.getHours() * 60 + hkNow.getMinutes();

  return timeInMinutes <= nowInMinutes;
}

// Format duration display
function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

// Parse backend error and generate user-friendly message
function parseBookingError(errorData, serviceDetails, formData) {
  // Extract error message from various possible response formats
  const errorMessage = errorData?.error || errorData?.message || errorData?.details || '';
  const errorLower = errorMessage.toLowerCase();

  // Check for validation errors (422) with detailed field errors
  if (errorData?.errors && typeof errorData.errors === 'object') {
    // Format field-level validation errors
    const fieldErrors = Object.entries(errorData.errors)
      .map(([field, messages]) => {
        const msgArray = Array.isArray(messages) ? messages : [messages];
        return `${field}: ${msgArray.join(', ')}`;
      })
      .join('; ');

    if (fieldErrors) {
      return `Validation error: ${fieldErrors}`;
    }
  }

  // Duration constraint violations
  if (errorLower.includes('duration') || errorLower.includes('min') || errorLower.includes('max')) {
    if (serviceDetails) {
      const minDur = serviceDetails.min_duration ? parseDuration(serviceDetails.min_duration) : null;
      const maxDur = serviceDetails.max_duration ? parseDuration(serviceDetails.max_duration) : null;

      if (minDur && maxDur) {
        return `Booking duration must be between ${formatDuration(minDur)} and ${formatDuration(maxDur)}. Please adjust your start and end times.`;
      } else if (minDur) {
        return `Booking duration must be at least ${formatDuration(minDur)}. Please extend your booking time.`;
      } else if (maxDur) {
        return `Booking duration cannot exceed ${formatDuration(maxDur)}. Please shorten your booking time.`;
      }
    }
    return 'The selected booking duration is not allowed for this resource. Please check the minimum and maximum duration limits.';
  }

  // Schedule / availability issues
  if (errorLower.includes('schedule') || errorLower.includes('available') || errorLower.includes('time slot') || errorLower.includes('not available')) {
    return 'This resource is not available at the selected time. Please check the resource schedule and choose a different time slot.';
  }

  // Booking conflicts
  if (errorLower.includes('conflict') || errorLower.includes('already booked') || errorLower.includes('overlap')) {
    return 'This time slot conflicts with an existing booking. Please select a different time or check the calendar for availability.';
  }

  // Resource not found or invalid
  if (errorLower.includes('resource') && (errorLower.includes('not found') || errorLower.includes('invalid'))) {
    return 'The selected resource is not available. Please refresh the page and try again.';
  }

  // Generic fallback - return the original error message if it exists
  return errorMessage || 'Failed to create booking. Please check your selections and try again.';
}

// Time Picker Component with Availability
function TimePickerInline({ value, onChange, onClose, availableSlots = [], scheduleBlocks = [], selectedDate, startTime, minDuration = 15, maxDuration = 480, interval = 15 }) {
  // Get the weekday for the selected date
  const getWeekdayForDate = () => {
    if (!selectedDate) return null;
    const date = new Date(selectedDate);
    return date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  };

  const weekday = getWeekdayForDate();

  // Get schedule blocks for the selected weekday
  const getDayScheduleBlocks = () => {
    if (!weekday || !scheduleBlocks || scheduleBlocks.length === 0) return [];
    return scheduleBlocks.filter(block => block.weekday === weekday);
  };

  const dayBlocks = getDayScheduleBlocks();

  // Generate all possible time slots based on schedule blocks
  const generateTimeSlotsFromSchedule = () => {
    if (dayBlocks.length === 0) return [];

    const slots = [];
    dayBlocks.forEach(block => {
      const [startHour, startMin] = block.start_time.split(':').map(Number);
      const [endHour, endMin] = block.end_time.split(':').map(Number);
      const blockStart = startHour * 60 + startMin;
      const blockEnd = endHour * 60 + endMin;

      for (let time = blockStart; time < blockEnd; time += interval) {
        const hour = Math.floor(time / 60);
        const minute = time % 60;
        const timeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;

        // Check if this time is in the past
        const isPast = isTimePast(selectedDate, timeStr);

        // If startTime is provided (for end time picker), filter out times <= startTime
        const isBeforeStartTime = startTime && timeStr <= startTime;

        // Check if this slot is booked
        const slot = availableSlots.find(s => s.time === timeStr);
        const isAvailable = slot ? slot.available : true;

        slots.push({
          time: timeStr,
          available: isAvailable && !isPast && !isBeforeStartTime,
          isPast: isPast || isBeforeStartTime,
          isBooked: slot ? !slot.available : false
        });
      }
    });

    return slots;
  };

  const timeSlots = generateTimeSlotsFromSchedule();

  // Debug: Log available slots and time slots
  useEffect(() => {
    console.log('TimePickerInline - availableSlots:', availableSlots);
    console.log('TimePickerInline - timeSlots:', timeSlots);
  }, [availableSlots, timeSlots]);

  // Simplified approach from BookResource.js - works smoothly without glitching
  const availableHours24 = Array.from(new Set(timeSlots.map(s => parseInt(s.time.split(':')[0])))).sort((a, b) => a - b);

  // Convert 24h to 12h format with periods
  const hoursAM = availableHours24.filter(h => h < 12).map(h => h === 0 ? 12 : h).sort((a, b) => (a === 12 ? -1 : a) - (b === 12 ? -1 : b));
  const hoursPM = availableHours24.filter(h => h >= 12).map(h => h % 12 === 0 ? 12 : h % 12).sort((a, b) => (a === 12 ? -1 : a) - (b === 12 ? -1 : b));
  const availablePeriods = [hoursAM.length ? 'AM' : null, hoursPM.length ? 'PM' : null].filter(Boolean);

  const [hour, setHour] = useState(() => {
    const [h] = value.split(':').map(Number);
    return h % 12 === 0 ? 12 : h % 12;
  });
  const [minute, setMinute] = useState(() => {
    const [, m] = value.split(':').map(Number);
    return Math.round(m / interval) * interval;
  });
  const [period, setPeriod] = useState(() => {
    const [h] = value.split(':').map(Number);
    return h >= 12 ? 'PM' : 'AM';
  });

  const hourRef = useRef(null);
  const minuteRef = useRef(null);
  const periodRef = useRef(null);

  // Update internal state when value prop changes
  useEffect(() => {
    const [h] = value.split(':').map(Number);
    const [, m] = value.split(':').map(Number);

    setHour(h % 12 === 0 ? 12 : h % 12);
    setMinute(Math.round(m / interval) * interval);
    setPeriod(h >= 12 ? 'PM' : 'AM');
  }, [value, interval]);

  // Get hours for current period
  const hoursForPeriod = period === 'AM' ? hoursAM : hoursPM;

  // Convert 12h hour + period to 24h hour
  const convertTo24Hour = (h12, p) => {
    let h24 = h12;
    if (p === 'PM' && h12 !== 12) h24 = h12 + 12;
    if (p === 'AM' && h12 === 12) h24 = 0;
    return h24;
  };

  // Build minutes by hour mapping (from BookResource.js approach)
  const minutesByHour = availableHours24.reduce((acc, h24) => {
    acc[h24] = Array.from(new Set(timeSlots.filter(s => parseInt(s.time.split(':')[0]) === h24).map(s => parseInt(s.time.split(':')[1])))).sort((a, b) => a - b);
    return acc;
  }, {});

  const minutesForHour = (minutesByHour[convertTo24Hour(hour, period)] || []);

  // Check if a specific time is available, past, or booked
  const getTimeStatus = (h, m, p) => {
    const h24 = convertTo24Hour(h, p);
    const timeStr = `${h24.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    const slot = timeSlots.find(s => s.time === timeStr);

    return {
      available: slot ? slot.available : false,
      isPast: slot ? slot.isPast : false,
      isBooked: slot ? slot.isBooked : false
    };
  };

  // Update minutes when hour or period changes (simplified from BookResource.js)
  useEffect(() => {
    const h24 = convertTo24Hour(hour, period);
    const mins = minutesByHour[h24] || [];
    if (mins.length && !mins.includes(minute)) setMinute(mins[0]);
  }, [hour, period, minutesByHour]);




  // Track if this is initial load for end time picker
  const hasAutoSelectedRef = useRef(false);

  // AUTO-SELECT FIRST AVAILABLE TIME FOR END TIME PICKER (only once on initial load)
  useEffect(() => {
    // Only run for end time picker (when startTime is provided)
    if (!startTime || hasAutoSelectedRef.current) return;

    // Check if current selected time is valid
    const h24 = convertTo24Hour(hour, period);
    const currentTimeStr = `${h24.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    const currentSlot = timeSlots.find(s => s.time === currentTimeStr);

    // If current time is before start time or unavailable, find first available time
    if (currentTimeStr <= startTime || !currentSlot || !currentSlot.available) {
      // Find first available time after startTime
      const firstAvailableAfterStart = timeSlots.find(slot => {
        return slot.time > startTime && slot.available;
      });

      if (firstAvailableAfterStart) {
        const [newH, newM] = firstAvailableAfterStart.time.split(':').map(Number);
        const newH12 = newH % 12 === 0 ? 12 : newH % 12;
        const newPeriod = newH >= 12 ? 'PM' : 'AM';

        setHour(newH12);
        setMinute(newM);
        setPeriod(newPeriod);
        hasAutoSelectedRef.current = true; // Mark as auto-selected
      }
    }
  }, [startTime, timeSlots]); // Run when startTime or timeSlots change

  useEffect(() => {
    const scrollToCenter = (ref, items, selectedValue) => {
      if (!ref.current) return;
      const index = items.indexOf(selectedValue);
      if (index === -1) return;
      const itemHeight = 44;
      const containerHeight = 176;
      const centerOffset = (containerHeight - itemHeight) / 2;
      ref.current.scrollTop = index * itemHeight - centerOffset;
    };

    setTimeout(() => {
      scrollToCenter(hourRef, hoursForPeriod, hour);
      scrollToCenter(minuteRef, minutesForHour, minute);
      scrollToCenter(periodRef, availablePeriods, period);
    }, 0);
  }, [period, hour, minute, hoursForPeriod, minutesForHour, availablePeriods]);

  const handleScroll = (ref, items, setter) => {
    if (!ref.current) return;
    const itemHeight = 44;
    const containerHeight = 176;
    const centerOffset = (containerHeight - itemHeight) / 2;
    const scrollTop = ref.current.scrollTop;
    const index = Math.round((scrollTop + centerOffset) / itemHeight);
    const clamped = Math.max(0, Math.min(index, items.length - 1));
    setter(items[clamped]);
  };

  const handleItemClick = (items, value, setter, ref) => {
    // If changing period, validate and adjust hour if needed
    if (setter === setPeriod && value !== period) {
      const newPeriod = value;
      const newHoursForPeriod = newPeriod === 'AM' ? hoursAM : hoursPM;

      // If current hour doesn't exist in new period, switch to first available hour
      if (!newHoursForPeriod.includes(hour)) {
        setHour(newHoursForPeriod[0]);
      }
    }

    setter(value);
    if (ref.current) {
      const index = items.indexOf(value);
      const itemHeight = 44;
      const containerHeight = 176;
      const centerOffset = (containerHeight - itemHeight) / 2;
      ref.current.scrollTop = index * itemHeight - centerOffset;
    }
  };

  const handleConfirm = () => {
    const status = getTimeStatus(hour, minute, period);

    if (status.isPast) {
      alert('Cannot book a time in the past.');
      return;
    }

    if (status.isBooked) {
      alert('This time slot is already booked. Please select another time.');
      return;
    }

    if (!status.available) {
      alert('This time slot is not available. Please select another time.');
      return;
    }

    const h24 = convertTo24Hour(hour, period);
    const timeStr = `${h24.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    onChange(timeStr);
    onClose();
  };

  // Show message if no available slots
  if (timeSlots.length === 0 || availableHours24.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-6 mt-2">
        <div className="text-center py-8">
          <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p className="text-sm text-gray-600">No available time slots for this date</p>
          <p className="text-xs text-gray-500 mt-1">
            {weekday ? `This resource is not available on ${weekday}s` : 'Please select a different date'}
          </p>
        </div>
        <div className="flex gap-2 pt-4 border-t border-gray-200 mt-4">
          <button type="button" onClick={onClose} className="flex-1 px-3 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50">
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-6 mt-2">
      <div className="flex justify-center gap-16 mb-4">
        <div className="w-16 text-center">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">AM/PM</p>
        </div>
        <div className="w-16 text-center">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Hour</p>
        </div>
        <div className="w-16 text-center">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Minute</p>
        </div>
      </div>

      <div className="flex justify-center gap-16 mb-6">
        <div className="w-16 h-44 overflow-y-scroll"
          ref={periodRef}
          onScroll={() => handleScroll(periodRef, availablePeriods, setPeriod)}
          style={{ scrollBehavior: 'smooth', scrollbarWidth: 'none' }}
        >
          {availablePeriods.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => handleItemClick(availablePeriods, p, setPeriod, periodRef)}
              className={`w-full h-11 flex items-center justify-center text-base font-semibold rounded transition-all ${period === p ? 'bg-blue-100 text-blue-600' : 'text-gray-400 hover:text-gray-500'
                }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="w-16 h-44 overflow-y-scroll"
          ref={hourRef}
          onScroll={() => handleScroll(hourRef, hoursForPeriod, setHour)}
          style={{ scrollBehavior: 'smooth', scrollbarWidth: 'none' }}
        >
          {hoursForPeriod.length === 0 ? (
            <div className="text-center py-4 text-xs text-gray-400">No hours</div>
          ) : (
            hoursForPeriod.map((h) => {
              const h24 = convertTo24Hour(h, period);
              const hasAvailable = (minutesByHour[h24] || []).some(m => { const s = getTimeStatus(h, m, period); return s.available && !s.isPast && !s.isBooked; });
              return (
                <button key={h} type="button" disabled={!hasAvailable} onClick={() => setHour(h)} className={`w-full h-11 flex items-center justify-center text-base font-semibold rounded transition-all ${hour === h ? 'bg-blue-100 text-blue-600' : !hasAvailable ? 'text-gray-300 cursor-not-allowed' : 'text-gray-400 hover:text-gray-500'}`}>
                  {h.toString().padStart(2, '0')}
                </button>
              );
            })
          )}
        </div>

        <div className="w-16 h-44 overflow-y-scroll"
          ref={minuteRef}
          onScroll={() => handleScroll(minuteRef, minutesForHour, setMinute)}
          style={{ scrollBehavior: 'smooth', scrollbarWidth: 'none' }}
        >
          {minutesForHour.length === 0 ? (
            <div className="text-center py-4 text-xs text-gray-400">No minutes</div>
          ) : (
            minutesForHour.map((m) => {
              const status = getTimeStatus(hour, m, period);

              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleItemClick(minutesForHour, m, setMinute, minuteRef)}
                  disabled={status.isPast || status.isBooked}
                  className={`w-full h-11 flex items-center justify-center text-base font-semibold rounded transition-all relative ${minute === m ? 'bg-blue-100 text-blue-600' :
                    status.isPast ? 'text-gray-300 cursor-not-allowed' :
                      status.isBooked ? 'text-gray-300 cursor-not-allowed' :
                        'text-gray-400 hover:text-gray-500'
                    }`}
                >
                  <span className={status.isBooked ? 'line-through' : ''}>
                    {m.toString().padStart(2, '0')}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="flex items-center gap-4 mb-4 text-xs text-gray-500">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-blue-100 rounded"></div>
          <span>Selected</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-white border border-gray-300 rounded"></div>
          <span>Available</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-gray-100 border border-gray-300 rounded"></div>
          <span>Past</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 bg-red-50 border border-red-200 rounded"></div>
          <span className="line-through">Booked</span>
        </div>
      </div>

      <div className="flex gap-2 pt-4 border-t border-gray-200">
        <button type="button" onClick={onClose} className="flex-1 px-3 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50">
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={(() => {
            const status = getTimeStatus(hour, minute, period);
            return status.isPast || status.isBooked || !status.available;
          })()}
          className="flex-1 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Confirm
        </button>
      </div>
    </div>
  );
}

export default function AddBookingForm({ onClose, onBookingCreated }) {
  const [formData, setFormData] = useState({
    location_id: '05e140cc-75a3-4ecf-af3d-f6a07134b139', // CUHK InnoPort (default, locked)
    resource_id: '',
    service_id: '',
    starts_at: '',
    ends_at: '',
    date: new Date().toISOString().split('T')[0],
    start_time: '09:00',
    end_time: '10:00',
    customer_id: '',
    customer_name: '',
    price: '0.000',
    notes: ''
  });

  const [loggedInUser, setLoggedInUser] = useState(null);

  // ADD THIS - Fetch logged-in user from Auth0
  useEffect(() => {
    const fetchLoggedInUser = async () => {
      try {
        // Get stored user info
        const storedUser = JSON.parse(sessionStorage.getItem("user"));

        if (!storedUser || !storedUser.email) {
          console.error("No user found in session");
          return;
        }

        // Get management API token
        const tokenResp = await fetch(`https://${config.domain}/oauth/token`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            client_id: config.clientId,
            client_secret: config.clientSecret,
            audience: config.audience,
            grant_type: "client_credentials",
            scope: "read:users read:users_app_metadata",
          }),
        });

        if (!tokenResp.ok) {
          console.error("Failed to get management token");
          setLoggedInUser(storedUser); // Use stored data as fallback
          return;
        }

        const { access_token } = await tokenResp.json();

        // Fetch all users and find current user
        const response = await fetch(`${config.audience}users`, {
          headers: {
            Authorization: `Bearer ${access_token}`,
            'Content-Type': 'application/json'
          },
        });

        if (response.ok) {
          const allUsers = await response.json();
          const auth0User = allUsers.find((u) => u.email === storedUser.email);

          if (auth0User) {
            const userData = {
              username: auth0User.user_metadata?.username ||
                auth0User.username ||
                auth0User.email.split("@")[0],
              email: auth0User.email,
            };

            setLoggedInUser(userData);
            console.log("Logged-in user for booking:", userData);
          } else {
            setLoggedInUser(storedUser);
          }
        } else {
          console.error("Failed to fetch users");
          setLoggedInUser(storedUser);
        }
      } catch (error) {
        console.error("Error fetching logged-in user:", error);
        // Use stored data as fallback
        const storedUser = JSON.parse(sessionStorage.getItem("user"));
        if (storedUser) {
          setLoggedInUser(storedUser);
        }
      }
    };

    fetchLoggedInUser();
  }, []);

  const [locations, setLocations] = useState([]);
  const [resources, setResources] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [serviceDetails, setServiceDetails] = useState(null);
  const [scheduleBlocks, setScheduleBlocks] = useState([]);
  const [validDates, setValidDates] = useState([]);
  const [resourceDetails, setResourceDetails] = useState(null);

  const [bookingType, setBookingType] = useState('individual');
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [loadingTeams, setLoadingTeams] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState('');
  const [activeTimePicker, setActiveTimePicker] = useState(null);
  const [editingPrice, setEditingPrice] = useState(false);
  const [editedPrice, setEditedPrice] = useState('');

  const errorRef = useRef(null);

  // Helper to get DO access token
  const fetchDOToken = async () => {
    try {
      const response = await fetch(`https://bms-optimus.us.auth0.com/oauth/token`, {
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
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [error]);

  // Load initial data
  useEffect(() => {
    const loadFormData = async () => {
      try {
        setLoadingData(true);
        setError('');

        // Use static location ID as requested
        const staticLocationId = '05e140cc-75a3-4ecf-af3d-f6a07134b139';
        setLocations([{ id: staticLocationId, name: 'CUHK InnoPort', time_zone: 'Asia/Hong_Kong' }]);
        handleChange('location_id', staticLocationId);

        // Fetch resources (migrated)
        try {
          const resToken = await fetchDOToken();
          const resourcesRes = await fetch(`${DO_BASE_URL}/resource/viewAllResource`, {
            headers: {
              'Content-Type': 'application/json',
              ...(resToken ? { 'Authorization': `Bearer ${resToken}` } : {})
            }
          });

          if (!resourcesRes.ok) {
            throw new Error(`Failed to fetch resources: ${resourcesRes.status}`);
          }

          const resourcesData = await resourcesRes.json();
          const resourcesList = Array.isArray(resourcesData)
            ? resourcesData
            : (resourcesData.data || []);

          setResources(resourcesList);
        } catch (resErr) {
          console.error('Error fetching resources:', resErr);
          throw new Error(`Could not load resources: ${resErr.message}`);
        }

        // Load customers
        try {
          await loadCustomers();
        } catch (custErr) {
          console.error('Error loading customers:', custErr);
        }

        try {
          await loadTeams();
        } catch (teamErr) {
          console.error('Error loading teams:', teamErr);
        }

      } catch (err) {
        const errorMessage = err.message || 'Failed to load form data. Please try again.';
        setError(errorMessage);
        console.error('Error loading form data:', err);
      } finally {
        setLoadingData(false);
      }
    };

    loadFormData();
  }, []);

  // Load customers from Auth0
  const loadCustomers = async () => {
    try {
      const config = {
        domain: "bms-optimus.us.auth0.com",
        audience: "https://bms-optimus.us.auth0.com/api/v2/",
        clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
        clientSecret: "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r",
        userRoleId: "rol_FdjheKGmIFxzp6hR"
      };

      const tokenResp = await fetch(`https://${config.domain}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          audience: config.audience,
          grant_type: 'client_credentials',
          scope: 'read:users read:roles'
        })
      });

      if (!tokenResp.ok) return;

      const { access_token } = await tokenResp.json();

      // Fetch ALL users instead of just role users
      const allUsersResp = await fetch(`${config.audience}users`, {
        headers: {
          Authorization: `Bearer ${access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!allUsersResp.ok) return;

      const allUsers = await allUsersResp.json();

      // Map all users with proper username extraction
      const customersData = allUsers.map(user => ({
        id: user.user_id,
        name: user.user_metadata?.username || user.username || user.email?.split('@')[0] || 'User',
        email: user.email,
      }));

      setCustomers(customersData);
    } catch (error) {
      console.error('Error loading customers:', error);
    }
  };

  // Fetch teams from the API
  const loadTeams = async () => {
    try {
      setLoadingTeams(true);
      const token = await fetch(`https://${config.domain}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          audience: config.audience,
          grant_type: 'client_credentials',
          scope: 'read:users read:roles'
        })
      }).then(res => res.json()).then(data => data.access_token);

      const response = await fetch('https://njs-01.optimuslab.space/booking_features/teams', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const teamsData = await response.json();
        setTeams(teamsData);
      }
    } catch (error) {
      console.error('Error loading teams:', error);
    } finally {
      setLoadingTeams(false);
    }
  };

  // Fetch resource details, service ID, and schedule when resource changes
  useEffect(() => {
    const loadResourceData = async () => {
      if (!formData.resource_id) {
        setFormData(prev => ({ ...prev, service_id: '', price: '0.000' }));
        setServiceDetails(null);
        setScheduleBlocks([]);
        setValidDates([]);
        setResourceDetails(null);
        return;
      }

      try {
        const selectedResource = resources.find(r => r.id === formData.resource_id);
        if (!selectedResource) return;

        // Fetch resource details to get price (from DO server)
        const token = await fetchDOToken();
        const resourceRes = await fetch(
          `${DO_BASE_URL}/resource/viewResource`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify({ resource_name: selectedResource.name })
          }
        );

        if (resourceRes.ok) {
          const resourceData = await resourceRes.json();
          const resource = Array.isArray(resourceData) ? resourceData[0] : (resourceData.data ? resourceData.data[0] : resourceData);

          if (resource) {
            setResourceDetails(resource);

            // Extract price from rates
            const rates = resource.metadata?.rates || [];
            if (rates.length > 0 && rates[0].price !== undefined) {
              const price = parseFloat(rates[0].price).toFixed(3);
              setFormData(prev => ({ ...prev, price }));
              console.log('Set price from resource:', price);
            }
          }
        }

        // Get service ID for this resource
        const serviceIdRes = await fetch(`${DO_BASE_URL}/service/getServiceIdByResourceId/${selectedResource.id}`, {
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          }
        });

        if (!serviceIdRes.ok) {
          console.error('Failed to get service ID:', serviceIdRes.status);
          throw new Error('Failed to get service ID');
        }

        const serviceIdData = await serviceIdRes.json();
        const serviceId = serviceIdData.serviceId || serviceIdData;
        setFormData(prev => ({ ...prev, service_id: serviceId }));

        // Get service details
        const serviceRes = await fetch(`${DO_BASE_URL}/service/viewServiceByServiceId/${serviceId}`, {
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          }
        });

        if (serviceRes.ok) {
          const serviceData = await serviceRes.json();
          const service = Array.isArray(serviceData) ? serviceData[0] : serviceData;
          setServiceDetails(service);

          // Auto-adjust end time based on service duration
          if (service.duration) {
            const durationMinutes = parseDuration(service.duration);
            const endTime = addMinutesToTime(formData.start_time, durationMinutes);
            setFormData(prev => ({ ...prev, end_time: endTime }));
          }
        }

        // Get resource schedule blocks (from DO server)
        const weekday = new Date(formData.date).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

        const scheduleRes = await fetch(
          `${DO_BASE_URL}/resource/getResourceScheduleInfo/${encodeURIComponent(selectedResource.name)}/${weekday}`,
          {
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            }
          }
        );

        if (scheduleRes.ok) {
          const scheduleResponse = await scheduleRes.json();
          const scheduleData = scheduleResponse.data || scheduleResponse;
          const blocks = scheduleData.schedule_blocks || [];

          setScheduleBlocks(blocks);
          console.log('Schedule blocks:', blocks);

          // Calculate valid dates based on schedule blocks
          calculateValidDates(blocks, scheduleData.recurring_schedule);
        }

      } catch (error) {
        console.error('Error loading resource data:', error);
      }
    };

    loadResourceData();
  }, [formData.resource_id, resources, formData.date]);

  // Calculate valid dates based on schedule blocks
  const calculateValidDates = (blocks, recurringSchedule) => {
    if (!blocks || blocks.length === 0) {
      setValidDates([]);
      return;
    }

    const startDate = recurringSchedule?.start_date
      ? new Date(recurringSchedule.start_date)
      : new Date();
    const endDate = recurringSchedule?.end_date
      ? new Date(recurringSchedule.end_date)
      : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

    const validDays = new Set(blocks.map(block => block.weekday.toLowerCase()));
    const dates = [];

    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      const dayName = d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
      if (validDays.has(dayName)) {
        dates.push(new Date(d).toISOString().split('T')[0]);
      }
    }

    setValidDates(dates);
  };

  // Load available time slots when resource or date changes
  useEffect(() => {
    const loadAvailableSlots = async () => {
      if (!formData.resource_id || !formData.date || !formData.service_id) {
        setAvailableSlots([]);
        return;
      }

      try {
        setLoadingSlots(true);

        // Get all bookings for this resource on this date
        const bookingsRes = await fetch(
          `${DO_BASE_URL}/bookings/viewAllBookings`,
          { headers: { 'Content-Type': 'application/json' } }
        );

        const bookingsData = await bookingsRes.json();
        console.log('All bookings from API:', bookingsData);
        console.log('bookingsData.data:', bookingsData.data);

        // Handle both response formats: {data: [...]} or [...]
        let allBookings = Array.isArray(bookingsData) ? bookingsData : (bookingsData.data || []);
        console.log('Total bookings from API:', allBookings.length);

        // Filter by resource_id since viewAllBookings returns all bookings
        allBookings = allBookings.filter(b => b.resource?.id === formData.resource_id);
        console.log('Bookings for resource', formData.resource_id, ':', allBookings.length);
        console.log('formData.date:', formData.date);

        // Log all unique dates in the bookings
        const uniqueDates = new Set(allBookings.map(b => {
          const dt = new Date(b.starts_at);
          return dt.toLocaleDateString('en-CA');
        }));
        console.log('Dates with bookings:', Array.from(uniqueDates));

        const dayBookings = allBookings.filter(booking => {
          if (!booking.starts_at) return false;

          // Extract date from booking - handle timezone properly
          const bookingDateTime = new Date(booking.starts_at);
          // Get the date in the resource's timezone (Asia/Hong_Kong)
          const bookingDateStr = bookingDateTime.toLocaleDateString('en-CA'); // en-CA gives YYYY-MM-DD format

          // Include both confirmed and tentative bookings, exclude only canceled
          // Status is calculated as: is_canceled ? 'Cancelled' : (is_temporary ? 'Tentative' : 'Confirmed')
          // A booking blocks the slot if it's NOT canceled (regardless of whether it's tentative or confirmed)
          const isNotCanceled = !booking.is_canceled;
          const isIncluded = bookingDateStr === formData.date && isNotCanceled;
          console.log(`Booking ${booking.id}: starts_at=${booking.starts_at}, bookingDate=${bookingDateStr}, formData.date=${formData.date}, is_canceled=${booking.is_canceled}, is_temporary=${booking.is_temporary}, included=${isIncluded}`);
          return isIncluded;
        });

        console.log('Day bookings for date', formData.date, ':', dayBookings);
        console.log('Number of day bookings found:', dayBookings.length);
        if (dayBookings.length > 0) {
          console.log('Bookings that will block slots:', dayBookings.map(b => ({
            id: b.id,
            starts_at: b.starts_at,
            ends_at: b.ends_at,
            is_temporary: b.is_temporary
          })));
        }

        // Get schedule blocks for this weekday
        const selectedDate = new Date(formData.date);
        const weekday = selectedDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

        const dayBlocks = scheduleBlocks.filter(block => block.weekday === weekday);

        // Generate time slots based on service interval
        const interval = serviceDetails?.bookable_interval
          ? parseDuration(serviceDetails.bookable_interval)
          : (serviceDetails?.duration_step ? parseDuration(serviceDetails.duration_step) : 15);

        const slots = [];
        dayBlocks.forEach(block => {
          const [startHour, startMin] = block.start_time.split(':').map(Number);
          const [endHour, endMin] = block.end_time.split(':').map(Number);
          const blockStart = startHour * 60 + startMin;
          const blockEnd = endHour * 60 + endMin;

          for (let time = blockStart; time < blockEnd; time += interval) {
            const hour = Math.floor(time / 60);
            const minute = time % 60;
            const timeStr = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;

            // Check if this slot overlaps with any booking
            // A slot is booked if it starts during an existing booking OR if a booking starts during this slot
            const isBooked = dayBookings.some(booking => {
              // Parse booking times (they come with timezone)
              const bookingStart = new Date(booking.starts_at);
              const bookingEnd = new Date(booking.ends_at);

              // Create slot time in the same timezone format
              const slotStartTime = new Date(formData.date + 'T' + timeStr + ':00+08:00');

              // Get service duration to calculate slot end time
              const slotDuration = serviceDetails?.duration
                ? parseDuration(serviceDetails.duration)
                : interval;
              const slotEndTime = new Date(slotStartTime.getTime() + slotDuration * 60 * 1000);

              // Check for any overlap: slot overlaps with booking if:
              // 1. Slot starts before booking ends AND slot ends after booking starts
              const overlaps = slotStartTime < bookingEnd && slotEndTime > bookingStart;

              if (overlaps) {
                console.log(`Slot ${timeStr} overlaps with booking ${booking.starts_at} - ${booking.ends_at} (is_temporary: ${booking.is_temporary})`);
              }

              return overlaps;
            });

            slots.push({ time: timeStr, available: !isBooked });
          }
        });

        console.log('Generated slots with availability:', slots);
        console.log('Total slots generated:', slots.length, 'Available:', slots.filter(s => s.available).length);
        setAvailableSlots(slots);

      } catch (error) {
        console.error('Error loading available slots:', error);
        setAvailableSlots([]);
      } finally {
        setLoadingSlots(false);
      }
    };

    loadAvailableSlots();
  }, [formData.resource_id, formData.date, formData.service_id, scheduleBlocks, serviceDetails]);

  // Auto-select first available time slot if current selection is invalid
  useEffect(() => {
    if (availableSlots.length === 0 || !formData.date) return;

    // Check if current start time is in the past or unavailable
    const currentTimeIsPast = isTimePast(formData.date, formData.start_time);
    const currentSlot = availableSlots.find(s => s.time === formData.start_time);
    const currentTimeUnavailable = !currentSlot || !currentSlot.available;

    if (currentTimeIsPast || currentTimeUnavailable) {
      // Find first available slot that's not in the past
      const firstAvailable = availableSlots.find(slot => {
        return slot.available && !isTimePast(formData.date, slot.time);
      });

      if (firstAvailable) {
        console.log('Auto-selecting first available time:', firstAvailable.time);
        setFormData(prev => {
          const newStartTime = firstAvailable.time;
          let newEndTime = prev.end_time;

          // Also update end time based on duration
          if (serviceDetails?.duration) {
            const durationMinutes = parseDuration(serviceDetails.duration);
            newEndTime = addMinutesToTime(newStartTime, durationMinutes);
          }

          return {
            ...prev,
            start_time: newStartTime,
            end_time: newEndTime
          };
        });
      }
    }
  }, [availableSlots, formData.date, serviceDetails]);

  // AUTO-UPDATE END TIME WHEN START TIME CHANGES
  useEffect(() => {
    if (availableSlots.length === 0 || !formData.date) return;

    // Check if end time is before or equal to start time
    if (formData.end_time <= formData.start_time) {
      // Find first available slot after start time
      const firstAvailableAfterStart = availableSlots.find(slot => {
        return slot.time > formData.start_time && slot.available && !isTimePast(formData.date, slot.time);
      });

      if (firstAvailableAfterStart) {
        console.log('Auto-updating end time to:', firstAvailableAfterStart.time);
        setFormData(prev => ({
          ...prev,
          end_time: firstAvailableAfterStart.time
        }));
      } else if (serviceDetails?.duration) {
        // Fallback: use duration-based calculation
        const durationMinutes = parseDuration(serviceDetails.duration);
        const calculatedEndTime = addMinutesToTime(formData.start_time, durationMinutes);
        setFormData(prev => ({
          ...prev,
          end_time: calculatedEndTime
        }));
      }
    }
  }, [formData.start_time, availableSlots, formData.date, serviceDetails]);



  const addMinutesToTime = (timeString, minutes) => {
    const [hours, mins] = timeString.split(':').map(Number);
    const totalMinutes = hours * 60 + mins + minutes;
    const newHours = Math.floor(totalMinutes / 60) % 24;
    const newMins = totalMinutes % 60;
    return `${newHours.toString().padStart(2, '0')}:${newMins.toString().padStart(2, '0')}`;
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setError('');
  };

  const convertTo12Hour = (time24) => {
    const [h, m] = time24.split(':').map(Number);
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${period}`;
  };

  const validateForm = () => {
    // Skip customer validation for team bookings - we use logged-in user
    if (bookingType === 'individual') {
      if (!formData.customer_id && !formData.customer_name.trim()) {
        return 'Please select or enter a customer';
      }
    } else if (bookingType === 'team') {
      if (!selectedTeam) {
        return 'Please select a team';
      }
    }

    if (!formData.location_id) return 'Please select a location';
    if (!formData.resource_id) return 'Please select a resource';
    if (!formData.date) return 'Please select a date';
    if (!formData.start_time) return 'Please select start time';
    if (!formData.end_time) return 'Please select end time';

    if (formData.start_time >= formData.end_time) {
      return 'End time must be after start time';
    }

    // Check if selected date is valid
    if (validDates.length > 0 && !validDates.includes(formData.date)) {
      return 'Selected date is not available for this resource';
    }

    // Check if start time is available
    const startSlot = availableSlots.find(s => s.time === formData.start_time);
    if (startSlot && !startSlot.available) {
      return 'Selected start time is not available. This time slot is already booked or tentatively booked.';
    }

    // Check if end time is available
    const endSlot = availableSlots.find(s => s.time === formData.end_time);
    if (endSlot && !endSlot.available) {
      return 'Selected end time is not available. This time slot is already booked or tentatively booked.';
    }

    // Check if any time between start and end is booked
    const [startHour, startMin] = formData.start_time.split(':').map(Number);
    const [endHour, endMin] = formData.end_time.split(':').map(Number);
    const startTotalMins = startHour * 60 + startMin;
    const endTotalMins = endHour * 60 + endMin;

    for (let slot of availableSlots) {
      const [slotHour, slotMin] = slot.time.split(':').map(Number);
      const slotTotalMins = slotHour * 60 + slotMin;

      // Check if this slot falls within the booking range
      if (slotTotalMins >= startTotalMins && slotTotalMins < endTotalMins && !slot.available) {
        return 'One or more time slots in your selected range are already booked or tentatively booked. Please select a different time.';
      }
    }

    // Check if time is in the past
    if (isTimePast(formData.date, formData.start_time)) {
      return 'Cannot book a time in the past';
    }

    const selectedDate = new Date(formData.date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (selectedDate < today) {
      return 'Cannot book in the past';
    }

    return null;
  };

  const handleSavePrice = async () => {
    try {
      if (!editedPrice || !resourceDetails) {
        setEditingPrice(false);
        return;
      }

      const newPrice = parseFloat(editedPrice);
      if (isNaN(newPrice) || newPrice < 0) {
        alert('Please enter a valid price');
        return;
      }

      // Get current resource rates
      const currentRates = resourceDetails.rates || [];

      // Find the rate matching the current service
      const updatedRates = currentRates.map(rate => {
        // Match by service name from serviceDetails
        if (rate.price_name === serviceDetails?.name || rate.price_name.includes(serviceDetails?.name)) {
          return { ...rate, price: newPrice };
        }
        return rate;
      });

      // If no matching rate found, add a new one
      if (!updatedRates.some(rate => rate.price_name === serviceDetails?.name)) {
        updatedRates.push({
          price_name: serviceDetails?.name || 'Service Rate',
          description: '',
          price: newPrice,
          renewal_type: 'every hour'
        });
      }

      // Update resource via API (migrated)
      const response = await fetch(`${DO_BASE_URL}/resource/updateResource`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resource_id: formData.resource_id,
          metadata: {
            rates: updatedRates
          }
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update price');
      }

      // Update local state
      setFormData(prev => ({ ...prev, price: newPrice.toString() }));
      setEditingPrice(false);
      setEditedPrice('');

      // Show success message
      const successMsg = document.createElement('div');
      successMsg.className = 'fixed top-4 right-4 bg-[#79C485] text-white px-6 py-3 rounded-lg shadow-lg z-50';
      successMsg.textContent = 'Price updated successfully!';
      document.body.appendChild(successMsg);

      setTimeout(() => {
        if (successMsg.parentNode) {
          successMsg.parentNode.removeChild(successMsg);
        }
      }, 3000);

    } catch (err) {
      console.error('Error saving price:', err);
      alert('Failed to update price: ' + err.message);
      setEditingPrice(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    // Additional validation: Check booking duration against service constraints
    if (serviceDetails) {
      const [startHour, startMin] = formData.start_time.split(':').map(Number);
      const [endHour, endMin] = formData.end_time.split(':').map(Number);
      const durationMinutes = (endHour * 60 + endMin) - (startHour * 60 + startMin);

      const minDuration = serviceDetails.min_duration ? parseDuration(serviceDetails.min_duration) : null;
      const maxDuration = serviceDetails.max_duration ? parseDuration(serviceDetails.max_duration) : null;

      if (minDuration && durationMinutes < minDuration) {
        setError(`Booking duration must be at least ${formatDuration(minDuration)}. Your booking is only ${formatDuration(durationMinutes)}. Please extend your end time.`);
        return;
      }

      if (maxDuration && durationMinutes > maxDuration) {
        setError(`Booking duration cannot exceed ${formatDuration(maxDuration)}. Your booking is ${formatDuration(durationMinutes)}. Please shorten your booking time.`);
        return;
      }
    }


    try {
      setLoading(true);
      setError('');

      const selectedLocation = locations.find(loc => loc.id === formData.location_id);
      const timezone = selectedLocation?.time_zone || 'Asia/Hong_Kong';

      const starts_at = `${formData.date}T${formData.start_time}:00${getTimezoneOffset(timezone)}`;
      const ends_at = `${formData.date}T${formData.end_time}:00${getTimezoneOffset(timezone)}`;

      // Differentiate between individual and team bookings
      let customerName = '';
      let customerEmail = '';

      if (bookingType === 'team') {
        // For team bookings, use the team name as customer_name
        customerName = selectedTeam?.name || 'Team Booking';
        customerEmail = loggedInUser?.email || formData.customer_name.trim();
      } else {
        // For individual bookings, use the SELECTED customer
        const selectedCustomer = customers.find(c => c.id === formData.customer_id);
        customerName = selectedCustomer?.name || formData.customer_name.trim();
        if (customerName?.includes('@')) {
          customerName = customerName.split('@')[0]
            .replace(/\./g, ' ')
            .split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ');
        }
        customerEmail = selectedCustomer?.email || formData.customer_name.trim();
      }

      const bookingData = {
        resource_id: formData.resource_id,
        service_id: formData.service_id,
        location_id: formData.location_id,
        starts_at,
        ends_at,
        price: (parseFloat(formData.price) || 0).toFixed(3),
        customer_id: customerEmail,
        customer_name: customerName,
        is_temporary: false,
        booking_type: bookingType,
        notes: formData.notes.trim()
      };

      // Add team members if team booking
      if (bookingType === 'team' && selectedTeam) {
        bookingData.team_members = selectedTeam.members.map(member => {
          // Find the matching customer from Auth0 to get the correct username
          const matchedCustomer = customers.find(c =>
            c.name === member.username ||
            c.name === member.name ||
            c.email === member.email ||
            c.email?.split('@')[0] === member.username ||
            c.email?.split('@')[0] === member.name
          );

          // Use the matched customer's name (which is the properly formatted username from Auth0)
          return {
            name: matchedCustomer?.name || member.name || member.email?.split('@')[0] || member,
            email: matchedCustomer?.email || member.email || ''
          };
        });
      }
      console.log('=== BOOKING DEBUG ===');
      console.log('bookingType state value:', bookingType);
      console.log('selectedTeam:', selectedTeam);
      console.log('formData.customer_id:', formData.customer_id);
      console.log('Full bookingData object:', JSON.stringify(bookingData, null, 2));
      console.log('===================');


      const token = await fetchDOToken();
      const response = await fetch(`${DO_BASE_URL}/bookings/createBookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(bookingData)
      });

      if (!response.ok) {
        console.error('Booking creation failed:', {
          status: response.status,
          statusText: response.statusText,
          headers: Object.fromEntries(response.headers.entries())
        });

        let errorData = {};
        try {
          const responseText = await response.text();
          console.log('Raw error response:', responseText);

          // Try to parse as JSON
          if (responseText) {
            errorData = JSON.parse(responseText);
            console.log('Parsed error data:', errorData);
          }
        } catch (parseError) {
          console.error('Failed to parse error response:', parseError);
          errorData = { message: `Request failed with status code ${response.status}` };
        }

        const userMessage = parseBookingError(errorData, serviceDetails, formData);
        console.log('Final error message to user:', userMessage);
        throw new Error(userMessage);
      }


      if (onBookingCreated) {
        onBookingCreated();
      }

    } catch (err) {
      console.error('Error creating booking:', err);
      setError(err.message || 'Failed to create booking. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const getTimezoneOffset = (timezone) => {
    const offsets = {
      'Asia/Hong_Kong': '+08:00',
      'UTC': '+00:00',
      'America/New_York': '-05:00',
      'Europe/London': '+00:00'
    };
    return offsets[timezone] || '+00:00';
  };

  const isDateDisabled = (dateString) => {
    if (validDates.length === 0) return false;
    return !validDates.includes(dateString);
  };

  if (loadingData) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8 max-w-md w-full mx-4">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading form data...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4" style={{ fontFamily: 'Inter' }}>
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <Calendar className="w-6 h-6 text-blue-600" />
            <h2 className="text-xl font-semibold text-gray-900">Add New Booking</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors" aria-label="Close form">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <div
              ref={errorRef}
              className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-red-600">{error}</div>
            </div>
          )}

          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-3">
              Booking for *
            </label>
            <div className="flex gap-4 mb-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="individual"
                  checked={bookingType === 'individual'}
                  onChange={(e) => {
                    setBookingType(e.target.value);
                    setSelectedTeam(null);
                  }}
                  className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Individual</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="team"
                  checked={bookingType === 'team'}
                  onChange={(e) => {
                    setBookingType(e.target.value);
                    handleChange('customer_id', '');
                    handleChange('customer_name', '');
                  }}
                  className="w-4 h-4 text-blue-600 border-gray-300 focus:ring-blue-500"
                />
                <span className="text-sm text-gray-700">Team</span>
              </label>
            </div>
          </div>

          {bookingType === 'individual' ? (
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                <User className="w-4 h-4" />
                Customer *
              </label>
              <select
                value={formData.customer_id}
                onChange={(e) => {
                  const selectedCustomer = customers.find(c => c.id === e.target.value);
                  handleChange('customer_id', e.target.value);
                  handleChange('customer_name', selectedCustomer?.name || '');
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              >
                <option value="">Select a customer</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name} {customer.email && `(${customer.email})`}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                <User className="w-4 h-4" />
                Team *
              </label>
              <select
                value={selectedTeam?._id || ''}
                onChange={(e) => {
                  const team = teams.find(t => t._id === e.target.value);
                  setSelectedTeam(team);

                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
                disabled={loadingTeams}
              >
                <option value="">Select a team</option>
                {teams.map((team) => (
                  <option key={team._id} value={team._id}>
                    {team.name} ({team.members?.length || 0} members)
                  </option>
                ))}
              </select>
              {selectedTeam && (
                <div className="mt-2 text-xs text-gray-600">
                  <strong>Members:</strong> {selectedTeam.members?.map(member => {
                    // Find the matching customer from Auth0 to get the correct username
                    const matchedCustomer = customers.find(c =>
                      c.name === (typeof member === 'string' ? member : member.username || member.name) ||
                      c.email === (typeof member === 'string' ? '' : member.email) ||
                      c.email?.split('@')[0] === (typeof member === 'string' ? member : member.username || member.name)
                    );

                    // Use the matched customer's name (properly formatted username from Auth0)
                    return matchedCustomer?.name || (typeof member === 'string' ? member : member.name || member.email?.split('@')[0] || member);
                  }).join(', ')}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
              <MapPin className="w-4 h-4" />
              Location *
            </label>
            <div className="relative">
              <input
                type="text"
                value="CUHK InnoPort"
                disabled
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-100 text-gray-600 cursor-not-allowed"
                readOnly
              />
              <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
            </div>
          </div>

          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
              <Building className="w-4 h-4" />
              Resource *
            </label>
            <select
              value={formData.resource_id}
              onChange={(e) => handleChange('resource_id', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            >
              <option value="">Select a resource</option>
              {resources.map((resource) => (
                <option key={resource.id} value={resource.id}>
                  {resource.name}
                </option>
              ))}
            </select>
          </div>

          {serviceDetails && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="text-sm text-blue-800">
                <strong>Service:</strong> {serviceDetails.name}
                {serviceDetails.duration && (
                  <span className="ml-2">• Duration: {serviceDetails.duration}</span>
                )}
                {formData.price && formData.price !== '0.000' && (
                  <span className="ml-2 inline-flex items-center gap-2">
                    • Price:
                    {editingPrice ? (
                      <>
                        <input
                          type="number"
                          value={editedPrice}
                          onChange={(e) => setEditedPrice(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleSavePrice();
                            }
                            if (e.key === 'Escape') {
                              setEditingPrice(false);
                              setEditedPrice('');
                            }
                          }}
                          autoFocus
                          className="w-24 px-2 py-1 border border-blue-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                          step="1"
                          min="0"
                        />
                        <button
                          type="button"
                          onClick={handleSavePrice}
                          className="text-green-600 hover:text-green-800 transition-colors"
                          title="Save price"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        ${parseFloat(formData.price).toString()}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPrice(true);
                            setEditedPrice(parseFloat(formData.price).toString());
                          }}
                          className="ml-1 text-blue-600 hover:text-blue-800 transition-colors"
                          title="Edit price"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
              <Calendar className="w-4 h-4" />
              Date *
            </label>
            <input
              type="date"
              value={formData.date}
              onChange={(e) => handleChange('date', e.target.value)}
              min={new Date().toISOString().split('T')[0]}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
            {validDates.length > 0 && isDateDisabled(formData.date) && (
              <p className="text-xs text-red-600 mt-1">This date is not available for the selected resource</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div data-time-picker className="relative">
              <label className="text-sm font-medium text-gray-700 mb-2 block">
                Start time * {loadingSlots && <span className="text-xs text-gray-500">(Loading...)</span>}
              </label>
              <div className="relative group">
                <button
                  type="button"
                  onClick={() => setActiveTimePicker(activeTimePicker === 'start' ? null : 'start')}
                  disabled={loadingSlots || !formData.resource_id || !formData.date}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white text-gray-500 hover:bg-gray-50 text-left font-medium focus:ring-2 focus:ring-blue-500 focus:border-blue-500 flex items-center justify-between disabled:opacity-50"
                >
                  <span>{convertTo12Hour(formData.start_time)}</span>
                  <Clock className="w-5 h-5 text-gray-400" />
                </button>
              </div>
              {activeTimePicker === 'start' && (
                <TimePickerInline
                  value={formData.start_time}
                  onChange={(time) => {
                    handleChange('start_time', time);
                    if (serviceDetails?.duration) {
                      const durationMinutes = parseDuration(serviceDetails.duration);
                      const endTime = addMinutesToTime(time, durationMinutes);
                      handleChange('end_time', endTime);
                    }
                    setActiveTimePicker(null);
                  }}
                  onClose={() => setActiveTimePicker(null)}
                  availableSlots={availableSlots}
                  scheduleBlocks={scheduleBlocks}
                  selectedDate={formData.date}
                  minDuration={serviceDetails?.min_duration ? parseDuration(serviceDetails.min_duration) : 15}
                  maxDuration={serviceDetails?.max_duration ? parseDuration(serviceDetails.max_duration) : 480}
                  interval={serviceDetails?.bookable_interval ? parseDuration(serviceDetails.bookable_interval) : (serviceDetails?.duration_step ? parseDuration(serviceDetails.duration_step) : 15)}
                />
              )}
            </div>

            <div data-time-picker className="relative">
              <label className="text-sm font-medium text-gray-700 mb-2 block">End time *</label>
              <div className="relative group">
                <button
                  type="button"
                  onClick={() => setActiveTimePicker(activeTimePicker === 'end' ? null : 'end')}
                  disabled={loadingSlots || !formData.resource_id || !formData.date}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg bg-white text-gray-500 hover:bg-gray-50 text-left font-medium focus:ring-2 focus:ring-blue-500 focus:border-blue-500 flex items-center justify-between disabled:opacity-50"
                >
                  <span>{convertTo12Hour(formData.end_time)}</span>
                  <Clock className="w-5 h-5 text-gray-400" />
                </button>
              </div>
              {activeTimePicker === 'end' && (
                <TimePickerInline
                  value={formData.end_time}
                  onChange={(time) => {
                    handleChange('end_time', time);
                    setActiveTimePicker(null);
                  }}
                  onClose={() => setActiveTimePicker(null)}
                  availableSlots={availableSlots}
                  scheduleBlocks={scheduleBlocks}
                  selectedDate={formData.date}
                  startTime={formData.start_time}
                  minDuration={serviceDetails?.min_duration ? parseDuration(serviceDetails.min_duration) : 15}
                  maxDuration={serviceDetails?.max_duration ? parseDuration(serviceDetails.max_duration) : 480}
                  interval={serviceDetails?.bookable_interval ? parseDuration(serviceDetails.bookable_interval) : (serviceDetails?.duration_step ? parseDuration(serviceDetails.duration_step) : 15)}
                />
              )}
            </div>

          </div>

          {availableSlots.length > 0 && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <div className="text-sm text-gray-600">
                {availableSlots.filter(s => s.available && !isTimePast(formData.date, s.time)).length} time slots available on this date
              </div>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Note / Remarks
            </label>
            <textarea
              value={formData.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              placeholder="Add any notes or remarks for this booking..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
              style={{ fontFamily: 'Inter', minHeight: '80px' }}
              rows={3}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-200">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading || loadingSlots}
              className="px-4 py-2 text-sm font-medium text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              style={{ backgroundColor: '#184AC0' }}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Creating...
                </div>
              ) : (
                'Create Booking'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}