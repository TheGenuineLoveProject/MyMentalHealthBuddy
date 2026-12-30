import { useState } from "react";
import { Link } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, CheckCircle, Send } from "lucide-react";
import SEO from "../components/SEO";
import { WellnessPageShell } from "@/components/wellness/WellnessPageShell";
import { pickBenefits } from "@/lib/benefits";
import { apiRequest } from "@/lib/queryClient";
import { SUPPORT_EMAIL } from "@/config/supportEmail";
import "./Contact.css";
import SacredFooter from "../components/sacred/SacredFooter.jsx";
import SafetyNote from "../components/SafetyNote.jsx";

export default function Contact() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: ""
  });
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const contactMutation = useMutation({
    retry: false,
    mutationFn: async (data) => {
      const result = await apiRequest("POST", "/api/contact", data);
      if (result?.ok !== true || result.saved !== true) throw new Error("Save not confirmed");
    },
    onSuccess: () => {
      setSubmitted(true);
      setFormData({ name: "", email: "", message: "" });
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!contactMutation.isPending) contactMutation.mutate(formData);
  };

  return (
    <>
    <WellnessPageShell
      title="Contact Us"
      subtitle="We're here to support you on your wellness journey."
      benefits={pickBenefits(["support", "calm", "clarity", "connection"], 4)}
      clarity={{
        what: "A contact form for questions and feedback.",
        why: "Because your voice matters and we want to help.",
        who: "Anyone with questions, feedback, or who needs support.",
        when: "For non-urgent questions only.",
        where: "Right here, from wherever you are.",
        how: "Fill out the form below."
      }}
    >
      <SEO 
        title="Contact Us"
        description="Get in touch with MyMentalHealthBuddy. We're here to support your mental wellness journey with compassion and care."
      />
      
      <div className="min-h-screen relative overflow-hidden" style={{ background: 'linear-gradient(180deg, var(--glp-paper) 0%, var(--glp-sage-10) 50%, var(--glp-teal-50) 100%)' }}>
        <div className="contact-wrap">
          {/* Contact Form */}
          <div className="max-w-2xl mx-auto">
            <div className="glass-card contact-card" style={{ background: 'var(--glp-paper)', border: '1px solid var(--glp-sage-20)' }}>
              {submitted ? (
                <div role="status" className="text-center py-12">
                  <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6" style={{ background: 'linear-gradient(135deg, var(--glp-sage), var(--glp-teal-400))', boxShadow: '0 12px 32px var(--glp-sage-40)' }}>
                    <CheckCircle className="w-10 h-10 text-white" />
                  </div>
                  <h2 className="text-2xl font-bold mb-3" style={{ color: 'var(--glp-sage-deep)' }}>Message sent</h2>
                  <p className="mb-6" style={{ color: 'var(--glp-ink)' }}>Thank you for reaching out. Your message has been saved.</p>
                  <Link href="/" className="contact-home" data-testid="button-return-home">
                    Return Home <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <>
                  <div className="text-center mb-8">
                    <h2 className="text-2xl font-bold mb-2" style={{ color: 'var(--glp-sage-deep)' }}>Send Us a Message</h2>
                    <p style={{ color: 'var(--glp-ink)' }}>We save your message and use email to notify our team. Please leave out private health details.</p>
                  </div>

                  <p className="contact-notice">This inbox is not monitored for emergencies. In crisis or thinking about suicide? Call or text 988 (Suicide & Crisis Lifeline, US). In an emergency, call 911. Or text HOME to 741741 (Crisis Text Line). <Link href="/crisis">Crisis resources</Link></p>
                  <p className="contact-notice">
                    Email: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
                  </p>
                  <form className="contact-entry" onSubmit={handleSubmit} data-testid="form-contact">
                    <div className="contact-person">
                      <div>
                        <label htmlFor="name" className="block mb-2 text-sm font-medium" style={{ color: 'var(--glp-sage-deep)' }}>Name</label>
                        <input
                          type="text"
                          id="name"
                          name="name" maxLength={100} readOnly={contactMutation.isPending}
                          value={formData.name}
                          onChange={handleChange}
                          required
                          className="w-full px-4 py-3 rounded-xl border-2 transition-all focus:outline-none"
                          style={{ background: 'var(--glp-paper)', borderColor: 'var(--glp-sage-20)', color: 'var(--glp-ink)' }}
                          placeholder="Your name"
                          data-testid="input-name"
                        />
                      </div>
                      <div>
                        <label htmlFor="email" className="block mb-2 text-sm font-medium" style={{ color: 'var(--glp-sage-deep)' }}>Email</label>
                        <input
                          type="email"
                          id="email"
                          name="email" maxLength={254} readOnly={contactMutation.isPending}
                          value={formData.email}
                          onChange={handleChange}
                          required
                          className="w-full px-4 py-3 rounded-xl border-2 transition-all focus:outline-none"
                          style={{ background: 'var(--glp-paper)', borderColor: 'var(--glp-sage-20)', color: 'var(--glp-ink)' }}
                          placeholder="you@example.com"
                          data-testid="input-email"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="message" className="block mb-2 text-sm font-medium" style={{ color: 'var(--glp-sage-deep)' }}>Message</label>
                      <textarea
                        id="message"
                        name="message" maxLength={5000} readOnly={contactMutation.isPending}
                        value={formData.message}
                        onChange={handleChange}
                        required
                        rows={5}
                        className="w-full px-4 py-3 rounded-xl border-2 transition-all focus:outline-none resize-none"
                        style={{ background: 'var(--glp-paper)', borderColor: 'var(--glp-sage-20)', color: 'var(--glp-ink)' }}
                        placeholder="Tell us more about how we can support you..."
                        data-testid="input-message"
                      />
                    </div>

                    {contactMutation.isError && (
                      <p role="alert" className="contact-error">
                        {contactMutation.error?.status === 429
                          ? "Too many submissions. Please try again in 15 minutes."
                          : contactMutation.error?.status === 400
                            ? "Check your name, email and message, then try again."
                            : "We couldn’t confirm your message was saved. Your text is still here. Please try again."}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={contactMutation.isPending}
                      className="w-full inline-flex items-center justify-center gap-3 px-8 py-4 rounded-full font-semibold text-white transition-all hover:opacity-90 disabled:opacity-60"
                      style={{ background: 'linear-gradient(135deg, var(--glp-sage-deep), var(--glp-sage))', boxShadow: '0 8px 24px var(--glp-sage-30)' }}
                      data-testid="button-submit"
                    >
                      {contactMutation.isPending ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin motion-reduce:animate-none" aria-hidden="true" />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-5 h-5" aria-hidden="true" />
                          <span>Send Message</span>
                        </>
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>

          <SafetyNote />

        </div>
      </div>
    </WellnessPageShell>
    <SacredFooter />
  </>
  );
}
