import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import {
  ChevronLeft,
  User,
  Users,
  AlertCircle,
  Clock,
  CheckCircle,
  X,
  Download,
  Send,
  Mail,
} from "lucide-react";
import jsPDF from "jspdf";

const API_BASE_URL = "https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/bookings";
const LEGACY_BASE_URL = "https://njs-01.optimuslab.space/booking_system";

// Utility function to format category names
function formatCategoryName(categoryName) {
  if (!categoryName) return 'Resource';
  return categoryName.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// Parse ISO duration to minutes
function parseDuration(duration) {
  if (!duration) return 15;
  const match = duration.match(/PT(\d+H)?(\d+M)?/);
  if (!match) return 15;
  const hours = match[1] ? parseInt(match[1]) : 0;
  const minutes = match[2] ? parseInt(match[2]) : 0;
  return hours * 60 + minutes;
}

// Get current Hong Kong time
function getHongKongTime() {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Hong_Kong" })
  );
}

// Check if a time is in the past relative to HK time
function isTimePast(dateString, timeString) {
  const selectedDate = new Date(dateString);
  const hkNow = getHongKongTime();

  const selectedDateOnly = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate()
  );
  const todayOnly = new Date(
    hkNow.getFullYear(),
    hkNow.getMonth(),
    hkNow.getDate()
  );

  if (selectedDateOnly < todayOnly) return true;
  if (selectedDateOnly > todayOnly) return false;

  const [hours, minutes] = timeString.split(":").map(Number);
  const timeInMinutes = hours * 60 + minutes;
  const nowInMinutes = hkNow.getHours() * 60 + hkNow.getMinutes();

  return timeInMinutes <= nowInMinutes;
}

// Fetch Auth0 users and create a mapping
const fetchAuth0Users = async () => {
  try {
    const config = {
      domain: "bms-optimus.us.auth0.com",
      audience: "https://bms-optimus.us.auth0.com/api/v2/",
      clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
      clientSecret:
        "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r",
    };

    const tokenResp = await fetch(`https://${config.domain}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        audience: config.audience,
        grant_type: "client_credentials",
        scope: "read:users",
      }),
    });

    if (!tokenResp.ok) return new Map();

    const { access_token } = await tokenResp.json();
    const allUsersResp = await fetch(`${config.audience}users`, {
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json",
      },
    });

    if (!allUsersResp.ok) return new Map();

    const allUsers = await allUsersResp.json();

    // Create a map: email -> username
    const userMap = new Map();
    allUsers.forEach((user) => {
      const username =
        user.user_metadata?.username ||
        user.username ||
        user.email?.split("@")[0] ||
        "User";
      userMap.set(user.email, username);
    });

    return userMap;
  } catch (error) {
    console.error("Error fetching Auth0 users:", error);
    return new Map();
  }
};

// Toast Notification Component
function Toast({ message, type = "success", onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const bgColor = type === "success" ? "bg-[#79C485]" : "bg-[#db6969]";
  const Icon = type === "success" ? CheckCircle : AlertCircle;

  return (
    <div
      className={`fixed top-4 right-4 z-50 ${bgColor} text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 min-w-80`}
      style={{ animation: "slideInRight 0.3s ease-out" }}
    >
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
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

// Add this component before the BookingDetail function
function TimePickerInline({
  value,
  onChange,
  onClose,
  availableSlots = [],
  scheduleBlocks = [],
  selectedDate,
  startTime,
  minDuration = 15,
  maxDuration = 480,
  interval = 15,
}) {
  // Get the weekday for the selected date
  const getWeekdayForDate = () => {
    if (!selectedDate) return null;
    const date = new Date(selectedDate);
    return date.toLocaleDateString("en-US", { weekday: "long" }).toLowerCase();
  };

  const weekday = getWeekdayForDate();

  // Get schedule blocks for the selected weekday
  const getDayScheduleBlocks = () => {
    if (!weekday || !scheduleBlocks || scheduleBlocks.length === 0) return [];
    return scheduleBlocks.filter((block) => block.weekday === weekday);
  };

  const dayBlocks = getDayScheduleBlocks();

  // Generate all possible time slots based on schedule blocks
  const generateTimeSlotsFromSchedule = () => {
    if (dayBlocks.length === 0) return [];

    const slots = [];
    dayBlocks.forEach((block) => {
      const [startHour, startMin] = block.start_time.split(":").map(Number);
      const [endHour, endMin] = block.end_time.split(":").map(Number);
      const blockStart = startHour * 60 + startMin;
      const blockEnd = endHour * 60 + endMin;

      for (let time = blockStart; time < blockEnd; time += interval) {
        const hour = Math.floor(time / 60);
        const minute = time % 60;
        const timeStr = `${hour.toString().padStart(2, "0")}:${minute
          .toString()
          .padStart(2, "0")}`;

        // Check if this time is in the past
        const isPast = isTimePast(selectedDate, timeStr);

        // If startTime is provided (for end time picker), filter out times <= startTime
        const isBeforeStartTime = startTime && timeStr <= startTime;

        // Check if this slot is booked
        const slot = availableSlots.find((s) => s.time === timeStr);
        const isAvailable = slot ? slot.available : true;

        slots.push({
          time: timeStr,
          available: isAvailable && !isPast && !isBeforeStartTime,
          isPast: isPast || isBeforeStartTime,
          isBooked: slot ? !slot.available : false,
        });
      }
    });

    return slots;
  };

  const timeSlots = generateTimeSlotsFromSchedule();

  // Get unique hours and minutes from time slots
  const getAvailableHoursAndMinutes = () => {
    if (timeSlots.length === 0) {
      return {
        hours: [],
        minutes: [],
        availableByHourAndMinute: {},
      };
    }

    const hoursSet = new Set();
    const minutesSet = new Set();
    const availableByHourAndMinute = {};

    timeSlots.forEach((slot) => {
      const [h, m] = slot.time.split(":").map(Number);
      hoursSet.add(h);
      minutesSet.add(m);

      if (!availableByHourAndMinute[h]) {
        availableByHourAndMinute[h] = { minutes: new Set(), slots: [] };
      }
      availableByHourAndMinute[h].minutes.add(m);
      availableByHourAndMinute[h].slots.push(slot);
    });

    return {
      hours: Array.from(hoursSet).sort((a, b) => a - b),
      minutes: Array.from(minutesSet).sort((a, b) => a - b),
      availableByHourAndMinute,
    };
  };

  const {
    hours: availableHours24,
    minutes: availableMinutes,
    availableByHourAndMinute,
  } = getAvailableHoursAndMinutes();

  // Convert 24h to 12h format with periods
  const getHours12WithPeriods = () => {
    const result = { AM: [], PM: [] };

    availableHours24.forEach((h24) => {
      const period = h24 >= 12 ? "PM" : "AM";
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      result[period].push({ h24, h12 });
    });

    // Sort correctly: 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11
    const sortHours = (hours) => {
      return hours.sort((a, b) => {
        if (a.h12 === 12) return -1;
        if (b.h12 === 12) return 1;
        return a.h12 - b.h12;
      });
    };

    const sortedAM = sortHours(result.AM);
    const sortedPM = sortHours(result.PM);

    return {
      AM: sortedAM.map((h) => h.h12),
      PM: sortedPM.map((h) => h.h12),
      availablePeriods: []
        .concat(result.AM.length > 0 ? ["AM"] : [])
        .concat(result.PM.length > 0 ? ["PM"] : []),
    };
  };

  const {
    AM: hoursAM,
    PM: hoursPM,
    availablePeriods,
  } = getHours12WithPeriods();

  const [hour, setHour] = useState(() => {
    const [h] = value.split(":").map(Number);
    return h % 12 === 0 ? 12 : h % 12;
  });
  const [minute, setMinute] = useState(() => {
    const [, m] = value.split(":").map(Number);
    return Math.round(m / interval) * interval;
  });
  const [period, setPeriod] = useState(() => {
    const [h] = value.split(":").map(Number);
    return h >= 12 ? "PM" : "AM";
  });

  const hourRef = useRef(null);
  const minuteRef = useRef(null);
  const periodRef = useRef(null);

  // Update internal state when value prop changes
  useEffect(() => {
    const [h] = value.split(":").map(Number);
    const [, m] = value.split(":").map(Number);

    setHour(h % 12 === 0 ? 12 : h % 12);
    setMinute(Math.round(m / interval) * interval);
    setPeriod(h >= 12 ? "PM" : "AM");
  }, [value, interval]);

  // Get hours for current period
  const hoursForPeriod = period === "AM" ? hoursAM : hoursPM;

  // Convert 12h hour + period to 24h hour
  const convertTo24Hour = (h12, p) => {
    let h24 = h12;
    if (p === "PM" && h12 !== 12) h24 = h12 + 12;
    if (p === "AM" && h12 === 12) h24 = 0;
    return h24;
  };

  // Get minutes available for the selected hour
  const getMinutesForHour = () => {
    const h24 = convertTo24Hour(hour, period);

    if (availableByHourAndMinute[h24]) {
      return Array.from(availableByHourAndMinute[h24].minutes).sort(
        (a, b) => a - b
      );
    }
    return [];
  };

  const minutesForHour = getMinutesForHour();

  // Check if a specific time is available, past, or booked
  const getTimeStatus = (h, m, p) => {
    const h24 = convertTo24Hour(h, p);
    const timeStr = `${h24.toString().padStart(2, "0")}:${m
      .toString()
      .padStart(2, "0")}`;
    const slot = timeSlots.find((s) => s.time === timeStr);

    return {
      available: slot ? slot.available : false,
      isPast: slot ? slot.isPast : false,
      isBooked: slot ? slot.isBooked : false,
    };
  };

  // Update minutes when hour or period changes
  useEffect(() => {
    const newMinutesForHour = getMinutesForHour();
    if (newMinutesForHour.length > 0 && !newMinutesForHour.includes(minute)) {
      setMinute(newMinutesForHour[0]);
    }
  }, [hour, period]);

  // AUTO-SELECT FIRST AVAILABLE TIME FOR END TIME PICKER
  useEffect(() => {
    // Only run for end time picker (when startTime is provided)
    if (!startTime) return;

    // Check if current selected time is valid
    const h24 = convertTo24Hour(hour, period);
    const currentTimeStr = `${h24.toString().padStart(2, "0")}:${minute
      .toString()
      .padStart(2, "0")}`;
    const currentSlot = timeSlots.find((s) => s.time === currentTimeStr);

    // If current time is before start time or unavailable, find first available time
    if (currentTimeStr <= startTime || !currentSlot || !currentSlot.available) {
      // Find first available time after startTime
      const firstAvailableAfterStart = timeSlots.find((slot) => {
        return slot.time > startTime && slot.available;
      });

      if (firstAvailableAfterStart) {
        const [newH, newM] = firstAvailableAfterStart.time
          .split(":")
          .map(Number);
        const newH12 = newH % 12 === 0 ? 12 : newH % 12;
        const newPeriod = newH >= 12 ? "PM" : "AM";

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
  }, [period, hour, minute]);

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
      alert("Cannot book a time in the past.");
      return;
    }

    if (status.isBooked) {
      alert("This time slot is already booked. Please select another time.");
      return;
    }

    if (!status.available) {
      alert("This time slot is not available. Please select another time.");
      return;
    }

    const h24 = convertTo24Hour(hour, period);
    const timeStr = `${h24.toString().padStart(2, "0")}:${minute
      .toString()
      .padStart(2, "0")}`;
    onChange(timeStr);
    onClose();
  };

  // Show message if no available slots
  if (timeSlots.length === 0 || availableHours24.length === 0) {
    return (
      <div className="absolute z-50 bg-white border border-gray-200 rounded-lg shadow-lg p-6 mt-2">
        <div className="text-center py-8">
          <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p className="text-sm text-gray-600">
            No available time slots for this date
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {weekday
              ? `This resource is not available on ${weekday}s`
              : "Please select a different date"}
          </p>
        </div>
        <div className="flex gap-2 pt-4 border-t border-gray-200 mt-4">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 px-3 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute z-50 bg-white border border-gray-200 rounded-lg shadow-lg p-6 mt-2">
      <div className="flex justify-center gap-16 mb-4">
        <div className="w-16 text-center">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
            AM/PM
          </p>
        </div>
        <div className="w-16 text-center">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
            Hour
          </p>
        </div>
        <div className="w-16 text-center">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
            Minute
          </p>
        </div>
      </div>

      <div className="flex justify-center gap-16 mb-6">
        <div
          className="w-16 h-44 overflow-y-scroll"
          ref={periodRef}
          onScroll={() => handleScroll(periodRef, availablePeriods, setPeriod)}
          style={{ scrollBehavior: "smooth", scrollbarWidth: "none" }}
        >
          {availablePeriods.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() =>
                handleItemClick(availablePeriods, p, setPeriod, periodRef)
              }
              className={`w-full h-11 flex items-center justify-center text-base font-semibold rounded transition-all ${period === p
                ? "bg-blue-100 text-blue-600"
                : "text-gray-400 hover:text-gray-500"
                }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div
          className="w-16 h-44 overflow-y-scroll"
          ref={hourRef}
          onScroll={() => handleScroll(hourRef, hoursForPeriod, setHour)}
          style={{ scrollBehavior: "smooth", scrollbarWidth: "none" }}
        >
          {hoursForPeriod.length === 0 ? (
            <div className="text-center py-4 text-xs text-gray-400">
              No hours
            </div>
          ) : (
            hoursForPeriod.map((h) => {
              const h24 = convertTo24Hour(h, period);
              const hourData = availableByHourAndMinute[h24];
              const hasAvailableSlots =
                hourData && hourData.slots.some((s) => s.available);

              return (
                <button
                  key={h}
                  type="button"
                  onClick={() =>
                    handleItemClick(hoursForPeriod, h, setHour, hourRef)
                  }
                  disabled={!hasAvailableSlots}
                  className={`w-full h-11 flex items-center justify-center text-base font-semibold rounded transition-all ${hour === h
                    ? "bg-blue-100 text-blue-600"
                    : !hasAvailableSlots
                      ? "text-gray-300 cursor-not-allowed"
                      : "text-gray-400 hover:text-gray-500"
                    }`}
                >
                  {h.toString().padStart(2, "0")}
                </button>
              );
            })
          )}
        </div>

        <div
          className="w-16 h-44 overflow-y-scroll"
          ref={minuteRef}
          onScroll={() => handleScroll(minuteRef, minutesForHour, setMinute)}
          style={{ scrollBehavior: "smooth", scrollbarWidth: "none" }}
        >
          {minutesForHour.length === 0 ? (
            <div className="text-center py-4 text-xs text-gray-400">
              No minutes
            </div>
          ) : (
            minutesForHour.map((m) => {
              const status = getTimeStatus(hour, m, period);

              return (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    handleItemClick(minutesForHour, m, setMinute, minuteRef)
                  }
                  disabled={status.isPast || status.isBooked}
                  className={`w-full h-11 flex items-center justify-center text-base font-semibold rounded transition-all relative ${minute === m
                    ? "bg-blue-100 text-blue-600"
                    : status.isPast
                      ? "text-gray-300 cursor-not-allowed"
                      : status.isBooked
                        ? "text-red-300 cursor-not-allowed"
                        : "text-gray-400 hover:text-gray-500"
                    }`}
                >
                  <span className={status.isBooked ? "line-through" : ""}>
                    {m.toString().padStart(2, "0")}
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
        <button
          type="button"
          onClick={onClose}
          className="flex-1 px-3 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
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
          className="flex-1 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Confirm
        </button>
      </div>
    </div>
  );
}

function BookingDetailsSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="flex items-start gap-6 mb-8">
        <div className="w-16 h-16 bg-gray-300 rounded-lg"></div>
        <div className="flex-1">
          <div className="h-6 bg-gray-300 rounded mb-2 w-3/4"></div>
          <div className="h-5 bg-gray-300 rounded w-1/2"></div>
        </div>
        <div className="w-20 h-4 bg-gray-300 rounded"></div>
      </div>

      <div className="grid grid-cols-3 gap-8">
        <div className="col-span-2 space-y-6">
          <div className="h-4 bg-gray-300 rounded w-20"></div>
          <div className="h-20 bg-gray-300 rounded"></div>
          <div className="h-4 bg-gray-300 rounded w-16"></div>
          <div className="flex gap-3">
            <div className="h-10 bg-gray-300 rounded w-24"></div>
            <div className="h-10 bg-gray-300 rounded w-32"></div>
          </div>
        </div>
        <div className="space-y-4">
          <div className="h-4 bg-gray-300 rounded w-24"></div>
          <div className="h-40 bg-gray-300 rounded"></div>
        </div>
      </div>
    </div>
  );
}

export default function BookingDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userMap, setUserMap] = useState(new Map());

  const [availableSlots, setAvailableSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [serviceDetails, setServiceDetails] = useState(null);
  const [activeTimePicker, setActiveTimePicker] = useState(null);

  const [availabilityBookings, setAvailabilityBookings] = useState([]);
  const [loadingAvailability, setLoadingAvailability] = useState(false);

  const [actionLoading, setActionLoading] = useState(null);

  const [toast, setToast] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
  };

  const closeToast = () => {
    setToast(null);
  };

  const [resourceSchedule, setResourceSchedule] = useState(null);
  const [timeInterval, setTimeInterval] = useState(15);

  // Editable booking fields
  const [editedStartTime, setEditedStartTime] = useState("");
  const [editedEndTime, setEditedEndTime] = useState("");
  const [editedDate, setEditedDate] = useState("");
  const [hasChanges, setHasChanges] = useState(false);

  // Share booking state
  const [allUsers, setAllUsers] = useState([]);
  const [selectedRecipients, setSelectedRecipients] = useState([]);
  const [isSendingShare, setIsSendingShare] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const [customEmail, setCustomEmail] = useState("");

  // Auth0 configuration (same as Customers.js)
  const auth0Config = {
    domain: "bms-optimus.us.auth0.com",
    clientId: "x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12",
    clientSecret: "xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r",
    audience: "https://bms-optimus.us.auth0.com/api/v2/",
  };

  const convertTo12Hour = (time24) => {
    if (!time24 || typeof time24 !== "string") return "--:-- --";
    const parts = time24.split(":");
    if (parts.length < 2) return "--:-- --";

    const [h, m] = parts.map(Number);
    if (isNaN(h) || isNaN(m)) return "--:-- --";

    const period = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12.toString().padStart(2, "0")}:${m
      .toString()
      .padStart(2, "0")} ${period}`;
  };

  const formatTime = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Hong_Kong",
    });
  };

  const formatTime24 = (dateString) => {
    if (!dateString) return '';
    // Parse time in Hong Kong timezone
    const date = new Date(dateString);
    const timeStr = date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Hong_Kong'
    });
    return timeStr;
  };

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "Asia/Hong_Kong",
    });
  };

  const formatShortDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-GB", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Hong_Kong",
    });
  };

  const formatDateForInput = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const calculateDuration = (start, end) => {
    if (!start || !end) return "N/A";
    const diff = new Date(end) - new Date(start);
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) {
      return minutes > 0 ? `${hours} hr ${minutes} min` : `${hours} hr`;
    }
    return `${minutes} min`;
  };

  const getStatus = (booking) => {
    if (booking.is_canceled) return "Cancelled";
    if (booking.is_temporary) return "Tentative";
    return "Confirmed";
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case "Confirmed":
        return { backgroundColor: "#79C485", color: "white" };
      case "Tentative":
        return { backgroundColor: "#EDB02D", color: "white" };
      case "Cancelled":
        return { backgroundColor: "#db6969", color: "white" };
      default:
        return { backgroundColor: "#EDB02D", color: "white" };
    }
  };

  // Check if booking is in the past
  const isBookingInPast = (booking) => {
    if (!booking || !booking.ends_at) return false;
    const now = new Date();
    const bookingEnd = new Date(booking.ends_at);
    return bookingEnd < now;
  };

  // Helper function to get hour in Hong Kong timezone
  const getHongKongHour = (dateString) => {
    if (!dateString) return 0;
    const date = new Date(dateString);
    const timeStr = date.toLocaleTimeString("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Hong_Kong",
    });
    return parseInt(timeStr.split(":")[0]);
  };

  // Helper function to get the weekday name for schedule matching
  const getWeekdayName = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const dayNames = [
      "sunday",
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
    ];
    return dayNames[date.getDay()];
  };

  // Export booking details to PDF
  const exportToPDF = () => {
    if (!booking) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    let yPosition = 20;

    // Title
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text("Booking Details", margin, yPosition);
    yPosition += 15;

    // Booking ID
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text(`Booking ID: ${booking.id || 'N/A'}`, margin, yPosition);
    yPosition += 10;

    // Line separator
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, yPosition, pageWidth - margin, yPosition);
    yPosition += 15;

    // Resource Information
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text("Resource Information", margin, yPosition);
    yPosition += 10;

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(`Resource Name: ${booking.resource?.name || 'Unknown'}`, margin + 5, yPosition);
    yPosition += 8;
    doc.text(`Category: ${formatCategoryName(booking.resource?.metadata?.category) || 'N/A'}`, margin + 5, yPosition);
    yPosition += 8;
    doc.text(`Capacity: ${booking.resource?.metadata?.capacity || booking.resource?.max_simultaneous_bookings || 1}`, margin + 5, yPosition);
    yPosition += 15;

    // Customer Information
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Customer Information", margin, yPosition);
    yPosition += 10;

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");

    // Determine customer name
    let email = booking.customer_id || booking.customer_name || booking.metadata?.customer_name;
    if (booking.customer_name && booking.customer_name.includes("@")) {
      email = booking.customer_name;
    }
    const customerName = email && userMap.has(email) ? userMap.get(email) : booking.metadata?.customer_name || booking.customer_name || "Unknown";

    doc.text(`Customer Name: ${customerName}`, margin + 5, yPosition);
    yPosition += 8;
    if (email) {
      doc.text(`Email: ${email}`, margin + 5, yPosition);
      yPosition += 8;
    }
    yPosition += 7;

    // Booking Details
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Booking Details", margin, yPosition);
    yPosition += 10;

    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text(`Date: ${formatDate(booking.starts_at)}`, margin + 5, yPosition);
    yPosition += 8;
    doc.text(`Start Time: ${formatTime(booking.starts_at)}`, margin + 5, yPosition);
    yPosition += 8;
    doc.text(`End Time: ${formatTime(booking.ends_at)}`, margin + 5, yPosition);
    yPosition += 8;
    doc.text(`Duration: ${calculateDuration(booking.starts_at, booking.ends_at)}`, margin + 5, yPosition);
    yPosition += 15;

    // Status Information
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("Status", margin, yPosition);
    yPosition += 10;

    const status = getStatus(booking);
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");

    // Set color based on status
    if (status === 'Confirmed') {
      doc.setTextColor(34, 197, 94); // Green
    } else if (status === 'Tentative') {
      doc.setTextColor(234, 179, 8); // Yellow
    } else if (status === 'Cancelled') {
      doc.setTextColor(239, 68, 68); // Red
    }

    doc.text(`Status: ${status}`, margin + 5, yPosition);
    doc.setTextColor(0, 0, 0); // Reset to black
    yPosition += 15;

    // Additional Information
    if (booking.metadata?.notes || booking.metadata?.special_requests) {
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text("Additional Information", margin, yPosition);
      yPosition += 10;

      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");

      if (booking.metadata?.notes) {
        doc.text(`Notes: ${booking.metadata.notes}`, margin + 5, yPosition);
        yPosition += 8;
      }

      if (booking.metadata?.special_requests) {
        doc.text(`Special Requests: ${booking.metadata.special_requests}`, margin + 5, yPosition);
        yPosition += 8;
      }
    }

    // Footer
    yPosition = doc.internal.pageSize.getHeight() - 15;
    doc.setFontSize(9);
    doc.setTextColor(150, 150, 150);
    doc.text(`Generated on ${new Date().toLocaleString()}`, margin, yPosition);

    // Save the PDF
    const fileName = `booking_${booking.id || 'details'}_${new Date().getTime()}.pdf`;
    doc.save(fileName);

    // Show success toast
    showToast('PDF exported successfully!', 'success');
  };

  // Validate email format
  const isValidEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  // Add custom email
  const handleAddCustomEmail = () => {
    const trimmedEmail = customEmail.trim();

    if (!trimmedEmail) {
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      showToast('Please enter a valid email address', 'error');
      return;
    }

    if (selectedRecipients.includes(trimmedEmail)) {
      showToast('This email is already added', 'error');
      return;
    }

    setSelectedRecipients([...selectedRecipients, trimmedEmail]);
    setCustomEmail('');
  };

  // Remove recipient
  const handleRemoveRecipient = (email) => {
    setSelectedRecipients(selectedRecipients.filter(e => e !== email));
  };

  // Fetch all users from Auth0
  const fetchAllUsers = async () => {
    try {
      // Get Auth0 management token
      const tokenResponse = await fetch(`https://${auth0Config.domain}/oauth/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: auth0Config.clientId,
          client_secret: auth0Config.clientSecret,
          audience: auth0Config.audience,
          grant_type: "client_credentials",
          scope: "read:users",
        }),
      });

      if (!tokenResponse.ok) {
        throw new Error('Failed to get Auth0 token');
      }

      const { access_token } = await tokenResponse.json();

      // Fetch all users
      const usersResponse = await fetch(`${auth0Config.audience}users`, {
        headers: {
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json",
        },
      });

      if (!usersResponse.ok) {
        throw new Error('Failed to fetch users');
      }

      const users = await usersResponse.json();

      // Format user data
      const formattedUsers = users.map(user => ({
        email: user.email,
        username: user.user_metadata?.username || user.username || user.email.split('@')[0],
        id: user.user_id
      }));

      setAllUsers(formattedUsers);
    } catch (error) {
      console.error('Error fetching users:', error);
      showToast('Failed to load users list', 'error');
    }
  };

  // Handle share booking
  const handleShareBooking = async () => {
    if (selectedRecipients.length === 0) {
      showToast('Please select at least one recipient', 'error');
      return;
    }

    if (!booking) {
      showToast('No booking data available', 'error');
      return;
    }

    setIsSendingShare(true);

    try {
      // Prepare booking data for each recipient
      const promises = selectedRecipients.map(async (recipientEmail) => {
        const shareData = {
          booking_id: booking.id,
          recipient_email: recipientEmail,
          sender_name: 'Admin',
          booking_details: {
            resource_name: booking.resource?.name || 'Unknown',
            customer_name: booking.customer_name || 'Unknown',
            starts_at: booking.starts_at,
            ends_at: booking.ends_at,
            status: getStatus(booking)
          }
        };

        // Call backend API (when available)
        const response = await fetch(`${API_BASE_URL}/shareBooking`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(shareData)
        });

        if (!response.ok) {
          // If endpoint doesn't exist yet (404 or 501)
          if (response.status === 404 || response.status === 501) {
            throw new Error('Backend endpoint not available');
          }
          throw new Error('Failed to share booking');
        }

        return await response.json();
      });

      // Wait for all requests to complete
      await Promise.all(promises);

      showToast(`Booking details sent to ${selectedRecipients.length} user(s)!`, 'success');

      // Reset form
      setSelectedRecipients([]);
    } catch (error) {
      console.error('Error sharing booking:', error);

      // Check if it's a network error (endpoint doesn't exist)
      if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
        showToast('Share feature coming soon - Please ask backend team to implement /shareBooking endpoint', 'error');
      } else {
        showToast('Failed to send booking details', 'error');
      }
    } finally {
      setIsSendingShare(false);
    }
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
    const loadData = async () => {
      const auth0UserMap = await fetchAuth0Users();
      setUserMap(auth0UserMap);
      await fetchBookingDetails();
      await fetchAllUsers(); // Fetch users for share booking feature
    };

    loadData();
  }, [id]);

  useEffect(() => {
    if (booking) {
      setEditedStartTime(formatTime24(booking.starts_at));
      setEditedEndTime(formatTime24(booking.ends_at));
      setEditedDate(formatDateForInput(booking.starts_at));
    }
  }, [booking]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showUserDropdown && !event.target.closest('.user-dropdown-container')) {
        setShowUserDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showUserDropdown]);

  const fetchBookingDetails = async () => {
    try {
      setLoading(true);
      setError(null);

      const token = await fetchDOToken();
      const response = await fetch(`${API_BASE_URL}/viewBooking/${id}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
      });

      if (!response.ok) throw new Error("Failed to fetch booking details");

      const data = await response.json();
      setBooking(data);

      // Extract interval from service
      if (data.service) {
        setServiceDetails(data.service);
        const interval = data.service.bookable_interval
          ? parseDuration(data.service.bookable_interval)
          : data.service.duration_step
            ? parseDuration(data.service.duration_step)
            : 15;
        setTimeInterval(interval);
        console.log("Time interval set to:", interval, "minutes");
      }

      // Fetch resource schedule info
      if (data.resource?.name) {
        fetchResourceSchedule(data.resource.name);
      }
    } catch (err) {
      setError(err.message || "Failed to load booking details");
      console.error("Error fetching booking:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchResourceSchedule = async (resourceName) => {
    try {
      const token = await fetchDOToken();
      const DO_BASE = API_BASE_URL.replace('/bookings', '');
      const weekday = editedDate
        ? new Date(editedDate).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
        : new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

      const response = await fetch(
        `${DO_BASE}/resource/getResourceScheduleInfo/${encodeURIComponent(resourceName)}/${weekday}`,
        {
          headers: {
            "Content-Type": "application/json",
            ...(token ? { "Authorization": `Bearer ${token}` } : {})
          }
        }
      );
      if (!response.ok) throw new Error("Failed to fetch resource schedule");

      const scheduleResponse = await response.json();
      const scheduleData = scheduleResponse.data || scheduleResponse;
      setResourceSchedule(scheduleData);
    } catch (err) {
      console.error("Error fetching resource schedule:", err);
    }
  };

  const handleTimeChange = (field, value) => {
    if (field === "start") {
      setEditedStartTime(value);
    } else if (field === "end") {
      setEditedEndTime(value);
    } else if (field === "date") {
      setEditedDate(value);
    }
    setHasChanges(true);
  };

  // Load available slots when date or resource changes
  useEffect(() => {
    const loadAvailableSlots = async () => {
      if (!booking || !editedDate || !booking.resource?.id) {
        setAvailableSlots([]);
        return;
      }

      try {
        setLoadingSlots(true);

        // Get all bookings for this resource on this date (excluding current booking)
        const bookingsRes = await fetch(
          `${API_BASE_URL}/viewFilteredBookings`,
          {
            method: 'POST',
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ resource_id: booking.resource.id })
          }
        );

        const bookingsData = await bookingsRes.json();
        const dayBookings = (bookingsData.data || []).filter((b) => {
          if (!b.starts_at || b.id === booking.id) return false; // Exclude current booking
          const bookingDate = new Date(b.starts_at).toISOString().split("T")[0];
          return bookingDate === editedDate && !b.is_canceled;
        });

        // Get schedule blocks for this weekday
        const selectedDate = new Date(editedDate);
        const weekday = selectedDate
          .toLocaleDateString("en-US", { weekday: "long" })
          .toLowerCase();

        const dayBlocks = (resourceSchedule?.schedule_blocks || []).filter(
          (block) => block.weekday === weekday
        );

        // Generate time slots based on service interval
        const interval = serviceDetails?.bookable_interval
          ? parseDuration(serviceDetails.bookable_interval)
          : serviceDetails?.duration_step
            ? parseDuration(serviceDetails.duration_step)
            : 15;

        const slots = [];
        dayBlocks.forEach((block) => {
          const [startHour, startMin] = block.start_time.split(":").map(Number);
          const [endHour, endMin] = block.end_time.split(":").map(Number);
          const blockStart = startHour * 60 + startMin;
          const blockEnd = endHour * 60 + endMin;

          for (let time = blockStart; time < blockEnd; time += interval) {
            const hour = Math.floor(time / 60);
            const minute = time % 60;
            const timeStr = `${hour.toString().padStart(2, "0")}:${minute
              .toString()
              .padStart(2, "0")}`;

            // Check if this slot overlaps with any booking
            const isBooked = dayBookings.some((b) => {
              const bookingStart = new Date(b.starts_at);
              const bookingEnd = new Date(b.ends_at);

              const slotStartTime = new Date(
                editedDate + "T" + timeStr + ":00+08:00"
              );

              const slotDuration = serviceDetails?.duration
                ? parseDuration(serviceDetails.duration)
                : interval;
              const slotEndTime = new Date(
                slotStartTime.getTime() + slotDuration * 60 * 1000
              );

              return slotStartTime < bookingEnd && slotEndTime > bookingStart;
            });

            slots.push({ time: timeStr, available: !isBooked });
          }
        });

        setAvailableSlots(slots);
      } catch (error) {
        console.error("Error loading available slots:", error);
        setAvailableSlots([]);
      } finally {
        setLoadingSlots(false);
      }
    };

    loadAvailableSlots();
  }, [booking, editedDate, resourceSchedule, serviceDetails]);

  // Fetch all bookings for this resource on this date for availability display
  useEffect(() => {
    const fetchAvailabilityBookings = async () => {
      if (!booking || !booking.resource?.id || !booking.starts_at) return;

      setLoadingAvailability(true);
      try {
        const bookingDate = new Date(booking.starts_at).toISOString().split('T')[0];

        const response = await fetch(
          `${API_BASE_URL}/viewFilteredBookings`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ resource_id: booking.resource.id })
          }
        );

        const data = await response.json();
        const dayBookings = (data.data || []).filter(b => {
          if (!b.starts_at || b.is_canceled) return false;
          const bDate = new Date(b.starts_at).toISOString().split('T')[0];
          return bDate === bookingDate;
        });

        setAvailabilityBookings(dayBookings);
      } catch (error) {
        console.error('Error fetching availability bookings:', error);
        setAvailabilityBookings([]);
      } finally {
        setLoadingAvailability(false);
      }
    };

    fetchAvailabilityBookings();
  }, [booking?.resource?.id, booking?.starts_at]);

  const handleDurationClick = (hours) => {
    if (!editedStartTime || !editedDate) return;

    const [startHours, startMinutes] = editedStartTime.split(":").map(Number);
    const endHours = startHours + hours;
    const endMinutes = startMinutes;

    setEditedEndTime(
      `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(
        2,
        "0"
      )}`
    );
    setHasChanges(true);
  };

  const handleSaveChanges = async () => {
    if (!booking || !hasChanges) return;

    if (isBookingInPast(booking)) {
      showToast("Cannot modify a booking that has already ended.", "error");
      return;
    }

    setActionLoading("save");

    try {
      const startDateTime = `${editedDate}T${editedStartTime}:00+08:00`;
      const endDateTime = `${editedDate}T${editedEndTime}:00+08:00`;

      const response = await fetch(`${API_BASE_URL}/updateBooking`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: id,
          starts_at: startDateTime,
          ends_at: endDateTime,
        }),
      });

      if (!response.ok) throw new Error("Failed to update booking");

      await fetchBookingDetails();
      setHasChanges(false);
      showToast("Booking updated successfully", "success");
    } catch (error) {
      console.error("Error updating booking:", error);
      showToast(`Failed to update booking: ${error.message}`, "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleMarkTentative = async () => {
    if (!booking) return;

    if (isBookingInPast(booking)) {
      showToast("Cannot modify a booking that has already ended.", "error");
      return;
    }

    setActionLoading("Mark Tentative");

    try {
      const response = await fetch(`${API_BASE_URL}/updateBooking`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: id,
          is_temporary: true
        }),
      });

      if (!response.ok) throw new Error("Failed to mark booking as tentative");

      await fetchBookingDetails();
      showToast("Booking marked as tentative successfully", "success");
    } catch (error) {
      console.error("Error marking tentative:", error);
      showToast(
        `Failed to mark booking as tentative: ${error.message}`,
        "error"
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmBooking = async () => {
    if (!booking) return;

    if (isBookingInPast(booking)) {
      showToast("Cannot modify a booking that has already ended.", "error");
      return;
    }

    setActionLoading("Confirm");

    try {
      const response = await fetch(`${API_BASE_URL}/updateBooking`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: id,
          is_temporary: false
        }),
      });

      if (!response.ok) throw new Error("Failed to confirm booking");

      await fetchBookingDetails();
      showToast("Booking confirmed successfully", "success");
    } catch (error) {
      console.error("Error confirming booking:", error);
      showToast(
        `Failed to confirm booking: ${error.message}`,
        "error"
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelBooking = async () => {
    if (!confirm("Are you sure you want to cancel this booking?")) return;

    if (!booking) return;

    if (isBookingInPast(booking)) {
      showToast("Cannot cancel a booking that has already ended.", "error");
      return;
    }

    setActionLoading("Cancel");

    try {
      const response = await fetch(`${API_BASE_URL}/updateBooking`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: id,
          is_canceled: true
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to cancel booking");
      }

      await fetchBookingDetails();
      showToast("Booking cancelled successfully", "success");
    } catch (error) {
      console.error("Error cancelling booking:", error);
      showToast(`Failed to cancel booking: ${error.message}`, "error");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBack = () => {
    navigate("/bookings");
  };

  if (loading) {
    return (
      <div className="min-h-screen" style={{ backgroundColor: "#FBFBFB" }}>
        <div className="flex h-screen overflow-hidden">
          <Sidebar currentPath="/bookings" />
          <div className="flex-1 flex flex-col overflow-hidden">
            <main className="flex-1 overflow-y-auto p-6">
              <div className="max-w-6xl mx-auto">
                <button
                  onClick={handleBack}
                  className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 mb-6 transition-colors"
                  aria-label="Back to bookings"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back
                </button>

                <div
                  className="bg-white rounded-lg p-6"
                  style={{
                    boxShadow:
                      "0px 0.9px 4px rgba(0,0,0,0.08), 0px 2.6px 8px rgba(0,0,0,0.06), 0px 5.7px 12px rgba(0,0,0,0.05), 0px 15px 15px rgba(0,0,0,0.04)",
                    borderRadius: "6px",
                  }}
                >
                  <BookingDetailsSkeleton />
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen" style={{ backgroundColor: "#FBFBFB" }}>
        <div className="flex h-screen overflow-hidden">
          <Sidebar currentPath="/bookings" />
          <div className="flex-1 flex flex-col overflow-hidden">
            <main className="flex-1 overflow-y-auto p-6">
              <div className="max-w-6xl mx-auto">
                <button
                  onClick={handleBack}
                  className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 mb-6 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back
                </button>

                <div className="bg-white rounded-lg p-8 text-center">
                  <h2 className="text-xl font-semibold text-gray-900 mb-2">
                    Failed to load booking
                  </h2>
                  <p className="text-gray-600 mb-4">{error}</p>
                  <button
                    onClick={handleBack}
                    className="px-4 py-1.5 text-sm font-medium text-white rounded"
                    style={{ backgroundColor: "#184AC0", height: "32px" }}
                  >
                    Back to Bookings
                  </button>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  if (!booking) return null;

  const status = getStatus(booking);
  const isPastBooking = isBookingInPast(booking);

  // Extract email from booking data
  let email =
    booking.customer_id ||
    booking.customer_name ||
    booking.metadata?.customer_name;

  if (booking.customer_name && booking.customer_name.includes("@")) {
    email = booking.customer_name;
  } else if (
    booking.metadata?.customer_name &&
    booking.metadata.customer_name.includes("@")
  ) {
    email = booking.metadata.customer_name;
  }

  // Get proper username from Auth0 user map
  const customerName =
    email && userMap.has(email)
      ? userMap.get(email)
      : booking.metadata?.customer_name || booking.customer_name || "Unknown";

  // Get resource photo URL
  const resourcePhotoUrl = booking.resource?.metadata?.photo_url;

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#FBFBFB" }}>
      <div className="flex h-screen overflow-hidden">
        <Sidebar currentPath="/bookings" />
        <div className="flex-1 flex flex-col overflow-hidden">
          <main className="flex-1 overflow-y-auto p-6">
            <div className="max-w-6xl mx-auto">
              <button
                onClick={handleBack}
                className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 mb-6 transition-colors duration-150"
                aria-label="Back to bookings"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>

              <div
                className="bg-white rounded-lg transition-all duration-220 ease-out"
                style={{
                  backgroundColor: "#FFFFFF",
                  borderRadius: "6px",
                  boxShadow:
                    "0px 0.9px 4px rgba(0,0,0,0.08), 0px 2.6px 8px rgba(0,0,0,0.06), 0px 5.7px 12px rgba(0,0,0,0.05), 0px 15px 15px rgba(0,0,0,0.04)",
                  padding: "24px",
                }}
              >
                {/* Header Section */}
                <div className="flex items-start justify-between mb-6">
                  <div className="flex items-start gap-4">
                    <div
                      className="w-20 h-16 rounded-md flex items-center justify-center flex-shrink-0 overflow-hidden"
                      style={{
                        backgroundColor: "#D3DAE6",
                        borderRadius: "6px",
                      }}
                    >
                      {resourcePhotoUrl ? (
                        <img
                          src={resourcePhotoUrl}
                          alt={booking.resource?.name || "Resource"}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.target.style.display = "none";
                            e.target.parentElement.style.backgroundColor =
                              "#D3DAE6";
                          }}
                        />
                      ) : (
                        <div className="w-12 h-12 bg-gray-400 rounded flex items-center justify-center text-gray-600 text-xs">
                          Room
                        </div>
                      )}
                    </div>

                    <div>
                      <h1
                        className="font-semibold mb-2"
                        style={{
                          fontFamily: "Inter",
                          fontSize: "24px",
                          fontWeight: 600,
                          color: "#000000",
                          lineHeight: "1.2",
                        }}
                      >
                        {booking.resource?.name || "Unknown"}
                      </h1>
                      <p
                        className="font-normal"
                        style={{
                          fontFamily: "Inter",
                          fontSize: "16px",
                          fontWeight: 400,
                          color: "#666666",
                        }}
                      >
                        {formatShortDate(booking.starts_at)} at{" "}
                        {formatTime(booking.starts_at)} →{" "}
                        {formatTime(booking.ends_at)}
                      </p>

                      {/* Capacity and Category */}
                      <div className="flex items-center gap-3 mt-2">
                        <div className="flex items-center gap-1 text-sm text-gray-600">
                          <Users className="w-4 h-4" />
                          <span style={{ fontFamily: "Inter" }}>
                            x{booking.resource?.metadata?.capacity || booking.resource?.max_simultaneous_bookings || 1}
                          </span>
                        </div>
                        {booking.resource?.metadata?.category && (
                          <span
                            className="px-3 py-1 bg-gray-100 text-gray-700 text-xs rounded-full"
                            style={{ fontFamily: "Inter" }}
                          >
                            {formatCategoryName(booking.resource.metadata.category)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="flex items-center gap-2 text-gray-900 mb-2">
                      <User className="w-4 h-4" />
                      <span style={{ fontFamily: "Inter", fontSize: "16px" }}>
                        {customerName}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Summary Section */}
                <div
                  className="mb-6 p-4 rounded-lg"
                  style={{
                    backgroundColor: "#FAFAFA",
                    border: "1px solid #E5E7EB",
                  }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <h3
                      className="font-semibold"
                      style={{
                        fontFamily: "Inter",
                        fontSize: "16px",
                        fontWeight: 600,
                        color: "#000000",
                      }}
                    >
                      Summary
                    </h3>
                    <button
                      onClick={exportToPDF}
                      className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-white bg-blue-500 rounded-lg hover:bg-blue-700 transition-colors duration-150 shadow-sm"
                      style={{ fontFamily: "Inter" }}
                    >
                      <Download className="w-4 h-4" />
                      Export PDF
                    </button>
                  </div>
                  <p
                    style={{
                      fontFamily: "Inter",
                      fontSize: "14px",
                      color: "#666666",
                    }}
                  >
                    {booking.resource?.name || "Unknown"}
                  </p>
                  <p
                    style={{
                      fontFamily: "Inter",
                      fontSize: "14px",
                      color: "#666666",
                    }}
                  >
                    {formatShortDate(booking.starts_at)} at{" "}
                    {formatTime(booking.starts_at)} →{" "}
                    {formatTime(booking.ends_at)}
                  </p>

                  {isPastBooking && (
                    <div
                      className="mt-3 p-3 rounded flex items-start gap-2"
                      style={{
                        backgroundColor: "#FEF2F2",
                        border: "1px solid #FCA5A5",
                      }}
                    >
                      <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
                      <p
                        style={{
                          fontFamily: "Inter",
                          fontSize: "14px",
                          color: "#DC2626",
                          fontWeight: 500,
                        }}
                      >
                        You can't edit a booking in the past.
                      </p>
                    </div>
                  )}
                </div>

                {/* Share Booking Section */}
                <div
                  className="mt-4 mb-6 p-4 rounded-lg"
                  style={{
                    backgroundColor: "#FAFAFA",
                    border: "1px solid #E5E7EB",
                  }}
                >
                  <div className="flex items-center gap-3">
                    <Mail className="w-4 h-4" style={{ color: "#2563EB" }} />
                    <span
                      style={{
                        fontFamily: "Inter",
                        fontSize: "14px",
                        fontWeight: 500,
                        color: "#374151",
                      }}
                    >
                      Share Booking:
                    </span>
                    <div className="flex-1 relative user-dropdown-container">
                      <button
                        type="button"
                        onClick={() => setShowUserDropdown(!showUserDropdown)}
                        disabled={isSendingShare || allUsers.length === 0}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-left focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex justify-between items-center bg-white"
                        style={{
                          fontFamily: "Inter",
                        }}
                      >
                        <span style={{ color: selectedRecipients.length > 0 ? "#000" : "#9CA3AF" }}>
                          {selectedRecipients.length > 0
                            ? `${selectedRecipients.length} user(s) selected`
                            : allUsers.length === 0 ? 'Loading...' : 'Select users'}
                        </span>
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          fill="none"
                          style={{ marginLeft: "8px" }}
                        >
                          <path
                            d="M3 4.5L6 7.5L9 4.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </button>
                      {showUserDropdown && allUsers.length > 0 && (
                        <div
                          className="absolute z-50 mt-1 w-full bg-white border border-gray-300 rounded-lg shadow-lg max-h-60 overflow-y-auto"
                        >
                          {allUsers.map(user => {
                            const isSelected = selectedRecipients.includes(user.email);
                            return (
                              <div
                                key={user.id}
                                onClick={() => {
                                  if (!isSelected) {
                                    setSelectedRecipients([...selectedRecipients, user.email]);
                                  }
                                  setShowUserDropdown(false);
                                }}
                                className="px-3 py-2 hover:bg-gray-50 cursor-pointer text-sm"
                                style={{
                                  fontFamily: "Inter",
                                  color: "#374151",
                                  backgroundColor: isSelected ? "#F3F4F6" : "transparent"
                                }}
                              >
                                {user.username} ({user.email})
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={handleShareBooking}
                      disabled={isSendingShare || selectedRecipients.length === 0}
                      className="flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: selectedRecipients.length > 0 && !isSendingShare ? "#2563EB" : "#9CA3AF",
                        color: "#FFFFFF",
                        fontFamily: "Inter",
                      }}
                    >
                      {isSendingShare ? (
                        <>
                          <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-white"></div>
                          Sending...
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          Send
                        </>
                      )}
                    </button>
                  </div>

                  {/* Selected Recipients Display */}
                  {selectedRecipients.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {selectedRecipients.map((email) => {
                        const user = allUsers.find(u => u.email === email);
                        const displayName = user ? user.username : email;

                        return (
                          <div
                            key={email}
                            className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm"
                            style={{
                              backgroundColor: "#EFF6FF",
                              border: "1px solid #BFDBFE",
                              fontFamily: "Inter",
                            }}
                          >
                            <span style={{ color: "#1E40AF" }}>{displayName}</span>
                            <button
                              onClick={() => handleRemoveRecipient(email)}
                              disabled={isSendingShare}
                              className="hover:bg-blue-200 rounded-full p-0.5 disabled:opacity-50"
                              style={{ color: "#1E40AF" }}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Main Content Grid */}
                <div className="grid grid-cols-3" style={{ gap: "142px" }}>
                  {/* Left Column - Main Details */}
                  <div className="col-span-2 space-y-6">
                    {/* Status */}
                    <div>
                      <h3
                        className="mb-2"
                        style={{
                          fontFamily: "Inter",
                          fontSize: "16px",
                          fontWeight: 500,
                          color: "#000000",
                        }}
                      >
                        Status
                      </h3>
                      <span
                        className="inline-flex px-3 py-1 text-sm font-medium rounded"
                        style={{
                          ...getStatusStyle(status),
                          borderRadius: "3px",
                          fontSize: "14px",
                          fontWeight: 500,
                          fontFamily: "Inter",
                        }}
                      >
                        {status}
                      </span>
                    </div>

                    {/* Editable Booking Time Section */}
                    <div>
                      <h3
                        className="mb-3"
                        style={{
                          fontFamily: "Inter",
                          fontSize: "16px",
                          fontWeight: 500,
                          color: "#000000",
                        }}
                      >
                        Booking Time
                      </h3>

                      <div className="space-y-4">
                        {/* Date Input */}
                        <div>
                          <label
                            className="block text-sm font-medium mb-2"
                            style={{ fontFamily: "Inter", color: "#374151" }}
                          >
                            Date
                          </label>
                          <input
                            type="date"
                            value={editedDate}
                            onChange={(e) => handleTimeChange("date", e.target.value)}
                            disabled={isPastBooking || booking.is_canceled}
                            className="w-full px-4 py-2 border rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-400"
                            style={{
                              borderColor: "#E5E7EB",
                              fontFamily: "Inter",
                            }}
                          />
                          {editedDate && (
                            <div className="mt-1 text-xs text-gray-500" style={{ fontFamily: "Inter" }}>
                              Selected: {(() => {
                                const [year, month, day] = editedDate.split('-');
                                return `${day}/${month}/${year}`;
                              })()}
                            </div>
                          )}
                        </div>

                        {/* Start Time Picker */}
                        <div data-time-picker className="relative">
                          <label
                            className="block text-sm font-medium mb-2"
                            style={{ fontFamily: "Inter", color: "#374151" }}
                          >
                            Start{" "}
                            {loadingSlots && (
                              <span className="text-xs text-gray-500">
                                (Loading...)
                              </span>
                            )}
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveTimePicker(
                                activeTimePicker === "start" ? null : "start"
                              )
                            }
                            disabled={
                              loadingSlots ||
                              isPastBooking ||
                              booking.is_canceled
                            }
                            className="w-full px-4 py-2 border rounded-lg bg-white text-gray-500 hover:bg-gray-50 text-left font-medium flex items-center justify-between disabled:opacity-50"
                            style={{
                              fontFamily: "Inter",
                              borderColor: "#E5E7EB",
                            }}
                          >
                            <span>{convertTo12Hour(editedStartTime)}</span>
                            <Clock className="w-5 h-5 text-gray-400" />
                          </button>
                          {activeTimePicker === "start" && (
                            <TimePickerInline
                              value={editedStartTime}
                              onChange={(time) => {
                                handleTimeChange("start", time);
                                setActiveTimePicker(null);
                              }}
                              onClose={() => setActiveTimePicker(null)}
                              availableSlots={availableSlots}
                              scheduleBlocks={
                                resourceSchedule?.schedule_blocks || []
                              }
                              selectedDate={editedDate}
                              currentBookingId={booking.id}
                              interval={timeInterval}
                            />
                          )}
                        </div>

                        {/* End Time Picker */}
                        <div data-time-picker className="relative">
                          <label
                            className="block text-sm font-medium mb-2"
                            style={{ fontFamily: "Inter", color: "#374151" }}
                          >
                            End
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveTimePicker(
                                activeTimePicker === "end" ? null : "end"
                              )
                            }
                            disabled={
                              loadingSlots ||
                              isPastBooking ||
                              booking.is_canceled
                            }
                            className="w-full px-4 py-2 border rounded-lg bg-white text-gray-500 hover:bg-gray-50 text-left font-medium flex items-center justify-between disabled:opacity-50"
                            style={{
                              fontFamily: "Inter",
                              borderColor: "#E5E7EB",
                            }}
                          >
                            <span>{convertTo12Hour(editedEndTime)}</span>
                            <Clock className="w-5 h-5 text-gray-400" />
                          </button>
                          {activeTimePicker === "end" && (
                            <TimePickerInline
                              value={editedEndTime}
                              onChange={(time) => {
                                handleTimeChange("end", time);
                                setActiveTimePicker(null);
                              }}
                              onClose={() => setActiveTimePicker(null)}
                              availableSlots={availableSlots}
                              scheduleBlocks={
                                resourceSchedule?.schedule_blocks || []
                              }
                              selectedDate={editedDate}
                              startTime={editedStartTime}
                              currentBookingId={booking.id}
                              interval={timeInterval}
                            />
                          )}
                        </div>

                        {/* Duration Quick Select Buttons */}
                        {!isPastBooking && !booking.is_canceled && (
                          <div className="flex gap-2">
                            {[1, 2, 4, 8].map((hours) => (
                              <button
                                key={hours}
                                onClick={() => handleDurationClick(hours)}
                                className="px-4 py-2 text-sm rounded-lg transition-all hover:bg-blue-600"
                                style={{
                                  backgroundColor: "#2563EB",
                                  color: "white",
                                  fontFamily: "Inter",
                                }}
                              >
                                {hours === 1 ? "1hour" : `${hours} hours`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Duration Display */}
                    <div>
                      <h3
                        className="mb-2"
                        style={{
                          fontFamily: "Inter",
                          fontSize: "16px",
                          fontWeight: 500,
                        }}
                      >
                        Duration
                      </h3>
                      <div
                        className="inline-flex px-3 py-1 text-sm bg-white border rounded"
                        style={{
                          borderColor: "#B8B8B8",
                          fontSize: "14px",
                          fontFamily: "Inter",
                          boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
                        }}
                      >
                        {calculateDuration(booking.starts_at, booking.ends_at)}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    {!isPastBooking && (
                      <div className="pt-2">
                        <h3
                          className="mb-3"
                          style={{
                            fontFamily: "Inter",
                            fontSize: "16px",
                            fontWeight: 500,
                          }}
                        >
                          Action
                        </h3>
                        <div className="flex gap-3">
                          {!booking.is_temporary ? (
                            <button
                              onClick={handleMarkTentative}
                              disabled={
                                actionLoading === "Mark Tentative" ||
                                booking.is_canceled
                              }
                              className="px-4 py-1.5 text-sm font-medium border rounded transition-all duration-120 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                              style={{
                                borderColor: "#6E6969",
                                color: "#6E6969",
                                backgroundColor: "#FFFFFF",
                                fontSize: "14px",
                                fontFamily: "Inter",
                                height: "32px",
                              }}
                              aria-label="Mark booking as tentative"
                            >
                              {actionLoading === "Mark Tentative"
                                ? "Updating..."
                                : "Mark Tentative"}
                            </button>
                          ) : (
                            <button
                              onClick={handleConfirmBooking}
                              disabled={
                                actionLoading === "Confirm" ||
                                booking.is_canceled
                              }
                              className="px-4 py-1.5 text-sm font-medium  border rounded transition-all duration-120 hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-green-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                              style={{
                                borderColor: "#16A34A",
                                color: "#16A34A",
                                backgroundColor: "#FFFFFF",
                                fontSize: "14px",
                                fontFamily: "Inter",
                                height: "32px",
                              }}
                              aria-label="Confirm booking"
                            >
                              {actionLoading === "Confirm"
                                ? "Confirming..."
                                : "Confirm Booking"}
                            </button>
                          )}
                          <button
                            onClick={handleCancelBooking}
                            disabled={
                              actionLoading === "Cancel" || booking.is_canceled
                            }
                            className="px-4 py-1.5 text-sm font-medium border rounded transition-all duration-120 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            style={{
                              borderColor: "#db6969",
                              color: "#db6969",
                              backgroundColor: "#FFFFFF",
                              fontSize: "14px",
                              fontFamily: "Inter",
                              height: "32px",
                            }}
                            aria-label="Cancel booking"
                          >
                            {actionLoading === "Cancel"
                              ? "Canceling..."
                              : "Cancel Booking"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Save Button - Bottom Right */}
                    {!isPastBooking && !booking.is_canceled && (
                      <div className="flex justify-end pt-2">
                        <button
                          onClick={handleSaveChanges}
                          disabled={!hasChanges || actionLoading === "save"}
                          className="px-6 py-2 text-sm font-medium text-white rounded transition-all duration-120 hover:brightness-90 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          style={{
                            backgroundColor: "#184AC0",
                            fontSize: "14px",
                            fontFamily: "Inter",
                          }}
                          aria-label="Save changes"
                        >
                          {actionLoading === "save" ? "Saving..." : "Save"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Column - Availability */}
                  {/* Right Column - Availability */}
                  <div>
                    <h3
                      className="mb-4"
                      style={{
                        fontFamily: 'Inter',
                        fontSize: '16px',
                        fontWeight: 500
                      }}
                    >
                      Availability
                    </h3>

                    <div
                      className="bg-white border rounded overflow-y-auto"
                      style={{
                        borderColor: '#E5E7EB',
                        height: '400px',
                        width: '250px'
                      }}
                    >
                      <style>{`
      .unavailable-pattern {
        background-image: repeating-linear-gradient(
          45deg,
          #9CA3AF 0,
          #9CA3AF 1px,
          transparent 0,
          transparent 50%
        );
        background-size: 10px 10px;
        opacity: 0.3;
      }
    `}</style>

                      <div className="p-3">
                        {loadingAvailability ? (
                          <div className="flex items-center justify-center py-8">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                          </div>
                        ) : (() => {
                          const hkNow = getHongKongTime();
                          const currentHour = hkNow.getHours();
                          const currentMinute = hkNow.getMinutes();

                          const bookingDate = new Date(booking.starts_at);
                          const bookingDateOnly = bookingDate.toISOString().split('T')[0];
                          const todayDate = hkNow.toISOString().split('T')[0];
                          const isToday = bookingDateOnly === todayDate;
                          const isFutureDate = bookingDateOnly > todayDate;

                          // Get booking start time in Hong Kong timezone
                          const bookingStartTimeStr = new Date(booking.starts_at).toLocaleTimeString('en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                            timeZone: 'Asia/Hong_Kong'
                          });
                          const [bookingStartHour, bookingStartMinute] = bookingStartTimeStr.split(':').map(Number);

                          const bookingWeekday = getWeekdayName(booking.starts_at);

                          const scheduleBlocks = resourceSchedule?.schedule_blocks?.filter(
                            block => block.weekday === bookingWeekday
                          ) || [];

                          // Get interval from service
                          const interval = serviceDetails?.bookable_interval
                            ? parseDuration(serviceDetails.bookable_interval)
                            : (serviceDetails?.duration_step ? parseDuration(serviceDetails.duration_step) : 15);

                          // Check if a time slot is within schedule
                          const isInSchedule = (hour, minute) => {
                            if (!scheduleBlocks.length) return false;

                            const timeInMinutes = hour * 60 + minute;

                            return scheduleBlocks.some(block => {
                              const [startH, startM] = block.start_time.split(':').map(Number);
                              const [endH, endM] = block.end_time.split(':').map(Number);
                              const blockStart = startH * 60 + startM;
                              const blockEnd = endH * 60 + endM;

                              return timeInMinutes >= blockStart && timeInMinutes < blockEnd;
                            });
                          };

                          // Check if a time slot is booked
                          const isSlotBooked = (hour, minute) => {
                            const slotTime = hour * 60 + minute;

                            return availabilityBookings.some(b => {
                              // Parse times in Hong Kong timezone
                              const startTimeStr = new Date(b.starts_at).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                                timeZone: 'Asia/Hong_Kong'
                              });
                              const endTimeStr = new Date(b.ends_at).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                                timeZone: 'Asia/Hong_Kong'
                              });

                              const [startHour, startMinute] = startTimeStr.split(':').map(Number);
                              const [endHour, endMinute] = endTimeStr.split(':').map(Number);

                              const bookingStart = startHour * 60 + startMinute;
                              const bookingEnd = endHour * 60 + endMinute;

                              return slotTime >= bookingStart && slotTime < bookingEnd;
                            });
                          };

                          // Get booking info for a slot
                          const getBookingForSlot = (hour, minute) => {
                            const slotTime = hour * 60 + minute;

                            return availabilityBookings.find(b => {
                              // Parse times in Hong Kong timezone
                              const startTimeStr = new Date(b.starts_at).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                                timeZone: 'Asia/Hong_Kong'
                              });
                              const endTimeStr = new Date(b.ends_at).toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                                timeZone: 'Asia/Hong_Kong'
                              });

                              const [startHour, startMinute] = startTimeStr.split(':').map(Number);
                              const [endHour, endMinute] = endTimeStr.split(':').map(Number);

                              const bookingStart = startHour * 60 + startMinute;
                              const bookingEnd = endHour * 60 + endMinute;

                              return slotTime >= bookingStart && slotTime < bookingEnd;
                            });
                          };

                          // Generate time slots starting from current time if today
                          // Generate time slots starting from appropriate time
                          const timeSlots = [];

                          let startHour, startMinute;

                          if (isToday) {
                            // If today, start from current time
                            startHour = currentHour;
                            startMinute = Math.floor(currentMinute / interval) * interval;
                          } else if (isFutureDate) {
                            // If future date, start from earlier of: booking start time OR first schedule block
                            let scheduleStartTime = 24 * 60; // Default to end of day

                            if (scheduleBlocks.length > 0) {
                              const firstBlock = scheduleBlocks.reduce((earliest, block) => {
                                const [h, m] = block.start_time.split(':').map(Number);
                                const [earliestH, earliestM] = earliest.start_time.split(':').map(Number);
                                return (h * 60 + m) < (earliestH * 60 + earliestM) ? block : earliest;
                              });

                              const [h, m] = firstBlock.start_time.split(':').map(Number);
                              scheduleStartTime = h * 60 + m;
                            }

                            const bookingStartTime = bookingStartHour * 60 + bookingStartMinute;

                            // Start from whichever is earlier: schedule or booking (minus 1 hour buffer)
                            const earliestTime = Math.min(scheduleStartTime, bookingStartTime - 60);
                            startHour = Math.max(0, Math.floor(earliestTime / 60));
                            startMinute = Math.floor((earliestTime % 60) / interval) * interval;
                          } else {
                            // Past date - show from booking time
                            startHour = bookingStartHour;
                            startMinute = Math.floor(bookingStartMinute / interval) * interval;
                          }

                          for (let totalMinutes = startHour * 60 + startMinute; totalMinutes < 24 * 60; totalMinutes += interval) {
                            const hour = Math.floor(totalMinutes / 60);
                            const minute = totalMinutes % 60;

                            let displayHour, ampm;
                            if (hour === 0) {
                              displayHour = 12;
                              ampm = 'AM';
                            } else if (hour < 12) {
                              displayHour = hour;
                              ampm = 'AM';
                            } else if (hour === 12) {
                              displayHour = 12;
                              ampm = 'PM';
                            } else {
                              displayHour = hour - 12;
                              ampm = 'PM';
                            }

                            const timeLabel = `${displayHour}:${minute.toString().padStart(2, '0')} ${ampm}`;

                            const inSchedule = isInSchedule(hour, minute);
                            const isBooked = isSlotBooked(hour, minute);
                            const bookingInfo = getBookingForSlot(hour, minute);

                            // Check if this is the current booking
                            const isCurrentBooking = bookingInfo && bookingInfo.id === booking.id;

                            timeSlots.push({
                              hour,
                              minute,
                              label: timeLabel,
                              inSchedule,
                              isBooked,
                              bookingInfo,
                              isCurrentBooking
                            });
                          }

                          return timeSlots.map(({ hour, minute, label, inSchedule, isBooked, bookingInfo, isCurrentBooking }) => (
                            <div
                              key={`${hour}-${minute}`}
                              className="flex items-center gap-3 mb-1"
                              style={{ fontFamily: 'Inter' }}
                            >
                              <span
                                className="text-left text-xs"
                                style={{
                                  color: '#6B7280',
                                  fontSize: '11px',
                                  fontWeight: 500,
                                  flexShrink: 0,
                                  width: '60px'
                                }}
                              >
                                {label}
                              </span>

                              <div
                                className={`flex-1 rounded-sm transition-all duration-200 ${!inSchedule ? 'unavailable-pattern' : ''}`}
                                style={{
                                  backgroundColor: isBooked
                                    ? (isCurrentBooking ? '#2563EB' : '#db6969')
                                    : inSchedule
                                      ? '#F3F4F6'
                                      : '#D1D5DB',
                                  height: '24px',
                                  border: isBooked
                                    ? (isCurrentBooking ? '1px solid #1D4ED8' : '1px solid #DC2626')
                                    : inSchedule
                                      ? '1px solid #E5E7EB'
                                      : '1px solid #9CA3AF',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'flex-start',
                                  paddingLeft: isBooked ? '6px' : '0',
                                  minWidth: '140px',
                                  opacity: inSchedule ? 1 : 0.7
                                }}
                              >
                                {isBooked && isCurrentBooking && (
                                  <span
                                    className="text-white font-medium"
                                    style={{
                                      fontSize: '9px',
                                      fontFamily: 'Inter',
                                      letterSpacing: '0.01em'
                                    }}
                                  >
                                    Your booking
                                  </span>
                                )}
                                {isBooked && !isCurrentBooking && (
                                  <span
                                    className="text-white font-medium"
                                    style={{
                                      fontSize: '9px',
                                      fontFamily: 'Inter',
                                      letterSpacing: '0.01em'
                                    }}
                                  >
                                    Booked
                                  </span>
                                )}
                              </div>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>

                    {/* Legend */}
                    <div className="mt-3 space-y-1">
                      <div className="flex items-center gap-2 text-xs" style={{ fontFamily: 'Inter', color: '#6B7280' }}>
                        <div className="w-4 h-4 bg-blue-400 rounded-sm"></div>
                        <span>Your booking</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs" style={{ fontFamily: 'Inter', color: '#6B7280' }}>
                        <div className="w-4 h-4 bg-[#db6969] rounded-sm"></div>
                        <span>Other bookings</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs" style={{ fontFamily: 'Inter', color: '#6B7280' }}>
                        <div className="w-4 h-4 bg-gray-100 border border-gray-300 rounded-sm"></div>
                        <span>Available</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs" style={{ fontFamily: 'Inter', color: '#6B7280' }}>
                        <div className="w-4 h-4 unavailable-pattern bg-gray-400 rounded-sm"></div>
                        <span>Outside schedule</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            {toast && (
              <Toast
                message={toast.message}
                type={toast.type}
                onClose={closeToast}
              />
            )}
          </main>
        </div>
      </div>

    </div>
  );
}