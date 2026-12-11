import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { settingsApi } from '@/services/settingsApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

export function HospitalSettingsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [form, setForm] = useState({
    currencyCode: 'USD',
    currencySymbol: '$',
    minorUnitDigits: '2',
    defaultTaxRatePercent: '0',
    requireBedCleaning: true,
    allowPartialPaymentDischarge: false,
    hospitalName: '',
    hospitalTagline: '',
    contactAddress: '',
    contactPhone: '',
    contactEmail: '',
    emergencyPhone: '',
    openingHours: '',
    facebookUrl: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    settingsApi
      .getSettings()
      .then((res) => {
        if (!active) return;
        const s = res.data?.settings;
        if (s) {
          setForm({
            currencyCode: s.currencyCode || 'USD',
            currencySymbol: s.currencySymbol || '$',
            minorUnitDigits: String(s.minorUnitDigits ?? 2),
            defaultTaxRatePercent: String(s.defaultTaxRatePercent ?? 0),
            requireBedCleaning: Boolean(s.requireBedCleaning),
            allowPartialPaymentDischarge: Boolean(s.allowPartialPaymentDischarge),
            hospitalName: s.hospitalName || '',
            hospitalTagline: s.hospitalTagline || '',
            contactAddress: s.contactAddress || '',
            contactPhone: s.contactPhone || '',
            contactEmail: s.contactEmail || '',
            emergencyPhone: s.emergencyPhone || '',
            openingHours: s.openingHours || '',
            facebookUrl: s.facebookUrl || '',
          });
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load hospital settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setFeedback('');

    const code = form.currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) {
      setError('Currency code must be a 3-letter ISO code (e.g. USD).');
      return;
    }
    if (!form.currencySymbol.trim()) {
      setError('Currency symbol is required.');
      return;
    }
    const digits = Number(form.minorUnitDigits);
    if (![0, 2, 3].includes(digits)) {
      setError('Minor unit digits must be 0, 2, or 3.');
      return;
    }
    const tax = Number(form.defaultTaxRatePercent);
    if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
      setError('Default tax rate percent must be between 0 and 100.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        currencyCode: code,
        currencySymbol: form.currencySymbol.trim(),
        minorUnitDigits: digits,
        defaultTaxRatePercent: tax,
        allowPartialPaymentDischarge: Boolean(form.allowPartialPaymentDischarge),
        ...(isSuperAdmin
          ? {
              requireBedCleaning: Boolean(form.requireBedCleaning),
              hospitalName: form.hospitalName.trim(),
              hospitalTagline: form.hospitalTagline.trim(),
              contactAddress: form.contactAddress.trim(),
              contactPhone: form.contactPhone.trim(),
              contactEmail: form.contactEmail.trim(),
              emergencyPhone: form.emergencyPhone.trim(),
              openingHours: form.openingHours.trim(),
              facebookUrl: form.facebookUrl.trim(),
            }
          : {}),
      };
      const res = await settingsApi.updateSettings(payload);
      const updated = res.data?.settings;
      if (updated) {
        setForm({
          currencyCode: updated.currencyCode,
          currencySymbol: updated.currencySymbol,
          minorUnitDigits: String(updated.minorUnitDigits),
          defaultTaxRatePercent: String(updated.defaultTaxRatePercent),
          requireBedCleaning: Boolean(updated.requireBedCleaning),
          allowPartialPaymentDischarge: Boolean(updated.allowPartialPaymentDischarge),
          hospitalName: updated.hospitalName || '',
          hospitalTagline: updated.hospitalTagline || '',
          contactAddress: updated.contactAddress || '',
          contactPhone: updated.contactPhone || '',
          contactEmail: updated.contactEmail || '',
          emergencyPhone: updated.emergencyPhone || '',
          openingHours: updated.openingHours || '',
          facebookUrl: updated.facebookUrl || '',
        });
      }
      setFeedback('Hospital settings updated successfully.');
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to update hospital settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Hospital Settings
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Configure billing currency, minor-unit precision, default tax, and discharge rules.
            </p>
          </div>
          <Badge tone={isSuperAdmin ? 'blue' : 'emerald'}>
            {isSuperAdmin ? 'Super Admin (Full Control)' : 'Accountant (Billing & Tax)'}
          </Badge>
        </div>

        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-blue-600" />
              Global Configuration
            </CardTitle>
            <CardDescription>
              Invoices enforce matching currency codes against active Service Catalog items.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-slate-500">Loading settings...</p>
            ) : (
              <form onSubmit={handleSave} noValidate className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <Label htmlFor="set-currency">Currency Code (ISO)</Label>
                    <Input
                      id="set-currency"
                      maxLength={3}
                      value={form.currencyCode}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, currencyCode: e.target.value.toUpperCase() }))
                      }
                    />
                  </div>
                  <div>
                    <Label htmlFor="set-symbol">Currency Symbol</Label>
                    <Input
                      id="set-symbol"
                      maxLength={5}
                      value={form.currencySymbol}
                      onChange={(e) => setForm((p) => ({ ...p, currencySymbol: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="set-digits">Minor Unit Digits</Label>
                    <select
                      id="set-digits"
                      value={form.minorUnitDigits}
                      onChange={(e) => setForm((p) => ({ ...p, minorUnitDigits: e.target.value }))}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      <option value="0">0 (e.g. JPY)</option>
                      <option value="2">2 (e.g. USD, BDT)</option>
                      <option value="3">3 (e.g. KWD)</option>
                    </select>
                  </div>
                </div>

                <div className="max-w-xs">
                  <Label htmlFor="set-tax">Default Tax Rate (%)</Label>
                  <Input
                    id="set-tax"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={form.defaultTaxRatePercent}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, defaultTaxRatePercent: e.target.value }))
                    }
                  />
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <label className="flex items-center gap-2 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      checked={form.allowPartialPaymentDischarge}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          allowPartialPaymentDischarge: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    Allow Partial-Payment Discharge Clearance
                  </label>

                  <label className="flex items-center gap-2 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      disabled={!isSuperAdmin}
                      checked={form.requireBedCleaning}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, requireBedCleaning: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 disabled:opacity-50"
                    />
                    Require Bed Cleaning Before Availability
                    {!isSuperAdmin && (
                      <span className="text-xs text-slate-500">(Super Admin only)</span>
                    )}
                  </label>
                </div>

                {isSuperAdmin && (
                  <div className="space-y-4 rounded-xl border border-emerald-100 bg-emerald-50/40 p-4">
                    <div>
                      <h3 className="text-sm font-semibold text-emerald-950">
                        Public Hospital Information &amp; Contact (পাবলিক ওয়েবসাইট তথ্য)
                      </h3>
                      <p className="text-xs text-slate-600">
                        এই তথ্যগুলো পাবলিক হোমপেজ ও ফুটারে প্রদর্শিত হবে। ফাঁকা রাখলে ডিফল্ট/অপ্রদর্শিত থাকবে।
                      </p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="set-hospital-name">Hospital Name</Label>
                        <Input
                          id="set-hospital-name"
                          value={form.hospitalName}
                          onChange={(e) => setForm((p) => ({ ...p, hospitalName: e.target.value }))}
                          placeholder="MediCare HMS"
                        />
                      </div>
                      <div>
                        <Label htmlFor="set-hospital-tagline">Tagline</Label>
                        <Input
                          id="set-hospital-tagline"
                          value={form.hospitalTagline}
                          onChange={(e) => setForm((p) => ({ ...p, hospitalTagline: e.target.value }))}
                          placeholder="সুস্থ থাকুন, নিরাপদ থাকুন"
                        />
                      </div>
                      <div>
                        <Label htmlFor="set-contact-phone">Contact Phone</Label>
                        <Input
                          id="set-contact-phone"
                          value={form.contactPhone}
                          onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
                          placeholder="+880..."
                        />
                      </div>
                      <div>
                        <Label htmlFor="set-emergency-phone">Emergency Phone (24/7)</Label>
                        <Input
                          id="set-emergency-phone"
                          value={form.emergencyPhone}
                          onChange={(e) => setForm((p) => ({ ...p, emergencyPhone: e.target.value }))}
                          placeholder="+880..."
                        />
                      </div>
                      <div>
                        <Label htmlFor="set-contact-email">Contact Email</Label>
                        <Input
                          id="set-contact-email"
                          type="email"
                          value={form.contactEmail}
                          onChange={(e) => setForm((p) => ({ ...p, contactEmail: e.target.value }))}
                          placeholder="info@hospital.example"
                        />
                      </div>
                      <div>
                        <Label htmlFor="set-opening-hours">Opening Hours</Label>
                        <Input
                          id="set-opening-hours"
                          value={form.openingHours}
                          onChange={(e) => setForm((p) => ({ ...p, openingHours: e.target.value }))}
                          placeholder="২৪ ঘণ্টা জরুরি বিভাগ খোলা"
                        />
                      </div>
                      <div>
                        <Label htmlFor="set-contact-address">Address</Label>
                        <Input
                          id="set-contact-address"
                          value={form.contactAddress}
                          onChange={(e) => setForm((p) => ({ ...p, contactAddress: e.target.value }))}
                          placeholder="হাসপাতালের ঠিকানা"
                        />
                      </div>
                      <div>
                        <Label htmlFor="set-facebook-url">Facebook / Social URL</Label>
                        <Input
                          id="set-facebook-url"
                          value={form.facebookUrl}
                          onChange={(e) => setForm((p) => ({ ...p, facebookUrl: e.target.value }))}
                          placeholder="https://facebook.com/..."
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Settings'}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
