import HeroAndProductPreview from "@/sections/hero-and-product-preview/App.jsx";
import "@/sections/hero-and-product-preview/style.css";
import CustomerLogos from "@/sections/customer-logos/App.jsx";
import "@/sections/customer-logos/style.css";
import OneInboxAcrossChannels from "@/sections/one-inbox-across-channels/App.jsx";
import "@/sections/one-inbox-across-channels/style.css";
import CompleteHelpDesk from "@/sections/complete-help-desk/App.jsx";
import "@/sections/complete-help-desk/style.css";
import ExplainSection from "@/sections/explain-section/App.jsx";
import "@/sections/explain-section/style.css";
import PrincipleStrip from "@/sections/principle-strip/App.jsx";
import "@/sections/principle-strip/style.css";
import ProactiveSupport from "@/sections/proactive-support/App.jsx";
import "@/sections/proactive-support/style.css";
import ManifestoQuote from "@/sections/manifesto-quote/App.jsx";
import "@/sections/manifesto-quote/style.css";
import CustomerInsights from "@/sections/customer-insights/App.jsx";
import "@/sections/customer-insights/style.css";
import ReviewNotes from "@/sections/review-notes/App.jsx";
import "@/sections/review-notes/style.css";
import Integrations from "@/sections/integrations/App.jsx";
import "@/sections/integrations/style.css";
import SupportAtScale from "@/sections/support-at-scale/App.jsx";
import "@/sections/support-at-scale/style.css";
import SecurityAndDataProtection from "@/sections/security-and-data-protection/App.jsx";
import "@/sections/security-and-data-protection/style.css";
import CustomerStories from "@/sections/customer-stories/App.jsx";
import "@/sections/customer-stories/style.css";
import Pricing from "@/sections/pricing/App.jsx";
import "@/sections/pricing/style.css";
import ClosingCallToAction from "@/sections/closing-call-to-action/App.jsx";
import "@/sections/closing-call-to-action/style.css";
import Footer from "@/sections/footer/App.jsx";
import "@/sections/footer/style.css";

import "@/codle/codle.css";
import "@/codle/demos.css";

export function LandingPage() {
  return (
    <div className="codle-site min-h-screen">
      <div className="hero-and-product-preview-root" id="top">
        <HeroAndProductPreview />
      </div>
      <div className="customer-logos-root" id="capabilities">
        <CustomerLogos />
      </div>
      <div className="one-inbox-across-channels-root" id="context">
        <OneInboxAcrossChannels />
      </div>
      <div className="complete-help-desk-root" id="review">
        <CompleteHelpDesk />
      </div>
      <div className="explain-section-root" id="explain">
        <ExplainSection />
      </div>
      <div className="principle-strip-root" id="principles">
        <PrincipleStrip />
      </div>
      <div className="proactive-support-root" id="workflow">
        <ProactiveSupport />
      </div>
      <div className="manifesto-quote-root" id="manifesto">
        <ManifestoQuote />
      </div>
      <div className="customer-insights-root" id="codebase">
        <CustomerInsights />
      </div>
      <div className="review-notes-root" id="examples">
        <ReviewNotes />
      </div>
      <div className="integrations-root" id="questions">
        <Integrations />
      </div>
      <div className="support-at-scale-root" id="understanding">
        <SupportAtScale />
      </div>
      <div className="security-and-data-protection-root" id="trust">
        <SecurityAndDataProtection />
      </div>
      <div className="customer-stories-root" id="usecases">
        <CustomerStories />
      </div>
      <div className="pricing-root" id="pricing">
        <Pricing />
      </div>
      <div className="closing-call-to-action-root" id="start">
        <ClosingCallToAction />
      </div>
      <div className="footer-root" id="footer">
        <Footer />
      </div>
    </div>
  );
}

export default LandingPage;
