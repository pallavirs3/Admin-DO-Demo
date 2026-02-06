import { useState, useEffect, useRef, useMemo } from 'react';
import { DateTime } from 'luxon';
import { X, Globe, Clock, Plus, AlertCircle, User, ChevronLeft, ChevronRight, Pencil, Check } from 'lucide-react';

const API_BASE_URL = 'https://njs-01.optimuslab.space/booking_system';
const DO_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673';
const authConfig = {
  domain: 'bms-optimus.us.auth0.com',
  audience: 'https://bms-optimus.us.auth0.com/api/v2/',
  clientId: 'x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12',
  clientSecret: 'xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r'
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

  const selectedDateOnly = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
  const todayOnly = new Date(hkNow.getFullYear(), hkNow.getMonth(), hkNow.getDate());

  if (selectedDateOnly < todayOnly) return true;
  if (selectedDateOnly > todayOnly) return false;

  const [hours, minutes] = timeString.split(':').map(Number);
  const timeInMinutes = hours * 60 + minutes;
  const nowInMinutes = hkNow.getHours() * 60 + hkNow.getMinutes();

  return timeInMinutes <= nowInMinutes;
}

// Format time for display (12-hour format)
const formatTime12Hour = (time24) => {
  const [hours, minutes] = time24.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hours12}:${minutes.toString().padStart(2, '0')} ${period}`;
};

// Calculate duration between two times in minutes
const calculateDuration = (startTime, endTime) => {
  const [startHours, startMins] = startTime.split(':').map(Number);
  const [endHours, endMins] = endTime.split(':').map(Number);
  const startTotalMins = startHours * 60 + startMins;
  const endTotalMins = endHours * 60 + endMins;
  return endTotalMins - startTotalMins;
};

// Add minutes to a time string
const addMinutesToTime = (timeString, minutes) => {
  const [hours, mins] = timeString.split(':').map(Number);
  const totalMinutes = hours * 60 + mins + minutes;
  const newHours = Math.floor(totalMinutes / 60) % 24;
  const newMins = totalMinutes % 60;
  return `${newHours.toString().padStart(2, '0')}:${newMins.toString().padStart(2, '0')}`;
};

// Format duration display
const formatDuration = (minutes) => {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
};

// Get timezone offset display
const getTimezoneOffset = (timezone) => {
  const offsets = {
    'Asia/Hong_Kong': 'UTC+8',
    'UTC': 'UTC',
    'America/New_York': 'UTC-5',
    'Europe/London': 'UTC+0',
    'Asia/Tokyo': 'UTC+9',
    'Australia/Sydney': 'UTC+10'
  };
  return offsets[timezone] || 'UTC';
};

// Parse backend error and generate user-friendly message
const parseBookingError = (errorData, serviceDetails, formData) => {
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
};

// Time Picker Component with Availability
function TimePickerInline({ value, onChange, onClose, availableSlots = [], scheduleBlocks = [], selectedDate, startTime, interval = 15 }) {
  const getWeekdayForDate = () => {
    if (!selectedDate) return null;
    const date = new Date(selectedDate);
    return date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  };

  const weekday = getWeekdayForDate();

  const getDayScheduleBlocks = () => {
    if (!weekday || !scheduleBlocks || scheduleBlocks.length === 0) return [];
    return scheduleBlocks.filter(block => block.weekday === weekday);
  };

  const dayBlocks = getDayScheduleBlocks();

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

        const isPast = isTimePast(selectedDate, timeStr);
        const isBeforeStartTime = startTime && timeStr <= startTime;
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

  useEffect(() => {
    const [h] = value.split(':').map(Number);
    const [, m] = value.split(':').map(Number);

    setHour(h % 12 === 0 ? 12 : h % 12);
    setMinute(Math.round(m / interval) * interval);
    setPeriod(h >= 12 ? 'PM' : 'AM');
  }, [value, interval]);

  const hoursForPeriod = period === 'AM' ? hoursAM : hoursPM;

  const convertTo24Hour = (h12, p) => {
    let h24 = h12;
    if (p === 'PM' && h12 !== 12) h24 = h12 + 12;
    if (p === 'AM' && h12 === 12) h24 = 0;
    return h24;
  };

  const minutesByHour = availableHours24.reduce((acc, h24) => {
    acc[h24] = Array.from(new Set(timeSlots.filter(s => parseInt(s.time.split(':')[0]) === h24).map(s => parseInt(s.time.split(':')[1])))).sort((a, b) => a - b);
    return acc;
  }, {});

  const minutesForHour = (minutesByHour[convertTo24Hour(hour, period)] || []);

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

  useEffect(() => {
    if (!startTime) return;

    const h24 = convertTo24Hour(hour, period);
    const currentTimeStr = `${h24.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    const currentSlot = timeSlots.find(s => s.time === currentTimeStr);

    if (currentTimeStr <= startTime || !currentSlot || !currentSlot.available) {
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
      }
    }
  }, [startTime, timeSlots]);

  useEffect(() => {
    const scrollToCenter = (ref, items, selectedValue) => {
      if (!ref.current) return;
      const index = items.indexOf(selectedValue);
      if (index === -1) return;
      const itemHeight = 32; // h-8 = 32px
      const containerHeight = 128; // h-32 = 128px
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
    const itemHeight = 32; // h-8 = 32px
    const containerHeight = 128; // h-32 = 128px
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
      const itemHeight = 32; // h-8 = 32px
      const containerHeight = 128; // h-32 = 128px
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

  if (timeSlots.length === 0 || availableHours24.length === 0) {
    return (
      <div className="absolute left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-xl p-3 mt-2 z-50">
        <div className="text-center py-4">
          <AlertCircle className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-xs font-medium text-gray-700 mb-1">No available time slots</p>
          <p className="text-[10px] text-gray-500">
            {weekday ? `Not available on ${weekday}s` : 'Select a different date'}
          </p>
        </div>
        <div className="flex gap-2 pt-2 border-t border-gray-200 mt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-xl p-3 mt-2 z-50">
      <div className="flex justify-center gap-4 mb-2">
        <div className="w-12 text-center">
          <p className="text-[10px] font-semibold text-gray-500 uppercase">AM/PM</p>
        </div>
        <div className="w-12 text-center">
          <p className="text-[10px] font-semibold text-gray-500 uppercase">Hour</p>
        </div>
        <div className="w-12 text-center">
          <p className="text-[10px] font-semibold text-gray-500 uppercase">Min</p>
        </div>
      </div>

      <div className="flex justify-center gap-4 mb-3">
        <div className="w-12 h-32 overflow-y-scroll border border-gray-200 rounded"
          ref={periodRef}
          onScroll={() => handleScroll(periodRef, availablePeriods, setPeriod)}
          style={{ scrollBehavior: 'smooth', scrollbarWidth: 'thin' }}
        >
          {availablePeriods.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => handleItemClick(availablePeriods, p, setPeriod, periodRef)}
              className={`w-full h-8 flex items-center justify-center text-sm font-medium rounded transition-all ${period === p ? 'bg-blue-100 text-blue-600' : 'text-gray-700 hover:bg-gray-50'
                }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="w-12 h-32 overflow-y-scroll border border-gray-200 rounded"
          ref={hourRef}
          onScroll={() => handleScroll(hourRef, hoursForPeriod, setHour)}
          style={{ scrollBehavior: 'smooth', scrollbarWidth: 'thin' }}
        >
          {hoursForPeriod.length === 0 ? (
            <div className="text-center py-2 text-[10px] text-gray-400">None</div>
          ) : (
            hoursForPeriod.map((h) => {
              const h24 = convertTo24Hour(h, period);
              const hasAvailable = (minutesByHour[h24] || []).some(m => { const s = getTimeStatus(h, m, period); return s.available && !s.isPast && !s.isBooked; });
              return (
                <button key={h} type="button" disabled={!hasAvailable} onClick={() => setHour(h)} className={`w-full h-8 flex items-center justify-center text-sm font-medium rounded transition-all ${hour === h ? 'bg-blue-100 text-blue-600' : !hasAvailable ? 'text-gray-300 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-50'}`}>
                  {h.toString().padStart(2, '0')}
                </button>
              );
            })
          )}
        </div>

        <div className="w-12 h-32 overflow-y-scroll border border-gray-200 rounded"
          ref={minuteRef}
          onScroll={() => handleScroll(minuteRef, minutesForHour, setMinute)}
          style={{ scrollBehavior: 'smooth', scrollbarWidth: 'thin' }}
        >
          {minutesForHour.length === 0 ? (
            <div className="text-center py-2 text-[10px] text-gray-400">None</div>
          ) : (
            minutesForHour.map((m) => {
              const status = getTimeStatus(hour, m, period);

              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleItemClick(minutesForHour, m, setMinute, minuteRef)}
                  disabled={status.isPast || status.isBooked}
                  className={`w-full h-8 flex items-center justify-center text-sm font-medium rounded transition-all ${minute === m ? 'bg-blue-100 text-blue-600' :
                    status.isPast ? 'text-gray-300 cursor-not-allowed' :
                      status.isBooked ? 'text-gray-300 cursor-not-allowed' :
                        'text-gray-700 hover:bg-gray-50'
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

      <div className="flex items-center gap-2 mb-3 text-[10px] text-gray-600 justify-center flex-wrap">
        <div className="flex items-center gap-1">
          <div className="w-2.5 h-2.5 bg-blue-100 rounded"></div>
          <span>Selected</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-2.5 h-2.5 bg-white border border-gray-400 rounded"></div>
          <span>Available</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-2.5 h-2.5 bg-gray-200 rounded"></div>
          <span>Past</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-2.5 h-2.5 bg-red-100 rounded"></div>
          <span className="line-through text-[9px]">Booked</span>
        </div>
      </div>

      <div className="flex gap-2 pt-2 border-t border-gray-200">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={(() => {
            const status = getTimeStatus(hour, minute, period);
            return status.isPast || status.isBooked || !status.available;
          })()}
          className="flex-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Confirm
        </button>
      </div>
    </div>
  );
}

export default function BookingSidePanel({
  isOpen,
  onClose,
  booking = null,
  selectedDate = null,
  selectedTimeSlot = null,
  onSave,
  onDelete,
  onNewBooking,
  isCollapsed = false,
  onToggleCollapse
}) {
  const [formData, setFormData] = useState({
    customer_name: '',
    customer_id: '',
    resource_id: '',
    service_id: '',
    location_id: '05e140cc-75a3-4ecf-af3d-f6a07134b139',
    start_time: '12:00',
    end_time: '13:00',
    date: new Date().toISOString().split('T')[0],
    all_day: false,
    notes: '',
    price: '0',
    mongo_id: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [resources, setResources] = useState([]);
  const [locations, setLocations] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [selectedDuration, setSelectedDuration] = useState(60);
  const [activeTimePicker, setActiveTimePicker] = useState(null);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [serviceDetails, setServiceDetails] = useState(null);
  const [scheduleBlocks, setScheduleBlocks] = useState([]);
  const [validDates, setValidDates] = useState([]);
  const [resourceDetails, setResourceDetails] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [durationPresets, setDurationPresets] = useState([]);
  const [bookingType, setBookingType] = useState('individual');
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [loadingTeams, setLoadingTeams] = useState(false);
  const [loggedInUser, setLoggedInUser] = useState(null);
  const [editingPrice, setEditingPrice] = useState(false);
  const [editedPrice, setEditedPrice] = useState('');
  const [actionLoading, setActionLoading] = useState(null);
  const [showCancelConfirmModal, setShowCancelConfirmModal] = useState(false);

  const bookingIsPast = useMemo(() => {
    if (!booking?.starts_at) return false;
    const tz = booking.location?.time_zone || 'Asia/Hong_Kong';
    const end = booking.ends_at
      ? DateTime.fromISO(booking.ends_at).setZone(tz)
      : DateTime.fromISO(booking.starts_at).setZone(tz);
    const now = DateTime.now().setZone(tz);
    return end < now;
  }, [booking]);

  useEffect(() => {
    const fetchLoggedInUser = async () => {
      try {
        const storedUser = JSON.parse(sessionStorage.getItem('user'));
        if (!storedUser?.email) {
          return;
        }

        const tokenResp = await fetch(`https://${authConfig.domain}/oauth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: authConfig.clientId,
            client_secret: authConfig.clientSecret,
            audience: authConfig.audience,
            grant_type: 'client_credentials',
            scope: 'read:users read:users_app_metadata'
          })
        });

        if (!tokenResp.ok) {
          setLoggedInUser(storedUser);
          return;
        }

        const { access_token } = await tokenResp.json();
        const response = await fetch(`${authConfig.audience}users`, {
          headers: {
            Authorization: `Bearer ${access_token}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          setLoggedInUser(storedUser);
          return;
        }

        const allUsers = await response.json();
        const auth0User = allUsers.find(u => u.email === storedUser.email);

        if (auth0User) {
          const userData = {
            username: auth0User.user_metadata?.username ||
              auth0User.username ||
              auth0User.email.split('@')[0],
            email: auth0User.email
          };
          setLoggedInUser(userData);
        } else {
          setLoggedInUser(storedUser);
        }
      } catch (error) {
        console.error('Error fetching logged-in user:', error);
        const storedUser = JSON.parse(sessionStorage.getItem('user'));
        if (storedUser) {
          setLoggedInUser(storedUser);
        }
      }
    };

    fetchLoggedInUser();
  }, []);

  useEffect(() => {
    if (isOpen) {
      // Clear any previous error/success messages when opening panel
      setError('');
      setSuccess(false);
      loadInitialData();
    }
  }, [isOpen]);

  // Auto-dismiss error messages after 5 seconds
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Auto-dismiss success messages after 3 seconds
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => {
        setSuccess(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [success]);


  useEffect(() => {
    if (!booking) {
      setBookingType('individual');
      setSelectedTeam(null);
      return;
    }
    if (booking.booking_type === 'team') {
      setBookingType('team');
    } else {
      setBookingType('individual');
      setSelectedTeam(null);
    }
  }, [booking]);

  useEffect(() => {
    if (booking?.booking_type === 'team' && teams.length > 0) {
      // For team bookings, the team name is stored in customer_id field
      const teamId = booking.metadata?.team_id || booking.team_id;
      const teamNameFromCustomerId = booking.customer_id; // Team name is here!
      const teamNameFromCustomerName = booking.customer_name;

      console.log('=== Team Booking Auto-Selection Debug ===');
      console.log('Booking object:', booking);
      console.log('customer_id (team name?):', teamNameFromCustomerId);
      console.log('customer_name:', teamNameFromCustomerName);
      console.log('team_id:', teamId);
      console.log('Available teams:', teams.map(t => ({ id: t._id, name: t.name })));

      let matchedTeam = null;

      // Try to match by team_id first
      if (teamId) {
        matchedTeam = teams.find(team => team._id === teamId);
      }

      // If not found, try to match by team name from customer_id
      if (!matchedTeam && teamNameFromCustomerId) {
        matchedTeam = teams.find(team => team.name === teamNameFromCustomerId);
      }

      // If still not found, try to match by team name from customer_name
      if (!matchedTeam && teamNameFromCustomerName) {
        matchedTeam = teams.find(team => team.name === teamNameFromCustomerName);
      }

      console.log('Matched team:', matchedTeam);
      setSelectedTeam(matchedTeam || null);

      if (!matchedTeam) {
        console.warn('No team matched. Tried team_id, customer_id, and customer_name');
      }
    } else if (booking?.booking_type !== 'team') {
      setSelectedTeam(null);
    }
  }, [booking, teams]);

  useEffect(() => {
    const loadBookingData = async () => {
      if (booking) {
        const timezone = booking.location?.time_zone || 'Asia/Hong_Kong';
        const startDateTime = booking.starts_at
          ? DateTime.fromISO(booking.starts_at).setZone(timezone)
          : null;
        const endDateTime = booking.ends_at
          ? DateTime.fromISO(booking.ends_at).setZone(timezone)
          : startDateTime;

        if (startDateTime) {
          const startTime = startDateTime.toFormat('HH:mm');
          const endTime = endDateTime?.toFormat('HH:mm') || startTime;

          const bookingCustomerEmail = booking.customer_id || booking.customer_name;
          const matchedCustomer = customers.find(c =>
            c.email === bookingCustomerEmail ||
            c.id === booking.customer_id ||
            c.name === booking.customer_name
          );

          // Extract mongo_id from the booking object
          const mongoId = booking.mongo_id || booking._id || booking.mongoId;

          // Fetch notes from MongoDB if mongo_id exists
          let notesFromMongo = '';
          if (mongoId) {
            try {
              const response = await fetch(`${API_BASE_URL}/booking/${mongoId}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' }
              });

              if (response.ok) {
                const mongoData = await response.json();
                notesFromMongo = mongoData.notes || '';
              }
            } catch (error) {
              console.error('Error fetching notes from MongoDB:', error);
            }
          }

          setFormData({
            customer_name: booking.customer_name || booking.customer || '',
            customer_id: matchedCustomer?.id || booking.customer_id || '',
            resource_id: booking.resource?.id || '',
            service_id: booking.service?.id || '',
            location_id: '05e140cc-75a3-4ecf-af3d-f6a07134b139',
            start_time: startTime,
            end_time: endTime,
            date: startDateTime.toFormat('yyyy-LL-dd'),
            all_day: false,
            notes: notesFromMongo || booking.notes || booking.metadata?.notes || '',
            price: booking.price || '0',
            mongo_id: mongoId
          });

          const duration = calculateDuration(startTime, endTime);
          setSelectedDuration(duration);
        }
      } else if (selectedDate || selectedTimeSlot) {
        let dateToUse = new Date();

        if (selectedDate) {
          dateToUse = selectedDate instanceof Date ? selectedDate : new Date(selectedDate);
        }

        const year = dateToUse.getFullYear();
        const month = String(dateToUse.getMonth() + 1).padStart(2, '0');
        const day = String(dateToUse.getDate()).padStart(2, '0');
        const formattedDate = `${year}-${month}-${day}`;

        const timeToUse = selectedTimeSlot || formData.start_time || '12:00';
        const defaultDuration = selectedDuration || 60;
        const endTime = addMinutesToTime(timeToUse, defaultDuration);

        setFormData(prev => ({
          ...prev,
          start_time: timeToUse,
          end_time: endTime,
          date: formattedDate
        }));

        if (!selectedDuration) {
          setSelectedDuration(defaultDuration);
        }
      }
    };

    loadBookingData();
  }, [booking, selectedTimeSlot, selectedDate, customers]);

  // Helper to get DO access token
  const fetchDOToken = async () => {
    try {
      const response = await fetch(`https://bms-optimus.us.auth0.com/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: authConfig.clientId,
          client_secret: authConfig.clientSecret,
          audience: authConfig.audience,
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

  const loadInitialData = async () => {
    try {
      // Don't set loading here - it affects the Save button

      setFormData(prev => ({
        ...prev,
        location_id: '05e140cc-75a3-4ecf-af3d-f6a07134b139'
      }));
      setLocations([{ id: '05e140cc-75a3-4ecf-af3d-f6a07134b139', name: 'CUHK InnoPort', time_zone: 'Asia/Hong_Kong' }]);

      const token = await fetchDOToken();
      const resourcesRes = await fetch(`${DO_BASE_URL}/resource/viewAllResource`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      if (resourcesRes.ok) {
        const resourcesData = await resourcesRes.json();
        const resourcesList = Array.isArray(resourcesData)
          ? resourcesData
          : (resourcesData.data || resourcesData.resources || []);
        setResources(resourcesList);
      }

      await loadCustomers();
      await loadTeams();

    } catch (err) {
      setError('Failed to load form data');
      console.error('Error loading initial data:', err);
    } finally {
      // Loading state not used here
    }
  };

  // Load customers - SAME AS AddBookingForm (ALL users, not just role users)
  const loadCustomers = async () => {
    try {
      const token = await fetchDOToken();
      if (!token) return;

      // Fetch ALL users instead of just role users
      const allUsersResp = await fetch(`${authConfig.audience}users`, {
        headers: {
          Authorization: `Bearer ${token}`,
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


  const loadTeams = async () => {
    try {
      setLoadingTeams(true);
      const tokenResp = await fetch(`https://${authConfig.domain}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: authConfig.clientId,
          client_secret: authConfig.clientSecret,
          audience: authConfig.audience,
          grant_type: 'client_credentials',
          scope: 'read:users read:roles'
        })
      });

      if (!tokenResp.ok) {
        return;
      }

      const { access_token } = await tokenResp.json();

      const response = await fetch('https://njs-01.optimuslab.space/booking_features/teams', {
        headers: {
          Authorization: `Bearer ${access_token}`,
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
        setFormData(prev => ({ ...prev, service_id: '', price: '0' }));
        setServiceDetails(null);
        setScheduleBlocks([]);
        setValidDates([]);
        setResourceDetails(null);
        setDurationPresets([]);
        return;
      }

      try {
        const selectedResource = resources.find(r => r.id === formData.resource_id);
        if (!selectedResource) return;

        const token = await fetchDOToken();

        // Fetch resource details to get price (migrated)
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
            const rates = resource.metadata?.rates || [];
            if (rates.length > 0 && rates[0].price !== undefined) {
              const price = parseFloat(rates[0].price).toFixed(3);
              setFormData(prev => ({ ...prev, price }));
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

        let service = null;
        if (serviceRes.ok) {
          const serviceData = await serviceRes.json();
          service = Array.isArray(serviceData) ? serviceData[0] : serviceData;
          setServiceDetails(service);

          // Generate duration presets based on service details
          const minDuration = service.min_duration ? parseDuration(service.min_duration) : 15;
          const maxDuration = service.max_duration ? parseDuration(service.max_duration) : 480;
          const interval = service.bookable_interval
            ? parseDuration(service.bookable_interval)
            : (service.duration_step ? parseDuration(service.duration_step) : 15);

          const presets = [];
          for (let duration = minDuration; duration <= maxDuration; duration += interval) {
            if (duration < 60) {
              presets.push({ label: `${duration} min`, value: duration });
            } else {
              const hours = Math.floor(duration / 60);
              const mins = duration % 60;
              presets.push({
                label: mins > 0 ? `${hours}h ${mins}m` : `${hours}h`,
                value: duration
              });
            }
            if (presets.length >= 8) break;
          }
          setDurationPresets(presets);

          // Auto-adjust end time based on service duration
          if (service.duration) {
            const durationMinutes = parseDuration(service.duration);
            const endTime = addMinutesToTime(formData.start_time, durationMinutes);
            setFormData(prev => ({ ...prev, end_time: endTime }));
            setSelectedDuration(durationMinutes);
          }
        }

        // Get resource schedule blocks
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
          if (scheduleData.recurring_schedule) {
            calculateValidDates(blocks, scheduleData.recurring_schedule);
          } else if (blocks.length > 0) {
            // Minimal valid dates if no recurring info but blocks exist
            calculateValidDates(blocks, { start_date: formData.date, end_date: formData.date });
          } else {
            setValidDates([]);
          }
        }

      } catch (error) {
        console.error('Error loading resource data:', error);
      }
    };

    loadResourceData();
  }, [formData.resource_id, resources, formData.date]);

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

        // Include both regular bookings and tentative bookings (is_temporary: true)
        // Tentative bookings should block time slots from being available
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

        const selectedDate = new Date(formData.date);
        const weekday = selectedDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

        const dayBlocks = scheduleBlocks.filter(block => block.weekday === weekday);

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

            const isBooked = dayBookings.some(booking => {
              const bookingStart = new Date(booking.starts_at);
              const bookingEnd = new Date(booking.ends_at);

              const slotStartTime = new Date(formData.date + 'T' + timeStr + ':00+08:00');

              const slotDuration = serviceDetails?.duration
                ? parseDuration(serviceDetails.duration)
                : interval;
              const slotEndTime = new Date(slotStartTime.getTime() + slotDuration * 60 * 1000);

              const overlaps = slotStartTime < bookingEnd && slotEndTime > bookingStart;

              if (overlaps) {
                console.log(`Slot ${timeStr} overlaps with booking ${booking.starts_at} - ${booking.ends_at} (is_temporary: ${booking.is_temporary})`);
              }

              return overlaps;
            });

            slots.push({ time: timeStr, available: !isBooked });
          }
        });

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

    const currentTimeIsPast = isTimePast(formData.date, formData.start_time);
    const currentSlot = availableSlots.find(s => s.time === formData.start_time);
    const currentTimeUnavailable = !currentSlot || !currentSlot.available;

    if (currentTimeIsPast || currentTimeUnavailable) {
      const firstAvailable = availableSlots.find(slot => {
        return slot.available && !isTimePast(formData.date, slot.time);
      });

      if (firstAvailable) {
        setFormData(prev => {
          const newStartTime = firstAvailable.time;
          let newEndTime = prev.end_time;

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

    if (formData.end_time <= formData.start_time) {
      const firstAvailableAfterStart = availableSlots.find(slot => {
        return slot.time > formData.start_time && slot.available && !isTimePast(formData.date, slot.time);
      });

      if (firstAvailableAfterStart) {
        setFormData(prev => ({
          ...prev,
          end_time: firstAvailableAfterStart.time
        }));
      } else if (serviceDetails?.duration) {
        const durationMinutes = parseDuration(serviceDetails.duration);
        const calculatedEndTime = addMinutesToTime(formData.start_time, durationMinutes);
        setFormData(prev => ({
          ...prev,
          end_time: calculatedEndTime
        }));
      }
    }
  }, [formData.start_time, availableSlots, formData.date, serviceDetails]);

  const handleDurationPresetClick = (duration) => {
    setSelectedDuration(duration);
    const endTime = addMinutesToTime(formData.start_time, duration);
    setFormData(prev => ({ ...prev, end_time: endTime }));
  };

  const handleStartTimeChange = (startTime) => {
    setFormData(prev => ({ ...prev, start_time: startTime }));
    const endTime = addMinutesToTime(startTime, selectedDuration);
    setFormData(prev => ({ ...prev, end_time: endTime }));
  };

  const handleEndTimeChange = (endTime) => {
    setFormData(prev => ({ ...prev, end_time: endTime }));
    const duration = calculateDuration(formData.start_time, endTime);
    if (duration > 0) {
      setSelectedDuration(duration);
    }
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

  const handleMarkTentative = async () => {
    if (!booking) return;

    if (bookingIsPast) {
      alert("Cannot modify a booking that has already ended.");
      return;
    }

    setActionLoading("Mark Tentative");

    try {
      const response = await fetch(`${DO_BASE_URL}/bookings/updateBooking`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: booking.id,
          is_temporary: true
        }),
      });

      if (!response.ok) throw new Error("Failed to mark booking as tentative");

      setSuccess(true);
      setTimeout(() => {
        onSave && onSave();
      }, 1500);
    } catch (error) {
      console.error("Error marking tentative:", error);
      setError(`Failed to mark booking as tentative: ${error.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmBooking = async () => {
    if (!booking) return;

    if (bookingIsPast) {
      alert("Cannot modify a booking that has already ended.");
      return;
    }

    setActionLoading("Confirm");

    try {
      const response = await fetch(`${DO_BASE_URL}/bookings/updateBooking`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: booking.id,
          is_temporary: false
        }),
      });

      if (!response.ok) throw new Error("Failed to confirm booking");

      setSuccess(true);
      setTimeout(() => {
        onSave && onSave();
      }, 1500);
    } catch (error) {
      console.error("Error confirming booking:", error);
      setError(`Failed to confirm booking: ${error.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelBooking = async () => {
    if (!booking) return;

    if (bookingIsPast) {
      alert("Cannot cancel a booking that has already ended.");
      return;
    }

    setActionLoading("Cancel");

    try {
      const response = await fetch(`${DO_BASE_URL}/bookings/updateBooking`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: booking.id,
          is_canceled: true
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to cancel booking");
      }

      setSuccess(true);
      setTimeout(() => {
        onSave && onSave();
      }, 1500);
    } catch (error) {
      console.error("Error cancelling booking:", error);
      setError(`Failed to cancel booking: ${error.message}`);
    } finally {
      setActionLoading(null);
      setShowCancelConfirmModal(false);
    }
  };

  const handleUpdateNotes = async (mongoId) => {
    if (!mongoId) {
      console.error('No mongo_id available for updating notes');
      return false;
    }

    try {
      const response = await fetch(
        `${API_BASE_URL}/booking/${mongoId}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: formData.notes.trim() }),
        }
      );

      if (!response.ok) {
        console.error('Failed to update notes');
        return false;
      }

      const result = await response.json();
      console.log('Notes updated successfully:', result);
      return true;
    } catch (error) {
      console.error('Error updating notes:', error);
      return false;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    if (booking && bookingIsPast) {
      setError('Past bookings cannot be edited.');
      return;
    }

    if (bookingType === 'team' && !selectedTeam) {
      setError('Please select a team before saving.');
      return;
    }

    if (bookingType === 'individual' && !formData.customer_id) {
      setError('Please select a customer before saving.');
      return;
    }

    // Client-side duration validation
    if (serviceDetails && !booking) {  // Only validate for new bookings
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

    // Check if start time is available (only for new bookings)
    if (!booking) {
      const startSlot = availableSlots.find(s => s.time === formData.start_time);
      if (startSlot && !startSlot.available) {
        setError('Selected start time is not available. This time slot is already booked or tentatively booked.');
        return;
      }

      // Check if end time is available
      const endSlot = availableSlots.find(s => s.time === formData.end_time);
      if (endSlot && !endSlot.available) {
        setError('Selected end time is not available. This time slot is already booked or tentatively booked.');
        return;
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
          setError('One or more time slots in your selected range are already booked or tentatively booked. Please select a different time.');
          return;
        }
      }
    }

    setLoading(true);

    try {
      const selectedLocation = locations.find(loc => loc.id === formData.location_id) || {
        id: '05e140cc-75a3-4ecf-af3d-f6a07134b139',
        name: 'Hong Kong',
        time_zone: 'Asia/Hong_Kong'
      };
      const timezone = selectedLocation?.time_zone || 'Asia/Hong_Kong';

      const starts_at = `${formData.date}T${formData.start_time}:00+08:00`;
      const ends_at = `${formData.date}T${formData.end_time}:00+08:00`;

      let customerName = '';
      let customerEmail = '';

      if (bookingType === 'team') {
        // For team bookings, use the team name as customer_name
        customerName = selectedTeam?.name || 'Team Booking';
        customerEmail = loggedInUser?.email || `${(selectedTeam?.name || 'team').toLowerCase().replace(/\s+/g, '')}@team-booking.local`;
      } else {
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
        service_id: formData.service_id || 'default-service-id',
        location_id: formData.location_id,
        starts_at,
        ends_at,
        price: parseFloat(formData.price).toFixed(3),
        customer_id: customerEmail,
        customer_name: customerName,
        is_temporary: false,
        booking_type: bookingType,
        notes: formData.notes.trim()
      };

      if (bookingType === 'team' && selectedTeam) {
        bookingData.team_members = (selectedTeam.members || []).map(member => {
          const memberName = typeof member === 'string'
            ? member
            : member?.username || member?.name || member?.email?.split('@')[0];
          const memberEmail = typeof member === 'string' ? '' : member?.email;

          const matchedCustomer = customers.find(c =>
            c.name === memberName ||
            c.email === memberEmail ||
            (memberName && c.email?.split('@')[0] === memberName)
          );

          return {
            name: matchedCustomer?.name || memberName || selectedTeam.name,
            email: matchedCustomer?.email || memberEmail || ''
          };
        });

        bookingData.metadata = {
          team_id: selectedTeam._id,
          team_name: selectedTeam.name
        };
      }

      if (booking) {
        // UPDATING EXISTING BOOKING
        const token = await fetchDOToken();
        const response = await fetch(`${DO_BASE_URL}/bookings/updateBooking`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            ...bookingData,
            booking_id: booking.id
          })
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ message: 'Failed to update booking' }));
          const userMessage = parseBookingError(errorData, serviceDetails, formData);
          throw new Error(userMessage);
        }

        // Update notes in MongoDB separately using PUT
        if (formData.mongo_id) {
          await handleUpdateNotes(formData.mongo_id);
        }

        setSuccess(true);
        setTimeout(() => {
          setSuccess(false);
        }, 3000);
        setTimeout(() => {
          onSave && onSave();
        }, 1500);
      } else {
        // CREATING NEW BOOKING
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
          const errorData = await response.json().catch(() => ({ message: 'Failed to create booking' }));
          const userMessage = parseBookingError(errorData, serviceDetails, formData);
          throw new Error(userMessage);
        }

        // Extract mongo_id from response for future updates
        const responseData = await response.json();
        const newMongoId = responseData?.mongoId?._id || responseData?._id;
        if (newMongoId) {
          setFormData(prev => ({ ...prev, mongo_id: newMongoId }));
        }

        setSuccess(true);
        setTimeout(() => {
          setSuccess(false);
        }, 3000);
        setTimeout(() => {
          onSave && onSave();
        }, 1500);
      }
    } catch (err) {
      setError(err.message || 'Failed to save booking');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = () => {
    if (!booking) return;
    setShowDeleteConfirmModal(true);
  };

  const confirmDelete = async () => {
    if (!booking) return;

    try {
      setLoading(true);
      setShowDeleteConfirmModal(false);

      const response = await fetch(`${DO_BASE_URL}/bookings/deleteBooking/${booking.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' }
      });

      if (!response.ok) throw new Error('Failed to delete booking');

      onDelete && onDelete();
      // Don't call onClose() - let the parent handle collapsing the panel
    } catch (err) {
      setError(err.message || 'Failed to delete booking');
    } finally {
      setLoading(false);
    }
  };

  const selectedLocation = locations.find(loc => loc.id === formData.location_id) || {
    id: '05e140cc-75a3-4ecf-af3d-f6a07134b139',
    name: 'Hong Kong',
    time_zone: 'Asia/Hong_Kong'
  };
  const currentDuration = calculateDuration(formData.start_time, formData.end_time);

  const isDateDisabled = (dateString) => {
    if (validDates.length === 0) return false;
    return !validDates.includes(dateString);
  };

  return (
    <div className={`absolute top-0 right-0 bottom-0 bg-white shadow-xl flex flex-col z-40 border-l border-gray-200 transition-all duration-300 ${isCollapsed ? 'w-[50px]' : 'w-96'}`}>
      {/* Collapse/Expand Toggle Button */}
      <button
        onClick={onToggleCollapse}
        className="absolute left-0 top-4 -translate-x-full bg-white border border-gray-200 rounded-l-md p-2 hover:bg-gray-50 z-50 shadow-md"
        aria-label={isCollapsed ? "Expand panel" : "Collapse panel"}
      >
        {isCollapsed ? (
          <ChevronLeft className="w-4 h-4 text-gray-600" />
        ) : (
          <ChevronRight className="w-4 h-4 text-gray-600" />
        )}
      </button>

      {/* Panel Content - Hidden when collapsed */}
      {!isCollapsed && (
        <>
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900" style={{ fontFamily: 'Inter' }}>
              {booking ? 'Edit Booking' : 'Create Booking'}
            </h2>
            <div className="flex items-center gap-2">
              {booking && (
                <button
                  onClick={() => onNewBooking && onNewBooking()}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                  aria-label="New booking"
                  title="Create new booking"
                >
                  <Plus className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-md text-sm text-green-700 flex items-start gap-2">
                <svg className="w-4 h-4 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>{booking ? 'Booking updated successfully!' : 'Booking created successfully!'}</span>
              </div>
            )}

            {booking && bookingIsPast && (
              <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md text-sm text-yellow-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>This is a past booking and cannot be edited.</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                  Booking type
                </label>
                <select
                  value={bookingType}
                  onChange={(e) => {
                    const value = e.target.value;
                    setBookingType(value);
                    setError('');
                    if (value === 'individual') {
                      setSelectedTeam(null);
                    } else {
                      setFormData(prev => ({
                        ...prev,
                        customer_id: '',
                        customer_name: ''
                      }));
                    }
                  }}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  style={{ fontFamily: 'Inter' }}
                >
                  <option value="individual">Individual</option>
                  <option value="team">Team</option>
                </select>
              </div>

              {bookingType === 'individual' ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                    Customer
                  </label>
                  <select
                    value={formData.customer_id}
                    onChange={(e) => {
                      const customer = customers.find(c => c.id === e.target.value);
                      setFormData(prev => ({
                        ...prev,
                        customer_id: e.target.value,
                        customer_name: customer?.name || ''
                      }));
                    }}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    style={{ fontFamily: 'Inter' }}
                    required={bookingType === 'individual'}
                  >
                    <option value="">Select Customer</option>
                    {customers.map(customer => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name} {customer.email && `(${customer.email})`}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2" style={{ fontFamily: 'Inter' }}>
                    <User className="w-4 h-4 text-gray-500" />
                    Team
                  </label>
                  <select
                    value={selectedTeam?._id || ''}
                    onChange={(e) => {
                      const team = teams.find(t => t._id === e.target.value);
                      setSelectedTeam(team || null);
                    }}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    style={{ fontFamily: 'Inter' }}
                    required={bookingType === 'team'}
                    disabled={loadingTeams}
                  >
                    <option value="">{loadingTeams ? 'Loading teams...' : 'Select Team'}</option>
                    {teams.map(team => (
                      <option key={team._id} value={team._id}>
                        {team.name} {team.members?.length ? `(${team.members.length} members)` : ''}
                      </option>
                    ))}
                  </select>
                  {selectedTeam && (
                    <div className="mt-2 text-xs text-gray-600">
                      <strong>Members:</strong>{' '}
                      {selectedTeam.members?.map(member => {
                        const memberName = typeof member === 'string'
                          ? member
                          : member?.username || member?.name || member?.email?.split('@')[0];
                        const matchedCustomer = customers.find(c =>
                          c.name === memberName ||
                          (memberName && c.email?.split('@')[0] === memberName) ||
                          c.email === (typeof member === 'string' ? '' : member?.email)
                        );
                        return matchedCustomer?.name || memberName;
                      }).join(', ') || 'No members listed'}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                  Location
                </label>
                <select
                  value={formData.location_id}
                  onChange={(e) => setFormData(prev => ({ ...prev, location_id: e.target.value }))}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-gray-50 cursor-not-allowed"
                  style={{ fontFamily: 'Inter' }}
                  required
                  disabled
                >
                  <option value="05e140cc-75a3-4ecf-af3d-f6a07134b139">
                    CUHK InnoPort
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                  Resource
                </label>
                <select
                  value={formData.resource_id}
                  onChange={(e) => setFormData(prev => ({ ...prev, resource_id: e.target.value }))}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  style={{ fontFamily: 'Inter' }}
                  required
                >
                  <option value="">Select Resource</option>
                  {resources.map(resource => (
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

              {durationPresets.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                    Duration
                  </label>
                  <div className="flex gap-2 flex-wrap">
                    {durationPresets.map(preset => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => handleDurationPresetClick(preset.value)}
                        className={`px-3 py-2 text-xs rounded-full border transition-colors ${selectedDuration === preset.value
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                          }`}
                        style={{ fontFamily: 'Inter' }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center text-2xl font-bold text-gray-900" style={{ fontFamily: 'Inter' }}>
                    {formatTime12Hour(formData.start_time)}
                  </div>
                  <div className="text-gray-400">→</div>
                  <div className="flex items-center text-2xl font-bold text-gray-900" style={{ fontFamily: 'Inter' }}>
                    {formatTime12Hour(formData.end_time)}
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-1 text-gray-600">
                    <Globe className="w-4 h-4" />
                    <span style={{ fontFamily: 'Inter' }}>
                      {getTimezoneOffset(selectedLocation?.time_zone || 'Asia/Hong_Kong')} {selectedLocation?.name || 'Hong Kong'}
                    </span>
                  </div>
                  <span className="text-gray-500" style={{ fontFamily: 'Inter' }}>
                    {formatDuration(currentDuration)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                  Date
                </label>
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData(prev => ({ ...prev, date: e.target.value }))}
                  min={new Date().toISOString().split('T')[0]}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  style={{ fontFamily: 'Inter' }}
                  required
                />
                {validDates.length > 0 && isDateDisabled(formData.date) && (
                  <p className="text-xs text-red-600 mt-1">This date is not available for the selected resource</p>
                )}

              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                    Start time {loadingSlots && <span className="text-xs text-gray-500">(Loading...)</span>}
                  </label>
                  <button
                    type="button"
                    onClick={() => setActiveTimePicker(activeTimePicker === 'start' ? null : 'start')}
                    disabled={loadingSlots || !formData.resource_id || !formData.date}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-500 hover:bg-gray-50 text-left font-medium focus:ring-2 focus:ring-blue-500 focus:border-blue-500 flex items-center justify-between disabled:opacity-50"
                  >
                    <span>{formatTime12Hour(formData.start_time)}</span>
                    <Clock className="w-4 h-4 text-gray-400" />
                  </button>
                  {activeTimePicker === 'start' && (
                    <div className="absolute left-0 right-0 z-50">
                      <TimePickerInline
                        value={formData.start_time}
                        onChange={(time) => {
                          handleStartTimeChange(time);
                          setActiveTimePicker(null);
                        }}
                        onClose={() => setActiveTimePicker(null)}
                        availableSlots={availableSlots}
                        scheduleBlocks={scheduleBlocks}
                        selectedDate={formData.date}
                        interval={serviceDetails?.bookable_interval ? parseDuration(serviceDetails.bookable_interval) : (serviceDetails?.duration_step ? parseDuration(serviceDetails.duration_step) : 15)}
                      />
                    </div>
                  )}
                </div>

                <div className="relative">
                  <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                    End time
                  </label>
                  <button
                    type="button"
                    onClick={() => setActiveTimePicker(activeTimePicker === 'end' ? null : 'end')}
                    disabled={loadingSlots || !formData.resource_id || !formData.date}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-500 hover:bg-gray-50 text-left font-medium focus:ring-2 focus:ring-blue-500 focus:border-blue-500 flex items-center justify-between disabled:opacity-50"
                  >
                    <span>{formatTime12Hour(formData.end_time)}</span>
                    <Clock className="w-4 h-4 text-gray-400" />
                  </button>
                  {activeTimePicker === 'end' && (
                    <div className="absolute left-0 right-0 z-50">
                      <TimePickerInline
                        value={formData.end_time}
                        onChange={(time) => {
                          handleEndTimeChange(time);
                          setActiveTimePicker(null);
                        }}
                        onClose={() => setActiveTimePicker(null)}
                        availableSlots={availableSlots}
                        scheduleBlocks={scheduleBlocks}
                        selectedDate={formData.date}
                        startTime={formData.start_time}
                        interval={serviceDetails?.bookable_interval ? parseDuration(serviceDetails.bookable_interval) : (serviceDetails?.duration_step ? parseDuration(serviceDetails.duration_step) : 15)}
                      />
                    </div>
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


              {/* Note/Remarks Section */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2" style={{ fontFamily: 'Inter' }}>
                  Note / Remarks
                </label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Add any notes or remarks for this booking..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
                  style={{ fontFamily: 'Inter', minHeight: '80px' }}
                  rows={3}
                />

              </div>

              {/* Action Buttons Section - Only show for existing bookings */}
              {booking && !bookingIsPast && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-3" style={{ fontFamily: 'Inter' }}>
                    Action
                  </h3>
                  <div className="flex gap-3">
                    {!booking.is_temporary ? (
                      <button
                        type="button"
                        onClick={handleMarkTentative}
                        disabled={actionLoading === "Mark Tentative" || booking.is_canceled}
                        className="px-4 py-1.5 text-sm font-medium border border-gray-500 text-gray-700 bg-white rounded transition-all duration-120 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        style={{ fontFamily: 'Inter' }}
                      >
                        {actionLoading === "Mark Tentative" ? "Updating..." : "Mark Tentative"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleConfirmBooking}
                        disabled={actionLoading === "Confirm" || booking.is_canceled}
                        className="px-4 py-1.5 text-sm font-medium border border-green-600 text-green-600 bg-white rounded transition-all duration-120 hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-green-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        style={{ fontFamily: 'Inter' }}
                      >
                        {actionLoading === "Confirm" ? "Confirming..." : "Confirm Booking"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowCancelConfirmModal(true)}
                      disabled={actionLoading === "Cancel" || booking.is_canceled}
                      className="px-4 py-1.5 text-sm font-medium border border-red-500 text-red-500 bg-white rounded transition-all duration-120 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{ fontFamily: 'Inter' }}
                    >
                      {actionLoading === "Cancel" ? "Canceling..." : "Cancel Booking"}
                    </button>
                  </div>
                </div>
              )}


            </form>

          </div>

          <div className="px-6 py-4 border-t border-gray-200 flex gap-3">
            {booking && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={loading || success}
                className="px-4 py-2 text-sm font-medium text-red-600 border border-red-300 rounded-md hover:bg-red-50 disabled:opacity-50"
                style={{ fontFamily: 'Inter' }}
              >
                Delete
              </button>
            )}
            <div className="flex-1" />
            <button
              type="submit"
              onClick={handleSubmit}
              disabled={loading || success || (booking && bookingIsPast)}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ fontFamily: 'Inter' }}
            >
              {booking && bookingIsPast
                ? 'Editing disabled'
                : success
                  ? (
                    <span className="flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      Saved!
                    </span>
                  )
                  : loading
                    ? 'Saving...'
                    : 'Save'}
            </button>
          </div>
        </>
      )}

      {/* Cancel Booking Confirmation Modal */}
      {showCancelConfirmModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-lg p-6 max-w-sm w-full mx-4 shadow-xl">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4">
                <AlertCircle className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2" style={{ fontFamily: 'Inter' }}>
                Cancel Booking
              </h3>
              <p className="text-sm text-gray-600 mb-6" style={{ fontFamily: 'Inter' }}>
                Are you sure you want to cancel this booking? This action cannot be undone.
              </p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => setShowCancelConfirmModal(false)}
                  className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                  style={{ fontFamily: 'Inter' }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleCancelBooking}
                  className="flex-1 px-4 py-2 text-sm font-medium text-white bg-[#EF4444] border border-transparent rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ fontFamily: 'Inter' }}
                >
                  Confirm Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Booking Confirmation Modal */}
      {showDeleteConfirmModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-sm w-full mx-4 shadow-xl">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4">
                <AlertCircle className="w-6 h-6 text-red-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Delete Booking
              </h3>
              <p className="text-sm text-gray-600 mb-6">
                Are you sure you want to delete this booking? This action cannot be undone.
              </p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => setShowDeleteConfirmModal(false)}
                  className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  disabled={loading}
                  className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 border border-transparent rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? "Deleting..." : "Confirm Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}