import { useCallback, useEffect, useState } from 'react';
import { Download, FileText, FlaskConical, HeartPulse, Phone, Pill, Save } from 'lucide-react';
import { aiApi } from '@/services/aiApi';
import { labApi } from '@/services/labApi';
import { medicalRecordsApi } from '@/services/medicalRecordsApi';
import { patientApi } from '@/services/patientApi';
import { AppShell } from '@/components/layout/AppShell';
import { AiAssistPanel } from '@/components/ai/AiAssistPanel';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function calculateAge(iso) {
  if (!iso) return '—';
  const dob = new Date(iso);
  if (Number.isNaN(dob.getTime())) return '—';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) age -= 1;
  return `${age} বছর`;
}

export function MyPatientProfilePage() {
  const [patient, setPatient] = useState(null);
  const [emr, setEmr] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [contactForm, setContactForm] = useState({
    phone: '',
    line1: '',
    city: '',
    state: '',
    postalCode: '',
    emergencyName: '',
    emergencyRelationship: '',
    emergencyPhone: '',
  });

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await patientApi.getMyPatientProfile();
      const record = res.data?.patient;
      setPatient(record);
      setContactForm({
        phone: record?.phone || '',
        line1: record?.address?.line1 || '',
        city: record?.address?.city || '',
        state: record?.address?.state || '',
        postalCode: record?.address?.postalCode || '',
        emergencyName: record?.emergencyContact?.name || '',
        emergencyRelationship: record?.emergencyContact?.relationship || '',
        emergencyPhone: record?.emergencyContact?.phone || '',
      });
      if (record?.id) {
        try {
          const emrRes = await medicalRecordsApi.getPatientEmr(record.id);
          setEmr(emrRes.data || null);
        } catch {
          setEmr(null);
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to load your patient health profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function handleSave(event) {
    event.preventDefault();
    setFeedback('');
    setError('');
    setSubmitting(true);

    try {
      const res = await patientApi.updateMyPatientProfile({
        phone: contactForm.phone.trim(),
        address: {
          line1: contactForm.line1.trim(),
          city: contactForm.city.trim(),
          state: contactForm.state.trim(),
          postalCode: contactForm.postalCode.trim(),
        },
        emergencyContact: {
          name: contactForm.emergencyName.trim(),
          relationship: contactForm.emergencyRelationship.trim(),
          phone: contactForm.emergencyPhone.trim(),
        },
      });
      setPatient(res.data?.patient || patient);
      setFeedback('আপনার যোগাযোগ ও জরুরি তথ্য সংরক্ষণ করা হয়েছে।');
    } catch (err) {
      setError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900">
            আমার স্বাস্থ্য নথি
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            আপনার রোগী পরিচিতি, চিকিৎসা তথ্য এবং জরুরি যোগাযোগের তথ্য দেখুন।
          </p>
        </div>

        {loading && (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              স্বাস্থ্য নথি লোড হচ্ছে...
            </CardContent>
          </Card>
        )}

        {!loading && error && !patient && (
          <Alert tone="amber" className="flex items-center justify-between gap-4">
            <span>{error} Contact the reception desk to link your MRN profile.</span>
            <Button size="sm" variant="outline" onClick={loadProfile}>
              Retry
            </Button>
          </Alert>
        )}

        {!loading && patient && (
          <>
            {feedback && <Alert tone="emerald">{feedback}</Alert>}
            {error && <Alert tone="rose">{error}</Alert>}

            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-1">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <HeartPulse className="h-4 w-4 text-emerald-700" />
                      রোগীর পরিচয়
                    </CardTitle>
                    <Badge tone="blue" className="font-mono">
                      {patient.mrn}
                    </Badge>
                  </div>
                  <CardDescription>হাসপাতাল চিকিৎসা দল দ্বারা পরিচালিত</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  <div className="flex justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">রোগী</span>
                    <span className="font-medium text-slate-900">
                      {patient.firstName} {patient.lastName}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">জন্ম তারিখ</span>
                    <span className="text-slate-900">{formatDate(patient.dateOfBirth)}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">বয়স</span>
                    <span className="text-slate-900">{calculateAge(patient.dateOfBirth)}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">লিঙ্গ</span>
                    <span className="capitalize text-slate-900">
                      {String(patient.gender || '—').replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-slate-100 pb-2">
                    <span className="text-slate-500">রক্তের গ্রুপ</span>
                    <Badge tone="slate">{patient.bloodGroup || 'Unknown'}</Badge>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-semibold text-slate-500">অ্যালার্জি</p>
                    {(patient.allergies || []).length === 0 ? (
                      <p className="text-xs text-slate-500">কোনো তথ্য নেই</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {patient.allergies.map((a, idx) => (
                          <Badge key={idx} tone="rose">
                            {a.substance} ({a.severity})
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="border-t border-slate-100 pt-2">
                    <p className="mb-1 text-xs font-semibold uppercase text-slate-500">
                      দীর্ঘমেয়াদি রোগ
                    </p>
                    {(patient.chronicConditions || []).length === 0 ? (
                      <p className="text-xs text-slate-500">কোনো তথ্য নেই</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {patient.chronicConditions.map((condition, idx) => (
                          <Badge key={`${condition}-${idx}`} tone="slate">
                            {condition}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Phone className="h-4 w-4 text-emerald-700" />
                    যোগাযোগ ও জরুরি তথ্য
                  </CardTitle>
                  <CardDescription>
                    ফোন, ঠিকানা এবং জরুরি যোগাযোগের তথ্য আপডেট করুন।
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSave} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="self-phone">ফোন নম্বর</Label>
                      <Input
                        id="self-phone"
                        aria-label="ফোন নম্বর"
                        required
                        value={contactForm.phone}
                        onChange={(e) =>
                          setContactForm((prev) => ({ ...prev, phone: e.target.value }))
                        }
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="self-line1">বাড়ি/রোড</Label>
                        <Input
                          id="self-line1"
                          value={contactForm.line1}
                          onChange={(e) =>
                            setContactForm((prev) => ({ ...prev, line1: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="self-city">এলাকা/শহর</Label>
                        <Input
                          id="self-city"
                          value={contactForm.city}
                          onChange={(e) =>
                            setContactForm((prev) => ({ ...prev, city: e.target.value }))
                          }
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="self-state">জেলা</Label>
                          <Input
                            id="self-state"
                            value={contactForm.state}
                            onChange={(e) =>
                              setContactForm((prev) => ({ ...prev, state: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="self-postal">পোস্টাল কোড</Label>
                          <Input
                            id="self-postal"
                            value={contactForm.postalCode}
                            onChange={(e) =>
                              setContactForm((prev) => ({ ...prev, postalCode: e.target.value }))
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="self-em-name">জরুরি যোগাযোগের নাম</Label>
                        <Input
                          id="self-em-name"
                          value={contactForm.emergencyName}
                          onChange={(e) =>
                            setContactForm((prev) => ({ ...prev, emergencyName: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="self-em-rel">সম্পর্ক</Label>
                        <Input
                          id="self-em-rel"
                          value={contactForm.emergencyRelationship}
                          onChange={(e) =>
                            setContactForm((prev) => ({
                              ...prev,
                              emergencyRelationship: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="self-em-phone">জরুরি ফোন</Label>
                        <Input
                          id="self-em-phone"
                          value={contactForm.emergencyPhone}
                          onChange={(e) =>
                            setContactForm((prev) => ({ ...prev, emergencyPhone: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button type="submit" disabled={submitting}>
                        <Save className="h-4 w-4" />
                        {submitting ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* Read-Only Vitals & Finalized Encounters */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <HeartPulse className="h-4 w-4 text-blue-600" />
                    Recent Vital Signs
                  </CardTitle>
                  <CardDescription>Read-only measurements recorded by your care team.</CardDescription>
                </CardHeader>
                <CardContent>
                  {!emr?.recentVitals?.length ? (
                    <p className="text-sm text-slate-500">No vital signs recorded yet.</p>
                  ) : (
                    <ul className="space-y-2 text-xs text-slate-700">
                      {emr.recentVitals.map((v) => (
                        <li
                          key={v.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5"
                        >
                          <span>
                            {v.systolicBp && v.diastolicBp
                              ? `BP ${v.systolicBp}/${v.diastolicBp} mmHg`
                              : ''}
                            {v.heartRate ? ` • HR ${v.heartRate} bpm` : ''}
                            {v.temperatureC ? ` • Temp ${v.temperatureC}°C` : ''}
                            {v.spo2 ? ` • SpO2 ${v.spo2}%` : ''}
                          </span>
                          <span className="text-slate-400">{formatDate(v.recordedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-4 w-4 text-blue-600" />
                    Finalized Clinical Summaries
                  </CardTitle>
                  <CardDescription>
                    Only finalized consultation summaries are visible in your portal.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {!emr?.encounters?.filter((e) => e.status === 'Finalized').length ? (
                    <p className="text-sm text-slate-500">No finalized encounters yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {emr.encounters
                        .filter((e) => e.status === 'Finalized')
                        .map((enc) => (
                          <div
                            key={enc.id}
                            className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900">
                                {enc.encounterNo}
                              </span>
                              <Badge tone="emerald">Finalized</Badge>
                            </div>
                            <p className="mt-1 font-medium text-slate-900">
                              Diagnosis: {enc.diagnosis}
                            </p>
                            {enc.careInstructions && (
                              <p className="mt-0.5 text-slate-600">
                                Instructions: {enc.careInstructions}
                              </p>
                            )}
                            <p className="mt-1 text-slate-400">
                              {enc.doctor?.fullName || 'Physician'} • {formatDate(enc.finalizedAt)}
                            </p>
                            {enc.addendums?.length > 0 && (
                              <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                                {enc.addendums.map((add, idx) => (
                                  <li key={idx} className="text-slate-600">
                                    Addendum: {add.note}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card id="prescriptions">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Pill className="h-4 w-4 text-emerald-600" />
                  Prescription History
                </CardTitle>
                <CardDescription>
                  Read-only finalized digital prescriptions issued by your care team.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!emr?.prescriptions?.filter((rx) => rx.status === 'Finalized').length ? (
                  <p className="text-sm text-slate-500">No finalized prescriptions yet.</p>
                ) : (
                  <div className="space-y-3">
                    {emr.prescriptions
                      .filter((rx) => rx.status === 'Finalized')
                      .map((rx) => (
                        <div
                          key={rx.id}
                          className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              {rx.prescriptionNo}
                            </span>
                            <Badge tone="emerald">Finalized</Badge>
                          </div>
                          <p className="mt-1 text-slate-500">
                            {rx.doctor?.fullName || 'Prescribing Clinician'} •{' '}
                            {formatDate(rx.finalizedAt)}
                          </p>
                          <ul className="mt-2 space-y-1 text-slate-700">
                            {rx.medications.map((med, idx) => (
                              <li key={idx}>
                                <strong>{med.name}</strong> — {med.dosage} • {med.frequency} •{' '}
                                {med.duration} • {med.route}
                                {med.instructions ? ` (${med.instructions})` : ''}
                              </li>
                            ))}
                          </ul>
                          {rx.notes && (
                            <p className="mt-1.5 text-slate-600">Notes: {rx.notes}</p>
                          )}
                          <div className="mt-3">
                            <AiAssistPanel
                              title="AI Medication Guide"
                              description="Plain-language explanation of your finalized prescription."
                              buttonLabel="Explain My Medications"
                              onInvoke={() => aiApi.explainPrescription(rx.id)}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card id="labs">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FlaskConical className="h-4 w-4 text-blue-600" />
                  Laboratory Reports
                </CardTitle>
                <CardDescription>
                  Read-only published laboratory results and downloadable attachments.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!emr?.labOrders?.filter((l) => l.status === 'Published').length ? (
                  <p className="text-sm text-slate-500">No published laboratory reports yet.</p>
                ) : (
                  <div className="space-y-3">
                    {emr.labOrders
                      .filter((l) => l.status === 'Published')
                      .map((lab) => (
                        <div
                          key={lab.id}
                          className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              {lab.orderNo} — {lab.testName}
                            </span>
                            <Badge tone="emerald">Published</Badge>
                          </div>
                          <p className="mt-1 text-slate-500">
                            {lab.publisher?.fullName || 'Clinical Team'} •{' '}
                            {formatDate(lab.publishedAt)}
                          </p>
                          {lab.results?.length > 0 && (
                            <ul className="mt-2 space-y-1 text-slate-700">
                              {lab.results.map((r, idx) => (
                                <li key={idx}>
                                  <strong>{r.parameter}:</strong> {r.value} {r.unit}{' '}
                                  {r.referenceRange ? `(Ref: ${r.referenceRange})` : ''} —{' '}
                                  <span>{r.flag}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {lab.interpretation && (
                            <p className="mt-1.5 text-slate-600">
                              Interpretation: {lab.interpretation}
                            </p>
                          )}
                          {lab.attachments?.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {lab.attachments.map((att) => (
                                <a
                                  key={att.id}
                                  href={labApi.getFileDownloadUrl(att.id)}
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 font-medium text-blue-700 hover:bg-blue-50"
                                >
                                  <Download className="h-3 w-3" />
                                  {att.originalName}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
