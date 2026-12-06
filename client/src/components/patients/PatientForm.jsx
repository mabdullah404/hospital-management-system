import { useState } from 'react';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

export const BLOOD_GROUP_OPTIONS = [
  'Unknown',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
];

function toDateInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function buildInitialState(initialPatient) {
  return {
    firstName: initialPatient?.firstName || '',
    lastName: initialPatient?.lastName || '',
    dateOfBirth: toDateInputValue(initialPatient?.dateOfBirth),
    gender: initialPatient?.gender || 'male',
    bloodGroup: initialPatient?.bloodGroup || 'Unknown',
    phone: initialPatient?.phone || '',
    email: initialPatient?.email || '',
    line1: initialPatient?.address?.line1 || '',
    city: initialPatient?.address?.city || '',
    state: initialPatient?.address?.state || '',
    postalCode: initialPatient?.address?.postalCode || '',
    emergencyName: initialPatient?.emergencyContact?.name || '',
    emergencyRelationship: initialPatient?.emergencyContact?.relationship || '',
    emergencyPhone: initialPatient?.emergencyContact?.phone || '',
    isActive: initialPatient?.isActive ?? true,
    createPortalAccount: false,
    portalPassword: '',
  };
}

export function PatientForm({
  mode = 'create',
  initialPatient = null,
  onSubmit,
  onCancel,
  submitting = false,
  serverError = '',
}) {
  const [form, setForm] = useState(() => buildInitialState(initialPatient));
  const [validationError, setValidationError] = useState('');

  const todayIso = new Date().toISOString().slice(0, 10);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function validateForm() {
    if (!form.firstName.trim()) return 'First name is required.';
    if (!form.lastName.trim()) return 'Last name is required.';
    if (!form.dateOfBirth) return 'Date of birth is required.';
    if (form.dateOfBirth > todayIso) return 'Date of birth cannot be in the future.';
    if (form.phone.trim().length < 6) return 'Phone number must be at least 6 characters.';

    if (mode === 'create' && form.createPortalAccount) {
      if (!form.email.trim()) {
        return 'Email is required when creating a linked Patient portal account.';
      }
      if (form.portalPassword.length < 8) {
        return 'Portal password must be at least 8 characters with a letter and a number.';
      }
      if (!/[A-Za-z]/.test(form.portalPassword) || !/\d/.test(form.portalPassword)) {
        return 'Portal password must contain at least one letter and one number.';
      }
    }

    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const clientError = validateForm();
    if (clientError) {
      setValidationError(clientError);
      return;
    }

    setValidationError('');

    const payload = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      dateOfBirth: form.dateOfBirth,
      gender: form.gender,
      bloodGroup: form.bloodGroup,
      phone: form.phone.trim(),
      email: form.email.trim() ? form.email.trim() : null,
      address: {
        line1: form.line1.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        postalCode: form.postalCode.trim(),
      },
      emergencyContact: {
        name: form.emergencyName.trim(),
        relationship: form.emergencyRelationship.trim(),
        phone: form.emergencyPhone.trim(),
      },
    };

    if (mode === 'create') {
      payload.createPortalAccount = Boolean(form.createPortalAccount);
      if (form.createPortalAccount) {
        payload.portalPassword = form.portalPassword;
      }
    } else {
      payload.isActive = Boolean(form.isActive);
    }

    await onSubmit(payload);
  }

  const activeError = validationError || serverError;

  return (
    <form onSubmit={handleSubmit} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
      {activeError && <Alert tone="rose">{activeError}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="patient-first-name">First name *</Label>
          <Input
            id="patient-first-name"
            required
            value={form.firstName}
            onChange={(e) => updateField('firstName', e.target.value)}
            placeholder="Tariq"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="patient-last-name">Last name *</Label>
          <Input
            id="patient-last-name"
            required
            value={form.lastName}
            onChange={(e) => updateField('lastName', e.target.value)}
            placeholder="Hasan"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="patient-dob">Date of birth *</Label>
          <Input
            id="patient-dob"
            type="date"
            required
            max={todayIso}
            value={form.dateOfBirth}
            onChange={(e) => updateField('dateOfBirth', e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="patient-gender">Gender *</Label>
          <Select
            id="patient-gender"
            value={form.gender}
            onChange={(e) => updateField('gender', e.target.value)}
          >
            {GENDER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="patient-blood-group">Blood group</Label>
          <Select
            id="patient-blood-group"
            value={form.bloodGroup}
            onChange={(e) => updateField('bloodGroup', e.target.value)}
          >
            {BLOOD_GROUP_OPTIONS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="patient-phone">Phone number *</Label>
          <Input
            id="patient-phone"
            required
            value={form.phone}
            onChange={(e) => updateField('phone', e.target.value)}
            placeholder="+1-555-0142"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="patient-email">
            Email {form.createPortalAccount ? '*' : '(optional)'}
          </Label>
          <Input
            id="patient-email"
            type="email"
            required={mode === 'create' && form.createPortalAccount}
            value={form.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="patient@synthetic.local"
          />
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Address</p>
        <div className="space-y-1.5">
          <Label htmlFor="patient-line1">Street address</Label>
          <Input
            id="patient-line1"
            value={form.line1}
            onChange={(e) => updateField('line1', e.target.value)}
            placeholder="214 Cedar Park Ave"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="patient-city">City</Label>
            <Input
              id="patient-city"
              value={form.city}
              onChange={(e) => updateField('city', e.target.value)}
              placeholder="Springfield"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="patient-state">State</Label>
            <Input
              id="patient-state"
              value={form.state}
              onChange={(e) => updateField('state', e.target.value)}
              placeholder="IL"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="patient-postal">Postal code</Label>
            <Input
              id="patient-postal"
              value={form.postalCode}
              onChange={(e) => updateField('postalCode', e.target.value)}
              placeholder="62701"
            />
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Emergency Contact
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="patient-emergency-name">Contact name</Label>
            <Input
              id="patient-emergency-name"
              value={form.emergencyName}
              onChange={(e) => updateField('emergencyName', e.target.value)}
              placeholder="Amina Hasan"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="patient-emergency-rel">Relationship</Label>
            <Input
              id="patient-emergency-rel"
              value={form.emergencyRelationship}
              onChange={(e) => updateField('emergencyRelationship', e.target.value)}
              placeholder="Spouse"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="patient-emergency-phone">Contact phone</Label>
            <Input
              id="patient-emergency-phone"
              value={form.emergencyPhone}
              onChange={(e) => updateField('emergencyPhone', e.target.value)}
              placeholder="+1-555-0149"
            />
          </div>
        </div>
      </div>

      {mode === 'create' ? (
        <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3.5 space-y-3">
          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={form.createPortalAccount}
              onChange={(e) => updateField('createPortalAccount', e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>
              <span className="font-medium text-slate-900">
                Create linked Patient Portal login account
              </span>
              <span className="block text-xs text-slate-600">
                Provisions a <code className="font-mono">patient</code> user atomically so this
                patient can sign in and view own records.
              </span>
            </span>
          </label>

          {form.createPortalAccount && (
            <div className="space-y-1.5 pt-1">
              <Label htmlFor="patient-portal-password">Temporary portal password *</Label>
              <Input
                id="patient-portal-password"
                type="password"
                required
                value={form.portalPassword}
                onChange={(e) => updateField('portalPassword', e.target.value)}
                placeholder="Min 8 chars, letter + number"
              />
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5">
          <span className="text-sm font-medium text-slate-700">Record status</span>
          <Select
            aria-label="Record status"
            className="w-40"
            value={form.isActive ? 'true' : 'false'}
            onChange={(e) => updateField('isActive', e.target.value === 'true')}
          >
            <option value="true">Active</option>
            <option value="false">Archived</option>
          </Select>
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting
            ? 'Saving...'
            : mode === 'create'
              ? 'Register Patient'
              : 'Save Changes'}
        </Button>
      </div>
    </form>
  );
}
