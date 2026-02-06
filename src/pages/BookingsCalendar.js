import { useState, useEffect, useMemo } from 'react';
import { DateTime } from 'luxon';
import { ChevronLeft, ChevronRight, AlertCircle, X } from 'lucide-react';
import BookingSidePanel from './BookingSidePanel';

const API_BASE_URL = 'https://faas-sgp1-18bc02ac.doserverless.co/api/v1/web/fn-319700df-324c-4176-b9be-ecea55db5673/bookings';
const LEGACY_BASE_URL = 'https://njs-01.optimuslab.space/booking_system';

const fetchAuth0Users = async () => {
  try {
    const config = {
      domain: 'bms-optimus.us.auth0.com',
      audience: 'https://bms-optimus.us.auth0.com/api/v2/',
      clientId: 'x3UIh4PsAjdW1Y0uTmjDUk5VIA36iQ12',
      clientSecret: 'xYfZ6lk_kJoLy73sgh3jAY_4U4bMnwm58EjN97Ozw-JcsQTs36JpA2UM4C2xVn-r',
    };

    const tokenResp = await fetch(`https://${config.domain}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        audience: config.audience,
        grant_type: 'client_credentials',
        scope: 'read:users',
      }),
    });

    if (!tokenResp.ok) return new Map();

    const { access_token } = await tokenResp.json();
    const allUsersResp = await fetch(`${config.audience}users`, {
      headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
    });

    if (!allUsersResp.ok) return new Map();

    const allUsers = await allUsersResp.json();
    const userMap = new Map();

    allUsers.forEach((user) => {
      const username = user.user_metadata?.username || user.username || user.email?.split('@')[0] || 'User';
      if (user.email) {
        userMap.set(user.email, username);
      }
    });

    return userMap;
  } catch (error) {
    console.error('Error fetching Auth0 users:', error);
    return new Map();
  }
};

export default function BookingCalendar({ onAddBooking, onSelectBooking }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showSidePanel, setShowSidePanel] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTimeSlot, setSelectedTimeSlot] = useState(null);
  const [calendarView, setCalendarView] = useState('Month');
  const [currentViewDate, setCurrentViewDate] = useState(DateTime.now());
  const [showCancelledBookings, setShowCancelledBookings] = useState(false);

  const [hoveredDate, setHoveredDate] = useState(null);
  const [dayTooltipPos, setDayTooltipPos] = useState({ x: 0, y: 0, showAbove: false });
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const [showCancelledBookingModal, setShowCancelledBookingModal] = useState(false);



  const renderDayHoverTooltip = () => {
    if (!hoveredDate) return null;
    const events = getBookingsForDate(hoveredDate);
    if (events.length === 0) return null;

    const positionClass = dayTooltipPos.showAbove
      ? 'transform -translate-x-1/2 -translate-y-full mb-2'
      : 'transform -translate-x-1/2 mt-2';

    return (
      <div
        className={`fixed z-50 bg-white rounded-lg shadow-xl border border-gray-200 p-3 w-72 max-h-96 overflow-y-auto ${positionClass}`}
        style={{
          left: dayTooltipPos.x,
          top: dayTooltipPos.showAbove ? dayTooltipPos.y - 8 : dayTooltipPos.y
        }}
        onMouseLeave={() => setHoveredDate(null)}
      >
        <div className="text-sm font-bold text-gray-900 mb-2">
          {events.length} {events.length === 1 ? 'Booking' : 'Bookings'}
        </div>
        <div className="space-y-2">
          {events.map((event, idx) => {
            const isTemporary = event.is_temporary;
            const isCancelled = event.is_canceled;
            const isPast = isPastBooking(event);
            const bgColor = isCancelled
              ? 'bg-red-50 border-red-200'
              : isTemporary
                ? 'bg-yellow-50 border-yellow-200'
                : 'bg-blue-50 border-blue-200';

            return (
              <button
                key={`tooltip-${event.id}-${idx}`}
                disabled={isPast}
                onClick={(e) => {
                  e.stopPropagation();
                  handleEventSelect(event);
                  setHoveredDate(null);
                }}
                className={`w-full text-left text-xs rounded p-2 border ${bgColor} transition-all ${isPast
                  ? 'cursor-not-allowed opacity-50'
                  : 'hover:shadow-md cursor-pointer hover:scale-[1.02]'
                  }`}
              >
                <div className="font-semibold text-gray-900">
                  {event.booking_type === 'team'
                    ? `${event.customer_name || 'Team'} - Team Booking`
                    : event.customer_name || 'Unknown User'}
                </div>
                <div className="text-gray-600">{event.resource?.name || 'Resource'}</div>
                <div className="text-gray-500">{event.calendarMeta?.displayTimeLabel}</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderEventButton = (event, idx, isCompact) => {
    const past = isPastBooking(event);
    const isTemporary = event.is_temporary;
    const isCancelled = event.is_canceled;

    return (
      <button
        key={`${event.id}-${idx}`}
        disabled={past}
        onClick={(e) => {
          e.stopPropagation();
          handleEventSelect(event);
        }}
        className={`w-full text-left text-xs border rounded px-2 py-1 focus:outline-none mb-1 ${past
          ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
          : isCancelled
            ? 'bg-red-50 border-red-200 hover:bg-red-100 text-red-900'
            : isTemporary
              ? 'bg-yellow-100/50 border-yellow-200 hover:bg-yellow-100/70 text-gray-900'
              : 'bg-blue-50 border-blue-100 hover:bg-blue-100 text-gray-900'
          }`}
      >
        <div className="font-semibold truncate">
          {event.booking_type === 'team'
            ? `${event.customer_name || 'Team'} - Team Booking`
            : event.customer_name || 'Unknown User'}
        </div>
        {!isCompact && (
          <>
            <div className="text-xs truncate">
              {event.resource?.name || 'Resource'}
            </div>
            <div className="text-gray-600 truncate">
              {event.calendarMeta?.displayTimeLabel}
            </div>
          </>
        )}
      </button>
    );
  };

  const renderMonthView = () => (
    <div className="flex flex-col h-full relative">
      {renderDayHoverTooltip()}
      <div className="grid grid-cols-7 border-b border-gray-200 flex-shrink-0">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <div
            key={day}
            className="p-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wide"
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 flex-1 auto-rows-fr">
        {monthGridDates.map((dateInfo) => {
          const events = getBookingsForDate(dateInfo.iso);
          const visibleEvents = events.slice(0, 2);
          const hiddenCount = events.length > 2 ? events.length - 2 : 0;

          return (
            <div
              key={dateInfo.iso}
              onMouseEnter={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const viewportHeight = window.innerHeight;
                const spaceBelow = viewportHeight - rect.bottom;
                const tooltipEstimatedHeight = 300; // Approximate max height of tooltip

                setHoveredDate(dateInfo.iso);
                setDayTooltipPos({
                  x: rect.left + rect.width / 2,
                  y: rect.bottom,
                  showAbove: spaceBelow < tooltipEstimatedHeight && rect.top > tooltipEstimatedHeight
                });
              }}
              onClick={() => handleDayCellClick(dateInfo.dateTime)}
              className={`relative border-r border-b border-gray-200 p-2 min-h-[140px] cursor-pointer transition-colors ${dateInfo.isCurrentMonth ? 'bg-white hover:bg-blue-50/40' : 'bg-gray-50 hover:bg-blue-50/40'
                }`}
            >
              <div className="h-full flex flex-col" style={{ paddingBottom: '28px' }}>
                <div
                  className={`text-sm font-semibold mb-2 ${dateInfo.isCurrentMonth ? 'text-gray-700' : 'text-gray-400'}`}
                >
                  <span>{dateInfo.label}</span>
                </div>

                <div className="space-y-1">
                  {visibleEvents.map((event, idx) => renderEventButton(event, idx, false))}
                </div>

                {/* Bottom Right Indicator - Show hidden count if more than 2 bookings */}
                {hiddenCount > 0 && (
                  <div className="absolute bottom-1 right-1 bg-gray-100 text-gray-600 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    +{hiddenCount}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
  useEffect(() => {
    fetchBookings();
  }, [showCancelledBookings]);

  const fetchBookings = async () => {
    try {
      setLoading(true);
      setError(null);

      const userMap = await fetchAuth0Users();

      const response = await fetch(`${API_BASE_URL}/viewAllBookings`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) throw new Error('Failed to fetch bookings');

      const data = await response.json();
      const rawBookings = data.data || data || [];

      // Debug: Log team bookings to understand API response structure
      const teamBookings = rawBookings.filter(b =>
        b.booking_type?.toLowerCase() === 'team' ||
        b.metadata?.team_name ||
        b.team_name
      );
      if (teamBookings.length > 0) {
        console.log('Team bookings found:', teamBookings.map(b => ({
          id: b.id,
          booking_type: b.booking_type,
          customer_name: b.customer_name,
          team_name: b.team_name,
          metadata: b.metadata,
          has_metadata_team_name: !!b.metadata?.team_name
        })));
      }

      const processed = rawBookings
        .filter((booking) => showCancelledBookings || !booking.is_canceled)
        .map((booking) => {
          // Determine display name based on booking type
          let displayName = 'N/A';

          // Check if it's a team booking (case-insensitive)
          const isTeamBooking = booking.booking_type?.toLowerCase() === 'team';

          if (isTeamBooking) {
            // For team bookings, check multiple possible locations for team name
            displayName = booking.metadata?.customer_name  // Team name is stored here
              || booking.metadata?.team_name
              || booking.team_name
              || booking.metadata?.team?.name
              || booking.metadata?.team_id
              || 'Team Booking';
          } else {
            // For individual bookings, use customer name
            let emailKey = booking.customer_id || booking.customer_name;
            if (booking.customer_name && booking.customer_name.includes('@')) {
              emailKey = booking.customer_name;
            }

            displayName =
              emailKey && userMap.has(emailKey)
                ? userMap.get(emailKey)
                : booking.customer_name || booking.metadata?.customer_name || 'N/A';
          }

          const tz = booking.location?.time_zone || 'Asia/Hong_Kong';
          const startDt = booking.starts_at
            ? DateTime.fromISO(booking.starts_at).setZone(tz)
            : null;
          const endDt = booking.ends_at
            ? DateTime.fromISO(booking.ends_at).setZone(tz)
            : startDt
              ? startDt.plus({ minutes: 60 })
              : null;

          if (!startDt) return null;

          return {
            ...booking,
            customer_name: displayName,
            mongo_id: booking._id || booking.mongo_id,
            calendarMeta: {
              tz,
              startDt,
              endDt,
              displayDate: startDt.toISODate(),
              displayTimeLabel: endDt
                ? `${startDt.toFormat('hh:mm a')} - ${endDt.toFormat('hh:mm a')}`
                : startDt.toFormat('hh:mm a'),
              startMinutes: startDt.hour * 60 + startDt.minute,
              endMinutes: endDt
                ? endDt.hour * 60 + endDt.minute
                : startDt.hour * 60 + startDt.minute + 60,
            },
          };
        })
        .filter(Boolean);

      setBookings(processed);
    } catch (err) {
      console.error('Error fetching bookings:', err);
      setError('Failed to fetch bookings');
    } finally {
      setLoading(false);
    }
  };

  const timeSlots = useMemo(() => {
    const slots = [];
    for (let hour = 7; hour <= 23; hour++) {
      slots.push({
        hour24: hour,
        label: DateTime.fromObject({ hour }).toFormat('h a'),
      });
    }
    return slots;
  }, []);

  const weekDates = useMemo(() => {
    const startOfWeek = currentViewDate.startOf('week');
    return Array.from({ length: 7 }, (_, index) => startOfWeek.plus({ days: index }));
  }, [currentViewDate]);

  const monthGridDates = useMemo(() => {
    if (calendarView !== 'Month') return [];
    const startOfMonth = currentViewDate.startOf('month');
    const endOfMonth = currentViewDate.endOf('month');

    // Luxon's startOf('week') uses Monday as first day (ISO standard)
    // We need Sunday as first day for US-style calendar
    // weekday: 1 = Monday, 7 = Sunday
    const firstDayOfMonth = startOfMonth;
    const lastDayOfMonth = endOfMonth;

    // Calculate start date (Sunday of the week containing first day of month)
    const startWeekday = firstDayOfMonth.weekday; // 1-7, where 7 = Sunday
    const daysToSubtract = startWeekday === 7 ? 0 : startWeekday; // If Sunday, subtract 0, otherwise subtract weekday
    const startDate = firstDayOfMonth.minus({ days: daysToSubtract });

    // Calculate end date (Saturday of the week containing last day of month)
    const endWeekday = lastDayOfMonth.weekday;
    const daysToAdd = endWeekday === 7 ? 6 : 6 - endWeekday;
    const endDate = lastDayOfMonth.plus({ days: daysToAdd });

    const dates = [];
    let cursor = startDate;
    const endMillis = endDate.toMillis();

    while (cursor.toMillis() <= endMillis) {
      dates.push({
        dateTime: cursor,
        iso: cursor.toISODate(),
        label: cursor.day,
        isCurrentMonth: cursor.month === currentViewDate.month,
      });
      cursor = cursor.plus({ days: 1 });
    }

    return dates;
  }, [calendarView, currentViewDate]);

  const thirtyDayDates = useMemo(() => {
    if (calendarView !== '30 days') return [];
    return Array.from({ length: 30 }, (_, index) => currentViewDate.plus({ days: index }));
  }, [calendarView, currentViewDate]);

  const getBookingsForDate = (isoDate) =>
    bookings.filter((booking) => booking.calendarMeta?.displayDate === isoDate);

  const getActiveBookingsForDate = (isoDate) =>
    bookings.filter((booking) => booking.calendarMeta?.displayDate === isoDate && !booking.is_canceled);

  const getCancelledBookingsForDate = (isoDate) =>
    bookings.filter((booking) => booking.calendarMeta?.displayDate === isoDate && booking.is_canceled);

  const isPastBooking = (booking) => {
    if (!booking?.calendarMeta?.startDt) return false;
    const now = DateTime.now().setZone(booking.calendarMeta.tz || 'Asia/Hong_Kong');
    return booking.calendarMeta.startDt < now;
  };

  const calendarHeaderText = useMemo(() => {
    if (calendarView === 'Week') {
      const start = currentViewDate.startOf('week');
      const end = currentViewDate.endOf('week');
      if (start.month === end.month) {
        return `${start.toFormat('MMM d')} - ${end.toFormat('d, yyyy')}`;
      }
      return `${start.toFormat('MMM d')} - ${end.toFormat('MMM d, yyyy')}`;
    }
    if (calendarView === 'Day') {
      return currentViewDate.toFormat('MMMM d, yyyy');
    }
    if (calendarView === '30 days') {
      const end = currentViewDate.plus({ days: 29 });
      if (currentViewDate.month === end.month) {
        return `${currentViewDate.toFormat('MMM d')} - ${end.toFormat('d, yyyy')}`;
      }
      return `${currentViewDate.toFormat('MMM d')} - ${end.toFormat('MMM d, yyyy')}`;
    }
    return currentViewDate.toFormat('MMMM yyyy');
  }, [calendarView, currentViewDate]);

  const goToToday = () => {
    const today = DateTime.now();
    setCurrentViewDate(today);
  };

  const goToPrevious = () => {
    setCurrentViewDate((prev) => {
      if (calendarView === 'Week') return prev.minus({ weeks: 1 });
      if (calendarView === 'Month') return prev.minus({ months: 1 });
      if (calendarView === 'Day') return prev.minus({ days: 1 });
      return prev.minus({ days: 30 });
    });
  };

  const goToNext = () => {
    setCurrentViewDate((prev) => {
      if (calendarView === 'Week') return prev.plus({ weeks: 1 });
      if (calendarView === 'Month') return prev.plus({ months: 1 });
      if (calendarView === 'Day') return prev.plus({ days: 1 });
      return prev.plus({ days: 30 });
    });
  };

  const handleSlotSelection = (dateTime) => {
    const normalized = dateTime.set({ second: 0, millisecond: 0 });
    setSelectedDate(normalized.toJSDate());
    setSelectedTimeSlot(normalized.toFormat('HH:mm'));
    setSelectedBooking(null);
    setShowSidePanel(true);
  };

  const handleDayCellClick = (dateTime) => {
    handleSlotSelection(dateTime.set({ hour: 9, minute: 0 }));
  };

  const handleEventSelect = (booking) => {
    if (isPastBooking(booking)) {
      return;
    }

    // Check if booking is cancelled
    if (booking.is_canceled) {
      setShowCancelledBookingModal(true);
      return;
    }

    setSelectedBooking(booking);
    if (booking.starts_at) {
      setSelectedDate(new Date(booking.starts_at));
    }
    setSelectedTimeSlot(null);
    setShowSidePanel(true);

    // Auto-expand panel if it's collapsed
    if (isPanelCollapsed) {
      setIsPanelCollapsed(false);
    }

    if (onSelectBooking) {
      onSelectBooking(booking);
    }
  };



  const renderWeekView = () => {
    const startMinutes = 7 * 60;
    const endMinutes = 24 * 60;
    const hourHeight = 64;
    const pxPerMinute = hourHeight / 60;

    return (
      <>
        <div className="grid grid-cols-8 border-b border-gray-200">
          <div className="p-4 border-r border-gray-200" />
          {weekDates.map((dateTime) => (
            <div
              key={dateTime.toISODate()}
              className="p-4 text-center text-sm font-semibold text-gray-700 border-r border-gray-200 last:border-r-0"
            >
              <div>{dateTime.toFormat('EEE')}</div>
              <div className="text-xs font-normal text-gray-500 mt-1">{dateTime.day}</div>
            </div>
          ))}
        </div>
        <div className="overflow-y-auto" style={{ maxHeight: '600px' }}>
          <div className="grid grid-cols-8">
            <div className="border-r border-gray-200 bg-white sticky left-0 z-10">
              {timeSlots.map((slot) => (
                <div
                  key={slot.hour24}
                  className="border-b border-gray-200 h-16 flex items-start justify-end pr-3 pt-1"
                >
                  <span className="text-xs text-gray-500 font-medium">{slot.label}</span>
                </div>
              ))}
            </div>
            {weekDates.map((dateTime) => {
              const isoDate = dateTime.toISODate();
              const dayBookings = showCancelledBookings ? getBookingsForDate(isoDate) : getActiveBookingsForDate(isoDate);
              return (
                <div
                  key={isoDate}
                  className="border-r border-gray-200 last:border-r-0 relative"
                  style={{ minHeight: `${(endMinutes - startMinutes) * pxPerMinute}px` }}
                >
                  {timeSlots.map((slot) => (
                    <div
                      key={`${isoDate}-${slot.hour24}`}
                      className="border-b border-gray-200 relative cursor-pointer hover:bg-blue-50/40 transition-colors"
                      style={{
                        minHeight: `${hourHeight}px`,
                        backgroundImage:
                          'repeating-linear-gradient(to bottom, transparent, transparent 31px, rgba(229, 231, 235, 0.4) 31px, rgba(229, 231, 235, 0.4) 32px)',
                      }}
                      onClick={() => handleSlotSelection(dateTime.set({ hour: slot.hour24, minute: 0 }))}
                    />
                  ))}
                  {dayBookings.map((event, idx) => {
                    const meta = event.calendarMeta;
                    if (!meta) return null;
                    if (meta.startMinutes < startMinutes || meta.startMinutes >= endMinutes) {
                      return null;
                    }
                    const top = (meta.startMinutes - startMinutes) * pxPerMinute;
                    const height = Math.max((meta.endMinutes - meta.startMinutes) * pxPerMinute, 32);
                    const past = isPastBooking(event);
                    const isTemporary = event.is_temporary;

                    return (
                      <button
                        key={`${event.id}-${idx}`}
                        disabled={past}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEventSelect(event);
                        }}
                        className={`absolute left-1 right-1 text-left rounded px-2 py-1 shadow-sm focus:outline-none ${past
                          ? 'bg-gray-100 border-l-2 border-gray-300 text-gray-400 cursor-not-allowed'
                          : event.is_canceled
                            ? 'bg-red-50 border-l-2 border-red-400 hover:bg-red-100'
                            : isTemporary
                              ? 'bg-yellow-100/50 border-l-2 border-yellow-400 hover:bg-yellow-100/70'
                              : 'bg-blue-50 border-l-2 border-blue-600 hover:bg-blue-100'
                          }`}
                        style={{ top: `${top}px`, height: `${height}px` }}
                      >
                        <div className="text-xs font-semibold truncate">
                          {event.customer_name || 'Unknown User'}
                        </div>
                        <div className="text-xs text-gray-600 truncate">{event.resource?.name || 'Resource'}</div>
                        <div className="text-xs text-gray-600 truncate">{meta.displayTimeLabel}</div>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </>
    );
  };

  const renderDayView = () => {
    const isoDate = currentViewDate.toISODate();
    const dayBookings = getBookingsForDate(isoDate);

    return (
      <div className="p-6">
        <div className="text-center mb-6">
          <h3 className="text-2xl font-semibold text-gray-900">{currentViewDate.toFormat('EEEE')}</h3>
          <p className="text-lg text-gray-600">{currentViewDate.toFormat('MMMM d, yyyy')}</p>
        </div>
        <div className="max-w-2xl mx-auto space-y-3">
          {dayBookings.length === 0 ? (
            <div className="text-center py-10 text-gray-500">No bookings for this day</div>
          ) : (
            dayBookings.map((event, idx) => {
              const past = isPastBooking(event);
              const isTemporary = event.is_temporary;
              return (
                <button
                  key={`${event.id}-${idx}`}
                  disabled={past}
                  onClick={() => handleEventSelect(event)}
                  className={`w-full text-left px-4 py-3 rounded focus:outline-none ${past
                    ? 'bg-gray-100 border-l-4 border-gray-300 text-gray-400 cursor-not-allowed'
                    : event.is_canceled
                      ? 'bg-red-50 border-l-4 border-red-400 hover:bg-red-100'
                      : isTemporary
                        ? 'bg-yellow-100/50 border-l-4 border-yellow-400 hover:bg-yellow-100/70'
                        : 'bg-blue-50 border-l-4 border-blue-600 hover:bg-blue-100'
                    }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-gray-900">{event.customer_name || 'Unknown User'}</span>
                    <span className="text-sm text-gray-600">{event.calendarMeta?.displayTimeLabel}</span>
                  </div>
                  <div className="text-sm text-gray-600 mt-1">{event.resource?.name || 'Resource'}</div>
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  };

  const renderThirtyDayView = () => (
    <div className="max-h-[600px] overflow-y-auto divide-y divide-gray-200">
      {thirtyDayDates.map((dateTime) => {
        const iso = dateTime.toISODate();
        const dayBookings = getBookingsForDate(iso);
        return (
          <div
            key={iso}
            className="p-4 hover:bg-gray-50 transition-colors cursor-pointer"
            onClick={() => handleDayCellClick(dateTime)}
          >
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0 text-center">
                <div className="text-sm font-medium text-gray-600">{dateTime.toFormat('EEE')}</div>
                <div className="text-2xl font-bold text-gray-900">{dateTime.day}</div>
              </div>
              <div className="flex-1 space-y-1">
                {dayBookings.length === 0 ? (
                  <div className="text-sm text-gray-400">No bookings</div>
                ) : (
                  dayBookings.map((event, idx) => {
                    const past = isPastBooking(event);
                    const isTemporary = event.is_temporary;
                    return (
                      <button
                        key={`${event.id}-${idx}`}
                        disabled={past}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEventSelect(event);
                        }}
                        className={`w-full text-left px-3 py-2 rounded text-sm focus:outline-none ${past
                          ? 'bg-gray-100 border-l-2 border-gray-300 text-gray-400 cursor-not-allowed'
                          : event.is_canceled
                            ? 'bg-red-50 border-l-2 border-red-400 hover:bg-red-100'
                            : isTemporary
                              ? 'bg-yellow-100/50 border-l-2 border-yellow-400 hover:bg-yellow-100/70'
                              : 'bg-blue-50 border-l-2 border-blue-600 hover:bg-blue-100'
                          }`}
                      >
                        <div className="flex justify-between">
                          <span className="font-medium text-gray-900">{event.customer_name || 'Unknown User'}</span>
                          <span className="text-gray-600">{event.calendarMeta?.displayTimeLabel}</span>
                        </div>
                        <div className="text-xs text-gray-600 mt-1">{event.resource?.name || 'Resource'}</div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const handleSidePanelSave = () => {
    fetchBookings();
    setIsPanelCollapsed(true);
    setSelectedBooking(null);
  };

  const handleSidePanelDelete = () => {
    fetchBookings();
    setIsPanelCollapsed(true);
    setSelectedBooking(null);
  };

  const handleNewBooking = () => {
    setSelectedBooking(null);
    setSelectedDate(new Date());
    setSelectedTimeSlot(null);
    setShowSidePanel(true);
  };

  const calendarViews = ['Month', 'Week', 'Day', '30 days'];

  return (
    <div className="space-y-6 relative h-full">
      <div
        className="bg-white rounded-lg border border-gray-200 flex relative overflow-hidden"
        style={{ height: 'calc(100vh - 220px)' }}
      >
        <div
          className="flex-1 flex flex-col overflow-hidden transition-all duration-300"
          style={{ marginRight: showSidePanel ? (isPanelCollapsed ? '90px' : '424px') : '0' }}
        >
          <div className="px-6 py-4 border-b border-gray-200 flex-shrink-0">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {calendarViews.map((type) => (
                  <button
                    key={type}
                    onClick={() => setCalendarView(type)}
                    className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${calendarView === type
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                      }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 ml-20">
                <button
                  onClick={goToPrevious}
                  className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                  aria-label="Previous period"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-lg font-semibold text-gray-900 min-w-[180px] text-center">
                  {calendarHeaderText}
                </span>
                <button
                  onClick={goToNext}
                  className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                  aria-label="Next period"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="px-6 py-3 border-b border-gray-200 flex-shrink-0 bg-gray-50">
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={showCancelledBookings}
                onClick={() => setShowCancelledBookings(!showCancelledBookings)}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 cursor-pointer ${showCancelledBookings ? 'bg-blue-600' : 'bg-gray-200'
                  }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${showCancelledBookings ? 'translate-x-5' : 'translate-x-0'
                    }`}
                />
              </button>
              <span className="text-sm font-medium text-gray-700">Show Cancelled Bookings</span>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            {loading ? (
              <div className="flex justify-center py-12 text-gray-500">Loading calendar...</div>
            ) : error ? (
              <div className="flex justify-center py-12 text-red-500">{error}</div>
            ) : (
              <>
                {calendarView === 'Month' && renderMonthView()}
                {calendarView === 'Week' && renderWeekView()}
                {calendarView === 'Day' && renderDayView()}
                {calendarView === '30 days' && renderThirtyDayView()}
              </>
            )}
          </div>
        </div>

        {showSidePanel && (
          <BookingSidePanel
            isOpen={showSidePanel}
            onClose={() => setShowSidePanel(false)}
            booking={selectedBooking}
            selectedDate={selectedDate}
            selectedTimeSlot={selectedTimeSlot}
            onSave={handleSidePanelSave}
            onDelete={handleSidePanelDelete}
            onNewBooking={handleNewBooking}
            isCollapsed={isPanelCollapsed}
            onToggleCollapse={() => setIsPanelCollapsed(!isPanelCollapsed)}
          />
        )}

        {/* Cancelled Booking Modal */}
        {showCancelledBookingModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
              <div className="p-6">
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <AlertCircle className="w-6 h-6 text-red-500" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      Cannot Edit Booking
                    </h3>
                    <p className="text-gray-600">
                      This is a cancelled booking and cannot be edited.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowCancelledBookingModal(false)}
                    className="flex-shrink-0 text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="mt-6 flex justify-end">
                  <button
                    onClick={() => setShowCancelledBookingModal(false)}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
                  >
                    OK
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}