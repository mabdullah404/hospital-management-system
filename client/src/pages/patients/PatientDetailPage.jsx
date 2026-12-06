import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Edit2,
  MapPin,
  Phone,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { patientApi } from '@/services/patientApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { PatientForm } from '@/components/patients/PatientForm';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

const SEVERITY_TONES = {
  mild: 'blue',
  moderate: 'amber',
  severe: 'rose',
};

export function PatientDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const canEditDemographics = user?.role === ROLES.RECEPTIONIST;
  const isClinical = user?.role === ROLES.DOCTOR || user?.role === ROLES.NURSE;
  const isAccountant = user?.role === ROLES.ACCOUNTANT;

  const [patient, setPatient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [editDemoOpen, setEditDemoOpen] = useState(false);
  const [editClinicalOpen, setEditClinicalOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Clinical editing state (doctor/nurse only)
  const [allergiesDraft, setAllergiesDraft] = useState([]);
  const [conditionsText, setConditionsText] = useState('');

  const fetchPatient = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await patientApi.getPatient(id);
      setPatient(res.data?.patient || null);
    } catch (err) {
      setError(err.message || 'Unable to load patient details.');
      setPatient(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchPatient();
  }, [fetchPatient]);

  async function handleDemographicsSubmit(payload) {
    setModalError('');
    setSubmitting(true);
    try {
      const res = await patientApi.updatePatient(id, payload);
      setPatient(res.data?.patient || null);
      setEditDemoOpen(false);
      setFeedback('Patient demographic details updated.');
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function openClinicalModal() {
    setAllergiesDraft(
      (patient?.allergies || []).map((a) => ({
        substance: a.substance || '',
        reaction: a.reaction || '',
        severity: a.severity || 'mild',
      }))
    );
    setConditionsText((patient?.chronicConditions || []).join(', '));
    setModalError('');
    setEditClinicalOpen(true);
  }

  async function handleClinicalSubmit(event) {
    event.preventDefault();
    setModalError('');

    const hasBlankSubstance = allergiesDraft.some((item) => !item.substance.trim());
    if (hasBlankSubstance) {
      setModalError(
        'Each allergy row must include a substance name, or remove blank rows before saving.'
      );
      return;
    }

    setSubmitting(true);

    try {
      const cleanedAllergies = allergiesDraft.map((item) => ({
        substance: item.substance.trim(),
        reaction: item.reaction.trim(),
        severity: item.severity,
      }));

      const cleanedConditions = conditionsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await patientApi.updatePatient(id, {
        allergies: cleanedAllergies,
        chronicConditions: cleanedConditions,
      });

      setPatient(res.data?.patient || null);
      setEditClinicalOpen(false);
      setFeedback('Clinical background (allergies & chronic conditions) updated.');
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/app/patients">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              Back to Directory
            </Button>
          </Link>

          {patient && canEditDemographics && (
            <Button
              onClick={() => {
                setModalError('');
                setEditDemoOpen(true);
              }}
            >
              <Edit2 className="h-4 w-4" />
              Edit Patient Info
            </Button>
          )}
        </div>

        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        {loading && (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Loading patient record...
            </CardContent>
          </Card>
        )}

        {!loading && error && (
          <Alert tone="rose" className="flex items-center justify-between gap-4">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={fetchPatient}>
              Retry
            </Button>
          </Alert>
        )}

        {!loading && patient && (
          <>
            {/* Patient Header Summary */}
            <Card>
              <CardHeader>
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="blue" className="font-mono">
                        {patient.mrn}
                      </Badge>
                      <Badge tone={patient.isActive ? 'emerald' : 'rose'}>
                        {patient.isActive ? 'Active' : 'Archived'}
                      </Badge>
                      <Badge tone={patient.userId ? 'blue' : 'slate'}>
                        {patient.userId ? 'Portal Linked' : 'No Portal Account'}
                      </Badge>
                    </div>
                    <CardTitle className="mt-2 text-2xl">
                      {patient.firstName} {patient.lastName}
                    </CardTitle>
                    {!isAccountant && (
                      <CardDescription className="mt-1">
                        DOB: {formatDate(patient.dateOfBirth)} •{' '}
                        <span className="capitalize">
                          {String(patient.gender || '').replace(/_/g, ' ')}
                        </span>{' '}
                        • Blood Group: {patient.bloodGroup || 'Unknown'}
                      </CardDescription>
                    )}
                  </div>
                </div>
              </CardHeader>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Phone className="h-4 w-4 text-blue-600" />
                    Contact Details
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">Phone</span>
                    <span className="font-medium text-slate-900">{patient.phone}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">Email</span>
                    <span className="font-medium text-slate-900">{patient.email || '—'}</span>
                  </div>
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 text-slate-500">
                      <MapPin className="h-3.5 w-3.5" />
                      Address
                    </p>
                    <p className="text-slate-900">
                      {[
                        patient.address?.line1,
                        patient.address?.city,
                        patient.address?.state,
                        patient.address?.postalCode,
                      ]
                        .filter(Boolean)
                        .join(', ') || 'No address recorded'}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {!isAccountant && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ShieldAlert className="h-4 w-4 text-blue-600" />
                      Emergency Contact
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="flex justify-between border-b border-slate-100 pb-2">
                      <span className="text-slate-500">Contact Name</span>
                      <span className="font-medium text-slate-900">
                        {patient.emergencyContact?.name || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-2">
                      <span className="text-slate-500">Relationship</span>
                      <span className="font-medium text-slate-900">
                        {patient.emergencyContact?.relationship || '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Phone</span>
                      <span className="font-medium text-slate-900">
                        {patient.emergencyContact?.phone || '—'}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Clinical PHI Card — Rendered strictly for Doctor and Nurse roles */}
            {isClinical && (
              <Card className="border-rose-200/80">
                <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Activity className="h-5 w-5 text-rose-600" />
                      Clinical Background (PHI)
                    </CardTitle>
                    <CardDescription>
                      Protected allergies &amp; chronic conditions visible only to assigned clinical
                      care staff.
                    </CardDescription>
                  </div>
                  <Button variant="outline" onClick={openClinicalModal}>
                    <Edit2 className="h-4 w-4" />
                    Update Clinical Background
                  </Button>
                </CardHeader>
                <CardContent className="grid gap-6 md:grid-cols-2">
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Recorded Allergies
                    </p>
                    {(patient.allergies || []).length === 0 ? (
                      <p className="text-sm text-slate-500">No known allergies recorded.</p>
                    ) : (
                      <ul className="space-y-2">
                        {patient.allergies.map((allergy, idx) => (
                          <li
                            key={`${allergy.substance}-${idx}`}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm"
                          >
                            <div>
                              <p className="font-medium text-slate-900">{allergy.substance}</p>
                              {allergy.reaction && (
                                <p className="text-xs text-slate-500">{allergy.reaction}</p>
                              )}
                            </div>
                            <Badge tone={SEVERITY_TONES[allergy.severity] || 'blue'}>
                              {allergy.severity}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Chronic Conditions
                    </p>
                    {(patient.chronicConditions || []).length === 0 ? (
                      <p className="text-sm text-slate-500">No chronic conditions recorded.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {patient.chronicConditions.map((cond, idx) => (
                          <Badge key={`${cond}-${idx}`} tone="slate">
                            {cond}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}

        {canEditDemographics && patient && (
          <Modal
            open={editDemoOpen}
            onClose={() => setEditDemoOpen(false)}
            title="Edit Patient Information"
            description={`Update demographic and contact details for ${patient.mrn}`}
          >
            <PatientForm
              key={patient.id}
              mode="edit"
              initialPatient={patient}
              onSubmit={handleDemographicsSubmit}
              onCancel={() => setEditDemoOpen(false)}
              submitting={submitting}
              serverError={modalError}
            />
          </Modal>
        )}

        {isClinical && patient && (
          <Modal
            open={editClinicalOpen}
            onClose={() => setEditClinicalOpen(false)}
            title="Update Clinical Background"
            description={`Authorized clinical update for ${patient.firstName} ${patient.lastName} (${patient.mrn})`}
          >
            <form onSubmit={handleClinicalSubmit} className="space-y-4">
              {modalError && <Alert tone="rose">{modalError}</Alert>}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Allergies</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setAllergiesDraft((prev) => [
                        ...prev,
                        { substance: '', reaction: '', severity: 'mild' },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Allergy
                  </Button>
                </div>

                {allergiesDraft.length === 0 && (
                  <p className="text-xs text-slate-500">No allergies added yet.</p>
                )}

                {allergiesDraft.map((item, idx) => (
                  <div key={idx} className="grid gap-2 rounded-lg border border-slate-200 p-2.5 sm:grid-cols-12">
                    <Input
                      className="sm:col-span-4"
                      placeholder="Substance"
                      value={item.substance}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAllergiesDraft((prev) =>
                          prev.map((row, rIdx) => (rIdx === idx ? { ...row, substance: val } : row))
                        );
                      }}
                    />
                    <Input
                      className="sm:col-span-4"
                      placeholder="Reaction"
                      value={item.reaction}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAllergiesDraft((prev) =>
                          prev.map((row, rIdx) => (rIdx === idx ? { ...row, reaction: val } : row))
                        );
                      }}
                    />
                    <Select
                      className="sm:col-span-3"
                      value={item.severity}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAllergiesDraft((prev) =>
                          prev.map((row, rIdx) => (rIdx === idx ? { ...row, severity: val } : row))
                        );
                      }}
                    >
                      <option value="mild">Mild</option>
                      <option value="moderate">Moderate</option>
                      <option value="severe">Severe</option>
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="sm:col-span-1"
                      aria-label="Remove allergy"
                      onClick={() =>
                        setAllergiesDraft((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                      }
                    >
                      <Trash2 className="h-4 w-4 text-rose-600" />
                    </Button>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="chronic-conditions">Chronic conditions (comma-separated)</Label>
                <Input
                  id="chronic-conditions"
                  value={conditionsText}
                  onChange={(e) => setConditionsText(e.target.value)}
                  placeholder="Hypertension, Mild Asthma"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditClinicalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Clinical Background'}
                </Button>
              </div>
            </form>
          </Modal>
        )}
      </div>
    </AppShell>
  );
}
