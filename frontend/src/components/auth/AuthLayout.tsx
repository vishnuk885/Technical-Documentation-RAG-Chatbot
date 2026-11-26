import React from 'react';
import { Check, Search, Link2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../brand/BrandLogo';

interface AuthLayoutProps {
  children: React.ReactNode;
}

const features = [
  { icon: Search, text: 'Intelligent document search' },
  { icon: Link2, text: 'Context-aware AI answers' },
  { icon: Check, text: 'Source-linked citations' },
  { icon: ShieldCheck, text: 'Secure document workspace' },
];

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children }) => (
  <main className="auth-shell">
    <section className="auth-brand-panel" aria-label="DocuMind AI introduction">
      <div className="auth-grid" />
      <div className="auth-orb auth-orb-one" />
      <div className="auth-orb auth-orb-two" />

      <div className="auth-brand-content">
        <BrandLogo size={46} showWordmark inverse />

        <div className="auth-brand-copy">
          <div className="auth-kicker">Technical knowledge, reimagined</div>
          <h1>Your technical knowledge, intelligently connected.</h1>
          <p>
            Search, understand, and build from your documentation with answers grounded in the sources you trust.
          </p>
        </div>

        <div className="knowledge-visual" aria-hidden="true">
          <div className="knowledge-line line-one" />
          <div className="knowledge-line line-two" />
          <div className="knowledge-line line-three" />
          <div className="knowledge-node node-main"><BrandLogo size={48} inverse /></div>
          <div className="knowledge-node node-one"><span>API</span></div>
          <div className="knowledge-node node-two"><span>PDF</span></div>
          <div className="knowledge-node node-three"><span>SYS</span></div>
          <div className="knowledge-search">
            <Search size={15} />
            <span>Where is authentication configured?</span>
          </div>
        </div>

        <div className="auth-feature-grid">
          {features.map(({ icon: Icon, text }) => (
            <div className="auth-feature" key={text}>
              <span><Icon size={14} /></span>
              {text}
            </div>
          ))}
        </div>
      </div>
    </section>

    <section className="auth-form-panel">
      <div className="auth-mobile-brand">
        <BrandLogo size={38} showWordmark />
      </div>
      {children}
    </section>
  </main>
);
