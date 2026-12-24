import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Building2, Check, ChartNoAxesCombined, ClipboardList, CreditCard, FlaskConical, HeartHandshake, Mail, MessageCircle, PackageCheck, Phone, Pill, Plus, ShieldCheck, Stethoscope, Users } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { DemoVideo } from "@/components/DemoVideo";
import { MobileNav } from "@/components/MobileNav";
import { LandingProductPreview } from "@/components/LandingProductPreview";
import styles from "./landing.module.css";

export const metadata: Metadata = {
  title: "Mibuyuni Afyapoint Clinic | Clinic & Pharmacy Management Software",
  description: "Connect patient records, consultations, prescriptions, pharmacy stock and payments. Discover Mibuyuni Afyapoint Clinic for your clinic, pharmacy or medical practice.",
};

const DEMO_VIDEO_ID = "ix0TQi1eZVU";
const DEMO_VIDEO_URL = `https://www.youtube.com/watch?v=${DEMO_VIDEO_ID}`;

const NAV_LINKS: [string, string][] = [
  ["#platform", "The platform"], ["#who-its-for", "Who it’s for"],
  ["#how-it-works", "How it works"], ["#demo", "Demo"], ["#questions", "FAQs"],
];
const WHATSAPP_URL = `https://wa.me/254757450716?text=${encodeURIComponent(
  "Hello Mibuyuni Afyapoint Clinic! I’m interested in your clinic and pharmacy management software. I’d like to arrange a product demo for my practice.",
)}`;

const AUDIENCES = [
  {
    Icon: Building2, label: "For clinic owners", title: "See the whole picture.",
    description: "Keep your team, patient flow and daily operations connected, from the front desk to the dispensary.",
    benefits: ["Patient registration & queues", "Staff roles & permissions", "Revenue & expense reporting"],
    className: styles.clinicCard,
  },
  {
    Icon: Pill, label: "For pharmacists", title: "Stay on top of every shelf.",
    description: "Bring prescriptions, walk-in sales and inventory into one place, with a clear view of what’s in stock.",
    benefits: ["Prescription dispensing", "Medicine batches & expiry dates", "Walk-in sales & receipts"],
    className: styles.pharmacyCard,
  },
  {
    Icon: Stethoscope, label: "For doctors", title: "Keep your focus on care.",
    description: "Have the patient’s history, consultation notes and results at hand as you move through your day.",
    benefits: ["Your own consultation queue", "Clinical notes & test orders", "Prescriptions sent to pharmacy"],
    className: styles.doctorCard,
  },
];
const WORKFLOW = [
  { Icon: Users, title: "A warm welcome. An organised start.", text: "Register patients and place each visit in the right queue at reception." },
  { Icon: Stethoscope, title: "The context your doctor needs.", text: "Review history, record the consultation and create test orders or prescriptions." },
  { Icon: FlaskConical, title: "Results that stay with the record.", text: "Capture service results so the care team can review them in the patient’s visit." },
  { Icon: Pill, title: "A connected pharmacy handover.", text: "Review prescriptions, dispense medicine and record the payment at checkout." },
];
const FEATURES = [
  { Icon: PackageCheck, title: "Know what’s on your shelves", text: "Track stock levels, medicine batches and expiry dates, with a history of inventory changes." },
  { Icon: CreditCard, title: "Keep payments in the picture", text: "Record payments, issue receipts and reconcile your day. M-Pesa prompts are available with configuration." },
  { Icon: ChartNoAxesCombined, title: "Make sense of your working day", text: "Review sales, collections and expenses with reports that help you understand your practice." },
  { Icon: ShieldCheck, title: "Give each role the right access", text: "Set up staff accounts and permissions for reception, doctors, pharmacy and administration." },
];
const FAQS = [
  { question: "Is Mibuyuni Afyapoint Clinic a clinic or a software platform?", answer: "Mibuyuni Afyapoint Clinic is clinic and pharmacy management software. It helps healthcare teams manage patient visits, consultations, prescriptions, inventory and payments in one workspace." },
  { question: "Can I use it for a pharmacy?", answer: "Mibuyuni Afyapoint Clinic includes walk-in sales, medicine inventory, batch and expiry tracking, dispensing and receipts. Request a demo to walk through the pharmacy workflow and discuss how it fits your business." },
  { question: "How do doctors and the rest of the team use it?", answer: "Staff sign in with individual accounts. Their assigned roles and permissions determine the tools they can access, such as reception queues, consultations, service results or pharmacy dispensing." },
  { question: "How do I get started, and what does it cost?", answer: "Contact us to arrange a product demo. Tell us about your clinic or pharmacy, your team and the workflows you need, so we can discuss setup and pricing for your practice. Existing staff can use the Sign in link." },
];

export default function LandingPage() {
  return (
    <div className={styles.page}>
      <a href="#main-content" className={styles.skipLink}>Skip to content</a>
      <header className={styles.header}>
        <div className={`${styles.container} ${styles.headerInner}`}>
          <Link href="/" className={styles.brand} aria-label="Mibuyuni Afyapoint Clinic home"><BrandLogo /><span>Mibuyuni <span className={styles.brandAccent}>Afyapoint Clinic</span></span></Link>
          <nav className={styles.desktopNav} aria-label="Main navigation">
            {NAV_LINKS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          </nav>
          <div className={styles.headerActions}>
            <Link href="/login" className={styles.signIn}>Sign in</Link>
            <a href={DEMO_VIDEO_URL} target="_blank" rel="noopener noreferrer" className={`${styles.button} ${styles.headerDemo}`}>Request a demo</a>
            <div className={styles.mobileMenu}><MobileNav links={[...NAV_LINKS, [DEMO_VIDEO_URL, "Request a demo"]]} /></div>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section id="platform" className={styles.hero} aria-labelledby="hero-heading">
          <div className={styles.heroBackground} aria-hidden="true">
            <Image
              src="/images/healthcare-background.jpg"
              alt=""
              fill
              sizes="100vw"
              priority
              className={styles.heroImage}
            />
            <div className={styles.heroOverlay} />
          </div>
          <div className={`${styles.container} ${styles.heroGrid}`}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>CLINIC &amp; PHARMACY SOFTWARE</p>
              <h1 id="hero-heading">Less admin.<br />More time<br /><em>for care.</em></h1>
              <p className={styles.heroDescription}>Your patients. Your pharmacy. Your people.<br className={styles.desktopBreak} /> Bring it all together in one connected workspace, built around the way you care.</p>
              <div className={styles.heroActions}>
                <a href={DEMO_VIDEO_URL} target="_blank" rel="noopener noreferrer" className={styles.button}>Request a demo</a>
                <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={styles.secondaryButton}>Talk to our team</a>
              </div>
              <p className={styles.heroNote}>For clinics, pharmacies and the teams behind them.</p>
              <div className={styles.heroChecks}><span><Check aria-hidden="true" /> Connected records</span><span><Check aria-hidden="true" /> Clearer workflows</span></div>
            </div>
            <div className={styles.heroVisual}>
              <LandingProductPreview />
              <div className={styles.previewCaption}><HeartHandshake aria-hidden="true" /><span>One shared workflow. A team that moves together.</span></div>
            </div>
          </div>
          <div className={`${styles.container} ${styles.capabilities}`}>
            <p>YOUR PRACTICE,<br /><strong>WORKING AS ONE.</strong></p>
            {[
              { Icon: ClipboardList, label: "Patient records" }, { Icon: Stethoscope, label: "Consultations" },
              { Icon: Pill, label: "Pharmacy & stock" }, { Icon: ChartNoAxesCombined, label: "Payments & reports" },
            ].map(({ Icon, label }) => <div key={label}><Icon aria-hidden="true" /><span>{label}</span></div>)}
          </div>
        </section>

        <section id="who-its-for" className={`${styles.container} ${styles.section}`} aria-labelledby="audience-heading">
          <div className={styles.sectionHeading}>
            <div><p className={styles.eyebrow}>DIFFERENT ROLES. SHARED PURPOSE.</p><h2 id="audience-heading">Built for your team.<br /><em>Made for your day.</em></h2></div>
            <p>Everyone has a part to play in better care. Give each person the tools to do theirs.</p>
          </div>
          <div className={styles.audienceGrid}>
            {AUDIENCES.map(({ Icon, label, title, description, benefits, className }) => (
              <article key={label} className={`${styles.audienceCard} ${className}`}>
                <div className={styles.audienceTop}><span className={styles.audienceIcon}><Icon aria-hidden="true" /></span><span>{label}</span></div>
                <h3>{title}</h3><p>{description}</p>
                <ul>{benefits.map(benefit => <li key={benefit}><Check aria-hidden="true" />{benefit}</li>)}</ul>
                <a href="#contact">Let’s talk about your practice</a>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" className={`${styles.container} ${styles.workflowSection}`} aria-labelledby="workflow-heading">
          <div className={styles.carePhoto}>
            <Image src="/images/consultation.jpg" alt="A doctor discussing a patient’s records during a consultation" fill sizes="(max-width: 900px) 100vw, 50vw" className={styles.photo} />
            <div className={styles.photoCaption}><HeartHandshake aria-hidden="true" /><p>Behind every record,<br /><strong>there’s a person.</strong></p></div>
          </div>
          <div className={styles.workflowCopy}>
            <p className={styles.eyebrow}>LESS BACK AND FORTH</p><h2 id="workflow-heading">One patient journey.<br /><em>Every step connected.</em></h2>
            <p className={styles.sectionIntro}>Keep the details moving with the patient, from the first hello to the final handover.</p>
            <ol className={styles.workflowList}>
              {WORKFLOW.map(({ Icon, title, text }) => <li key={title}><span className={styles.stepIcon}><Icon aria-hidden="true" /></span><div><h3>{title}</h3><p>{text}</p></div></li>)}
            </ol>
          </div>
        </section>

        <section id="demo" className={`${styles.container} ${styles.demoSection}`} aria-labelledby="demo-heading">
          <div className={styles.demoCopy}>
            <p className={styles.eyebrow}>WATCH THE WALKTHROUGH</p>
            <h2 id="demo-heading">See Afyapoint<br /><em>in action.</em></h2>
            <p className={styles.sectionIntro}>Follow a patient visit from reception through consultation and the lab to the pharmacy, with every step connected in one record.</p>
            <a href={DEMO_VIDEO_URL} target="_blank" rel="noopener noreferrer" className={styles.textLink}>Watch on YouTube ↗</a>
          </div>
          <DemoVideo videoId={DEMO_VIDEO_ID} title="Mibuyuni Afyapoint Clinic walkthrough" />
        </section>

        <section className={styles.operations} aria-labelledby="operations-heading">
          <div className={styles.container}>
            <div className={styles.operationsHeading}><p className={styles.eyebrow}>CARE UP FRONT. CLARITY BEHIND THE SCENES.</p><h2 id="operations-heading">The details matter.<br /><em>Have them in hand.</em></h2><p>From the medicine on your shelves to the numbers at the end of the day, keep your practice in view.</p></div>
            <div className={styles.featureGrid}>{FEATURES.map(({ Icon, title, text }) => <article key={title}><Icon aria-hidden="true" /><h3>{title}</h3><p>{text}</p></article>)}</div>
          </div>
        </section>

        <section id="questions" className={`${styles.container} ${styles.faqSection}`} aria-labelledby="faq-heading">
          <div><p className={styles.eyebrow}>A FEW THINGS YOU MIGHT BE WONDERING</p><h2 id="faq-heading">Good questions.<br /><em>Clear answers.</em></h2><p className={styles.sectionIntro}>Have something else in mind?</p><a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={styles.textLink}>Talk to the Mibuyuni Afyapoint Clinic team</a></div>
          <div className={styles.faqList}>{FAQS.map(({ question, answer }) => <details key={question}><summary>{question}<Plus aria-hidden="true" /></summary><p>{answer}</p></details>)}</div>
        </section>

        <section id="contact" className={`${styles.container} ${styles.contactSection}`} aria-labelledby="contact-heading">
          <div className={styles.contactPanel}>
            <div><p className={styles.eyebrow}>LET’S MAKE YOUR DAY WORK BETTER</p><h2 id="contact-heading">Good care starts<br />with a <em>connected team.</em></h2><p>Let’s explore what Mibuyuni Afyapoint Clinic could look like for your clinic or pharmacy.</p><a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className={`${styles.button} ${styles.lightButton}`}><MessageCircle aria-hidden="true" />Chat with us on WhatsApp</a></div>
            <div className={styles.contactDetails}><span className={styles.contactIcon}><HeartHandshake aria-hidden="true" /></span><h3>A conversation about<br />your practice.</h3><p>Tell us how your team works. We’ll walk you through the platform and discuss setup and pricing.</p><a href="tel:+254757450716"><Phone aria-hidden="true" />0757 450 716</a><a href="mailto:ccosmas001@gmail.com"><Mail aria-hidden="true" />ccosmas001@gmail.com</a></div>
          </div>
        </section>
      </main>

      <footer className={`${styles.container} ${styles.footer}`}>
        <div className={styles.footerTop}><Link href="/" className={styles.brand}><BrandLogo /><span>Mibuyuni <span className={styles.brandAccent}>Afyapoint Clinic</span></span></Link><p>More connected. More time for care.</p><Link href="/login">Staff sign in</Link></div>
        <div className={styles.footerBottom}><p>© {new Date().getFullYear()} Mibuyuni Afyapoint Clinic. All rights reserved.</p><p>Built by <a href="https://nebtech.online" target="_blank" rel="noopener noreferrer">Nebtech</a></p></div>
      </footer>
    </div>
  );
}
