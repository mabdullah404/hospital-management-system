import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Clock, RefreshCw } from 'lucide-react';
import { appointmentApi } from '@/services/appointmentApi';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AppointmentSlotPicker({
  doctors = [],
  selectedDoctorProfileId,
  onDoctorChange,
  doctorDisabled = false,
  selectedDate,
  onDateChange,
  selectedSlotStart,
  onSelectSlot,
  refreshKey = 0,
  idPrefix = 'slot-picker',
}) {
  const [availability, setAvailability] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchSlots = useCallback(async () => {
    if (!selectedDoctorProfileId || !selectedDate) {
      setAvailability(null);
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await appointmentApi.getDoctorAvailability(selectedDoctorProfileId, selectedDate);
      setAvailability(res.data || null);
    } catch (err) {
      setAvailability(null);
      setError(err.message || 'Failed to load doctor availability.');
    } finally {
      setLoading(false);
    }
  }, [selectedDoctorProfileId, selectedDate, refreshKey]);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  const slots = availability?.availableSlots || [];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${idPrefix}-doctor`}>Doctor</Label>
          <Select
            id={`${idPrefix}-doctor`}
            disabled={doctorDisabled}
            value={selectedDoctorProfileId}
            onChange={(e) => {
              onSelectSlot('');
              onDoctorChange(e.target.value);
            }}
          >
            <option value="">Select active doctor...</option>
            {doctors.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.fullName} — {doc.specialization}
                {doc.department?.name ? ` (${doc.department.name})` : ''}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label htmlFor={`${idPrefix}-date`}>Appointment Date</Label>
          <Input
            id={`${idPrefix}-date`}
            type="date"
            min={getTodayDateString()}
            value={selectedDate}
            onChange={(e) => {
              onSelectSlot('');
              onDateChange(e.target.value);
            }}
          />
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <CalendarClock className="h-3.5 w-3.5 text-blue-600" />
            Available Time Slots
            {availability?.timeZone ? ` (${availability.timeZone})` : ''}
          </span>
          {selectedDoctorProfileId && selectedDate && (
            <Button type="button" size="sm" variant="ghost" onClick={fetchSlots}>
              <RefreshCw className="h-3 w-3" />
              Refresh
            </Button>
          )}
        </div>

        {!selectedDoctorProfileId || !selectedDate ? (
          <p className="text-xs text-slate-500">
            Select a doctor and date to view available consultation slots.
          </p>
        ) : error ? (
          <Alert tone="rose" className="text-xs">
            {error}
          </Alert>
        ) : loading ? (
          <p className="text-xs text-slate-500">Loading available slots...</p>
        ) : slots.length === 0 ? (
          <p className="text-xs text-slate-500">
            No open slots available for this doctor on {selectedDate}.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {slots.map((slot) => {
              const isSelected = selectedSlotStart === slot.start;
              return (
                <button
                  key={slot.slotId || slot.start}
                  type="button"
                  onClick={() => onSelectSlot(slot.start)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50'
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  <span>
                    {slot.localStart}–{slot.localEnd}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
