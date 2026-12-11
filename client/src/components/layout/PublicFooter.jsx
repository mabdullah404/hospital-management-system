import { Link } from 'react-router-dom';
import { Clock, Globe, HeartPulse, Mail, MapPin, Phone, PhoneCall } from 'lucide-react';

export function PublicFooter({ settings = null }) {
  const hospitalName = settings?.hospitalName || 'MediCare HMS';
  const hospitalTagline =
    settings?.hospitalTagline || 'আধুনিক ও সমন্বিত ডিজিটাল হাসপাতাল ব্যবস্থাপনা প্ল্যাটফর্ম';

  return (
    <footer className="border-t border-emerald-900 bg-emerald-950 text-emerald-100">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white">
                <HeartPulse className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">{hospitalName}</h2>
                <p className="text-xs text-emerald-300">ডিজিটাল স্বাস্থ্যসেবা</p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-emerald-200/90">
              {hospitalTagline}
            </p>
            {settings?.facebookUrl && (
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-800 bg-emerald-900/60 px-3 py-1.5 text-xs font-medium text-emerald-100 transition hover:bg-emerald-800"
              >
                <Globe className="h-3.5 w-3.5" />
                অফিশিয়াল সামাজিক পাতা
              </a>
            )}
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-white">
              গুরুত্বপূর্ণ লিংক
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-emerald-200">
              <li><Link to="/" className="transition hover:text-white">হোমপেজ</Link></li>
              <li><a href="/#about" className="transition hover:text-white">আমাদের সম্পর্কে</a></li>
              <li><Link to="/doctors" className="transition hover:text-white">ডাক্তার ডিরেক্টরি</Link></li>
              <li><Link to="/register" className="transition hover:text-white">অনলাইন অ্যাপয়েন্টমেন্ট</Link></li>
              <li><Link to="/login" className="transition hover:text-white">পোর্টাল লগইন</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-white">
              বিভাগ ও সেবা
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-emerald-200">
              <li><a href="/#departments" className="transition hover:text-white">চিকিৎসা বিভাগসমূহ</a></li>
              <li><a href="/#services" className="transition hover:text-white">ডায়াগনস্টিক ও ল্যাব সেবা</a></li>
              <li><a href="/#services" className="transition hover:text-white">ফার্মেসি ও ওষুধ সেবা</a></li>
              <li><a href="/#faq" className="transition hover:text-white">সচরাচর জিজ্ঞাসিত প্রশ্ন</a></li>
              <li><Link to="/help" className="transition hover:text-white">সহায়তা কেন্দ্র</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-white">
              যোগাযোগ ও সময়সূচি
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-emerald-200">
              {settings?.contactAddress && (
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{settings.contactAddress}</span>
                </li>
              )}
              {settings?.contactPhone && (
                <li className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 shrink-0 text-emerald-400" />
                  <a href={`tel:${settings.contactPhone}`} className="hover:text-white">{settings.contactPhone}</a>
                </li>
              )}
              {settings?.emergencyPhone && (
                <li className="flex items-center gap-2.5 text-emerald-100">
                  <PhoneCall className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>জরুরি: {settings.emergencyPhone}</span>
                </li>
              )}
              {settings?.contactEmail && (
                <li className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-emerald-400" />
                  <a href={`mailto:${settings.contactEmail}`} className="hover:text-white">{settings.contactEmail}</a>
                </li>
              )}
              {settings?.openingHours && (
                <li className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{settings.openingHours}</span>
                </li>
              )}
              {!settings?.contactAddress &&
                !settings?.contactPhone &&
                !settings?.contactEmail &&
                !settings?.emergencyPhone && (
                  <li className="text-xs text-emerald-300/80">
                    যোগাযোগের তথ্য সুপার অ্যাডমিন সেটিংস থেকে হালনাগাদ করা হবে।
                  </li>
                )}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-emerald-900 pt-6 text-xs text-emerald-300">
          <p>&copy; {new Date().getFullYear()} {hospitalName}. সর্বস্বত্ব সংরক্ষিত।</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/help" className="hover:text-white">গোপনীয়তা নীতি</Link>
            <Link to="/help" className="hover:text-white">ব্যবহারের শর্তাবলি</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
