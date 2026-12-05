'use client';

import { useState } from 'react';
import { Send, CheckCircle2, MessageCircle, Phone } from 'lucide-react';
import { COMPANY } from '@/lib/company';
import { track } from '@/lib/track';
import { sendLead } from '@/components/lead-form';

export function ContactInteractive() {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Enter your name.');
    const c = contact.trim();
    if (!/^\S+@\S+\.\S+$/.test(c) && c.replace(/\D/g, '').length < 10) return setError('Enter a 10-digit mobile number or an email address.');
    setError('');
    setBusy(true);
    try {
      await sendLead({ kind: 'contact', name, phone: c, message: message || undefined });
      track('contact_form_submit');
      setSubmitted(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const whatsappUrl = `https://wa.me/${COMPANY.phone?.replace(/\D/g, '') || '919664403568'}?text=${encodeURIComponent('Hello Mere Points, I have an inquiry about my shop.')}`;

  return (
    <div className="mt-8 space-y-6">
      {/* Quick Action Buttons: Call & WhatsApp */}
      <div className="grid gap-3 sm:grid-cols-2">
        {COMPANY.phone && (
          <a
            href={`tel:${COMPANY.phone}`}
            onClick={() => track('call_click')}
            className="flex items-center justify-center gap-2.5 rounded-2xl bg-forest px-5 py-4 font-bold text-white shadow-md transition hover:bg-forest-dark active:scale-[0.99]"
          >
            <Phone size={18} className="text-haldi" />
            <span>Call us ({COMPANY.phone.replace('+91', '+91 ')})</span>
          </a>
        )}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('whatsapp_click')}
          className="flex items-center justify-center gap-2.5 rounded-2xl bg-[#25D366] px-5 py-4 font-bold text-white shadow-md transition hover:brightness-105 active:scale-[0.99]"
        >
          <MessageCircle size={18} />
          <span>Chat on WhatsApp</span>
        </a>
      </div>

      {/* Interactive Contact Form */}
      <div className="rounded-2xl border border-line bg-cream/40 p-6">
        <h3 className="text-xl font-bold text-soil">Send us a message</h3>
        <p className="mt-1 text-sm text-muted">
          Fill this form and our support team will reply within 1 working day.
        </p>

        {submitted ? (
          <div className="mt-6 flex items-start gap-3 rounded-xl bg-forest-50 p-5 ring-1 ring-forest/20">
            <CheckCircle2 className="mt-0.5 shrink-0 text-forest" size={24} />
            <div>
              <p className="font-bold text-forest">Thank you, {name}!</p>
              <p className="mt-1 text-sm text-soil/80">
                Your message has been received. Our team will contact you shortly on <b>{contact}</b>.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setMessage('');
                }}
                className="mt-3 text-xs font-semibold text-forest underline hover:text-forest-dark"
              >
                Send another message
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                  Your Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ramesh Kumar"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-soil placeholder:text-muted focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                  Mobile / Email *
                </label>
                <input
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="e.g. 9876543210 or name@shop.com"
                  className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-soil placeholder:text-muted focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                Your Message / Inquiry
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can we help your shop?"
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-soil placeholder:text-muted focus:border-forest focus:outline-none focus:ring-1 focus:ring-forest"
              />
            </div>
            {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-forest px-6 py-3 font-bold text-white shadow-md transition hover:bg-forest-dark active:scale-[0.99] disabled:opacity-50"
            >
              <Send size={16} className="text-haldi" />
              <span>{busy ? 'Sending…' : 'Submit message'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
