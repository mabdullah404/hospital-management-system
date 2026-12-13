import { Component } from 'react';
import { AlertTriangle, Home, RotateCw } from 'lucide-react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Prevent crashing the entire React tree; details are omitted from user-facing UI.
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.assign('/');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-screen items-center justify-center bg-[#f6faf7] px-4 py-10"
        >
          <div className="w-full max-w-md rounded-2xl border border-emerald-100 bg-white p-6 text-center shadow-xl shadow-emerald-950/5 sm:p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold text-slate-900">
              অপ্রত্যাশিত একটি ত্রুটি হয়েছে
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              পাতাটি প্রদর্শনে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় লোড করুন অথবা হোমপেজে ফিরে যান।
            </p>
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:bg-emerald-900"
              >
                <RotateCw className="h-4 w-4" />
                পুনরায় লোড করুন
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50"
              >
                <Home className="h-4 w-4" />
                হোমপেজে ফিরুন
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
